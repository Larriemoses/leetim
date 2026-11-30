"use client";

import { ChangeEvent, FormEvent, KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Image from "next/image";
import { starterBrand, starterTemplate, type BrandKit, type ContentTemplate } from "@/lib/library";
import { isImageGenerationRequest } from "@/lib/image-intent";
import { loadGeneratedImage, saveGeneratedImage, type StoredImage } from "@/lib/image-store";
import { authenticatedFetch } from "@/lib/auth-browser";

type View = "chat" | "library" | "activity" | "connections" | "settings";
type Workload = "light" | "standard" | "heavy" | "technical";
type ModelChoice = "auto" | "gemini" | "gemini-light" | "groq-heavy" | "groq-light" | "openrouter-free" | "image-accurate" | "image-fast" | "image-draft" | "image-design";
type Profile = { displayName: string; role: string; avatar: string; customInstructions: string; concise: boolean; webResearch: boolean };
type Result = { content: string; provider: string; model: string; tier: string; workload: Workload | "image"; fallbackUsed: boolean; durationMs: number; tokens: number; research?: { used: boolean; attempted?: boolean; provider?: string; model?: string; sources?: { title: string; url: string }[] } };
type Message = { id: string; role: "user" | "assistant"; content: string; references?: AttachedDocument[]; result?: Result; image?: StoredImage; error?: boolean };
type Chat = { id: string; title: string; messages: Message[]; modelChoice: ModelChoice; updatedAt: number };
type Run = { id: number; created_at: string; task: string; tier: string; provider: string; model: string; fallback_used: boolean; duration_ms: number; tokens: number };
type Usage = { provider: string; model: string; requests: number; tokens: number };
type Connection = { id: string; label: string; configured: boolean; detail: string; kind: "tool" | "model" | "data"; available: boolean };
type Workspace = { id: string; name: string; kind: string };
type AttachedDocument = { id: string; title: string; excerpt: string; chunks: number };
type KnowledgeAsset = { id: string; title: string; asset_type: "note" | "prompt" | "skill" | "link" | "image" | "document"; content: string; status: "draft" | "approved" | "archived"; updated_at: string };

const libraryKey = "ai-task-hub-library-v1";
const profileKey = "leetim-profile-v1";
const introKey = "leetim-intro-seen-v1";
const fallbackKey = "leetim-fallback-v1";
const chatsKey = "leetim-chats-v1";
const suggestions = [
  { title: "Think through an idea", prompt: "Help me think through this idea, including tradeoffs and next steps:" },
  { title: "Write something", prompt: "Help me write the following in a clear, natural voice:" },
  { title: "Analyse information", prompt: "Analyse the following and surface the most important insights:" },
  { title: "Solve a technical problem", prompt: "Help me solve this technical problem step by step:" },
];
const slashCommands = [
  { command: "/research", label: "Research the live web", text: "Research this using current sources and cite the evidence: " },
  { command: "/concise", label: "Give a concise answer", text: "Answer concisely: " },
  { command: "/technical", label: "Solve a technical task", text: "Solve this technical task with implementation details: " },
];

async function hydrateImages(messages: Message[]) {
  return Promise.all(messages.map(async (message) => {
    if (!message.image?.id || message.image.src) return message;
    try { return { ...message, image: { ...message.image, src: await loadGeneratedImage(message.image.id) } }; }
    catch { return message; }
  }));
}

function messagesForStorage(messages: Message[]) {
  return messages.map((message) => message.image ? { ...message, image: { ...message.image, src: undefined } } : message);
}

export function TaskHub({ accountEmail, onSignOut }: { accountEmail: string; onSignOut: () => Promise<void> }) {
  const [view, setView] = useState<View>("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelChoice, setModelChoice] = useState<ModelChoice>("auto");
  const [chatTitle, setChatTitle] = useState("New conversation");
  const [renamingChat, setRenamingChat] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [currentChatId, setCurrentChatId] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [allowFallback, setAllowFallback] = useState(true);
  const [profile, setProfile] = useState<Profile>({ displayName: accountEmail.split("@")[0], role: "", avatar: "", customInstructions: "", concise: false, webResearch: true });
  const [showIntro, setShowIntro] = useState(false);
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
  const [activityStatus, setActivityStatus] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [attachments, setAttachments] = useState<AttachedDocument[]>([]);
  const [attachmentStatus, setAttachmentStatus] = useState("");
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [knowledgeAssets, setKnowledgeAssets] = useState<KnowledgeAsset[]>([]);
  const [previewDocument, setPreviewDocument] = useState<AttachedDocument | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contextMenuRef = useRef<HTMLDetailsElement>(null);
  const conversationRef = useRef<HTMLDivElement>(null);
  const selectedBrand = brands.find((brand) => brand.id === brandId);
  const mentionMatch = request.match(/(?:^|\s)@([^@\n]*)$/);
  const mentionOptions = mentionMatch ? knowledgeAssets.filter((asset) => asset.status === "approved" && asset.title.toLowerCase().includes(mentionMatch[1].trim().toLowerCase())).slice(0, 6) : [];
  const commandOptions = request.startsWith("/") && !request.includes(" ") ? slashCommands.filter((item) => item.command.startsWith(request.toLowerCase())) : [];

  const loadDashboard = useCallback(async () => {
    const response = await authenticatedFetch("/api/dashboard");
    if (!response.ok) return;
    const data = await response.json();
    setRuns(data.runs ?? []); setUsage(data.usage ?? []);
  }, []);

  const loadKnowledge = useCallback(async (targetWorkspaceId: string) => {
    if (!targetWorkspaceId) { setKnowledgeAssets([]); return; }
    const response = await authenticatedFetch(`/api/knowledge?workspaceId=${encodeURIComponent(targetWorkspaceId)}`);
    if (response.ok) setKnowledgeAssets((await response.json()).assets ?? []);
  }, []);

  useEffect(() => { void loadKnowledge(workspaceId); }, [loadKnowledge, workspaceId]);

  useEffect(() => {
    async function loadInitialData() {
      const [libraryResponse, dashboardResponse, connectionsResponse, workspacesResponse] = await Promise.all([authenticatedFetch("/api/library"), authenticatedFetch("/api/dashboard"), authenticatedFetch("/api/connections"), authenticatedFetch("/api/workspaces")]);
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
      if (workspacesResponse.ok) {
        const data = await workspacesResponse.json();
        let available = data.workspaces ?? [];
        if (!available.length) {
          const created = await authenticatedFetch("/api/workspaces", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Personal" }) });
          if (created.ok) available = [(await created.json()).workspace];
        }
        setWorkspaces(available);
        setWorkspaceId(available[0]?.id ?? "");
      }
      const savedProfile = window.localStorage.getItem(profileKey);
      if (savedProfile) { try { setProfile((current) => ({ ...current, ...JSON.parse(savedProfile) })); } catch { window.localStorage.removeItem(profileKey); } }
      const savedFallback = window.localStorage.getItem(fallbackKey);
      if (savedFallback) setAllowFallback(savedFallback === "true");
      if (!window.localStorage.getItem(introKey)) setShowIntro(true);
      const savedChats = window.localStorage.getItem(chatsKey);
      let parsedChats: Chat[] = [];
      try { parsedChats = savedChats ? JSON.parse(savedChats) : []; } catch { window.localStorage.removeItem(chatsKey); }
      if (parsedChats.length) {
        const latest = parsedChats.sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setChats(parsedChats); setCurrentChatId(latest.id); setChatTitle(latest.title); setMessages(await hydrateImages(latest.messages)); setModelChoice(latest.modelChoice ?? "auto");
      } else setCurrentChatId(crypto.randomUUID());
      setHistoryReady(true);
    }
    void loadInitialData();
  }, []);

  useEffect(() => {
    if (!historyReady || !currentChatId) return;
    setChats((current) => {
      const chat: Chat = { id: currentChatId, title: chatTitle || "Untitled chat", messages: messagesForStorage(messages.slice(-30)), modelChoice, updatedAt: Date.now() };
      let next = [chat, ...current.filter((item) => item.id !== currentChatId)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 15);
      try { window.localStorage.setItem(chatsKey, JSON.stringify(next)); }
      catch { next = next.slice(0, 6).map((item) => ({ ...item, messages: item.messages.slice(-12) })); try { window.localStorage.setItem(chatsKey, JSON.stringify(next)); } catch { /* Keep the current session usable if storage is full. */ } }
      return next;
    });
  }, [chatTitle, currentChatId, historyReady, messages, modelChoice]);

  useEffect(() => {
    if (view !== "chat" || !historyReady) return;
    const frame = window.requestAnimationFrame(() => {
      const conversation = conversationRef.current;
      if (conversation) conversation.scrollTo({ top: conversation.scrollHeight, behavior: messages.length ? "smooth" : "auto" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [currentChatId, historyReady, loading, messages, view]);

  async function saveItem(type: "brand" | "template", value: BrandKit | ContentTemplate) {
    const nextBrands = type === "brand" ? [...brands.filter((item) => item.id !== value.id), value as BrandKit] : brands;
    const nextTemplates = type === "template" ? [...templates.filter((item) => item.id !== value.id), value as ContentTemplate] : templates;
    setBrands(nextBrands); setTemplates(nextTemplates);
    if (storageMode === "supabase") {
      const response = await authenticatedFetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, value }) });
      if (!response.ok) throw new Error((await response.json()).error ?? "Unable to save");
    } else {
      window.localStorage.setItem(libraryKey, JSON.stringify({ brands: nextBrands, templates: nextTemplates }));
    }
  }

  function newChat() {
    setCurrentChatId(crypto.randomUUID()); setMessages([]); setRequest(""); setAttachments([]); setAttachmentStatus(""); setChatTitle("New conversation"); setModelChoice("auto"); setView("chat"); setSidebarOpen(false);
  }

  async function openChat(chat: Chat) {
    const hydrated = await hydrateImages(chat.messages);
    const latestReferences = [...hydrated].reverse().find((message) => message.references?.length)?.references ?? [];
    setCurrentChatId(chat.id); setChatTitle(chat.title); setMessages(hydrated); setAttachments(latestReferences); setModelChoice(chat.modelChoice ?? "auto"); setView("chat"); setSidebarOpen(false);
  }

  function chooseSuggestion(suggestion: (typeof suggestions)[number]) {
    setRequest(suggestion.prompt);
  }

  async function uploadDocuments(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, Math.max(0, 5 - attachments.length));
    event.target.value = "";
    if (!files.length) return;
    if (contextMenuRef.current) contextMenuRef.current.open = false;
    if (!workspaceId) { setAttachmentStatus("Knowledge storage setup is pending. Apply the Supabase knowledge migration first."); return; }
    setAttachmentStatus(`Uploading ${files.length} file${files.length === 1 ? "" : "s"}…`);
    const uploaded: AttachedDocument[] = [];
    for (const file of files) {
      const form = new FormData(); form.append("workspaceId", workspaceId); form.append("file", file);
      const response = await authenticatedFetch("/api/documents", { method: "POST", body: form });
      const payload = await response.json();
      if (!response.ok) { setAttachmentStatus(payload.error ?? `Unable to upload ${file.name}`); return; }
      uploaded.push(payload.document);
    }
    setAttachments((current) => [...current, ...uploaded].slice(0, 5));
    setAttachmentStatus(`${uploaded.length} file${uploaded.length === 1 ? "" : "s"} ready`);
  }

  async function selectKnowledge(asset: KnowledgeAsset) {
    const before = request.slice(0, mentionMatch?.index ?? request.length);
    setRequest(`${before}${before && !before.endsWith(" ") ? " " : ""}@${asset.title} `);
    let reference = { id: asset.id, title: asset.title, excerpt: asset.content, chunks: 1 };
    if (asset.asset_type === "document") {
      const response = await authenticatedFetch(`/api/documents?id=${encodeURIComponent(asset.id)}`);
      if (!response.ok) { setAttachmentStatus((await response.json()).error ?? "Unable to open document"); return; }
      reference = (await response.json()).document;
    }
    setAttachments((current) => current.some((item) => item.id === asset.id) ? current : [...current, reference].slice(0, 5));
  }

  async function toggleRecording() {
    if (recording) { mediaRecorderRef.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) audioChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        setRecording(false); stream.getTracks().forEach((track) => track.stop()); setTranscribing(true);
        try {
          const audio = new File(audioChunksRef.current, "voice-message.webm", { type: recorder.mimeType || "audio/webm" });
          const form = new FormData(); form.append("audio", audio);
          const response = await authenticatedFetch("/api/transcribe", { method: "POST", body: form });
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error ?? "Unable to transcribe recording");
          setRequest((current) => [current.trim(), payload.text].filter(Boolean).join(current.trim() ? "\n" : ""));
        } catch (error) { setAttachmentStatus(error instanceof Error ? error.message : "Unable to transcribe recording"); }
        finally { setTranscribing(false); }
      };
      mediaRecorderRef.current = recorder; recorder.start(); setRecording(true); setAttachmentStatus("");
    } catch { setAttachmentStatus("Microphone access was not granted."); }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const prompt = request.trim();
    if (prompt.length < 3 || loading) return;
    const selectedImageModel = modelChoice.startsWith("image-");
    const imageRequest = selectedImageModel || isImageGenerationRequest(prompt);
    let activeReferences = attachments;
    const mentionedAssets = knowledgeAssets.filter((asset) => asset.status === "approved" && prompt.toLowerCase().includes(`@${asset.title.toLowerCase()}`) && !activeReferences.some((item) => item.id === asset.id));
    for (const asset of mentionedAssets) {
      let reference: AttachedDocument = { id: asset.id, title: asset.title, excerpt: asset.content, chunks: 1 };
      if (asset.asset_type === "document") {
        const response = await authenticatedFetch(`/api/documents?id=${encodeURIComponent(asset.id)}`);
        if (response.ok) reference = (await response.json()).document;
      }
      activeReferences = [...activeReferences, reference].slice(0, 5);
    }
    if (activeReferences !== attachments) setAttachments(activeReferences);
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content: prompt, references: activeReferences.length ? activeReferences : undefined };
    if (messages.length === 0) setChatTitle(prompt.length > 42 ? `${prompt.slice(0, 42).trim()}…` : prompt);
    setMessages((current) => [...current, userMessage]);
    setRequest(""); setLoading(true); setActivityStatus(imageRequest ? "Creating your image" : "Analysing your request");
    try {
      const response = await authenticatedFetch(imageRequest ? "/api/image" : "/api/run", {
        method: "POST", headers: { "Content-Type": "application/json", ...(imageRequest ? {} : { Accept: "application/x-ndjson" }) },
        body: imageRequest
          ? JSON.stringify({ prompt, modelChoice: selectedImageModel ? modelChoice : "auto" })
          : JSON.stringify({ request: prompt, workspaceId: workspaceId || undefined, modelChoice, allowFallback, customInstructions: profile.customInstructions || undefined, concise: profile.concise, webResearch: profile.webResearch, attachments: activeReferences.map(({ title, excerpt }) => ({ title, excerpt: excerpt.slice(0, 20_000) })), history: messages.filter((message) => !message.error).slice(-20).map(({ role, content }) => ({ role, content })) }),
      });
      if (!response.ok) { const payload = await response.json(); throw new Error(payload.error ?? "Task failed"); }
      let payload;
      if (imageRequest) payload = await response.json();
      else {
        const reader = response.body?.getReader(); if (!reader) throw new Error("Live response stream is unavailable");
        const decoder = new TextDecoder(); let buffer = ""; let finalResult: Result | undefined;
        while (true) {
          const { done, value } = await reader.read(); buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
          const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
          for (const line of lines) if (line.trim()) { const event = JSON.parse(line); if (event.type === "status") setActivityStatus(event.message); if (event.type === "error") throw new Error(event.error); if (event.type === "result") finalResult = event.result; }
          if (done) break;
        }
        if (!finalResult) throw new Error("The response ended before completion"); payload = finalResult;
      }
      const assistantId = crypto.randomUUID();
      const image = payload.image ? { id: assistantId, alt: payload.image.alt, mimeType: payload.image.mimeType, src: payload.image.dataUrl } : undefined;
      if (image?.src) {
        try { await saveGeneratedImage(image.id, image.src); } catch { /* Keep it available for the current session. */ }
      }
      setMessages((current) => [...current, { id: assistantId, role: "assistant", content: payload.content, result: payload, image }]);
      setAttachmentStatus("");
      void loadDashboard();
    } catch (caught) {
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: "assistant", content: caught instanceof Error ? caught.message : "Task failed", error: true }]);
    } finally { setLoading(false); setActivityStatus(""); }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submit(); }
  }

  function finishIntro() {
    window.localStorage.setItem(introKey, "true");
    setShowIntro(false);
  }

  function saveProfile(nextProfile: Profile) {
    setProfile(nextProfile);
    window.localStorage.setItem(profileKey, JSON.stringify(nextProfile));
  }

  function saveFallback(value: boolean) {
    setAllowFallback(value);
    window.localStorage.setItem(fallbackKey, String(value));
  }

  function scrollConversation(position: "top" | "bottom") {
    const conversation = conversationRef.current;
    if (!conversation) return;
    conversation.scrollTo({ top: position === "top" ? 0 : conversation.scrollHeight, behavior: "smooth" });
  }

  return <div className="app-shell">
    {showIntro && <IntroOverlay name={profile.displayName} onFinish={finishIntro} />}
    {sidebarOpen && <button className="scrim" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} type="button" />}
    <aside className={sidebarOpen ? "sidebar open" : "sidebar"}>
      <div className="sidebar-head"><LeetimLogo /><button className="sidebar-close icon-button" onClick={() => setSidebarOpen(false)} type="button" aria-label="Close sidebar"><Icon name="close" /></button></div>
      <button className="new-chat" onClick={newChat} type="button"><Icon name="plus" /> New chat</button>
      <div className="sidebar-section"><p>Workspace</p><NavButton active={view === "chat"} icon="chat" label="Current chat" onClick={() => { setView("chat"); setSidebarOpen(false); }} /><NavButton active={view === "library"} icon="library" label="Knowledge" onClick={() => { setView("library"); setSidebarOpen(false); }} /><NavButton active={view === "activity"} icon="activity" label="Activity" onClick={() => { setView("activity"); setSidebarOpen(false); }} /><NavButton active={view === "connections"} icon="link" label="Connections" onClick={() => { setView("connections"); setSidebarOpen(false); }} /></div>
      <div className="sidebar-section recent"><p>Recent chats</p><div className="chat-history">{chats.length ? chats.slice(0, 10).map((chat) => <button className={chat.id === currentChatId ? "history-item active" : "history-item"} key={chat.id} onClick={() => void openChat(chat)} title={chat.title} type="button"><Icon name="history" /><span>{chat.title}</span></button>) : <small>Your conversations will appear here.</small>}</div></div>
      <div className="sidebar-foot"><div className="approval-row"><span className="status-dot" /><div><strong>Approval mode</strong><small>Nothing sends without you</small></div></div><button className={view === "settings" ? "profile-button active" : "profile-button"} onClick={() => { setView("settings"); setSidebarOpen(false); }} type="button"><Avatar profile={profile} /><span><strong>{profile.displayName || "Your profile"}</strong><small>{accountEmail}</small></span><Icon name="settings" /></button></div>
    </aside>

    <section className="main-pane">
      <header className="chat-header">
        <button className="menu-button icon-button" onClick={() => setSidebarOpen(true)} type="button" aria-label="Open sidebar"><Icon name="menu" /></button>
        <div className="header-title">{view === "chat" && renamingChat ? <input autoFocus className="title-input" maxLength={80} onBlur={() => setRenamingChat(false)} onChange={(event) => setChatTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === "Escape") setRenamingChat(false); }} value={chatTitle} /> : <strong>{view === "chat" ? chatTitle : view === "library" ? "Knowledge" : view === "activity" ? "Activity" : view === "connections" ? "Connections" : "Settings"}</strong>}{view === "chat" && <span>Effort is selected automatically</span>}</div>
        {view === "chat" && <button className="rename-button icon-button" onClick={() => setRenamingChat(true)} type="button" aria-label="Rename conversation"><Icon name="edit" /></button>}
        {view !== "chat" && <button className="text-button" onClick={() => setView("chat")} type="button"><Icon name="arrow-left" /> Back to chat</button>}
      </header>

      {view === "chat" && <div className="chat-view">
        <div className="conversation" aria-live="polite" ref={conversationRef}>
          {messages.length === 0 ? <Welcome name={profile.displayName} onChoose={chooseSuggestion} /> : messages.map((message) => <ChatMessage key={message.id} message={message} onPreview={setPreviewDocument} profile={profile} />)}
          {loading && <div className="message assistant"><LeetimLogo compact /><div className="message-body"><div className="live-activity"><span className="activity-orbit"><i /></span><div><strong>{activityStatus || "Working on your request"}</strong><small>Live activity</small></div></div></div></div>}
        </div>
        {messages.length > 0 && <div className="chat-scroll-controls" aria-label="Conversation navigation"><button onClick={() => scrollConversation("top")} title="Go to top" type="button" aria-label="Go to top"><Icon name="chevron-up" /></button><button onClick={() => scrollConversation("bottom")} title="Go to latest message" type="button" aria-label="Go to latest message"><Icon name="chevron-down" /></button></div>}
        {previewDocument && <aside className="document-preview"><header><div><span>Document preview</span><strong>{previewDocument.title}</strong></div><button aria-label="Close preview" onClick={() => setPreviewDocument(null)} type="button"><Icon name="close" /></button></header><div className="document-preview-content"><pre>{previewDocument.excerpt || "No readable text is available for this item."}</pre></div></aside>}
        <div className="composer-dock">
          <form className="chat-composer" onSubmit={submit}>
            {attachments.length > 0 && <div className="attachment-list">{attachments.map((document) => <span className="attachment-chip" key={document.id}><Icon name="file" /><span><strong>{document.title}</strong><small>{document.chunks} sections</small></span><button aria-label={`Remove ${document.title}`} onClick={() => setAttachments((current) => current.filter((item) => item.id !== document.id))} type="button"><Icon name="close" /></button></span>)}</div>}
            {(mentionOptions.length > 0 || commandOptions.length > 0) && <div className="composer-suggestions">{commandOptions.map((item) => <button key={item.command} onClick={() => setRequest(item.text)} type="button"><code>{item.command}</code><span>{item.label}</span></button>)}{mentionOptions.map((asset) => <button key={asset.id} onClick={() => selectKnowledge(asset)} type="button"><Icon name="library" /><span><strong>{asset.title}</strong><small>{asset.asset_type}</small></span></button>)}</div>}
            <textarea aria-label="Message" placeholder="Message Leetim…" value={request} onChange={(event) => setRequest(event.target.value)} onKeyDown={handleComposerKey} rows={2} />
            <div className="composer-toolbar">
              <input accept=".pdf,.docx,.md,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" className="hidden-file-input" multiple onChange={uploadDocuments} ref={fileInputRef} type="file" />
              <button className="composer-tool" disabled={attachments.length >= 5} onClick={() => fileInputRef.current?.click()} title="Attach files" type="button"><Icon name="paperclip" /><span>Attach</span></button>
              <button className={recording ? "composer-tool recording" : "composer-tool"} disabled={transcribing} onClick={() => void toggleRecording()} title={recording ? "Stop recording" : "Record voice"} type="button"><Icon name={recording ? "stop" : "mic"} /><span>{recording ? "Stop" : transcribing ? "Transcribing…" : "Voice"}</span></button>
              <details className="context-menu" name="composer-menu" ref={contextMenuRef}><summary><Icon name="library" /> Context</summary><div className="context-popover"><label>Knowledge workspace<select disabled={!workspaces.length} value={workspaceId} onChange={(event) => { setWorkspaceId(event.target.value); if (contextMenuRef.current) contextMenuRef.current.open = false; }}><option value="">{workspaces.length ? "Choose workspace" : "Setup pending"}</option>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select></label><small>Type @ to reference approved knowledge or / for a command.</small></div></details>
              <label className="route-control model-picker"><Icon name="sparkles" /><span>Model</span><select aria-label="Choose AI model" value={modelChoice} onChange={(event) => setModelChoice(event.target.value as ModelChoice)}><option value="auto">Auto · Recommended</option><optgroup label="Text models"><option value="gemini">Gemini 3.8 Flash</option><option value="gemini-light">Gemini 3.5 Flash Lite</option><option value="groq-heavy">Groq GPT-OSS 120B</option><option value="groq-light">Groq GPT-OSS 20B</option><option value="openrouter-free">OpenRouter Free</option></optgroup><optgroup label="Image models"><option value="image-accurate">FLUX.2 Klein 9B · Accurate</option><option value="image-fast">FLUX.2 Klein 4B · Fast</option><option value="image-design">Leonardo Lucid · Design & text</option><option value="image-draft">FLUX.1 Schnell · Draft</option></optgroup></select></label>
              <span className={modelChoice === "auto" ? "model-policy auto" : "model-policy exact"}>{modelChoice === "auto" ? "Smart fallback" : modelChoice.startsWith("image-") ? "Image model" : "Exact model"}</span>
              <span className="auto-effort"><Icon name="gauge" /> Auto effort</span>
              <button className="send-button" disabled={loading || request.trim().length < 3} type="submit" aria-label="Send message"><Icon name="arrow-up" /></button>
            </div>
          </form>
          <p className={attachmentStatus.toLowerCase().includes("unable") || attachmentStatus.toLowerCase().includes("pending") ? "composer-note composer-alert" : "composer-note"}>{attachmentStatus || (profile.webResearch ? "Current and high-risk claims are researched and cited automatically when needed." : "Leetim can make mistakes. Review every draft before using it.")}</p>
        </div>
      </div>}

      {view === "library" && <KnowledgeView assets={knowledgeAssets} onChanged={() => loadKnowledge(workspaceId)} workspaceId={workspaceId} />}
      {view === "activity" && <ActivityView runs={runs} usage={usage} connected={storageMode === "supabase"} />}
      {view === "connections" && <ConnectionsView connections={connections} />}
      {view === "settings" && <SettingsView accountEmail={accountEmail} allowFallback={allowFallback} onFallbackChange={saveFallback} onSave={saveProfile} onSignOut={onSignOut} profile={profile} />}
    </section>
  </div>;
}

function Welcome({ name, onChoose }: { name: string; onChoose: (suggestion: (typeof suggestions)[number]) => void }) {
  return <div className="welcome"><LeetimLogo hero /><h1>{name ? `Good to see you, ${name}.` : "What are we working on?"}</h1><p>Ask anything. Leetim detects the effort needed and routes it to the right model.</p><div className="suggestions">{suggestions.map((item, index) => <button key={item.title} onClick={() => onChoose(item)} type="button"><Icon name={("suggestion-" + index) as IconName} /><span><strong>{item.title}</strong><small>{item.prompt}</small></span><Icon name="arrow-right" /></button>)}</div></div>;
}

function ChatMessage({ message, onPreview, profile }: { message: Message; onPreview: (document: AttachedDocument) => void; profile: Profile }) {
  return <div className={`message ${message.role}`}>
    {message.role === "assistant" && <LeetimLogo compact />}
    <div className={message.error ? "message-body message-error" : "message-body"}><FormattedContent content={message.content} />{message.references?.length ? <div className="message-files">{message.references.map((reference) => <button key={reference.id} onClick={() => onPreview(reference)} type="button"><Icon name="file" /><span><strong>{reference.title}</strong><small>Click to preview</small></span></button>)}</div> : null}{message.image && <GeneratedImage image={message.image} />}{message.result && <div className="message-meta"><span>{message.result.provider} · {message.result.model}</span><span>{message.result.workload} workload</span>{message.result.research?.used && <span className="research-badge"><Icon name="globe" /> Web researched · {message.result.research.sources?.length ?? 0} sources</span>}{message.result.research?.attempted && !message.result.research.used && <span>Research unavailable</span>}{message.result.fallbackUsed && <span>Fallback used</span>}</div>}{message.result?.research?.sources?.length ? <details className="research-sources"><summary>Sources checked</summary><ol>{message.result.research.sources.map((source) => <li key={source.url}><a href={source.url} rel="noreferrer" target="_blank">{source.title}</a></li>)}</ol></details> : null}<MessageActions content={message.content} id={message.id} image={message.image} /></div>
    {message.role === "user" && <Avatar profile={profile} />}
  </div>;
}

function FormattedContent({ content }: { content: string }) {
  const markdown = content.replace(/\\n/g, "\n").replace(/<br\s*\/?\s*>/gi, "\n").replace(/\\([*_#`])/g, "$1").replace(/\|\s+\|/g, "|\n|");
  return <div className="formatted-content"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{
    a: ({ href, children }) => <a href={href} rel="noreferrer" target="_blank">{children}</a>,
    table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
  }}>{markdown}</ReactMarkdown></div>;
}

function GeneratedImage({ image }: { image: StoredImage }) {
  if (!image.src) return <div className="generated-image missing"><Icon name="image" /><span>This image is not available in this browser.</span></div>;
  return <figure className="generated-image"><Image alt={image.alt} height={768} src={image.src} unoptimized width={1024} /><figcaption>{image.alt}</figcaption></figure>;
}

function MessageActions({ content, id, image }: { content: string; id: string; image?: StoredImage }) {
  const [status, setStatus] = useState<"" | "copied" | "shared">("");
  async function copy() {
    try { await navigator.clipboard.writeText(content); setStatus("copied"); window.setTimeout(() => setStatus(""), 1400); } catch { setStatus(""); }
  }
  async function share() {
    try {
      if (navigator.share && image?.src) {
        const blob = await (await fetch(image.src)).blob();
        const file = new File([blob], `leetim-${id}.jpg`, { type: image.mimeType });
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: image.alt, title: "Shared from Leetim" });
        else await navigator.share({ text: content, title: "Shared from Leetim" });
        setStatus("shared");
      } else if (navigator.share) { await navigator.share({ text: content, title: "Shared from Leetim" }); setStatus("shared"); }
      else await copy();
      window.setTimeout(() => setStatus(""), 1400);
    } catch { setStatus(""); }
  }
  function download() {
    if (!image?.src) return;
    const link = document.createElement("a"); link.href = image.src; link.download = `leetim-${id}.jpg`; link.click();
  }
  return <div className="message-actions" data-message={id}><button onClick={() => void copy()} type="button" aria-label="Copy message"><Icon name={status === "copied" ? "check" : "copy"} /></button>{image?.src && <button onClick={download} type="button" aria-label="Download image"><Icon name="download" /></button>}<button onClick={() => void share()} type="button" aria-label="Share message"><Icon name={status === "shared" ? "check" : "share"} /></button>{status && <span>{status}</span>}</div>;
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: IconName; label: string; onClick: () => void }) {
  return <button className={active ? "side-link active" : "side-link"} onClick={onClick} type="button"><Icon name={icon} />{label}</button>;
}

function Avatar({ profile, large = false }: { profile: Profile; large?: boolean }) {
  return <span aria-label="Profile picture" className={large ? "profile-avatar large" : "profile-avatar"} style={profile.avatar ? { backgroundImage: `url(${profile.avatar})` } : undefined}>{!profile.avatar && <Icon name="user" />}</span>;
}

function IntroOverlay({ name, onFinish }: { name: string; onFinish: () => void }) {
  return <div className="modal-backdrop"><section className="intro-card" role="dialog" aria-modal="true" aria-labelledby="intro-title"><LeetimLogo /><span className="intro-kicker">Your private AI workspace</span><h1 id="intro-title">Welcome{name ? `, ${name}` : ""}.</h1><p>Leetim keeps the interface simple while choosing the right level of intelligence behind the scenes.</p><div className="intro-points"><div><Icon name="sparkles" /><span><strong>Ask anything</strong><small>No task modes or rigid categories.</small></span></div><div><Icon name="gauge" /><span><strong>Automatic effort</strong><small>Light, deep, or technical routing per message.</small></span></div><div><Icon name="shield" /><span><strong>You stay in control</strong><small>External actions always require approval.</small></span></div></div><button className="primary-button intro-start" onClick={onFinish} type="button">Start using Leetim <Icon name="arrow-right" /></button></section></div>;
}

function SettingsView({ accountEmail, allowFallback, onFallbackChange, onSave, onSignOut, profile }: { accountEmail: string; allowFallback: boolean; onFallbackChange: (value: boolean) => void; onSave: (profile: Profile) => void; onSignOut: () => Promise<void>; profile: Profile }) {
  const [draft, setDraft] = useState(profile);
  const [saved, setSaved] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  function selectAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5_000_000) { setAvatarError("Choose an image smaller than 5 MB."); return; }
    setAvatarError("");
    const reader = new FileReader();
    reader.onload = () => {
      const source = String(reader.result);
      const image = new window.Image();
      image.onload = () => {
        const size = Math.min(image.width, image.height);
        const canvas = document.createElement("canvas"); canvas.width = 384; canvas.height = 384;
        const context = canvas.getContext("2d");
        if (!context) { setAvatarError("Unable to process this image."); return; }
        context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 384, 384);
        setDraft((current) => ({ ...current, avatar: canvas.toDataURL("image/jpeg", .84) }));
      };
      image.onerror = () => setAvatarError("That image could not be opened.");
      image.src = source;
    };
    reader.readAsDataURL(file);
  }
  function submitSettings(event: FormEvent) {
    event.preventDefault(); onSave(draft); setSaved(true); window.setTimeout(() => setSaved(false), 1800);
  }
  return <div className="secondary-view settings-view"><div className="view-intro"><div><h1>Settings</h1><p>Personalise how Leetim looks, responds, and routes your requests.</p></div></div><form className="settings-layout" onSubmit={submitSettings}><section className="settings-card"><div className="settings-heading"><Icon name="user" /><div><h2>Profile</h2><p>Shown only inside your workspace.</p></div></div><div className="avatar-editor"><Avatar large profile={draft} /><div><label className="upload-button"><Icon name="upload" /> Choose picture<input accept="image/png,image/jpeg,image/webp" onChange={selectAvatar} type="file" /></label>{draft.avatar && <button className="quiet-button" onClick={() => setDraft((current) => ({ ...current, avatar: "" }))} type="button">Remove</button>}<small>PNG, JPG or WebP up to 5 MB. Images are cropped automatically.</small>{avatarError && <small className="field-error">{avatarError}</small>}</div></div><div className="settings-grid"><label>Display name<input value={draft.displayName} onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} /></label><label>Role or focus<input placeholder="e.g. Creative strategist" value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })} /></label><label className="full">Account email<input disabled value={accountEmail} /></label></div></section><section className="settings-card"><div className="settings-heading"><Icon name="sliders" /><div><h2>Response preferences</h2><p>These preferences accompany every request.</p></div></div><label>Custom instructions<textarea placeholder="Example: Use plain English and practical examples." rows={5} value={draft.customInstructions} onChange={(event) => setDraft({ ...draft, customInstructions: event.target.value })} /></label><label className="setting-toggle"><span><strong>Prefer concise replies</strong><small>Leetim can still expand when the task needs it.</small></span><input checked={draft.concise} onChange={(event) => setDraft({ ...draft, concise: event.target.checked })} type="checkbox" /></label><label className="setting-toggle"><span><strong>Research current facts</strong><small>Search the web and attach sources when a question may have changed.</small></span><input checked={draft.webResearch} onChange={(event) => setDraft({ ...draft, webResearch: event.target.checked })} type="checkbox" /></label><label className="setting-toggle"><span><strong>Fallback in Auto mode</strong><small>Let Auto try another healthy provider. Named models always run exactly as selected.</small></span><input checked={allowFallback} onChange={(event) => onFallbackChange(event.target.checked)} type="checkbox" /></label></section><div className="settings-actions"><button className="primary-button" type="submit">{saved ? "Saved" : "Save changes"}</button><button className="quiet-button danger" onClick={() => void onSignOut()} type="button"><Icon name="logout" /> Sign out</button></div></form></div>;
}

function LeetimLogo({ compact = false, hero = false }: { compact?: boolean; hero?: boolean }) {
  if (compact) return <div className="leetim-icon" aria-label="Leetim"><span>e</span><i className="brand-bars"><b /><b /><b /></i></div>;
  return <div className={hero ? "leetim-logo hero-logo" : "leetim-logo"} aria-label="Leetim"><span>le</span><i className="brand-bars"><b /><b /><b /></i><span>tim</span></div>;
}

type IconName = "plus" | "chat" | "history" | "library" | "activity" | "link" | "settings" | "menu" | "close" | "arrow-left" | "arrow-right" | "arrow-up" | "chevron-up" | "chevron-down" | "paperclip" | "mic" | "stop" | "file" | "sparkles" | "gauge" | "globe" | "shield" | "user" | "upload" | "download" | "image" | "sliders" | "logout" | "edit" | "copy" | "share" | "check" | "suggestion-0" | "suggestion-1" | "suggestion-2" | "suggestion-3";

function Icon({ name }: { name: IconName }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const paths: Record<IconName, ReactNode> = {
    plus: <><path d="M12 5v14M5 12h14" /></>,
    chat: <><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" /></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    library: <><path d="M4 4h6v16H4zM14 4h6v16h-6z" /><path d="M7 8h0M17 8h0" /></>,
    activity: <><path d="M4 19V9M10 19V5M16 19v-7M22 19V3" /></>,
    link: <><path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" /><path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>, close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    "arrow-left": <><path d="m15 18-6-6 6-6" /></>, "arrow-right": <><path d="m9 18 6-6-6-6" /></>, "arrow-up": <><path d="m6 12 6-6 6 6M12 6v12" /></>,
    "chevron-up": <><path d="m6 15 6-6 6 6" /></>, "chevron-down": <><path d="m6 9 6 6 6-6" /></>,
    paperclip: <><path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l9.6-9.6a4 4 0 0 1 5.7 5.7l-9.6 9.6a2 2 0 1 1-2.8-2.8l8.9-8.9" /></>,
    mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></>,
    stop: <><rect x="6" y="6" width="12" height="12" rx="2" /></>,
    file: <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v5h5M9 13h6M9 17h6" /></>,
    sparkles: <><path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2zM19 14l.7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7z" /></>,
    gauge: <><path d="M4.9 19a9 9 0 1 1 14.2 0" /><path d="m12 13 4-4" /><circle cx="12" cy="13" r="1" /></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 22a8 8 0 0 1 16 0" /></>, upload: <><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></>,
    download: <><path d="M12 4v12M7 11l5 5 5-5M5 20h14" /></>, image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></>,
    sliders: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>, logout: <><path d="M10 17l5-5-5-5M15 12H3M21 19V5a2 2 0 0 0-2-2h-5" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z" /></>,
    copy: <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" /></>,
    share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    "suggestion-0": <><path d="M9 18h6M10 22h4" /><path d="M8.5 14.5A7 7 0 1 1 15.5 14.5C14.5 15.3 14 16 14 18h-4c0-2-.5-2.7-1.5-3.5z" /></>,
    "suggestion-1": <><path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" /></>,
    "suggestion-2": <><path d="M4 19V9M10 19V5M16 19v-7M22 19V3" /></>,
    "suggestion-3": <><path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function KnowledgeView({ assets, onChanged, workspaceId }: { assets: KnowledgeAsset[]; onChanged: () => Promise<void>; workspaceId: string }) {
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState<KnowledgeAsset | null>(null);
  function notify(message: string) { setStatus(message); window.setTimeout(() => setStatus(""), 2800); }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const response = await authenticatedFetch("/api/knowledge", { method: editing ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editing ? { id: editing.id, title: form.get("title"), content: form.get("content") } : { workspaceId, title: form.get("title"), assetType: form.get("assetType"), content: form.get("content"), approved: form.get("approved") === "on" }) });
    const payload = await response.json(); if (!response.ok) { notify(payload.error ?? "Unable to save"); return; }
    event.currentTarget.reset(); setEditing(null); notify(editing ? "Knowledge updated." : "Saved to your knowledge library."); await onChanged();
  }
  async function setApproval(id: string, value: "approved" | "draft" | "archived") {
    const response = await authenticatedFetch("/api/knowledge", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: value }) });
    if (!response.ok) { notify((await response.json()).error ?? "Unable to update"); return; } notify(value === "approved" ? "Approved for @ references." : "Knowledge status updated."); await onChanged();
  }
  async function remove(asset: KnowledgeAsset) {
    if (!window.confirm(`Delete “${asset.title}”? This cannot be undone.`)) return;
    const response = await authenticatedFetch("/api/knowledge", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: asset.id, source: asset.asset_type === "document" ? "document" : "asset" }) });
    if (!response.ok) { notify((await response.json()).error ?? "Unable to delete"); return; } notify("Knowledge deleted."); await onChanged();
  }
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []); event.target.value = "";
    for (const file of files) { const form = new FormData(); form.append("workspaceId", workspaceId); form.append("file", file); const response = await authenticatedFetch("/api/documents", { method: "POST", body: form }); if (!response.ok) { notify((await response.json()).error ?? `Unable to upload ${file.name}`); return; } }
    notify(`${files.length} document${files.length === 1 ? "" : "s"} uploaded and ready.`); await onChanged();
  }
  return <div className="secondary-view"><div className="view-intro"><div><h1>Knowledge</h1><p>Save trusted documents, prompts, skills, notes and references. Approved items become available through @ in chat.</p></div><span>{assets.filter((item) => item.status === "approved").length} approved</span></div>{status && <div className="knowledge-toast" role="status"><Icon name="check" />{status}</div>}{!workspaceId ? <div className="empty-card"><strong>Knowledge workspace setup is pending.</strong></div> : <div className="library-layout"><div className="saved-items"><label className="knowledge-upload"><Icon name="upload" /><span><strong>Add documents</strong><small>PDF, DOCX, Markdown or text</small></span><input accept=".pdf,.docx,.md,.txt" multiple onChange={upload} type="file" /></label>{assets.length ? assets.map((asset) => <article key={asset.id}><span className="item-type">{asset.asset_type}</span><strong>{asset.title}</strong><p>{asset.content.slice(0, 150) || (asset.asset_type === "document" ? "Stored document · reference it with @" : "No text content")}</p><small>{asset.status === "approved" ? "Available with @" : asset.status}</small><div className="knowledge-actions">{asset.asset_type !== "document" && <button onClick={() => setEditing(asset)} type="button">Edit</button>}{asset.status !== "approved" && <button onClick={() => void setApproval(asset.id, "approved")} type="button">Approve</button>}{asset.status === "approved" && asset.asset_type !== "document" && <button onClick={() => void setApproval(asset.id, "draft")} type="button">Unapprove</button>}<button className="danger" onClick={() => void remove(asset)} type="button">Delete</button></div></article>) : <div className="empty-card"><strong>Your library is empty.</strong></div>}</div><div className="editor-card"><h2>{editing ? "Edit knowledge" : "Add knowledge"}</h2><form key={editing?.id ?? "new"} onSubmit={create}><div className="form-grid"><label>Title<input defaultValue={editing?.title} name="title" required /></label><label>Type<select defaultValue={editing?.asset_type ?? "note"} disabled={Boolean(editing)} name="assetType"><option value="note">Note</option><option value="prompt">Prompt</option><option value="skill">Skill</option><option value="link">Link</option><option value="image">Image reference</option></select></label></div><label>Content<textarea defaultValue={editing?.content} name="content" required rows={8} /></label>{!editing && <label className="approval-check"><input name="approved" type="checkbox" /> Approve for immediate use in chat</label>}<div className="knowledge-form-actions"><button className="primary-button" type="submit">{editing ? "Save changes" : "Save knowledge"}</button>{editing && <button className="quiet-button" onClick={() => setEditing(null)} type="button">Cancel</button>}</div></form></div></div>}</div>;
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
