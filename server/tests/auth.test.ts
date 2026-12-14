import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { PYTHON_BCRYPT, PYTHON_JWT, resetData } from "./helpers/fixtures.js";

const app = createApp();
const SECRET = "test-only-secret-at-least-32-characters-long";

beforeEach(resetData);
afterAll(() => prisma.$disconnect());

async function signup(email = "user@example.com", password = "correct-horse-1") {
  const res = await request(app).post("/auth/signup").send({ full_name: "Test User", email, password });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return { email, password, userId: res.body.user_id as string };
}

async function login(email: string, password: string) {
  return request(app).post("/auth/login").send({ email, password });
}

describe("signup", () => {
  it("stores a bcrypt hash, never the password", async () => {
    const { email, password } = await signup();
    const user = await prisma.user.findFirstOrThrow({ where: { email } });
    expect(user.password_hash).not.toBe(password);
    expect(user.password_hash).toMatch(/^\$2[aby]\$\d{2}\$.{53}$/);
  });

  it("returns the FastAPI response shape", async () => {
    const res = await request(app)
      .post("/auth/signup")
      .send({ full_name: "  A  ", email: "Mixed@Example.com", password: "long-enough" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ message: "User registered successfully", user_id: expect.any(String) });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: res.body.user_id } });
    expect(user.email).toBe("mixed@example.com");
    expect(user.full_name).toBe("A");
  });

  it("rejects a duplicate email, ignoring case", async () => {
    await signup("dup@example.com");
    const res = await request(app)
      .post("/auth/signup")
      .send({ full_name: "B", email: "DUP@example.com", password: "another-pass" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ detail: "Email already registered" });
  });

  it.each([
    ["short password", { full_name: "A", email: "a@example.com", password: "short" }, /at least 8/],
    ["password over 72 bytes", { full_name: "A", email: "a@example.com", password: "é".repeat(37) }, /72 bytes/],
    ["bad email", { full_name: "A", email: "not-an-email", password: "long-enough" }, /email/],
    ["missing name", { email: "a@example.com", password: "long-enough" }, /full_name/],
  ])("422 with a string detail for %s", async (_name, body, pattern) => {
    const res = await request(app).post("/auth/signup").send(body);
    expect(res.status).toBe(422);
    expect(typeof res.body.detail).toBe("string");
    expect(res.body.detail).toMatch(pattern);
  });
});

describe("login", () => {
  it("returns a token and the FastAPI response shape", async () => {
    const { email, password, userId } = await signup();
    const res = await login(email, password);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      message: "Login successful",
      access_token: expect.any(String),
      token_type: "bearer",
      user_id: userId,
      full_name: "Test User",
      email,
      is_admin: false,
    });
    const decoded = jwt.verify(res.body.access_token, SECRET, { algorithms: ["HS256"] }) as jwt.JwtPayload;
    expect(decoded).toMatchObject({ user_id: userId, email });
    expect(decoded.exp! - decoded.iat!).toBe(60 * 60);
  });

  it("gives an identical error for unknown email and wrong password", async () => {
    const { email } = await signup();
    const wrong = await login(email, "wrong-password");
    const unknown = await login("ghost@example.com", "wrong-password");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual({ detail: "Invalid email or password" });
    expect(unknown.body).toEqual(wrong.body);
  });

  it("accepts a hash created by the old Python backend", async () => {
    await prisma.user.create({
      data: { full_name: "Py", email: "py@example.com", password_hash: PYTHON_BCRYPT.hash },
    });
    expect((await login("py@example.com", PYTHON_BCRYPT.password)).status).toBe(200);
    expect((await login("py@example.com", "not-it")).status).toBe(401);
  });

  it("finds legacy mixed-case emails", async () => {
    await prisma.user.create({
      data: { full_name: "Old", email: "Old.User@Example.com", password_hash: PYTHON_BCRYPT.hash },
    });
    expect((await login("old.user@example.com", PYTHON_BCRYPT.password)).status).toBe(200);
  });

  it("never matches a plain-text stored password", async () => {
    await prisma.user.create({
      data: { full_name: "Legacy", email: "legacy@example.com", password_hash: "plain-text-pass" },
    });
    const res = await login("legacy@example.com", "plain-text-pass");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ detail: "Invalid email or password" });
  });

  it("rejects a password over 72 bytes even if its first 72 bytes match", async () => {
    const password = "a".repeat(72);
    // bcrypt ignores bytes after 72, so without our length check "a"*72 + "extra"
    // would match this hash.
    await prisma.user.create({
      data: { full_name: "L", email: "long@example.com", password_hash: await bcrypt.hash(password, 4) },
    });
    expect((await login("long@example.com", password)).status).toBe(200);
    const res = await login("long@example.com", password + "extra");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ detail: "Invalid email or password" });
  });
});

describe("GET /auth/me and token checks", () => {
  const me = (header?: string) => {
    const req = request(app).get("/auth/me");
    return header ? req.set("Authorization", header) : req;
  };

  it("returns the user for a valid token", async () => {
    const { email, password, userId } = await signup();
    const token = (await login(email, password)).body.access_token;
    const res = await me(`Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user_id: userId, full_name: "Test User", email, is_admin: false });
  });

  it("accepts a token issued by the old Python backend", async () => {
    await prisma.user.create({
      data: { id: PYTHON_JWT.user_id, full_name: "Py", email: PYTHON_JWT.email, password_hash: PYTHON_BCRYPT.hash },
    });
    const res = await me(`Bearer ${PYTHON_JWT.token}`);
    expect(res.status).toBe(200);
    expect(res.body.user_id).toBe(PYTHON_JWT.user_id);
  });

  it("401s with WWW-Authenticate for missing or bad tokens", async () => {
    const { userId, email } = await signup();
    const now = Math.floor(Date.now() / 1000);
    const cases = [
      undefined,
      "Bearer",
      "Bearer garbage",
      "Basic dXNlcjpwYXNz",
      // expired
      `Bearer ${jwt.sign({ user_id: userId, email, exp: now - 10 }, SECRET, { algorithm: "HS256" })}`,
      // signed with another secret
      `Bearer ${jwt.sign({ user_id: userId, email }, "some-other-secret-that-is-long-enough!!", { algorithm: "HS256" })}`,
      // unsigned "alg: none"
      `Bearer ${jwt.sign({ user_id: userId, email }, "", { algorithm: "none" })}`,
      // valid signature but payload without user_id
      `Bearer ${jwt.sign({ email }, SECRET, { algorithm: "HS256" })}`,
    ];
    for (const header of cases) {
      const res = await me(header);
      expect(res.status, String(header)).toBe(401);
      expect(res.body).toEqual({ detail: "Not authenticated" });
      expect(res.headers["www-authenticate"]).toBe("Bearer");
    }
  });

  it("stops accepting a token once the user is deleted", async () => {
    const { email, password, userId } = await signup();
    const token = (await login(email, password)).body.access_token;
    await prisma.user.delete({ where: { id: userId } });
    expect((await me(`Bearer ${token}`)).status).toBe(401);
  });
});

describe("app-wide behaviour", () => {
  it("returns {detail} for unknown routes and malformed JSON", async () => {
    const missing = await request(app).get("/nope");
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ detail: "Not Found" });

    const bad = await request(app).post("/auth/login").set("Content-Type", "application/json").send("{oops");
    expect(bad.status).toBe(422);
    expect(bad.body).toEqual({ detail: "Request body is not valid JSON" });
  });

  it("sends CORS headers only to allowed origins", async () => {
    const allowed = await request(app).get("/").set("Origin", "http://localhost:3000");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(allowed.headers["access-control-allow-credentials"]).toBeUndefined();

    const denied = await request(app).get("/").set("Origin", "https://evil.example.com");
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();

    const preflight = await request(app)
      .options("/auth/login")
      .set("Origin", "https://frontend.example.com")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,authorization");
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe("https://frontend.example.com");
    expect(preflight.headers["access-control-allow-headers"]).toMatch(/authorization/i);
  });

  it("does not advertise Express", async () => {
    const res = await request(app).get("/");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
