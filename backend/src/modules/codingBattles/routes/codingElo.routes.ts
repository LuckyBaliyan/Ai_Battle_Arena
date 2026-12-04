import { Router } from "express";
import {
      getCodingEloLeaderboard,
      postSyncCodingElo,
} from "../controllers/codingElo.controller.js";

const router = Router();

router.get("/leaderboard", getCodingEloLeaderboard);
router.post("/sync", postSyncCodingElo);

export default router;