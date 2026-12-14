import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInAdmin, loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";

const app = createApp();
let cat: Awaited<ReturnType<typeof seedCatalogue>>;

beforeEach(async () => {
  await resetData();
  cat = await seedCatalogue();
});
afterAll(() => prisma.$disconnect());

describe("GET /products", () => {
  it("lists every product in id order, with FastAPI's keys plus slug", async () => {
    const res = await request(app).get("/products").expect(200);
    expect(res.body.map((p: { title: string }) => p.title)).toEqual(["Pixel 8", "iPhone 15 Pro", "Lonely 50% Off"]);
    expect(res.body[0]).toEqual({
      id: cat.pixel.id, title: "Pixel 8", brand: "Google", category: "Mobile", description: null,
      image_url: "https://img.example/p8.png", created_at: "2026-05-03", slug: "pixel-8",
    });
    expect(res.body[2]).toMatchObject({ brand: null, category: null, created_at: null });
  });

  it("works with and without the trailing slash", async () => {
    await request(app).get("/products/").expect(200);
  });
});

describe("GET /products/with-best-prices", () => {
  it("gives each listed product its cheapest listing and leaves out products with none", async () => {
    const res = await request(app).get("/products/with-best-prices").expect(200);
    expect(res.body).toEqual([
      {
        id: cat.pixel.id, title: "Pixel 8", brand: "Google", category: "Mobile", image_url: "https://img.example/p8.png", slug: "pixel-8", created_at: "2026-05-03",
        bestPrice: { price: 649, platform: "Amazon", seller_name: "A", product_url: "https://amazon.example/p8" },
      },
      {
        id: cat.iphone.id, title: "iPhone 15 Pro", brand: "Apple", category: "Mobile", image_url: null, slug: "iphone-15-pro", created_at: null,
        bestPrice: { price: 79999, platform: "Amazon", seller_name: null, product_url: null },
      },
    ]);
  });
});

describe("GET /products/:idOrSlug", () => {
  it("finds by numeric id and by slug", async () => {
    expect((await request(app).get(`/products/${cat.iphone.id}`).expect(200)).body.title).toBe("iPhone 15 Pro");
    expect((await request(app).get("/products/iphone-15-pro").expect(200)).body.id).toBe(cat.iphone.id);
  });

  it("404s for an unknown slug instead of returning the first product (old bug)", async () => {
    const res = await request(app).get("/products/no-such-slug").expect(404);
    expect(res.body).toEqual({ detail: "Product not found" });
  });

  it.each(["999999", "99999999999999999999", "0"])("404s for id %s (no 500 on out-of-range ids)", async (id) => {
    await request(app).get(`/products/${id}`).expect(404);
  });
});

describe("GET /products/:id/listings and /best-price", () => {
  it("returns all listings cheapest first, with UTC timestamps", async () => {
    const res = await request(app).get(`/products/${cat.pixel.id}/listings`).expect(200);
    expect(res.body.map((l: { price: number }) => l.price)).toEqual([649, 659, 699]);
    expect(res.body[0]).toEqual({
      id: cat.pixelAmazonNew.id, product_id: cat.pixel.id, platform: "Amazon", price: 649, rating: null,
      reviews_count: null, stock_status: "In Stock", product_url: "https://amazon.example/p8",
      seller_name: "A", recorded_at: "2026-06-20T08:01:00.000Z",
    });
  });

  it("also works by slug, and returns [] for a product with no listings", async () => {
    expect((await request(app).get("/products/pixel-8/listings").expect(200)).body).toHaveLength(3);
    expect((await request(app).get("/products/lonely/listings").expect(200)).body).toEqual([]);
  });

  it("returns the BestPrice shape", async () => {
    const res = await request(app).get(`/products/${cat.pixel.id}/best-price`).expect(200);
    expect(res.body).toEqual({
      product_id: cat.pixel.id, title: "Pixel 8", platform: "Amazon", price: 649,
      product_url: "https://amazon.example/p8", seller_name: "A", stock_status: "In Stock",
    });
  });

  it("404s with the right detail", async () => {
    expect((await request(app).get("/products/lonely/best-price").expect(404)).body).toEqual({ detail: "No listings found" });
    expect((await request(app).get("/products/nope/best-price").expect(404)).body).toEqual({ detail: "Product not found" });
    expect((await request(app).get("/products/999999/listings").expect(404)).body).toEqual({ detail: "Product not found" });
  });
});

describe("POST /products", () => {
  const body = { title: "Galaxy S23", brand: "Samsung", category: "Mobile" };

  it("requires login", async () => {
    const res = await request(app).post("/products").send(body).expect(401);
    expect(res.body).toEqual({ detail: "Not authenticated" });
    expect(await prisma.product.count()).toBe(3);
  });

  it("creates a product with id, a unique slug and today's date", async () => {
    const { auth } = await loggedInAdmin(app);
    const first = await request(app).post("/products").set(auth).send(body).expect(200);
    const today = new Date().toISOString().slice(0, 10);
    expect(first.body).toEqual({
      id: expect.any(Number), title: "Galaxy S23", brand: "Samsung", category: "Mobile",
      description: null, image_url: null, created_at: today, slug: "galaxy-s23",
    });
    const second = await request(app).post("/products").set(auth).send(body).expect(200);
    const third = await request(app).post("/products").set(auth).send(body).expect(200);
    expect([second.body.slug, third.body.slug]).toEqual(["galaxy-s23-2", "galaxy-s23-3"]);
    // The new product is reachable by its slug.
    expect((await request(app).get("/products/galaxy-s23-2").expect(200)).body.id).toBe(second.body.id);
  });

  it("treats empty optional fields as absent and uses a given slug", async () => {
    const { auth } = await loggedInAdmin(app);
    const res = await request(app)
      .post("/products").set(auth)
      .send({ ...body, image_url: "", description: "  ", slug: "my-phone" })
      .expect(200);
    expect(res.body).toMatchObject({ image_url: null, description: null, slug: "my-phone" });
  });

  it.each([
    ["missing brand", { title: "T", category: "C" }, /brand/],
    ["title over 255", { ...body, title: "x".repeat(256) }, /title/],
    ["javascript: image URL", { ...body, image_url: "javascript:alert(1)" }, /image_url/],
    ["bad slug", { ...body, slug: "Not A Slug" }, /slug/],
  ])("422 for %s", async (_n, bad, pattern) => {
    const { auth } = await loggedInAdmin(app);
    const res = await request(app).post("/products").set(auth).send(bad).expect(422);
    expect(res.body.detail).toMatch(pattern);
  });
});
