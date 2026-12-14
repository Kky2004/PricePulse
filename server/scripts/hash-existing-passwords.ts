/**
 * One-time fix: replace plain-text values in users.password_hash with bcrypt hashes.
 *
 *   npm run hash-passwords            # dry run (default): counts only, changes nothing
 *   npm run hash-passwords -- --apply # hash them
 *
 * - Prints counts only. Never prints a password, a hash or an email.
 * - Safe to run again: values that are already bcrypt hashes are skipped.
 * - Each update only applies if the row still holds the value we read, so a
 *   user who changes their password meanwhile is not overwritten.
 * - Users keep logging in with the same password.
 */
import { pathToFileURL } from "node:url";
import { prisma } from "../src/db.js";
import { MAX_PASSWORD_BYTES, hashPassword, isBcryptHash, passwordByteLength } from "../src/lib/password.js";

export interface HashReport {
  total: number;
  alreadyHashed: number;
  plainText: number;
  tooLong: number;
  hashed: number;
  skippedChanged: number;
  applied: boolean;
}

export async function hashExistingPasswords(apply: boolean): Promise<HashReport> {
  const users = await prisma.user.findMany({ select: { id: true, password_hash: true } });

  const plain = users.filter((u) => !isBcryptHash(u.password_hash));
  // bcrypt can't represent more than 72 bytes; those accounts need a reset.
  const tooLong = plain.filter((u) => passwordByteLength(u.password_hash) > MAX_PASSWORD_BYTES);
  const fixable = plain.filter((u) => passwordByteLength(u.password_hash) <= MAX_PASSWORD_BYTES);

  const report: HashReport = {
    total: users.length,
    alreadyHashed: users.length - plain.length,
    plainText: plain.length,
    tooLong: tooLong.length,
    hashed: 0,
    skippedChanged: 0,
    applied: apply,
  };
  if (!apply) return report;

  for (const u of fixable) {
    const { count } = await prisma.user.updateMany({
      where: { id: u.id, password_hash: u.password_hash },
      data: { password_hash: await hashPassword(u.password_hash) },
    });
    if (count === 1) report.hashed += 1;
    else report.skippedChanged += 1;
  }
  return report;
}

function printReport(r: HashReport) {
  console.log(`Users: ${r.total}. Already bcrypt: ${r.alreadyHashed}. Plain text: ${r.plainText}.`);
  if (r.tooLong) console.log(`Plain-text values over 72 bytes (left unchanged, need a reset): ${r.tooLong}.`);
  if (r.applied) {
    console.log(`Hashed: ${r.hashed}. Skipped because the row changed meanwhile: ${r.skippedChanged}.`);
  } else {
    console.log("Dry run: nothing changed. Re-run with --apply to hash them.");
  }
}

// Run only when executed directly, not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  hashExistingPasswords(process.argv.includes("--apply"))
    .then(printReport)
    .catch((err: unknown) => {
      console.error("Failed:", err instanceof Error ? err.message : "unknown error");
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
