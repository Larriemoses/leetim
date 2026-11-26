"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useState } from "react";
import { starterBrand, starterTemplate, type BrandKit, type ContentTemplate } from "@/lib/library";

type View = "chat" | "library" | "activity" | "connections";
type Workload = "light" | "standard" | "heavy" | "technical";
type ModelChoice = "auto" | "gemini" | "groq-heavy" | "groq-light" | "openrouter-free";
type Result = { content: string; provider: string; model: string; tier: string; workload: Workload; fallbackUsed: boolean; durationMs: number; tokens: number };
type Message = { id: string; role: "user" | "assistant"; content: string; result?: Result; error?: boolean };
type Run = { id: number; created_at: string; task: string; tier: string; provider: string; model: string; fallback_used: boolean; duration_ms: number; tokens: number };
type Usage = { provider: string; model: string; requests: number; tokens: number };
type Connection = { id: string; label: string; configured: boolean; detail: string; kind: "tool" | "model" | "data"; available: boolean };

const libraryKey = "ai-task-hub-library-v1";
const suggestions = [
  { title: "Think through an idea", prompt: "Help me think through this idea, including tradeoffs and next steps:" },
  { title: "Write something", prompt: "Help me write the following in a clear, natural voice:" },
  { title: "Analyse information", prompt: "Analyse the following and surface the most important insights:" },
  { title: "Solve a technical problem", prompt: "Help me solve this technical problem step by step:" },
];

export function TaskHub({ accountEmail, onSignOut }: { accountEmail: string; onSignOut: () => Promise<void> }) {
  const [view, setView] = useState<View>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [workload, setWorkload] = useState<Workload>("standard");
  const [modelChoice, setModelChoice] = useState<ModelChoice>("auto");
  const [allowFallback, setAllowFallback] = useState(true);
  const [request, setRequest] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [brands, setBrands] = useState<BrandKit[]>([starterBrand]);
  const [templates, setTemplates] = useState<ContentTemplate[]>([starterTemplate]);
  const [brandId, setBrandId] = useState("");
  const [storageMode, setStorageMode] = useState<"local" | "supabase">("local");
  const [runs, setRuns] = useState<Run[]>([]);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(false);
  const selectedBrand = brands.find((brand) => brand.id === brandId);

  const loadDashboard = useCallback(async () => {
    const response = await fetch("/api/dashboard");
    if (!response.ok) return;
    const data = await response.json();
    setRuns(data.runs ?? []); setUsage(data.usage ?? []);
  }, []);

  useEffect(() => {
    async function loadInitialData() {
      const [libraryResponse, dashboardResponse, connectionsResponse] = await Promise.all([fetch("/api/library"), fetch("/api/dashboard"), fetch("/api/connections")]);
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
        setRuns(dashboardData.runs ?? []); setUsage(dashboardData.usage ?? []);
      }
      if (connectionsResponse.ok) setConnections((await connectionsResponse.json()).connections ?? []);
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

  function newChat() {
    setMessages([]); setRequest(""); setView("chat"); setSidebarOpen(false);
  }

  function chooseSuggestion(suggestion: (typeof suggestions)[number]) {
    setRequest(suggestion.prompt);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const prompt = request.trim();
    if (prompt.length < 3 || loading) return;
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: prompt };
    setMessages((current) => [...current, userMessage]);
    setRequest(""); setLoading(true);
    try {
      const response = await fetch("/api/run", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: prompt, workload, modelChoice, allowFallback, brandKit: selectedBrand ? JSON.stringify(selectedBrand) : undefined }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Task failed");
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: "assistant", content: payload.content, result: payload }]);
      void loadDashboard();
    } catch (caught) {
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: "assistant", content: caught instanceof Error ? caught.message : "Task failed", error: true }]);
    } finally { setLoading(false); }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(); }
  }

  return <div className="app-shell">
    {sidebarOpen && <button className="scrim" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} type="button" />}
    <aside className={sidebarOpen ? "sidebar open" : "sidebar"}>
      <div className="sidebar-head"><LeetimLogo /><button className="sidebar-close" onClick={() => setSidebarOpen(false)} type="button" aria-label="Close sidebar">×</button></div>
      <button className="new-chat" onClick={newChat} type="button"><span>＋</span> New chat</button>
      <div className="sidebar-section"><p>Workspace</p><button className={view === "chat" ? "side-link active" : "side-link"} onClick={() => { setView("chat"); setSidebarOpen(false); }} type="button"><span className="side-icon">◯</span>Current chat</button><button className={view === "library" ? "side-link active" : "side-link"} onClick={() => { setView("library"); setSidebarOpen(false); }} type="button"><span className="side-icon">◇</span>Brand library</button><button className={view === "activity" ? "side-link active" : "side-link"} onClick={() => { setView("activity"); setSidebarOpen(false); }} type="button"><span className="side-icon">▥</span>Activity</button><button className={view === "connections" ? "side-link active" : "side-link"} onClick={() => { setView("connections"); setSidebarOpen(false); }} type="button"><span className="side-icon">⌁</span>Connections</button></div>
      <div className="sidebar-section recent"><p>Routing</p><div className="routing-summary"><strong>{modelChoice === "auto" ? "Automatic model" : "Manual model"}</strong><span>{workload} workload</span><small>{allowFallback ? "Fallback enabled" : "Exact model only"}</small></div></div>
      <div className="sidebar-foot"><div><span className="status-dot" /><strong>Approval mode</strong></div><small>Nothing sends without you</small><div className="account-row"><span title={accountEmail}>{accountEmail}</span><button onClick={() => void onSignOut()} type="button">Sign out</button></div></div>
    </aside>

    <section className="main-pane">
      <header className="chat-header">
        <button className="menu-button" onClick={() => setSidebarOpen(true)} type="button" aria-label="Open sidebar">☰</button>
        <div className="header-title"><strong>{view === "chat" ? "New conversation" : view === "library" ? "Brand library" : view === "activity" ? "Activity" : "Connections"}</strong>{view === "chat" && <span>{modelChoice === "auto" ? "auto routing" : "manual model"}</span>}</div>
        {view === "chat" ? <div className="header-route"><span>{modelChoice === "auto" ? "Auto model" : modelChoice.replace("-", " ")}</span><span>{workload}</span></div> : <button className="text-button" onClick={() => setView("chat")} type="button">Back to chat</button>}
      </header>

      {view === "chat" && <div className="chat-view">
        <div className="conversation" aria-live="polite">
          {messages.length === 0 ? <Welcome onChoose={chooseSuggestion} /> : messages.map((message) => <ChatMessage key={message.id} message={message} />)}
          {loading && <div className="message assistant"><div className="avatar">AI</div><div className="message-body"><div className="thinking"><i /><i /><i /></div></div></div>}
        </div>
        <div className="composer-dock">
          <form className="chat-composer" onSubmit={submit}>
            <textarea aria-label="Message" placeholder="Message Leetim…" value={request} onChange={(event) => setRequest(event.target.value)} onKeyDown={handleComposerKey} rows={2} />
            <div className="composer-toolbar">
              <details className="context-menu"><summary>＋ Context</summary><div className="context-popover"><label>Brand<select value={brandId} onChange={(event) => setBrandId(event.target.value)}><option value="">No brand kit</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label><small>{selectedBrand ? `${selectedBrand.name} will be sent with this message.` : "No saved context selected."}</small></div></details>
              <label className="route-control"><span>Model</span><select aria-label="Choose AI model" value={modelChoice} onChange={(event) => setModelChoice(event.target.value as ModelChoice)}><option value="auto">Auto</option><option value="gemini">Gemini 3.8</option><option value="groq-heavy">Groq 120B</option><option value="groq-light">Groq 20B</option><option value="openrouter-free">OpenRouter</option></select></label>
              <label className="route-control"><span>Effort</span><select aria-label="Choose workload level" value={workload} onChange={(event) => setWorkload(event.target.value as Workload)}><option value="light">Light</option><option value="standard">Standard</option><option value="heavy">Heavy</option><option value="technical">Technical</option></select></label>
              <label className="fallback-toggle"><input checked={allowFallback} onChange={(event) => setAllowFallback(event.target.checked)} type="checkbox" />Fallback</label>
              <button className="send-button" disabled={loading || request.trim().length < 3} type="submit" aria-label="Send message">↑</button>
            </div>
          </form>
          <p className="composer-note">Leetim can make mistakes. Review every draft before using it.</p>
        </div>
      </div>}

      {view === "library" && <LibraryView brands={brands} templates={templates} storageMode={storageMode} onSave={saveItem} />}
      {view === "activity" && <ActivityView runs={runs} usage={usage} connected={storageMode === "supabase"} />}
      {view === "connections" && <ConnectionsView connections={connections} />}
    </section>
  </div>;
}

function Welcome({ onChoose }: { onChoose: (suggestion: (typeof suggestions)[number]) => void }) {
  return <div className="welcome"><LeetimLogo hero /><h1>What are we working on?</h1><p>Ask anything. Leetim will quietly route the work to the right model.</p><div className="suggestions">{suggestions.map((item) => <button key={item.title} onClick={() => onChoose(item)} type="button"><strong>{item.title}</strong><span>{item.prompt}</span></button>)}</div></div>;
}

function ChatMessage({ message }: { message: Message }) {
  return <div className={`message ${message.role}`}>
    {message.role === "assistant" && <LeetimLogo compact />}
    <div className={message.error ? "message-body message-error" : "message-body"}><pre>{message.content}</pre>{message.result && <div className="message-meta"><span>{message.result.provider} · {message.result.model}</span><span>{message.result.workload} workload</span>{message.result.fallbackUsed && <span>Fallback used</span>}</div>}</div>
  </div>;
}

function LeetimLogo({ compact = false, hero = false }: { compact?: boolean; hero?: boolean }) {
  if (compact) return <div className="leetim-icon" aria-label="Leetim"><span>e</span><i className="brand-bars"><b /><b /><b /></i></div>;
  return <div className={hero ? "leetim-logo hero-logo" : "leetim-logo"} aria-label="Leetim"><span>le</span><i className="brand-bars"><b /><b /><b /></i><span>tim</span></div>;
}

function LibraryView({ brands, templates, storageMode, onSave }: { brands: BrandKit[]; templates: ContentTemplate[]; storageMode: "local" | "supabase"; onSave: (type: "brand" | "template", value: BrandKit | ContentTemplate) => Promise<void> }) {
  const [kind, setKind] = useState<"brand" | "template">("brand");
  const [message, setMessage] = useState("");
  async function submitBrand(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); const brand: BrandKit = { id: crypto.randomUUID(), name: String(data.get("name")), tone: String(data.get("tone")), colors: String(data.get("colors")).split(",").map((v) => v.trim()).filter(Boolean), contacts: { phone: String(data.get("phone")), link: String(data.get("link")) }, productName: String(data.get("productName")), price: String(data.get("price")), avoidWords: String(data.get("avoidWords")).split(",").map((v) => v.trim()).filter(Boolean), examples: String(data.get("examples")).split("\n").filter(Boolean) }; await onSave("brand", brand); setMessage(`${brand.name} saved.`); event.currentTarget.reset(); }
  async function submitTemplate(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); const template: ContentTemplate = { id: crypto.randomUUID(), brandKitId: String(data.get("brandKitId")) || null, name: String(data.get("name")), version: Number(data.get("version")), requiredFields: String(data.get("fields")).split(",").map((v) => v.trim()).filter(Boolean) }; await onSave("template", template); setMessage(`${template.name} saved.`); event.currentTarget.reset(); }
  return <div className="secondary-view"><div className="view-intro"><div><h1>Brand library</h1><p>Keep facts, voice, and templates consistent across every model.</p></div><span>{storageMode === "supabase" ? "Supabase synced" : "Saved in this browser"}</span></div><div className="library-layout"><div className="saved-items">{brands.map((brand) => <article key={brand.id}><span className="item-type">Brand</span><strong>{brand.name}</strong><p>{brand.tone || "No tone set"}</p><small>{brand.productName} {brand.price && `· ${brand.price}`}</small></article>)}{templates.map((template) => <article key={template.id}><span className="item-type">Template</span><strong>{template.name}</strong><p>Version {template.version}</p><small>{template.requiredFields.length} required fields</small></article>)}</div><div className="editor-card"><div className="tabs"><button className={kind === "brand" ? "active" : ""} onClick={() => setKind("brand")} type="button">New brand</button><button className={kind === "template" ? "active" : ""} onClick={() => setKind("template")} type="button">New template</button></div>{kind === "brand" ? <form onSubmit={submitBrand}><div className="form-grid"><label>Name<input name="name" required /></label><label>Tone<input name="tone" /></label><label>Product name<input name="productName" /></label><label>Exact price<input name="price" /></label><label>Phone<input name="phone" /></label><label>Link<input name="link" type="url" /></label><label>Colours<input name="colors" /></label><label>Words to avoid<input name="avoidWords" /></label></div><label>Example posts<textarea name="examples" rows={4} /></label><button className="primary-button" type="submit">Save brand</button></form> : <form onSubmit={submitTemplate}><div className="form-grid"><label>Name<input name="name" required /></label><label>Brand<select name="brandKitId"><option value="">Any brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label><label>Version<input defaultValue="1" min="1" name="version" type="number" /></label><label>Required fields<input defaultValue="headline, subheading, body, cta, productName, price, link, phone" name="fields" required /></label></div><button className="primary-button" type="submit">Save template</button></form>}{message && <p className="success">{message}</p>}</div></div></div>;
}

function ActivityView({ runs, usage, connected }: { runs: Run[]; usage: Usage[]; connected: boolean }) {
  return <div className="secondary-view"><div className="view-intro"><div><h1>Activity</h1><p>Model routes, fallbacks, latency, and free-tier usage.</p></div></div>{!connected ? <div className="empty-card"><strong>Connect Supabase to activate activity tracking.</strong><p>Add the project URL and service-role key to the environment. The dashboard API is ready.</p></div> : <><div className="usage-grid">{usage.map((item) => <article key={`${item.provider}-${item.model}`}><span>{item.provider}</span><strong>{item.requests}</strong><small>{item.model} · {item.tokens.toLocaleString()} tokens</small></article>)}</div><div className="activity-list">{runs.map((run) => <article key={run.id}><div><strong>{run.task.replaceAll("_", " ")}</strong><span>{run.provider} · {run.model}</span></div><div><span>{run.tier}{run.fallback_used ? " · fallback" : ""}</span><small>{run.duration_ms} ms</small></div></article>)}</div></>}</div>;
}

function ConnectionsView({ connections }: { connections: Connection[] }) {
  const tools = connections.filter((connection) => connection.kind === "tool");
  const infrastructure = connections.filter((connection) => connection.kind !== "tool");
  const renderConnection = (connection: Connection) => <article key={connection.id}><div className={`connection-mark ${connection.id}`}><span>{connection.label.slice(0, 1)}</span></div><div><strong>{connection.label}</strong><p>{connection.detail}</p></div><span className={connection.configured ? "connection-state ready" : "connection-state"}>{connection.configured ? "Connected" : connection.available ? "Setup needed" : "Coming next"}</span></article>;
  return <div className="secondary-view"><div className="view-intro"><div><h1>Connections</h1><p>Link the services Leetim can work with on your behalf, always behind approval.</p></div></div><div className="connection-group"><h2>Apps & tools</h2><p>These will become secure OAuth or MCP connections—not API keys exposed in your browser.</p><div className="connections-list">{tools.map(renderConnection)}</div></div><div className="connection-group"><h2>AI & data infrastructure</h2><div className="connections-list">{infrastructure.map(renderConnection)}</div></div><div className="connection-note"><strong>Human approval stays on.</strong><p>Connected tools may read permitted context and prepare actions. Sending email or publishing content will still require your confirmation.</p></div></div>;
}
