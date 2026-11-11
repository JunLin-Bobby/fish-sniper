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
   Apply the catch-log migration below before using this feature.

---

## Tech stack

| Layer | Choices |
|-------|---------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Recharts |
| Backend | Python 3.11, FastAPI, Pydantic v2 |
| Data | Supabase Postgres + Data API (backend-only secret key) |
| Auth | Google OAuth 2.0 + PKCE (server-side token exchange + JWKS) |
| Infra | Railway (backend), Cloudflare Pages (frontend) |

---

## Project structure

```txt
backend/
  app/
    main.py         FastAPI app factory, middleware, router registration
    core/           Settings and environment configuration
    auth/           Google OAuth exchange, JWT, auth schemas and routes
    db/             Shared Supabase REST transport and database errors only
    storage/        Shared private Storage HTTP transport (no catch business rules)
    users/          Current-user API, schemas, concrete Supabase repository and DI
    fish_species/   Official bilingual species catalog and data access
    catch_logs/     Private catches, photo processing, publication and recoverable cleanup
    weather/        Hourly weather, location search, interchangeable cache
  tests/            pytest coverage for auth, weather, species, catches and photo recovery

frontend/
  src/
    app/            React app composition and routes
    auth/           Sign-in pages, auth UI, hooks, OAuth lib, auth API calls
    api/            Shared JSON/multipart HTTP client and Bearer authentication
    config/         Public runtime environment readers
    i18n/           English/Traditional Chinese strings and language switcher
    users/          Current-user API and session validation hook
    dashboard/      Rebuilt tactical dashboard baseline
    catch-logs/     Real catch forms, details, paginated list and API helpers
    fish-species/   Official catalog loading, local filtering and species combobox
    weather/        Location picker, hourly weather loading and area charts

supabase/
  migrations/       Database schema migrations

context/            Current collaboration guides and focused feature documentation
```

Repositories are owned by their feature modules: `users/` and `catch_logs/` each
contain `supabase_repository.py` (concrete data access), `dependencies.py`
(composition), and `schemas.py` (feature data models). Services directly depend on
the concrete Supabase repository, supplied through dependency injection; no separate
repository Protocol is maintained. They share `db/client.py` and `db/errors.py`;
there is no all-purpose database repository. Authentication uses the users feature's
Supabase repository and dependencies. The replaceable weather cache interface is unchanged.

---

## Frontend languages

The UI supports English (`en`) and Traditional Chinese (`zh-TW`) with i18next and
react-i18next. `frontend/src/i18n/translations.ts` contains matching translation keys
for both languages; components display them with `useTranslation()` and `t('key')`.
For dynamic text, pass variables such as `t('dashboard.signedInAs', { email })`.

The first visit follows the browser language (`zh*` selects Traditional Chinese;
otherwise English). A manual selection is saved as `fishsniper.language` in browser
`localStorage` and survives reloads in that browser. This is a frontend preference only:
it does not change Google OAuth, the JWT, Supabase user data, or API response language.

If an existing Docker development container uses the persistent `frontend_node_modules`
volume, install the new packages into that volume with
`docker compose -f docker-compose-dev.yaml run --rm --no-deps frontend npm ci` before
restarting the frontend.

## Weather forecasts

After signing in, allow browser location access or search for a place manually. The
dashboard offers today and the next six Taiwan-calendar dates. Weather comes from
[Open-Meteo](https://open-meteo.com/) and contains hourly forecast values, not live
observations. Air temperature and sea-level pressure are shown in two vertically
stacked area charts under a collapsed-by-default trend disclosure. Opening charts
does not fetch weather again. Air temperature uses a warm orange line and a zero-based Y axis
(which expands below zero for sub-zero forecasts); pressure uses a cyan line and
an automatic Y-axis range. Both curves have a translucent matching fill.
Charts use 24-hour time labels every two hours in wide containers and every four hours
in narrow containers; all hourly points remain available in tooltips. Four summary cards
show the day's most severe forecast condition, temperature range, highest hourly
rain probability and maximum wind/gust speeds. The horizontally scrollable hourly
table defaults to weather icons, air temperature, rain probability and wind speed.
A "more metrics" button reveals wind direction, gusts and pressure using the same
response. Weather names support English and Traditional Chinese;
clear-weather icons reflect day/night, missing values display a dash, and wind speeds
are normalized to m/s. Daily and hourly fields are fetched together, cached as one
response, and shared by all three UI sections through one loading hook.
The dashboard owns the selected location, date and forecast state. Desktop puts
weather and the larger water/spot preview on the left and strategy on the right;
mobile stacks summary, strategy, weather details and map. Recent logs sit below.
Desktop navigation sticks to the top, and mobile navigation stays at the bottom
with safe-area spacing. Overview, spots, strategy and logs navigate to real homepage
sections, not separate feature pages. Account details and sign-out are in the header
account menu. The AI and map panels remain clearly labelled previews with unavailable
actions disabled; they do not display invented scores or catch probabilities.
Catch logs now use real backend data rather than sample entries.

Both weather APIs require a FishSniper Bearer token:

- `GET /api/v1/weather/hourly?lat=25.15&lon=121.79&date=YYYY-MM-DD`
- `GET /api/v1/weather/locations/search?q=Keelung&language=en`

The backend uses an in-process TTL cache behind a replaceable interface. Weather
results expire after 30 minutes by default. A backend restart clears the cache. JWT expiry and forecast
cache expiry are independent. Set the optional timeouts and TTLs in `backend/.env`.
Open-Meteo's free API is for non-commercial use; review its
[terms](https://open-meteo.com/en/terms) before commercial deployment.

---

## Local setup (short)

Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to
`frontend/.env`, fill Google OAuth + Supabase + JWT values, then apply
the following migrations, in order, to the target Supabase project:

1. `supabase/migrations/202609240001_create_users.sql` (existing users setup).
2. `supabase/migrations/202610200001_create_catch_logs.sql` (new private catch logs).
3. `supabase/migrations/202610220001_catch_log_photos.sql` (private photos and transactional publication).
4. `supabase/migrations/202610260001_submission_recovery.sql` (durable submission deadlines and recovery).
5. `supabase/migrations/202610270001_fish_species_catalog.sql` (official species catalog; clears old species names).
6. `supabase/migrations/202610270002_rename_bass_display_names.sql` (rename Chinese bass labels; keep IDs and English names).
7. `supabase/migrations/202610270003_require_catch_core_fields.sql` (require explicit species/method choices; add Not sure).

For an existing project, apply only the migrations not already run, in order,
in the Supabase SQL Editor or your migration workflow.
Starting Docker does **not** apply these remote database migrations automatically.
No hosted database is modified just by changing or testing this repository.

Existing local environments using `JWT_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` remain
supported during migration. New environments should use `JWT_SECRET_KEY` and
`SUPABASE_SECRET_KEY`.

```bash
# backend
cd backend && uv sync --all-groups && uv run uvicorn app.main:app --reload

# frontend
cd frontend && npm ci && npm run dev
```

CI: `.github/workflows/ci.yml` runs backend lint/tests, frontend HTTP/date tests and frontend build.

## Private catch logs (Phase 2B)

Species, fishing method and catch time are required for new catches. Species must
be selected from the owner-maintained catalog, never free text. The catalog has
26 biological species plus one explicit "Not sure" choice; neither required choice is
preselected. Length (cm), weight (g), photos and notes are optional.
Supported methods are lure, qian-da, bottom, hand-pole, fly
fishing and other. Measurements must be finite and greater than zero; notes are
limited to 2,000 characters. Catch time is entered and displayed in the device's
time zone and sent with an explicit UTC offset/instant, independently of forecast dates.

`GET /api/v1/fish-species` requires a FishSniper Bearer token and returns the active
bilingual catalog. Create bodies require `species_id` and `fishing_method`; PATCH
may omit them but cannot explicitly clear them. Responses include the joined
`species` object for localized labels, with `is_unknown` identifying an intentional
"Not sure" choice. Unlisted/inactive new selections return 422; unchanged historical
associations remain editable. Names and one optional Chinese alias are searchable.
A single searchable combobox loads the catalog when the form opens, then filters
locally without per-keystroke API requests. Editing its text clears the previous
species ID until an option is explicitly chosen. Search keeps "Not sure" at the
bottom, but never selects it automatically. Mouse/touch selection, keyboard
navigation, Chinese IME composition and language switching are supported.
Catalog failure preserves form fields for retry; an unselected required species
cannot be submitted. No catalog write API or admin UI is provided.

Migration 7 preserves legacy null species/method values instead of guessing them.
New inserts and explicit updates to a required column are protected by database
triggers, including multipart RPCs. Legacy rows remain readable/deletable and old
upload cleanup still works. Editing through the full form requires both choices;
partial updates to unrelated fields do not rewrite historical information.

**Migration 5 intentionally removes every old free-text species name**, as approved
by the owner. It retains all catches, photos, metadata and submission receipts, and
leaves old `species_id` values null. Pause uploads, back up the database, apply only
unapplied migrations, and deploy the matching backend/frontend together; stale tabs
must refresh. Do not rerun old creation scripts or reset the hosted database.
See the [archived species catalog review and deployment notes](context/example/archive/fish-species-catalog.md); verify historical details against the current code.

New catch forms put optional photos first. The first photo's capture time is
applied when both its EXIF date and UTC offset are valid; manual date/time edits
take priority. Missing metadata never falls back to file modification time or
the second photo. HEIC previews fall back to an on-device, on-demand decoder;
original files still use the existing multipart submission and server JPEG pipeline.
No database migration or early temporary upload is introduced by this UI change.
See the [archived photo preview/time review](context/example/archive/catch-log-photo-experience.md)
and [new image-library notices](frontend/public/third-party-notices.txt).

All five `/api/v1/catch-logs` endpoints require a FishSniper Bearer token. The
backend supplies `user_id`; clients cannot override it or submit system fields.
Read, update and delete operations filter by both owner and record ID. Records
that are missing or belong to someone else both return 404. Supabase RLS is on,
client-role grants are revoked, and only the backend `service_role` receives CRUD
grants. The backend must enforce ownership because its credential bypasses RLS.

The list uses `limit` (default 20, maximum 100) and `offset`, ordered by catch time
and UUID descending. Responses contain `items`, `limit`, `offset`, and `has_more`.
The UI shows ten records per page and refreshes the first page after mutations.
Offset pages are live views, not stable snapshots if records change concurrently.
PATCH preserves omitted fields and clears optional fields with `null`; required
fields cannot be cleared. DELETE returns 204 without a JSON body.

2C/2D now adds optional photos to the same create form (up to two JPEG/PNG/HEIC,
20 MB each). Files are decoded, orientation-corrected, resized and stored as JPEG
in a private Storage bucket; originals and embedded EXIF are not retained in the
served images. Minimal server-extracted time/GPS remain private metadata and do not
overwrite submitted catch time or create a location. The new form may prefill catch
time from the first photo as described above. Map location confirmation remains out of scope.

Creation uses one multipart request to `POST /api/v1/catch-logs/with-photos`.
Send the same UUID in the `Idempotency-Key` header and `submission_id` form field.
The backend registers the operation before parsing multipart, then enforces a
45-second receive budget and a separate 30-second processing budget (configurable).
Pending catches are hidden until one PostgreSQL RPC publishes the catch and all
photos together. Storage is outside this transaction: failures initiate compensation,
with durable manifests retained for retry. A submission UUID prevents duplicate
creation after lost responses. Original JSON CRUD remains supported.

Existing-record editing currently changes text fields only; photo selection is in
the new-catch form. Photos can be viewed/deleted individually in details. Adding or
replacing photos on an existing catch is not yet implemented.

The backend retries cleanup every 60 seconds (`CATCH_CLEANUP_INTERVAL_SECONDS=0`
disables this timer). Reservations expire at their database deadline, including
operations interrupted before a catch row exists. Publication checks this deadline;
cancelled drafts retain their manifests for at least five minutes for a second
cleanup pass after potentially late uploads. You may also retry manually:

```bash
docker compose -f docker-compose-dev.yaml exec backend uv run python -m app.catch_logs.cleanup
```

The timer is not a memory queue: all work state lives in PostgreSQL. The backend
must be running for retries, or the CLI must be run. See the
[current architecture](context/architecture-context.md) and the
[archived 2C/2D implementation and code-review guide](context/example/archive/catch-logs-phase-2cd-review.md).

Shared frontend HTTP calls now have a deadline through response-body reading:
15 seconds by default, 60 seconds for photo submissions and at most 10 seconds
per recovery call. There is no 15-second slow-upload notice. Normal submissions
wait for the original response without polling. Lost/invalid responses start
automatic `POST /api/v1/catch-logs/submissions/{id}/resolve` recovery: at most
three calls in a 30-second round, with 2/5-second backoff on connection errors.
Pending work uses the server's deadline; a deadline beyond the round gets one
deferred wake-up, not continuous polling. Further transport failures wait for
online/focus/visibility events. No photos are automatically retransmitted.
Only an account-scoped operation UUID is persisted in localStorage (legacy
sessionStorage IDs are migrated). There is no form/photo snapshot or draft.
Confirmed failure resets the create form; unresolved connection failures never
pretend the catch failed. The common dashboard shows only progress and final
success/failure, with no manual check-result button or internal status codes.
Missing IDs are atomically fenced before returning failure; late requests cannot
recreate them. Browser abort is not a server rollback. Expired sessions sign out
without deleting the recovery ID. These budgets are not measured upload SLAs.
Backend logs distinguish upstream timeout types without logging secrets or file paths.

Run frontend HTTP and date tests with `cd frontend && npm test` (Node 22.6+).
Database constraint/grant checks are in `supabase/tests/catch_logs.sql`; run these
only against a disposable test database. Apply all seven migrations first; also run
`supabase/tests/catch_log_photos.sql`, `supabase/tests/submission_recovery.sql`, and
`supabase/tests/fish_species.sql` and `supabase/tests/catch_core_fields.sql`.
See the [archived upload recovery review](context/example/archive/catch-log-upload-recovery.md) for the code path,
deadline/locking rules and deployment instructions. Hosted migrations are not
automatically applied by development tests.

### Docker Desktop

After creating `backend/.env` and `frontend/.env`, start the development containers:

```bash
docker compose -f docker-compose-dev.yaml up --build
```

Open the frontend at `http://localhost:5173`; the backend health endpoint is
`http://localhost:8000/health`. Source directories are mounted into both containers,
so Vite and Uvicorn reload after local code changes.

For running development containers, check the mounted source with:

```bash
docker compose -f docker-compose-dev.yaml exec -T backend uv run ruff check .
docker compose -f docker-compose-dev.yaml exec -T backend uv run pytest
docker compose -f docker-compose-dev.yaml exec -T frontend npm test
docker compose -f docker-compose-dev.yaml exec -T frontend npm run build
```

Alternatively, run checks in disposable containers built from the current source:

```bash
docker compose -f docker-compose-dev.yaml --profile test run --rm --build backend-lint
docker compose -f docker-compose-dev.yaml --profile test run --rm --build backend-test
docker compose -f docker-compose-dev.yaml --profile test run --rm --build frontend-build
docker compose -f docker-compose-dev.yaml run --rm --no-deps --build frontend npm test
```

The test-profile services use the image's source snapshot, without development
bind mounts. There is no separate `frontend-test` service.

Dependency changes also need to update the named development volumes. Rebuilding
an image alone does not replace dependencies in an existing volume. For frontend:

```bash
docker compose -f docker-compose-dev.yaml stop frontend
docker compose -f docker-compose-dev.yaml build frontend
docker compose -f docker-compose-dev.yaml run --rm --no-deps frontend npm ci
docker compose -f docker-compose-dev.yaml up -d frontend
```

For backend dependency changes:

```bash
docker compose -f docker-compose-dev.yaml stop backend
docker compose -f docker-compose-dev.yaml build backend
docker compose -f docker-compose-dev.yaml run --rm --no-deps backend uv sync --frozen --all-groups
docker compose -f docker-compose-dev.yaml up -d backend
```

Without Docker, use the local setup above, `uv run ruff check .` and `uv run pytest`
from `backend/`, and `npm test` / `npm run build` from `frontend/`. Align with Node 22
used by Docker and CI. SQL tests require a disposable PostgreSQL database with the
Supabase roles described in the SQL test files; these checks are not included in
pytest, Compose startup, or the current CI workflow.

Stop the development environment with `docker compose -f docker-compose-dev.yaml down`. Add `--volumes` only
when you intentionally want to recreate the container-managed Python and Node dependency
volumes.

The Docker environment connects to the Supabase project configured in `backend/.env`.
A standalone PostgreSQL container is not included because the backend currently uses the
Supabase Data API rather than a direct PostgreSQL connection.
