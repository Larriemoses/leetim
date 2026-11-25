"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { taskConfig, type TaskName } from "@/lib/tasks";
import { starterBrand, starterTemplate, type BrandKit, type ContentTemplate } from "@/lib/library";

type View = "compose" | "library" | "activity";
type Result = { content: string; provider: string; model: string; tier: string; fallbackUsed: boolean; durationMs: number; tokens: number; validation?: { valid: boolean; errors: string[]; reviewRequired: boolean } };
type Run = { id: number; created_at: string; task: string; tier: string; provider: string; model: string; fallback_used: boolean; duration_ms: number; tokens: number };
type Usage = { provider: string; model: string; requests: number; tokens: number };

const libraryKey = "ai-task-hub-library-v1";

export function TaskHub() {
  const [view, setView] = useState<View>("compose");
  const [task, setTask] = useState<TaskName>("email_draft");
  const [request, setRequest] = useState("");
  const [brands, setBrands] = useState<BrandKit[]>([starterBrand]);
  const [templates, setTemplates] = useState<ContentTemplate[]>([starterTemplate]);
  const [brandId, setBrandId] = useState(starterBrand.id);
  const [templateId, setTemplateId] = useState(starterTemplate.id);
  const [storageMode, setStorageMode] = useState<"local" | "supabase">("local");
  const [runs, setRuns] = useState<Run[]>([]);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const selected = taskConfig[task];
  const tasks = useMemo(() => Object.entries(taskConfig) as [TaskName, (typeof taskConfig)[TaskName]][], []);
  const selectedBrand = brands.find((brand) => brand.id === brandId);
  const selectedTemplate = templates.find((template) => template.id === templateId);

  const loadDashboard = useCallback(async () => {
    const response = await fetch("/api/dashboard");
    if (!response.ok) return;
    const data = await response.json();
    setRuns(data.runs ?? []); setUsage(data.usage ?? []);
  }, []);

  useEffect(() => {
    async function loadInitialData() {
      const [libraryResponse, dashboardResponse] = await Promise.all([fetch("/api/library"), fetch("/api/dashboard")]);
      const libraryData = libraryResponse.ok ? await libraryResponse.json() : { connected: false };
      if (libraryData.connected) {
        setStorageMode("supabase");
        if (libraryData.brands.length) setBrands(libraryData.brands);
        if (libraryData.templates.length) setTemplates(libraryData.templates);
      } else {
        const local = window.localStorage.getItem(libraryKey);
        if (local) {
          const parsed = JSON.parse(local);
          setBrands(parsed.brands?.length ? parsed.brands : [starterBrand]);
          setTemplates(parsed.templates?.length ? parsed.templates : [starterTemplate]);
        }
      }
      if (dashboardResponse.ok) {
        const dashboardData = await dashboardResponse.json();
        setRuns(dashboardData.runs ?? []);
        setUsage(dashboardData.usage ?? []);
      }
    }
    void loadInitialData();
  }, []);

  async function saveItem(type: "brand" | "template", value: BrandKit | ContentTemplate) {
    const nextBrands = type === "brand" ? [...brands.filter((item) => item.id !== value.id), value as BrandKit] : brands;
    const nextTemplates = type === "template" ? [...templates.filter((item) => item.id !== value.id), value as ContentTemplate] : templates;
    setBrands(nextBrands); setTemplates(nextTemplates);
    if (storageMode === "supabase") {
      const response = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, value }) });
      if (!response.ok) throw new Error((await response.json()).error ?? "Unable to save");
    } else {
      window.localStorage.setItem(libraryKey, JSON.stringify({ brands: nextBrands, templates: nextTemplates }));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/run", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, request, brandKit: selectedBrand ? JSON.stringify(selectedBrand) : undefined, template: selectedTemplate && task === "flyer_copy" ? JSON.stringify(selectedTemplate) : undefined }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Task failed");
      setResult(payload); void loadDashboard();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Task failed"); }
    finally { setLoading(false); }
  }

  const totalRuns = usage.reduce((sum, item) => sum + item.requests, 0);
  const totalTokens = usage.reduce((sum, item) => sum + item.tokens, 0);
  const fallbacks = runs.filter((run) => run.fallback_used).length;

  return (
    <main>
      <header className="topbar">
        <button className="brand brand-button" onClick={() => setView("compose")} type="button"><span className="brand-mark">AI</span><span>Task Hub</span></button>
        <nav aria-label="Primary navigation">
          {(["compose", "library", "activity"] as View[]).map((item) => <button className={view === item ? "nav-link active" : "nav-link"} key={item} onClick={() => setView(item)} type="button">{item}</button>)}
        </nav>
        <div className="privacy"><span className="privacy-dot" />Approval mode on</div>
      </header>

      <section className="hero" id="top">
        <div><p className="eyebrow">Your work, intelligently routed</p><h1>One request.<br /><em>The right model.</em></h1><p className="lede">Draft, plan, write, and summarise from one calm workspace. Every task uses the right level of intelligence while you keep final approval.</p></div>
        <div className="stats" aria-label="Daily usage summary">
          <Stat label="Runs today" value={storageMode === "supabase" ? String(totalRuns) : "Local"} note={storageMode === "supabase" ? `${totalTokens.toLocaleString()} tokens` : "Connect Supabase for metrics"} />
          <Stat label="Fallbacks" value={storageMode === "supabase" ? String(fallbacks) : "—"} note="Backups are always labelled" />
          <Stat label="Spend" value="$0" note="Free-tier routing" />
        </div>
      </section>

      {view === "compose" && <section className="workspace">
        <aside className="task-list"><p className="section-label">Choose a task</p>{tasks.map(([key, item]) => <button className={key === task ? "task active" : "task"} key={key} onClick={() => setTask(key)} type="button"><span>{item.label}</span><small>{item.tier}</small></button>)}</aside>
        <form className="composer" onSubmit={submit}>
          <div className="composer-head"><div><p className="section-label">{selected.tier} tier</p><h2>{selected.label}</h2><p>{selected.description}</p></div><span className={`tier ${selected.tier}`}>{selected.tier}</span></div>
          <div className="selectors">
            <label>Brand<select value={brandId} onChange={(event) => setBrandId(event.target.value)}><option value="">No brand kit</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
            {task === "flyer_copy" && <label>Template<select value={templateId} onChange={(event) => setTemplateId(event.target.value)}><option value="">No template</option>{templates.filter((item) => !item.brandKitId || item.brandKitId === brandId).map((item) => <option key={item.id} value={item.id}>{item.name} · v{item.version}</option>)}</select></label>}
          </div>
          <label>What do you need?<textarea required minLength={3} value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Add the details, context, and desired outcome…" /></label>
          {selectedBrand && <details><summary>Context being sent</summary><pre className="context-preview">{JSON.stringify({ brand: selectedBrand, template: selectedTemplate }, null, 2)}</pre></details>}
          <div className="approval-note"><span>Human approval required</span> Nothing is sent or published by this action.</div>
          <button className="run" disabled={loading || request.trim().length < 3} type="submit">{loading ? "Routing task…" : "Create draft"}</button>
        </form>
      </section>}

      {view === "library" && <LibraryPanel brands={brands} templates={templates} storageMode={storageMode} onSave={saveItem} />}
      {view === "activity" && <ActivityPanel runs={runs} usage={usage} connected={storageMode === "supabase"} />}

      {(result || error) && view === "compose" && <section className="result" aria-live="polite">
        <div className="result-head"><div><p className="section-label">Draft output</p><h2>{error || result?.validation?.reviewRequired ? "Needs attention" : "Ready for review"}</h2></div>{result && <span>{result.provider} · {result.model}</span>}</div>
        {error ? <p className="error">{error}</p> : <><pre>{result?.content}</pre>{result?.validation?.errors.length ? <ul className="validation-errors">{result.validation.errors.map((item) => <li key={item}>{item}</li>)}</ul> : null}<div className="result-meta"><span>{result?.tier} tier</span><span>{result?.fallbackUsed ? "Backup model used" : "Primary model used"}</span><span>{result?.durationMs} ms</span><span>{result?.tokens} tokens</span>{result?.validation?.valid && <span>Output checks passed</span>}</div></>}
      </section>}
      <footer>AI Task Hub <span>Draft first. Approve every action.</span></footer>
    </main>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) { return <div className="stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>; }

function LibraryPanel({ brands, templates, storageMode, onSave }: { brands: BrandKit[]; templates: ContentTemplate[]; storageMode: "local" | "supabase"; onSave: (type: "brand" | "template", value: BrandKit | ContentTemplate) => Promise<void> }) {
  const [kind, setKind] = useState<"brand" | "template">("brand");
  const [message, setMessage] = useState("");
  async function submitBrand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const brand: BrandKit = { id: crypto.randomUUID(), name: String(data.get("name")), tone: String(data.get("tone")), colors: String(data.get("colors")).split(",").map((v) => v.trim()).filter(Boolean), contacts: { phone: String(data.get("phone")), link: String(data.get("link")) }, productName: String(data.get("productName")), price: String(data.get("price")), avoidWords: String(data.get("avoidWords")).split(",").map((v) => v.trim()).filter(Boolean), examples: String(data.get("examples")).split("\n").filter(Boolean) };
    await onSave("brand", brand); setMessage(`${brand.name} saved.`); event.currentTarget.reset();
  }
  async function submitTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const template: ContentTemplate = { id: crypto.randomUUID(), brandKitId: String(data.get("brandKitId")) || null, name: String(data.get("name")), version: Number(data.get("version")), requiredFields: String(data.get("fields")).split(",").map((v) => v.trim()).filter(Boolean) };
    await onSave("template", template); setMessage(`${template.name} saved.`); event.currentTarget.reset();
  }
  return <section className="panel library-panel">
    <div className="panel-heading"><div><p className="section-label">Reusable context</p><h2>Brand library</h2><p>Save facts once and send the same package to every primary or backup model.</p></div><span className="storage-badge">{storageMode === "supabase" ? "Supabase synced" : "Saved in this browser"}</span></div>
    <div className="library-grid"><div className="saved-list"><h3>Saved items</h3>{brands.map((brand) => <article key={brand.id}><strong>{brand.name}</strong><span>{brand.tone || "No tone set"}</span><small>{brand.productName} · {brand.price}</small></article>)}{templates.map((template) => <article key={template.id}><strong>{template.name}</strong><span>Template · v{template.version}</span><small>{template.requiredFields.length} required fields</small></article>)}</div>
      <div className="library-form"><div className="segmented"><button className={kind === "brand" ? "active" : ""} onClick={() => setKind("brand")} type="button">New brand</button><button className={kind === "template" ? "active" : ""} onClick={() => setKind("template")} type="button">New template</button></div>
        {kind === "brand" ? <form onSubmit={submitBrand}><div className="form-grid"><label>Name<input name="name" required /></label><label>Tone<input name="tone" /></label><label>Product name<input name="productName" /></label><label>Exact price<input name="price" /></label><label>Phone<input name="phone" /></label><label>Link<input name="link" type="url" /></label><label>Colours<input name="colors" placeholder="#123456, #abcdef" /></label><label>Words to avoid<input name="avoidWords" /></label></div><label>Example posts<textarea name="examples" placeholder="One example per line" /></label><button className="run" type="submit">Save brand kit</button></form> : <form onSubmit={submitTemplate}><div className="form-grid"><label>Name<input name="name" required /></label><label>Brand<select name="brandKitId"><option value="">Any brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label><label>Version<input defaultValue="1" min="1" name="version" type="number" /></label><label>Required fields<input defaultValue="headline, subheading, body, cta, productName, price, link, phone" name="fields" required /></label></div><button className="run" type="submit">Save template</button></form>}
        {message && <p className="success">{message}</p>}</div></div>
  </section>;
}

function ActivityPanel({ runs, usage, connected }: { runs: Run[]; usage: Usage[]; connected: boolean }) {
  return <section className="panel"><div className="panel-heading"><div><p className="section-label">Routing evidence</p><h2>Activity</h2><p>See which model answered, where fallbacks happened, and how much free-tier capacity was used.</p></div></div>
    {!connected ? <div className="empty-state"><strong>Connect Supabase to activate activity tracking.</strong><p>The schema and dashboard API are ready. Add the project URL and service-role key to your environment.</p></div> : <><div className="usage-cards">{usage.map((item) => <article key={`${item.provider}-${item.model}`}><span>{item.provider}</span><strong>{item.requests} requests</strong><small>{item.model} · {item.tokens.toLocaleString()} tokens</small></article>)}</div><div className="run-table"><div className="run-row header"><span>Task</span><span>Route</span><span>Model</span><span>Time</span></div>{runs.map((run) => <div className="run-row" key={run.id}><span>{run.task.replaceAll("_", " ")}</span><span>{run.tier}{run.fallback_used ? " · fallback" : ""}</span><span>{run.provider} · {run.model}</span><span>{run.duration_ms} ms</span></div>)}</div></>}
  </section>;
}
