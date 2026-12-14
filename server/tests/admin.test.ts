import { spawnSync } from "node:child_process";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { ADMIN_ID, loggedInAdmin, loggedInUser, resetData, seedCatalogue } from "./helpers/fixtures.js";
import { SERVER_DIR } from "./helpers/localDb.js";

const app = createApp();
let cat: Awaited<ReturnType<typeof seedCatalogue>>;
beforeEach(async () => {
  await resetData();
  cat = await seedCatalogue();
});
afterAll(() => prisma.$disconnect());

const snapshot = async () => ({
  products: await prisma.product.findMany({ orderBy: { id: "asc" } }),
  listings: await prisma.productListing.findMany({ orderBy: { id: "asc" } }),
  prices: await prisma.priceHistory.findMany({ orderBy: { id: "asc" } }),
});

const adminRoutes = () =>
  [
    ["post", "/products", { title: "New", brand: "B", category: "C" }, 200],
    ["post", "/listings", { product_id: cat.iphone.id, platform: "Flipkart", price: 1 }, 201],
    ["put", `/listings/${cat.pixelFlipkart.id}`, { product_id: cat.pixel.id, platform: "Flipkart", price: 2 }, 200],
    ["delete", `/listings/${cat.pixelAmazonOld.id}`, undefined, 204],
    ["post", "/price-history", { product_listing_id: cat.pixelFlipkart.id, price: 3 }, 201],
  ] as const;

describe("admin-only catalogue writes", () => {
  it("401 without login, 403 for a normal user, and nothing changes", async () => {
    const { auth } = await loggedInUser(app);
    const before = await snapshot();
    for (const [method, url, body] of adminRoutes()) {
      const anon = await request(app)[method](url).send(body);
      expect(anon.status, `${method} ${url} anon`).toBe(401);

      const user = await request(app)[method](url).set(auth).send(body);
      expect(user.status, `${method} ${url} user`).toBe(403);
      expect(user.body).toEqual({ detail: "Admin access required" });
    }
    expect(await snapshot()).toEqual(before);
  });

  it("succeeds for a user listed in ADMIN_USER_IDS", async () => {
    const { auth } = await loggedInAdmin(app);
    for (const [method, url, body, status] of adminRoutes()) {
      const res = await request(app)[method](url).set(auth).send(body);
      expect(res.status, `${method} ${url}: ${JSON.stringify(res.body)}`).toBe(status);
    }
  });

  it("checks admin status on every request, so removing someone takes effect at once", async () => {
    // A token belongs to a user id; admin rights are looked up from the env list,
    // not stored in the token, so a token can't carry stale admin rights.
    const { auth } = await loggedInUser(app);
    const res = await request(app).post("/products").set(auth).send({ title: "x", brand: "b", category: "c" });
    expect(res.status).toBe(403);
  });
});

describe("is_admin flag for the frontend", () => {
  it("is true for the admin and false otherwise, on login and /auth/me", async () => {
    const admin = await loggedInAdmin(app);
    const user = await loggedInUser(app);
    expect((await request(app).get("/auth/me").set(admin.auth).expect(200)).body).toMatchObject({ user_id: ADMIN_ID, is_admin: true });
    expect((await request(app).get("/auth/me").set(user.auth).expect(200)).body.is_admin).toBe(false);
    const login = await request(app).post("/auth/login").send({ email: "admin@example.com", password: "admin-pass-123" }).expect(200);
    expect(login.body.is_admin).toBe(true);
  });
});

describe("history stays per user, even for admins", () => {
  it("an admin sees only their own searches and can't delete anyone else's", async () => {
    const admin = await loggedInAdmin(app);
    const user = await loggedInUser(app);
    await request(app).post("/history/private-thing").set(user.auth).expect(200);
    expect((await request(app).get("/history").set(admin.auth).expect(200)).body).toEqual([]);
    const [item] = (await request(app).get("/history").set(user.auth)).body;
    await request(app).delete(`/history/${item.id}`).set(admin.auth).expect(404);
  });
});

describe("ADMIN_USER_IDS validation", () => {
  it("refuses to start with a value that isn't a list of UUIDs, without printing it", () => {
    const tsx = path.join(SERVER_DIR, "node_modules", "tsx", "dist", "cli.mjs");
    const r = spawnSync(process.execPath, [tsx, "-e", "import('./src/env.ts').catch((e) => { console.error(e.message); process.exit(1); })"], {
      cwd: SERVER_DIR,
      env: { ...process.env, ADMIN_USER_IDS: "alice@example.com" },
      encoding: "utf8",
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/ADMIN_USER_IDS must be user UUIDs/);
    expect(r.stderr).not.toContain("alice@example.com");
  });
});
