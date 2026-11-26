import { createClient } from "@supabase/supabase-js";

let client: ReturnType<typeof createClient> | null = null;
let refreshPromise: Promise<boolean> | null = null;

export function getBrowserAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

export async function syncServerAuth(accessToken?: string) {
  const browserClient = getBrowserAuthClient();
  if (!browserClient) return false;
  const token = accessToken ?? (await browserClient.auth.getSession()).data.session?.access_token;
  if (!token) return false;
  const response = await fetch("/api/auth/exchange", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken: token }),
  });
  return response.ok;
}

export async function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit) {
  let response = await fetch(input, init);
  if (response.status !== 401) return response;

  const browserClient = getBrowserAuthClient();
  if (!browserClient) return response;
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const { data, error } = await browserClient.auth.refreshSession();
      return Boolean(!error && data.session && await syncServerAuth(data.session.access_token));
    })().finally(() => { refreshPromise = null; });
  }
  if (!(await refreshPromise)) return response;

  response = await fetch(input, init);
  return response;
}
