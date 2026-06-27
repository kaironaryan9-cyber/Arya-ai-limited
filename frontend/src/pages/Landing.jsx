import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Sparkles, UserCircle2, ArrowRight } from "lucide-react";

export default function Landing() {
  const navigate = useNavigate();
  const { loginGuest } = useAuth();

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const handleGoogleLogin = () => {
    const redirectUrl = window.location.origin + "/chat";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  const handleGuest = async () => {
    await loginGuest();
    navigate("/chat");
  };

  return (
    <div className="min-h-screen auth-bg flex items-center justify-center px-4 relative overflow-hidden">
      {/* Floating orbs */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 rounded-full bg-[#E97F45]/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md glass-strong rounded-3xl p-10 fade-in shadow-2xl" data-testid="landing-card">
        <div className="flex items-center gap-3 mb-8">
          <div className="arya-orb" />
          <div>
            <h1 className="text-3xl font-light tracking-tight">ARYA AI</h1>
            <p className="text-sm text-[var(--text-muted)]">Your warm, motivational AI companion</p>
          </div>
        </div>

        <div className="space-y-3 mb-8">
          {[
            "Chat with Claude, GPT, Gemini & Ollama",
            "Voice, file & image understanding",
            "Long-term memory + persistent history",
            "Image generation & web search built-in",
          ].map((f, i) => (
            <div key={i} className="flex items-start gap-2 text-sm text-[var(--text-main)]/85">
              <Sparkles size={16} className="text-[var(--primary)] mt-0.5 shrink-0" />
              <span>{f}</span>
            </div>
          ))}
        </div>

        <button
          data-testid="google-login-btn"
          onClick={handleGoogleLogin}
          className="w-full flex items-center justify-center gap-3 bg-white text-black rounded-full px-6 py-3 font-medium hover:bg-white/90 transition mb-3"
        >
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.5 6.1 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.4 0 10.3-2.1 14-5.4l-6.5-5.5C29.7 34.7 27 36 24 36c-5.2 0-9.6-3.3-11.2-7.9l-6.5 5C9.6 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4 5.5l6.5 5.5C41.6 36.3 44 30.6 44 24c0-1.3-.1-2.3-.4-3.5z"/>
          </svg>
          Continue with Google
        </button>

        <button
          data-testid="guest-login-btn"
          onClick={handleGuest}
          className="w-full flex items-center justify-center gap-2 bg-white/5 border border-white/10 rounded-full px-6 py-3 font-medium hover:bg-white/10 transition text-[var(--text-main)]"
        >
          <UserCircle2 size={18} />
          Continue as Guest
          <ArrowRight size={16} />
        </button>

        <p className="text-xs text-center text-[var(--text-muted)] mt-6">
          By continuing, you agree to ARYA AI's terms. Built with love.
        </p>
      </div>
    </div>
  );
}
