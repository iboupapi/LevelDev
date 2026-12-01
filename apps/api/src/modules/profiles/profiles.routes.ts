import { Router } from "express";
import { z } from "zod";
import { uuidSchema } from "@leveldev/shared";
import { asyncHandler, ok, validateParams } from "../../common/http.js";
import { getPublicProfile } from "./profiles.service.js";

const idParams = z.object({ id: uuidSchema });

/** Routes publiques : profil partageable par URL (/public/profiles/:id). */
export const profilesRouter = Router();

profilesRouter.get(
  "/:id",
  validateParams(idParams),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    ok(res, await getPublicProfile(id));
  }),
);
