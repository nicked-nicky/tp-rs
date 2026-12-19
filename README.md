# tp-rs

A minimal full-stack template: an Axum + SeaORM (Postgres) API with JWT
authentication, plus a React + Vite + Tailwind CSS frontend.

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
├── extractors.rs    # ValidatedJson, AuthUser, AdminUser extractors
├── jwt.rs           # JWT claims, HS256 encode/decode, token pair issuing
├── entity/          # SeaORM entities
│   ├── user.rs
│   └── refresh_token.rs
├── dto/             # request/response payloads (camelCase JSON)
│   ├── admin.rs
│   ├── auth.rs
│   └── user.rs
└── routes/          # HTTP handlers + router wiring
    ├── admin.rs
    ├── auth.rs
    ├── health.rs
    └── static_files.rs  # serves built frontend from public/ with SPA fallback

frontend/            # React + Vite + Tailwind SPA
├── index.html
├── vite.config.ts   # proxies /api to the backend, builds into ../public
└── src/
    ├── main.tsx
    ├── App.tsx      # routing + session bootstrap
    ├── api/         # fetch client: token cookies, automatic refresh
    ├── components/  # layout and shared UI primitives
    ├── hooks/       # client-side path routing
    ├── pages/       # AuthPage, GeneralPage, AdminPage
    └── shared/      # API DTO types

http/                # REST Client request examples (health, auth, admin)
public/              # built frontend output (generated, gitignored)
```

## Requirements

- Rust (edition 2024)
- Node.js + npm
- PostgreSQL (or Docker Compose to run it locally)
- `make` (optional; the Makefile wraps the common commands)

## Setup

```sh
make setup   # creates .env, starts Postgres, installs deps, builds frontend
make dev     # runs the backend and Vite dev server together
```

Or manually:

```sh
cp .env.example .env   # then edit the values
make db-up             # or start Postgres yourself
npm --prefix frontend install
cargo run              # API on http://localhost:3000
```

In development, run the frontend with `npm --prefix frontend run dev`; Vite
serves it on `http://localhost:5173` and proxies `/api` to the backend on port
`3000`.

For a production-style run, `make build` builds the frontend into `public/` and
compiles the release backend. The backend then serves the frontend at `/` (with
an SPA fallback to `index.html`) alongside the API.

Make targets:

| Target                   | Description                                                  |
| ------------------------ | ------------------------------------------------------------ |
| `make setup`             | Create `.env`, start Postgres, install deps, build frontend  |
| `make env`               | Create `.env` from `.env.example` if missing                 |
| `make deps`              | Fetch Rust crates and install npm packages                   |
| `make db-up` / `db-down` | Start / stop Postgres with Docker Compose                    |
| `make dev`               | Run backend and Vite dev server together                     |
| `make dev-backend`       | Run backend only (`cargo run`)                               |
| `make dev-frontend`      | Run Vite dev server only                                     |
| `make build`             | Build frontend into `public/` and release backend            |
| `make build-frontend`    | Build frontend into `public/`                                |
| `make build-backend`     | Build backend (`cargo build --release`)                      |
| `make check`             | Run `cargo check` and the frontend TypeScript build          |
| `make lint`              | Run Clippy and frontend ESLint                               |
| `make fmt`               | Check Rust formatting                                        |
| `make test`              | Run cargo tests                                              |
| `make clean`             | Remove Cargo and generated frontend artifacts                |

Run `make help` for the full list.

## Configuration

Environment variables (dev defaults in parentheses):

| Variable         | Description                    |
| ---------------- | ------------------------------ |
| `HOST`           | bind address (`127.0.0.1`)     |
| `PORT`           | bind port (`3000`)             |
| `ENVIRONMENT`    | `development` / `production`   |
| `PGSQL_HOST`     | database host (`localhost`)    |
| `PGSQL_PORT`     | database port (`5432`)         |
| `PGSQL_USERNAME` | database user (`postgres`)     |
| `PGSQL_PASSWORD` | database password (`postgres`) |
| `PGSQL_DB`       | database name (`postgres`)     |

JWT settings:

| Variable               | Description                                                    |
| ---------------------- | -------------------------------------------------------------- |
| `JWT_SECRET`           | HS256 signing secret, min 32 bytes (dev default)               |
| `JWT_ACCESS_TTL_SECS`  | Access token lifetime in seconds (`900` = 15m)                 |
| `JWT_REFRESH_TTL_SECS` | Refresh token lifetime in seconds (`604800` = 7d)              |
| `ADMIN_EMAIL`          | Optional; this email becomes admin on registration             |

In production every variable except `ADMIN_EMAIL` is required; dev mode falls
back to the defaults above.

## API

All endpoints live under `/api/v1`. Request and response JSON fields use
`camelCase`; errors are returned as `{ "error": "message" }`.

- `GET /` — serves the built frontend from `public/` (SPA fallback to `index.html`)
- `GET /api/v1/health` — pings the database, returns `{ "status": "ok" }`
- `POST /api/v1/auth/register` — create a user (email + password, Argon2 hashed; returns `201`)
- `POST /api/v1/auth/login` — returns `{ accessToken, refreshToken, tokenType, expiresIn }`
- `POST /api/v1/auth/refresh` — body `{ "refreshToken": "..." }`; rotates the refresh token and returns a new pair (`200`)
- `POST /api/v1/auth/logout` — body `{ "refreshToken": "..." }`; revokes that refresh token (`204`, idempotent)
- `GET /api/v1/auth/me` — protected with `Authorization: Bearer <access_token>`; returns `{ id, email, blocked, isAdmin }`
- `GET /api/v1/admin/users` — admin only; returns the first 50 users
- `PATCH /api/v1/admin/users/{id}` — admin only; body `{ "blocked": true | false }`; returns `204`, blocking also revokes the user's refresh tokens

Tokens are compact: `sub` (user UUID), `iat`, `exp`, `jti`, and `typ`
(`access` / `refresh`). Refresh tokens are stored by `jti` in `refresh_tokens`
so they can be rotated and revoked; reusing a revoked token revokes all of that
user's sessions. `AuthUser` loads the user from the DB on each request, so
blocking takes effect immediately for access tokens too, and blocked accounts
receive `403` instead of `401` on both protected endpoints and login (login
verifies the password before reporting that the account is blocked).

See the files in `http/` for request examples (`health.http`, `auth.http`,
`admin.http`).

## Frontend

The SPA in `frontend/` provides `/login`, `/register`, `/general`, and an
admin-only `/admin` user management page. The API client in
`frontend/src/api/client.ts` stores tokens in browser cookies (`accessToken`,
`refreshToken`), attaches the bearer token to protected requests, and
automatically refreshes the session once on `401`. See `frontend/README.md` for
frontend-specific details.

## Adding a feature

1. Add the entity in `src/entity/`.
2. Add request/response types in `src/dto/` (use `#[serde(rename_all = "camelCase")]` to match the API convention).
3. Add handlers in `src/routes/` and wire them into `routes::router`.
4. Return `AppResult<T>` from handlers so errors map to JSON responses.
5. Update the matching TypeScript types in `frontend/src/shared/` and the client in `frontend/src/api/` if the frontend needs the endpoint.
6. Add request examples to `http/` and document the endpoint here.
