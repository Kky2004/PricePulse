// Prisma against a local copy of the LIVE schema (+ sql/001): every model can
// be written and read, and the live quirks (BIGINT products.id, DATE
// created_at, nullable brand/category, DB-generated user ids) behave.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/db.js";
import { resetData } from "./helpers/fixtures.js";

beforeEach(resetData);
afterAll(() => prisma.$disconnect());

describe("Prisma models on the live-shaped schema", () => {
  it("reads BIGINT products.id as a plain JS number", async () => {
    const created = await prisma.product.create({ data: { title: "Pixel 8", slug: "pixel-8" } });
    expect(typeof created.id).toBe("number");
    const [found] = await prisma.product.findMany();
    expect(found).toMatchObject({ id: created.id, brand: null, category: null });
    expect(typeof found!.id).toBe("number");
    expect(() => JSON.stringify(found)).not.toThrow();
  });

  it("stores products.created_at as a DATE (no time part, no default)", async () => {
    const noDate = await prisma.product.create({ data: { title: "No date" } });
    expect(noDate.created_at).toBeNull();

    const dated = await prisma.product.create({
      data: { title: "Dated", created_at: new Date("2026-06-15T00:00:00Z") },
    });
    expect(dated.created_at?.toISOString()).toBe("2026-06-15T00:00:00.000Z");
    const raw = await prisma.$queryRaw<{ d: string }[]>`SELECT created_at::text AS d FROM products WHERE id = ${dated.id}`;
    expect(raw[0]!.d).toBe("2026-06-15");
  });

  it("links listings and price history through the INTEGER foreign keys", async () => {
    const product = await prisma.product.create({ data: { title: "iPhone 15", brand: "Apple", category: "Mobile" } });
    const listing = await prisma.productListing.create({
      data: { product_id: product.id, platform: "Amazon", price: 79999.5 },
    });
    await prisma.priceHistory.create({ data: { product_listing_id: listing.id, price: 81999 } });

    const full = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
      include: { listings: { include: { price_history: true } } },
    });
    expect(full.listings[0]!.price).toBe(79999.5);
    expect(full.listings[0]!.price_history[0]!.price).toBe(81999);
    // recorded_at filled by the database default now().
    expect(full.listings[0]!.recorded_at).toBeInstanceOf(Date);
  });

  it("lets Postgres generate user ids (uuid_generate_v4) and links search history", async () => {
    const user = await prisma.user.create({
      data: { full_name: "A", email: "a@example.com", password_hash: "$2b$04$" + "x".repeat(53) },
    });
    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
    await prisma.searchHistory.create({ data: { product_name: "pixel", user_id: user.id } });
    await prisma.searchHistory.create({ data: { product_name: "ownerless legacy row" } });

    const mine = await prisma.searchHistory.findMany({ where: { user_id: user.id } });
    expect(mine.map((s) => s.product_name)).toEqual(["pixel"]);
  });

  it("reads timestamp-without-time-zone values as UTC wall-clock time", async () => {
    const [row] = await prisma.$queryRaw<{ id: number }[]>`
      INSERT INTO search_history (product_name, searched_at) VALUES ('x', '2026-06-20 22:55:00') RETURNING id`;
    const found = await prisma.searchHistory.findUniqueOrThrow({ where: { id: row!.id } });
    expect(found.searched_at?.toISOString()).toBe("2026-06-20T22:55:00.000Z");
  });
});

describe("startup schema check", () => {
  it("passes on the migrated database", async () => {
    const { findSchemaProblems } = await import("../src/schemaCheck.js");
    expect(await findSchemaProblems(prisma)).toEqual([]);
  });

  it("lists every missing migration on the un-migrated live schema", async () => {
    const { PrismaPg } = await import("@prisma/adapter-pg");
    const { PrismaClient } = await import("../src/generated/prisma/client.js");
    const { recreateDatabase, runSql, sqlFile } = await import("./helpers/localDb.js");
    const { findSchemaProblems } = await import("../src/schemaCheck.js");

    const url = await recreateDatabase("pricepulse_unmigrated_test");
    await runSql(url, sqlFile("tests/sql/baseline_live_schema.sql"));
    const raw = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
    try {
      const problems = await findSchemaProblems(raw);
      expect(problems).toHaveLength(3);
      expect(problems.join("\n")).toMatch(/products\.slug.*001/);
      expect(problems.join("\n")).toMatch(/search_history\.user_id.*001/);
      expect(problems.join("\n")).toMatch(/products\.id is bigint.*003/);
    } finally {
      await raw.$disconnect();
    }
  });
});
