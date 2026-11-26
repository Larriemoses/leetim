import type { WorkloadName } from "@/config/models";

const technicalTerms = /\b(code|coding|debug|bug|error|stack trace|api|database|sql|typescript|javascript|python|react|next\.js|architecture|deployment|server|function|algorithm|regex|terminal|git)\b/i;
const deepTerms = /\b(analy[sz]e|strategy|compare|evaluate|research|plan|trade-?offs?|comprehensive|detailed|complex|proposal|campaign|roadmap)\b/i;
const lightTerms = /^(hi|hello|hey|good (morning|afternoon|evening)|thanks|thank you|yes|no|okay|ok)[!.\s]*$/i;

export function detectWorkload(request: string): WorkloadName {
  const normalized = request.trim();
  if (technicalTerms.test(normalized) || normalized.includes("```")) return "technical";
  if (deepTerms.test(normalized) || normalized.length > 700) return "heavy";
  if (lightTerms.test(normalized) || normalized.length < 80) return "light";
  return "standard";
}
