import { HttpError } from "./httpError.js";

const INT4_MAX = 2_147_483_647;

/** "42" -> 42. Null for anything that isn't a plain positive integer in INTEGER range. */
export function parseId(raw: string): number | null {
  if (!/^\d{1,10}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= INT4_MAX ? n : null;
}

/** Like parseId, but a 422 { detail } instead of null. */
export function requireId(raw: string, name: string): number {
  const id = parseId(raw);
  if (id === null) throw new HttpError(422, `${name}: must be a positive integer`);
  return id;
}
