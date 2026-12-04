export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "TEST_EXPIRED"
  | "ATTEMPT_CLOSED"
  | "ATTEMPT_NOT_FOUND"
  | "INTERNAL_ERROR"
  | "BAD_REQUEST"
  | "UNPROCESSABLE";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly httpStatus: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }

  static badRequest(message: string, details?: unknown): AppError {
    return new AppError("BAD_REQUEST", 400, message, details);
  }
  static validation(message: string, details?: unknown): AppError {
    return new AppError("VALIDATION_ERROR", 422, message, details);
  }
  static unauthorized(message = "Unauthorized"): AppError {
    return new AppError("UNAUTHORIZED", 401, message);
  }
  static forbidden(message = "Forbidden", details?: unknown): AppError {
    return new AppError("FORBIDDEN", 403, message, details);
  }
  static notFound(message = "Not found"): AppError {
    return new AppError("NOT_FOUND", 404, message);
  }
  static conflict(message: string): AppError {
    return new AppError("CONFLICT", 409, message);
  }
  static quotaExceeded(message = "Daily quota exceeded", details?: unknown): AppError {
    return new AppError("QUOTA_EXCEEDED", 429, message, details);
  }
  static rateLimited(message = "Too many requests"): AppError {
    return new AppError("RATE_LIMITED", 429, message);
  }
  static internal(message = "Internal error"): AppError {
    return new AppError("INTERNAL_ERROR", 500, message);
  }
}
