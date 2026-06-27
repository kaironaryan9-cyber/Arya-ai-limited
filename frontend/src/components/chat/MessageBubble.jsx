import Markdown from "./Markdown";
import { Volume2, VolumeX } from "lucide-react";
import { useState } from "react";

function speak(text) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voiceName = localStorage.getItem("arya_voice");
  if (voiceName) {
    const v = window.speechSynthesis.getVoices().find(v => v.name === voiceName);
    if (v) utter.voice = v;
  }
  utter.rate = 1.0;
  window.speechSynthesis.speak(utter);
}

export default function MessageBubble({ msg, streaming }) {
  const [speaking, setSpeaking] = useState(false);
  const isUser = msg.role === "user";

  const onSpeak = () => {
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    setSpeaking(true);
    const u = new SpeechSynthesisUtterance(msg.content.replace(/```[\s\S]*?```/g, "code block"));
    u.onend = () => setSpeaking(false);
    const voiceName = localStorage.getItem("arya_voice");
    if (voiceName) {
      const v = window.speechSynthesis.getVoices().find(v => v.name === voiceName);
      if (v) u.voice = v;
    }
    window.speechSynthesis.speak(u);
  };

  return (
    <div className={`flex gap-3 fade-in ${isUser ? "justify-end" : "justify-start"}`} data-testid={`msg-${msg.role}`}>
      {!isUser && <div className="arya-orb mt-1" />}
      <div className={isUser
        ? "bg-white/5 border border-white/10 rounded-2xl rounded-tr-sm px-5 py-3.5 max-w-[80%] backdrop-blur-md"
        : "px-2 py-1 max-w-[85%] w-full"
      }>
        {/* Attachments preview */}
        {msg.attachments && msg.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {msg.attachments.map((a, i) => (
              <div key={i} className="file-chip">
                {a.preview ? <img src={a.preview} alt="" className="w-10 h-10 rounded object-cover" /> : <span className="text-[var(--primary)]">📎</span>}
                <span className="truncate max-w-[140px]">{a.name}</span>
              </div>
            ))}
          </div>
        )}
        <div className={streaming ? "streaming-cursor" : ""}>
          <Markdown>{msg.content}</Markdown>
        </div>
        {!isUser && msg.content && !streaming && (
          <button onClick={onSpeak} data-testid="msg-speak-btn" className="mt-2 text-xs text-[var(--text-muted)] hover:text-[var(--primary)] flex items-center gap-1">
            {speaking ? <VolumeX size={12}/> : <Volume2 size={12}/>}
            {speaking ? "Stop" : "Listen"}
          </button>
        )}
      </div>
    </div>
  );
}
