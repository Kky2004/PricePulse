import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { env } from "./env.js";

// Prisma 7 talks to Postgres through the node-postgres (pg) driver adapter.
const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  // Fail a request instead of hanging forever if the pool can't connect.
  connectionTimeoutMillis: 10_000,
});

export const prisma = new PrismaClient({ adapter });
