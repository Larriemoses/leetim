export type ImageModelChoice = "auto" | "image-accurate" | "image-fast" | "image-draft" | "image-design";

export const imageModels = {
  "image-accurate": {
    id: process.env.CLOUDFLARE_IMAGE_QUALITY_MODEL ?? "@cf/black-forest-labs/flux-2-klein-9b",
    label: "FLUX.2 Klein 9B",
    transport: "multipart",
  },
  "image-fast": {
    id: process.env.CLOUDFLARE_IMAGE_FAST_MODEL ?? "@cf/black-forest-labs/flux-2-klein-4b",
    label: "FLUX.2 Klein 4B",
    transport: "multipart",
  },
  "image-draft": {
    id: process.env.CLOUDFLARE_IMAGE_DRAFT_MODEL ?? process.env.CLOUDFLARE_IMAGE_MODEL ?? "@cf/black-forest-labs/flux-1-schnell",
    label: "FLUX.1 Schnell",
    transport: "json",
  },
  "image-design": {
    id: process.env.CLOUDFLARE_IMAGE_DESIGN_MODEL ?? "@cf/leonardo/lucid-origin",
    label: "Leonardo Lucid Origin",
    transport: "json",
  },
} as const;

export function resolveImageModel(choice: ImageModelChoice) {
  return imageModels[choice === "auto" ? "image-accurate" : choice];
}
