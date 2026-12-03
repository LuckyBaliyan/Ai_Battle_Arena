import { Router } from "express";
import { streamCodingBattle } from "../controllers/codingBattle.controller.js";

const router = Router();

router.post("/stream", streamCodingBattle);

export default router;