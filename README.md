# tp-rs

A minimal Axum + SeaORM server template.

## Layout

```
src/
├── main.rs          # binary entrypoint: tracing, config, db, serve
├── lib.rs           # library root (module wiring, enables integration tests)
├── config.rs        # env parsing + AppConfig / DatabaseConfig
├── telemetry.rs     # tracing subscriber setup
├── db.rs            # database connection
├── state.rs         # shared AppState (config + db)
├── error.rs         # AppError + AppResult (IntoResponse)
├── jwt.rs           # JWT claims, HS256 encode/decode, token pair issuing
├── entity/          # SeaORM entities
│   ├── user.rs
│   └── refresh_token.rs
├── dto/             # request/response payloads
│   ├── admin.rs
│   ├── auth.rs
│   └── user.rs
└── routes/          # HTTP handlers + router wiring
    ├── admin.rs
    ├── auth.rs
    └── health.rs
```

## Setup

```sh
cp .env.example .env   # then edit the values
cargo run
```

Environment variables (dev defaults in parentheses):

| Variable         | Description                  |
| ---------------- | ---------------------------- |
| `HOST`           | bind address (`127.0.0.1`)   |
| `PORT`           | bind port (`3000`)           |
| `ENVIRONMENT`    | `development` / `production` |
| `PGSQL_HOST`     | database host (`localhost`)  |
| `PGSQL_PORT`     | database port (`5432`)       |
| `PGSQL_USERNAME` | database user (`postgres`)   |
| `PGSQL_PASSWORD` | database password (`postgres`) |
| `PGSQL_DB`       | database name (`postgres`)   |

JWT settings:

| Variable                | Description                                      |
| ----------------------- | ------------------------------------------------ |
| `JWT_SECRET`            | HS256 signing secret, min 32 bytes (dev default) |
| `JWT_ACCESS_TTL_SECS`   | Access token lifetime in seconds (`900` = 15m)   |
| `JWT_REFRESH_TTL_SECS`  | Refresh token lifetime in seconds (`604800` = 7d)|
| `ADMIN_EMAIL`           | Optional; this email becomes admin on registration |

In production every variable except `ADMIN_EMAIL` is required; dev mode falls back to the defaults above.

## Endpoints

- `GET /health` — pings the database, returns `{ "status": "ok" }`
- `POST /api/v1/auth/register` — create a user (email + password, Argon2 hashed)
- `POST /api/v1/auth/login` — returns `{ access_token, refresh_token, token_type, expires_in }`
- `POST /api/v1/auth/refresh` — body `{ "refresh_token": "..." }`; rotates the refresh token and returns a new pair
- `POST /api/v1/auth/logout` — body `{ "refresh_token": "..." }`; revokes that refresh token (`204`)
- `GET /api/v1/auth/me` — protected with `Authorization: Bearer <access_token>`; returns `{ id, email, blocked, is_admin }`
- `GET /api/v1/admin/users` — admin only; returns the first 50 users
- `PATCH /api/v1/admin/users/{id}` — admin only; body `{ "blocked": true | false }`; blocking also revokes the user's refresh tokens

Tokens are compact: `sub` (user UUID), `iat`, `exp`, `jti`, and `typ` (`access` / `refresh`). Refresh tokens are stored by `jti` in `refresh_tokens` so they can be rotated and revoked; reusing a revoked token revokes all of that user's sessions. `AuthUser` loads the user from the DB on each request, so blocking takes effect immediately for access tokens too. See `http/auth.http` for request examples.

## Adding a feature

1. Add the entity in `src/entity/`.
2. Add request/response types in `src/dto/`.
3. Add handlers in `src/routes/` and wire them into `routes::router`.
4. Return `AppResult<T>` from handlers so errors map to JSON responses.
