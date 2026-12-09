"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { normalizeUsername } from "@/lib/utils/auth";

const PresenceContext = createContext({
  onlineUsernames: new Set(),
  onlineUserIds: new Set(),
  showOnlineStatus: true,
  setShowOnlineStatus: () => {},
});

export function usePresence() {
  return useContext(PresenceContext);
}

export function PresenceProvider({ children }) {
  const { isAuthenticated, user, profile } = useAuthGate();
  const [onlineUsernames, setOnlineUsernames] = useState(() => new Set());
  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [showOnlineStatus, setShowOnlineStatusState] = useState(true);
  const channelRef = useRef(null);

  const myUsername = normalizeUsername(
    profile?.username || user?.user_metadata?.username || ""
  );

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") {
      setShowOnlineStatusState(true);
      return;
    }
    try {
      const saved = window.localStorage.getItem(`mouau_show_online_${user.id}`);
      if (saved === "false") setShowOnlineStatusState(false);
      else setShowOnlineStatusState(true);
    } catch {
      setShowOnlineStatusState(true);
    }
  }, [user?.id]);

  const setShowOnlineStatus = useCallback(
    (next) => {
      const boolVal = Boolean(next);
      setShowOnlineStatusState(boolVal);
      if (user?.id && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            `mouau_show_online_${user.id}`,
            String(boolVal)
          );
        } catch {}
      }
    },
    [user?.id]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setOnlineUsernames(new Set());
      setOnlineUserIds(new Set());
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let channel = null;
    try {
      channel = supabase.channel("mouau:presence", {
        config: { presence: { key: user.id } },
      });
      channelRef.current = channel;

      const syncPresence = () => {
        try {
          const state = channel.presenceState();
          const ids = new Set();
          const names = new Set();
          Object.values(state || {}).forEach((entries) => {
            if (!Array.isArray(entries)) return;
            entries.forEach((entry) => {
              if (entry?.user_id) ids.add(entry.user_id);
              const uname = normalizeUsername(entry?.username || "");
              if (uname) names.add(uname);
            });
          });
          setOnlineUserIds(ids);
          setOnlineUsernames(names);
        } catch {}
      };

      channel.on("presence", { event: "sync" }, syncPresence);

      channel.subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          try {
            if (showOnlineStatus) {
              await channel.track({
                user_id: user.id,
                username: myUsername,
                online_at: new Date().toISOString(),
              });
            }
            syncPresence();
          } catch {}
        }
      });
    } catch {
      channel = null;
    }

    return () => {
      channelRef.current = null;
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [isAuthenticated, user?.id, myUsername, showOnlineStatus]);

  return (
    <PresenceContext.Provider
      value={{
        onlineUsernames,
        onlineUserIds,
        showOnlineStatus,
        setShowOnlineStatus,
      }}
    >
      {children}
    </PresenceContext.Provider>
  );
}
