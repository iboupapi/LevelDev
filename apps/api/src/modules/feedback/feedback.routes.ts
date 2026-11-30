import { Router } from "express";
import { createFeedbackSchema } from "@leveldev/shared";
import { prisma } from "../../common/prisma.js";
import { asyncHandler, ok, userId, validateBody } from "../../common/http.js";
import { authenticate } from "../auth/auth.middleware.js";

export const feedbackRouter = Router();

feedbackRouter.post(
  "/",
  authenticate,
  validateBody(createFeedbackSchema),
  asyncHandler(async (req, res) => {
    const uid = userId(req);
    const body = req.body as { category: "BUG" | "IDEA" | "GENERAL"; message: string };
    const feedback = await prisma.feedback.create({
      data: { userId: uid, category: body.category, message: body.message },
      select: { id: true, createdAt: true },
    });
    ok(res, feedback, 201);
  }),
);
