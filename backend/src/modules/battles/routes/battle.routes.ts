import { Router } from "express";
import { invokeBattle } from "../controllers/battle.controller.js";

const router = Router();

/**
 * @description 
 * POST /api/battles/invoke - Invoke a battle
 * body: {
 *   type: "reasoning" | "standard",
 *   
 * }
*/
router.post("/invoke", invokeBattle);

export default router;