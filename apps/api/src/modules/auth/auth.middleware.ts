import type { NextFunction, Request, Response } from "express";
import type { Role } from "@leveldev/shared";
import { AppError } from "../../common/AppError.js";
import { verifyAccessToken } from "./tokens.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: { id: string; role: Role };
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7);
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(AppError.unauthorized("Missing access token"));
    return;
  }
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized("Authentication required"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(AppError.forbidden("Insufficient role"));
      return;
    }
    next();
  };
}
