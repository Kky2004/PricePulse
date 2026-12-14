import type { z } from "zod";
import { HttpError } from "../lib/httpError.js";

// FastAPI returned 422 with an array in `detail`; the frontend shows `detail`
// as text, so we return one readable string instead (agreed change).
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => (issue.path.length ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}

/** Parse `data` with `schema`, or throw 422 { detail }. */
export function parseOr422<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(422, formatZodError(result.error));
  return result.data;
}
