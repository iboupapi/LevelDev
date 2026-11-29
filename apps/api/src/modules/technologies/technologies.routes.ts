import { Router } from "express";
import { z } from "zod";
import { validateQuery, ok, asyncHandler } from "../../common/http.js";
import { technologiesRepository } from "./technologies.repository.js";

const searchQuerySchema = z.object({
  q: z.string().max(100).default(""),
});

export const technologiesRouter = Router();

technologiesRouter.get(
  "/",
  validateQuery(searchQuerySchema),
  asyncHandler(async (req, res) => {
    const { q } = req.query as { q: string };
    const results = await technologiesRepository.search(q, 15);
    ok(res, results);
  }),
);
