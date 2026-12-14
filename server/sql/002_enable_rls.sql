-- 002: close the Supabase Data API on every public table.  FOR REVIEW: not run.
--
-- Why: with RLS off, anyone with the project's publishable/anon key (it ships
-- in browsers by design, and was also committed to this repo) can call
-- https://<ref>.supabase.co/rest/v1/<table> and read or change rows,
-- including users.email and users.password_hash.
--
-- What it does:
--   1. Enables RLS with NO policies on all six tables. For the anon and
--      authenticated roles that means: no rows visible, no writes allowed.
--   2. Revokes table and sequence privileges from anon and authenticated
--      (defence in depth: two locks, not one).
--   3. Stops Supabase's default grants from exposing tables created later.
--
-- What it does NOT affect: the Express server and the old FastAPI backend.
-- They connect as `postgres`, which owns these tables (check owner and
-- checked_as_bypassrls in 002_check_exposure.sql first). Owners bypass RLS
-- unless it is FORCEd, and this script does not force it. Nothing in this
-- project uses supabase-js or the Data API.
--
-- Safe to re-run. One transaction. Deletes no data.
-- Undo: ALTER TABLE ... DISABLE ROW LEVEL SECURITY; GRANT ... TO anon, authenticated;

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.users            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_history    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_history   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alembic_version  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.users, public.products, public.product_listings,
  public.price_history, public.search_history, public.alembic_version
FROM anon, authenticated;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- Future tables and sequences created by `postgres` in public: no automatic
-- grants to the Data API roles.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

COMMIT;
