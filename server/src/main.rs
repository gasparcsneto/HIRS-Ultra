mod catalog;
mod http;
mod research;
mod storage;

use std::{env, net::Ipv4Addr, path::PathBuf, sync::Arc};

use storage::{StartupResult, Store};
use tokio::net::TcpListener;
use zeroize::Zeroizing;

#[tokio::main]
async fn main() -> StartupResult<()> {
    let port: u16 = env::var("HIRS_PORT")
        .unwrap_or_else(|_| "3000".into())
        .parse()?;
    let origin = http::Origin::parse(env::var("HIRS_ORIGIN").ok().as_deref(), port)?;
    let directory = PathBuf::from(env::var_os("HIRS_DATA_DIR").ok_or("defina HIRS_DATA_DIR")?);
    let key = Zeroizing::new(env::var("HIRS_DB_KEY").map_err(|_| "defina HIRS_DB_KEY")?);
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
        http::router(Arc::new(store.into()), origin, web_dir),
    )
    .await?;
    Ok(())
}
