"use client";

import { FormEvent, useEffect, useState } from "react";
import { TaskHub } from "@/components/task-hub";

type AuthState = { loading: boolean; email?: string };

export function AuthGate() {
  const [auth, setAuth] = useState<AuthState>({ loading: true });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => setAuth({ loading: false, email: data.authenticated ? data.email : undefined }))
      .catch(() => setAuth({ loading: false }));
  }, []);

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
    await fetch("/api/auth/logout", { method: "POST" });
    setAuth({ loading: false });
  }

  if (auth.loading) return <div className="auth-loading"><span /><span /><span /></div>;
  if (!auth.email) return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><span>le</span><i><b /><b /><b /></i><span>tim</span></div>
    <p className="auth-kicker">Private workspace</p>
    <h1>Welcome back.</h1>
    <p>Sign in to your protected AI operations workspace.</p>
    <form onSubmit={signIn}>
      <label>Email<input autoComplete="email" name="email" required type="email" /></label>
      <label>Password<input autoComplete="current-password" minLength={8} name="password" required type="password" /></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button disabled={submitting} type="submit">{submitting ? "Signing in…" : "Sign in"}</button>
    </form>
    <small>Access is restricted to invited accounts.</small>
  </section></main>;
  return <TaskHub accountEmail={auth.email} onSignOut={signOut} />;
}
