# PricePulse API (Node + Express)

Replaces the FastAPI backend in `../backend`, against the **same** Supabase
database. Stack: TypeScript, Express 5, Prisma 7 (`pg` adapter), zod,
bcryptjs, jsonwebtoken, Vitest + Supertest.

Status: step 2 of the migration. Auth and schema are done; product, search,
listings, price, history and dashboard routes come in steps 3–4. On start the
server checks the database has sql/001 and sql/003 applied, and exits if not.

## Local development

```powershell
cd server
copy .env.example .env      # fill in DATABASE_URL, JWT_SECRET_KEY, CORS_ORIGINS
npm install                 # also needed after pulling: runs nothing against the DB
npm run prisma:generate     # builds the client from prisma/schema.prisma; no DB connection
npm run dev
```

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

## Live database runbook (you run these; nothing here was run against Supabase)

Set the connection string only in your shell, never in a file that's committed:
`$env:LIVE_DB_URL` (direct or session-pooler string) and
`$env:PSQL = "C:\Program Files\PostgreSQL\18\bin"`. Every script below is one
transaction, safe to re-run, and deletes no data.

1. **Backup** (custom format; keep the file private, it contains user data):
   ```powershell
   & "$env:PSQL\pg_dump.exe" --format=custom --no-owner --no-privileges --schema=public -d "$env:LIVE_DB_URL" -f "pricepulse-backup-$(Get-Date -Format yyyyMMdd-HHmm).dump"
   & "$env:PSQL\pg_restore.exe" --list "pricepulse-backup-<stamp>.dump" | Select-Object -First 20
   ```
2. **Close the Data API (urgent):** run `sql/002_check_exposure.sql` (read-only) and
   confirm `owner` is `postgres` or `checked_as_bypassrls` is true. Then run:
   ```powershell
   & "$env:PSQL\psql.exe" -X -v ON_ERROR_STOP=1 -d "$env:LIVE_DB_URL" -f sql/002_enable_rls.sql
   ```
   Re-run the check: every row should show `rls_enabled = true` and all four
   `anon_*`/`authed_*` columns `false`. The FastAPI backend keeps working.
3. **Slug and history owner:** `sql/001_slug_and_search_history_user.sql`, then
   `sql/001_verify.sql` (expect `0, 0, true, true`).
4. **products.id to INTEGER:** `sql/003_products_id_integer.sql`. The Express
   server refuses to start until 001 and 003 have run.
5. **Passwords:** `npm run hash-passwords` (dry run), then
   `npm run hash-passwords -- --apply`, with `DATABASE_URL` set to the live
   database in your shell. All 12 live users currently have plain-text passwords.

Use `psql -f` with `ON_ERROR_STOP=1` as shown, not the SQL editor: if a step fails,
psql stops and the whole transaction rolls back.

Restore, if ever needed: `pg_restore --clean --if-exists --no-owner -d <url> <file>`.
That overwrites the tables, so check first.
