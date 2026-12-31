"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
} from "lucide-react";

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

export function OwnerLiveChatWorkspace() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  async function fetchMessages(markSeen = true) {
    try {
      const visible =
        typeof document !== "undefined" && document.visibilityState === "visible";
      const res = await fetch(
        `/api/owner/live-chat?markSeen=${markSeen && visible ? "1" : "0"}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.messages)) {
        setMessages(data.messages);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchMessages(true);
    const interval = setInterval(() => {
      void fetchMessages(true);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (messages.length > prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
    prevCountRef.current = messages.length;
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    try {
      const res = await fetch("/api/owner/live-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      if (res.ok && data.message) {
        setMessages((prev) => [...prev, data.message]);
      } else {
        setDraft(text);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 pt-6">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-600 text-white">
              <MessageCircle className="h-5 w-5" />
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-slate-900 bg-emerald-400" />
            </div>
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-black sm:text-base">
                Misti Agency Live Support Chat
                <ShieldCheck className="h-4 w-4 text-blue-400" />
              </h2>
              <p className="text-[11px] text-slate-300">
                Real-time direct chat &bull; Live Seen receipts active
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Live Sync On
          </span>
        </div>

        <div className="h-96 space-y-3 overflow-y-auto bg-slate-50 p-4 sm:p-5">
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Connecting to Misti Agency chat...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <MessageCircle className="h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-bold text-slate-700">
                Start a live chat with Misti Agency
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Ask anything about QR menus, billing, plans, or branches. You will see instant blue ticks when Misti Agency reads your message.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderRole === "owner";
              return (
                <div
                  key={m.id}
                  className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-2.5 shadow-2xs sm:max-w-[70%] ${
                      isMine
                        ? "rounded-br-sm bg-blue-600 text-white"
                        : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
                    }`}
                  >
                    <p
                      className={`text-[10px] font-extrabold uppercase tracking-wide ${
                        isMine ? "text-blue-100" : "text-blue-600"
                      }`}
                    >
                      {isMine ? "You" : `${m.senderName} • Misti Agency`}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
                      {m.message}
                    </p>
                    <div
                      className={`mt-1.5 flex items-center justify-end gap-1 text-[10px] font-semibold ${
                        isMine ? "text-blue-100" : "text-slate-400"
                      }`}
                    >
                      <span>{formatTime(m.createdAt)}</span>
                      {isMine &&
                        (m.seenAt ? (
                          <span
                            className="inline-flex items-center gap-0.5 font-bold text-cyan-200"
                            title={`Seen at ${new Date(m.seenAt).toLocaleString()}`}
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            Seen {formatTime(m.seenAt)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 opacity-80">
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
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 sm:p-4"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message to Misti Agency..."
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
      </div>
    </section>
  );
}
