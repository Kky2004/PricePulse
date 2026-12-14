import type { NextFunction, Request, Response } from "express";
import { prisma } from "../db.js";
import { HttpError } from "../lib/httpError.js";
import { verifyAccessToken } from "../lib/jwt.js";
import { env } from "../env.js";
import type { User } from "../generated/prisma/client.js";

const unauthorized = () =>
  new HttpError(401, "Not authenticated", { "WWW-Authenticate": "Bearer" });

function bearerToken(req: Request): string | null {
  const header = req.get("authorization");
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (rest.length > 0 || !token || scheme?.toLowerCase() !== "bearer") return null;
  return token;
}

async function userFromRequest(req: Request): Promise<User | null> {
  const token = bearerToken(req);
  if (!token) return null;
  const payload = verifyAccessToken(token);
  if (!payload) return null;
  // Load the user from the DB so a deleted account's token stops working.
  return prisma.user.findUnique({ where: { id: payload.user_id } });
}

/** Require a valid token. Use on every create/update/delete route and on history. */
export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) throw unauthorized();
  req.user = user;
  next();
}

export const isAdmin = (user: Pick<User, "id">) => env.ADMIN_USER_IDS.has(user.id.toLowerCase());

/**
 * Require a logged-in admin (ADMIN_USER_IDS). 401 without a valid login,
 * 403 for a valid login that isn't an admin. Use on catalogue writes.
 */
export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  await requireUser(req, res, () => {});
  if (!isAdmin(currentUser(req))) throw new HttpError(403, "Admin access required");
  next();
}

/** For public routes that behave differently when logged in. A bad token counts as logged out. */
export async function optionalUser(req: Request, _res: Response, next: NextFunction) {
  req.user = (await userFromRequest(req)) ?? undefined;
  next();
}

/** The user set by requireUser. Throws if the middleware is missing, which is a programming error. */
export function currentUser(req: Request): User {
  if (!req.user) throw new Error("currentUser() used on a route without requireUser");
  return req.user;
}
