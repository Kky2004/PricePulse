// Runs sql/002_enable_rls.sql against a local copy of the live schema, with
// Supabase-like roles and grants, and checks that the Data API roles lose
// access while the table owner (the role the servers connect as) keeps it.
import pg from "pg";
import { describe, expect, it } from "vitest";
import { dbUrl, recreateDatabase, runSql, runSqlFileWithPsql, sqlFile } from "./helpers/localDb.js";

const DB = "pricepulse_rls_test";
const TABLES = ["alembic_version", "price_history", "product_listings", "products", "search_history", "users"];

async function asRole(url: string, role: string, sql: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(`SET ROLE ${role}`);
    return await client.query(sql);
  } finally {
    await client.end();
  }
}

async function setupSupabaseLike() {
  const url = await recreateDatabase(DB);
  // Roles are cluster-wide, so create them only if missing.
  await runSql(
    url,
    `DO $$ BEGIN
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
       -- Stand-in for Supabase's postgres role: owns the tables, NOT a superuser.
       IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pp_owner') THEN CREATE ROLE pp_owner NOLOGIN NOSUPERUSER NOBYPASSRLS; END IF;
     END $$;`,
  );
  await runSql(url, sqlFile("tests/sql/baseline_live_schema.sql"));
  const migrated = runSqlFileWithPsql(dbUrl(DB), "sql/001_slug_and_search_history_user.sql");
  expect(migrated.status, migrated.stderr).toBe(0);
  await runSql(
    url,
    `GRANT USAGE ON SCHEMA public TO anon, authenticated, pp_owner;
     ${TABLES.map((t) => `ALTER TABLE public.${t} OWNER TO pp_owner;`).join("\n")}
     ALTER SEQUENCE products_id_seq OWNER TO pp_owner;
     ALTER SEQUENCE product_listings_id_seq OWNER TO pp_owner;
     ALTER SEQUENCE price_history_id_seq OWNER TO pp_owner;
     ALTER SEQUENCE search_history_id_seq OWNER TO pp_owner;
     -- Supabase's default: Data API roles get everything on public tables.
     GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
     GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
     INSERT INTO users (full_name, email, password_hash) VALUES ('A', 'a@example.com', 'plain');`,
  );
  return url;
}

describe("sql/002_enable_rls.sql", () => {
  it("cuts off anon/authenticated, keeps the owner working, and is safe to re-run", async () => {
    const url = await setupSupabaseLike();

    // Before: the exposure the live database has today.
    const before = await asRole(url, "anon", "SELECT email, password_hash FROM users");
    expect(before.rows).toEqual([{ email: "a@example.com", password_hash: "plain" }]);

    for (const run of [1, 2]) {
      const r = runSqlFileWithPsql(dbUrl(DB), "sql/002_enable_rls.sql");
      expect(r.status, `run ${run}: ${r.stderr}`).toBe(0);
    }

    for (const role of ["anon", "authenticated"]) {
      for (const t of TABLES) {
        await expect(asRole(url, role, `SELECT * FROM public.${t} LIMIT 1`), `${role} on ${t}`).rejects.toThrow(
          /permission denied/,
        );
      }
      await expect(
        asRole(url, role, "INSERT INTO products (title) VALUES ('x')"),
      ).rejects.toThrow(/permission denied/);
    }

    // The owner (how both backends connect) still reads and writes.
    const owner = await asRole(
      url,
      "pp_owner",
      `INSERT INTO products (title, created_at) VALUES ('Owner write', current_date);
       SELECT (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM products) AS products`,
    );
    const ownerResult = Array.isArray(owner) ? owner[1] : owner;
    expect(ownerResult.rows[0]).toEqual({ users: 1, products: 1 });

    // The read-only check reports the locked-down state for every table.
    const { rows } = await runSql(url, sqlFile("sql/002_check_exposure.sql"));
    expect(rows.map((r) => r.table_name)).toEqual(TABLES);
    for (const r of rows) {
      expect(r).toMatchObject({
        rls_enabled: true, rls_forced: false, owner: "pp_owner",
        anon_select: false, anon_write: false, authed_select: false, authed_write: false,
      });
    }
  });
});
