import { AppState, Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  IosAuthorizationStatus,
} from "expo-notifications";
import { router } from "expo-router";
import { registerNotificationDevice } from "@/lib/notifications";
import { getConversations } from "@/lib/chat";
import { useChatPrefsStore } from "@/stores/chatPrefsStore";

export const DEFAULT_CHANNEL_ID = "default";
export const MESSAGE_CHANNEL_ID = "messages";

const ACCENT = "#208AEF";
const isNative = Platform.OS === "android" || Platform.OS === "ios";
// Remote push was removed from Expo Go on Android in SDK 53. Its token APIs
// throw instead of rejecting, so push registration must be skipped entirely.
const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
// The backend delivers pushes through FCM, so only Android device tokens are
// supported. iOS would need APNs or the Expo push service on the server.
export const isRemotePushAvailable = Platform.OS === "android" && !isExpoGo;

// Foreground presentation. Registered at module scope so it is in place before
// the first notification can arrive.
if (isNative) {
  Notifications.setNotificationHandler({
    handleNotification: async () => {
      const show = AppState.currentState !== "active";
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });
}

/** Android needs a channel before it will show the notification permission prompt. */
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || isExpoGo) return;
  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: "Chats & activity",
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: ACCENT,
      sound: "default",
    });
    await Notifications.setNotificationChannelAsync(MESSAGE_CHANNEL_ID, {
      name: "Messages",
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: ACCENT,
      sound: "default",
    });
  } catch (error) {
    console.warn("Could not create the notification channel", error);
  }
}

export async function dismissPresentedNotificationsForConversation(
  conversationId: string
): Promise<void> {
  if (!isNative) return;
  try {
    const notifications = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      notifications
        .filter(
          (notification) =>
            notification.request.content.data?.conversationId === conversationId
        )
        .map((notification) =>
          Notifications.dismissNotificationAsync(notification.request.identifier)
        )
    );
  } catch (error) {
    console.warn(
      "Could not dismiss notifications for the open conversation",
      error
    );
  }
}

export async function refreshChatBadgeCount(): Promise<void> {
  if (!isNative) return;
  try {
    const conversations = await getConversations();
    if (!conversations) return;
    const prefs = useChatPrefsStore.getState().prefs;
    const unreadCount = conversations.reduce((total, conversation) => {
      // Chats removed from this device do not contribute to the app badge
      // until a newer message brings them back.
      const pref = prefs[conversation.participant.id];
      if (
        pref?.hiddenAt &&
        (conversation.lastMessageAt ?? 0) <= pref.hiddenAt
      ) {
        return total;
      }
      return total + (conversation.unreadCount ?? 0);
    }, 0);
    await Notifications.setBadgeCountAsync(unreadCount);
  } catch (error) {
    console.warn("Could not update the app badge from unread chats", error);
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

/**
 * Current OS permission status. Used to decide whether asking on launch is
 * appropriate: `undetermined` means the user has never seen the prompt, while
 * `denied` means they made a choice we should respect.
 */
export async function getNotificationPermissionStatus(): Promise<Notifications.PermissionStatus | null> {
  if (!isNative) return null;
  try {
    return (await Notifications.getPermissionsAsync()).status;
  } catch {
    return null;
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
 * Pass `requestPermission: true` only when the caller has decided a prompt is
 * appropriate (first sign-in with an undetermined permission, or an explicit
 * toggle in Settings).
 */
export async function registerForPushNotificationsAsync(
  { requestPermission = false }: { requestPermission?: boolean } = {}
): Promise<boolean> {
  if (!isRemotePushAvailable || Platform.OS !== "android") return false;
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
  if (!isRemotePushAvailable || Platform.OS !== "android") return null;
  try {
    return Notifications.addPushTokenListener((token) => {
      if (typeof token.data === "string" && token.data) {
        void saveDeviceToken(token.data);
      }
    });
  } catch (error) {
    // Guard against builds without native push support (e.g. Expo Go).
    console.warn("Push token listener unavailable", error);
    return null;
  }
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
