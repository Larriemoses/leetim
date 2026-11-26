const imageAction = /\b(generate|create|draw|design|illustrate|render|make|produce)\b/i;
const imageObject = /\b(image|picture|photo|illustration|artwork|poster|flyer|flier|banner|graphic|thumbnail|invitation|greeting card|logo|wallpaper|portrait)\b/i;
const nonGeneration = /\b(analy[sz]e|describe|explain|caption|identify|read)\b/i;
const designedGraphic = /\b(flyer|flier|poster|banner|thumbnail|invitation|greeting card|social (?:media )?graphic)\b/i;

export function isImageGenerationRequest(input: string) {
  const text = input.trim();
  if (nonGeneration.test(text) && !imageAction.test(text)) return false;
  if (!imageAction.test(text) || !imageObject.test(text)) return false;

  // A capability question without a subject should receive a text answer.
  if (/^(can|could|are)\s+you\s+(generate|create|make)\s+(an?\s+)?(image|picture|photo)\??$/i.test(text)) return false;
  return true;
}

export function isDesignedGraphicRequest(input: string) {
  return imageAction.test(input) && designedGraphic.test(input);
}
