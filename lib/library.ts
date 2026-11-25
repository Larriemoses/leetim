import { z } from "zod";

export const brandKitSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  tone: z.string().default(""),
  colors: z.array(z.string()).default([]),
  contacts: z.object({ phone: z.string().default(""), link: z.string().default("") }).default({ phone: "", link: "" }),
  productName: z.string().default(""),
  price: z.string().default(""),
  avoidWords: z.array(z.string()).default([]),
  examples: z.array(z.string()).default([]),
});

export const templateSchema = z.object({
  id: z.string(),
  brandKitId: z.string().nullable().default(null),
  name: z.string().min(1),
  version: z.number().int().positive().default(1),
  requiredFields: z.array(z.string()).min(1),
});

export type BrandKit = z.infer<typeof brandKitSchema>;
export type ContentTemplate = z.infer<typeof templateSchema>;

export const starterBrand: BrandKit = {
  id: "starter-brand",
  name: "Sample brand",
  tone: "Warm, confident, concise",
  colors: ["#1c5b3b", "#c6f36d"],
  contacts: { phone: "+234 000 000 0000", link: "https://example.com" },
  productName: "Sample Service",
  price: "₦25,000",
  avoidWords: ["guaranteed", "cheapest"],
  examples: ["Clear ideas, thoughtfully delivered."],
};

export const starterTemplate: ContentTemplate = {
  id: "starter-flyer",
  brandKitId: "starter-brand",
  name: "Standard promotion flyer",
  version: 1,
  requiredFields: ["headline", "subheading", "body", "cta", "productName", "price", "link", "phone"],
};
