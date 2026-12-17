use axum::{Json, extract::State};
use serde_json::{Value, json};

use crate::{error::AppResult, state::AppState};

/// Health check: pings the database and returns 200 if reachable.
pub async fn check(State(state): State<AppState>) -> AppResult<Json<Value>> {
    state.db.ping().await?;

    Ok(Json(json!({ "status": "ok" })))
}
