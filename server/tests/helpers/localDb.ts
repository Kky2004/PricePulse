// Helpers for the DISPOSABLE local test Postgres. Every function refuses to
// run unless the target is on localhost and the database name ends in _test,
// so a mis-set variable can never touch Supabase.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";
import pg from "pg";

export const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadDotenv({ path: path.join(SERVER_DIR, ".env.test"), quiet: true });

export const APP_DB = "pricepulse_test";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export function adminUrl(): URL {
  const raw = process.env.TEST_ADMIN_URL;
  if (!raw) throw new Error("TEST_ADMIN_URL is not set. Copy server/.env.test.example to server/.env.test.");
  const url = new URL(raw);
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refusing to run tests against non-local host ${url.hostname}`);
  }
  return url;
}

export function dbUrl(name: string): string {
  if (!name.endsWith("_test")) throw new Error(`Refusing to use database ${name}: name must end in _test`);
  const url = adminUrl();
  url.pathname = `/${name}`;
  return url.toString();
}

export async function recreateDatabase(name: string): Promise<string> {
  const target = dbUrl(name); // validates name and host
  const admin = new pg.Client({ connectionString: adminUrl().toString() });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.end();
  }
  return target;
}

export async function runSql(connectionString: string, sql: string) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await client.query(sql);
  } finally {
    await client.end();
  }
}

export const sqlFile = (relative: string) => readFileSync(path.join(SERVER_DIR, relative), "utf8");

function psqlPath(): string {
  const fromEnv = process.env.PSQL_PATH;
  if (fromEnv) return fromEnv;
  const windowsDefault = "C:/Program Files/PostgreSQL/18/bin/psql.exe";
  return existsSync(windowsDefault) ? windowsDefault : "psql";
}

/**
 * Runs a SQL file exactly the way the live runbook does:
 * psql -v ON_ERROR_STOP=1 -f <file>.
 */
export function runSqlFileWithPsql(connectionString: string, relative: string) {
  dbUrl(new URL(connectionString).pathname.slice(1)); // guard
  const result = spawnSync(
    psqlPath(),
    ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", connectionString, "-f", path.join(SERVER_DIR, relative)],
    { encoding: "utf8" },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
