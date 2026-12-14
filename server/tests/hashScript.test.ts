import { spawnSync } from "node:child_process";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/db.js";
import { hashExistingPasswords } from "../scripts/hash-existing-passwords.js";
import { PYTHON_BCRYPT, resetData } from "./helpers/fixtures.js";
import { SERVER_DIR } from "./helpers/localDb.js";

const app = createApp();
const PLAIN_A = "legacy-plain-AAA";
const PLAIN_B = "legacy-plain-BBB";
const TOO_LONG = "x".repeat(80);

beforeEach(async () => {
  await resetData();
  await prisma.user.createMany({
    data: [
      { full_name: "Hashed", email: "hashed@example.com", password_hash: PYTHON_BCRYPT.hash },
      { full_name: "A", email: "a@example.com", password_hash: PLAIN_A },
      { full_name: "B", email: "b@example.com", password_hash: PLAIN_B },
      { full_name: "Long", email: "long@example.com", password_hash: TOO_LONG },
    ],
  });
});
afterAll(() => prisma.$disconnect());

const storedHashes = async () =>
  (await prisma.user.findMany({ orderBy: { email: "asc" } })).map((u) => u.password_hash);

function runCli(...args: string[]) {
  const tsx = path.join(SERVER_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  return spawnSync(process.execPath, [tsx, "scripts/hash-existing-passwords.ts", ...args], {
    cwd: SERVER_DIR,
    env: process.env,
    encoding: "utf8",
  });
}

describe("hash-existing-passwords", () => {
  it("dry run reports counts and changes nothing", async () => {
    const before = await storedHashes();
    const report = await hashExistingPasswords(false);
    expect(report).toEqual({
      total: 4, alreadyHashed: 1, plainText: 3, tooLong: 1, hashed: 0, skippedChanged: 0, applied: false,
    });
    expect(await storedHashes()).toEqual(before);
  });

  it("--apply hashes plain text, keeps logins working, and is safe to re-run", async () => {
    const first = await hashExistingPasswords(true);
    expect(first).toMatchObject({ plainText: 3, tooLong: 1, hashed: 2 });

    const byEmail = Object.fromEntries((await prisma.user.findMany()).map((u) => [u.email, u.password_hash]));
    expect(byEmail["a@example.com"]).toMatch(/^\$2[aby]\$/);
    expect(byEmail["b@example.com"]).toMatch(/^\$2[aby]\$/);
    expect(byEmail["hashed@example.com"]).toBe(PYTHON_BCRYPT.hash); // untouched
    expect(byEmail["long@example.com"]).toBe(TOO_LONG); // left for a reset

    expect((await request(app).post("/auth/login").send({ email: "a@example.com", password: PLAIN_A })).status).toBe(200);
    expect((await request(app).post("/auth/login").send({ email: "b@example.com", password: PLAIN_B })).status).toBe(200);

    const second = await hashExistingPasswords(true);
    expect(second).toMatchObject({ plainText: 1, hashed: 0 });
  });

  it("CLI output never contains passwords, hashes or emails", async () => {
    const dry = runCli();
    const apply = runCli("--apply");
    for (const r of [dry, apply]) {
      expect(r.status, r.stderr).toBe(0);
      const out = r.stdout + r.stderr;
      for (const secret of [PLAIN_A, PLAIN_B, TOO_LONG, PYTHON_BCRYPT.hash, "$2", "@example.com"]) {
        expect(out).not.toContain(secret);
      }
    }
    expect(dry.stdout).toContain("Dry run: nothing changed.");
    expect(apply.stdout).toContain("Hashed: 2.");
  });
});
