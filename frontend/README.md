# Frontend

React 19 + Vite + Tailwind CSS single-page app for tp-rs.

## Development

From the repository root:

```sh
make dev-frontend   # or: npm --prefix frontend run dev
```

Vite serves the app on `http://localhost:5173` and proxies `/api` requests to
the backend at `http://localhost:3000` (see `vite.config.ts`).

## Build

```sh
make build-frontend   # or: npm --prefix frontend run build
```

The production build is written to `../public/` (gitignored). The backend
serves that directory at `/` with an SPA fallback to `index.html`.

## Other scripts

```sh
npm --prefix frontend run lint      # ESLint
npm --prefix frontend run preview   # preview the production build
```

## Structure

- `src/App.tsx` — session bootstrap, redirects, and page selection
- `src/api/client.ts` — fetch wrapper: cookie-backed tokens, bearer header, automatic refresh on 401
- `src/pages/` — `AuthPage` (login/register), `GeneralPage` (profile, health, session), `AdminPage` (list/block/unblock users)
- `src/shared/` — request/response TypeScript types matching the backend DTOs (camelCase JSON)
- `src/components/`, `src/hooks/` — layout, UI primitives, and path-based client routing
