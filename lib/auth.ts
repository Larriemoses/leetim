import { createClient, type User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const accessCookie = "leetim_access_token";

function getAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function getAllowedEmails() {
  return new Set(
    (process.env.LEETIM_ALLOWED_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAllowedUser(user: User) {
  const email = user.email?.toLowerCase();
  return Boolean(email && getAllowedEmails().has(email));
}

function readCookie(request: Request, name: string) {
  const cookies = request.headers.get("cookie") ?? "";
  for (const item of cookies.split(";")) {
    const [key, ...value] = item.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export function getRequestAccessToken(request: Request) {
  return readCookie(request, accessCookie);
}

export async function getRequestUser(request: Request) {
  const client = getAuthClient();
  const token = readCookie(request, accessCookie);
  if (!client || !token || getAllowedEmails().size === 0) return null;
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user || !isAllowedUser(data.user)) return null;
  return data.user;
}

export async function requireApiUser(request: Request): Promise<{ user: User } | { response: NextResponse }> {
  const user = await getRequestUser(request);
  if (!user) return { response: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  return { user };
}

export function getPublicAuthClient() {
  return getAuthClient();
}
