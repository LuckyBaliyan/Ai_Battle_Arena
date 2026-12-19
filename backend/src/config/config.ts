import { config as dotenvConfig } from "dotenv";
dotenvConfig();

/**
 * GEMINI_API_KEY
 * MISTRAL_API_KEY
 * COHERE_API_KEY
*/

type CONFIG = {
      readonly GEMINI_API_KEY: string;
      readonly GEMINI_MODEL: string;
      readonly MISTRAL_API_KEY: string;
      readonly COHERE_API_KEY: string;
      readonly GROQ_API_KEY: string;
      readonly DEEPSEEK_API_KEY: string;
      readonly OPEN_ROUTER_API_KEY: string;
      readonly GROQ_AI_MODEL: string;
      readonly TAVLY_API_KEY: string;
      readonly QWEN_MODEL: string;
      readonly GROQ_FIGHTER_MODEL: string;
      readonly OPENROUTER_MODEL_1: string;
      readonly OPENROUTER_MODEL_2: string;
      readonly OPENROUTER_MODEL_3: string;
      readonly OPENROUTER_MODEL_1_NAME: string;
      readonly OPENROUTER_MODEL_2_NAME: string;
      readonly OPENROUTER_MODEL_3_NAME: string;
      readonly OPENROUTER_MODEL_4: string;
      readonly OPENROUTER_MODEL_4_NAME: string;
      readonly OPENROUTER_MODEL_5: string;
      readonly OPENROUTER_MODEL_5_NAME: string;
      readonly GROQ_JUDGE_MODEL: string;

      readonly DATABASE_URL: string;
      readonly JWT_SECRET: string;
      readonly JWT_EXPIRES_IN: string;
      readonly COOKIE_NAME : string;
      readonly NODE_ENV: string;
}

const config: CONFIG = {
      DATABASE_URL: process.env.DATABASE_URL || "",

      JWT_SECRET : process.env.JWT_SECRET || "",
      JWT_EXPIRES_IN : process.env.JWT_EXPIRES_IN || "",
      COOKIE_NAME : process.env.COOKIE_NAME || "",
      NODE_ENV : process.env.NODE_ENV || "",

      GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
      GEMINI_MODEL: process.env.GEMINI_MODEL ?? "gemini-3.8-flash",


      MISTRAL_API_KEY: process.env.MISTRAL_API_KEY || "",
      COHERE_API_KEY: process.env.COHERE_API_KEY || "",

      GROQ_API_KEY: process.env.GROQ_API_KEY || "",
      GROQ_AI_MODEL: 'openai/gpt-oss-20b',

      DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || "",

      TAVLY_API_KEY: process.env.TAVLY_API_KEY || "",


      QWEN_MODEL:
            process.env.QWEN_MODEL || "qwen/qwen3-32b",

      GROQ_FIGHTER_MODEL: process.env.GROQ_FIGHTER_MODEL || "openai/gpt-oss-20b",
      GROQ_JUDGE_MODEL: process.env.GROQ_JUDGE_MODEL || "openai/gpt-oss-120b",

      OPEN_ROUTER_API_KEY: process.env.OPEN_ROUTER_API_KEY || "",

      OPENROUTER_MODEL_1:
            process.env.OPENROUTER_MODEL_1 || "",

      OPENROUTER_MODEL_2:
            process.env.OPENROUTER_MODEL_2 || "",

      OPENROUTER_MODEL_3:
            process.env.OPENROUTER_MODEL_3 || "",

      OPENROUTER_MODEL_4: process.env.OPENROUTER_MODEL_4 || "",
      OPENROUTER_MODEL_5: process.env.OPENROUTER_MODEL_5 || "",

      OPENROUTER_MODEL_1_NAME: process.env.OPENROUTER_MODEL_1_NAME || "",
      OPENROUTER_MODEL_2_NAME: process.env.OPENROUTER_MODEL_2_NAME || "",
      OPENROUTER_MODEL_3_NAME: process.env.OPENROUTER_MODEL_3_NAME || "",
      OPENROUTER_MODEL_4_NAME: process.env.OPENROUTER_MODEL_4_NAME || "",
      OPENROUTER_MODEL_5_NAME: process.env.OPENROUTER_MODEL_5_NAME || "",
}

export default config;