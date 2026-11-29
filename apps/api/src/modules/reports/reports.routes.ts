import { Router } from "express";
import { z } from "zod";
import { createReportSchema } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { AppError } from "../../common/AppError.js";
import { asyncHandler, ok, userId, validateBody, validateParams } from "../../common/http.js";
import { authenticate } from "../auth/auth.middleware.js";
import { reportsRepository } from "./reports.repository.js";

const paramsSchema = z.object({ questionId: z.string().uuid() });

export const reportsRouter = Router();

reportsRouter.post(
  "/:questionId",
  authenticate,
  validateParams(paramsSchema),
  validateBody(createReportSchema),
  asyncHandler(async (req, res) => {
    const questionId = (req.params as { questionId: string }).questionId;
    const uid = userId(req);
    const body = req.body as z.infer<typeof createReportSchema>;

    const question = await prisma.testQuestion.findUnique({
      where: { id: questionId },
      select: { id: true, testId: true },
    });
    if (!question) throw AppError.notFound("Question not found");

    const reason = body.reason;
    const report = await reportsRepository.create({
      questionId,
      testId: question.testId,
      userId: uid,
      reason,
      comment: body.comment,
    });
    ok(res, { id: report.id, reason: report.reason, comment: report.comment });
  }),
);
