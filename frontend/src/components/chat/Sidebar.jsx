import { Plus, MessageSquare, Trash2, Settings, LogOut, BarChart3, Brain, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function Sidebar({ open, onClose, conversations, currentId, onSelect, onNew, onDelete, onOpenSettings, onOpenMemory, onOpenAdmin }) {
  const { user, logout } = useAuth();

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={onClose} />}
      <aside
        data-testid="sidebar"
        className={`fixed md:relative inset-y-0 left-0 z-40 w-72 border-r border-white/5 bg-[var(--bg)]/95 backdrop-blur-xl flex flex-col h-screen transition-transform ${open ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
      >
        <div className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="arya-orb" style={{ width: 28, height: 28 }} />
            <h2 className="text-lg font-medium">ARYA AI</h2>
          </div>
          <button onClick={onClose} className="md:hidden icon-btn" data-testid="sidebar-close">
            <X size={16}/>
          </button>
        </div>

        <div className="px-3 pb-3">
          <button onClick={onNew} data-testid="new-chat-btn" className="w-full flex items-center justify-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-full py-2.5 transition shadow-[0_0_18px_rgba(233,127,69,0.3)]">
            <Plus size={16}/> New chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2">
          {conversations.length === 0 && (
            <p className="text-xs text-[var(--text-muted)] text-center py-8">No conversations yet.</p>
          )}
          {conversations.map((c) => (
            <div
              key={c.conversation_id}
              data-testid={`conv-${c.conversation_id}`}
              onClick={() => onSelect(c.conversation_id)}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer mb-1 transition ${currentId === c.conversation_id ? "bg-white/10" : "hover:bg-white/5"}`}
            >
              <MessageSquare size={14} className="shrink-0 text-[var(--text-muted)]"/>
              <span className="flex-1 truncate text-sm">{c.title}</span>
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(c.conversation_id); }}
                className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--error)]"
                data-testid="conv-delete-btn"
              >
                <Trash2 size={14}/>
              </button>
            </div>
          ))}
        </div>

        <div className="border-t border-white/5 p-3 space-y-1">
          <button onClick={onOpenMemory} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5 text-sm" data-testid="memory-btn">
            <Brain size={14}/> Memory
          </button>
          <button onClick={onOpenAdmin} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5 text-sm" data-testid="analytics-btn">
            <BarChart3 size={14}/> Analytics
          </button>
          <button onClick={onOpenSettings} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-white/5 text-sm" data-testid="settings-btn">
            <Settings size={14}/> Settings
          </button>
          <div className="flex items-center gap-2 px-3 py-2 mt-1">
            {user?.picture ? (
              <img src={user.picture} alt="" className="w-8 h-8 rounded-full"/>
            ) : (
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs">
                {user?.name?.[0] || "G"}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm truncate">{user?.name || "Guest"}</p>
              <p className="text-xs text-[var(--text-muted)] truncate">{user?.is_guest ? "Guest mode" : user?.email}</p>
            </div>
            <button onClick={logout} className="icon-btn" data-testid="logout-btn" title="Logout"><LogOut size={14}/></button>
          </div>
        </div>
      </aside>
    </>
  );
}
