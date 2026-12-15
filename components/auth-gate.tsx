"use client";

import { FormEvent, useEffect, useState } from "react";
import { TaskHub } from "@/components/task-hub";
import { getBrowserAuthClient, syncServerAuth } from "@/lib/auth-browser";

type AuthState = { loading: boolean; email?: string };

function getAuthCallbackUrl() {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const isLocal = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  const origin = isLocal ? window.location.origin : configuredSiteUrl ?? "https://leetim.vercel.app";
  return `${origin}/auth/callback`;
}

export function AuthGate() {
  const [auth, setAuth] = useState<AuthState>({ loading: true });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadSession() {
      const browserClient = getBrowserAuthClient();
      const browserSession = browserClient ? (await browserClient.auth.getSession()).data.session : null;
      if (browserSession) await syncServerAuth(browserSession.access_token);
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await response.json();
      setAuth({ loading: false, email: data.authenticated ? data.email : undefined });
    }
    void loadSession().catch(() => setAuth({ loading: false }));
    const browserClient = getBrowserAuthClient();
    const subscription = browserClient?.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && session) void syncServerAuth(session.access_token);
      if (event === "SIGNED_OUT") setAuth({ loading: false });
    }).data.subscription;
    return () => subscription?.unsubscribe();
  }, []);

  async function signInWithGoogle() {
    setError("");
    const client = getBrowserAuthClient();
    if (!client) { setError("Supabase Auth is not configured"); return; }
    const { error: oauthError } = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: getAuthCallbackUrl(),
        queryParams: { prompt: "select_account" },
      },
    });
    if (oauthError) setError(oauthError.message);
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true); setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Unable to sign in"); setSubmitting(false); return;
    }
    setAuth({ loading: false, email: data.email });
  }

  async function signOut() {
    await getBrowserAuthClient()?.auth.signOut();
    await fetch("/api/auth/logout", { method: "POST" });
    setAuth({ loading: false });
  }

  if (auth.loading) return <div className="auth-loading"><span /><span /><span /></div>;
  if (!auth.email) return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><span>le</span><i><b /><b /><b /></i><span>tim</span></div>
    <p className="auth-kicker">Your AI workspace</p>
    <h1>Welcome to Leetim.</h1>
    <p>Sign in to use Leetim’s AI models and keep your conversations, files, and knowledge connected to your account.</p>
    <button className="google-button" onClick={() => void signInWithGoogle()} type="button"><span>G</span> Continue with Google</button>
    <div className="auth-divider"><span>or use your password</span></div>
    <form onSubmit={signIn}>
      <label>Email<input autoComplete="email" name="email" required type="email" /></label>
      <label>Password<input autoComplete="current-password" minLength={8} name="password" required type="password" /></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button disabled={submitting} type="submit">{submitting ? "Signing in…" : "Sign in"}</button>
    </form>
    <small>Your workspace remains private to your account.</small>
  </section></main>;
  return <TaskHub accountEmail={auth.email} onSignOut={signOut} />;
}
