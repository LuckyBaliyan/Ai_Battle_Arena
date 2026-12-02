import { Router } from "express";
import { listRegisteredModels } from "../controllers/llms.controller.js";

const router = Router();

router.get("/", listRegisteredModels);
export default router;