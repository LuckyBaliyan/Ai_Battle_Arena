import { ChatGoogle } from "@langchain/google";
import {
      HumanMessage,
      SystemMessage,
      AIMessage,
      ToolMessage,
      BaseMessage,
} from "@langchain/core/messages";
import { z } from "zod";

import config from "../../config/config.js";

import type {
      ModelPlugin,
      ModelMessage,
      ModelResponse,
      GenerateOptions,
} from "../types/models.types.js";

import { executeSearchTool } from "../../tools/search.tool.js";


const MAX_TOOL_ROUNDS = 3;


export class GeminiPlugin implements ModelPlugin {

      readonly id = "gemini";
      readonly name = "Gemini";
      readonly provider = "Google";

      readonly capabilities = {
            streaming: false,
            toolCalling: true,
            structuredOutput: true,
            vision: false,
            reasoning: true,
      };


      private model: ChatGoogle;


      constructor() {
            this.model = this.getModel();
      }


      private getModel(temperature?: number): ChatGoogle {

            return new ChatGoogle({
                  model: config.GEMINI_MODEL,
                  apiKey: config.GEMINI_API_KEY,
                  ...(temperature !== undefined && { temperature }),
            });
      }


      private convertMessages(messages: ModelMessage[]): BaseMessage[] {

            return messages.map((message) => {

                  if (message.role === "system") {
                        return new SystemMessage(message.content);
                  }

                  if (message.role === "assistant") {
                        return new AIMessage(message.content);
                  }

                  return new HumanMessage(message.content);
            });
      }


      // Gemini rejects some JSON-schema keys that OpenAI-style tools include
      private sanitizeTools(tools: unknown[]) {

            return tools.map((tool) => {

                  const clone = structuredClone(tool) as any;

                  delete clone?.function?.strict;
                  delete clone?.function?.parameters?.additionalProperties;

                  return clone;
            });
      }


      // Gemini can return content as a string or an array of blocks
      private contentToText(content: unknown): string {

            if (typeof content === "string") {
                  return content;
            }

            if (Array.isArray(content)) {
                  return content
                        .filter((block: any) => block?.type === "text")
                        .map((block: any) => block.text)
                        .join("");
            }

            return "";
      }


      async generate(
            messages: ModelMessage[],
            options?: GenerateOptions
      ): Promise<ModelResponse> {

            const baseModel = this.getModel(options?.temperature);

            const hasTools =
                  !!options?.tools && options.tools.length > 0;

            const model: any = hasTools
                  ? baseModel.bindTools(
                        this.sanitizeTools(options!.tools!) as any
                  )
                  : baseModel;

            const langchainMessages = this.convertMessages(messages);

            let response = await model.invoke(langchainMessages);

            // Tool loop: model asks for a tool → run it → send result back
            for (
                  let round = 0;
                  round < MAX_TOOL_ROUNDS &&
                  response.tool_calls &&
                  response.tool_calls.length > 0;
                  round++
            ) {

                  // Keep the original response object so the
                  // tool calls (and any Gemini metadata) are preserved
                  langchainMessages.push(response);

                  for (const toolCall of response.tool_calls) {

                        // Every tool call needs a matching ToolMessage
                        if (toolCall.name !== "searchInternet") {

                              langchainMessages.push(
                                    new ToolMessage({
                                          content: `Unknown tool: ${toolCall.name}`,
                                          tool_call_id: toolCall.id ?? "",
                                    })
                              );

                              continue;
                        }

                        const query =
                              typeof toolCall.args === "object" &&
                                    toolCall.args !== null
                                    ? String(
                                          (toolCall.args as { query?: string })
                                                .query ?? ""
                                    )
                                    : String(toolCall.args);

                        const result = await executeSearchTool(query);

                        langchainMessages.push(
                              new ToolMessage({
                                    content: result,
                                    tool_call_id: toolCall.id ?? "",
                              })
                        );
                  }

                  response = await model.invoke(langchainMessages);
            }

            return {
                  text: this.contentToText(response.content),
            };
      }


      async generateStructured<T>(
            messages: ModelMessage[],
            schema: unknown,
            options?: GenerateOptions
      ): Promise<T> {

            const zodSchema = schema as z.ZodType<T>;
            const model = this.getModel(options?.temperature);

            // 1) Native structured output (Gemini supports this well)
            try {

                  const structuredModel =
                        model.withStructuredOutput(zodSchema as any);

                  const response = await structuredModel.invoke(
                        this.convertMessages(messages)
                  );

                  return response as T;

            } catch (error) {

                  console.warn(
                        "⚠️ Gemini native structured output failed, " +
                        "falling back to manual JSON parsing:",
                        error
                  );
            }

            // 2) Fallback: plain invoke + manual JSON parse
            const jsonShape = JSON.stringify(
                  z.toJSONSchema(zodSchema),
                  null,
                  2
            );

            const langchainMessages = this.convertMessages([
                  ...messages,
                  {
                        role: "user",
                        content:
                              `Respond with ONLY a valid JSON object matching this JSON schema. ` +
                              `No markdown, no code fences, no extra text.\n\n${jsonShape}`,
                  },
            ]);

            const parse = (raw: unknown): T => {

                  const text = this.contentToText(raw);

                  const cleaned = text.replace(/```json|```/g, "").trim();
                  const start = cleaned.indexOf("{");
                  const end = cleaned.lastIndexOf("}");

                  return zodSchema.parse(
                        JSON.parse(cleaned.slice(start, end + 1))
                  );
            };

            let response = await model.invoke(langchainMessages);

            try {
                  return parse(response.content);
            } catch {
                  response = await model.invoke(langchainMessages);
                  return parse(response.content);
            }
      }
}