import { Router } from "express";
import { z } from "zod";
import { createTestSchema } from "@leveldev/shared";
import {
  asyncHandler,
  created,
  ok,
  userId,
  validateBody,
  validateParams,
} from "../../common/http.js";
import { authenticate } from "../auth/auth.middleware.js";
import { createPracticeTest, getTestDto, listMyTests, retryGeneration } from "./tests.service.js";

const idParams = z.object({ id: z.string().uuid() });

export const testsRouter = Router();

testsRouter.use(authenticate);

testsRouter.post(
  "/",
  validateBody(createTestSchema),
  asyncHandler(async (req, res) => {
    const test = await createPracticeTest(
      userId(req),
      req.body as z.infer<typeof createTestSchema>,
    );
    created(res, await getTestDto(userId(req), test.id));
  }),
);

testsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    ok(res, await listMyTests(userId(req)));
  }),
);

testsRouter.get(
  "/:id",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    ok(res, await getTestDto(userId(req), id));
  }),
);

testsRouter.post(
  "/:id/retry",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    await retryGeneration(userId(req), id);
    ok(res, await getTestDto(userId(req), id));
  }),
);
