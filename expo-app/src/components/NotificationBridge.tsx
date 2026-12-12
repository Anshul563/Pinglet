import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { useAuth } from "@/context/AuthContext";
import { useAppUpdateController } from "@/context/AppUpdateContext";
import { useNotificationStore } from "@/stores/notificationStore";
import { parseAppUpdateNotification } from "@/lib/notifications";
import {
  ensureNotificationChannel,
  getNotificationPermissionStatus,
  openNotificationTarget,
  refreshChatBadgeCount,
  registerForPushNotificationsAsync,
  subscribeToPushTokenChanges,
} from "@/lib/push";

const POLL_INTERVAL_MS = 60_000;

/**
 * Headless glue for the notification system: registers the device once the
 * user is signed in, keeps the unseen badge fresh, and routes notification
 * taps (including a cold start) into the right chat.
 */
export function NotificationBridge() {
  const { isAuthenticated, isLoading } = useAuth();
  const update = useAppUpdateController();
  const checkForUpdate = update?.checkForUpdate;
  const refreshUnseen = useNotificationStore((s) => s.refreshUnseen);
  const reset = useNotificationStore((s) => s.reset);
  const handledColdStart = useRef(false);
  const lastHandledResponse = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    void (async () => {
      await ensureNotificationChannel();
      const permission = await getNotificationPermissionStatus();
      if (!cancelled) {
        // On a fresh install the permission is `undetermined`; ask once, after
        // sign-in, so a token can actually be registered. A previous denial is
        // respected and only retried after the user grants it in system
        // settings or uses the toggle in Settings.
        await registerForPushNotificationsAsync({
          requestPermission:
            permission === Notifications.PermissionStatus.UNDETERMINED,
        });
      }
    })();

    const subscription = subscribeToPushTokenChanges();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      reset();
      if (Platform.OS !== "web") {
        void Notifications.setBadgeCountAsync(0).catch((error) => {
          console.warn("Could not clear the app badge on sign-out", error);
        });
      }
      return;
    }

    void refreshUnseen();
    void refreshChatBadgeCount();

    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshUnseen();
        void refreshChatBadgeCount();
        // Retry device registration in case it failed earlier (offline launch,
        // permission granted from system settings, or a rotated token).
        void registerForPushNotificationsAsync();
      }
    });
    const interval = setInterval(() => {
      void refreshUnseen();
      // Poll the release endpoint alongside the badge so a newly published
      // update opens its prompt promptly instead of waiting for the updater's
      // slower background interval.
      void checkForUpdate?.(true);
    }, POLL_INTERVAL_MS);

    return () => {
      appState.remove();
      clearInterval(interval);
    };
  }, [isAuthenticated, isLoading, refreshUnseen, reset, checkForUpdate]);

  useEffect(() => {
    if (!isAuthenticated || isLoading || Platform.OS === "web") return;

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const key = `${response.notification.request.identifier}:${response.actionIdentifier}`;
      const now = Date.now();
      if (
        lastHandledResponse.current?.key === key &&
        now - lastHandledResponse.current.at < 2000
      ) {
        return;
      }
      lastHandledResponse.current = { key, at: now };
      const data = response.notification.request.content.data;
      if (parseAppUpdateNotification(data)) {
        // Refresh immediately so the update prompt is ready when the
        // notifications screen opens.
        void checkForUpdate?.(true);
      }
      openNotificationTarget(data);
      void refreshUnseen();
      Notifications.clearLastNotificationResponse();
    };

    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);

    if (!handledColdStart.current) {
      handledColdStart.current = true;
      void (async () => {
        try {
          const last = await Notifications.getLastNotificationResponseAsync();
          if (last?.notification) handleResponse(last);
        } catch (error) {
          console.warn("Could not read the last notification response", error);
        }
      })();
    }

    return () => subscription.remove();
  }, [isAuthenticated, isLoading, refreshUnseen, checkForUpdate]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        void refreshUnseen();
        if (parseAppUpdateNotification(notification.request.content.data)) {
          // An app-update notification arrived while the app is open; check
          // now instead of waiting for the next poll.
          void checkForUpdate?.(true);
        }
      }
    );
    return () => subscription.remove();
  }, [refreshUnseen, checkForUpdate]);

  return null;
}
