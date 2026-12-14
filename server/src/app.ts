import cors from "cors";
import express from "express";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";
import { authRouter } from "./routes/auth.js";
import { productsRouter } from "./routes/products.js";
import { searchRouter } from "./routes/search.js";

/** Builds the app without listening, so tests can drive it with Supertest. */
export function createApp() {
  const app = express();
  app.disable("x-powered-by");

  // Only the listed frontend origins get CORS headers; browsers block the
  // rest. No credentials: the token travels in the Authorization header, not
  // in a cookie.
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: false,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.get("/", (_req, res) => {
    res.json({ message: "PricePulse API running" });
  });

  app.use("/auth", authRouter);
  app.use("/products", productsRouter);
  app.use("/search", searchRouter);
  // Listings, prices, history and dashboard routes: step 4.

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
