import { Router, type Request } from "express";
import { z } from "zod";
import { createTestSchema, saveAnswerSchema, uuidSchema } from "@leveldev/shared";
import {
  asyncHandler,
  created,
  ok,
  userId,
  validateBody,
  validateParams,
} from "../../common/http.js";
import { authenticate, requireRole } from "../auth/auth.middleware.js";
import { AppError } from "../../common/AppError.js";
import {
  createCompanyTest,
  deleteQuestion,
  disablePublicLink,
  exportResultsCsv,
  getAttemptDetail,
  getCompanyTestDetail,
  getPublicAttempt,
  getPublicResult,
  getPublicTestInfo,
  listCompanyTests,
  listReviewQuestions,
  listTestResults,
  publishTest,
  regeneratePublicToken,
  regenerateQuestion,
  savePublicAnswer,
  startPublicAttempt,
  submitPublicAttempt,
  updatePublicLink,
} from "./company.service.js";

const idParams = z.object({ id: uuidSchema });
const qParams = z.object({ id: uuidSchema, questionId: uuidSchema });
const attemptParams = z.object({ attemptId: uuidSchema });
const tokenParams = z.object({ token: z.string().min(8).max(128) });
const startBody = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(200),
  consent: z.literal(true),
});
const linkBody = z
  .object({
    expiresAt: z.string().datetime().nullable().optional(),
    showResultToCandidate: z.boolean().optional(),
  })
  .refine((v) => v.expiresAt !== undefined || v.showResultToCandidate !== undefined);

export const companyRouter = Router();
companyRouter.use(authenticate, requireRole("RECRUITER", "ADMIN"));

companyRouter.get(
  "/tests",
  asyncHandler(async (req, res) => {
    ok(res, await listCompanyTests(userId(req)));
  }),
);

companyRouter.post(
  "/tests",
  validateBody(createTestSchema),
  asyncHandler(async (req, res) => {
    created(res, await createCompanyTest(userId(req), req.body as never));
  }),
);

companyRouter.get(
  "/tests/:id",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    ok(res, await getCompanyTestDetail(userId(req), id));
  }),
);

companyRouter.get(
  "/tests/:id/questions",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    ok(res, await listReviewQuestions(userId(req), id));
  }),
);

companyRouter.delete(
  "/tests/:id/questions/:questionId",
  validateParams(qParams),
  asyncHandler(async (req, res) => {
    const { id, questionId } = req.params as { id: string; questionId: string };
    await deleteQuestion(userId(req), id, questionId);
    ok(res, { deleted: true });
  }),
);

companyRouter.post(
  "/tests/:id/questions/:questionId/regenerate",
  validateParams(qParams),
  asyncHandler(async (req, res) => {
    const { id, questionId } = req.params as { id: string; questionId: string };
    await regenerateQuestion(userId(req), id, questionId);
    ok(res, await listReviewQuestions(userId(req), id));
  }),
);

companyRouter.post(
  "/tests/:id/publish",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await publishTest(userId(req), id);
    ok(res, { published: true });
  }),
);

companyRouter.post(
  "/tests/:id/public-token/regenerate",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await regeneratePublicToken(userId(req), id);
    ok(res, { regenerated: true });
  }),
);

companyRouter.delete(
  "/tests/:id/public-token",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await disablePublicLink(userId(req), id);
    ok(res, { disabled: true });
  }),
);

companyRouter.patch(
  "/tests/:id/public-link",
  validateParams(idParams),
  validateBody(linkBody),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await updatePublicLink(userId(req), id, req.body as never);
    ok(res, { updated: true });
  }),
);

companyRouter.get(
  "/tests/:id/results",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    ok(res, await listTestResults(userId(req), id));
  }),
);

companyRouter.get(
  "/tests/:id/export.csv",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const csv = await exportResultsCsv(userId(req), id);
    res.setHeader("content-type", "text/csv; charset=utf-8");
    res.setHeader("content-disposition", `attachment; filename="results-${id}.csv"`);
    res.send(csv);
  }),
);

companyRouter.get(
  "/attempts/:attemptId",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    ok(res, await getAttemptDetail(userId(req), attemptId));
  }),
);

// ---------- Routes publiques (sans auth utilisateur) ----------

export const publicRouter = Router();

publicRouter.get(
  "/tests/:token",
  validateParams(tokenParams),
  asyncHandler(async (req, res) => {
    const { token } = req.params as { token: string };
    ok(res, await getPublicTestInfo(token));
  }),
);

publicRouter.post(
  "/tests/:token/attempts",
  validateParams(tokenParams),
  validateBody(startBody),
  asyncHandler(async (req, res) => {
    const { token } = req.params as { token: string };
    created(res, await startPublicAttempt(token, req.body as never));
  }),
);

function attemptAuth(req: Request): string {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw AppError.unauthorized("Missing attempt token");
  return header.slice(7);
}
publicRouter.get(
  "/attempts/current",
  asyncHandler(async (req, res) => {
    ok(res, await getPublicAttempt(attemptAuth(req)));
  }),
);

publicRouter.put(
  "/attempts/current/questions/:questionId/answer",
  validateParams(z.object({ questionId: uuidSchema })),
  validateBody(saveAnswerSchema),
  asyncHandler(async (req, res) => {
    const { questionId } = req.params as { questionId: string };
    await savePublicAnswer(attemptAuth(req), questionId, req.body as never);
    ok(res, { saved: true });
  }),
);

publicRouter.post(
  "/attempts/current/submit",
  asyncHandler(async (req, res) => {
    ok(res, await submitPublicAttempt(attemptAuth(req)));
  }),
);

publicRouter.get(
  "/attempts/current/result",
  asyncHandler(async (req, res) => {
    ok(res, await getPublicResult(attemptAuth(req)));
  }),
);
