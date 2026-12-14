// Login tokens. Same format as the Phase 0 FastAPI backend (HS256, payload
// { user_id, email, exp }, signed with JWT_SECRET_KEY), so tokens issued by
// either backend are accepted by the other during the switch-over.
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../env.js";

const ALGORITHM = "HS256" as const;

const PayloadSchema = z.object({
  user_id: z.uuid(),
  email: z.string(),
});
export type TokenPayload = z.infer<typeof PayloadSchema>;

export function createAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET_KEY, {
    algorithm: ALGORITHM,
    expiresIn: env.JWT_EXPIRE_MINUTES * 60,
  });
}

/** The payload, or null if the token is malformed, tampered with or expired. */
export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    // Pin the algorithm: never let the token's own header choose it.
    const decoded = jwt.verify(token, env.JWT_SECRET_KEY, { algorithms: [ALGORITHM] });
    const parsed = PayloadSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
