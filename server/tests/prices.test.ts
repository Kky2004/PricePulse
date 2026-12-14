import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInAdmin, loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";

const app = createApp();
let cat: Awaited<ReturnType<typeof seedCatalogue>>;
const at = (s: string) => new Date(`${s}Z`);

beforeEach(async () => {
  await resetData();
  cat = await seedCatalogue();
  // Inserted out of order on purpose; plus one point with no date.
  await prisma.priceHistory.createMany({
    data: [
      { product_listing_id: cat.pixelAmazonNew.id, price: 649, recorded_at: at("2026-06-21T00:00:00") },
      { product_listing_id: cat.pixelAmazonNew.id, price: 700, recorded_at: at("2026-06-01T00:00:00") },
      { product_listing_id: cat.pixelAmazonNew.id, price: 666, recorded_at: null },
      { product_listing_id: cat.pixelFlipkart.id, price: 690, recorded_at: at("2026-06-01T00:00:00") },
    ],
  });
});
afterAll(() => prisma.$disconnect());

describe("GET /price-trend/:productId", () => {
  it("returns one line per listing with points oldest first (undated last)", async () => {
    const res = await request(app).get(`/price-trend/${cat.pixel.id}`).expect(200);
    expect(res.body).toEqual([
      { product_id: cat.pixel.id, title: "Pixel 8", platform: "Amazon", points: [] },
      {
        product_id: cat.pixel.id, title: "Pixel 8", platform: "Amazon",
        points: [
          { price: 700, recorded_at: "2026-06-01T00:00:00.000Z" },
          { price: 649, recorded_at: "2026-06-21T00:00:00.000Z" },
          { price: 666, recorded_at: null },
        ],
      },
      { product_id: cat.pixel.id, title: "Pixel 8", platform: "Flipkart",
        points: [{ price: 690, recorded_at: "2026-06-01T00:00:00.000Z" }] },
    ]);
  });

  it("404s like FastAPI", async () => {
    expect((await request(app).get("/price-trend/999999").expect(404)).body).toEqual({ detail: "Product not found" });
    expect((await request(app).get(`/price-trend/${cat.lonely.id}`).expect(404)).body)
      .toEqual({ detail: "No listings found for this product" });
    await request(app).get("/price-trend/pixel-8").expect(422);
  });
});

describe("GET /price-trends", () => {
  it("returns every listing's line, in listing id order", async () => {
    const res = await request(app).get("/price-trends").expect(200);
    expect(res.body.map((t: { title: string; platform: string; points: unknown[] }) => [t.title, t.platform, t.points.length]))
      .toEqual([["Pixel 8", "Amazon", 0], ["Pixel 8", "Amazon", 3], ["Pixel 8", "Flipkart", 1], ["iPhone 15 Pro", "Amazon", 0]]);
  });
});

describe("GET /listings/:id/price-history", () => {
  it("returns raw points oldest first, honouring limit", async () => {
    const res = await request(app).get(`/listings/${cat.pixelAmazonNew.id}/price-history`).query({ limit: 2 }).expect(200);
    expect(res.body).toEqual([
      { id: expect.any(Number), product_listing_id: cat.pixelAmazonNew.id, price: 700, recorded_at: "2026-06-01T00:00:00.000Z" },
      { id: expect.any(Number), product_listing_id: cat.pixelAmazonNew.id, price: 649, recorded_at: "2026-06-21T00:00:00.000Z" },
    ]);
    await request(app).get("/listings/999999/price-history").expect(404);
  });
});

describe("POST /price-history", () => {
  it("needs a login", async () => {
    await request(app).post("/price-history").send({ product_listing_id: cat.pixelFlipkart.id, price: 600 }).expect(401);
  });

  it("records the point and updates the listing's current price together", async () => {
    const { auth } = await loggedInAdmin(app);
    const res = await request(app).post("/price-history").set(auth)
      .send({ product_listing_id: cat.pixelFlipkart.id, price: 600 }).expect(201);
    expect(res.body).toEqual({
      id: expect.any(Number), product_listing_id: cat.pixelFlipkart.id, price: 600, recorded_at: expect.any(String),
    });
    expect((await prisma.productListing.findUniqueOrThrow({ where: { id: cat.pixelFlipkart.id } })).price).toBe(600);
  });

  it("404s for a missing listing and writes nothing", async () => {
    const { auth } = await loggedInAdmin(app);
    const before = await prisma.priceHistory.count();
    const res = await request(app).post("/price-history").set(auth).send({ product_listing_id: 999999, price: 1 }).expect(404);
    expect(res.body).toEqual({ detail: "Listing 999999 not found" });
    expect(await prisma.priceHistory.count()).toBe(before);
  });
});
