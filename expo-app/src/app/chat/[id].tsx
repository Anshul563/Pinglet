import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Alert,
  AppState,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useChatPrefsStore, MUTE_FOREVER } from "@/stores/chatPrefsStore";
import { ChatAppBar } from "@/components/ChatAppBar";
import { ChatMenuSheet, type ChatMenuItem } from "@/components/ChatMenuSheet";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { MessageInput } from "@/components/MessageInput";
import { ReactionPicker } from "@/components/ReactionPicker";
import { SwipeToReply } from "@/components/SwipeToReply";
import { TypingIndicator } from "@/components/TypingIndicator";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ColorsIcon from "@hugeicons/core-free-icons/ColorsIcon";
import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import NotificationOff01Icon from "@hugeicons/core-free-icons/NotificationOff01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import Edit03Icon from "@hugeicons/core-free-icons/Edit03Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import CornerUpLeftIcon from "@hugeicons/core-free-icons/CornerUpLeftIcon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import {
  deleteChatMessage,
  editChatMessage,
  getConversation,
  getMessages,
  markConversationRead,
  mergeLocalAttachment,
  mergeMessages,
  setConversationMuted,
  sendChatMessage,
  toggleMessageReaction,
  type ChatMessage,
  type ChatAttachment,
  type ChatReaction,
  type ChatUser,
  createWebSocket,
} from "@/lib/chat";
import {
  chatImageLocalFileExists,
  compressChatImage,
  downloadChatImage,
  markChatImageSeen,
  persistSentChatImage,
  saveChatImageToGallery,
  uploadChatImage,
} from "@/lib/chatImages";
import { generateImageBlurhash } from "@/lib/blurhash";
import {
  setImageViewerGallery,
  setImageViewerReplyHandler,
  type ImageViewerItem,
} from "@/lib/imageViewerStore";
import {
  chatChannelName,
  consumeAblyToken,
  createChatAblyClient,
  typingChannelName,
  type ChatAblyClient,
} from "@/lib/ably";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
import { userProfileHref } from "@/lib/users";
import {
  EMPTY_PRESENCE,
  formatLastSeen,
  getPresence,
  type PresenceState,
} from "@/lib/presence";
import {
  MESSAGE_CACHE_MAX_BACKFILL_PAGES,
  MESSAGE_CACHE_TTL_MS,
  cacheMessages,
  clearCachedMessages,
  loadCachedMessages,
  removeCachedMessage,
  restoreCachedMessage,
} from "@/lib/messageCache";
import {
  loadCachedConversations,
  markCachedConversationRead,
} from "@/lib/conversationCache";
import { API_BASE_URL, apiRequest, getAccessToken } from "@/lib/api";
import type { Ping } from "@/lib/pings";
import {
  dismissPresentedNotificationsForConversation,
  refreshChatBadgeCount,
} from "@/lib/push";
import { useChatThemeStore } from "@/stores/chatThemeStore";
import {
  buildChatPalette,
  defaultChatPalette,
  readableOn,
  withAlpha,
} from "@/lib/chatThemes";
import { emojiOnlyFontSize, isEmojiOnly } from "@/lib/emoji";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
}

type ChatListRow =
  | { type: "date"; key: string; label: string }
  | { type: "message"; key: string; message: ChatMessage };

const CHAT_IMAGE_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 40 };
type ChatViewToken = { item: unknown; isViewable: boolean };

function PingReplyPreview({
  pingId,
  text,
  textColor,
}: {
  pingId: string;
  text: string;
  textColor: string;
}) {
  const [preview, setPreview] = useState<{
    state: "loading" | "active" | "expired" | "unavailable";
    type: string | null;
    thumbnailUrl: string | null;
    blurHash: string | null;
    token: string | null;
  }>({
    state: "loading",
    type: null,
    thumbnailUrl: null,
    blurHash: null,
    token: null,
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await apiRequest<Ping>(
        "GET",
        `/api/pings/${encodeURIComponent(pingId)}`,
        undefined,
        { authenticated: true }
      );
      if (!active) return;
      if (!result.success || !result.data) {
        setPreview({
          state: result.statusCode === 404 ? "expired" : "unavailable",
          type: null,
          thumbnailUrl: null,
          blurHash: null,
          token: null,
        });
        return;
      }
      setPreview({
        state: "active",
        type: result.data.type,
        thumbnailUrl: result.data.thumbnailUrl
          ? `${API_BASE_URL}${result.data.thumbnailUrl}`
          : null,
        blurHash: result.data.blurHash ?? null,
        token: await getAccessToken(),
      });
    })().catch((error: unknown) => {
      console.warn("Could not load ping reply preview", error);
      if (active) {
        setPreview({
          state: "unavailable",
          type: null,
          thumbnailUrl: null,
          blurHash: null,
          token: null,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [pingId]);

  return (
    <View style={styles.pingReplyPreview}>
      <View
        style={[
          styles.pingReplyThumbnail,
          { backgroundColor: withAlpha(textColor, 0.12) },
        ]}
      >
        {preview.state === "active" && preview.thumbnailUrl && preview.token ? (
          <Image
            source={{
              uri: preview.thumbnailUrl,
              headers: { Authorization: `Bearer ${preview.token}` },
            }}
            placeholder={
              preview.blurHash ? { blurhash: preview.blurHash } : undefined
            }
            placeholderContentFit="cover"
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            accessibilityLabel="Ping thumbnail"
            onError={() =>
              setPreview((current) => ({ ...current, state: "unavailable" }))
            }
          />
        ) : (
          <Text style={[styles.pingReplyIcon, { color: textColor }]}>
            {preview.state === "expired"
              ? "Ping expired"
              : preview.type === "video"
                ? "▶"
                : preview.type === "voice"
                  ? "♪"
                  : preview.type === "text"
                    ? "Aa"
                    : "●"}
          </Text>
        )}
      </View>
      <View style={styles.pingReplyCopy}>
        <Text style={[styles.pingReplyTitle, { color: textColor }]}>
          {preview.state === "expired" ? "Ping expired" : "Ping reply"}
        </Text>
        <Text style={[styles.pingReplyText, { color: textColor }]}>{text}</Text>
      </View>
    </View>
  );
}

function getChatImageSize(attachment: ChatAttachment): {
  width: number;
  height: number;
} {
  const sourceWidth = attachment.width && attachment.width > 0
    ? attachment.width
    : 4;
  const sourceHeight = attachment.height && attachment.height > 0
    ? attachment.height
    : 3;
  const scale = Math.min(1, 240 / sourceWidth, 320 / sourceHeight);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

/** Calendar-day number in UTC so DST changes cannot shift the day boundary. */
function dayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

function formatDateChip(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const dayDifference = dayNumber(today) - dayNumber(date);

  if (dayDifference === 0) return "Today";
  if (dayDifference === 1) return "Yesterday";

  const dayAndMonth = `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
  return date.getFullYear() === today.getFullYear()
    ? dayAndMonth
    : `${dayAndMonth} ${date.getFullYear()}`;
}

/**
 * Add or replace a message, matching on the server id or the client id. This
 * lets the optimistic copy, the Ably echo, and the HTTP response converge on
 * one row no matter which arrives first.
 */
function upsertMessage(
  messages: ChatMessage[],
  incoming: ChatMessage
): ChatMessage[] {
  const next = messages.filter(
    (message) =>
      message.id !== incoming.id &&
      message.clientMessageId !== incoming.clientMessageId
  );
  const previous = messages.find(
    (message) =>
      message.id === incoming.id ||
      message.clientMessageId === incoming.clientMessageId
  );
  next.push(mergeLocalAttachment(previous, incoming));
  next.sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)
  );
  return next;
}

export default function ChatScreen() {
  const {
    id,
    name,
    firstName,
    lastName,
    username: usernameParam,
    userId: peerUserIdParam,
    avatar: peerAvatarParam,
  } = useLocalSearchParams<{
    id: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    userId?: string;
    avatar?: string;
  }>();
  const conversationId = Array.isArray(id) ? id[0] : id;
  const paramName = (Array.isArray(name) ? name[0] : name) || "";
  const paramFirstName = (Array.isArray(firstName) ? firstName[0] : firstName) || "";
  const paramLastName = (Array.isArray(lastName) ? lastName[0] : lastName) || "";
  const paramUsername =
    (Array.isArray(usernameParam) ? usernameParam[0] : usernameParam) || "";
  const paramAvatar =
    (Array.isArray(peerAvatarParam) ? peerAvatarParam[0] : peerAvatarParam) || "";
  const peerUserIdFromRoute = Array.isArray(peerUserIdParam)
    ? peerUserIdParam[0]
    : peerUserIdParam;
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selected: selectedChatTheme, hydrate: hydrateChatTheme } = useChatThemeStore();
  const chatPrefs = useChatPrefsStore((state) => state.prefs);
  const hydrateChatPrefs = useChatPrefsStore((state) => state.hydrate);
  const updateChatPref = useChatPrefsStore((state) => state.updatePref);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peerLastReadAt, setPeerLastReadAt] = useState<number | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(
    null
  );
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(
    null
  );
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(
    null
  );
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [uploadingImages, setUploadingImages] = useState(false);
  const [connectionState, setConnectionState] = useState<
    "connecting" | "open" | "reconnecting"
  >("connecting");
  const [appBarHeight, setAppBarHeight] = useState(0);
  const [composerHeight, setComposerHeight] = useState(0);
  // Mirror of `isNearBottomRef` for rendering: when false, the list is scrolled
  // up into the history and the "jump to latest" pill becomes available.
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(
    null
  );
  // Bumped on every jump so tapping the same reply twice restarts the blink
  // even though `highlightedMessageId` did not change.
  const [highlightNonce, setHighlightNonce] = useState(0);
  // Opacity shared by the highlighted bubble only; it flashes on and off twice.
  const [highlightOpacity] = useState(() => new Animated.Value(1));
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ablyClientRef = useRef<ChatAblyClient | null>(null);
  const typingChannelRef = useRef<
    ReturnType<ChatAblyClient["channels"]["get"]> | null
  >(null);
  const transportRef = useRef<"ably" | "ws" | null>(null);
  const flatListRef = useRef<FlatList<ChatListRow>>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  // The list is inverted: the newest message sits at offset 0, so a chat opens
  // pinned to the bottom without any jump or scroll animation.
  const isNearBottomRef = useRef(true);
  const lastRenderedMessageIdRef = useRef<string | null>(null);
  const initialReadMarkedRef = useRef(false);
  const [peerInfo, setPeerInfo] = useState<ChatUser | null>(null);
  const [peerPresence, setPeerPresence] = useState<PresenceState | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const peerUserIdRef = useRef<string | undefined>(undefined);
  const currentUserIdRef = useRef<string | undefined>(user?.id);
  const refreshPeerPresenceRef = useRef<(() => void) | null>(null);
  const typingSentRef = useRef(false);
  const typingLastSentAtRef = useRef(0);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumpRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Per-message request sequence so a slow reaction response cannot overwrite a
  // newer optimistic toggle made right after it.
  const reactionSeqRef = useRef<Map<string, number>>(new Map());
  const imageTasksRef = useRef(new Set<string>());
  const imagePickerOpenRef = useRef(false);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());
  const visibleMessagesHandlerRef = useRef<(items: ChatViewToken[]) => void>(
    () => {}
  );
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ChatViewToken[] }) => {
      visibleMessagesHandlerRef.current(viewableItems);
    },
    []
  );

  const peerUserId = peerInfo?.id ?? peerUserIdFromRoute;
  const peerFirstName = peerInfo?.firstName ?? paramFirstName;
  const peerLastName = peerInfo?.lastName ?? paramLastName;
  const peerUsername = peerInfo?.username || paramUsername || null;
  // A nickname saved on this device wins over the profile name, both here and
  // on the home screen.
  const localNickname = (
    peerUserId ? chatPrefs[peerUserId]?.nickname : undefined
  )?.trim() || "";
  const displayName =
    localNickname ||
    ((peerInfo
      ? `${peerInfo.firstName} ${peerInfo.lastName}`.trim() || peerInfo.username
      : paramName) || "Chat");
  const displayNameParts = displayName.trim().split(/\s+/);
  const initials = (
    localNickname
      ? `${displayNameParts[0]?.[0] ?? ""}${displayNameParts[1]?.[0] ?? ""}`
      : (peerFirstName[0] ?? displayName[0] ?? "") + (peerLastName[0] ?? "")
  ).toUpperCase();
  // Prefer the profile photo handed over by the chat list so the app bar
  // paints it on the first frame, before `getConversation` returns.
  const peerAvatarUri = toAbsoluteAvatarUrl(
    peerInfo?.avatarUrl || paramAvatar || null
  );

  const openPeerProfile = useCallback(() => {
    if (!peerUserId) return;
    router.push(
      userProfileHref({
        id: peerUserId,
        firstName: peerFirstName,
        lastName: peerLastName,
        username: peerUsername,
        avatarUrl: peerInfo?.avatarUrl || paramAvatar || null,
        online: peerPresence?.online,
        lastSeenAt: peerPresence?.lastSeenAt,
        conversationId,
      }) as any
    );
  }, [
    conversationId,
    paramAvatar,
    peerFirstName,
    peerInfo?.avatarUrl,
    peerLastName,
    peerPresence?.lastSeenAt,
    peerPresence?.online,
    peerUserId,
    peerUsername,
  ]);

  const palette = useMemo(
    () =>
      selectedChatTheme
        ? buildChatPalette(selectedChatTheme.config, theme)
        : defaultChatPalette(theme),
    [selectedChatTheme, theme]
  );

  const presenceLabel = useMemo(() => {
    if (connectionState === "connecting") {
      return "Connecting";
    }
    if (connectionState === "reconnecting") {
      return "Reconnecting";
    }
    if (!peerPresence) {
      return "Connecting";
    }
    if (peerPresence.online) {
      return "Online";
    }
    return formatLastSeen(peerPresence.lastSeenAt);
  }, [connectionState, peerPresence]);

  // Fade from the wallpaper's background colour to a fully transparent version
  // of it. Using an explicit alpha avoids the gray tint some Android devices
  // render for the "transparent" keyword.
  const transparentBackground = withAlpha(palette.background, 0);

  const handleAppBarLayout = useCallback((event: LayoutChangeEvent) => {
    setAppBarHeight(event.nativeEvent.layout.height);
  }, []);

  // Insert a date chip whenever the calendar day changes so long histories stay
  // readable at a glance.
  const listRows = useMemo<ChatListRow[]>(() => {
    const rows: ChatListRow[] = [];
    let previousDay: number | null = null;

    for (const message of messages) {
      const day = dayNumber(new Date(message.createdAt));
      if (day !== previousDay) {
        rows.push({
          type: "date",
          key: `date-${message.id}`,
          label: formatDateChip(message.createdAt),
        });
        previousDay = day;
      }
      rows.push({ type: "message", key: message.id, message });
    }

    return rows.reverse();
  }, [messages]);
  const messageById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages]
  );
  const latestMessageId = messages[messages.length - 1]?.id ?? null;

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    setError(null);

    // Show the last 30 days from the device immediately, then reconcile with
    // the server. This keeps chat opens instant even on a slow connection.
    let hasCachedMessages = false;
    const cached = await loadCachedMessages(conversationId);
    if (cached.length > 0) {
      hasCachedMessages = true;
      setMessages(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const page = await getMessages(conversationId);
      setMessages((previous) => mergeMessages(previous, page.messages));
      void cacheMessages(conversationId, page.messages);

      // The first page may only cover a few hours in busy chats. Walk older
      // pages in the background until the 30-day window is covered. Skip the
      // walk when the local cache already reaches past the cutoff.
      const cutoff = Date.now() - MESSAGE_CACHE_TTL_MS;
      const cacheCoversWindow =
        cached.length > 0 && cached[0].createdAt <= cutoff;
      if (!cacheCoversWindow) {
        void (async () => {
          let cursor = page.nextCursor;
          let oldest = page.messages[0]?.createdAt;
          let fetchedPages = 0;
          while (
            cursor &&
            oldest !== undefined &&
            oldest > cutoff &&
            fetchedPages < MESSAGE_CACHE_MAX_BACKFILL_PAGES
          ) {
            const older = await getMessages(conversationId, 100, cursor);
            if (older.messages.length === 0) break;
            setMessages((previous) => mergeMessages(previous, older.messages));
            void cacheMessages(conversationId, older.messages);
            oldest = older.messages[0]?.createdAt;
            cursor = older.nextCursor;
            fetchedPages += 1;
          }
        })();
      }
    } catch (e) {
      // Keep showing cached history when the refresh fails; only surface the
      // error when there is nothing to display.
      if (!hasCachedMessages) setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId) return;
    void dismissPresentedNotificationsForConversation(conversationId);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void dismissPresentedNotificationsForConversation(conversationId);
      }
    });
    return () => subscription.remove();
  }, [conversationId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // A new conversation starts fresh: treat the initial view as "at the bottom"
  // because the inverted list opens on the newest message.
  useEffect(() => {
    isNearBottomRef.current = true;
    setIsNearBottom(true);
    setNewMessageCount(0);
    setHighlightedMessageId(null);
    lastRenderedMessageIdRef.current = null;
    initialReadMarkedRef.current = false;
    setPeerLastReadAt(null);
    setMuted(false);
    setSelectedMessage(null);
    setEditingMessage(null);
    setReplyingTo(null);
    setDraft("");
    reactionSeqRef.current.clear();
    return () => {
      if (markReadTimerRef.current) {
        clearTimeout(markReadTimerRef.current);
        markReadTimerRef.current = null;
      }
      if (jumpRetryTimerRef.current) {
        clearTimeout(jumpRetryTimerRef.current);
        jumpRetryTimerRef.current = null;
      }
    };
  }, [conversationId]);

  // Resolve the other participant (also covers chats opened from a push,
  // where the route only has the conversation id). Re-fetch when the app comes
  // back to the foreground so read receipts that arrived while the realtime
  // connection was suspended still turn "sent" into "seen".
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;

    const refresh = async () => {
      const conversation = await getConversation(conversationId);
      if (cancelled || !conversation) return;
      setPeerInfo(conversation.participant);
      setPeerLastReadAt((previous) => {
        const next = conversation.peerLastReadAt;
        if (next == null) return previous;
        return previous === null ? next : Math.max(previous, next);
      });
      setMuted(conversation.muted ?? false);
      const nextPresence = {
        online: conversation.participant.online ?? false,
        lastSeenAt: conversation.participant.lastSeenAt ?? null,
      };
      setPeerPresence((previous) =>
        previous &&
        previous.online === nextPresence.online &&
        previous.lastSeenAt === nextPresence.lastSeenAt
          ? previous
          : nextPresence
      );
    };

    // Fill the app bar from the cached chat list immediately for routes that
    // only carry a conversation id (push notifications, deep links), then
    // reconcile with the server.
    void (async () => {
      if (user?.id) {
        const cached = await loadCachedConversations(user.id);
        if (cancelled) return;
        const match = cached.find((item) => item.id === conversationId);
        if (match) {
          setPeerInfo((previous) => previous ?? match.participant);
        }
      }
      if (!cancelled) await refresh();
    })();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [conversationId, user?.id]);

  useEffect(() => {
    peerUserIdRef.current = peerUserId;
  }, [peerUserId]);

  useEffect(() => {
    currentUserIdRef.current = user?.id;
  }, [user?.id]);

  // Global presence polling keeps "online" / "last online" accurate even when
  // the other user is not connected to this chat's socket.
  useEffect(() => {
    if (!peerUserId) return;
    let cancelled = false;
    let inFlight: Promise<void> | null = null;

    const refresh = (): Promise<void> => {
      if (inFlight) return inFlight;
      const request = (async () => {
        const presence = await getPresence([peerUserId]);
        if (cancelled) return;
        const next = presence[peerUserId] ?? EMPTY_PRESENCE;
        setPeerPresence((previous) =>
          previous &&
          previous.online === next.online &&
          previous.lastSeenAt === next.lastSeenAt
            ? previous
            : next
        );
      })().finally(() => {
        if (inFlight === request) inFlight = null;
      });
      inFlight = request;
      return request;
    };

    refreshPeerPresenceRef.current = () => {
      void refresh();
    };
    void refresh();
    const interval = setInterval(() => {
      // A 20s request timeout can outlive this 15s interval; skip the tick
      // while a request is already running or the app is backgrounded.
      if (AppState.currentState === "active") void refresh();
    }, 15_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      subscription.remove();
      refreshPeerPresenceRef.current = null;
    };
  }, [peerUserId]);

  useEffect(() => {
    void hydrateChatTheme();
  }, [hydrateChatTheme]);

  // Device-local chat preferences (nicknames) are keyed by user id.
  useEffect(() => {
    if (user?.id) void hydrateChatPrefs(user.id);
  }, [user?.id, hydrateChatPrefs]);

  const scrollToBottom = useCallback((animated: boolean) => {
    isNearBottomRef.current = true;
    setIsNearBottom(true);
    setNewMessageCount(0);
    requestAnimationFrame(() => {
      // Inverted list: offset 0 is the newest message.
      flatListRef.current?.scrollToOffset({ offset: 0, animated });
    });
  }, []);

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
  }, []);

  useEffect(() => {
    visibleMessagesHandlerRef.current = (items) => {
      if (!conversationId || !user?.id) return;
      for (const token of items) {
        if (!token.isViewable) continue;
        const row = token.item as ChatListRow;
        if (
          row.type !== "message" ||
          row.message.senderId === user.id ||
          !row.message.attachment ||
          row.message.deletedAt != null
        ) {
          continue;
        }

        const message = row.message;
        const attachment = message.attachment;
        if (!attachment || attachment.deleted === true) continue;
        if (imageTasksRef.current.has(attachment.id)) continue;
        imageTasksRef.current.add(attachment.id);
        setFailedImageIds((current) => {
          if (!current.has(attachment.id)) return current;
          const next = new Set(current);
          next.delete(attachment.id);
          return next;
        });

        void (async () => {
          try {
            const localUri =
              attachment.localUri &&
              chatImageLocalFileExists(attachment.localUri)
                ? attachment.localUri
                : await downloadChatImage(conversationId, attachment.id);
            let savedAttachment: ChatAttachment = {
              ...attachment,
              localUri,
              unavailable: false,
            };
            let savedMessage: ChatMessage = {
              ...message,
              attachment: savedAttachment,
            };
            setMessages((current) => upsertMessage(current, savedMessage));
            void cacheMessages(conversationId, [savedMessage]);

            if (!savedAttachment.savedToGallery) {
              const savedToGallery = await saveChatImageToGallery(localUri);
              if (savedToGallery) {
                savedAttachment = { ...savedAttachment, savedToGallery: true };
                savedMessage = { ...message, attachment: savedAttachment };
                setMessages((current) => upsertMessage(current, savedMessage));
                void cacheMessages(conversationId, [savedMessage]);
              } else {
                showToast("Could not save this image to Pinglet Images");
              }
            }

            // The local copy is what keeps the photo visible, so the R2 object
            // can be dropped even when the gallery permission was denied.
            const seen = await markChatImageSeen(conversationId, attachment.id);
            if (!seen) {
              showToast("Image saved, but could not update its seen status");
              return;
            }

            savedAttachment = {
              ...savedAttachment,
              deleted: true,
              unavailable: false,
            };
            savedMessage = { ...message, attachment: savedAttachment };
            setMessages((current) => upsertMessage(current, savedMessage));
            void cacheMessages(conversationId, [savedMessage]);
          } catch (error) {
            console.warn("Could not save received chat image", error);
            setFailedImageIds((current) => {
              const next = new Set(current);
              next.add(attachment.id);
              return next;
            });
          } finally {
            imageTasksRef.current.delete(attachment.id);
          }
        })();
      }
    };
  }, [conversationId, showToast, user?.id]);

  const currentUserId = user?.id;
  const pickAndSendImages = useCallback(async () => {
    if (!conversationId || uploadingImages || imagePickerOpenRef.current) return;
    imagePickerOpenRef.current = true;
    setUploadingImages(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 1,
      });
      if (result.canceled || result.assets.length === 0) return;

      const selected = result.assets.slice(0, 10);
      const replyTarget = replyingTo;
      let sentCount = 0;
      let failedCount = 0;

      for (const [index, asset] of selected.entries()) {
        showToast(`Sending photo ${index + 1} of ${selected.length}`);
        const clientMessageId = `cm-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
        // Show the picked photo straight away; compression and upload can take
        // a moment on a slow connection.
        let optimistic: ChatMessage = {
          id: `optimistic-${clientMessageId}`,
          senderId: currentUserId ?? currentUserIdRef.current ?? "",
          clientMessageId,
          text: "",
          createdAt: Date.now(),
          attachment: {
            id: `local-${clientMessageId}`,
            mimeType: "image/jpeg",
            width: asset.width,
            height: asset.height,
            sizeBytes: asset.fileSize ?? 0,
            localUri: asset.uri,
          },
        };
        setMessages((current) => upsertMessage(current, optimistic));
        isNearBottomRef.current = true;
        setIsNearBottom(true);
        setNewMessageCount(0);

        try {
          const compressed = await compressChatImage(
            asset.uri,
            asset.width,
            asset.height
          );
          const blurHash = await generateImageBlurhash(compressed.uri);
          optimistic = {
            ...optimistic,
            attachment: {
              ...optimistic.attachment!,
              width: compressed.width,
              height: compressed.height,
              localUri: compressed.uri,
              blurHash,
            },
          };
          setMessages((current) => upsertMessage(current, optimistic));

          const attachment = await uploadChatImage(conversationId, {
            ...compressed,
            blurHash,
          });
          if (!attachment) throw new Error("Chat image upload failed");

          // Keep a durable copy on this device. The R2 object is deleted once
          // the recipient sees the photo, so this is the only copy left here.
          let localUri = compressed.uri;
          try {
            localUri = await persistSentChatImage(compressed.uri, attachment.id);
          } catch (copyError) {
            console.warn("Could not keep a local copy of the sent image", copyError);
          }
          optimistic = {
            ...optimistic,
            attachment: { ...attachment, localUri },
          };
          setMessages((current) => upsertMessage(current, optimistic));

          const saved = await sendChatMessage(conversationId, {
            clientMessageId,
            attachmentId: attachment.id,
            ...(index === 0 && replyTarget
              ? { replyToMessageId: replyTarget.id }
              : {}),
          });
          if (!saved) {
            setMessages((current) =>
              current.filter((message) => message.clientMessageId !== clientMessageId)
            );
            failedCount += 1;
            continue;
          }

          if (index === 0 && replyTarget) {
            setReplyingTo((current) =>
              current?.id === replyTarget.id ? null : current
            );
          }

          const messageWithLocalImage = mergeLocalAttachment(optimistic, saved);
          setMessages((current) => upsertMessage(current, messageWithLocalImage));
          void cacheMessages(conversationId, [messageWithLocalImage]);
          sentCount += 1;
        } catch (error) {
          setMessages((current) =>
            current.filter((message) => message.clientMessageId !== clientMessageId)
          );
          console.warn("Could not send selected chat image", error);
          failedCount += 1;
        }
      }

      showToast(
        failedCount === 0
          ? `Sent ${sentCount} photo${sentCount === 1 ? "" : "s"}`
          : `Sent ${sentCount}; ${failedCount} photo${failedCount === 1 ? "" : "s"} failed`
      );
    } catch (error) {
      console.warn("Could not open photo library", error);
      Alert.alert("Could not select photos", "Please try again.");
    } finally {
      imagePickerOpenRef.current = false;
      setUploadingImages(false);
    }
  }, [conversationId, currentUserId, replyingTo, showToast, uploadingImages]);

  /**
   * Jump to the message a reply quotes, then blink it twice so the user can
   * see the context. The list is inverted, so the row index comes straight
   * from the rendered data array.
   */
  const jumpToMessage = useCallback(
    (messageId: string) => {
      const index = listRows.findIndex(
        (row) => row.type === "message" && row.message.id === messageId
      );
      if (index < 0) {
        showToast("That message isn't loaded in this chat");
        return;
      }

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setHighlightedMessageId(messageId);
      // Restart the blink when the same reply is tapped again.
      setHighlightNonce((nonce) => nonce + 1);

      // Leaving the newest message means the jump-to-latest pill should be
      // available; index 0 is already the bottom of the inverted list.
      if (index > 0) {
        isNearBottomRef.current = false;
        setIsNearBottom(false);
      }

      requestAnimationFrame(() => {
        flatListRef.current?.scrollToIndex({
          index,
          viewPosition: 0.45,
          animated: true,
        });
      });
    },
    [listRows, showToast]
  );

  // Blink the highlighted bubble twice by fading its opacity, then drop the
  // highlight. Running in an effect means the bubble is already mounted.
  useEffect(() => {
    if (!highlightedMessageId) return;
    highlightOpacity.setValue(1);
    const blink = Animated.sequence([
      Animated.timing(highlightOpacity, {
        toValue: 0.3,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(highlightOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(highlightOpacity, {
        toValue: 0.3,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(highlightOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]);
    blink.start();
    const timer = setTimeout(() => setHighlightedMessageId(null), 1500);
    return () => {
      blink.stop();
      clearTimeout(timer);
    };
  }, [highlightedMessageId, highlightNonce, highlightOpacity]);

  const handleScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      // Rows have variable heights and are measured lazily. Jump close to the
      // target using the average height, then retry once it has rendered.
      const offset = Math.max(0, info.averageItemLength * info.index);
      flatListRef.current?.scrollToOffset({ offset, animated: true });
      if (jumpRetryTimerRef.current) clearTimeout(jumpRetryTimerRef.current);
      jumpRetryTimerRef.current = setTimeout(() => {
        jumpRetryTimerRef.current = null;
        flatListRef.current?.scrollToIndex({
          index: info.index,
          viewPosition: 0.45,
          animated: true,
        });
      }, 250);
    },
    []
  );

  const handleComposerLayout = useCallback((event: LayoutChangeEvent) => {
    setComposerHeight(event.nativeEvent.layout.height);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, 1600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const previousMessageId = lastRenderedMessageIdRef.current;
    lastRenderedMessageIdRef.current = latestMessageId;
    if (
      !latestMessageId ||
      previousMessageId === latestMessageId ||
      !isNearBottomRef.current
    ) {
      return;
    }
    scrollToBottom(true);
  }, [latestMessageId, scrollToBottom]);

  // Keep the newest message visible when the keyboard resizes the list, but
  // only if the user was already reading the latest messages. Scrolling up to
  // read history should not be interrupted by the keyboard opening.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      if (isNearBottomRef.current) {
        scrollToBottom(true);
      }
    });
    return () => sub.remove();
  }, [scrollToBottom]);

  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = event.nativeEvent;
      // Inverted list: offset 0 is the bottom (newest message).
      const near = contentOffset.y < 120;
      if (near === isNearBottomRef.current) return;
      isNearBottomRef.current = near;
      setIsNearBottom(near);
      // Reaching the latest messages clears the "N new messages" badge.
      if (near) setNewMessageCount(0);
    },
    []
  );

  // Clear this user's unread badge shortly after the latest message is on
  // screen. The small delay coalesces bursts of messages into one request.
  const markRead = useCallback(() => {
    if (!conversationId) return;
    if (markReadTimerRef.current) return;
    markReadTimerRef.current = setTimeout(() => {
      markReadTimerRef.current = null;
      void markConversationRead(conversationId).then((markedRead) => {
        if (markedRead) void refreshChatBadgeCount();
      });
      const userId = currentUserIdRef.current;
      if (userId) void markCachedConversationRead(userId, conversationId);
    }, 400);
  }, [conversationId]);

  // The inverted list is already pinned to the newest message when it mounts,
  // so the conversation can be marked read as soon as the first page exists.
  useEffect(() => {
    if (initialReadMarkedRef.current || messages.length === 0) return;
    initialReadMarkedRef.current = true;
    markRead();
  }, [messages.length, markRead]);

  const handleListContentSizeChange = useCallback(() => {
    // No initial jump is needed: an inverted list starts at the newest
    // message. Re-pin only if the user is already reading the latest messages
    // (for example when an older page or an image changes the content size).
    if (isNearBottomRef.current) scrollToBottom(false);
  }, [scrollToBottom]);

  /** Tell the peer we started/stopped typing. */
  const sendTypingState = useCallback((isTyping: boolean) => {
    const now = Date.now();
    if (isTyping) {
      // Refresh the peer's short-lived indicator while typing continues, but
      // avoid sending on every keystroke.
      if (typingSentRef.current && now - typingLastSentAtRef.current < 2000) {
        return;
      }
    } else if (!typingSentRef.current) {
      return;
    }

    if (transportRef.current === "ably") {
      const channel = typingChannelRef.current;
      const userId = currentUserIdRef.current;
      if (!channel || !userId) return;
      void channel
        .publish("typing", { userId, isTyping })
        .catch(() => {
          // Typing is best-effort; the peer also clears it on a timeout.
        });
    } else if (transportRef.current === "ws") {
      const socket = socketRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "typing", isTyping }));
    } else {
      return;
    }

    typingSentRef.current = isTyping;
    typingLastSentAtRef.current = now;
  }, []);

  const stopTyping = useCallback(() => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    sendTypingState(false);
  }, [sendTypingState]);

  const handleDraftChange = useCallback(
    (text: string) => {
      setDraft(text);
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }

      if (!text.trim()) {
        sendTypingState(false);
        return;
      }

      sendTypingState(true);
      // If the user pauses (or sends and the message is queued), stop the
      // indicator shortly after the last keystroke. The peer also clears it on
      // a timeout in case a stop event is lost.
      typingStopTimerRef.current = setTimeout(() => {
        typingStopTimerRef.current = null;
        sendTypingState(false);
      }, 2500);
    },
    [sendTypingState]
  );

  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (peerTypingTimerRef.current) {
        clearTimeout(peerTypingTimerRef.current);
        peerTypingTimerRef.current = null;
      }
    };
  }, []);

  // Realtime transport. Messages are always sent over HTTP so they are
  // persisted even when the realtime link is down; Ably fans them out to the
  // other participant. If the backend has no Ably key (or the token request
  // fails), the screen falls back to the legacy Durable Object WebSocket so
  // existing deployments keep working during the migration.
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    let attempt = 0;

    const handleReadReceipt = (receipt: {
      userId?: unknown;
      lastReadAt?: unknown;
    }) => {
      const senderId = receipt.userId;
      const lastReadAt = receipt.lastReadAt;
      if (
        typeof senderId !== "string" ||
        senderId === currentUserIdRef.current ||
        typeof lastReadAt !== "number" ||
        !Number.isFinite(lastReadAt)
      ) {
        return;
      }
      // Once the peer is resolved, only their receipts count. Before it is
      // known (for example the receipt arrives during the first fetch) accept
      // any non-self sender on this private one-to-one channel.
      const peerId = peerUserIdRef.current;
      if (peerId && senderId !== peerId) return;
      setPeerLastReadAt((previous) =>
        previous === null ? lastReadAt : Math.max(previous, lastReadAt)
      );
    };

    const handleIncomingMessage = (incoming: ChatMessage) => {
      if (
        !incoming ||
        typeof incoming.id !== "string" ||
        typeof incoming.senderId !== "string" ||
        typeof incoming.clientMessageId !== "string" ||
        typeof incoming.text !== "string" ||
        typeof incoming.createdAt !== "number"
      ) {
        return;
      }

      if (incoming.senderId !== currentUserIdRef.current) {
        // A message from the peer means they are done typing.
        if (peerTypingTimerRef.current) {
          clearTimeout(peerTypingTimerRef.current);
          peerTypingTimerRef.current = null;
        }
        setPeerTyping(false);

        // While reading older messages, count what arrived so the floating
        // button can offer to jump to it.
        if (!isNearBottomRef.current) {
          setNewMessageCount((count) => count + 1);
        }
      }

      setMessages((previous) => upsertMessage(previous, incoming));
      void cacheMessages(conversationId, [incoming]);

      // If the newest message is already visible, the user has effectively
      // read it. When they are scrolled up, keep the unread badge instead.
      if (
        incoming.senderId !== currentUserIdRef.current &&
        isNearBottomRef.current &&
        AppState.currentState === "active"
      ) {
        markRead();
      }
    };

    const handleMessageMutation = (incoming: ChatMessage) => {
      if (
        !incoming ||
        typeof incoming.id !== "string" ||
        typeof incoming.senderId !== "string" ||
        typeof incoming.text !== "string" ||
        typeof incoming.createdAt !== "number"
      ) {
        return;
      }

      // Only reconcile a mutation for a message that is already loaded; an edit
      // for an older page should arrive with that page instead.
      setMessages((previous) => {
        if (!previous.some((message) => message.id === incoming.id)) {
          return previous;
        }
        return upsertMessage(previous, incoming);
      });
      void cacheMessages(conversationId, [incoming]);

      if (incoming.deletedAt != null) {
        setEditingMessage((current) =>
          current?.id === incoming.id ? null : current
        );
      }

      // Keep the reply banner in sync if the quoted message is edited, and
      // drop it if that message is deleted for everyone.
      setReplyingTo((current) => {
        if (current?.id !== incoming.id) return current;
        return incoming.deletedAt != null ? null : incoming;
      });
    };

    const handleReactionUpdate = (payload: {
      messageId?: unknown;
      reactions?: unknown;
    }) => {
      if (
        !payload ||
        typeof payload.messageId !== "string" ||
        !Array.isArray(payload.reactions)
      ) {
        return;
      }
      const messageId = payload.messageId;
      const reactions = payload.reactions as ChatReaction[];

      setMessages((previous) => {
        const target = previous.find((message) => message.id === messageId);
        if (!target) return previous;
        void cacheMessages(conversationId, [{ ...target, reactions }]);
        return previous.map((message) =>
          message.id === messageId ? { ...message, reactions } : message
        );
      });
    };

    const handleTyping = (senderId: string | undefined, isTyping: boolean) => {
      const peerId = peerUserIdRef.current;
      if (
        !senderId ||
        senderId === currentUserIdRef.current ||
        (peerId && senderId !== peerId)
      ) {
        return;
      }

      if (peerTypingTimerRef.current) {
        clearTimeout(peerTypingTimerRef.current);
        peerTypingTimerRef.current = null;
      }

      setPeerTyping(isTyping);
      if (isTyping) {
        // Safety net for a lost "stopped typing" event.
        peerTypingTimerRef.current = setTimeout(() => {
          peerTypingTimerRef.current = null;
          setPeerTyping(false);
        }, 5000);
      }
    };

    const startWebSocket = async () => {
      if (cancelled) return;
      const token = await getAccessToken();
      if (!token || cancelled) return;

      transportRef.current = "ws";
      setConnectionState(attempt === 0 ? "connecting" : "reconnecting");
      const socket = createWebSocket(conversationId, token);
      socketRef.current = socket;

      socket.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setConnectionState("open");
        // A new socket has not seen our typing state yet.
        typingSentRef.current = false;
        typingLastSentAtRef.current = 0;
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string);

          // The room's socket presence is an immediate signal (the global
          // heartbeat may lag by a few seconds). Offline events trigger a
          // presence refresh because the user may still be online elsewhere.
          if (data?.type === "presence") {
            const peerId = peerUserIdRef.current;
            if (!peerId) return;
            if (Array.isArray(data.onlineUserIds)) {
              // This list only covers users connected to this chat's socket,
              // so absence does not mean offline globally. Presence polling is
              // authoritative for "offline".
              if (data.onlineUserIds.includes(peerId)) {
                setPeerPresence((previous) => ({
                  online: true,
                  lastSeenAt: previous?.lastSeenAt ?? null,
                }));
              }
            } else if (data.userId === peerId) {
              if (data.status === "online") {
                setPeerPresence((previous) => ({
                  online: true,
                  lastSeenAt: previous?.lastSeenAt ?? null,
                }));
              } else if (data.status === "offline") {
                refreshPeerPresenceRef.current?.();
              }
            }
            return;
          }

          if (data?.type === "typing") {
            handleTyping(
              typeof data.userId === "string" ? data.userId : undefined,
              data.isTyping === true
            );
            return;
          }

          if (data?.type === "read") {
            handleReadReceipt(data);
            return;
          }

          if (
            (data?.type === "message_updated" ||
              data?.type === "message_deleted") &&
            data?.message
          ) {
            handleMessageMutation(data.message as ChatMessage);
            return;
          }

          if (data?.type === "message_reactions") {
            handleReactionUpdate(data);
            return;
          }

          if (data?.type === "message" && data?.message) {
            handleIncomingMessage(data.message as ChatMessage);
          }
        } catch {
          // ignore malformed events
        }
      };

      socket.onerror = () => {
        // onclose schedules the reconnect.
      };

      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        typingSentRef.current = false;
        typingLastSentAtRef.current = 0;
        if (cancelled || transportRef.current !== "ws") return;
        setPeerTyping(false);
        setConnectionState("reconnecting");
        const delay = Math.min(1000 * 2 ** attempt, 10_000);
        attempt += 1;
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          void startWebSocket();
        }, delay);
      };
    };

    const startAbly = async (initialToken: string) => {
      if (cancelled) return;

      transportRef.current = "ably";
      setConnectionState("connecting");
      const client = createChatAblyClient(conversationId, initialToken);
      ablyClientRef.current = client;

      client.connection.on((stateChange) => {
        if (cancelled || transportRef.current !== "ably") return;
        switch (stateChange.current) {
          case "connected":
            setConnectionState("open");
            typingSentRef.current = false;
            typingLastSentAtRef.current = 0;
            break;
          case "connecting":
            setConnectionState((current) =>
              current === "open" ? current : "connecting"
            );
            break;
          case "disconnected":
          case "suspended":
          case "closed":
          case "failed":
            setConnectionState("reconnecting");
            break;
          default:
            break;
        }
      });

      const messageChannel = client.channels.get(chatChannelName(conversationId));
      const typingChannel = client.channels.get(typingChannelName(conversationId));
      typingChannelRef.current = typingChannel;

      try {
        // Subscribe to all three streams in parallel so the realtime transport
        // is ready in one round-trip instead of three.
        await Promise.all([
          messageChannel.subscribe("message", (message) => {
            handleIncomingMessage(message.data as ChatMessage);
          }),
          messageChannel.subscribe("message_updated", (message) => {
            handleMessageMutation(message.data as ChatMessage);
          }),
          messageChannel.subscribe("message_deleted", (message) => {
            handleMessageMutation(message.data as ChatMessage);
          }),
          messageChannel.subscribe("message_reactions", (message) => {
            handleReactionUpdate(
              message.data as { messageId?: unknown; reactions?: unknown }
            );
          }),
          messageChannel.subscribe("read", (message) => {
            const receipt = message.data as
              | { userId?: unknown; lastReadAt?: unknown }
              | undefined;
            if (receipt) handleReadReceipt(receipt);
          }),
          typingChannel.subscribe("typing", (message) => {
            const data = message.data as
              | { userId?: unknown; isTyping?: unknown }
              | undefined;
            // Prefer Ably's authenticated client id over the payload, which the
            // publisher could otherwise forge.
            handleTyping(
              message.clientId ??
                (typeof data?.userId === "string" ? data.userId : undefined),
              data?.isTyping === true
            );
          }),
        ]);
      } catch (error) {
        if (cancelled) return;
        console.warn("Could not subscribe to Ably chat channels", error);
        // Ably is unavailable: keep the chat usable on the old socket.
        transportRef.current = null;
        typingChannelRef.current = null;
        client.close();
        if (ablyClientRef.current === client) ablyClientRef.current = null;
        void startWebSocket();
      }
    };

    void (async () => {
      const token = await consumeAblyToken(conversationId);
      if (cancelled) return;
      if (token) {
        await startAbly(token);
      } else {
        void startWebSocket();
      }
    })();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (peerTypingTimerRef.current) {
        clearTimeout(peerTypingTimerRef.current);
        peerTypingTimerRef.current = null;
      }

      const socket = socketRef.current;
      if (
        socket &&
        socket.readyState === WebSocket.OPEN &&
        typingSentRef.current
      ) {
        // Best effort: clear the peer's bubble immediately on leaving.
        socket.send(JSON.stringify({ type: "typing", isTyping: false }));
      }
      socketRef.current = null;
      socket?.close();

      const typingChannel = typingChannelRef.current;
      if (typingChannel && typingSentRef.current && currentUserIdRef.current) {
        void typingChannel
          .publish("typing", {
            userId: currentUserIdRef.current,
            isTyping: false,
          })
          .catch(() => {});
      }
      typingChannelRef.current = null;
      typingSentRef.current = false;

      const client = ablyClientRef.current;
      ablyClientRef.current = null;
      client?.close();
      transportRef.current = null;
    };
  }, [conversationId, markRead]);

  const openMessageActions = useCallback((message: ChatMessage) => {
    // The optimistic row has no server id yet, so it cannot be edited/deleted.
    if (message.id.startsWith("optimistic-")) return;
    setSelectedMessage(message);
  }, []);

  const copySelectedMessage = async () => {
    const message = selectedMessage;
    if (!message) return;
    setSelectedMessage(null);
    try {
      await Clipboard.setStringAsync(message.text);
      showToast("Copied to clipboard");
    } catch {
      Alert.alert("Could not copy", "The message could not be copied.");
    }
  };

  const startEditingSelectedMessage = () => {
    const message = selectedMessage;
    if (!message) return;
    setSelectedMessage(null);
    if (message.deletedAt != null || message.senderId !== user?.id) return;
    setReplyingTo(null);
    setEditingMessage(message);
    setDraft(message.text);
  };

  const cancelEditing = () => {
    setEditingMessage(null);
    setDraft("");
  };

  const startReply = useCallback((message: ChatMessage) => {
    if (message.deletedAt != null || message.id.startsWith("optimistic-")) {
      return;
    }
    setEditingMessage(null);
    setReplyingTo(message);
    setFocusSignal((current) => current + 1);
  }, []);

  const cancelReply = useCallback(() => {
    setReplyingTo(null);
  }, []);

  // The full-screen image viewer can hand a photo back to the chat composer
  // as a reply target. The chat screen stays mounted beneath the modal, so a
  // small module-level handler is all that is needed.
  useEffect(() => {
    return setImageViewerReplyHandler((messageId) => {
      const target = messagesRef.current.find(
        (message) => message.id === messageId && message.deletedAt == null
      );
      if (target) startReply(target);
    });
  }, [startReply]);

  /**
   * Toggle one emoji reaction with an optimistic pill update. The server's
   * full reaction summary replaces the optimistic copy once it responds.
   */
  const toggleReaction = useCallback(
    (message: ChatMessage, emoji: string) => {
      if (
        !conversationId ||
        message.deletedAt != null ||
        message.id.startsWith("optimistic-")
      ) {
        return;
      }
      const userId = currentUserIdRef.current;
      if (!userId) return;

      void Haptics.selectionAsync();

      const current = message.reactions ?? [];
      const existing = current.find((reaction) => reaction.emoji === emoji);
      const nextReactions: ChatReaction[] = existing
        ? existing.userIds.includes(userId)
          ? existing.userIds.length > 1
            ? current.map((reaction) =>
                reaction.emoji === emoji
                  ? {
                      ...reaction,
                      userIds: reaction.userIds.filter((id) => id !== userId),
                    }
                  : reaction
              )
            : current.filter((reaction) => reaction.emoji !== emoji)
          : current.map((reaction) =>
              reaction.emoji === emoji
                ? { ...reaction, userIds: [...reaction.userIds, userId] }
                : reaction
            )
        : [...current, { emoji, userIds: [userId] }];

      const optimistic: ChatMessage = { ...message, reactions: nextReactions };
      setMessages((previous) => upsertMessage(previous, optimistic));
      void cacheMessages(conversationId, [optimistic]);

      const seq = (reactionSeqRef.current.get(message.id) ?? 0) + 1;
      reactionSeqRef.current.set(message.id, seq);
      const isLatest = () => reactionSeqRef.current.get(message.id) === seq;

      void toggleMessageReaction(conversationId, message.id, emoji).then(
        (saved) => {
          if (!isLatest()) return;
          if (!saved) {
            // Restore the state from before the tap if the request failed.
            setMessages((previous) => upsertMessage(previous, message));
            void cacheMessages(conversationId, [message]);
            return;
          }
          const settled: ChatMessage = { ...message, reactions: saved };
          setMessages((previous) => upsertMessage(previous, settled));
          void cacheMessages(conversationId, [settled]);
        }
      );
    },
    [conversationId]
  );

  const deleteForEveryone = (message: ChatMessage) => {
    if (!conversationId) return;
    setSelectedMessage(null);
    Alert.alert(
      "Delete for everyone",
      "This message will be replaced with “This message was deleted” for both people.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            const previous = message;
            const tombstone: ChatMessage = {
              ...message,
              text: "This message was deleted",
              deletedAt: Date.now(),
            };
            setMessages((current) => upsertMessage(current, tombstone));
            void cacheMessages(conversationId, [tombstone]);
            if (editingMessage?.id === message.id) cancelEditing();
            if (replyingTo?.id === message.id) setReplyingTo(null);

            void deleteChatMessage(conversationId, message.id, "everyone").then(
              async (deleted) => {
                if (deleted) {
                  showToast("Deleted for everyone");
                  return;
                }
                setMessages((current) => upsertMessage(current, previous));
                await cacheMessages(conversationId, [previous]);
                Alert.alert(
                  "Could not delete message",
                  "Check your connection and try again."
                );
              }
            );
          },
        },
      ]
    );
  };

  const deleteForMe = (message: ChatMessage) => {
    if (!conversationId) return;
    setSelectedMessage(null);
    setMessages((current) => current.filter((item) => item.id !== message.id));
    void removeCachedMessage(conversationId, message.id);
    if (editingMessage?.id === message.id) cancelEditing();
    if (replyingTo?.id === message.id) setReplyingTo(null);

    void deleteChatMessage(conversationId, message.id, "me").then(
      async (deleted) => {
        if (deleted) {
          showToast("Deleted for you");
          return;
        }
        // The hide was not persisted, so put the message back.
        await restoreCachedMessage(conversationId, message.id);
        setMessages((current) => upsertMessage(current, message));
        await cacheMessages(conversationId, [message]);
        Alert.alert(
          "Could not delete message",
          "Check your connection and try again."
        );
      }
    );
  };

  const submitEdit = (text: string) => {
    if (!conversationId || !editingMessage) return;
    const target = editingMessage;
    const optimistic: ChatMessage = {
      ...target,
      text,
      editedAt: Date.now(),
    };

    setDraft("");
    setEditingMessage(null);
    setMessages((current) => upsertMessage(current, optimistic));
    void cacheMessages(conversationId, [optimistic]);

    void editChatMessage(conversationId, target.id, text).then(async (saved) => {
      if (!saved) {
        setMessages((current) => upsertMessage(current, target));
        await cacheMessages(conversationId, [target]);
        Alert.alert(
          "Could not edit message",
          "Check your connection and try again."
        );
        return;
      }
      setMessages((current) => upsertMessage(current, saved));
      await cacheMessages(conversationId, [saved]);
    });
  };

  const send = () => {
    const text = draft.trim();
    if (!text || !conversationId) return;

    if (editingMessage) {
      stopTyping();
      submitEdit(text);
      return;
    }

    stopTyping();

    const replyTarget = replyingTo;
    const clientMessageId = `cm-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const optimistic: ChatMessage = {
      id: `optimistic-${clientMessageId}`,
      senderId: user?.id ?? currentUserIdRef.current ?? "",
      clientMessageId,
      text,
      createdAt: Date.now(),
      replyTo: replyTarget
        ? {
            id: replyTarget.id,
            senderId: replyTarget.senderId,
            text: replyTarget.text,
          }
        : null,
    };

    setDraft("");
    setReplyingTo(null);
    // Sending always brings the conversation back to the newest message.
    isNearBottomRef.current = true;
    setIsNearBottom(true);
    setNewMessageCount(0);
    setMessages((previous) => upsertMessage(previous, optimistic));

    void sendChatMessage(conversationId, {
      clientMessageId,
      text,
      ...(replyTarget && { replyToMessageId: replyTarget.id }),
    }).then((saved) => {
        if (!saved) {
          setMessages((previous) =>
            previous.filter(
              (message) => message.clientMessageId !== clientMessageId
            )
          );
          // Give the text back so it is not lost, but never overwrite a draft
          // the user has already started typing.
          setDraft((current) => (current.trim().length === 0 ? text : current));
          setReplyingTo((current) => current ?? replyTarget);
          Alert.alert(
            "Message not sent",
            "Check your connection and try again."
          );
          return;
        }
        // The Ably echo may already have inserted this message; upsert by id
        // and client id so the optimistic row is replaced cleanly.
        setMessages((previous) => upsertMessage(previous, saved));
        void cacheMessages(conversationId, [saved]);
      }
    );
  };

  const openImageViewer = useCallback(
    (message: ChatMessage, uri: string) => {
      const items: ImageViewerItem[] = [];
      let index = 0;
      for (const candidate of messagesRef.current) {
        const candidateUri = candidate.attachment?.localUri;
        if (
          candidate.deletedAt != null ||
          !candidate.attachment ||
          !candidateUri
        ) {
          continue;
        }
        if (candidate.id === message.id) index = items.length;
        items.push({
          messageId: candidate.id,
          uri: candidateUri,
          blurHash: candidate.attachment.blurHash ?? null,
          width: candidate.attachment.width ?? null,
          height: candidate.attachment.height ?? null,
          sizeBytes: candidate.attachment.sizeBytes ?? null,
          mimeType: candidate.attachment.mimeType ?? null,
          caption: candidate.text?.trim() ?? "",
          senderLabel: candidate.senderId === user?.id ? "You" : displayName,
          createdAt: candidate.createdAt,
        });
      }
      if (!items.some((item) => item.messageId === message.id)) {
        items.splice(Math.min(index, items.length), 0, {
          messageId: message.id,
          uri,
          blurHash: message.attachment?.blurHash ?? null,
          width: message.attachment?.width ?? null,
          height: message.attachment?.height ?? null,
          sizeBytes: message.attachment?.sizeBytes ?? null,
          mimeType: message.attachment?.mimeType ?? null,
          caption: message.text?.trim() ?? "",
          senderLabel: message.senderId === user?.id ? "You" : displayName,
          createdAt: message.createdAt,
        });
      }
      const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setImageViewerGallery({ nonce, items, index });
      router.push({
        pathname: "/image-viewer",
        params: { uri, viewerId: nonce },
      });
    },
    [displayName, user?.id]
  );

  const failedImageIdsKey = useMemo(
    () => [...failedImageIds].sort().join(","),
    [failedImageIds]
  );
  const listExtraData = useMemo(
    () =>
      `${peerLastReadAt ?? ""}:${highlightedMessageId ?? ""}:${failedImageIdsKey}`,
    [peerLastReadAt, highlightedMessageId, failedImageIdsKey]
  );

  const renderItem = useCallback(({ item }: { item: ChatListRow }) => {
    if (item.type === "date") {
      return (
        <View style={styles.dateRow}>
          <View
            style={[
              styles.dateChip,
              { backgroundColor: withAlpha(palette.text, 0.08) },
            ]}
          >
            <Text style={[styles.dateChipText, { color: palette.muted }]}>
              {item.label}
            </Text>
          </View>
        </View>
      );
    }

    const message = item.message;
    const isMine = message.senderId === user?.id;
    const isDeleted = message.deletedAt != null;
    const isPingReply = !isDeleted && message.type === "ping_reply" && Boolean(message.pingId);
    const isOptimistic = message.id.startsWith("optimistic-");
    const bubbleColor = isMine ? palette.myBubble : palette.otherBubble;
    const bubbleText = isMine ? palette.myBubbleText : palette.otherBubbleText;
    const reply = message.replyTo ?? null;
    const liveReply = reply ? messageById.get(reply.id) : undefined;
    const replySenderId = liveReply?.senderId ?? reply?.senderId;
    const replySenderName =
      replySenderId === user?.id ? "You" : displayName;
    const replyText = liveReply
      ? liveReply.deletedAt != null
        ? "This message was deleted"
        : liveReply.text.trim().length > 0
          ? liveReply.text
          : liveReply.attachment
            ? "📷 Photo"
            : liveReply.type === "ping_reply"
              ? "Ping reply"
              : liveReply.text
      : reply?.text ?? "";
    const replyIsDeleted =
      liveReply?.deletedAt != null ||
      (liveReply === undefined && reply?.text === "This message was deleted");
    const deliveryStatus = isMine && !isDeleted
      ? isOptimistic
        ? "Sending"
        : peerLastReadAt !== null && peerLastReadAt >= message.createdAt
          ? "Seen"
          : "Sent"
      : null;
    const isHighlighted = message.id === highlightedMessageId;
    const imageFailed = message.attachment
      ? failedImageIds.has(message.attachment.id)
      : false;
    const imageUri = message.attachment?.localUri ?? null;
    const imageSize = message.attachment
      ? getChatImageSize(message.attachment)
      : null;
    const blurHash = message.attachment?.blurHash ?? null;
    const hasAttachment = !isDeleted && Boolean(message.attachment);
    const hasMediaCaption =
      hasAttachment && !isPingReply && message.text.trim().length > 0;
    // A message made up entirely of emoji is shown big and without a bubble,
    // unless it quotes another message (the quote needs the bubble chrome).
    const emojiOnly =
      !isDeleted && !reply && !hasAttachment && isEmojiOnly(message.text);
    const bubbleRadius = palette.radius + 4;
    const bubbleRadii = {
      borderTopLeftRadius: bubbleRadius,
      borderTopRightRadius: bubbleRadius,
      borderBottomLeftRadius: isMine ? bubbleRadius : 6,
      borderBottomRightRadius: isMine ? 6 : bubbleRadius,
    };
    const imageRadii = hasMediaCaption
      ? {
          borderTopLeftRadius: bubbleRadius,
          borderTopRightRadius: bubbleRadius,
        }
      : bubbleRadii;
    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View
          style={[styles.bubbleColumn, isMine ? styles.bubbleColumnMine : null]}
        >
          <SwipeToReply
            direction={isMine ? "left" : "right"}
            enabled={!isOptimistic && !isDeleted}
            onReply={() => startReply(message)}
            accentColor={palette.accent}
            iconColor={palette.accent}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                // Tapping a reply bubble jumps to the quoted message.
                if (reply) jumpToMessage(reply.id);
              }}
              onLongPress={() => openMessageActions(message)}
              delayLongPress={250}
              disabled={isOptimistic}
              accessibilityRole="button"
              accessibilityLabel={
                reply ? "Message actions, tap to view replied message" : "Message actions"
              }
            >
              <Animated.View
                style={[
                  hasAttachment ? styles.mediaBubble : styles.bubble,
                  hasAttachment ? null : bubbleRadii,
                  emojiOnly
                    ? styles.bubbleEmoji
                    : hasAttachment
                      ? null
                      : { backgroundColor: bubbleColor },
                  isHighlighted ? { opacity: highlightOpacity } : null,
                ]}
              >
                {reply ? (
                  <View
                    style={[
                      styles.replyQuote,
                      hasAttachment ? styles.replyQuoteMedia : null,
                      {
                        backgroundColor: hasAttachment
                          ? bubbleColor
                          : withAlpha(bubbleText, 0.14),
                        borderLeftColor: withAlpha(bubbleText, 0.55),
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.replyQuoteSender,
                        { color: bubbleText },
                      ]}
                    >
                      {replySenderName}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.replyQuoteText,
                        { color: withAlpha(bubbleText, 0.78) },
                        replyIsDeleted && styles.replyQuoteDeleted,
                      ]}
                    >
                      {replyText}
                    </Text>
                  </View>
                ) : null}
                {hasAttachment && message.attachment ? (
                  <View
                    style={[
                      styles.mediaCard,
                      bubbleRadii,
                      hasMediaCaption
                        ? { backgroundColor: bubbleColor }
                        : null,
                    ]}
                  >
                    <View
                      style={[
                        styles.imageMessage,
                        imageRadii,
                        imageFailed || !message.attachment.localUri
                          ? { backgroundColor: withAlpha(bubbleText, 0.1) }
                          : null,
                      ]}
                    >
                      {imageUri && !imageFailed ? (
                        <TouchableOpacity
                          activeOpacity={0.92}
                          onPress={() => openImageViewer(message, imageUri)}
                          onLongPress={() => {
                            if (!isOptimistic) openMessageActions(message);
                          }}
                          delayLongPress={250}
                          accessibilityRole="button"
                          accessibilityLabel="Open image full screen"
                        >
                          <Image
                            source={{ uri: imageUri }}
                            placeholder={
                              blurHash ? { blurhash: blurHash } : undefined
                            }
                            placeholderContentFit="cover"
                            style={imageSize ?? undefined}
                            contentFit="cover"
                            accessibilityLabel="Chat image"
                            onError={() =>
                              setFailedImageIds((current) => {
                                const next = new Set(current);
                                next.add(message.attachment!.id);
                                return next;
                              })
                            }
                          />
                        </TouchableOpacity>
                      ) : !imageFailed && blurHash && imageSize ? (
                        <Image
                          source={{ blurhash: blurHash }}
                          style={imageSize}
                          contentFit="cover"
                          accessibilityLabel="Photo preview"
                        />
                      ) : (
                        <Text
                          style={[
                            styles.imagePlaceholder,
                            { color: bubbleText },
                          ]}
                        >
                          {imageFailed ? "Photo unavailable" : "Loading photo…"}
                        </Text>
                      )}
                    </View>
                    {hasMediaCaption ? (
                      <View style={styles.mediaCaption}>
                        <Text
                          style={[styles.bubbleText, { color: bubbleText }]}
                        >
                          {message.text}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {isPingReply && message.pingId ? (
                  <PingReplyPreview
                    pingId={message.pingId}
                    text={message.text}
                    textColor={bubbleText}
                  />
                ) : null}
                {isDeleted || (!isPingReply && !hasAttachment) ? (
                  <Text
                    style={[
                      styles.bubbleText,
                      {
                        color: isDeleted
                          ? withAlpha(bubbleText, 0.72)
                          : bubbleText,
                      },
                      isDeleted && styles.bubbleTextDeleted,
                      emojiOnly && {
                        fontSize: emojiOnlyFontSize(message.text),
                        lineHeight: emojiOnlyFontSize(message.text) * 1.2,
                      },
                    ]}
                  >
                    {isDeleted ? "This message was deleted" : message.text}
                  </Text>
                ) : null}
                {isHighlighted ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.bubbleHighlight,
                      bubbleRadii,
                      {
                        borderColor: palette.accent,
                        backgroundColor: withAlpha(palette.accent, 0.16),
                      },
                    ]}
                  />
                ) : null}
              </Animated.View>
            </TouchableOpacity>
          </SwipeToReply>
          {!isDeleted && message.reactions && message.reactions.length > 0 ? (
            <View
              style={[
                styles.reactionRow,
                isMine ? styles.reactionRowMine : styles.reactionRowTheirs,
              ]}
            >
              {message.reactions.map((reaction) => {
                const reactedByMe = reaction.userIds.includes(user?.id ?? "");
                return (
                  <TouchableOpacity
                    key={reaction.emoji}
                    activeOpacity={0.7}
                    onPress={() => toggleReaction(message, reaction.emoji)}
                    style={[
                      styles.reactionPill,
                      {
                        backgroundColor: reactedByMe
                          ? withAlpha(palette.accent, 0.18)
                          : withAlpha(palette.text, 0.07),
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`${reaction.emoji} reaction, ${reaction.userIds.length}`}
                  >
                    <Text style={styles.reactionEmoji}>{reaction.emoji}</Text>
                    {reaction.userIds.length > 1 ? (
                      <Text
                        style={[
                          styles.reactionCount,
                          { color: palette.muted },
                        ]}
                      >
                        {reaction.userIds.length}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
          <View
            style={[
              styles.bubbleMeta,
              isMine ? styles.bubbleMetaMine : styles.bubbleMetaTheirs,
            ]}
          >
            <Text style={[styles.bubbleTime, { color: palette.muted }]}>
              {formatMessageTime(message.createdAt)}
            </Text>
            {message.editedAt != null && !isDeleted ? (
              <Text style={[styles.bubbleStatus, { color: palette.muted }]}>
                · edited
              </Text>
            ) : null}
            {deliveryStatus ? (
              <Text style={[styles.bubbleStatus, { color: palette.muted }]}>
                · {deliveryStatus}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  }, [
    user?.id,
    palette,
    messageById,
    displayName,
    peerLastReadAt,
    highlightedMessageId,
    failedImageIds,
    highlightOpacity,
    startReply,
    jumpToMessage,
    openMessageActions,
    openImageViewer,
    toggleReaction,
  ]);

  const keyExtractor = useCallback((item: ChatListRow) => item.key, []);

  const renderEmptyMessages = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, { color: palette.muted }]}>
          No messages yet
        </Text>
      </View>
    ),
    [palette.muted]
  );

  const confirmClear = () => {
    Alert.alert("Clear chat", "Remove all messages from this device?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          setMessages([]);
          if (conversationId) void clearCachedMessages(conversationId);
        },
      },
    ]);
  };

  const toggleMute = async () => {
    if (!conversationId) return;
    const nextMuted = !muted;
    const savedMuted = await setConversationMuted(conversationId, nextMuted);
    if (savedMuted === null) {
      Alert.alert(
        "Could not update notifications",
        "Check your connection and try again."
      );
      return;
    }
    setMuted(savedMuted);
    // Keep the home screen's mute preference in sync with this chat menu toggle.
    if (user?.id && peerUserId) {
      await updateChatPref(user.id, peerUserId, {
        mutedUntil: savedMuted ? MUTE_FOREVER : null,
      });
    }
    setMenuOpen(false);
  };

  const menuItems: ChatMenuItem[] = [
    {
      key: "theme",
      label: "Theme",
      icon: ColorsIcon,
      onPress: () => {
        setMenuOpen(false);
        router.push("/chat-theme");
      },
    },
    {
      key: "mute",
      label: muted ? "Unmute notifications" : "Mute notifications",
      icon: muted ? Notification03Icon : NotificationOff01Icon,
      onPress: () => void toggleMute(),
    },
    {
      key: "clear",
      label: "Clear chat",
      icon: Delete02Icon,
      destructive: true,
      onPress: () => {
        setMenuOpen(false);
        confirmClear();
      },
    },
  ];

  const selectedIsMine = selectedMessage?.senderId === user?.id;
  const selectedIsDeleted = selectedMessage?.deletedAt != null;
  const messageMenuItems: ChatMenuItem[] = [];
  if (selectedMessage) {
    if (!selectedIsDeleted) {
      messageMenuItems.push({
        key: "reply",
        label: "Reply",
        icon: CornerUpLeftIcon,
        onPress: () => {
          setSelectedMessage(null);
          startReply(selectedMessage);
        },
      });
      messageMenuItems.push({
        key: "copy",
        label: "Copy",
        icon: Copy01Icon,
        onPress: () => void copySelectedMessage(),
      });
    }
    if (selectedIsMine && !selectedIsDeleted) {
      messageMenuItems.push(
        {
          key: "edit",
          label: "Edit",
          icon: Edit03Icon,
          onPress: startEditingSelectedMessage,
        },
        {
          key: "delete-everyone",
          label: "Delete for everyone",
          icon: Delete02Icon,
          destructive: true,
          onPress: () => deleteForEveryone(selectedMessage),
        }
      );
    }
    messageMenuItems.push({
      key: "delete-me",
      label: "Delete for me",
      icon: Delete02Icon,
      destructive: true,
      onPress: () => deleteForMe(selectedMessage),
    });
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <ChatWallpaper
        wallpaper={palette.wallpaper}
        fallbackColor={palette.background}
      >
        <View style={styles.body}>
          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator color={palette.accent} />
            </View>
          ) : error ? (
            <View style={styles.centered}>
              <Text style={[styles.emptyText, { color: palette.muted }]}>{error}</Text>
              <TouchableOpacity onPress={loadMessages} style={styles.retryButton}>
                <Text style={[styles.retryText, { color: palette.accent }]}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              style={styles.list}
              inverted
              // Keep the keyboard open when interacting with a bubble so the
              // swipe responder gets the gesture instead of the first touch
              // being swallowed to dismiss the keyboard.
              keyboardShouldPersistTaps="handled"
              data={listRows}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              // Re-render rows when the peer's read cursor moves so "sent"
              // flips to "seen" even though the message list is unchanged.
              // The highlight id is included so a jump can flash its target.
              extraData={listExtraData}
              initialNumToRender={15}
              maxToRenderPerBatch={10}
              windowSize={9}
              updateCellsBatchingPeriod={40}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={CHAT_IMAGE_VIEWABILITY_CONFIG}
              contentContainerStyle={[
                styles.listContent,
                // Inverted content: bottom padding is the visual top, which
                // keeps the first message clear of the floating app bar.
                { paddingBottom: appBarHeight + 8 },
              ]}
              onContentSizeChange={handleListContentSizeChange}
              onScroll={handleListScroll}
              onScrollToIndexFailed={handleScrollToIndexFailed}
              scrollEventThrottle={16}
              maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
              ListEmptyComponent={renderEmptyMessages}
              // In an inverted list the header is rendered at the visual
              // bottom, which is where the peer's typing bubble belongs.
              ListHeaderComponent={
                peerTyping ? (
                  <TypingIndicator
                    backgroundColor={palette.otherBubble}
                    dotColor={withAlpha(palette.otherBubbleText, 0.65)}
                    radius={palette.radius + 4}
                  />
                ) : undefined
              }
            />
          )}

          <View
            style={styles.appBarDock}
            pointerEvents="box-none"
            onLayout={handleAppBarLayout}
          >
            <LinearGradient
              pointerEvents="none"
              colors={[palette.background, transparentBackground]}
              style={styles.fadeFill}
            />
            <ChatAppBar
              title={displayName}
              initials={initials}
              avatarUri={peerAvatarUri}
              subtitle={peerTyping ? "Typing…" : presenceLabel}
              onBack={() => router.back()}
              onTitlePress={peerUserId ? openPeerProfile : undefined}
              onMenuPress={() => setMenuOpen(true)}
              colors={
                selectedChatTheme
                  ? {
                      surface: palette.surface,
                      border: palette.border,
                      text: palette.text,
                      muted: palette.muted,
                      accent: palette.accent,
                    }
                  : undefined
              }
            />
          </View>

          {!isNearBottom ? (
            <View
              pointerEvents="box-none"
              style={[styles.jumpWrap, { bottom: composerHeight + 8 }]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  scrollToBottom(true);
                }}
                style={[
                  styles.jumpButton,
                  newMessageCount > 0 ? styles.jumpButtonWithCount : null,
                  {
                    backgroundColor:
                      newMessageCount > 0
                        ? palette.accent
                        : palette.surface,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  newMessageCount > 0
                    ? `Jump to latest, ${newMessageCount} new message${
                        newMessageCount === 1 ? "" : "s"
                      }`
                    : "Jump to latest messages"
                }
              >
                <HugeiconsIcon
                  icon={ArrowDown01Icon}
                  size={20}
                  color={
                    newMessageCount > 0
                      ? readableOn(palette.accent)
                      : palette.accent
                  }
                  strokeWidth={2.4}
                />
                {newMessageCount > 0 ? (
                  <Text
                    style={[
                      styles.jumpButtonText,
                      { color: readableOn(palette.accent) },
                    ]}
                  >
                    {newMessageCount > 99 ? "99+" : newMessageCount} New Message
                    {newMessageCount === 1 ? "" : "s"}
                  </Text>
                ) : null}
              </TouchableOpacity>
            </View>
          ) : null}

          <View
            style={styles.composerDock}
            pointerEvents="box-none"
            onLayout={handleComposerLayout}
          >
            <LinearGradient
              pointerEvents="none"
              colors={[transparentBackground, palette.background]}
              style={styles.fadeFill}
            />
            {editingMessage ? (
              <View
                style={[
                  styles.editingBar,
                  { backgroundColor: palette.surface },
                ]}
              >
                <View style={styles.editingText}>
                  <Text style={[styles.editingLabel, { color: palette.accent }]}>
                    Editing message
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.editingPreview, { color: palette.muted }]}
                  >
                    {editingMessage.text}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={cancelEditing}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel editing"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    size={18}
                    color={palette.muted}
                    strokeWidth={2}
                  />
                </TouchableOpacity>
              </View>
            ) : replyingTo ? (
              <View
                style={[
                  styles.editingBar,
                  { backgroundColor: palette.surface },
                ]}
              >
                <View
                  style={[
                    styles.replyBarAccent,
                    { backgroundColor: palette.accent },
                  ]}
                />
                <View style={styles.editingText}>
                  <Text style={[styles.editingLabel, { color: palette.accent }]}>
                    {replyingTo.senderId === user?.id
                      ? "Replying to yourself"
                      : `Replying to ${displayName}`}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.editingPreview, { color: palette.muted }]}
                  >
                    {replyingTo.deletedAt != null
                      ? "This message was deleted"
                      : replyingTo.text.trim().length > 0
                        ? replyingTo.text
                        : replyingTo.attachment
                          ? "📷 Photo"
                          : replyingTo.type === "ping_reply"
                            ? "Ping reply"
                            : replyingTo.text}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={cancelReply}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel reply"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    size={18}
                    color={palette.muted}
                    strokeWidth={2}
                  />
                </TouchableOpacity>
              </View>
            ) : null}
            <MessageInput
              value={draft}
              onChangeText={handleDraftChange}
              onSend={send}
              onPlusPress={pickAndSendImages}
              sending={uploadingImages}
              disabled={uploadingImages}
              focusSignal={focusSignal}
              placeholder={
                editingMessage
                  ? "Edit message…"
                  : replyingTo
                    ? "Type your reply…"
                    : "Type a message…"
              }
              colors={
                selectedChatTheme
                  ? {
                      surface: palette.surface,
                      background: palette.background,
                      text: palette.text,
                      muted: palette.muted,
                      border: palette.border,
                      accent: palette.accent,
                      onAccent: readableOn(palette.accent),
                    }
                  : undefined
              }
            />
          </View>

          {toast ? (
            <View pointerEvents="none" style={styles.toastWrap}>
              <View
                style={[
                  styles.toast,
                  { backgroundColor: withAlpha(palette.text, 0.9) },
                ]}
              >
                <Text style={[styles.toastText, { color: palette.background }]}>
                  {toast.text}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </ChatWallpaper>

      <ChatMenuSheet
        visible={menuOpen}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
      />

      <ChatMenuSheet
        visible={selectedMessage !== null}
        title="Message options"
        header={
          selectedMessage && !selectedIsDeleted ? (
            <ReactionPicker
              selectedEmojis={(selectedMessage.reactions ?? [])
                .filter((reaction) =>
                  reaction.userIds.includes(user?.id ?? "")
                )
                .map((reaction) => reaction.emoji)}
              onSelect={(emoji) => {
                const message = selectedMessage;
                setSelectedMessage(null);
                if (message) toggleReaction(message, emoji);
              }}
            />
          ) : null
        }
        items={messageMenuItems}
        onClose={() => setSelectedMessage(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
  list: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  listContent: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 16 },
  appBarDock: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingBottom: 16,
  },
  composerDock: {
    paddingTop: 12,
  },
  jumpWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 16,
    zIndex: 9,
  },
  jumpButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 44,
    minWidth: 44,
    borderRadius: 999,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  jumpButtonWithCount: {
    paddingHorizontal: 16,
  },
  jumpButtonText: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  editingBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 18,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  editingText: { flex: 1 },
  replyBarAccent: {
    width: 3,
    alignSelf: "stretch",
    borderRadius: 2,
  },
  editingLabel: {
    fontSize: 11,
    fontFamily: "Outfit",
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  editingPreview: {
    fontSize: 13,
    fontFamily: "Outfit",
    marginTop: 2,
  },
  toastWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 92,
    alignItems: "center",
  },
  toast: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
  },
  toastText: {
    fontSize: 13,
    fontFamily: "Outfit",
    fontWeight: "600",
  },
  fadeFill: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bubbleRow: { marginVertical: 3, flexDirection: "row" },
  dateRow: { alignItems: "center", marginTop: 14, marginBottom: 6 },
  dateChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  dateChipText: {
    fontSize: 10,
    fontFamily: "OutfitSemiBold",
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubbleColumn: { maxWidth: "80%", alignSelf: "flex-start" },
  bubbleColumnMine: { alignSelf: "flex-end" },
  bubble: {
    maxWidth: "100%",
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  // Image messages intentionally drop the bubble chrome: no padding, no
  // background and no border around the photo. The media card alone owns the
  // rounded corners, and a caption (if any) sits flush underneath the image.
  mediaBubble: { maxWidth: "100%" },
  mediaCard: {
    maxWidth: "100%",
    alignSelf: "flex-start",
    overflow: "hidden",
  },
  mediaCaption: {
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  imageMessage: {
    overflow: "hidden",
    alignSelf: "flex-start",
  },
  pingReplyPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 190,
    maxWidth: 260,
    paddingVertical: 3,
  },
  pingReplyThumbnail: {
    width: 48,
    height: 48,
    borderRadius: 9,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  pingReplyIcon: {
    fontSize: 11,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
  },
  pingReplyCopy: { flex: 1, minWidth: 0 },
  pingReplyTitle: {
    fontSize: 11,
    fontFamily: "OutfitSemiBold",
    marginBottom: 2,
  },
  pingReplyText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  imagePlaceholder: {
    width: 220,
    height: 150,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 13,
    fontFamily: "Outfit",
  },
  // Emoji-only messages drop the bubble chrome so only the glyphs show.
  bubbleEmoji: {
    backgroundColor: "transparent",
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  bubbleHighlight: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
  },
  bubbleText: { fontSize: 15, lineHeight: 20, fontFamily: "Outfit" },
  bubbleTextDeleted: { fontStyle: "italic" },
  replyQuote: {
    borderLeftWidth: 3,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
    marginBottom: 6,
  },
  replyQuoteMedia: {
    alignSelf: "flex-start",
    maxWidth: 240,
    marginBottom: 6,
  },
  replyQuoteSender: {
    fontSize: 11,
    fontFamily: "Outfit",
    fontWeight: "600",
  },
  replyQuoteText: {
    fontSize: 12,
    fontFamily: "Outfit",
    marginTop: 1,
  },
  replyQuoteDeleted: { fontStyle: "italic" },
  bubbleMeta: { flexDirection: "row", marginTop: 3, gap: 4 },
  bubbleMetaMine: { alignSelf: "flex-end" },
  bubbleMetaTheirs: { alignSelf: "flex-start" },
  bubbleTime: { fontSize: 10, lineHeight: 14 },
  bubbleStatus: { fontSize: 10, lineHeight: 14 },
  reactionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 5,
  },
  reactionRowMine: { justifyContent: "flex-end", alignSelf: "flex-end" },
  reactionRowTheirs: { justifyContent: "flex-start", alignSelf: "flex-start" },
  reactionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  reactionEmoji: { fontSize: 13, lineHeight: 18 },
  reactionCount: { fontSize: 11, lineHeight: 14 },
  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { fontSize: 16, fontFamily: "Outfit" },
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
});