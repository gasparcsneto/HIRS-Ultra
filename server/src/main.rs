mod auth;
mod catalog;
mod http;
mod maintenance;
mod research;
mod storage;

use std::{env, net::Ipv4Addr, path::PathBuf, sync::Arc};

use storage::{StartupResult, Store};
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> StartupResult<()> {
    let arguments: Vec<_> = env::args_os().skip(1).collect();
    if matches!(arguments.as_slice(), [command] if command == "--version") {
        println!("HIRS Ultra {}", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }
    let directory = PathBuf::from(env::var_os("HIRS_DATA_DIR").ok_or("defina HIRS_DATA_DIR")?);
    let key = maintenance::configuration_key()?;
    match arguments.as_slice() {
        [] => (),
        [command] if command == "recover-access" => {
            Store::recover_access(&directory, &key, &auth::access_path()?).map_err(
                |_| "recuperação recusada; pare o servidor e confira o banco e o arquivo de acesso",
            )?;
            println!("Chave de acesso local renovada. A chave SQLCipher permanece a mesma.");
            return Ok(());
        }
        [command] if command == "doctor" => {
            let version = Store::check(&directory, &key)
                .map_err(|_| "verificação recusada; pare o servidor e confira chave, permissões e integridade")?;
            println!("Banco SQLCipher íntegro e compatível. Versão do esquema {version}.");
            return Ok(());
        }
        [command, path] if command == "backup" => {
            Store::backup(&directory, &key, &PathBuf::from(path))
                .map_err(|_| "backup recusado; verifique a chave, a integridade e as permissões. Pare o servidor e use um destino novo")?;
            println!("Backup cifrado criado.");
            return Ok(());
        }
        [command, path] if command == "restore" => {
            Store::restore(&directory, &key, &PathBuf::from(path))
                .map_err(|_| "restauração recusada; verifique a cópia, a chave e o destino privado sem banco existente")?;
            println!("Cópia cifrada validada e restaurada.");
            return Ok(());
        }
        _ => {
            return Err(
                "uso: hirs-server [doctor|recover-access|backup caminho|restore caminho]".into(),
            );
        }
    }
    let port: u16 = env::var("HIRS_PORT")
        .unwrap_or_else(|_| "3000".into())
        .parse()?;
    let origin = http::Origin::parse(env::var("HIRS_ORIGIN").ok().as_deref(), port)?;
    let access = auth::Access::new(
        auth::load_access(&auth::access_path()?, &key)?,
        origin.url.starts_with("https://"),
    );
    let web_dir =
        env::var_os("HIRS_WEB_DIR").map_or_else(|| PathBuf::from("web/dist"), PathBuf::from);
    if !web_dir.join("index.html").is_file() {
        return Err("interface ausente, execute npm ci e npm run build em web/".into());
    }
    let store = Store::open(&directory, &key).map_err(
        |_| "não foi possível abrir o banco SQLCipher; verifique chave, versão e permissões",
    )?;
    drop(key);
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    eprintln!("HIRS Ultra disponível em {}", origin.url);
    axum::serve(
        listener,
        http::router(Arc::new(store.into()), origin, web_dir, access),
    )
    .await?;
    Ok(())
}
