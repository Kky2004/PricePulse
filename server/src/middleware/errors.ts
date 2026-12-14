import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../lib/httpError.js";

/** Unknown route: same body FastAPI returned. */
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ detail: "Not Found" });
};

/** Every error leaves the API as { detail: string }. Internals are logged, never sent. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.set(err.headers).status(err.status).json({ detail: err.detail });
    return;
  }
  // express.json() rejects a malformed body with a SyntaxError (status 400).
  if (err?.type === "entity.parse.failed") {
    res.status(422).json({ detail: "Request body is not valid JSON" });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ detail: "Request body too large" });
    return;
  }
  // Log method, path and error only. No headers or bodies: they can hold
  // tokens and passwords.
  console.error(`[error] ${req.method} ${req.path}:`, err instanceof Error ? err.stack : err);
  res.status(500).json({ detail: "Internal Server Error" });
};
