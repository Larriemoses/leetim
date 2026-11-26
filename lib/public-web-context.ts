import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const urlPattern = /https?:\\?\/\\?\/[^\s)\]}>,]+/gi;

function isPrivateAddress(address: string) {
  return /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
    || address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80:");
}

async function validatePublicUrl(value: string) {
  const url = new URL(value.replaceAll("\\/", "/"));
  if (url.protocol !== "https:") throw new Error("Only HTTPS website context is supported.");
  if (url.username || url.password || url.port) throw new Error("Unsupported website URL.");
  if (url.hostname === "localhost" || isIP(url.hostname)) throw new Error("Unsupported website URL.");
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) throw new Error("Website URL is not publicly routable.");
  return url;
}

function decodeHtml(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}

function meta(html: string, key: string) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const first = new RegExp(`<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`, "i").exec(html)?.[1];
  const reversed = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["'][^>]*>`, "i").exec(html)?.[1];
  return decodeHtml(first ?? reversed ?? "");
}

export async function getPublicWebsiteContext(prompt: string) {
  const match = prompt.match(urlPattern)?.[0];
  if (!match) return "";
  try {
    let url = await validatePublicUrl(match.replace(/[.,;!?]+$/, ""));
    let response: Response | undefined;
    for (let redirects = 0; redirects < 3; redirects += 1) {
      response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6_000), headers: { "User-Agent": "Leetim/1.0 website-context" } });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("location");
      if (!location) break;
      url = await validatePublicUrl(new URL(location, url).toString());
    }
    if (!response?.ok || !(response.headers.get("content-type") ?? "").includes("text/html")) return "";
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > 1_000_000) return "";
    const html = (await response.text()).slice(0, 1_000_000);
    const title = decodeHtml(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
    const description = meta(html, "description") || meta(html, "og:description");
    const headings = [...html.matchAll(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
      .map((item) => decodeHtml(item[1])).filter(Boolean).slice(0, 8);
    return [title, description, ...headings].filter(Boolean).join(" | ").slice(0, 2_500);
  } catch {
    return "";
  }
}
