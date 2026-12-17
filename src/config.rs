use std::{env, str::FromStr};

/// Runtime mode; controls whether missing config falls back to dev defaults.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Environment {
    Development,
    Production,
}

impl Environment {
    /// Reads `ENVIRONMENT`; anything unrecognized defaults to development.
    pub fn from_env() -> Self {
        // Normalize the env var and accept several common aliases.
        match env::var("ENVIRONMENT")
            .unwrap_or_default()
            .trim()
            .to_lowercase()
            .as_str()
        {
            "prod" | "production" | "1" => Self::Production,
            "dev" | "development" | "0" => Self::Development,
            _ => {
                eprintln!("ENVIRONMENT is unset or unknown, defaulting to development");
                Self::Development
            }
        }
    }

    pub fn is_production(self) -> bool {
        matches!(self, Self::Production)
    }

    /// Reads a required string setting; falls back to `dev_default` in dev,
    /// panics in production if the variable is missing or blank.
    fn get_var(self, key: &str, dev_default: &str) -> String {
        match env::var(key) {
            Ok(value) if !value.trim().is_empty() => value.trim().to_string(),
            _ => match self {
                Self::Development => dev_default.to_string(),
                Self::Production => panic!("Missing required production env var: {key}"),
            },
        }
    }

    /// Same as `get_var`, but parses the value into `T` and panics if invalid.
    fn get_parsed<T: FromStr>(self, key: &str, dev_default: &str) -> T {
        self.get_var(key, dev_default)
            .parse()
            .unwrap_or_else(|_| panic!("{key} must be a valid value"))
    }
}

/// Application settings loaded from environment variables in one place.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub environment: Environment,
    /// Email that is granted admin rights on registration, if set.
    pub admin_email: Option<String>,
    pub database: DatabaseConfig,
    pub jwt: JwtConfig,
}

impl AppConfig {
    /// Loads `.env` (if present) and builds the config from env vars.
    pub fn from_env() -> Self {
        dotenvy::dotenv().ok();

        let environment = Environment::from_env();
        // Normalize admin email for case-insensitive comparison.
        let admin_email = env::var("ADMIN_EMAIL")
            .ok()
            .map(|value| value.trim().to_lowercase())
            .filter(|value| !value.is_empty());

        Self {
            host: environment.get_var("HOST", "127.0.0.1"),
            port: environment.get_parsed("PORT", "3000"),
            environment,
            admin_email,
            database: DatabaseConfig {
                host: environment.get_var("PGSQL_HOST", "localhost"),
                port: environment.get_parsed("PGSQL_PORT", "5432"),
                username: environment.get_var("PGSQL_USERNAME", "postgres"),
                password: environment.get_var("PGSQL_PASSWORD", "postgres"),
                database: environment.get_var("PGSQL_DB", "postgres"),
            },
            jwt: JwtConfig::from_env(environment),
        }
    }

    /// Returns `host:port` for binding the TCP listener.
    pub fn address(&self) -> String {
        format!("{}:{}", self.host, self.port)
    }
}

/// PostgreSQL connection settings.
#[derive(Debug, Clone)]
pub struct DatabaseConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub database: String,
}

impl DatabaseConfig {
    /// Builds the PostgreSQL connection URL from the individual fields.
    pub fn url(&self) -> String {
        format!(
            "postgres://{}:{}@{}:{}/{}",
            self.username, self.password, self.host, self.port, self.database
        )
    }
}

#[derive(Debug, Clone)]
pub struct JwtConfig {
    /// HMAC-SHA256 signing secret (at least 32 bytes).
    pub secret: String,
    /// Access token lifetime in seconds.
    pub access_ttl_secs: i64,
    /// Refresh token lifetime in seconds.
    pub refresh_ttl_secs: i64,
}

impl JwtConfig {
    /// Loads JWT settings and sanity-checks secret length and TTLs.
    pub fn from_env(environment: Environment) -> Self {
        // Dev default is long enough to satisfy the length assertion.
        let secret = environment.get_var("JWT_SECRET", "dev-insecure-jwt-secret-change-me-please");
        assert!(
            secret.len() >= 32,
            "JWT_SECRET must be at least 32 bytes long"
        );

        let access_ttl_secs = environment.get_parsed("JWT_ACCESS_TTL_SECS", "900");
        let refresh_ttl_secs = environment.get_parsed("JWT_REFRESH_TTL_SECS", "604800");
        assert!(
            access_ttl_secs > 0,
            "JWT_ACCESS_TTL_SECS must be greater than 0"
        );
        assert!(
            refresh_ttl_secs > 0,
            "JWT_REFRESH_TTL_SECS must be greater than 0"
        );

        Self {
            secret,
            access_ttl_secs,
            refresh_ttl_secs,
        }
    }
}
