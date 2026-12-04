import { Router } from "express";
import {
      listBattleRuns,
      getRunsAnalytics,
      getBattleRunById,
      deleteBattleRunById,
} from "../controllers/runs.controller.js";
import { optionalAuth } from "../../../middlewares/auth/requireAuth.middleware.js";

const router = Router();

router.get("/", optionalAuth, listBattleRuns);
router.get("/analytics", optionalAuth, getRunsAnalytics);
router.get("/:id", optionalAuth, getBattleRunById);
router.delete("/:id", deleteBattleRunById);

export default router;