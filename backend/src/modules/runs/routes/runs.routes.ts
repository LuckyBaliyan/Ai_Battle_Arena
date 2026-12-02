import { Router } from "express";
import {
      listBattleRuns,
      getRunsAnalytics,
      getBattleRunById,
      deleteBattleRunById,
} from "../controllers/runs.controller.js";

const router = Router();

router.get("/", listBattleRuns);
router.get("/analytics", getRunsAnalytics);
router.get("/:id", getBattleRunById);
router.delete("/:id", deleteBattleRunById);

export default router;