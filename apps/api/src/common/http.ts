import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { AppError } from "./AppError.js";
import { logger } from "./logger.js";

declare module "express-serve-static-core" {
  interface Request {
    requestId: string;
  }
}

export function requestIdMiddleware(req: Request, _res: Response, next: NextFunction): void {
  req.requestId = (req.headers["x-request-id"] as string | undefined) ?? randomUUID();
  next();
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

export function validateBody(schema: ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(AppError.validation("Invalid request body", result.error.issues));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery(schema: ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(AppError.validation("Invalid query parameters", result.error.issues));
      return;
    }
    req.query = result.data as typeof req.query;
    next();
  };
}

export function validateParams(schema: ZodType<unknown>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(AppError.validation("Invalid path parameters", result.error.issues));
      return;
    }
    req.params = result.data as typeof req.params;
    next();
  };
}

export function ok(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data });
}

export function created(res: Response, data: unknown): void {
  ok(res, data, 201);
}

export function accepted(res: Response, data: unknown): void {
  ok(res, data, 202);
}

export function paginated(
  res: Response,
  data: unknown[],
  meta: { total: number; page: number; pageSize: number },
): void {
  res.status(200).json({ data, meta });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.httpStatus).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  logger.error({ err, requestId: req.requestId }, "unhandled_error");
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
}

/** Id de l'utilisateur authentifié — à utiliser après `authenticate`. */
export function userId(req: Request): string {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
}
