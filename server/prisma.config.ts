// Prisma CLI config. In this project the CLI is only used for `prisma generate`,
// which reads the schema file and never connects to a database. The URL below
// exists for local-only tooling (e.g. `prisma studio` on the test database).
// Do NOT point it at Supabase to run migrate/db push: live schema changes go
// through the reviewed SQL in sql/.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.TEST_DATABASE_URL ?? "postgresql://localhost:55432/unused",
  },
});
