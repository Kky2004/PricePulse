// Every URL the frontend's services call (frontend/src/services/*.ts), with
// the method they use. If a route is renamed or dropped, this fails here
// instead of in the browser.
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInAdmin, loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";

const app = createApp();
let auth: Record<string, string>;
let id: number;

beforeAll(async () => {
  await resetData();
  const cat = await seedCatalogue();
  id = cat.pixel.id;
  ({ auth } = await loggedInUser(app, "contract@example.com"));
  await request(app).post("/history/pixel").set(auth);
});
afterAll(() => prisma.$disconnect());

describe("frontend contract", () => {
  const gets = () => [
    "/products",                     // dashboardService.getProducts, compareService, productService
    "/products/with-best-prices",    // dashboardService
    `/products/${id}`,               // productService.getProductById
    `/products/${id}/best-price`,    // dashboardService, productDetailService
    `/products/${id}/listings`,      // productDetailService
    "/dashboard/stats",              // dashboardService
    "/listings",                     // compareService.getAllListings
    `/price-trend/${id}`,            // priceService, productDetailService
    "/price-trends",                 // priceService
    "/search?query=pixel",           // searchService
    "/search/suggestions?query=pix", // searchService
    "/history/",                     // historyServices (with token)
  ];

  it("every GET the frontend makes succeeds with JSON", async () => {
    for (const url of gets()) {
      const res = await request(app).get(url).set(auth);
      expect(res.status, url).toBe(200);
      expect(res.headers["content-type"], url).toMatch(/application\/json/);
    }
  });

  it("the frontend's writes succeed with a token", async () => {
    await request(app).post("/auth/login").send({ email: "contract@example.com", password: "correct-horse-1" }).expect(200);
    // compareService.createCustomTrack (admin only): POST /products then POST /listings with the new id.
    const admin = (await loggedInAdmin(app)).auth;
    const product = await request(app).post("/products").set(admin)
      .send({ title: "Tracked thing", brand: "Custom", category: "Misc" }).expect(200);
    await request(app).post("/listings").set(admin)
      .send({ product_id: product.body.id, platform: "Amazon", price: 100, stock_status: "In Stock" }).expect(201);
    // historyServices.logSearch / deleteSearchHistoryItem
    await request(app).post("/history/tracked").set(auth).expect(200);
    const [item] = (await request(app).get("/history/").set(auth)).body;
    await request(app).delete(`/history/${item.id}`).set(auth).expect(200);
  });
});
