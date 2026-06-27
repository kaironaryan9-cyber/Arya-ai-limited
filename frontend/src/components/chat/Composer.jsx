import { useRef, useState, useEffect } from "react";
import { Mic, MicOff, Paperclip, Camera, Send, X, ImageIcon } from "lucide-react";
import { filesApi, toolsApi } from "@/lib/api";

export default function Composer({ onSend, onGenerateImage, models, currentModel, onModelChange, personalities, currentPersonality, onPersonalityChange, busy }) {
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [listening, setListening] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();
  const camRef = useRef();
  const recogRef = useRef(null);

  // Web Speech API for voice input
  const toggleMic = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Voice input not supported in this browser."); return; }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    const r = new SR();
    r.lang = "en-IN";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        final += e.results[i][0].transcript;
      }
      setText(final);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recogRef.current = r;
    r.start();
    setListening(true);
  };

  const onFiles = async (files) => {
    for (const f of files) {
      try {
        const res = await filesApi.upload(f);
        setAttachments((a) => [...a, res]);
      } catch (e) {
        alert(`Upload failed: ${e.response?.data?.detail || e.message}`);
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    onFiles(Array.from(e.dataTransfer.files));
  };

  const send = () => {
    if (!text.trim() && attachments.length === 0) return;
    onSend(text.trim(), attachments);
    setText(""); setAttachments([]);
  };

  const handleSlash = (val) => {
    setText(val);
    // /image <prompt>
    if (val.startsWith("/image ")) {
      const prompt = val.slice(7).trim();
      if (prompt) {
        onGenerateImage(prompt);
        setText("");
      }
    }
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={`w-full max-w-4xl mx-auto px-4 pb-4 ${dragOver ? "ring-2 ring-[var(--primary)] rounded-3xl" : ""}`}
      data-testid="composer"
    >
      {/* Model + Personality chips */}
      <div className="flex gap-2 mb-2 flex-wrap items-center">
        <select
          data-testid="model-selector"
          value={currentModel}
          onChange={(e) => onModelChange(e.target.value)}
          className="bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-xs text-[var(--text-main)] cursor-pointer"
        >
          {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <select
          data-testid="personality-selector"
          value={currentPersonality}
          onChange={(e) => onPersonalityChange(e.target.value)}
          className="bg-white/5 border border-white/10 rounded-full px-3 py-1.5 text-xs text-[var(--text-main)] cursor-pointer"
        >
          {Object.entries(personalities).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.name}</option>)}
        </select>
      </div>

      {/* Attachments preview */}
      {attachments.length > 0 && (
        <div className="flex gap-2 mb-2 flex-wrap">
          {attachments.map((a, i) => (
            <div key={i} className="file-chip">
              {a.preview ? <img src={a.preview} alt="" className="w-8 h-8 rounded object-cover" /> : <span className="text-[var(--primary)]">📎</span>}
              <span className="truncate max-w-[120px]">{a.name}</span>
              <button onClick={() => setAttachments(a2 => a2.filter((_, idx) => idx !== i))} className="text-[var(--text-muted)] hover:text-white">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2 bg-white/5 border border-white/10 rounded-3xl px-3 py-2 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
        <input ref={fileRef} type="file" multiple hidden accept=".pdf,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp" onChange={(e) => onFiles(Array.from(e.target.files))} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFiles(Array.from(e.target.files))} />

        <button onClick={() => fileRef.current?.click()} className="icon-btn" data-testid="attach-btn" title="Attach files"><Paperclip size={18}/></button>
        <button onClick={() => camRef.current?.click()} className="icon-btn" data-testid="camera-btn" title="Camera"><Camera size={18}/></button>

        <textarea
          data-testid="composer-input"
          value={text}
          onChange={(e) => handleSlash(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask ARYA anything... try /image, /weather, /time, /search, /calc"
          rows={1}
          className="flex-1 bg-transparent border-0 outline-none resize-none text-[var(--text-main)] placeholder:text-[var(--text-muted)] py-2 px-2 max-h-40"
        />

        <button onClick={toggleMic} className={`icon-btn ${listening ? "active" : ""}`} data-testid="mic-btn" title="Voice input">
          {listening ? <MicOff size={18}/> : <Mic size={18}/>}
        </button>
        <button
          onClick={send}
          disabled={busy || (!text.trim() && attachments.length === 0)}
          className="icon-btn active"
          data-testid="send-btn"
          title="Send"
        >
          <Send size={18}/>
        </button>
      </div>
      <p className="text-[10px] text-[var(--text-muted)] mt-1.5 text-center">
        Drag & drop files anywhere. Voice, camera, and 6+ AI models supported.
      </p>
    </div>
  );
}
