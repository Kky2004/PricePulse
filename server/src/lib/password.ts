// Password hashing with bcrypt (bcryptjs: pure JS, no native build step).
// bcryptjs reads and writes the same $2a$/$2b$ format as Python's bcrypt, so
// hashes created by the old FastAPI backend keep working unchanged.
import bcrypt from "bcryptjs";
import { env } from "../env.js";

// bcrypt only uses the first 72 bytes of a password and ignores the rest.
// We reject longer passwords instead of letting two different passwords
// match the same hash.
export const MAX_PASSWORD_BYTES = 72;

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

export const passwordByteLength = (password: string) => Buffer.byteLength(password, "utf8");

export const isBcryptHash = (value: string | null | undefined): value is string =>
  typeof value === "string" && BCRYPT_HASH.test(value);

export function hashPassword(password: string): Promise<string> {
  if (passwordByteLength(password) > MAX_PASSWORD_BYTES) {
    throw new Error("Password longer than 72 bytes");
  }
  return bcrypt.hash(password, env.BCRYPT_ROUNDS);
}

/** Never throws. False for a wrong password, an over-long one, or a stored value that isn't a bcrypt hash. */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (passwordByteLength(password) > MAX_PASSWORD_BYTES) return false;
  if (!isBcryptHash(storedHash)) return false;
  try {
    return await bcrypt.compare(password, storedHash);
  } catch {
    return false;
  }
}

// A real hash of a random value. When the email is unknown we still run one
// bcrypt check against it, so "unknown email" and "wrong password" take about
// the same time and response timing doesn't reveal which emails exist.
let dummyHash: Promise<string> | undefined;
export function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash("timing-equaliser-not-a-real-password", env.BCRYPT_ROUNDS);
  return dummyHash;
}
