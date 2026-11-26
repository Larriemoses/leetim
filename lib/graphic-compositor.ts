import sharp from "sharp";

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function extractExactHeadline(prompt: string) {
  const exact = /exact\s+headline\s*[“"']([^”"']+)[”"']/i.exec(prompt)?.[1];
  if (exact) return exact.trim().slice(0, 180);
  const quoted = /[“"]([^”"]{3,180})[”"]/u.exec(prompt)?.[1];
  return quoted?.trim() ?? "";
}

export function stripQuotedWording(prompt: string) {
  return prompt.replace(/[“"][^”"]{3,180}[”"]/gu, "the supplied headline");
}

function wrapHeadline(value: string, maxCharacters = 22) {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    const current = lines.at(-1);
    if (!current || `${current} ${word}`.length > maxCharacters) lines.push(word);
    else lines[lines.length - 1] = `${current} ${word}`;
  }
  return lines.slice(0, 4);
}

export async function compositeGraphicText(imageBase64: string, prompt: string, width: number, height: number) {
  const headline = extractExactHeadline(prompt);
  if (!headline) return imageBase64;
  const lines = wrapHeadline(headline, width < height ? 20 : 28);
  const fontSize = Math.max(42, Math.min(72, Math.floor(width / Math.max(...lines.map((line) => line.length), 9) * 1.55)));
  const lineHeight = Math.round(fontSize * 1.08);
  const panelHeight = Math.max(230, lines.length * lineHeight + 105);
  const startY = Math.round((panelHeight - (lines.length - 1) * lineHeight) / 2 + fontSize * .28);
  const hostname = /https?:\\?\/\\?\/([^\s/)]+)/i.exec(prompt)?.[1]?.replace(/^www\./, "") ?? "";
  const text = lines.map((line, index) => `<text x="${width / 2}" y="${startY + index * lineHeight}" text-anchor="middle">${escapeXml(line)}</text>`).join("");
  const footer = hostname ? `<rect x="0" y="${height - 74}" width="${width}" height="74" fill="#32170f" fill-opacity=".82"/><text class="footer" x="${width / 2}" y="${height - 28}" text-anchor="middle">${escapeXml(hostname)}</text>` : "";
  const overlay = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs><filter id="shadow"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".45"/></filter></defs>
    <rect x="0" y="0" width="${width}" height="${panelHeight}" fill="#170c08" fill-opacity=".68"/>
    <g fill="#fff8e7" font-family="Georgia, Times New Roman, serif" font-size="${fontSize}" font-weight="700" filter="url(#shadow)">${text}</g>
    ${footer}
    <style>.footer{fill:#fff8e7;font-family:Arial,sans-serif;font-size:26px;font-weight:600;letter-spacing:1px}</style>
  </svg>`;
  const output = await sharp(Buffer.from(imageBase64, "base64"))
    .resize(width, height, { fit: "cover" })
    .composite([{ input: Buffer.from(overlay), top: 0, left: 0 }])
    .jpeg({ quality: 91, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return output.toString("base64");
}
