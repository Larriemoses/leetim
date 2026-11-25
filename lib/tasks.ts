import type { TierName } from "@/config/models";

export type TaskName = "campaign_strategy" | "complex_code" | "document_summary" | "email_draft" | "brand_post" | "flyer_copy" | "email_triage" | "caption" | "quick_code";

export const taskConfig: Record<TaskName, { label: string; tier: TierName; temperature: number; description: string }> = {
  campaign_strategy: { label: "Campaign strategy", tier: "heavy", temperature: 0.6, description: "Plan a complete campaign or content strategy." },
  complex_code: { label: "Complex coding", tier: "heavy", temperature: 0.2, description: "Reason across files, debug, or design a feature." },
  document_summary: { label: "Long document", tier: "heavy", temperature: 0.2, description: "Summarise and extract decisions from long material." },
  email_draft: { label: "Draft email", tier: "standard", temperature: 0.2, description: "Write a clear email or reply for approval." },
  brand_post: { label: "Brand post", tier: "standard", temperature: 0.7, description: "Create an on-brand social post." },
  flyer_copy: { label: "Flyer copy", tier: "standard", temperature: 0.3, description: "Fill a structured flyer-copy template." },
  email_triage: { label: "Email triage", tier: "light", temperature: 0.1, description: "Summarise and prioritise an email thread." },
  caption: { label: "Caption or rewrite", tier: "light", temperature: 0.7, description: "Write captions, hashtags, or quick rewrites." },
  quick_code: { label: "Quick code question", tier: "light", temperature: 0.2, description: "Answer a small, focused coding question." },
};

export function isTaskName(value: string): value is TaskName { return value in taskConfig; }
