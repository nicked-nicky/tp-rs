use sea_orm::{ConnectOptions, Database, DatabaseConnection, DbErr};

use crate::config::AppConfig;

/// Connects to PostgreSQL with a small pool; SQL logging is dev-only.
pub async fn connect(config: &AppConfig) -> Result<DatabaseConnection, DbErr> {
    let mut options = ConnectOptions::new(config.database.url());
    options
        .max_connections(10)
        .sqlx_logging(!config.environment.is_production());

    Database::connect(options).await
}
