import { modelEnv } from "@/config/models";

export type ResearchSource = { title: string; url: string };
export type ResearchResult = { brief: string; sources: ResearchSource[]; provider: "gemini" | "groq"; model: string };

const liveFactTerms = /\b(today|tonight|currently|current|latest|recent|news|price|pricing|cost|rate limit|available|availability|outage|status|weather|score|schedule|standings|election|president|prime minister|ceo|law|legal|regulation|policy|version|release|deprecated|deprecation|removed|model id|api|quota|market|stock|crypto|exchange rate|holiday|celebrat(?:e|ing)|recommend(?:ation|ed)?|best)\b/i;
const highRiskFactTerms = /\b(business(?:es)?|company|industry|competitor|market size|tax|finance|investment|medical|health|drug|diagnosis|government|economy|economic|statistics?|population|security|privacy|compliance|copyright|immigration|visa|insurance|banking)\b/i;
const researchRequests = /\b(search|browse|research|google|linkedin|internet|web|look (?:it|this|that|them|him|her) up|check (?:online|google|linkedin|the web)|verify|fact[- ]?check|sources?|citations?|how true)\b/i;
const nonFactualWork = /^(write|rewrite|edit|draft|brainstorm|create|compose|continue|summari[sz]e|translate)\b/i;

export function needsWebResearch(request: string) {
  const text = request.trim();
  if (researchRequests.test(text) || /https?:\/\//i.test(text)) return true;
  if (nonFactualWork.test(text) && !liveFactTerms.test(text)) return false;
  return liveFactTerms.test(text) || highRiskFactTerms.test(text);
}

type GeminiGrounding = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> };
  }>;
  error?: { message?: string };
};

async function researchWithGemini(query: string): Promise<ResearchResult | null> {
  if (!modelEnv.GEMINI_API_KEY) return null;
  const model = modelEnv.GEMINI_STANDARD_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": modelEnv.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: `Research this question using current web sources: ${query}\n\nProduce a compact factual brief. Prefer primary and official sources, distinguish publication date from event date, flag disagreements, and never invent a fact.` }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1800 },
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const payload = await response.json() as GeminiGrounding;
    if (!response.ok) throw new Error(payload.error?.message ?? "Web research failed");
    const candidate = payload.candidates?.[0];
    const brief = candidate?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
    const sources = candidate?.groundingMetadata?.groundingChunks
      ?.flatMap((chunk) => chunk.web?.uri ? [{ title: chunk.web.title?.trim() || new URL(chunk.web.uri).hostname, url: chunk.web.uri }] : [])
      .filter((source, index, all) => all.findIndex((item) => item.url === source.url) === index)
      .slice(0, 8) ?? [];
    return brief ? { brief, sources, provider: "gemini", model } : null;
  } finally {
    clearTimeout(timeout);
  }
}

type GroqSearchResult = { title?: string; url?: string };
type GroqResearchResponse = {
  choices?: Array<{ message?: { content?: string; executed_tools?: Array<{ search_results?: { results?: GroqSearchResult[] } }> } }>;
  error?: { message?: string };
};

async function researchWithGroq(query: string): Promise<ResearchResult | null> {
  if (!modelEnv.GROQ_API_KEY) return null;
  const model = modelEnv.GROQ_LIGHT_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${modelEnv.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: `Research this question using the current web: ${query}\n\nProduce a compact factual brief. Prefer primary and official sources, distinguish publication date from event date, flag disagreements, and never invent a fact.` }],
        temperature: 0.1,
        max_completion_tokens: 1800,
        reasoning_effort: "low",
        tool_choice: "required",
        tools: [{ type: "browser_search" }],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const payload = await response.json() as GroqResearchResponse;
    if (!response.ok) throw new Error(payload.error?.message ?? "Groq web research failed");
    const message = payload.choices?.[0]?.message;
    const sources = message?.executed_tools
      ?.flatMap((tool) => tool.search_results?.results ?? [])
      .flatMap((result) => result.url ? [{ title: result.title?.trim() || new URL(result.url).hostname, url: result.url }] : [])
      .filter((source, index, all) => all.findIndex((item) => item.url === source.url) === index)
      .slice(0, 8) ?? [];
    const brief = message?.content?.trim() ?? "";
    return brief ? { brief, sources, provider: "groq", model } : null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function researchWeb(query: string): Promise<ResearchResult | null> {
  const researchers = [researchWithGroq, researchWithGemini];
  for (const research of researchers) {
    try {
      const result = await research(query);
      if (result) return result;
    } catch { /* Try the next independent research provider. */ }
  }
  return null;
}

export function formatResearchContext(research: ResearchResult) {
  const sources = research.sources.map((source, index) => `[${index + 1}] ${source.title} — ${source.url}`).join("\n");
  return `LIVE WEB RESEARCH\n${research.brief}\n\nAPPROVED SOURCES\n${sources || "No source links were returned. Treat the brief cautiously."}`;
}
