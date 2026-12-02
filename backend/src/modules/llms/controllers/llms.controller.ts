import type { Request, Response } from "express";
import { modelRegistry } from "../../../models/classes/model.registry.js";

export function listRegisteredModels(_req: Request, res: Response): void {
      try {
            const models = modelRegistry.list();

            res.status(200).json({
                  success: true,
                  count: models.length,
                  models,
            });
      } catch (err) {
            console.error("Error fetching models:", err);

            res.status(500).json({
                  success: false,
                  error:
                        err instanceof Error
                              ? err.message
                              : "Failed to fetch models",
            });
      }
}