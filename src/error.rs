use axum::{
    Json,
    extract::rejection::JsonRejection,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::json;
use validator::ValidationErrors;

/// Application-wide error type; converted into JSON HTTP responses.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Database(#[from] sea_orm::DbErr),

    #[error("bad request: {0}")]
    BadRequest(String),

    #[error("unauthorized")]
    Unauthorized,

    #[error("forbidden")]
    Forbidden,

    #[error("not found")]
    NotFound,

    #[error("internal error: {0}")]
    Internal(String),
}

impl IntoResponse for AppError {
    /// Maps each error variant to an HTTP status and message. Internal errors
    /// are logged in full but hidden from the client.
    fn into_response(self) -> Response {
        let (status, message) = match &self {
            Self::Database(_) | Self::Internal(_) => {
                tracing::error!(error = %self, "request failed");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal server error".to_string(),
                )
            }
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message.clone()),
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "unauthorized".to_string()),
            Self::Forbidden => (StatusCode::FORBIDDEN, "forbidden".to_string()),
            Self::NotFound => (StatusCode::NOT_FOUND, "not found".to_string()),
        };

        (status, Json(json!({ "error": message }))).into_response()
    }
}

/// Turns validator errors into a single comma-separated 400 message.
impl From<ValidationErrors> for AppError {
    fn from(err: ValidationErrors) -> Self {
        let message = err.to_string().replace('\n', ", ");
        Self::BadRequest(message)
    }
}

/// Turns JSON parse/body errors into 400 responses.
impl From<JsonRejection> for AppError {
    fn from(err: JsonRejection) -> Self {
        Self::BadRequest(err.body_text())
    }
}

/// Shorthand for handlers returning `Result<T, AppError>`.
pub type AppResult<T> = Result<T, AppError>;
