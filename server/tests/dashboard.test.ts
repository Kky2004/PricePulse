import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInUser, resetData } from "./helpers/fixtures.js";

const app = createApp();

async function product(title: string, category: string | null, offers: [string, number][]) {
  const p = await prisma.product.create({ data: { title, category, slug: title.toLowerCase().replace(/\s+/g, "-") } });
  for (const [platform, price] of offers) {
    await prisma.productListing.create({ data: { product_id: p.id, platform, price } });
  }
  return p;
}

let big: { id: number };
let small: { id: number };
beforeEach(async () => {
  await resetData();
  big = await product("Big Gap", "Mobile", [["Amazon", 800], ["Flipkart", 1000], ["Meesho", 900]]); // 20%
  small = await product("Small Gap", "Mobile", [["Amazon", 940], ["Flipkart", 1000]]); // 6%
  await product("Tiny Gap", "Audio", [["Amazon", 990], ["Flipkart", 1000]]); // 1%: not a deal
  // Two listings on ONE platform: not a cross-platform deal.
  await product("Same Platform", "Audio", [["Amazon", 100], ["Amazon", 500]]);
  await product("Unlisted", null, []);
});
afterAll(() => prisma.$disconnect());

describe("GET /dashboard/best-deals", () => {
  it("ranks cross-platform gaps of at least 5%, biggest first (DealOut + slug)", async () => {
    const res = await request(app).get("/dashboard/best-deals").expect(200);
    expect(res.body).toEqual([
      { product_id: big.id, title: "Big Gap", slug: "big-gap", image_url: null, lowest_price: 800, lowest_platform: "Amazon",
        highest_price: 1000, highest_platform: "Flipkart", savings_amount: 200, savings_percent: 20 },
      { product_id: small.id, title: "Small Gap", slug: "small-gap", image_url: null, lowest_price: 940, lowest_platform: "Amazon",
        highest_price: 1000, highest_platform: "Flipkart", savings_amount: 60, savings_percent: 6 },
    ]);
    expect((await request(app).get("/dashboard/best-deals").query({ limit: 1 }).expect(200)).body).toHaveLength(1);
    await request(app).get("/dashboard/best-deals").query({ limit: 51 }).expect(422);
  });
});

describe("GET /dashboard/stats", () => {
  it("shows catalogue numbers to everyone but searches only to their owner", async () => {
    const anon = await request(app).get("/dashboard/stats").expect(200);
    expect(anon.body).toEqual({
      totalSearches: 0, bestDealsCount: 2, avgSavingsPercent: 13, productsTracked: 5,
      topDeal: expect.objectContaining({ product_id: big.id, savings_percent: 20 }), recentSearches: [],
    });

    const a = await loggedInUser(app);
    const b = await loggedInUser(app);
    for (const t of ["one", "two", "three", "four", "five", "six"]) await request(app).post(`/history/${t}`).set(a.auth);
    await request(app).post("/history/other-user").set(b.auth);

    const mine = await request(app).get("/dashboard/stats").set(a.auth).expect(200);
    expect(mine.body.totalSearches).toBe(6);
    expect(mine.body.recentSearches).toEqual(["six", "five", "four", "three", "two"]);
    expect(mine.body.recentSearches).not.toContain("other-user");
  });

  it("has topDeal null when there are no deals", async () => {
    await resetData();
    const res = await request(app).get("/dashboard/stats").expect(200);
    expect(res.body).toMatchObject({ bestDealsCount: 0, avgSavingsPercent: 0, topDeal: null, productsTracked: 0 });
  });
});

describe("GET /dashboard/category-summary", () => {
  it("counts products per category, null category last", async () => {
    const res = await request(app).get("/dashboard/category-summary").expect(200);
    expect(res.body).toEqual([
      { category: "Audio", product_count: 2 },
      { category: "Mobile", product_count: 2 },
      { category: null, product_count: 1 },
    ]);
  });
});
