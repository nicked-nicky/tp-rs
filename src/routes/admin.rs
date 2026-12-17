use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, patch},
};
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter, QuerySelect, sea_query::Expr};
use uuid::Uuid;

use crate::{
    dto::{admin::UpdateUserRequest, user::UserResponse},
    entity::{
        refresh_token,
        user::{self, Entity as User},
    },
    error::{AppError, AppResult},
    extractors::{AdminUser, ValidatedJson},
    state::AppState,
};

/// Maximum number of users returned by the list endpoint.
const USERS_PAGE_SIZE: u64 = 50;

/// Admin endpoints; every handler requires `AdminUser` authentication.
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/users", get(list_users))
        .route("/users/{id}", patch(update_user))
}

/// Returns up to `USERS_PAGE_SIZE` users.
async fn list_users(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> AppResult<Json<Vec<UserResponse>>> {
    let users = User::find().limit(USERS_PAGE_SIZE).all(&state.db).await?;
    Ok(Json(users.into_iter().map(Into::into).collect()))
}

/// Blocks or unblocks a user. Blocking also revokes their refresh tokens and
/// makes `AuthUser` reject their access tokens immediately.
async fn update_user(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(user_id): Path<Uuid>,
    ValidatedJson(payload): ValidatedJson<UpdateUserRequest>,
) -> AppResult<StatusCode> {
    // Update the blocked flag; no rows means the user id doesn't exist.
    let updated = User::update_many()
        .col_expr(user::Column::Blocked, Expr::value(payload.blocked))
        .filter(user::Column::Id.eq(user_id))
        .exec(&state.db)
        .await?;

    if updated.rows_affected == 0 {
        return Err(AppError::NotFound);
    }

    // Blocking also kills every active refresh token for that user.
    if payload.blocked {
        refresh_token::revoke_all_for_user(&state.db, user_id).await?;
    }

    Ok(StatusCode::NO_CONTENT)
}
