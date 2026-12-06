import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuth } from "@/context/AuthContext";
import {
  sendPresenceHeartbeat,
  sendPresenceOffline,
} from "@/lib/presence";

const HEARTBEAT_INTERVAL_MS = 45_000;

/**
 * Keeps the signed-in user's global presence fresh while the app is in the
 * foreground. The backend expires the online key after 90s, so a crashed app
 * still falls back to "offline" even if no explicit offline event is sent.
 */
export function PresenceBridge() {
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || isLoading) return;

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    const goOnline = () => {
      if (cancelled) return;
      void sendPresenceHeartbeat();
      if (interval) clearInterval(interval);
      interval = setInterval(() => {
        void sendPresenceHeartbeat();
      }, HEARTBEAT_INTERVAL_MS);
    };

    const goOffline = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
      void sendPresenceOffline();
    };

    goOnline();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") goOnline();
      else if (state === "background") goOffline();
    });

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      subscription.remove();
      void sendPresenceOffline();
    };
  }, [isAuthenticated, isLoading]);

  return null;
}
