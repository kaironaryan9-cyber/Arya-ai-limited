import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, Download, Sparkles } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { chatApi, streamChat, toolsApi, API } from "@/lib/api";
import Sidebar from "@/components/chat/Sidebar";
import MessageBubble from "@/components/chat/MessageBubble";
import Composer from "@/components/chat/Composer";
import SettingsModal from "@/components/chat/SettingsModal";
import MemoryModal from "@/components/chat/MemoryModal";
import AdminModal from "@/components/chat/AdminModal";

const SUGGESTIONS = [
  "Motivate me",
  "Tell me a joke",
  "What's the weather in Mumbai?",
  "/image a glowing copper orb in dark space",
];

export default function Chat() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [models, setModels] = useState([]);
  const [personalities, setPersonalities] = useState({});
  const [model, setModel] = useState(localStorage.getItem("arya_model") || "claude-sonnet-4-6");
  const [personality, setPersonality] = useState(localStorage.getItem("arya_persona") || "arya");
  const [showSettings, setShowSettings] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const scrollerRef = useRef();

  useEffect(() => { if (!loading && !user) navigate("/"); }, [loading, user, navigate]);

  useEffect(() => { localStorage.setItem("arya_model", model); }, [model]);
  useEffect(() => { localStorage.setItem("arya_persona", personality); }, [personality]);

  useEffect(() => {
    chatApi.models().then((d) => { setModels(d.models); setPersonalities(d.personalities); });
    refreshConvs();
  }, []);

  const refreshConvs = async () => {
    try {
      const list = await chatApi.listConvs();
      setConversations(list);
    } catch (e) {}
  };

  const loadConv = async (cid) => {
    setCurrentId(cid);
    setSidebarOpen(false);
    const data = await chatApi.getMessages(cid);
    setMessages(data.messages);
    setModel(data.conversation.model || model);
    setPersonality(data.conversation.personality || personality);
  };

  const newChat = () => { setCurrentId(null); setMessages([]); setSidebarOpen(false); };

  const deleteConv = async (cid) => {
    await chatApi.deleteConv(cid);
    if (cid === currentId) newChat();
    refreshConvs();
  };

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streamingText]);

  const handleSlashCommand = async (text) => {
    if (text.startsWith("/time")) {
      const r = await toolsApi.time();
      return `🕐 ${r.date} • ${r.time} (${r.timezone})`;
    }
    if (text.startsWith("/weather")) {
      const city = text.slice(8).trim() || "Mumbai";
      try {
        const r = await toolsApi.weather(city);
        return `🌤 **${r.city}**: ${r.temperature_c}°C (feels ${r.feels_like_c}°C), humidity ${r.humidity}%, wind ${r.wind_kph} kph.`;
      } catch (e) { return `Could not fetch weather for ${city}.`; }
    }
    if (text.startsWith("/calc ")) {
      try {
        const r = await toolsApi.calculate(text.slice(6).trim());
        return `🧮 \`${r.expression}\` = **${r.result}**`;
      } catch (e) { return "Invalid expression."; }
    }
    if (text.startsWith("/search ")) {
      const r = await toolsApi.search(text.slice(8).trim());
      if (!r.results.length) return "No results found.";
      return r.results.map(x => `**${x.title}**\n${x.snippet}\n${x.url ? `[Source](${x.url})` : ""}`).join("\n\n---\n\n");
    }
    return null;
  };

  const onSend = async (text, attachments) => {
    const userMsg = { role: "user", content: text, attachments, created_at: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);

    // Slash commands handled locally
    const slash = await handleSlashCommand(text);
    if (slash) {
      setMessages((m) => [...m, { role: "assistant", content: slash, created_at: new Date().toISOString() }]);
      return;
    }

    setStreaming(true); setStreamingText("");
    let acc = "";
    await streamChat({
      conversation_id: currentId,
      message: text, model, personality,
      attachments: attachments?.map(a => ({ name: a.name, type: a.type, content_text: a.content_text, preview: a.preview })),
      onDelta: (d) => { acc += d; setStreamingText(acc); },
      onDone: (cid) => {
        setMessages((m) => [...m, { role: "assistant", content: acc, model, created_at: new Date().toISOString() }]);
        setStreamingText(""); setStreaming(false);
        if (!currentId) setCurrentId(cid);
        refreshConvs();
      },
      onError: (e) => {
        setMessages((m) => [...m, { role: "assistant", content: `Error: ${e.message}`, created_at: new Date().toISOString() }]);
        setStreamingText(""); setStreaming(false);
      },
    });
  };

  const onGenerateImage = async (prompt) => {
    const userMsg = { role: "user", content: `/image ${prompt}`, created_at: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);
    setStreaming(true); setStreamingText("Generating image…");
    try {
      const r = await toolsApi.generateImage(prompt);
      if (r.images && r.images.length) {
        const md = r.images.map((src) => `![generated](${src})`).join("\n\n");
        setMessages((m) => [...m, { role: "assistant", content: `Here's your image:\n\n${md}`, created_at: new Date().toISOString() }]);
      } else {
        setMessages((m) => [...m, { role: "assistant", content: r.text || "Couldn't generate image.", created_at: new Date().toISOString() }]);
      }
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: `Image generation failed: ${e.response?.data?.detail || e.message}`, created_at: new Date().toISOString() }]);
    }
    setStreaming(false); setStreamingText("");
  };

  const exportConv = (kind) => {
    if (!currentId) return;
    const token = localStorage.getItem("arya_session_token");
    const url = `${API}/export/${currentId}.${kind}${token ? `?token=${token}` : ""}`;
    window.open(url, "_blank");
  };

  if (loading || !user) return <div className="min-h-screen flex items-center justify-center text-[var(--text-muted)]">Loading…</div>;

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg)] text-[var(--text-main)]" data-testid="chat-page">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        currentId={currentId}
        onSelect={loadConv}
        onNew={newChat}
        onDelete={deleteConv}
        onOpenSettings={() => setShowSettings(true)}
        onOpenMemory={() => setShowMemory(true)}
        onOpenAdmin={() => setShowAdmin(true)}
      />

      <main className="flex-1 flex flex-col h-screen relative">
        <header className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <button className="icon-btn md:hidden" onClick={() => setSidebarOpen(true)} data-testid="sidebar-open">
              <Menu size={18}/>
            </button>
            <h1 className="text-lg font-medium tracking-tight">ARYA AI</h1>
          </div>
          {currentId && (
            <div className="flex gap-1">
              <button onClick={() => exportConv("txt")} className="icon-btn" title="Export TXT" data-testid="export-txt"><Download size={16}/></button>
              <button onClick={() => exportConv("pdf")} className="text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10" data-testid="export-pdf">PDF</button>
            </div>
          )}
        </header>

        <div ref={scrollerRef} className="flex-1 overflow-y-auto px-4 py-6">
          <div className="max-w-3xl mx-auto space-y-5 pb-32">
            {messages.length === 0 && !streaming && (
              <div className="text-center py-16 fade-in">
                <div className="arya-orb mx-auto mb-5" style={{ width: 64, height: 64 }} />
                <h2 className="text-4xl font-light tracking-tight mb-2">Hello {user.is_guest ? "friend" : user.name?.split(" ")[0] || "there"}!</h2>
                <p className="text-[var(--text-muted)] mb-8">How can ARYA help you today?</p>
                <div className="flex flex-wrap gap-2 justify-center max-w-xl mx-auto">
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => onSend(s, [])}
                      className="text-sm bg-white/5 border border-white/10 hover:bg-white/10 rounded-full px-4 py-2 transition"
                      data-testid={`suggestion-${i}`}
                    >
                      <Sparkles size={12} className="inline mr-1.5 text-[var(--primary)]" />
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => <MessageBubble key={i} msg={m} />)}
            {streaming && streamingText && (
              <MessageBubble msg={{ role: "assistant", content: streamingText }} streaming />
            )}
            {streaming && !streamingText && (
              <div className="flex gap-3 items-center fade-in">
                <div className="arya-orb"/>
                <div className="typing-dots"><span/><span/><span/></div>
              </div>
            )}
          </div>
        </div>

        <Composer
          onSend={onSend}
          onGenerateImage={onGenerateImage}
          models={models}
          currentModel={model}
          onModelChange={setModel}
          personalities={personalities}
          currentPersonality={personality}
          onPersonalityChange={setPersonality}
          busy={streaming}
        />
      </main>

      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
      <MemoryModal open={showMemory} onClose={() => setShowMemory(false)} />
      <AdminModal open={showAdmin} onClose={() => setShowAdmin(false)} />
    </div>
  );
}
