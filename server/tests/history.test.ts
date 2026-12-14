import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { loggedInUser, resetData } from "./helpers/fixtures.js";

const app = createApp();
beforeEach(resetData);
afterAll(() => prisma.$disconnect());

describe("search history", () => {
  it.each([
    ["get", "/history/"],
    ["post", "/history/iphone"],
    ["delete", "/history/1"],
  ] as const)("%s %s needs a login", async (method, url) => {
    expect((await request(app)[method](url).expect(401)).body).toEqual({ detail: "Not authenticated" });
  });

  it("saves, lists newest first, and never shows other users' or ownerless rows", async () => {
    const a = await loggedInUser(app);
    const b = await loggedInUser(app);
    // An old row from before accounts existed.
    await prisma.searchHistory.create({ data: { product_name: "legacy", searched_at: new Date("2026-06-01T09:25:00Z") } });

    expect((await request(app).post("/history/pixel").set(a.auth).expect(200)).body).toEqual({ message: "Search saved" });
    await request(app).post(`/history/${encodeURIComponent("galaxy s23")}`).set(a.auth).expect(200);
    await request(app).post("/history/secret").set(b.auth).expect(200);

    const mine = await request(app).get("/history").set(a.auth).expect(200);
    expect(mine.body).toEqual([
      { id: expect.any(Number), product_name: "galaxy s23", searched_at: expect.any(String) },
      { id: expect.any(Number), product_name: "pixel", searched_at: expect.any(String) },
    ]);
    expect((await request(app).get("/history/").set(b.auth).expect(200)).body.map((r: { product_name: string }) => r.product_name))
      .toEqual(["secret"]);
  });

  it("lets a user delete only their own items", async () => {
    const a = await loggedInUser(app);
    const b = await loggedInUser(app);
    await request(app).post("/history/pixel").set(a.auth).expect(200);
    const [item] = (await request(app).get("/history").set(a.auth)).body;

    const theirs = await request(app).delete(`/history/${item.id}`).set(b.auth).expect(404);
    expect(theirs.body).toEqual({ detail: "History item not found" });
    expect((await request(app).delete(`/history/${item.id}`).set(a.auth).expect(200)).body)
      .toEqual({ message: "History item deleted successfully" });
    await request(app).delete(`/history/${item.id}`).set(a.auth).expect(404);
    await request(app).delete("/history/abc").set(a.auth).expect(422);
  });

  it("rejects blank or over-long terms and honours limit", async () => {
    const a = await loggedInUser(app);
    await request(app).post(`/history/${encodeURIComponent("   ")}`).set(a.auth).expect(422);
    await request(app).post(`/history/${"x".repeat(201)}`).set(a.auth).expect(422);
    for (const t of ["a", "b", "c"]) await request(app).post(`/history/${t}`).set(a.auth).expect(200);
    expect((await request(app).get("/history").query({ limit: 2 }).set(a.auth).expect(200)).body).toHaveLength(2);
  });
});
