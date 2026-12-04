import { Router } from "express";
import { streamCodingBattle } from "../controllers/codingBattle.controller.js";
import { requireAuth } from "../../../middlewares/auth/requireAuth.middleware.js";

const router = Router();

router.post("/stream", requireAuth, streamCodingBattle);

export default router;