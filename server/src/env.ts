// All configuration comes from environment variables, validated once at
// startup. A missing or weak secret stops the server instead of running with
// an insecure default.
import "dotenv/config";
import { z } from "zod";

const csv = z
  .string()
  .default("")
  .transform((s) => s.split(",").map((o) => o.trim()).filter(Boolean));

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(8000),

  // Supabase on Render: the session pooler string (see server/README.md).
  DATABASE_URL: z
    .string({ error: "DATABASE_URL is not set. See server/.env.example." })
    .min(1, "DATABASE_URL is not set. See server/.env.example."),
  // Connections this process may hold. Supabase's shared pooler has a small
  // per-project limit, so keep this low.
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),

  JWT_SECRET_KEY: z
    .string({ error: "JWT_SECRET_KEY is not set. See server/.env.example." })
    .min(32, "JWT_SECRET_KEY must be at least 32 characters."),
  JWT_EXPIRE_MINUTES: z.coerce.number().int().positive().default(1440),

  // bcrypt work factor. 12 matches Python bcrypt's default, so new and old
  // hashes cost the same to check. Tests lower it for speed.
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  // Exact origins allowed to call the API from a browser, comma-separated.
  CORS_ORIGINS: csv,

  // Users (users.id UUIDs, comma-separated) allowed to change the catalogue:
  // create products, create/update/delete listings, record prices. Empty means
  // nobody can, which is the safe default.
  ADMIN_USER_IDS: csv.pipe(z.array(z.uuid({ error: "ADMIN_USER_IDS must be user UUIDs" }))).transform(
    (ids) => new Set(ids.map((id) => id.toLowerCase())),
  ),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Print which variable is wrong, never its value.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

if (parsed.data.NODE_ENV === "production" && parsed.data.BCRYPT_ROUNDS < 10) {
  throw new Error("BCRYPT_ROUNDS must be at least 10 in production.");
}

export const env = parsed.data;
export type Env = typeof env;
