-- READ-ONLY check after running 001. Expect: zero empty slugs, zero duplicate
-- slugs, and true for both index and foreign key.
SELECT
  (SELECT count(*) FROM public.products WHERE slug IS NULL OR btrim(slug) = '')            AS empty_slugs,
  (SELECT count(*) FROM (SELECT slug FROM public.products GROUP BY slug HAVING count(*) > 1) d) AS duplicate_slugs,
  EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'products'
          AND indexdef ILIKE 'CREATE UNIQUE INDEX%(slug)')                                 AS slug_unique_index,
  EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.search_history'::regclass
          AND contype = 'f' AND pg_get_constraintdef(oid) ILIKE '%(user_id)%users%')        AS user_id_fk;
