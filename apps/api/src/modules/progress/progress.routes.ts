import { Router } from "express";
import { ok, asyncHandler, userId } from "../../common/http.js";
import { authenticate } from "../auth/auth.middleware.js";
import { getProgress } from "./progress.service.js";

export const progressRouter = Router();

progressRouter.use(authenticate);

progressRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    ok(res, await getProgress(userId(req)));
  }),
);
