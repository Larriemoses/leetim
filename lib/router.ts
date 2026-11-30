import OpenAI from "openai";
import { providers, selectableModels, tiers, type ModelChoiceId, type ModelTarget, type TierName, type WorkloadName } from "@/config/models";
import { getSupabaseAdmin } from "@/lib/supabase";

type CompletionInput = { tier: TierName; workload?: WorkloadName; modelChoice?: ModelChoiceId; allowFallback?: boolean; system: string; user: string; temperature: number; task: string; onStatus?: (message: string) => void };
export type RoutedCompletion = { content: string; provider: ModelTarget["provider"]; model: string; tier: TierName; workload: WorkloadName; fallbackUsed: boolean; tokens: number; durationMs: number };
export type CompletionCaller = (target: ModelTarget, input: CompletionInput) => Promise<{ content: string; tokens: number }>;

const restingUntil = new Map<string, number>();
const targetKey = (target: ModelTarget) => `${target.provider}:${target.model}`;

class ProviderUnavailableError extends Error {}

function shouldFallback(error: unknown) {
  return error instanceof ProviderUnavailableError
    || error instanceof OpenAI.APIConnectionError
    || (error instanceof OpenAI.APIError && (error.status === 404 || error.status === 429 || error.status >= 500));
}

async function defaultCaller(target: ModelTarget, input: CompletionInput) {
  const provider = providers[target.provider];
  if (!provider.apiKey) throw new ProviderUnavailableError(`Missing ${target.provider.toUpperCase()} API key`);
  const client = new OpenAI({
    apiKey: provider.apiKey,
    baseURL: provider.baseURL,
    maxRetries: 0,
    timeout: 7_000,
  });
  const response = await client.chat.completions.create({
    model: target.model,
    temperature: input.temperature,
    max_tokens: input.tier === "heavy" ? 6_000 : input.tier === "standard" ? 3_500 : 1_800,
    messages: [{ role: "system", content: input.system }, { role: "user", content: input.user }],
  });
  return { content: response.choices[0]?.message.content ?? "", tokens: response.usage?.total_tokens ?? 0 };
}

async function logRun(result: RoutedCompletion, task: string) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;
  await Promise.all([
    supabase.from("runs").insert({
      task,
      tier: result.workload,
      provider: result.provider,
      model: result.model,
      fallback_used: result.fallbackUsed,
      duration_ms: result.durationMs,
      tokens: result.tokens,
    }),
    supabase.rpc("record_model_usage", {
      used_provider: result.provider,
      used_model: result.model,
      used_tokens: result.tokens,
    }),
  ]);
}

export async function routeCompletion(input: CompletionInput, caller: CompletionCaller = defaultCaller): Promise<RoutedCompletion> {
  const automaticTargets = tiers[input.tier];
  const selected = input.modelChoice && input.modelChoice !== "auto" ? selectableModels[input.modelChoice] : null;
  const targets = selected ? [selected] : automaticTargets;
  const failures: string[] = [];

  for (const [index, target] of targets.entries()) {
    const key = targetKey(target);
    if ((restingUntil.get(key) ?? 0) > Date.now()) continue;
    const started = Date.now();
    try {
      input.onStatus?.(`${index ? "Trying the next available provider" : "Contacting the selected provider"} · ${target.provider}`);
      const answer = await caller(target, input);
      const result: RoutedCompletion = { ...answer, provider: target.provider, model: target.model, tier: input.tier, workload: input.workload ?? input.tier, fallbackUsed: index > 0, durationMs: Date.now() - started };
      await logRun(result, input.task);
      return result;
    } catch (error) {
      if (!shouldFallback(error)) throw error;
      restingUntil.set(key, Date.now() + 60_000);
      failures.push(`${key}: ${error instanceof Error ? error.message : "request failed"}`);
      if (!selected) input.onStatus?.(`${target.provider} is unavailable · preparing fallback`);
    }
  }
  if (selected) throw new Error(`${selected.label} is unavailable right now. Choose Auto to let Leetim use another healthy model, or try this model again shortly.`);
  throw new Error(`No model could complete this request. Try another model or retry shortly. ${failures.join(" | ")}`);
}

export function clearRestingModels() { restingUntil.clear(); }
