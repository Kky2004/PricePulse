# PricePulse API (Node + Express)

Replaced the old FastAPI backend (removed from the repo; its last version is in
git history, e.g. commit `d8c2689`), against the **same** Supabase
database. Stack: TypeScript, Express 5, Prisma 7 (`pg` adapter), zod,
bcryptjs, jsonwebtoken, Vitest + Supertest.

Status: step 5 of the migration. Every route the frontend uses is ported
(tests/frontendContract.test.ts) and the frontend has been run against it
locally. Catalogue writes (POST /products, POST/PUT/DELETE /listings,
POST /price-history) are admin-only: users listed in `ADMIN_USER_IDS`. Others
get 403. Search history stays per user, admins included.
On start the server checks the database has sql/001 and sql/003 applied, and
exits if not. Not ported (unused by the frontend): /test-db, /best-deal.

## Local development

```powershell
cd server
copy .env.example .env      # fill in DATABASE_URL, JWT_SECRET_KEY, CORS_ORIGINS
npm install                 # also needed after pulling: runs nothing against the DB
npm run prisma:generate     # builds the client from prisma/schema.prisma; no DB connection
npm run dev
```

### Running the whole app locally on fake data

Start the local Postgres with `npm run db:start` (data in `$HOME\.pricepulse\pgdata`,
port 55432; `npm run db:stop` stops it). It survives restarts of the terminal and of
Claude sessions; run `db:start` again after rebooting. The first time, create a
`pricepulse_dev` database with the live schema and fill it with sample data.
`seed:dev` wipes it first and refuses anything but a localhost database named `*_dev`.

```powershell
npm run db:start
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
& $psql -h localhost -p 55432 -U postgres -c "CREATE DATABASE pricepulse_dev"
foreach ($f in "tests\sql\baseline_live_schema.sql", "sql\001_slug_and_search_history_user.sql", "sql\003_products_id_integer.sql") {
  & $psql -X -v ON_ERROR_STOP=1 -h localhost -p 55432 -U postgres -d pricepulse_dev -f $f
}
# .env: DATABASE_URL=postgresql://postgres@localhost:55432/pricepulse_dev
#       ADMIN_USER_IDS=00000000-0000-4000-8000-00000000a001 (the demo admin)
npm run seed:dev
npm run dev                          # API on :8000
```

Then in `frontend/`: `VITE_API_BASE_URL=http://localhost:8000` in `.env.local`,
and `npm run dev` (port 3000). The demo logins are listed at the top of
`scripts/seed-dev.ts`.

## Tests (disposable local Postgres only)

Tests drop and recreate databases named `*_test` and refuse any non-local
host. They need a throwaway Postgres on `localhost:55432` with trust auth, for example
with the PostgreSQL 18 binaries (stop it with `pg_ctl -D <dir> stop`):

```powershell
& "C:\Program Files\PostgreSQL\18\bin\initdb.exe" -D $env:TEMP\pp-pg -U postgres -A trust -E UTF8
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D $env:TEMP\pp-pg -o "-p 55432 -c listen_addresses=localhost" -l $env:TEMP\pp-pg.log start
copy .env.test.example .env.test
npm test
```

## Supabase connection on Render

Use the **session pooler** string (Supabase → Connect → Session pooler, port 5432,
user `postgres.<project-ref>`, host `aws-0-<region>.pooler.supabase.com`) as `DATABASE_URL`.

- Direct (`db.<ref>.supabase.co`) is IPv6-only without Supabase's paid IPv4
  add-on, and Render has no outbound IPv6, so it won't connect from Render.
- Transaction pooler (port 6543) is meant for serverless code that opens many short
  connections. This is one long-running process with a small pool, so session mode
  fits, keeps normal Postgres session behaviour, and avoids prepared-statement
  issues. Prisma's `pgbouncer=true` flag is **not** needed in session mode.
- Keep `DB_POOL_MAX` small (default 5). Session-mode clients count against the
  project's pooler limit, and each Render instance opens its own pool.
- No `directUrl`/`DIRECT_URL` is configured: the Prisma CLI is never run against Supabase.

## Timestamps

`*_at` columns are `timestamp without time zone` and are read as **UTC**
(decided 2026-12-14). The database `TimeZone` is UTC, so new rows written by
`DEFAULT now()` are UTC. Existing rows were imported at whole-minute/day
precision and are left unchanged. The API returns ISO strings ending in `Z`.
`products.created_at` is a `DATE` and is returned as `YYYY-MM-DD`.

## Live database runbook (you run these; nothing here was run against Supabase)

Set the connection string only in your shell, never in a committed file:
`$env:LIVE_DB_URL` (direct or session-pooler string, user `postgres`) and
`$env:PSQL = "C:\Program Files\PostgreSQL\18\bin"`. Every SQL file is one
transaction, safe to re-run, and deletes no data. Use `psql -f` with
`ON_ERROR_STOP=1` as shown, not the SQL editor: a failed step stops psql and rolls
the whole file back. Run them as `postgres` (002 changes `postgres`'s default privileges).

### Part A: now, while the old FastAPI app is still live

The old app (commit `06d2123`) was run locally against a copy of the live schema
before and after 001 + 002 + 003: 31 requests, identical responses (see
"Compatibility check" below). None of these steps touch passwords.

1. **Backup** (custom format; keep it private, it contains user data):
   ```powershell
   & "$env:PSQL\pg_dump.exe" --format=custom --no-owner --no-privileges --schema=public -d "$env:LIVE_DB_URL" -f "pricepulse-backup-$(Get-Date -Format yyyyMMdd-HHmm).dump"
   & "$env:PSQL\pg_restore.exe" --list "pricepulse-backup-<stamp>.dump" | Select-Object -First 20
   ```
2. **Close the Data API (urgent):** run `sql/002_check_exposure.sql` (read-only) and
   confirm `owner` is `postgres` on every table. Then:
   ```powershell
   & "$env:PSQL\psql.exe" -X -v ON_ERROR_STOP=1 -d "$env:LIVE_DB_URL" -f sql/002_enable_rls.sql
   ```
   Re-run the check: `rls_enabled = true` and all four `anon_*`/`authed_*` columns `false`.
3. **Slug and history owner:** `sql/001_slug_and_search_history_user.sql`, then
   `sql/001_verify.sql` (expect `0, 0, true, true`).
4. **products.id to INTEGER:** `sql/003_products_id_integer.sql`.

### Optional: use the sample catalogue on the live site

`sql/004_replace_catalogue.sql` replaces every product, store listing and price record
with the local sample catalogue (same ids, so the photos match). Users, passwords and
search history are not touched. It is generated from the local `_dev` database by
`npm run export-catalogue` (re-run it after changing `seed-dev.ts`). One transaction;
it checks that 001 and 003 are applied and that the row counts match before committing.
Back up first (step 1), then:
```powershell
& "$env:PSQL\psql.exe" -X -v ON_ERROR_STOP=1 -d "$env:LIVE_DB_URL" -f sql/004_replace_catalogue.sql
```
Undo: restore the backup.

### Part B: at cutover, when the Express server replaces the old app

The old app compares plain-text passwords; the Express server only accepts
bcrypt hashes. So hashing must happen **at** the switch: hashing earlier locks
everyone out of the old app, hashing later locks everyone out of the new one.
Do this at a quiet time; logins fail for the few minutes between steps 6 and 8.

5. Deploy the Express server as its own Render service (env from
   `.env.example`, a **new** `JWT_SECRET_KEY`). It refuses to start unless
   001 and 003 have been applied. Check `GET /` responds. Set
   `ADMIN_USER_IDS` to your own `users.id` (`select id from users where
   email = '...'`); left empty, nobody can add products or prices.
6. Redeploy the frontend with `VITE_API_BASE_URL` set to the Express URL.
7. Suspend the old FastAPI service, so nothing writes plain-text passwords any more.
8. Hash the passwords, with `$env:DATABASE_URL` set to the live database in this shell only:
   ```powershell
   npm run hash-passwords               # dry run: counts only
   npm run hash-passwords -- --apply
   npm run hash-passwords               # expect "Plain text: 0" (or only >72-byte ones)
   ```
9. Everyone logs in again: old tokens were signed with the old app's hard-coded
   key, which is public in git history, and must never be reused.

Rollback after step 8: the old app can't check hashes, so roll back to the
Phase 0 FastAPI code (bcrypt), not the old one; or restore the backup.

Restore, if ever needed: `pg_restore --clean --if-exists --no-owner -d <url> <file>`.
That overwrites the tables, so check first.

## Compatibility check (old app vs 001–003)

Done once on 2026-12-14, locally: the deployed FastAPI code was run against two
copies of the live schema with the same data, one untouched and one after
001 + 002 + 003, connected as a non-superuser table owner (like `postgres` on
Supabase). The same 31 requests (all reads the frontend uses, signup, plain-text
login, history writes, listing and price writes) gave identical responses.
Four routes crash with a 500 before and after alike (`/search`,
`/search/suggestions`, `/best-deal`, `POST /products`); those bugs predate
this work. The old app uses psycopg2 without server-side prepared statements,
so 003's column type change can't break its cached plans.
