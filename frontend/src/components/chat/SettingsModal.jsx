import { X, Sun, Moon, Volume2 } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useEffect, useState } from "react";

const ACCENTS = ["#E97F45", "#10B981", "#3B82F6", "#A855F7", "#EC4899", "#F59E0B"];

export default function SettingsModal({ open, onClose }) {
  const { theme, setTheme, accent, setAccent } = useTheme();
  const [voices, setVoices] = useState([]);
  const [voiceName, setVoiceName] = useState(localStorage.getItem("arya_voice") || "");

  useEffect(() => {
    const load = () => setVoices(window.speechSynthesis?.getVoices() || []);
    load();
    window.speechSynthesis?.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", load);
  }, []);

  if (!open) return null;

  const onVoice = (v) => { setVoiceName(v); localStorage.setItem("arya_voice", v); };

  const testVoice = () => {
    const u = new SpeechSynthesisUtterance("Hello! I am ARYA AI, your warm assistant.");
    const v = voices.find(x => x.name === voiceName);
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-[var(--surface)]/95 border border-white/10 backdrop-blur-2xl rounded-3xl p-6 shadow-2xl w-full max-w-lg fade-in" data-testid="settings-modal">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-2xl font-light">Settings</h2>
          <button onClick={onClose} className="icon-btn" data-testid="settings-close"><X size={16}/></button>
        </div>

        <div className="space-y-5">
          <div>
            <p className="text-sm font-medium mb-2">Theme</p>
            <div className="flex gap-2">
              <button onClick={() => setTheme("dark")} className={`icon-btn ${theme === "dark" ? "active" : ""}`} data-testid="theme-dark"><Moon size={16}/></button>
              <button onClick={() => setTheme("light")} className={`icon-btn ${theme === "light" ? "active" : ""}`} data-testid="theme-light"><Sun size={16}/></button>
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-2">Accent color</p>
            <div className="flex gap-2 flex-wrap">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  onClick={() => setAccent(c)}
                  className={`w-8 h-8 rounded-full border-2 ${accent === c ? "border-white" : "border-transparent"}`}
                  style={{ background: c }}
                  data-testid={`accent-${c}`}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-medium mb-2 flex items-center gap-2">
              Voice <Volume2 size={14} />
            </p>
            <select
              value={voiceName}
              onChange={(e) => onVoice(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm"
              data-testid="voice-selector"
            >
              <option value="">Default</option>
              {voices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
            </select>
            <button onClick={testVoice} className="text-xs text-[var(--primary)] mt-2 hover:underline" data-testid="voice-test">Test voice</button>
          </div>

          <div className="pt-3 border-t border-white/5 text-xs text-[var(--text-muted)]">
            <p>ARYA AI v2.0 • Production-ready</p>
            <p className="mt-1">Powered by Claude, GPT, Gemini & Ollama</p>
          </div>
        </div>
      </div>
    </div>
  );
}
