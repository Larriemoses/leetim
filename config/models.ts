import { z } from "zod";

export type ProviderName = "gemini" | "groq" | "openrouter";
export type TierName = "heavy" | "standard" | "light";
export type WorkloadName = TierName | "technical";
export type ModelChoiceId = "auto" | "gemini" | "gemini-light" | "groq-heavy" | "groq-light" | "openrouter-free";
export type ModelTarget = { provider: ProviderName; model: string; dailyLimit?: number };

const envSchema = z.object({
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  GEMINI_HEAVY_MODEL: z.string().default("gemini-3.8-flash"),
  GEMINI_STANDARD_MODEL: z.string().default("gemini-3.8-flash"),
  GEMINI_LIGHT_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GROQ_HEAVY_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_LIGHT_MODEL: z.string().default("openai/gpt-oss-20b"),
  OPENROUTER_FREE_MODEL: z.string().default("openrouter/free"),
  GROQ_TRANSCRIPTION_MODEL: z.string().default("whisper-large-v3-turbo"),
});

export const modelEnv = envSchema.parse(process.env);

export const providers = {
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", apiKey: modelEnv.GEMINI_API_KEY },
  groq: { baseURL: "https://api.groq.com/openai/v1", apiKey: modelEnv.GROQ_API_KEY },
  openrouter: { baseURL: "https://openrouter.ai/api/v1", apiKey: modelEnv.OPENROUTER_API_KEY },
} satisfies Record<ProviderName, { baseURL: string; apiKey?: string }>;

export const tiers: Record<TierName, ModelTarget[]> = {
  heavy: [
    { provider: "groq", model: modelEnv.GROQ_HEAVY_MODEL, dailyLimit: 1_000 },
    { provider: "gemini", model: modelEnv.GEMINI_HEAVY_MODEL },
  ],
  standard: [
    { provider: "groq", model: modelEnv.GROQ_HEAVY_MODEL, dailyLimit: 1_000 },
    { provider: "gemini", model: modelEnv.GEMINI_STANDARD_MODEL },
    { provider: "openrouter", model: modelEnv.OPENROUTER_FREE_MODEL, dailyLimit: 50 },
  ],
  light: [
    { provider: "groq", model: modelEnv.GROQ_LIGHT_MODEL, dailyLimit: 1_000 },
    { provider: "gemini", model: modelEnv.GEMINI_LIGHT_MODEL },
    { provider: "openrouter", model: modelEnv.OPENROUTER_FREE_MODEL, dailyLimit: 50 },
  ],
};

export const embeddingModel = { provider: "gemini" as const, model: modelEnv.GEMINI_EMBEDDING_MODEL };
export const transcriptionModel = modelEnv.GROQ_TRANSCRIPTION_MODEL;

export const selectableModels: Record<Exclude<ModelChoiceId, "auto">, ModelTarget & { label: string }> = {
  gemini: { provider: "gemini", model: modelEnv.GEMINI_STANDARD_MODEL, label: "Gemini 3.8 Flash" },
  "gemini-light": { provider: "gemini", model: modelEnv.GEMINI_LIGHT_MODEL, label: "Gemini 3.5 Flash Lite" },
  "groq-heavy": { provider: "groq", model: modelEnv.GROQ_HEAVY_MODEL, label: "Groq GPT-OSS 120B" },
  "groq-light": { provider: "groq", model: modelEnv.GROQ_LIGHT_MODEL, label: "Groq GPT-OSS 20B" },
  "openrouter-free": { provider: "openrouter", model: modelEnv.OPENROUTER_FREE_MODEL, label: "OpenRouter Free" },
};

export const workloadTier: Record<WorkloadName, TierName> = {
  light: "light",
  standard: "standard",
  heavy: "heavy",
  technical: "heavy",
};
