import express from "express";
import graphAIInvoke from "./services/graphs/standardGraph.ai.service.js";
import reasoningGraphAIInvoke from "./services/graphs/reasoningGraph.ai.service.js";
import cors from "cors";
import { modelRegistry } from "./models/classes/model.registry.js";

import {
      type StandardInvokeOptions,
} from "./services/graphs/standardGraph.ai.service.js";

import {
      type ReasoningInvokeOptions
} from "./services/graphs/reasoningGraph.ai.service.js";

import battleRouter from "./modules/battles/routes/battle.routes.js";
import llmsRouter from "./modules/llms/routes/llms.routes.js";
import runsRouter from "./modules/runs/routes/runs.routes.js";

const app = express();
app.use(express.json());

app.use(cors({
      origin: "http://localhost:5173",
      methods: ["GET", "POST", "PUT", "DELETE"],
      credentials: true,
}));


/**
 * health check route
*/
app.get('/health', (req, res) => {
      res.status(200).json({ status: 'ok' });
});


/**
 *invoke graphAI with input from user
 * @param input - the prompt from the user
 * @returns the response from the graphAI
 * @throws Error if the graphAI fails to invoke
*/

app.use("/api/battle", battleRouter);

/*app.post('/invoke', async (req, res) => {
      try {
            const {
                  input,
                  model1,
                  model2,
                  mode = "standard",
                  scenarioId,
                  category,
                  isBenchmark,
            } = req.body;

            const runOptions: StandardInvokeOptions | ReasoningInvokeOptions = {
                  scenarioId,
                  category,
                  isBenchmark,
            };

            console.log('Received input:', input);

            // -----------------------------
            // SSE headers
            // -----------------------------

            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            res.flushHeaders();

            // -----------------------------
            // Helper to send SSE event
            // -----------------------------

            const sendEvent = (
                  event: string,
                  data: unknown
            ) => {

                  res.write(
                        `event: ${event}\n` +
                        `data: ${JSON.stringify(data)}\n\n`
                  );

            };

            // -----------------------------
            // Run graph
            // -----------------------------

            const invokeGraph =
                  mode === "reasoning"
                        ? reasoningGraphAIInvoke
                        : graphAIInvoke;

            const result = await invokeGraph(
                  input,
                  model1,
                  model2,
                  (event) => {

                        console.log(
                              '📡 Sending SSE:',
                              event
                        );

                        sendEvent(
                              event.event,
                              event.data
                        );
                  },
                  runOptions
            );
            // -----------------------------
            // Final result
            // -----------------------------

            sendEvent('battle_result', {
                  success: true,
                  data: result,
            });

            // Close SSE connection
            res.end();

      } catch (err) {

            console.error(
                  'Error in /invoke:',
                  err
            );

            // If SSE has already started,
            // send error through SSE.
            if (!res.headersSent) {

                  res.status(500).json({
                        success: false,
                        error:
                              err instanceof Error
                                    ? err.message
                                    : "Unknown error",
                  });

            } else {

                  res.write(
                        `event: error\n` +
                        `data: ${JSON.stringify({
                              message:
                                    err instanceof Error
                                          ? err.message
                                          : "Unknown error",
                        })}\n\n`
                  );

                  res.end();
            }
      }
});
*/

/**
 * @description get all registered models with thier details
 */
app.use("/api/llms", llmsRouter);


/**
 * @routes /api/runs
 * @description get model and battle related analytics and history
*/
app.use("/api/runs", runsRouter);


export default app;