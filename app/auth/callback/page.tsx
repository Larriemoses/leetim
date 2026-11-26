"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getBrowserAuthClient } from "@/lib/auth-browser";

export default function AuthCallbackPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    async function finishSignIn() {
      const client = getBrowserAuthClient();
      if (!client) { setError("Supabase Auth is not configured."); return; }
      const { data, error: sessionError } = await client.auth.getSession();
      if (sessionError || !data.session) { setError("Google sign-in did not return a session."); return; }
      const response = await fetch("/api/auth/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: data.session.access_token }),
      });
      const payload = await response.json();
      if (!response.ok) { setError(payload.error ?? "Unable to complete sign-in."); return; }
      window.location.replace("/");
    }
    void finishSignIn();
  }, []);

  return <main className="auth-page"><section className="auth-card auth-callback">
    <div className="auth-brand"><span>le</span><i><b /><b /><b /></i><span>tim</span></div>
    {error ? <><h1>Sign-in stopped.</h1><div className="auth-error" role="alert">{error}</div><Link href="/">Return to sign in</Link></> : <><h1>Securing your session…</h1><p>Finishing Google authentication.</p><div className="auth-loading inline"><span /><span /><span /></div></>}
  </section></main>;
}
