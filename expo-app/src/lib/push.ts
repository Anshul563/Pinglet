import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  IosAuthorizationStatus,
} from "expo-notifications";
import { router } from "expo-router";
import { registerNotificationDevice } from "@/lib/notifications";

export const DEFAULT_CHANNEL_ID = "default";

const ACCENT = "#208AEF";
const isNative = Platform.OS === "android" || Platform.OS === "ios";

// Foreground presentation. Registered at module scope so it is in place before
// the first notification can arrive.
if (isNative) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Android needs a channel before it will show the notification permission prompt. */
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: "Chats & activity",
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: ACCENT,
      sound: "default",
    });
  } catch (error) {
    console.warn("Could not create the notification channel", error);
  }
}

function isGranted(status: Notifications.NotificationPermissionsStatus): boolean {
  return (
    status.granted ||
    status.ios?.status === IosAuthorizationStatus.PROVISIONAL
  );
}

export async function getNotificationPermission(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return isGranted(await Notifications.getPermissionsAsync());
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (isGranted(current)) return true;
    if (!current.canAskAgain) return false;
    const requested = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: true, allowSound: true },
    });
    return isGranted(requested);
  } catch (error) {
    console.warn("Could not request notification permission", error);
    return false;
  }
}

async function saveDeviceToken(token: string): Promise<boolean> {
  return registerNotificationDevice(token, Platform.OS as "android" | "ios" | "web");
}

/**
 * Fetch this device's push token and hand it to the backend.
 *
 * The backend delivers push through FCM directly, so only Android FCM tokens
 * are registered. iOS would need APNs (or Expo push tokens) on the server.
 * Pass `requestPermission: true` only from an explicit user action so the app
 * does not prompt on launch.
 */
export async function registerForPushNotificationsAsync(
  { requestPermission = false }: { requestPermission?: boolean } = {}
): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  if (!Device.isDevice) return false;

  await ensureNotificationChannel();

  const granted = requestPermission
    ? await requestNotificationPermission()
    : await getNotificationPermission();
  if (!granted) return false;

  try {
    const token = await Notifications.getDevicePushTokenAsync();
    if (typeof token.data !== "string" || !token.data) return false;
    return await saveDeviceToken(token.data);
  } catch (error) {
    // Happens in Expo Go and in builds without google-services.json.
    console.warn("Push registration unavailable", error);
    return false;
  }
}

/** Re-register automatically if FCM rolls the device token. */
export function subscribeToPushTokenChanges(): Notifications.EventSubscription | null {
  if (Platform.OS !== "android") return null;
  return Notifications.addPushTokenListener((token) => {
    if (typeof token.data === "string" && token.data) {
      void saveDeviceToken(token.data);
    }
  });
}

/** Route a tapped notification to the conversation (or the inbox). */
export function openNotificationTarget(data: unknown): void {
  const payload =
    data && typeof data === "object" ? (data as Record<string, unknown>) : {};

  const conversationId =
    typeof payload.conversationId === "string"
      ? payload.conversationId
      : typeof payload.targetConversationId === "string"
        ? payload.targetConversationId
        : null;

  if (conversationId) {
    router.push({ pathname: "/chat/[id]", params: { id: conversationId } });
    return;
  }

  if (typeof payload.url === "string" && payload.url.startsWith("/")) {
    router.push(payload.url as any);
    return;
  }

  router.push("/notifications");
}
