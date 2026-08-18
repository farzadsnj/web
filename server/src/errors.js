/**
 * Error type for failures that are safe to describe to the client.
 * Anything else is reported as a generic 500 while the details are logged.
 */
export class HttpError extends Error {
  constructor(status, message, options) {
    super(message, options);
    this.name = "HttpError";
    this.status = status;
  }
}

export function badRequest(message) {
  return new HttpError(400, message);
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Unknown endpoint: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars -- Express identifies error middleware by arity
export function errorHandler(err, req, res, next) {
  const status = err instanceof HttpError ? err.status : bodyParserStatus(err) ?? 500;
  const where = `${req.method} ${req.originalUrl}`;

  if (status >= 500) {
    console.error(`[error] ${where} failed:`, err);
  } else {
    console.warn(`[warn] ${where} rejected with ${status}: ${err.message}`);
  }

  if (res.headersSent) {
    // The response is already streaming; destroy it so the client sees a
    // truncated body instead of a silently successful-looking one.
    return req.socket.destroy();
  }

  const exposed = err instanceof HttpError || status < 500;
  res.status(status).json({ error: exposed ? err.message : "Internal server error" });
}

function bodyParserStatus(err) {
  if (err?.type === "entity.parse.failed") return 400;
  if (err?.type === "entity.too.large") return 413;
  return typeof err?.status === "number" ? err.status : null;
}
