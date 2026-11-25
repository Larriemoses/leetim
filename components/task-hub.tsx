"use client";

import { FormEvent, useMemo, useState } from "react";
import { taskConfig, type TaskName } from "@/lib/tasks";

type Result = { content: string; provider: string; model: string; tier: string; fallbackUsed: boolean; durationMs: number; tokens: number };
const dailyStats = [
  { label: "Runs today", value: "—", note: "Connect Supabase" },
  { label: "Fallbacks", value: "—", note: "Logged automatically" },
  { label: "Spend", value: "$0", note: "Free-tier routing" },
];

export function TaskHub() {
  const [task, setTask] = useState<TaskName>("email_draft");
  const [request, setRequest] = useState("");
  const [brandKit, setBrandKit] = useState("");
  const [template, setTemplate] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const selected = taskConfig[task];
  const tasks = useMemo(() => Object.entries(taskConfig) as [TaskName, (typeof taskConfig)[TaskName]][], []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, request, brandKit: brandKit || undefined, template: template || undefined }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Task failed");
      setResult(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Task failed");
    } finally { setLoading(false); }
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="AI Task Hub home"><span className="brand-mark">AI</span><span>Task Hub</span></a>
        <div className="privacy"><span className="privacy-dot" />Approval mode on</div>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">Your work, intelligently routed</p>
          <h1>One request.<br /><em>The right model.</em></h1>
          <p className="lede">Draft, plan, write, and summarise from one calm workspace. Every task uses the right level of intelligence while you keep final approval.</p>
        </div>
        <div className="stats" aria-label="Daily usage summary">
          {dailyStats.map((stat) => <div className="stat" key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong><small>{stat.note}</small></div>)}
        </div>
      </section>

      <section className="workspace">
        <aside className="task-list">
          <p className="section-label">Choose a task</p>
          {tasks.map(([key, item]) => (
            <button className={key === task ? "task active" : "task"} key={key} onClick={() => setTask(key)} type="button">
              <span>{item.label}</span><small>{item.tier}</small>
            </button>
          ))}
        </aside>

        <form className="composer" onSubmit={submit}>
          <div className="composer-head"><div><p className="section-label">{selected.tier} tier</p><h2>{selected.label}</h2><p>{selected.description}</p></div><span className={`tier ${selected.tier}`}>{selected.tier}</span></div>
          <label>What do you need?<textarea required minLength={3} value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Add the details, context, and desired outcome…" /></label>
          <details>
            <summary>Brand kit and template</summary>
            <div className="context-grid">
              <label>Brand kit<textarea value={brandKit} onChange={(event) => setBrandKit(event.target.value)} placeholder="Tone, exact product names, prices, links…" /></label>
              <label>Output template<textarea value={template} onChange={(event) => setTemplate(event.target.value)} placeholder="Required sections or JSON shape…" /></label>
            </div>
          </details>
          <div className="approval-note"><span>Human approval required</span> Nothing is sent or published by this action.</div>
          <button className="run" disabled={loading || request.trim().length < 3} type="submit">{loading ? "Routing task…" : "Create draft"}</button>
        </form>
      </section>

      {(result || error) && <section className="result" aria-live="polite">
        <div className="result-head"><div><p className="section-label">Draft output</p><h2>{error ? "Needs attention" : "Ready for review"}</h2></div>{result && <span>{result.provider} · {result.model}</span>}</div>
        {error ? <p className="error">{error}</p> : <><pre>{result?.content}</pre><div className="result-meta"><span>{result?.tier} tier</span><span>{result?.fallbackUsed ? "Backup model used" : "Primary model used"}</span><span>{result?.durationMs} ms</span><span>{result?.tokens} tokens</span></div></>}
      </section>}

      <footer>AI Task Hub <span>Draft first. Approve every action.</span></footer>
    </main>
  );
}
