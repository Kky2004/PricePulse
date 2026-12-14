-- 003: make products.id INTEGER, the same type as product_listings.product_id
-- that references it.  FOR REVIEW: not run.
--
-- Why: products.id is BIGINT but the foreign key column pointing at it is
-- INTEGER. Postgres allows that, but Prisma then silently drops related rows
-- when loading products with their listings (the two key types don't compare
-- equal in JS), so product pages would show no prices. tests/schema.test.ts
-- reproduces it. Every other id in this database is already INTEGER.
--
-- Data impact: none. Ids are kept as they are; the script refuses to run if
-- any id is too big for INTEGER (live max is ~40). It rewrites the 40-row
-- products table and rechecks the foreign key, under a brief lock.
-- Safe to re-run: each step checks the current type first. One transaction.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'id') = 'bigint' THEN
    IF (SELECT coalesce(max(id), 0) FROM public.products) > 2147483647 THEN
      RAISE EXCEPTION 'products.id has values above the INTEGER range; not changing it';
    END IF;
    ALTER TABLE public.products ALTER COLUMN id TYPE integer;
  END IF;

  IF (SELECT data_type FROM information_schema.sequences
      WHERE sequence_schema = 'public' AND sequence_name = 'products_id_seq') = 'bigint' THEN
    -- Also lowers the sequence's MAXVALUE to the INTEGER limit.
    ALTER SEQUENCE public.products_id_seq AS integer;
  END IF;
END $$;

COMMIT;
