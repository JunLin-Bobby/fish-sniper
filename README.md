# FishSniper

![FishSniper](images/logo.png)

> Auth-first rebuild in progress. Google identity is linked to an internal Supabase
> user, and the dashboard now includes hourly weather for freshwater fishing spots.

Live demo: https://fish-sniper.pages.dev | Backend: Railway | Frontend: Cloudflare Pages

AI collaboration and current product/architecture/UI guidance: [context/README.md](context/README.md).

---

## What works now

1. Sign in with Google (authorization code + PKCE).
2. Backend exchanges the code at `POST /auth/google/exchange` and verifies the Google `id_token`.
3. Backend upserts a `users` row by `google_sub` and signs a FishSniper JWT whose `sub` is the internal user UUID.
4. Protected routes validate `Authorization: Bearer <token>` and load the current user from Supabase.
5. The signed-in dashboard calls `GET /api/v1/me` to validate the saved session.
6. One Open-Meteo request supplies the daily weather summary, air temperature and
   pressure charts, and an hourly table with rain probability, wind and gusts.
7. Private catch logs support create, paginated list, detail, edit and confirmed deletion.
   See the [database migration guide](context/local-development.md#資料庫-migration) for setup.

---

## Tech stack

| Layer | Choices |
|-------|---------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Recharts |
| Backend | Python 3.11, FastAPI, Pydantic v2 |
| Data | Supabase Postgres + Data API (backend-only secret key) |
| Auth | Google OAuth 2.0 + PKCE (server-side token exchange + JWKS) |
| Infra | Railway (backend), Cloudflare Pages (frontend) |
