-- READ-ONLY. Shows, per public table, whether Supabase's Data API roles
-- (anon = anyone holding the publishable/anon key, authenticated = any
-- signed-in Supabase Auth user) can read or write it, and whether RLS is on.
-- Also shows whether the role the server connects as will keep access after RLS
-- is enabled (it does if it owns the table or has BYPASSRLS).
-- Run before and after 002_enable_rls.sql. One SELECT, so the SQL editor shows it all.
SELECT
  c.relname                                          AS table_name,
  c.relrowsecurity                                   AS rls_enabled,
  c.relforcerowsecurity                              AS rls_forced,
  pg_get_userbyid(c.relowner)                        AS owner,
  current_user                                       AS checked_as,
  (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS checked_as_bypassrls,
  has_table_privilege('anon', c.oid, 'SELECT')                     AS anon_select,
  has_table_privilege('anon', c.oid, 'INSERT,UPDATE,DELETE')       AS anon_write,
  has_table_privilege('authenticated', c.oid, 'SELECT')            AS authed_select,
  has_table_privilege('authenticated', c.oid, 'INSERT,UPDATE,DELETE') AS authed_write,
  (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)      AS policies
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY c.relname;
