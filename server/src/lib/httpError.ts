/** An error that becomes `{ detail }` with the given status code. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super(detail);
  }
}

export const notFound = (detail = "Not Found") => new HttpError(404, detail);
