use tp_rs::{config::AppConfig, db, routes, state::AppState, telemetry};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Set up logging, load config, and open the database connection.
    telemetry::init();

    let config = AppConfig::from_env();
    let address = config.address();

    let db = db::connect(&config).await?;
    // Ensure tables for all entities exist (syncs schema without migrations).
    db.get_schema_registry("tp-rs::entity::*").sync(&db).await?;
    // Build router state and bind the HTTP listener.
    let state = AppState::new(config, db);
    let app = routes::router(state);

    let listener = tokio::net::TcpListener::bind(&address).await?;

    tracing::info!(%address, "server listening");

    // Serve until the process exits.
    axum::serve(listener, app).await?;

    Ok(())
}
