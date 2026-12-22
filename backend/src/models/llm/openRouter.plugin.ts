import OpenAI from "openai";
import config from "../../config/config.js";

import type {
      ModelPlugin,
      ModelMessage,
      ModelResponse,
      GenerateOptions,
      ModelCapabilities
} from "../types/models.types.js";

import { executeSearchTool } from "../../tools/search.tool.js";

type OpenRouterPluginOptions = {
      id: string;
      name: string;
      model: string;
      capabilities: ModelCapabilities;
};

const normalizeStructuredKeys = (
      value: unknown
): unknown => {

      if (Array.isArray(value)) {
            return value.map(normalizeStructuredKeys);
      }

      if (
            value !== null &&
            typeof value === "object"
      ) {
            const normalized: Record<string, unknown> = {};

            for (const [key, val] of Object.entries(
                  value
            )) {
                  const normalizedKey =
                        key
                              .replace(
                                    /([a-z])([A-Z])/g,
                                    "$1_$2"
                              )
                              .replace(/\s+/g, "_")
                              .toLowerCase();

                  normalized[normalizedKey] =
                        normalizeStructuredKeys(val);
            }

            return normalized;
      }

      return value;
};

export class OpenRouterPlugin implements ModelPlugin {
      readonly id: string;
      readonly name: string;
      readonly capabilities: ModelCapabilities;
      readonly provider = "OpenRouter";

      /* readonly capabilities = {
             streaming: false,
             toolCalling: true,
             structuredOutput: true,
             vision: false,
             reasoning: false,
       };*/

      private client: OpenAI;
      private modelName: string;

      constructor(options: OpenRouterPluginOptions) {
            this.id = options.id;
            this.name = options.name;
            this.modelName = options.model;
            this.capabilities = options.capabilities;

            this.client = new OpenAI({
                  apiKey: config.OPEN_ROUTER_API_KEY,
                  baseURL: "https://openrouter.ai/api/v1",
            });
      }

      async generate(
            messages: ModelMessage[],
            options?: GenerateOptions
      ): Promise<ModelResponse> {

            const openRouterMessages: any[] =
                  messages.map((message) => ({
                        role: message.role,
                        content: message.content,
                  }));

            const request: any = {
                  model: this.modelName,
                  messages: openRouterMessages,
                  temperature: options?.temperature ?? 0,
                  parallel_tool_calls: false,
            };

            if (options?.maxTokens !== undefined) {
                  request.max_tokens = options.maxTokens;
            }

            if (options?.tools && options.tools.length > 0) {
                  request.tools = options.tools;
                  request.tool_choice = "auto";
            }

            console.log(`🤖 Calling OpenRouter: ${this.modelName}`);

            const response =
                  await this.client.chat.completions.create(request);

            const message = response.choices[0]?.message;

            if (!message) {
                  throw new Error(
                        "OpenRouter returned an empty response"
                  );
            }

            /*
             * =========================================================
             * CASE 1: Proper structured tool call
             * =========================================================
             */

            if (
                  message.tool_calls &&
                  message.tool_calls.length > 0
            ) {

                  console.log("🛠️ OpenRouter requested a tool");

                  openRouterMessages.push(message);

                  for (const toolCall of message.tool_calls as any[]) {

                        if (
                              toolCall.function.name !==
                              "searchInternet"
                        ) {
                              continue;
                        }

                        let query = "";

                        try {

                              const args =
                                    JSON.parse(
                                          toolCall.function.arguments
                                    );

                              query = args.query;

                        } catch {

                              throw new Error(
                                    `Invalid searchInternet arguments: ${toolCall.function.arguments}`
                              );
                        }

                        if (
                              typeof query !== "string" ||
                              query.trim() === ""
                        ) {
                              throw new Error(
                                    "Invalid search query"
                              );
                        }

                        console.log(
                              "🔎 Searching Tavily:",
                              query
                        );

                        const result =
                              await executeSearchTool(query);

                        console.log(
                              "✅ Tavily search completed"
                        );

                        openRouterMessages.push({
                              role: "tool",
                              tool_call_id: toolCall.id,
                              content: result,
                        });
                  }

                  /*
                   * Send the tool result back to Ling
                   */
                  console.log(
                        "🤖 Sending Tavily result back to OpenRouter..."
                  );

                  const finalResponse =
                        await this.client.chat.completions.create({
                              model: this.modelName,
                              messages: openRouterMessages,
                              temperature: options?.temperature ?? 0,
                              tools: [],
                        });

                  const finalMessage =
                        finalResponse.choices[0]?.message;

                  if (!finalMessage) {
                        throw new Error(
                              "OpenRouter returned an empty final response"
                        );
                  }

                  return {
                        text: finalMessage.content ?? "",
                  };
            }


            /*
             * =========================================================
             * CASE 2: Ling returns textual <tool_call>
             * =========================================================
             */

            const msgAny = message as unknown as {
                  content?: string | null;
                  reasoning?: string | null;
                  reasoning_content?: string | null;
            };
            const content =
                  typeof msgAny.content === "string" && msgAny.content.trim().length > 0
                        ? msgAny.content
                        : typeof msgAny.reasoning_content === "string" && msgAny.reasoning_content.trim().length > 0
                          ? msgAny.reasoning_content
                          : typeof msgAny.reasoning === "string"
                            ? msgAny.reasoning
                            : "";

            const toolCallMatch =
                  content.match(
                        /<tool_call>\s*searchInternet\s*[\s\S]*?<arg_key>query<\/arg_key>\s*<arg_value>([\s\S]*?)<\/arg_value>\s*<\/tool_call>/i
                  );

            if (toolCallMatch) {

                  const query =
                        toolCallMatch[1].trim();

                  if (!query) {
                        throw new Error(
                              "Ling generated an empty search query"
                        );
                  }

                  console.log(
                        "🛠️ Ling generated textual tool call"
                  );

                  console.log(
                        "🔎 Searching Tavily:",
                        query
                  );

                  const result =
                        await executeSearchTool(query);

                  console.log(
                        "✅ Tavily search completed"
                  );

                  /*
                   * We don't send the fake <tool_call> back to Ling.
                   *
                   * Instead, give Ling the original question +
                   * Tavily results and explicitly tell it to answer.
                   */

                  const originalQuestion =
                        messages
                              .filter(
                                    (message) =>
                                          message.role === "user"
                              )
                              .map(
                                    (message) =>
                                          message.content
                              )
                              .join("\n\n");

                  const finalResponse =
                        await this.client.chat.completions.create({
                              model: this.modelName,

                              messages: [
                                    {
                                          role: "system",
                                          content:
                                                "Answer the user's original question using the provided web search results. " +
                                                "Do not call tools. " +
                                                "Do not output tool-call syntax. " +
                                                "Give the final answer directly.",
                                    },
                                    {
                                          role: "user",
                                          content:
                                                `Original question:\n\n` +
                                                `${originalQuestion}\n\n` +
                                                `Web search results:\n\n` +
                                                `${result}`,
                                    },
                              ],

                              temperature:
                                    options?.temperature ?? 0,

                              tools: [],
                        });

                  const finalMessage =
                        finalResponse.choices[0]?.message;

                  if (!finalMessage) {
                        throw new Error(
                              "OpenRouter returned an empty final response"
                        );
                  }

                  console.log(
                        "✅ Final OpenRouter response received"
                  );

                  return {
                        text: finalMessage.content ?? "",
                  };
            }


            /*
             * =========================================================
             * CASE 3: Normal answer, no tool required
             * =========================================================
             */

            return {
                  text: content,
            };
      }

      async generateStructured<T>(
            messages: ModelMessage[],
            schema: unknown,
            options?: GenerateOptions
      ): Promise<T> {

            const jsonMessages = [
                  ...messages,

                  {
                        role: "user" as const,
                        content: `
      Return ONLY a valid JSON object.
      
      Do not use markdown.
      Do not use code fences.
      Do not include explanations outside the JSON.
      
      The JSON must contain exactly the fields required by the requested
      structured response.
                        `,
                  },
            ];

            const request: any = {
                  model: this.modelName,
                  messages: jsonMessages,
                  temperature: options?.temperature ?? 0,
            };

            if (options?.maxTokens !== undefined) {
                  request.max_tokens = options.maxTokens;
            }

            console.log(
                  `🤖 Calling OpenRouter model without structured-output mode: ${this.modelName}`
            );

            const response =
                  await this.client.chat.completions.create(request);

            const content =
                  response.choices[0]?.message?.content;

            if (!content) {
                  throw new Error(
                        "OpenRouter returned empty structured response"
                  );
            }

            console.log(
                  "📦 OpenRouter structured content:",
                  content
            );

            let parsed: unknown;

            try {
                  parsed = JSON.parse(content);
            } catch {
                  throw new Error(
                        `OpenRouter returned invalid JSON: ${content}`
                  );
            }

            parsed = normalizeStructuredKeys(parsed);

            if (
                  schema &&
                  typeof schema === "object" &&
                  "safeParse" in schema &&
                  typeof schema.safeParse === "function"
            ) {
                  const result = schema.safeParse(parsed);

                  if (!result.success) {
                        throw new Error(
                              `OpenRouter returned JSON that does not match the schema: ${JSON.stringify(
                                    result.error
                              )}`
                        );
                  }

                  return result.data as T;
            }

            return parsed as T;
      }
}