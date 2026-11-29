import { TEST_LIMITS, LLM_LIMITS } from "@leveldev/shared";
import { getEnv } from "./env.js";

export const LIMITS = {
  ...TEST_LIMITS,
  quotaPracticePerDay: () => getEnv().QUOTA_PRACTICE_PER_DAY,
  quotaRecruiterPerDay: () => getEnv().QUOTA_RECRUITER_PER_DAY,
  llm: LLM_LIMITS,
} as const;

export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE: 422,
  TOO_MANY: 429,
  INTERNAL: 500,
} as const;
