import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import { createAccessToken } from "../lib/jwt.js";
import {
  MAX_PASSWORD_BYTES,
  getDummyHash,
  hashPassword,
  passwordByteLength,
  verifyPassword,
} from "../lib/password.js";
import { currentUser, isAdmin, requireUser } from "../middleware/auth.js";
import { parseOr422 } from "../middleware/validate.js";

const SignupSchema = z.object({
  full_name: z.string().trim().min(1).max(100),
  email: z.email().transform((e) => e.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .refine((p) => passwordByteLength(p) <= MAX_PASSWORD_BYTES, {
      message: `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
    }),
});

const LoginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

const INVALID_LOGIN = "Invalid email or password";

// Older rows may have mixed-case emails, so match case-insensitively.
const findByEmail = (email: string) =>
  prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });

export const authRouter = Router();

authRouter.post("/signup", async (req, res) => {
  const body = parseOr422(SignupSchema, req.body);

  if (await findByEmail(body.email)) {
    throw new HttpError(400, "Email already registered");
  }

  try {
    const user = await prisma.user.create({
      data: {
        full_name: body.full_name,
        email: body.email,
        password_hash: await hashPassword(body.password),
      },
    });
    res.status(201).json({ message: "User registered successfully", user_id: user.id });
  } catch (err) {
    // Two signups for the same email at once: the unique index catches the second.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(400, "Email already registered");
    }
    throw err;
  }
});

authRouter.post("/login", async (req, res) => {
  const body = parseOr422(LoginSchema, req.body);
  const user = await findByEmail(body.email);

  // Same status and message for "no such email" and "wrong password", and a
  // bcrypt check either way so the timing matches too.
  const valid = user
    ? await verifyPassword(body.password, user.password_hash)
    : (await verifyPassword(body.password, await getDummyHash()), false);

  if (!user || !valid) throw new HttpError(401, INVALID_LOGIN);

  res.json({
    message: "Login successful",
    access_token: createAccessToken({ user_id: user.id, email: user.email }),
    token_type: "bearer",
    user_id: user.id,
    full_name: user.full_name,
    email: user.email,
    // Lets the frontend hide admin-only controls. The server still checks.
    is_admin: isAdmin(user),
  });
});

authRouter.get("/me", requireUser, (req, res) => {
  const user = currentUser(req);
  res.json({ user_id: user.id, full_name: user.full_name, email: user.email, is_admin: isAdmin(user) });
});
