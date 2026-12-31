"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  Search,
  Send,
} from "lucide-react";

interface ChatThread {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  phone: string;
  status: string;
  unreadCount: number;
  lastMessage: string | null;
  lastSenderRole: string | null;
  lastMessageAt: string | null;
}

interface ChatMessage {
  id: string;
  senderRole: "owner" | "super_admin";
  senderName: string;
  message: string;
  seenAt: string | null;
  createdAt: string;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminLiveChatWorkspace() {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  async function syncChat(targetId?: string) {
    const activeId = targetId ?? selectedRef.current;
    const visible =
      typeof document !== "undefined" && document.visibilityState === "visible";
    const qs = activeId
      ? `?restaurantId=${encodeURIComponent(activeId)}&markSeen=${visible ? "1" : "0"}`
      : "";
    try {
      const res = await fetch(`/api/admin/live-chat${qs}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const nextThreads: ChatThread[] = data.threads || [];
      setThreads(nextThreads);
      if (!activeId && nextThreads.length > 0) {
        setSelectedId(nextThreads[0].restaurantId);
      } else if (activeId) {
        setMessages(data.messages || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void syncChat(selectedId);
    const timer = setInterval(() => {
      void syncChat();
    }, 2500);
    return () => clearInterval(timer);
  }, [selectedId]);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevCountRef.current = messages.length;
  }, [messages]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.restaurantName.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const activeThread = useMemo(
    () => threads.find((t) => t.restaurantId === selectedId) || null,
    [threads, selectedId]
  );

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !selectedId || sending) return;
    setSending(true);
    setDraft("");
    try {
      const res = await fetch("/api/admin/live-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: selectedId, message: text }),
      });
      const data = await res.json();
      if (res.ok && data.message) {
        setMessages((prev) => [...prev, data.message]);
        void syncChat(selectedId);
      } else {
        setDraft(text);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <MessageCircle className="h-6 w-6 text-blue-600" />
            Real-Time Owner Chat (Misti Agency)
          </h2>
          <p className="text-xs text-slate-500">
            Chat directly with restaurant owners in real time with instant Seen status.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          Live Auto-Sync
        </span>
      </div>

      <div className="grid h-[650px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left: Restaurant Threads List */}
        <div className="flex flex-col border-r border-slate-200 lg:col-span-4">
          <div className="border-b border-slate-200 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search restaurant..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Loading restaurants...
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No restaurants found.
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = t.restaurantId === selectedId;
                return (
                  <button
                    key={t.restaurantId}
                    type="button"
                    onClick={() => {
                      prevCountRef.current = 0;
                      setSelectedId(t.restaurantId);
                    }}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3.5 text-left transition ${
                      isSelected ? "bg-blue-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <p className="truncate text-sm font-bold text-slate-900">
                          {t.restaurantName}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {t.lastMessage
                          ? `${t.lastSenderRole === "super_admin" ? "You: " : ""}${t.lastMessage}`
                          : "No messages yet — click to chat"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {t.lastMessageAt && (
                        <span className="text-[10px] font-semibold text-slate-400">
                          {formatTime(t.lastMessageAt)}
                        </span>
                      )}
                      {t.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-extrabold text-white">
                          {t.unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat Conversation */}
        <div className="flex flex-col lg:col-span-8">
          {activeThread ? (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    {activeThread.restaurantName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    /{activeThread.slug}
                    {activeThread.phone ? ` • ${activeThread.phone}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase text-blue-700">
                  {activeThread.status}
                </span>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4 sm:p-5">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
                    <MessageCircle className="mb-2 h-8 w-8 text-slate-300" />
                    Send the first message to {activeThread.restaurantName}.
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderRole === "super_admin";
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 shadow-2xs ${
                            isMine
                              ? "rounded-br-sm bg-slate-900 text-white"
                              : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
                          }`}
                        >
                          <p
                            className={`text-[10px] font-extrabold uppercase tracking-wide ${
                              isMine ? "text-slate-300" : "text-blue-600"
                            }`}
                          >
                            {isMine ? "Misti Agency (You)" : `${m.senderName} (Owner)`}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                            {m.message}
                          </p>
                          <div
                            className={`mt-1.5 flex items-center justify-end gap-1 text-[10px] font-semibold ${
                              isMine ? "text-slate-300" : "text-slate-400"
                            }`}
                          >
                            <span>{formatTime(m.createdAt)}</span>
                            {isMine &&
                              (m.seenAt ? (
                                <span
                                  className="inline-flex items-center gap-0.5 font-bold text-sky-400"
                                  title={`Seen by owner at ${new Date(m.seenAt).toLocaleString()}`}
                                >
                                  <CheckCheck className="h-3.5 w-3.5" />
                                  Seen {formatTime(m.seenAt)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 opacity-75">
                                  <Check className="h-3.5 w-3.5" />
                                  Sent
                                </span>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Reply to ${activeThread.restaurantName}...`}
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
              Select a restaurant to start real-time chat.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
