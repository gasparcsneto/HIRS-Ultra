use std::{
    env,
    fs::{DirBuilder, File, OpenOptions},
    io::{ErrorKind, Read},
    os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt},
    path::{Path, PathBuf},
};
use zeroize::Zeroizing;

use crate::storage::StartupResult;

pub fn configuration_key() -> StartupResult<Zeroizing<String>> {
    match (env::var_os("HIRS_DB_KEY_FILE"), env::var_os("HIRS_DB_KEY")) {
        (Some(path), None) => read_key_file(&PathBuf::from(path)),
        (None, Some(key)) => {
            let key = Zeroizing::new(key.into_string().map_err(|_| "formato de chave inválido")?);
            validate_key(&key)?;
            Ok(key)
        }
        (None, None) => Err("defina HIRS_DB_KEY_FILE ou HIRS_DB_KEY".into()),
        (Some(_), Some(_)) => Err("escolha somente uma fonte de chave".into()),
    }
}

pub fn validate_key(key: &str) -> StartupResult<()> {
    if key.len() == 64 && key.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        Ok(())
    } else {
        Err("a chave requer 64 dígitos hexadecimais gerados aleatoriamente".into())
    }
}

pub(crate) fn read_key_file(path: &Path) -> StartupResult<Zeroizing<String>> {
    if !path.is_absolute() {
        return Err("HIRS_DB_KEY_FILE deve ser um caminho absoluto".into());
    }
    let mut key = Zeroizing::new(String::with_capacity(67));
    private_open_options()
        .read(true)
        .open(path)
        .and_then(|file| {
            check_private_file(&file)?;
            file.take(67).read_to_string(&mut key)
        })
        .map_err(|_| "arquivo de chave inacessível, inválido ou sem permissões privadas")?;
    if key.ends_with('\n') {
        key.pop();
        if key.ends_with('\r') {
            key.pop();
        }
    }
    validate_key(&key)?;
    Ok(key)
}

pub fn private_open_options() -> OpenOptions {
    let mut options = OpenOptions::new();
    options
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK);
    options
}

pub fn check_private_file(file: &File) -> std::io::Result<()> {
    let metadata = file.metadata()?;
    if metadata.is_file() && metadata.permissions().mode() & 0o077 == 0 {
        Ok(())
    } else {
        Err(std::io::Error::new(
            std::io::ErrorKind::PermissionDenied,
            "arquivo regular e privado requerido (modo 0600)",
        ))
    }
}

pub fn check_private_directory(directory: &Path) -> StartupResult<()> {
    if !directory.is_absolute() {
        return Err("o diretório deve ter caminho absoluto".into());
    }
    let metadata = directory.symlink_metadata()?;
    if !metadata.is_dir() || metadata.permissions().mode() & 0o077 != 0 {
        return Err("diretório privado requerido (modo 0700)".into());
    }
    Ok(())
}

pub fn create_private_directory(directory: &Path) -> StartupResult<()> {
    if !directory.is_absolute() {
        return Err("o diretório deve ter caminho absoluto".into());
    }
    match DirBuilder::new().mode(0o700).create(directory) {
        Ok(()) => (),
        Err(error) if error.kind() == ErrorKind::AlreadyExists => (),
        Err(error) => return Err(error.into()),
    }
    check_private_directory(directory)
}

#[cfg(test)]
pub(crate) fn private_test_root() -> tempfile::TempDir {
    let directory = tempfile::Builder::new()
        .prefix("hirs fixture ")
        .permissions(std::fs::Permissions::from_mode(0o700))
        .tempdir()
        .unwrap();
    check_private_directory(directory.path()).unwrap();
    directory
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        io::Write,
        os::unix::fs::{PermissionsExt, symlink},
    };

    use super::*;

    #[test]
    fn key_file_accepts_private_hex_and_rejects_links_and_invalid_input() {
        let root = private_test_root();
        let path = root.path().join("key");
        let key = "ab".repeat(32);
        private_open_options()
            .write(true)
            .create_new(true)
            .open(&path)
            .unwrap()
            .write_all(format!("{key}\n").as_bytes())
            .unwrap();
        assert_eq!(&*read_key_file(&path).unwrap(), &key);

        let link = root.path().join("link");
        symlink(&path, &link).unwrap();
        assert!(read_key_file(&link).is_err());
        assert!(read_key_file(Path::new("key")).is_err());

        fs::set_permissions(&path, fs::Permissions::from_mode(0o644)).unwrap();
        assert!(read_key_file(&path).is_err());
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).unwrap();
        fs::write(&path, format!("{key}\nunterminated-extra")).unwrap();
        assert!(read_key_file(&path).is_err());
    }

    #[test]
    fn private_paths_reject_shared_or_symbolic_directories() {
        let root = private_test_root();
        let child = root.path().join("pasta com espaços");
        create_private_directory(&child).unwrap();
        assert_eq!(
            child.metadata().unwrap().permissions().mode() & 0o777,
            0o700
        );
        let link = root.path().join("atalho");
        symlink(&child, &link).unwrap();
        assert!(create_private_directory(&link).is_err());
        fs::set_permissions(&child, fs::Permissions::from_mode(0o755)).unwrap();
        assert!(create_private_directory(&child).is_err());
        assert_eq!(
            child.metadata().unwrap().permissions().mode() & 0o777,
            0o755
        );
    }
}
