import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInAdmin, loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";

const app = createApp();
let cat: Awaited<ReturnType<typeof seedCatalogue>>;
let auth: Record<string, string>;

beforeEach(async () => {
  await resetData();
  cat = await seedCatalogue();
  ({ auth } = await loggedInAdmin(app));
});
afterAll(() => prisma.$disconnect());

const validBody = () => ({ product_id: cat.iphone.id, platform: "Flipkart", price: 77999 });

describe("GET /listings", () => {
  it("returns listings in id order, each with its product (ListingWithProduct)", async () => {
    const res = await request(app).get("/listings").expect(200);
    expect(res.body.map((l: { id: number }) => l.id)).toEqual([
      cat.pixelAmazonOld.id, cat.pixelAmazonNew.id, cat.pixelFlipkart.id, cat.iphoneAmazon.id,
    ]);
    expect(res.body[1]).toEqual({
      id: cat.pixelAmazonNew.id, product_id: cat.pixel.id, platform: "Amazon", price: 649, rating: null,
      reviews_count: null, stock_status: "In Stock", product_url: "https://amazon.example/p8", seller_name: "A",
      recorded_at: "2026-06-20T08:01:00.000Z",
      product: {
        id: cat.pixel.id, title: "Pixel 8", brand: "Google", category: "Mobile", description: null,
        image_url: "https://img.example/p8.png", created_at: "2026-05-03", slug: "pixel-8",
      },
    });
  });

  it("filters by platform and stock status, and pages with skip/limit", async () => {
    const amazon = await request(app).get("/listings").query({ platform: "Amazon" }).expect(200);
    expect(amazon.body).toHaveLength(3);
    const out = await request(app).get("/listings").query({ stock_status: "Out of Stock" }).expect(200);
    expect(out.body.map((l: { id: number }) => l.id)).toEqual([cat.iphoneAmazon.id]);
    const page = await request(app).get("/listings").query({ skip: 1, limit: 2 }).expect(200);
    expect(page.body.map((l: { id: number }) => l.id)).toEqual([cat.pixelAmazonNew.id, cat.pixelFlipkart.id]);
    await request(app).get("/listings").query({ limit: 1001 }).expect(422);
  });
});

describe("GET /listings/:id and legacy /listings/product/:id paths", () => {
  it("returns one listing with its product, or 404/422", async () => {
    expect((await request(app).get(`/listings/${cat.pixelFlipkart.id}`).expect(200)).body.product.title).toBe("Pixel 8");
    expect((await request(app).get("/listings/999999").expect(404)).body).toEqual({ detail: "Listing not found" });
    expect((await request(app).get("/listings/abc").expect(422)).body.detail).toMatch(/listing_id/);
  });

  it("keeps FastAPI's legacy behaviour", async () => {
    const list = await request(app).get(`/listings/product/${cat.pixel.id}`).expect(200);
    expect(list.body.map((l: { price: number }) => l.price)).toEqual([649, 659, 699]);
    expect((await request(app).get("/listings/product/999999").expect(200)).body).toEqual([]);
    const best = await request(app).get(`/listings/product/${cat.pixel.id}/best-price`).expect(200);
    expect(best.body).toMatchObject({ product_id: cat.pixel.id, title: "Pixel 8", platform: "Amazon", price: 649 });
    expect((await request(app).get(`/listings/product/${cat.lonely.id}/best-price`).expect(404)).body)
      .toEqual({ detail: "No listings found" });
  });
});

describe("writes need a login", () => {
  it.each([
    ["post", "/listings"],
    ["put", "/listings/1"],
    ["delete", "/listings/1"],
  ] as const)("%s %s -> 401 and nothing changes", async (method, url) => {
    const before = await prisma.productListing.findMany({ orderBy: { id: "asc" } });
    const res = await request(app)[method](url).send(validBody()).expect(401);
    expect(res.body).toEqual({ detail: "Not authenticated" });
    expect(await prisma.productListing.findMany({ orderBy: { id: "asc" } })).toEqual(before);
  });
});

describe("POST /listings", () => {
  it("creates a listing (201, ProductListingOut) with a database timestamp", async () => {
    const res = await request(app).post("/listings").set(auth)
      .send({ ...validBody(), rating: 4.5, reviews_count: 10, stock_status: "In Stock",
              product_url: "https://flipkart.example/i15", seller_name: "F" })
      .expect(201);
    expect(res.body).toEqual({
      id: expect.any(Number), product_id: cat.iphone.id, platform: "Flipkart", price: 77999, rating: 4.5,
      reviews_count: 10, stock_status: "In Stock", product_url: "https://flipkart.example/i15", seller_name: "F",
      recorded_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
    });
    // now() in a UTC session: within a minute of the test's clock.
    expect(Math.abs(Date.parse(res.body.recorded_at) - Date.now())).toBeLessThan(60_000);
  });

  it("404s for a missing product", async () => {
    const res = await request(app).post("/listings").set(auth).send({ ...validBody(), product_id: 999999 }).expect(404);
    expect(res.body).toEqual({ detail: "Product 999999 not found" });
  });

  it.each([
    ["zero price", { price: 0 }, /price/],
    ["price as string", { price: "100" }, /price/],
    ["rating above 5", { rating: 6 }, /rating/],
    ["negative reviews", { reviews_count: -1 }, /reviews_count/],
    ["javascript: URL", { product_url: "javascript:alert(1)" }, /product_url/],
    ["empty platform", { platform: " " }, /platform/],
  ])("422 for %s", async (_n, patch, pattern) => {
    const res = await request(app).post("/listings").set(auth).send({ ...validBody(), ...patch }).expect(422);
    expect(res.body.detail).toMatch(pattern);
  });
});

describe("PUT /listings/:id", () => {
  it("replaces all fields (omitted optional ones become null)", async () => {
    const res = await request(app).put(`/listings/${cat.pixelAmazonNew.id}`).set(auth)
      .send({ product_id: cat.pixel.id, platform: "Amazon", price: 629 }).expect(200);
    expect(res.body).toMatchObject({ price: 629, stock_status: null, seller_name: null, product_url: null });
  });

  it("404s for a missing listing or product", async () => {
    await request(app).put("/listings/999999").set(auth).send(validBody()).expect(404);
    const res = await request(app).put(`/listings/${cat.pixelAmazonNew.id}`).set(auth)
      .send({ ...validBody(), product_id: 999999 }).expect(404);
    expect(res.body).toEqual({ detail: "Product 999999 not found" });
  });
});

describe("DELETE /listings/:id", () => {
  it("deletes (204, empty body) and cascades its price history; 404 the second time", async () => {
    await prisma.priceHistory.create({ data: { product_listing_id: cat.pixelFlipkart.id, price: 700 } });
    const res = await request(app).delete(`/listings/${cat.pixelFlipkart.id}`).set(auth).expect(204);
    expect(res.text).toBe("");
    expect(await prisma.priceHistory.count()).toBe(0);
    expect((await request(app).delete(`/listings/${cat.pixelFlipkart.id}`).set(auth).expect(404)).body)
      .toEqual({ detail: "Listing not found" });
  });
});
