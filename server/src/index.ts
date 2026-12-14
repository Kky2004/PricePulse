import { createApp } from "./app.js";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { assertSchemaReady } from "./schemaCheck.js";

await assertSchemaReady(prisma);

const server = createApp().listen(env.PORT, () => {
  console.log(`PricePulse API listening on port ${env.PORT}`);
});

// Render sends SIGTERM on deploys: finish in-flight requests, close the pool.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
