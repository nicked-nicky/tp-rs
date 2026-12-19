use axum::Router;
use tower_http::services::{ServeDir, ServeFile};

/// Serves built frontend files from `public/`, falling back to `index.html`
/// so client-side routes also load the SPA.
pub fn router() -> Router {
    Router::new().fallback_service(
        ServeDir::new("public").fallback(ServeFile::new("public/index.html")),
    )
}
