use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    config::JwtConfig,
    error::{AppError, AppResult},
};

/// Scheme used in the `Authorization` header and in `token_type` responses.
pub const BEARER: &str = "Bearer";

/// Distinguishes access tokens from refresh tokens so one can never be used
/// in place of the other.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TokenType {
    Access,
    Refresh,
}

/// Compact JWT payload: subject, issue/expiry timestamps, unique id and token
/// kind. `typ` keeps access and refresh tokens separate; `jti` doubles as the
/// refresh token's database id.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Claims {
    /// Subject — the user's UUID.
    pub sub: Uuid,
    /// Issued at (UTC seconds since the Unix epoch).
    pub iat: i64,
    /// Expiration time (UTC seconds since the Unix epoch).
    pub exp: i64,
    /// Unique token id; the refresh token's `jti` is also its database row id.
    pub jti: Uuid,
    /// Whether this token is an access or refresh token.
    #[serde(rename = "typ")]
    pub token_type: TokenType,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TokenPair {
    pub access_token: String,
    pub refresh_token: String,
    pub token_type: &'static str,
    /// Access token lifetime in seconds.
    pub expires_in: i64,
    #[serde(skip)]
    pub refresh_jti: Uuid,
    #[serde(skip)]
    pub refresh_expires_at: DateTime<Utc>,
}

impl Claims {
    /// Builds claims with issued-at/expiry timestamps from the given times.
    fn new(
        user_id: Uuid,
        now: DateTime<Utc>,
        expires_at: DateTime<Utc>,
        token_type: TokenType,
        jti: Uuid,
    ) -> Self {
        Self {
            sub: user_id,
            iat: now.timestamp(),
            exp: expires_at.timestamp(),
            jti,
            token_type,
        }
    }
}

/// Issues a fresh access + refresh token pair for `user_id`.
/// Persisting the refresh token's `jti` is the caller's responsibility.
pub fn issue_token_pair(config: &JwtConfig, user_id: Uuid) -> AppResult<TokenPair> {
    let now = Utc::now();
    // Compute each token's expiry and assign a unique id (jti) to each.
    let access_exp = now + Duration::seconds(config.access_ttl_secs);
    let refresh_exp = now + Duration::seconds(config.refresh_ttl_secs);
    let refresh_jti = Uuid::new_v4();

    // Build claims; the refresh jti is kept on the returned pair for storage.
    let access_claims = Claims::new(user_id, now, access_exp, TokenType::Access, Uuid::new_v4());
    let refresh_claims = Claims::new(user_id, now, refresh_exp, TokenType::Refresh, refresh_jti);

    Ok(TokenPair {
        access_token: encode_token(config, &access_claims)?,
        refresh_token: encode_token(config, &refresh_claims)?,
        token_type: BEARER,
        expires_in: config.access_ttl_secs,
        refresh_jti,
        refresh_expires_at: refresh_exp,
    })
}

/// Signs `claims` as an HS256 JWT using the configured secret.
pub fn encode_token(config: &JwtConfig, claims: &Claims) -> AppResult<String> {
    let key = EncodingKey::from_secret(config.secret.as_bytes())
        .map_err(|e| AppError::Internal(format!("JWT encoding key error: {e}")))?;

    encode(&Header::new(Algorithm::HS256), claims, &key)
        .map_err(|e| AppError::Internal(format!("JWT encoding failed: {e}")))
}

/// Verifies signature, algorithm, expiry and token kind.
pub fn decode_token(config: &JwtConfig, token: &str, expected: TokenType) -> AppResult<Claims> {
    let key =
        DecodingKey::from_secret(config.secret.as_bytes()).map_err(|_| AppError::Unauthorized)?;

    // Require HS256, allow 30s clock skew, and mandate exp/sub claims.
    let mut validation = Validation::new(Algorithm::HS256);
    validation.leeway = 30;
    validation.set_required_spec_claims(&["exp", "sub"]);

    // Any signature/format/expiry failure is an auth failure.
    let data = decode::<Claims>(token, &key, &validation).map_err(|e| {
        tracing::debug!(error = %e, "JWT validation failed");
        AppError::Unauthorized
    })?;

    // Refuse a refresh token where an access token is expected (or vice versa).
    if data.claims.token_type != expected {
        return Err(AppError::Unauthorized);
    }

    Ok(data.claims)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> JwtConfig {
        JwtConfig {
            secret: "test-secret-that-is-at-least-32-bytes-long".to_string(),
            access_ttl_secs: 900,
            refresh_ttl_secs: 604800,
        }
    }

    #[test]
    fn pair_decodes_with_expected_claims() {
        let config = config();
        let user_id = Uuid::new_v4();
        let pair = issue_token_pair(&config, user_id).unwrap();

        let access = decode_token(&config, &pair.access_token, TokenType::Access).unwrap();
        assert_eq!(access.sub, user_id);
        assert_eq!(access.token_type, TokenType::Access);
        assert!(access.exp > access.iat);
        assert_ne!(access.jti, pair.refresh_jti);

        let refresh = decode_token(&config, &pair.refresh_token, TokenType::Refresh).unwrap();
        assert_eq!(refresh.jti, pair.refresh_jti);
        assert_eq!(refresh.token_type, TokenType::Refresh);
        assert!(refresh.exp > access.exp);
    }

    #[test]
    fn token_type_is_enforced() {
        let config = config();
        let pair = issue_token_pair(&config, Uuid::new_v4()).unwrap();

        assert!(decode_token(&config, &pair.access_token, TokenType::Refresh).is_err());
        assert!(decode_token(&config, &pair.refresh_token, TokenType::Access).is_err());
    }

    #[test]
    fn rejects_wrong_secret_and_tampering() {
        let config = config();
        let pair = issue_token_pair(&config, Uuid::new_v4()).unwrap();

        let other = JwtConfig {
            secret: "another-secret-that-is-at-least-32-bytes".to_string(),
            ..config.clone()
        };
        assert!(decode_token(&other, &pair.access_token, TokenType::Access).is_err());

        let tampered = format!("{}x", pair.access_token);
        assert!(decode_token(&config, &tampered, TokenType::Access).is_err());
    }

    #[test]
    fn rejects_expired_token() {
        let config = config();
        let now = Utc::now();
        let claims = Claims::new(
            Uuid::new_v4(),
            now - Duration::seconds(120),
            now - Duration::seconds(60),
            TokenType::Access,
            Uuid::new_v4(),
        );
        let token = encode_token(&config, &claims).unwrap();

        assert!(decode_token(&config, &token, TokenType::Access).is_err());
    }
}
