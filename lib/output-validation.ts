import { z } from "zod";
import { brandKitSchema, templateSchema } from "@/lib/library";

const flyerOutputSchema = z.object({
  headline: z.string().min(1),
  subheading: z.string().min(1),
  body: z.string().min(1),
  cta: z.string().min(1),
  productName: z.string(),
  price: z.string(),
  link: z.string(),
  phone: z.string(),
}).passthrough();

export type OutputValidation = { valid: boolean; errors: string[]; formattedContent: string };

function parseJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned) as unknown;
}

export function validateFlyerOutput(content: string, brandKitText?: string, templateText?: string): OutputValidation {
  const errors: string[] = [];
  let output: z.infer<typeof flyerOutputSchema>;
  try {
    output = flyerOutputSchema.parse(parseJson(content));
  } catch (error) {
    return { valid: false, errors: [error instanceof Error ? `Invalid flyer JSON: ${error.message}` : "Invalid flyer JSON"], formattedContent: content };
  }

  if (brandKitText) {
    try {
      const brand = brandKitSchema.parse(JSON.parse(brandKitText));
      const exact: [keyof typeof output, string][] = [
        ["productName", brand.productName], ["price", brand.price], ["link", brand.contacts.link], ["phone", brand.contacts.phone],
      ];
      for (const [field, expected] of exact) {
        if (expected && output[field] !== expected) errors.push(`${field} must exactly equal “${expected}”.`);
      }
      const fullText = JSON.stringify(output).toLowerCase();
      for (const word of brand.avoidWords) if (word && fullText.includes(word.toLowerCase())) errors.push(`Blocked word used: “${word}”.`);
    } catch { errors.push("Brand kit is not valid structured JSON."); }
  }

  if (templateText) {
    try {
      const template = templateSchema.parse(JSON.parse(templateText));
      for (const field of template.requiredFields) if (!(field in output)) errors.push(`Missing required field: ${field}.`);
    } catch { errors.push("Template is not valid structured JSON."); }
  }

  return { valid: errors.length === 0, errors, formattedContent: JSON.stringify(output, null, 2) };
}
