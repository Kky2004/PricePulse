// Startup guard: refuse to serve traffic against a database that is missing
// the reviewed migrations this code depends on. Cheaper than finding out from
// 500s or, worse, from silently empty results.
import type { PrismaClient } from "./generated/prisma/client.js";

export async function findSchemaProblems(db: PrismaClient): Promise<string[]> {
  const rows = await db.$queryRaw<{ table_name: string; column_name: string; data_type: string }[]>`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (table_name, column_name) IN (('products', 'id'), ('products', 'slug'), ('search_history', 'user_id'))`;
  const type = (t: string, c: string) => rows.find((r) => r.table_name === t && r.column_name === c)?.data_type;

  const problems: string[] = [];
  if (!type("products", "slug")) problems.push("products.slug is missing: run sql/001_slug_and_search_history_user.sql");
  if (!type("search_history", "user_id")) {
    problems.push("search_history.user_id is missing: run sql/001_slug_and_search_history_user.sql");
  }
  if (type("products", "id") !== "integer") {
    problems.push(`products.id is ${type("products", "id") ?? "missing"}, expected integer: run sql/003_products_id_integer.sql`);
  }
  return problems;
}

export async function assertSchemaReady(db: PrismaClient): Promise<void> {
  const problems = await findSchemaProblems(db);
  if (problems.length) {
    throw new Error(`Database schema is not ready:\n  - ${problems.join("\n  - ")}`);
  }
}
