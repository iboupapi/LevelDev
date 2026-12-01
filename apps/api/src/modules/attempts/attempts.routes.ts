import { Router } from "express";
import { z } from "zod";
import { saveAnswerSchema, uuidSchema } from "@leveldev/shared";
import {
  accepted,
  asyncHandler,
  ok,
  userId,
  validateBody,
  validateParams,
} from "../../common/http.js";
import { authenticate } from "../auth/auth.middleware.js";
import {
  createRetest,
  getAttemptDto,
  getResultDto,
  listMyAttempts,
  reportFocusLoss,
  saveAnswer,
  startAttempt,
  submitAttempt,
} from "./attempts.service.js";

const attemptParams = z.object({ attemptId: uuidSchema });
const questionParams = z.object({ attemptId: uuidSchema, questionId: uuidSchema });
const testParams = z.object({ testId: uuidSchema });

export const attemptsRouter = Router();

attemptsRouter.use(authenticate);

attemptsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    ok(res, await listMyAttempts(userId(req)));
  }),
);

attemptsRouter.post(
  "/tests/:testId/start",
  validateParams(testParams),
  asyncHandler(async (req, res) => {
    const { testId } = req.params as { testId: string };
    ok(res, await startAttempt(userId(req), testId));
  }),
);

attemptsRouter.get(
  "/:attemptId",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    ok(res, await getAttemptDto(userId(req), attemptId));
  }),
);

attemptsRouter.put(
  "/:attemptId/questions/:questionId/answer",
  validateParams(questionParams),
  validateBody(saveAnswerSchema),
  asyncHandler(async (req, res) => {
    const { attemptId, questionId } = req.params as { attemptId: string; questionId: string };
    await saveAnswer(
      userId(req),
      attemptId,
      questionId,
      req.body as z.infer<typeof saveAnswerSchema>,
    );
    ok(res, { saved: true });
  }),
);

attemptsRouter.post(
  "/:attemptId/submit",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    const result = await submitAttempt(userId(req), attemptId);
    accepted(res, result);
  }),
);

attemptsRouter.post(
  "/:attemptId/focus-loss",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    await reportFocusLoss(userId(req), attemptId);
    ok(res, { recorded: true });
  }),
);

attemptsRouter.post(
  "/:attemptId/retest",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    ok(res, await createRetest(userId(req), attemptId));
  }),
);

attemptsRouter.get(
  "/:attemptId/result",
  validateParams(attemptParams),
  asyncHandler(async (req, res) => {
    const { attemptId } = req.params as { attemptId: string };
    ok(res, await getResultDto(userId(req), attemptId));
  }),
);
