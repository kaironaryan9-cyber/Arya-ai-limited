import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { adminApi } from "@/lib/api";

export default function AdminModal({ open, onClose }) {
  const [stats, setStats] = useState(null);

  useEffect(() => { if (open) adminApi.stats().then(setStats); }, [open]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-[var(--surface)]/95 border border-white/10 backdrop-blur-2xl rounded-3xl p-6 shadow-2xl w-full max-w-2xl fade-in" data-testid="admin-modal">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-2xl font-light">Analytics</h2>
          <button onClick={onClose} className="icon-btn" data-testid="admin-close"><X size={16}/></button>
        </div>
        {!stats ? <p className="text-[var(--text-muted)]">Loading…</p> : (
          <>
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="glass rounded-2xl p-4">
                <p className="text-xs text-[var(--text-muted)]">Conversations</p>
                <p className="text-3xl font-light">{stats.total_conversations}</p>
              </div>
              <div className="glass rounded-2xl p-4">
                <p className="text-xs text-[var(--text-muted)]">Messages</p>
                <p className="text-3xl font-light">{stats.total_messages}</p>
              </div>
              <div className="glass rounded-2xl p-4">
                <p className="text-xs text-[var(--text-muted)]">{stats.is_admin ? "Total users" : "You"}</p>
                <p className="text-3xl font-light">{stats.total_users}</p>
              </div>
            </div>
            <div>
              <p className="text-sm font-medium mb-3">Model usage</p>
              <div className="space-y-2">
                {stats.model_usage.length === 0 && <p className="text-sm text-[var(--text-muted)]">No data yet.</p>}
                {stats.model_usage.map((m) => {
                  const max = Math.max(...stats.model_usage.map(x => x.count));
                  return (
                    <div key={m.model}>
                      <div className="flex justify-between text-xs mb-1">
                        <span>{m.model}</span>
                        <span className="text-[var(--text-muted)]">{m.count}</span>
                      </div>
                      <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-[var(--primary)]" style={{ width: `${(m.count / max) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
