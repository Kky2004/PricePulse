import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";

const app = createApp();
let cat: Awaited<ReturnType<typeof seedCatalogue>>;

beforeEach(async () => {
  await resetData();
  cat = await seedCatalogue();
});
afterAll(() => prisma.$disconnect());

const search = (query: string, extra: Record<string, string> = {}) =>
  request(app).get("/search").query({ query, ...extra });

describe("GET /search", () => {
  it("returns FastAPI's shape with the latest price per platform", async () => {
    const res = await search("pixel").expect(200);
    expect(res.body).toEqual([
      {
        product_id: cat.pixel.id, title: "Pixel 8", category: "Mobile", slug: "pixel-8",
        image_url: "https://img.example/p8.png", brand: "Google",
        prices: [
          { platform: "Flipkart", price: 659, stock_status: null, seller_name: null, product_url: null,
            recorded_at: "2026-06-20T20:59:00.000Z" },
          // Latest Amazon listing (649 on 20 June), not the older 699 one.
          { platform: "Amazon", price: 649, stock_status: "In Stock", seller_name: "A",
            product_url: "https://amazon.example/p8", recorded_at: "2026-06-20T08:01:00.000Z" },
        ],
      },
    ]);
  });

  it("matches on category too, combined with other words", async () => {
    const titles = async (q: string) => (await search(q).expect(200)).body.map((r: { title: string }) => r.title);
    expect(await titles("mobile")).toEqual(["iPhone 15 Pro", "Pixel 8"]);
    expect(await titles("MOBILE apple")).toEqual(["iPhone 15 Pro"]);
  });

  it("matches case-insensitively on title, brand or slug, every word required", async () => {
    const titles = async (q: string) => (await search(q).expect(200)).body.map((r: { title: string }) => r.title);
    expect(await titles("IPHONE")).toEqual(["iPhone 15 Pro"]);
    expect(await titles("apple")).toEqual(["iPhone 15 Pro"]);
    expect(await titles("apple 15")).toEqual(["iPhone 15 Pro"]);
    expect(await titles("apple pixel")).toEqual([]);
    expect(await titles("15-pro")).toEqual(["iPhone 15 Pro"]);
  });

  it("treats % and _ literally (no wildcard injection)", async () => {
    expect((await search("%").expect(200)).body.map((r: { title: string }) => r.title)).toEqual(["Lonely 50% Off"]);
    expect((await search("_").expect(200)).body).toEqual([]);
    expect((await search("\\").expect(200)).body).toEqual([]);
  });

  it("lists a listing with no recorded_at after dated ones, and a product with no listings", async () => {
    const res = await search("o").expect(200); // "iPhone 15 Pro", "Lonely 50% Off"
    const byTitle = Object.fromEntries(res.body.map((r: { title: string }) => [r.title, r]));
    expect(byTitle["iPhone 15 Pro"].prices).toEqual([
      expect.objectContaining({ platform: "Amazon", price: 79999, recorded_at: null }),
    ]);
    expect(byTitle["Lonely 50% Off"].prices).toEqual([]);
  });

  it("honours limit and rejects bad parameters with a string detail", async () => {
    expect((await search("o", { limit: "1" }).expect(200)).body).toHaveLength(1);
    for (const [q, extra] of [["   ", {}], ["x".repeat(201), {}], ["a", { limit: "51" }], ["a", { limit: "0" }]] as const) {
      const res = await search(q, extra).expect(422);
      expect(typeof res.body.detail).toBe("string");
    }
    await request(app).get("/search").expect(422);
  });

  it("saves history only for logged-in users, to their own account", async () => {
    await search("pixel").expect(200);
    expect(await prisma.searchHistory.count()).toBe(0);

    const { userId, auth } = await loggedInUser(app);
    await search("  Pixel 8  ").set(auth).expect(200);
    await search("nothing matches this").set(auth).expect(200);
    const rows = await prisma.searchHistory.findMany({ orderBy: { id: "asc" } });
    expect(rows.map((r) => [r.product_name, r.user_id])).toEqual([
      ["Pixel 8", userId],
      ["nothing matches this", userId],
    ]);
  });

  it("treats a bad token as logged out (search still works, nothing saved)", async () => {
    await search("pixel").set("Authorization", "Bearer garbage").expect(200);
    expect(await prisma.searchHistory.count()).toBe(0);
  });
});

describe("GET /search/suggestions", () => {
  it("returns id, title and slug only, and saves no history", async () => {
    const { auth } = await loggedInUser(app);
    const res = await request(app).get("/search/suggestions").query({ query: "pix" }).set(auth).expect(200);
    expect(res.body).toEqual([{ id: cat.pixel.id, title: "Pixel 8", slug: "pixel-8" }]);
    expect(await prisma.searchHistory.count()).toBe(0);
  });

  it("caps limit at 20", async () => {
    await request(app).get("/search/suggestions").query({ query: "a", limit: "21" }).expect(422);
  });
});
