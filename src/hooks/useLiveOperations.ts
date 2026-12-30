"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { playAlertChime, unlockAlertAudio } from "@/lib/audio/alertSound";
import type { LiveOperationsPayload } from "@/types/liveOps";

export type LiveBoardRole = "cashier" | "kitchen" | "waiter";

export function useLiveOperations(
  initialData: LiveOperationsPayload,
  boardRole: LiveBoardRole
) {
  const [feed, setFeed] = useState<LiveOperationsPayload>(initialData);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);

  const soundRef = useRef<boolean>(true);
  soundRef.current = soundEnabled;

  // Track previously seen IDs so audio chimes ONLY on brand-new events
  const seenIncomingOrdersRef = useRef<Set<string>>(
    new Set(
      initialData.orders
        .filter((o) =>
          ["pending_payment", "pending_otp", "needs_check", "pending_approval"].includes(o.status)
        )
        .map((o) => o.id)
    )
  );
  const seenKitchenOrdersRef = useRef<Set<string>>(
    new Set(
      initialData.orders
        .filter((o) => ["approved", "preparing"].includes(o.status))
        .map((o) => o.id)
    )
  );
  const seenReadyOrdersRef = useRef<Set<string>>(
    new Set(
      initialData.orders.filter((o) => o.status === "ready").map((o) => o.id)
    )
  );
  const seenWaiterCallsRef = useRef<Set<string>>(
    new Set(initialData.waiterCalls.map((c) => c.id))
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) unlockAlertAudio();
      return next;
    });
  }, []);

  const testSound = useCallback(() => {
    unlockAlertAudio();
    const kind =
      boardRole === "kitchen"
        ? "kitchen_new"
        : boardRole === "waiter"
          ? "order_ready"
          : "new_order";
    playAlertChime(kind);
  }, [boardRole]);

  const refreshNow = useCallback(
    async (silent = true) => {
      if (!silent) setSyncing(true);
      try {
        const res = await fetch("/api/staff/live-feed", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        const next: LiveOperationsPayload | undefined = json?.data;
        if (!next) return;

        // Detect new actionable events & fire role-specific chime
        if (soundRef.current) {
          if (boardRole === "cashier") {
            const incomingIds = next.orders
              .filter((o) =>
                ["pending_payment", "pending_otp", "needs_check", "pending_approval"].includes(
                  o.status
                )
              )
              .map((o) => o.id);
            const hasNewIncoming = incomingIds.some(
              (id) => !seenIncomingOrdersRef.current.has(id)
            );
            const hasNewCall = next.waiterCalls.some(
              (c) => c.status === "open" && !seenWaiterCallsRef.current.has(c.id)
            );

            if (hasNewIncoming) {
              playAlertChime("new_order");
            } else if (hasNewCall) {
              playAlertChime("waiter_call");
            }
          } else if (boardRole === "kitchen") {
            const kitchenIds = next.orders
              .filter((o) => o.status === "approved")
              .map((o) => o.id);
            const hasNewKitchen = kitchenIds.some(
              (id) => !seenKitchenOrdersRef.current.has(id)
            );
            if (hasNewKitchen) {
              playAlertChime("kitchen_new");
            }
          } else if (boardRole === "waiter") {
            const readyIds = next.orders
              .filter((o) => o.status === "ready")
              .map((o) => o.id);
            const hasNewReady = readyIds.some(
              (id) => !seenReadyOrdersRef.current.has(id)
            );
            const hasNewCall = next.waiterCalls.some(
              (c) => c.status === "open" && !seenWaiterCallsRef.current.has(c.id)
            );
            if (hasNewReady) {
              playAlertChime("order_ready");
            } else if (hasNewCall) {
              playAlertChime("waiter_call");
            }
          }
        }

        // Update seen sets
        seenIncomingOrdersRef.current = new Set(
          next.orders
            .filter((o) =>
              ["pending_payment", "pending_otp", "needs_check", "pending_approval"].includes(
                o.status
              )
            )
            .map((o) => o.id)
        );
        seenKitchenOrdersRef.current = new Set(
          next.orders
            .filter((o) => ["approved", "preparing"].includes(o.status))
            .map((o) => o.id)
        );
        seenReadyOrdersRef.current = new Set(
          next.orders.filter((o) => o.status === "ready").map((o) => o.id)
        );
        seenWaiterCallsRef.current = new Set(next.waiterCalls.map((c) => c.id));

        setFeed(next);
      } catch {
        // silent retry on next tick
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [boardRole]
  );

  // Supabase Realtime channel + 5-second safety sync
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const restId = initialData.restaurantId;

    let channelCleanup: (() => void) | null = null;

    if (url && anonKey && restId) {
      try {
        const supabase = createBrowserClient(url, anonKey);
        const channel = supabase
          .channel(`misti_live_${boardRole}_${restId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "orders",
              filter: `restaurant_id=eq.${restId}`,
            },
            () => {
              refreshNow(true);
            }
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "table_sessions",
              filter: `restaurant_id=eq.${restId}`,
            },
            () => {
              refreshNow(true);
            }
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "bills",
              filter: `restaurant_id=eq.${restId}`,
            },
            () => {
              refreshNow(true);
            }
          )
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "waiter_calls",
              filter: `restaurant_id=eq.${restId}`,
            },
            () => {
              refreshNow(true);
            }
          )
          .subscribe((status) => {
            setRealtimeConnected(status === "SUBSCRIBED");
          });

        channelCleanup = () => {
          supabase.removeChannel(channel);
        };
      } catch {
        setRealtimeConnected(false);
      }
    }

    const pollId = setInterval(() => {
      refreshNow(true);
    }, 5000);

    return () => {
      clearInterval(pollId);
      if (channelCleanup) channelCleanup();
    };
  }, [initialData.restaurantId, boardRole, refreshNow]);

  return {
    feed,
    soundEnabled,
    toggleSound,
    testSound,
    syncing,
    realtimeConnected,
    refreshNow,
  };
}
