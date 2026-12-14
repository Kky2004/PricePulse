import { describe, expect, it } from "vitest";
import { recreateDatabase, runSql, runSqlFileWithPsql, sqlFile } from "./helpers/localDb.js";

const MIGRATION = "sql/001_slug_and_search_history_user.sql";
const baseline = sqlFile("tests/sql/baseline_live_schema.sql");

async function freshOldSchema(name: string) {
  const url = await recreateDatabase(name);
  await runSql(url, baseline);
  return url;
}

const migrate = (url: string) => {
  const r = runSqlFileWithPsql(url, MIGRATION);
  return r;
};

async function schemaFacts(url: string) {
  const { rows } = await runSql(
    url,
    `SELECT
       (SELECT count(*)::int FROM pg_indexes WHERE tablename = 'products' AND indexdef ILIKE 'CREATE UNIQUE INDEX%(slug)') AS slug_unique_indexes,
       (SELECT count(*)::int FROM pg_indexes WHERE tablename = 'search_history' AND indexdef ILIKE '%(user_id)') AS user_id_indexes,
       (SELECT count(*)::int FROM pg_constraint WHERE conrelid = 'search_history'::regclass AND contype = 'f') AS user_id_fks,
       (SELECT data_type FROM information_schema.columns WHERE table_name = 'search_history' AND column_name = 'user_id') AS user_id_type`,
  );
  return rows[0];
}

describe("sql/001 on the live schema (as inspected 2026-12-14)", () => {
  it("adds columns, backfills unique slugs, and is a no-op the second time", async () => {
    const url = await freshOldSchema("pricepulse_mig_fresh_test");
    await runSql(
      url,
      `INSERT INTO products (title, brand, category) VALUES
         ('iPhone 15 Pro', 'Apple', 'Mobile'),
         ('iPhone 15 Pro', 'Apple', 'Mobile'),
         ('iPad Pro 12.9"', 'Apple', 'Tablet'),
         ('  --Nike   Air Max!! ', 'Nike', 'Footwear'),
         ('सैमसंग', 'Samsung', 'Mobile'),
         ('', 'X', 'Y');
       INSERT INTO search_history (product_name) VALUES ('old anonymous search');`,
    );

    const first = migrate(url);
    expect(first.status, first.stderr).toBe(0);
    const { rows: afterFirst } = await runSql(url, "SELECT id, slug FROM products ORDER BY id");
    expect(afterFirst.map((r) => r.slug)).toEqual([
      "iphone-15-pro",
      "iphone-15-pro-2",
      "ipad-pro-12-9",
      "nike-air-max",
      "product",
      "product-6",
    ]);

    const second = migrate(url);
    expect(second.status, second.stderr).toBe(0);
    const { rows: afterSecond } = await runSql(url, "SELECT id, slug FROM products ORDER BY id");
    expect(afterSecond).toEqual(afterFirst);

    expect(await schemaFacts(url)).toEqual({
      slug_unique_indexes: 1,
      user_id_indexes: 1,
      user_id_fks: 1,
      user_id_type: "uuid",
    });

    // alembic_version is not touched.
    const { rows: alembic } = await runSql(url, "SELECT version_num FROM alembic_version");
    expect(alembic).toEqual([{ version_num: "e87632a5e6f5" }]);

    // Old history rows are kept, ownerless.
    const { rows: history } = await runSql(url, "SELECT product_name, user_id FROM search_history");
    expect(history).toEqual([{ product_name: "old anonymous search", user_id: null }]);

    // The read-only verify query reports a clean state.
    const { rows: verify } = await runSql(url, sqlFile("sql/001_verify.sql"));
    expect(verify[0]).toEqual({ empty_slugs: "0", duplicate_slugs: "0", slug_unique_index: true, user_id_fk: true });
  });

  it("deleting a user cascades to their search history", async () => {
    const url = await freshOldSchema("pricepulse_mig_cascade_test");
    expect(migrate(url).status).toBe(0);
    await runSql(
      url,
      `INSERT INTO users VALUES ('6f1c1f2e-3d4b-4a5c-9e8f-0a1b2c3d4e5f', 'A', 'a@example.com', 'x');
       INSERT INTO search_history (product_name, user_id) VALUES ('mine', '6f1c1f2e-3d4b-4a5c-9e8f-0a1b2c3d4e5f');
       DELETE FROM users;`,
    );
    const { rows } = await runSql(url, "SELECT count(*)::int AS n FROM search_history");
    expect(rows[0].n).toBe(0);
  });
});

describe("sql/001 when slug / user_id already exist (e.g. old Alembic revisions applied)", () => {
  it("keeps existing slugs and creates no second index or foreign key", async () => {
    const url = await freshOldSchema("pricepulse_mig_alembic_test");
    // What Alembic c371231d6fff + a1f3c9d2e7b4 produced, with some empty slugs.
    await runSql(
      url,
      `ALTER TABLE products ADD COLUMN slug varchar;
       CREATE UNIQUE INDEX ix_products_slug ON products (slug);
       ALTER TABLE search_history ADD COLUMN user_id uuid;
       CREATE INDEX ix_search_history_user_id ON search_history (user_id);
       ALTER TABLE search_history ADD CONSTRAINT some_other_fk_name
         FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
       INSERT INTO products (title, brand, category, slug) VALUES
         ('Pixel 8', 'Google', 'Mobile', 'my-custom-slug'),
         ('Pixel 8', 'Google', 'Mobile', NULL),
         ('Pixel 8', 'Google', 'Mobile', '   ');`,
    );

    const r = migrate(url);
    expect(r.status, r.stderr).toBe(0);
    const { rows } = await runSql(url, "SELECT slug FROM products ORDER BY id");
    expect(rows.map((x) => x.slug)).toEqual(["my-custom-slug", "pixel-8", "pixel-8-3"]);
    expect(await schemaFacts(url)).toEqual({
      slug_unique_indexes: 1,
      user_id_indexes: 1,
      user_id_fks: 1,
      user_id_type: "uuid",
    });
  });
});

describe("sql/001 is all-or-nothing", () => {
  it("changes nothing when a step fails (duplicate slugs without a unique index)", async () => {
    const url = await freshOldSchema("pricepulse_mig_fail_test");
    await runSql(
      url,
      `ALTER TABLE products ADD COLUMN slug varchar;
       INSERT INTO products (title, brand, category, slug) VALUES
         ('A', 'B', 'C', 'dupe'), ('A', 'B', 'C', 'dupe'), ('Z', 'B', 'C', NULL);`,
    );

    const r = migrate(url);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/could not create unique index/);

    // Rolled back: no user_id column, no backfilled slug, no index.
    const { rows } = await runSql(
      url,
      `SELECT
         (SELECT count(*)::int FROM information_schema.columns WHERE table_name = 'search_history' AND column_name = 'user_id') AS user_id_cols,
         (SELECT slug FROM products WHERE title = 'Z') AS z_slug,
         (SELECT count(*)::int FROM pg_indexes WHERE tablename = 'products' AND indexdef ILIKE '%(slug)') AS slug_indexes`,
    );
    expect(rows[0]).toEqual({ user_id_cols: 0, z_slug: null, slug_indexes: 0 });
  });
});

describe("sql/000_inspect_schema.sql", () => {
  it("runs on the live-shaped schema and returns one JSON report with no row contents", async () => {
    const url = await freshOldSchema("pricepulse_mig_inspect_test");
    await runSql(
      url,
      `INSERT INTO users VALUES ('6f1c1f2e-3d4b-4a5c-9e8f-0a1b2c3d4e5f', 'Secret Name', 'Secret@Example.com', 'plaintext-secret');
       INSERT INTO search_history (product_name) VALUES ('secret search term');`,
    );
    const { rows } = await runSql(url, sqlFile("sql/000_inspect_schema.sql"));
    expect(rows).toHaveLength(1);
    const text: string = rows[0].schema_report;
    const report = JSON.parse(text);
    expect(report.timezone_setting).toBe("UTC");
    expect(report.alembic_version).toBe("e87632a5e6f5");
    expect(report.data_checks).toEqual({
      users_password_bcrypt: 0,
      users_password_not_bcrypt: 1,
      users_email_not_lowercase: 1,
      users_email_case_duplicates: 0,
    });
    for (const secret of ["Secret Name", "Secret@Example.com", "plaintext-secret", "secret search term"]) {
      expect(text).not.toContain(secret);
    }
  });
});

describe("sql/000_timestamp_precision.sql", () => {
  it("classifies import-style vs now()-written timestamps", async () => {
    const url = await freshOldSchema("pricepulse_mig_tsprec_test");
    await runSql(
      url,
      `INSERT INTO search_history (product_name, searched_at) VALUES
         ('csv row', '2026-06-01 09:25:00'), ('csv row', '2026-06-20 22:55:00');
       INSERT INTO search_history (product_name) VALUES ('app row via now()');`,
    );
    const { rows } = await runSql(url, sqlFile("sql/000_timestamp_precision.sql"));
    const report = JSON.parse(rows[0].timestamp_report);
    expect(report["search_history.searched_at"]).toMatchObject({ whole_minute: 2, sub_minute: 1, nulls: 0 });
  });
});

describe("sql/003_products_id_integer.sql", () => {
  it("narrows products.id to integer, keeps ids, FKs and the sequence, and is re-runnable", async () => {
    const url = await freshOldSchema("pricepulse_mig_003_test");
    await runSql(
      url,
      `INSERT INTO products (id, title) VALUES (7, 'Seven'), (40, 'Forty');
       SELECT setval('products_id_seq', 40);
       INSERT INTO product_listings (product_id, platform, price) VALUES (40, 'Amazon', 10);`,
    );
    for (const run of [1, 2]) {
      const r = runSqlFileWithPsql(url, "sql/003_products_id_integer.sql");
      expect(r.status, `run ${run}: ${r.stderr}`).toBe(0);
    }
    const { rows } = await runSql(
      url,
      `SELECT
         (SELECT data_type FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'id') AS id_type,
         (SELECT data_type FROM information_schema.sequences WHERE sequence_name = 'products_id_seq') AS seq_type,
         (SELECT array_agg(id ORDER BY id) FROM products)::text AS ids,
         (SELECT count(*)::int FROM pg_constraint WHERE conname = 'product_listings_product_id_fkey') AS fk,
         nextval('products_id_seq')::int AS next_id`,
    );
    expect(rows[0]).toEqual({ id_type: "integer", seq_type: "integer", ids: "{7,40}", fk: 1, next_id: 41 });
  });

  it("refuses, changing nothing, if an id is beyond the integer range", async () => {
    const url = await freshOldSchema("pricepulse_mig_003big_test");
    await runSql(url, "INSERT INTO products (id, title) VALUES (3000000000, 'Huge')");
    const r = runSqlFileWithPsql(url, "sql/003_products_id_integer.sql");
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/above the INTEGER range/);
    const { rows } = await runSql(
      url,
      "SELECT data_type FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'id'",
    );
    expect(rows[0].data_type).toBe("bigint");
  });
});
