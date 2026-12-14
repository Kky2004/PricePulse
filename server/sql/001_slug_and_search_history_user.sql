-- 001: products.slug + search_history.user_id
--
-- Safe to run more than once: every step checks before it changes anything.
-- Runs in ONE transaction: if any step fails, nothing is changed.
-- Deletes nothing. Existing search_history rows keep user_id = NULL.
-- Equivalent to the old Alembic revisions c371231d6fff + a1f3c9d2e7b4, so
-- databases that already ran those are left as they are.

BEGIN;

-- Don't queue behind a long-running query on the live app; fail fast instead.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1. Columns -----------------------------------------------------------------
ALTER TABLE public.products       ADD COLUMN IF NOT EXISTS slug    varchar;
ALTER TABLE public.search_history ADD COLUMN IF NOT EXISTS user_id uuid;

-- 2. Backfill empty slugs (before the unique index, so the index can't fail
--    on rows this script creates). Slug = lowercase title, runs of anything
--    that isn't a-z/0-9 become one "-". On a clash the row id is appended,
--    then a counter, so every result is unique.
DO $$
DECLARE
  r         record;
  base      text;
  candidate text;
  n         int;
BEGIN
  FOR r IN
    SELECT id, title FROM public.products
    WHERE slug IS NULL OR btrim(slug) = ''
    ORDER BY id
  LOOP
    base := btrim(regexp_replace(lower(coalesce(r.title, '')), '[^a-z0-9]+', '-', 'g'), '-');
    base := left(base, 80);
    base := btrim(base, '-');
    IF base = '' THEN
      base := 'product';
    END IF;

    candidate := base;
    IF EXISTS (SELECT 1 FROM public.products WHERE slug = candidate AND id <> r.id) THEN
      candidate := base || '-' || r.id;
    END IF;
    n := 1;
    WHILE EXISTS (SELECT 1 FROM public.products WHERE slug = candidate AND id <> r.id) LOOP
      n := n + 1;
      candidate := base || '-' || r.id || '-' || n;
    END LOOP;

    UPDATE public.products SET slug = candidate WHERE id = r.id;
  END LOOP;
END $$;

-- 3. Unique index on slug, unless an equivalent unique index already exists
--    (under any name).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.products'::regclass
      AND i.indisunique
      AND i.indnkeyatts = 1
      AND a.attname = 'slug'
      AND i.indpred IS NULL
  ) THEN
    CREATE UNIQUE INDEX ix_products_slug ON public.products (slug);
  END IF;
END $$;

-- 4. Index on search_history.user_id, unless one already leads with it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE i.indrelid = 'public.search_history'::regclass
      AND a.attname = 'user_id'
  ) THEN
    CREATE INDEX ix_search_history_user_id ON public.search_history (user_id);
  END IF;
END $$;

-- 5. Foreign key search_history.user_id -> users.id, unless one exists.
--    ON DELETE CASCADE: deleting an account deletes its search history.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.search_history'::regclass
      AND c.contype = 'f'
      AND c.confrelid = 'public.users'::regclass
      AND array_length(c.conkey, 1) = 1
      AND a.attname = 'user_id'
  ) THEN
    ALTER TABLE public.search_history
      ADD CONSTRAINT fk_search_history_user_id_users
      FOREIGN KEY (user_id) REFERENCES public.users (id) ON DELETE CASCADE;
  END IF;
END $$;

COMMIT;
