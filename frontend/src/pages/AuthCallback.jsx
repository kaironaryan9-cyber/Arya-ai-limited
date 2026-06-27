import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "@/lib/api";

export default function AuthCallback() {
  const navigate = useNavigate();
  const hasProcessed = useRef(false);

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;

    const hash = window.location.hash || "";
    const match = hash.match(/session_id=([^&]+)/);
    if (!match) {
      navigate("/", { replace: true });
      return;
    }
    const session_id = decodeURIComponent(match[1]);
    (async () => {
      try {
        const data = await auth.exchange(session_id);
        if (data.session_token) localStorage.setItem("arya_session_token", data.session_token);
        // Clean hash
        window.history.replaceState({}, "", "/chat");
        navigate("/chat", { replace: true, state: { user: data.user } });
      } catch (e) {
        console.error("Auth exchange failed", e);
        navigate("/", { replace: true });
      }
    })();
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center auth-bg">
      <div className="text-center">
        <div className="arya-orb mx-auto mb-4" style={{ width: 56, height: 56 }} />
        <p className="text-[var(--text-muted)]">Signing you in…</p>
      </div>
    </div>
  );
}
