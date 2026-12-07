import "server-only";

export type ServerLogContext = {
  event: string;
  route?: string;
  code?: string;
  details?: Record<string, string | number | boolean | null | undefined>;
};

function extractSafeErrorInfo(error: unknown): {
  errorName: string;
  errorMessage: string;
} {
  if (error instanceof Error) {
    return {
      errorName: error.name || "Error",
      errorMessage: error.message.slice(0, 300),
    };
  }

  if (typeof error === "object" && error !== null) {
    const maybeMessage =
      "message" in error && typeof error.message === "string"
        ? error.message
        : undefined;
    const maybeCode =
      "code" in error && typeof error.code === "string" ? error.code : undefined;
    return {
      errorName: maybeCode ?? "NonErrorObject",
      errorMessage: (maybeMessage ?? "Unknown error object").slice(0, 300),
    };
  }

  return {
    errorName: typeof error,
    errorMessage: String(error).slice(0, 300),
  };
}

function sanitizeDetails(
  details: ServerLogContext["details"],
): Record<string, string | number | boolean | null> | undefined {
  if (!details) return undefined;

  const clean: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(details)) {
    if (value !== undefined) {
      clean[key] = typeof value === "string" ? value.slice(0, 200) : value;
    }
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
}

/**
 * Emits structured JSON logs on unexpected server errors without leaking
 * secrets, request bodies, session tokens, or PII.
 */
export function logServerError(context: ServerLogContext, error: unknown): void {
  const { errorName, errorMessage } = extractSafeErrorInfo(error);
  const safeDetails = sanitizeDetails(context.details);

  console.error(
    JSON.stringify({
      level: "error",
      timestamp: new Date().toISOString(),
      event: context.event,
      ...(context.route ? { route: context.route } : {}),
      ...(context.code ? { code: context.code } : {}),
      errorName,
      errorMessage,
      ...(safeDetails ? { details: safeDetails } : {}),
    }),
  );
}

/**
 * Emits structured JSON warnings for degraded-mode fallbacks (for example
 * cache misses or transient upstream rate-limit backend timeouts).
 */
export function logServerWarn(context: ServerLogContext, reason: unknown): void {
  const { errorName, errorMessage } = extractSafeErrorInfo(reason);
  const safeDetails = sanitizeDetails(context.details);

  console.warn(
    JSON.stringify({
      level: "warn",
      timestamp: new Date().toISOString(),
      event: context.event,
      ...(context.route ? { route: context.route } : {}),
      ...(context.code ? { code: context.code } : {}),
      errorName,
      errorMessage,
      ...(safeDetails ? { details: safeDetails } : {}),
    }),
  );
}
