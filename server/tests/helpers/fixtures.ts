import { prisma } from "../../src/db.js";

/** Empty every table between tests, keeping the schema. */
export async function resetData() {
  await prisma.$executeRawUnsafe(
    "TRUNCATE users, products, product_listings, price_history, search_history RESTART IDENTITY CASCADE",
  );
}

// Made by the OLD Python backend's libraries, to prove compatibility:
//   bcrypt.hashpw(b"python-made-pass-1", bcrypt.gensalt(12))
export const PYTHON_BCRYPT = {
  password: "python-made-pass-1",
  hash: "$2b$12$KOmpAfRd/J1UmvJ6oeZJB.QNDIsynu8Joa.YfX.vfjWmPBq/vyf8.",
};

//   jose.jwt.encode({"user_id": ..., "email": "py@example.com", "exp": 2099-01-01},
//                   "test-only-secret-at-least-32-characters-long", algorithm="HS256")
export const PYTHON_JWT = {
  user_id: "6f1c1f2e-3d4b-4a5c-9e8f-0a1b2c3d4e5f",
  email: "py@example.com",
  token:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiNmYxYzFmMmUtM2Q0Yi00YTVjLTllOGYtMGExYjJjM2Q0ZTVmIiwiZW1haWwiOiJweUBleGFtcGxlLmNvbSIsImV4cCI6NDA3MDkwODgwMH0.9Fxr1ttLan2LWLu1lHvRaX-nngV_2v_jjH-jhi0v_GY",
};

/** Sign up and log in a fresh user; returns its id and an Authorization header. */
export async function loggedInUser(app: import("express").Express, email = `u${Date.now()}${Math.random().toString(36).slice(2, 6)}@example.com`) {
  const { default: request } = await import("supertest");
  const password = "correct-horse-1";
  await request(app).post("/auth/signup").send({ full_name: "Tester", email, password }).expect(201);
  const res = await request(app).post("/auth/login").send({ email, password }).expect(200);
  return { userId: res.body.user_id as string, auth: { Authorization: `Bearer ${res.body.access_token}` } };
}

/** A small catalogue with the live data's quirks: nullable brand, DATE created_at, minute timestamps. */
export async function seedCatalogue() {
  const pixel = await prisma.product.create({
    data: { title: "Pixel 8", brand: "Google", category: "Mobile", slug: "pixel-8",
            image_url: "https://img.example/p8.png", created_at: new Date("2026-05-03") },
  });
  const iphone = await prisma.product.create({
    data: { title: "iPhone 15 Pro", brand: "Apple", category: "Mobile", slug: "iphone-15-pro" },
  });
  const lonely = await prisma.product.create({ data: { title: "Lonely 50% Off", slug: "lonely" } });

  const at = (s: string) => new Date(`${s}Z`);
  const pixelAmazonOld = await prisma.productListing.create({
    data: { product_id: pixel.id, platform: "Amazon", price: 699, recorded_at: at("2026-06-19T08:00:00") } });
  const pixelAmazonNew = await prisma.productListing.create({
    data: { product_id: pixel.id, platform: "Amazon", price: 649, stock_status: "In Stock",
            seller_name: "A", product_url: "https://amazon.example/p8", recorded_at: at("2026-06-20T08:01:00") } });
  const pixelFlipkart = await prisma.productListing.create({
    data: { product_id: pixel.id, platform: "Flipkart", price: 659, recorded_at: at("2026-06-20T20:59:00") } });
  const iphoneAmazon = await prisma.productListing.create({
    data: { product_id: iphone.id, platform: "Amazon", price: 79999, stock_status: "Out of Stock", recorded_at: null } });
  return { pixel, iphone, lonely, pixelAmazonOld, pixelAmazonNew, pixelFlipkart, iphoneAmazon };
}

export const ADMIN_ID = "00000000-0000-4000-8000-0000000000ad"; // listed in ADMIN_USER_IDS by setupEnv

/** Create (if needed) and log in the admin user listed in ADMIN_USER_IDS. */
export async function loggedInAdmin(app: import("express").Express) {
  const { default: request } = await import("supertest");
  const { hashPassword } = await import("../../src/lib/password.js");
  const email = "admin@example.com";
  const password = "admin-pass-123";
  await prisma.user.upsert({
    where: { id: ADMIN_ID },
    update: {},
    create: { id: ADMIN_ID, full_name: "Admin", email, password_hash: await hashPassword(password) },
  });
  const res = await request(app).post("/auth/login").send({ email, password }).expect(200);
  return { userId: ADMIN_ID, auth: { Authorization: `Bearer ${res.body.access_token}` } };
}
