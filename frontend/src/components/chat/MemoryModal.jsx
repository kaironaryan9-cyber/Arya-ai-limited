import { X, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { memoryApi } from "@/lib/api";

export default function MemoryModal({ open, onClose }) {
  const [items, setItems] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => { setItems(await memoryApi.list()); };
  useEffect(() => { if (open) load(); }, [open]);

  const add = async () => {
    if (!text.trim()) return;
    setLoading(true);
    await memoryApi.add(text.trim());
    setText("");
    await load();
    setLoading(false);
  };

  const del = async (mid) => { await memoryApi.del(mid); load(); };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-[var(--surface)]/95 border border-white/10 backdrop-blur-2xl rounded-3xl p-6 shadow-2xl w-full max-w-lg fade-in" data-testid="memory-modal">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-light">Long-term memory</h2>
            <p className="text-xs text-[var(--text-muted)]">ARYA will remember these across every chat.</p>
          </div>
          <button onClick={onClose} className="icon-btn" data-testid="memory-close"><X size={16}/></button>
        </div>

        <div className="flex gap-2 mb-4">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. I prefer concise, technical replies."
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm outline-none focus:border-[var(--primary)]"
            data-testid="memory-input"
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <button onClick={add} disabled={loading} className="btn-primary px-4" data-testid="memory-add"><Plus size={16}/></button>
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {items.length === 0 && <p className="text-sm text-[var(--text-muted)] text-center py-6">No memories yet.</p>}
          {items.map((m) => (
            <div key={m.memory_id} className="flex items-start gap-2 bg-white/5 border border-white/10 rounded-lg p-3" data-testid={`mem-${m.memory_id}`}>
              <p className="flex-1 text-sm">{m.content}</p>
              <button onClick={() => del(m.memory_id)} className="text-[var(--text-muted)] hover:text-[var(--error)]"><Trash2 size={14}/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
