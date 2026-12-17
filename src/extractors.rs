use axum::{
    Json,
    extract::{FromRequest, FromRequestParts, Request},
    http::{header::AUTHORIZATION, request::Parts},
};
use sea_orm::EntityTrait;
use serde::de::DeserializeOwned;
use validator::Validate;

use crate::{
    entity::user::{self, Entity as User},
    error::AppError,
    jwt::{self, TokenType},
    state::AppState,
};

/// Extractor-like wrapper that parses JSON and runs `validator` checks,
/// rejecting invalid payloads with `AppError::BadRequest`.
pub struct ValidatedJson<T>(pub T);

impl<T, S> FromRequest<S> for ValidatedJson<T>
where
    T: DeserializeOwned + Validate,
    S: Send + Sync,
{
    type Rejection = AppError;

    /// Deserialize the body as JSON, then validate it before returning.
    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let Json(data) = Json::<T>::from_request(req, state).await?;
        data.validate()?;
        Ok(Self(data))
    }
}

/// Extracts and validates `Authorization: Bearer <access token>`, loads the
/// user, and rejects blocked accounts. Handlers taking `AuthUser` are protected.
pub struct AuthUser(pub user::Model);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    /// Parses the `Authorization: Bearer <token>` header, then verifies the
    /// access token, loads the user, and checks the account is not blocked.
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        // Grab and validate the Authorization header shape.
        let header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .ok_or(AppError::Unauthorized)?;

        // Split on the first space and require the "Bearer" scheme.
        let (scheme, token) = header.split_once(' ').ok_or(AppError::Unauthorized)?;
        if !scheme.eq_ignore_ascii_case("Bearer") || token.trim().is_empty() {
            return Err(AppError::Unauthorized);
        }

        // Verify signature/expiry/type, then ensure the user still exists.
        let claims = jwt::decode_token(&state.config.jwt, token.trim(), TokenType::Access)?;
        let user = User::find_by_id(claims.sub)
            .one(&state.db)
            .await?
            .ok_or(AppError::Unauthorized)?;

        // Blocked accounts lose access immediately.
        if user.blocked {
            return Err(AppError::Unauthorized);
        }

        Ok(Self(user))
    }
}

/// Like `AuthUser`, but additionally requires the user to be an admin.
pub struct AdminUser(pub user::Model);

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;

    /// Reuses `AuthUser` for authentication, then requires `is_admin`.
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        if !user.is_admin {
            return Err(AppError::Forbidden);
        }
        Ok(Self(user))
    }
}
