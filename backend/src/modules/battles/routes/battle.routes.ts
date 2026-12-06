import { Router } from "express";
import { invokeBattle } from "../controllers/battle.controller.js";
import { optionalAuth } from "../../../middlewares/auth/requireAuth.middleware.js";

const router = Router();

/**
 * @description 
 * POST /api/battles/invoke - Invoke a battle
 * body: {
 *   type: "reasoning" | "standard",
 *   
 * }
*/
router.post("/invoke", optionalAuth, invokeBattle);

export default router;