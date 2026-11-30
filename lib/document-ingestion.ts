import { createHash } from "node:crypto";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const supportedDocumentTypes = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
]);

export const maxDocumentBytes = 50 * 1024 * 1024;

export function safeStorageName(name: string) {
  return name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 160) || "document";
}

export function chunkText(text: string, maxChars = 3200) {
  const paragraphs = text.replace(/\r\n/g, "\n").split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (paragraph.length > maxChars) {
      if (current) chunks.push(current);
      for (let index = 0; index < paragraph.length; index += maxChars) chunks.push(paragraph.slice(index, index + maxChars));
      current = "";
    } else if (!current) current = paragraph;
    else if (current.length + paragraph.length + 2 <= maxChars) current += `\n\n${paragraph}`;
    else { chunks.push(current); current = paragraph; }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function extractDocument(file: File) {
  if (!supportedDocumentTypes.has(file.type)) throw new Error("Upload a PDF, DOCX, Markdown, or text file.");
  if (file.size > maxDocumentBytes) throw new Error("Files must be 50 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  if (file.type === "application/pdf") {
    const pdf = await getDocumentProxy(bytes);
    const result = await extractText(pdf, { mergePages: false });
    text = result.text.map((page, index) => `[Page ${index + 1}]\n${page}`).join("\n\n");
  } else if (file.type.includes("wordprocessingml")) {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = result.value;
  } else text = new TextDecoder().decode(bytes);
  text = text.trim();
  if (!text) throw new Error("No readable text was found in this file.");
  return { text, chunks: chunkText(text), checksum: createHash("sha256").update(bytes).digest("hex"), bytes };
}
