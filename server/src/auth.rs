//! Local owner authentication. Sessions and throttle state live only in memory.
use std::{
    collections::VecDeque,
    env,
    fmt::Write as _,
    io::Write as _,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::Deserialize;
use serde_json::json;
use subtle::ConstantTimeEq;
use zeroize::Zeroizing;

use crate::{maintenance, storage::StartupResult};

const SESSION_SECONDS: u64 = 8 * 60 * 60;
const MAX_SESSIONS: usize = 8;

#[derive(Clone)]
pub struct Access {
    key: Arc<Zeroizing<String>>,
    sessions: Arc<Mutex<Sessions>>,
    secure: bool,
}

#[derive(Default)]
struct Sessions {
    tokens: VecDeque<(String, Instant)>,
    blocked_until: Option<Instant>,
}

impl Access {
    pub fn new(key: Zeroizing<String>, secure: bool) -> Self {
        Self {
            key: Arc::new(key),
            sessions: Arc::new(Mutex::new(Sessions::default())),
            secure,
        }
    }

    fn name(&self) -> &'static str {
        if self.secure {
            "__Host-hirs_session"
        } else {
            "hirs_session"
        }
    }

    fn cookie<'a>(&self, headers: &'a HeaderMap) -> Option<&'a str> {
        let mut candidates = headers
            .get_all(header::COOKIE)
            .iter()
            .filter_map(|value| value.to_str().ok())
            .flat_map(|value| value.split(';'))
            .filter_map(|pair| pair.trim().split_once('='))
            .filter_map(|(name, value)| (name == self.name()).then_some(value));
        let token = candidates.next()?;
        (candidates.next().is_none() && token.len() == 64).then_some(token)
    }

    fn session_cookie(&self, token: &str, max_age: u64) -> HeaderValue {
        let secure = if self.secure { "; Secure" } else { "" };
        HeaderValue::from_str(&format!(
            "{}={token}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Strict{secure}",
            self.name()
        ))
        .expect("cookie formado com token hexadecimal")
    }

    fn has_session(&self, headers: &HeaderMap) -> bool {
        self.cookie(headers).is_some_and(|token| {
            self.sessions.lock().is_ok_and(|sessions| {
                sessions.tokens.iter().any(|(value, expires)| {
                    *expires > Instant::now()
                        && bool::from(value.as_bytes().ct_eq(token.as_bytes()))
                })
            })
        })
    }

    #[cfg(test)]
    pub fn fixture(secure: bool) -> Self {
        let access = Self::new(Zeroizing::new("23".repeat(32)), secure);
        access
            .sessions
            .lock()
            .unwrap()
            .tokens
            .push_back((test_token(), Instant::now() + Duration::from_secs(600)));
        access
    }
}

#[cfg(test)]
pub fn test_token() -> String {
    "7a".repeat(32)
}

fn random_secret() -> StartupResult<Zeroizing<String>> {
    let mut bytes = Zeroizing::new([0_u8; 32]);
    getrandom::fill(bytes.as_mut()).map_err(|_| "fonte de aleatoriedade indisponível")?;
    let mut hex = Zeroizing::new(String::with_capacity(64));
    for byte in bytes.iter() {
        write!(hex, "{byte:02x}")?;
    }
    Ok(hex)
}

pub fn access_path() -> StartupResult<PathBuf> {
    env::var_os("HIRS_ACCESS_KEY_FILE")
        .map(PathBuf::from)
        .ok_or_else(|| "defina HIRS_ACCESS_KEY_FILE com a chave de acesso local".into())
}

pub fn load_access(path: &Path, database_key: &str) -> StartupResult<Zeroizing<String>> {
    let key = maintenance::read_key_file(path)
        .map_err(|_| "chave de acesso local inválida ou indisponível")?;
    if key.eq_ignore_ascii_case(database_key) {
        return Err("use chaves distintas para acesso local e SQLCipher".into());
    }
    Ok(key)
}

// The caller holds the data directory lock throughout the replacement.
pub fn replace_access(path: &Path, database_key: &str) -> StartupResult<()> {
    let parent = path
        .parent()
        .ok_or("indique uma pasta para a chave de acesso")?;
    maintenance::check_private_directory(parent)?;
    if let Some(db_path) = env::var_os("HIRS_DB_KEY_FILE")
        && path.canonicalize().is_ok_and(|target| {
            PathBuf::from(db_path)
                .canonicalize()
                .is_ok_and(|db| db == target)
        })
    {
        return Err("o destino coincide com a chave SQLCipher".into());
    }
    match path.symlink_metadata() {
        Ok(_) => {
            load_access(path, database_key)?;
        }
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
        Err(_) => (),
    }
    let mut next = tempfile::NamedTempFile::new_in(parent)?;
    writeln!(next, "{}", &*random_secret()?)?;
    next.as_file().sync_all()?;
    next.persist(path).map_err(|error| error.error)?;
    std::fs::File::open(parent)?.sync_all()?;
    Ok(())
}

fn denied(status: StatusCode, message: &'static str) -> Response {
    (status, Json(json!({"error": message}))).into_response()
}

pub async fn require(State(access): State<Access>, request: Request, next: Next) -> Response {
    if access.has_session(request.headers()) {
        next.run(request).await
    } else {
        denied(
            StatusCode::UNAUTHORIZED,
            "Entre para acessar o laboratório.",
        )
    }
}

pub fn routes(access: Access) -> Router {
    Router::new()
        .route("/health", get(|| async { StatusCode::NO_CONTENT }))
        .route("/auth/status", get(status))
        .route("/auth/login", post(login))
        .route("/auth/logout", post(logout))
        .layer(DefaultBodyLimit::max(512))
        .with_state(access)
}

async fn status(State(access): State<Access>, headers: HeaderMap) -> StatusCode {
    if access.has_session(&headers) {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::UNAUTHORIZED
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Login {
    secret: String,
}

async fn login(
    State(access): State<Access>,
    headers: HeaderMap,
    Json(login): Json<Login>,
) -> Response {
    let supplied = Zeroizing::new(login.secret);
    let now = Instant::now();
    let Ok(mut sessions) = access.sessions.lock() else {
        return denied(
            StatusCode::SERVICE_UNAVAILABLE,
            "Acesso local temporariamente indisponível.",
        );
    };
    if sessions.blocked_until.is_some_and(|time| time > now) {
        return (
            [(header::RETRY_AFTER, "2")],
            denied(
                StatusCode::TOO_MANY_REQUESTS,
                "Aguarde antes de tentar novamente.",
            ),
        )
            .into_response();
    }
    if !bool::from(access.key.as_bytes().ct_eq(supplied.as_bytes())) {
        sessions.blocked_until = Some(now + Duration::from_secs(2));
        return denied(StatusCode::UNAUTHORIZED, "Chave de acesso inválida.");
    }
    let Ok(secret) = random_secret() else {
        return denied(
            StatusCode::SERVICE_UNAVAILABLE,
            "Acesso local temporariamente indisponível.",
        );
    };
    let previous = access.cookie(&headers);
    sessions
        .tokens
        .retain(|(value, time)| *time > now && previous != Some(value.as_str()));
    if sessions.tokens.len() >= MAX_SESSIONS {
        sessions.tokens.pop_front();
    }
    let cookie = access.session_cookie(&secret, SESSION_SECONDS);
    sessions.tokens.push_back((
        secret.to_string(),
        now + Duration::from_secs(SESSION_SECONDS),
    ));
    (StatusCode::NO_CONTENT, [(header::SET_COOKIE, cookie)]).into_response()
}

async fn logout(State(access): State<Access>, headers: HeaderMap) -> Response {
    if let Some(token) = access.cookie(&headers) {
        let Ok(mut sessions) = access.sessions.lock() else {
            return denied(
                StatusCode::SERVICE_UNAVAILABLE,
                "Acesso local temporariamente indisponível.",
            );
        };
        sessions
            .tokens
            .retain(|(value, _)| !bool::from(value.as_bytes().ct_eq(token.as_bytes())));
    }
    (
        StatusCode::NO_CONTENT,
        [(header::SET_COOKIE, access.session_cookie("", 0))],
    )
        .into_response()
}
