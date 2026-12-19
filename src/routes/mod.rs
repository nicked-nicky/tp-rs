use axum::{Router, routing::get};
use tower_http::trace::TraceLayer;

use crate::state::AppState;

pub mod admin;
pub mod auth;
pub mod health;
pub mod static_files;

/// Registers all HTTP routes and attaches shared state plus request tracing.
pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/api/v1/health", get(health::check))
        .nest("/api/v1/auth", auth::router())
        .nest("/api/v1/admin", admin::router())
        .fallback_service(static_files::router())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
