"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Globe,
  Info,
  Loader2,
  Megaphone,
  Pin,
  Send,
  Trash2,
} from "lucide-react";

interface AdminNotificationItem {
  id: string;
  targetRestaurantId: string | null;
  targetRestaurantName: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning" | "urgent";
  actionLabel: string | null;
  actionUrl: string | null;
  isPinned: boolean;
  isActive: boolean;
  readCount: number;
  createdAt: string;
}

interface RestaurantOption {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export function AgencyNotificationsWorkspace() {
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [targetRestaurantId, setTargetRestaurantId] = useState<string>("");
  const [severity, setSeverity] = useState<"info" | "success" | "warning" | "urgent">("info");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [actionLabel, setActionLabel] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [isPinned, setIsPinned] = useState(true);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setNotifications(data.notifications || []);
        setRestaurants(data.restaurants || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRestaurantId: targetRestaurantId || null,
          title,
          message,
          severity,
          actionLabel: actionLabel.trim() || null,
          actionUrl: actionUrl.trim() || null,
          isPinned,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Failed to send notification." });
        return;
      }
      setTitle("");
      setMessage("");
      setActionLabel("");
      setActionUrl("");
      setFeedback({
        type: "ok",
        text: targetRestaurantId
          ? "Direct notification sent to restaurant owner dashboard!"
          : "Broadcast notification sent to ALL restaurant owner dashboards!",
      });
      await loadData();
    } finally {
      setSending(false);
    }
  }

  async function toggleActive(item: AdminNotificationItem) {
    await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
    });
    await loadData();
  }

  async function deleteItem(id: string) {
    if (!confirm("Delete this notification permanently?")) return;
    await fetch(`/api/admin/notifications?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadData();
  }

  const severityStyles: Record<string, string> = {
    info: "bg-blue-50 text-blue-700 border-blue-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    urgent: "bg-red-50 text-red-700 border-red-200",
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Megaphone className="h-6 w-6 text-blue-600" />
          Owner Dashboard Notifications &amp; Broadcasts
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Send direct alerts or platform-wide announcements from Misti Agency straight to restaurant owner dashboards.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Recipient (Target Restaurant)
            </label>
            <select
              value={targetRestaurantId}
              onChange={(e) => setTargetRestaurantId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Restaurants (Global Broadcast)</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.slug})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Alert Style / Priority
            </label>
            <select
              value={severity}
              onChange={(e) =>
                setSeverity(e.target.value as "info" | "success" | "warning" | "urgent")
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="info">Info / Announcement (Blue)</option>
              <option value="success">New Feature / Offer (Green)</option>
              <option value="warning">Renewal / Important Notice (Amber)</option>
              <option value="urgent">Urgent Action Required (Red)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Notification Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., New Menu Translation Update Live / Subscription Renewal Reminder"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Message from Misti Agency *
          </label>
          <textarea
            required
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write the message that will appear inside the restaurant owner's dashboard..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Action Button Label (Optional)
            </label>
            <input
              type="text"
              value={actionLabel}
              onChange={(e) => setActionLabel(e.target.value)}
              placeholder="e.g., View Plans / Open Support"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Action Button Link (Optional)
            </label>
            <input
              type="text"
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="e.g., /owner/support or /#pricing"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Show as Top Banner on Owner Dashboard until read
          </label>

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {sending ? "Sending..." : "Send Notification"}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
          <Bell className="h-4 w-4 text-slate-600" />
          Sent Notifications History ({notifications.length})
        </h3>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Loading notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            No notifications sent yet. Send your first broadcast or direct owner alert above.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 ${
                  n.isActive ? "border-slate-200 bg-white" : "border-slate-200 bg-slate-50 opacity-70"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          severityStyles[n.severity] || severityStyles.info
                        }`}
                      >
                        {n.severity === "urgent" || n.severity === "warning" ? (
                          <AlertTriangle className="h-3 w-3" />
                        ) : n.severity === "success" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Info className="h-3 w-3" />
                        )}
                        {n.severity}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {n.targetRestaurantId ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <Globe className="h-3 w-3" />
                        )}
                        {n.targetRestaurantName}
                      </span>
                      {n.isPinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                          <Pin className="h-3 w-3" />
                          Banner
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-slate-500">
                        Read by {n.readCount} restaurant{n.readCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <h4 className="text-sm font-black text-slate-900">{n.title}</h4>
                    <p className="text-xs text-slate-600">{n.message}</p>
                    <p className="text-[11px] text-slate-400">
                      Sent {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleActive(n)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {n.isActive ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteItem(n.id)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                      title="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
