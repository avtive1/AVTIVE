export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFIGURATION_ERROR"
  | "PROVIDER_ERROR"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly userMessage: string;

  constructor(options: {
    code: ErrorCode;
    userMessage: string;
    message?: string;
    statusCode?: number;
    cause?: unknown;
  }) {
    super(options.message ?? options.userMessage, { cause: options.cause });
    this.name = "AppError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? defaultStatusForCode(options.code);
    this.userMessage = options.userMessage;
  }
}

function defaultStatusForCode(code: ErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
      return 400;
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "PROVIDER_ERROR":
      return 502;
    case "CONFIGURATION_ERROR":
    case "INTERNAL_ERROR":
      return 500;
  }
}

export type UserSafeError = {
  code: ErrorCode;
  message: string;
  statusCode: number;
};

/**
 * Converts unknown errors into consistent, user-safe payloads without exposing
 * internal stack traces, secrets, or sensitive provider details.
 */
export function toUserSafeError(
  error: unknown,
  fallbackMessage = "Something went wrong. Please try again."
): UserSafeError {
  if (error instanceof AppError) {
    return {
      code: error.code,
      message: error.userMessage,
      statusCode: error.statusCode,
    };
  }

  return {
    code: "INTERNAL_ERROR",
    message: fallbackMessage,
    statusCode: 500,
  };
}
