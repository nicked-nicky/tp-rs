use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    routing::{get, post},
};
use chrono::Utc;
use sea_orm::{ActiveValue::Set, EntityTrait};
use uuid::Uuid;

use crate::{
    dto::{
        auth::{LoginRequest, RefreshTokenRequest, RegisterUserRequest},
        user::UserResponse,
    },
    entity::{
        refresh_token::{self, Entity as RefreshToken},
        user::{self, Entity as User},
    },
    error::{AppError, AppResult},
    extractors::{AuthUser, ValidatedJson},
    jwt::{self, TokenPair, TokenType},
    state::AppState,
};

/// Auth endpoints under `/api/v1/auth`.
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/refresh", post(refresh))
        .route("/logout", post(logout))
        .route("/me", get(me))
}

/// Creates a user account; the configured admin email gets admin rights.
async fn register(
    State(state): State<AppState>,
    ValidatedJson(payload): ValidatedJson<RegisterUserRequest>,
) -> AppResult<StatusCode> {
    // Reject duplicate emails.
    if User::find_by_email(&payload.email)
        .one(&state.db)
        .await?
        .is_some()
    {
        return Err(AppError::BadRequest("Email already registered".to_string()));
    }

    // Hash the password with Argon2 before storage.
    let hashed_pwd = Argon2::default()
        .hash_password(payload.password.as_bytes())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))?
        .to_string();

    // Grant admin only when the email matches the configured admin email.
    let is_admin = state
        .config
        .admin_email
        .as_deref()
        .is_some_and(|email| email.eq_ignore_ascii_case(&payload.email));

    // Insert the user (id defaults via ActiveModelBehavior).
    User::insert(user::ActiveModel {
        email: Set(payload.email),
        password: Set(hashed_pwd),
        blocked: Set(false),
        is_admin: Set(is_admin),
        ..Default::default()
    })
    .exec(&state.db)
    .await?;

    Ok(StatusCode::CREATED)
}

/// Verifies credentials and returns a fresh token pair.
async fn login(
    State(state): State<AppState>,
    ValidatedJson(payload): ValidatedJson<LoginRequest>,
) -> AppResult<Json<TokenPair>> {
    // Find the user, hiding whether it was missing.
    let user = User::find_by_email(&payload.email)
        .one(&state.db)
        .await?
        .ok_or(AppError::Unauthorized)?;

    // Constant-time-ish password verification against the stored hash.
    let parsed_hash = PasswordHash::new(&user.password).map_err(|_| AppError::Unauthorized)?;
    Argon2::default()
        .verify_password(payload.password.as_bytes(), &parsed_hash)
        .map_err(|_| AppError::Unauthorized)?;

    // Reject blocked accounts with 403 after verifying credentials.
    if user.blocked {
        return Err(AppError::Forbidden);
    }

    Ok(Json(issue_and_store_tokens(&state, user.id).await?))
}

/// Exchanges a valid refresh token for a new pair (rotation). The presented
/// token is revoked atomically; reusing an already-revoked token revokes every
/// active refresh token for that user.
async fn refresh(
    State(state): State<AppState>,
    ValidatedJson(payload): ValidatedJson<RefreshTokenRequest>,
) -> AppResult<Json<TokenPair>> {
    // Decode and verify the refresh token itself.
    let claims = jwt::decode_token(
        &state.config.jwt,
        &payload.refresh_token,
        TokenType::Refresh,
    )?;

    // Ensure the token exists in the DB and belongs to the subject user.
    let stored = RefreshToken::find_by_id(claims.jti)
        .one(&state.db)
        .await?
        .ok_or(AppError::Unauthorized)?;
    if stored.user_id != claims.sub {
        return Err(AppError::Unauthorized);
    }

    // Atomically revoke it; failure means it was already used/revoked.
    if refresh_token::revoke(&state.db, claims.jti)
        .await?
        .rows_affected
        == 0
    {
        // Token reuse: revoke all sessions for this user.
        refresh_token::revoke_all_for_user(&state.db, claims.sub).await?;
        return Err(AppError::Unauthorized);
    }

    // Issue and persist a replacement pair.
    Ok(Json(issue_and_store_tokens(&state, claims.sub).await?))
}

/// Revokes the presented refresh token.
async fn logout(
    State(state): State<AppState>,
    ValidatedJson(payload): ValidatedJson<RefreshTokenRequest>,
) -> AppResult<StatusCode> {
    // Verify the refresh token, then revoke its DB row (idempotent).
    let claims = jwt::decode_token(
        &state.config.jwt,
        &payload.refresh_token,
        TokenType::Refresh,
    )?;
    refresh_token::revoke(&state.db, claims.jti).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Returns the currently authenticated user's profile.
async fn me(auth: AuthUser) -> Json<UserResponse> {
    Json(auth.0.into())
}

/// Generates a token pair and persists the refresh token row keyed by its jti.
async fn issue_and_store_tokens(state: &AppState, user_id: Uuid) -> AppResult<TokenPair> {
    let pair = jwt::issue_token_pair(&state.config.jwt, user_id)?;

    refresh_token::Entity::insert(refresh_token::ActiveModel {
        id: Set(pair.refresh_jti),
        user_id: Set(user_id),
        expires_at: Set(pair.refresh_expires_at.fixed_offset()),
        revoked: Set(false),
        created_at: Set(Utc::now().fixed_offset()),
    })
    .exec(&state.db)
    .await?;

    Ok(pair)
}
