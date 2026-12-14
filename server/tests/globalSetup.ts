// Builds the app's test database once per run: the LIVE schema first,
// then each migration twice (the second run must be a no-op).
import { APP_DB, recreateDatabase, runSql, runSqlFileWithPsql, sqlFile } from "./helpers/localDb.js";

export default async function setup() {
  const url = await recreateDatabase(APP_DB);
  await runSql(url, sqlFile("tests/sql/baseline_live_schema.sql"));
  for (const file of ["sql/001_slug_and_search_history_user.sql", "sql/003_products_id_integer.sql"]) {
    for (const run of [1, 2]) {
      const r = runSqlFileWithPsql(url, file);
      if (r.status !== 0) throw new Error(`${file} run ${run} failed:\n${r.stderr}`);
    }
  }
}
