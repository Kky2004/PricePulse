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
