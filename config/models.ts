import { z } from "zod";

export type ProviderName = "gemini" | "groq" | "openrouter" | "ollama";
export type TierName = "heavy" | "standard" | "light";
export type ModelTarget = { provider: ProviderName; model: string; dailyLimit?: number };

const envSchema = z.object({
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  GEMINI_HEAVY_MODEL: z.string().default("gemini-3.8-flash"),
  GEMINI_STANDARD_MODEL: z.string().default("gemini-3.8-flash"),
  GEMINI_LIGHT_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-2"),
  GROQ_HEAVY_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_LIGHT_MODEL: z.string().default("openai/gpt-oss-20b"),
  OPENROUTER_FREE_MODEL: z.string().default("openrouter/free"),
  OLLAMA_BASE_URL: z.string().default("http://127.0.0.1:11434/v1"),
  OLLAMA_CHAT_MODEL: z.string().default("qwen3:8b"),
  OLLAMA_EMBED_MODEL: z.string().default("nomic-embed-text"),
});

export const modelEnv = envSchema.parse(process.env);

export const providers = {
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", apiKey: modelEnv.GEMINI_API_KEY },
  groq: { baseURL: "https://api.groq.com/openai/v1", apiKey: modelEnv.GROQ_API_KEY },
  openrouter: { baseURL: "https://openrouter.ai/api/v1", apiKey: modelEnv.OPENROUTER_API_KEY },
  ollama: { baseURL: modelEnv.OLLAMA_BASE_URL, apiKey: "ollama" },
} satisfies Record<ProviderName, { baseURL: string; apiKey?: string }>;

export const tiers: Record<TierName, ModelTarget[]> = {
  heavy: [
    { provider: "gemini", model: modelEnv.GEMINI_HEAVY_MODEL },
    { provider: "groq", model: modelEnv.GROQ_HEAVY_MODEL, dailyLimit: 1_000 },
    { provider: "ollama", model: modelEnv.OLLAMA_CHAT_MODEL },
  ],
  standard: [
    { provider: "gemini", model: modelEnv.GEMINI_STANDARD_MODEL },
    { provider: "groq", model: modelEnv.GROQ_HEAVY_MODEL, dailyLimit: 1_000 },
    { provider: "openrouter", model: modelEnv.OPENROUTER_FREE_MODEL, dailyLimit: 50 },
    { provider: "ollama", model: modelEnv.OLLAMA_CHAT_MODEL },
  ],
  light: [
    { provider: "groq", model: modelEnv.GROQ_LIGHT_MODEL, dailyLimit: 1_000 },
    { provider: "gemini", model: modelEnv.GEMINI_LIGHT_MODEL },
    { provider: "openrouter", model: modelEnv.OPENROUTER_FREE_MODEL, dailyLimit: 50 },
    { provider: "ollama", model: modelEnv.OLLAMA_CHAT_MODEL },
  ],
};

export const embeddingModel = { provider: "gemini" as const, model: modelEnv.GEMINI_EMBEDDING_MODEL };
