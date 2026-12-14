-- READ-ONLY. Run in the Supabase SQL editor and paste the single JSON result back.
-- One SELECT on purpose: the SQL editor only shows the last statement's result.
-- It returns schema metadata, counts and timestamp ranges only: no emails,
-- passwords, search terms or other row contents.
SELECT jsonb_pretty(jsonb_build_object(
  'server_version', current_setting('server_version'),
  'timezone_setting', current_setting('TimeZone'),
  'now_utc', (now() AT TIME ZONE 'UTC'),
  'role_db_timezone_overrides', (
     SELECT coalesce(jsonb_agg(jsonb_build_object(
       'role', r.rolname, 'db', d.datname, 'config', s.setconfig)), '[]'::jsonb)
     FROM pg_db_role_setting s
     LEFT JOIN pg_roles r ON r.oid = s.setrole
     LEFT JOIN pg_database d ON d.oid = s.setdatabase
     WHERE array_to_string(s.setconfig, ',') ILIKE '%timezone%'),
  'columns', (
     SELECT jsonb_agg(jsonb_build_object(
       'table', table_name, 'column', column_name, 'type', data_type,
       'udt', udt_name, 'max_len', character_maximum_length,
       'nullable', is_nullable, 'default', column_default)
       ORDER BY table_name, ordinal_position)
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN ('users','products','product_listings','price_history','search_history','alembic_version')),
  'indexes', (
     SELECT jsonb_agg(jsonb_build_object('table', tablename, 'name', indexname, 'def', indexdef)
       ORDER BY tablename, indexname)
     FROM pg_indexes
     WHERE schemaname = 'public'
       AND tablename IN ('users','products','product_listings','price_history','search_history')),
  'constraints', (
     SELECT jsonb_agg(jsonb_build_object('table', c.conrelid::regclass::text, 'name', c.conname,
       'type', c.contype, 'def', pg_get_constraintdef(c.oid)) ORDER BY 1)
     FROM pg_constraint c
     JOIN pg_namespace n ON n.oid = c.connamespace
     WHERE n.nspname = 'public'
       AND c.conrelid::regclass::text IN ('users','products','product_listings','price_history','search_history')),
  'other_public_tables', (
     SELECT jsonb_agg(table_name ORDER BY table_name) FROM information_schema.tables
     WHERE table_schema = 'public'),
  'alembic_version', (
     SELECT CASE WHEN to_regclass('public.alembic_version') IS NULL THEN NULL
       ELSE (xpath('/row/v/text()', query_to_xml('select string_agg(version_num, '','') as v from public.alembic_version', false, true, '')))[1]::text END),
  'row_counts', jsonb_build_object(
     'users', (SELECT count(*) FROM users),
     'products', (SELECT count(*) FROM products),
     'product_listings', (SELECT count(*) FROM product_listings),
     'price_history', (SELECT count(*) FROM price_history),
     'search_history', (SELECT count(*) FROM search_history)),
  -- Timestamp ranges vs current UTC time. Values in the future (e.g. ~5.5h
  -- ahead) would mean rows were written in IST, not UTC.
  'timestamp_ranges', jsonb_build_object(
     'products.created_at', (SELECT jsonb_build_object('min', min(created_at), 'max', max(created_at),
        'ahead_of_utc_now', count(*) FILTER (WHERE created_at > now() AT TIME ZONE 'UTC')) FROM products),
     'product_listings.recorded_at', (SELECT jsonb_build_object('min', min(recorded_at), 'max', max(recorded_at),
        'ahead_of_utc_now', count(*) FILTER (WHERE recorded_at > now() AT TIME ZONE 'UTC')) FROM product_listings),
     'price_history.recorded_at', (SELECT jsonb_build_object('min', min(recorded_at), 'max', max(recorded_at),
        'ahead_of_utc_now', count(*) FILTER (WHERE recorded_at > now() AT TIME ZONE 'UTC')) FROM price_history),
     'search_history.searched_at', (SELECT jsonb_build_object('min', min(searched_at), 'max', max(searched_at),
        'ahead_of_utc_now', count(*) FILTER (WHERE searched_at > now() AT TIME ZONE 'UTC')) FROM search_history)),
  -- Data checks that affect the migration and login. Counts only.
  'data_checks', jsonb_build_object(
     'users_password_bcrypt', (SELECT count(*) FROM users WHERE password_hash ~ '^\$2[aby]\$\d\d\$.{53}$'),
     'users_password_not_bcrypt', (SELECT count(*) FROM users WHERE password_hash !~ '^\$2[aby]\$\d\d\$.{53}$'),
     'users_email_not_lowercase', (SELECT count(*) FROM users WHERE email <> lower(email)),
     'users_email_case_duplicates', (SELECT count(*) FROM (SELECT lower(email) FROM users GROUP BY 1 HAVING count(*) > 1) d)
  )
)) AS schema_report;
