import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Alert,
  AppState,
  type LayoutChangeEvent,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { ChatAppBar } from "@/components/ChatAppBar";
import { ChatMenuSheet, type ChatMenuItem } from "@/components/ChatMenuSheet";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { MessageInput } from "@/components/MessageInput";
import { TypingIndicator } from "@/components/TypingIndicator";
import ColorsIcon from "@hugeicons/core-free-icons/ColorsIcon";
import Notification03Icon from "@hugeicons/core-free-icons/Notification03Icon";
import NotificationOff01Icon from "@hugeicons/core-free-icons/NotificationOff01Icon";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import {
  getConversation,
  getMessages,
  mergeMessages,
  type ChatMessage,
  type ChatUser,
  createWebSocket,
} from "@/lib/chat";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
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
} from "@/lib/messageCache";
import { getAccessToken } from "@/lib/api";
import { useChatThemeStore } from "@/stores/chatThemeStore";
import {
  buildChatPalette,
  defaultChatPalette,
  readableOn,
  withAlpha,
} from "@/lib/chatThemes";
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

type ChatListRow =
  | { type: "date"; key: string; label: string }
  | { type: "message"; key: string; message: ChatMessage };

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

export default function ChatScreen() {
  const {
    id,
    name,
    firstName,
    lastName,
    userId: peerUserIdParam,
  } = useLocalSearchParams<{
    id: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    userId?: string;
  }>();
  const conversationId = Array.isArray(id) ? id[0] : id;
  const paramName = (Array.isArray(name) ? name[0] : name) || "";
  const paramFirstName = (Array.isArray(firstName) ? firstName[0] : firstName) || "";
  const paramLastName = (Array.isArray(lastName) ? lastName[0] : lastName) || "";
  const peerUserIdFromRoute = Array.isArray(peerUserIdParam)
    ? peerUserIdParam[0]
    : peerUserIdParam;
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selected: selectedChatTheme, hydrate: hydrateChatTheme } = useChatThemeStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [connectionState, setConnectionState] = useState<
    "connecting" | "open" | "reconnecting"
  >("connecting");
  const [appBarHeight, setAppBarHeight] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMessagesRef = useRef<
    { clientMessageId: string; text: string }[]
  >([]);
  const flatListRef = useRef<FlatList<ChatListRow>>(null);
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

  const peerUserId = peerInfo?.id ?? peerUserIdFromRoute;
  const peerFirstName = peerInfo?.firstName ?? paramFirstName;
  const peerLastName = peerInfo?.lastName ?? paramLastName;
  const displayName =
    (peerInfo
      ? `${peerInfo.firstName} ${peerInfo.lastName}`.trim() || peerInfo.username
      : paramName) || "Chat";
  const initials = (
    (peerFirstName[0] ?? displayName[0] ?? "") + (peerLastName[0] ?? "")
  ).toUpperCase();
  const peerAvatarUri = peerInfo?.avatarUrl
    ? toAbsoluteAvatarUrl(peerInfo.avatarUrl)
    : null;

  const palette = useMemo(
    () =>
      selectedChatTheme
        ? buildChatPalette(selectedChatTheme.config, theme)
        : defaultChatPalette(theme),
    [selectedChatTheme, theme]
  );

  const presenceLabel = useMemo(() => {
    if (connectionState === "connecting") {
      return "connecting";
    }
    if (connectionState === "reconnecting") {
      return "reconnecting";
    }
    if (!peerPresence) {
      return "connecting";
    }
    if (peerPresence.online) {
      return "online";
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

    return rows;
  }, [messages]);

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
    loadMessages();
  }, [loadMessages]);

  // Resolve the other participant (also covers chats opened from a push,
  // where the route only has the conversation id).
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    void (async () => {
      const conversation = await getConversation(conversationId);
      if (cancelled || !conversation) return;
      setPeerInfo(conversation.participant);
      setPeerPresence({
        online: conversation.participant.online ?? false,
        lastSeenAt: conversation.participant.lastSeenAt ?? null,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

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

    const refresh = async () => {
      const presence = await getPresence([peerUserId]);
      if (!cancelled) {
        setPeerPresence(presence[peerUserId] ?? EMPTY_PRESENCE);
      }
    };

    refreshPeerPresenceRef.current = () => {
      void refresh();
    };
    void refresh();
    const interval = setInterval(() => {
      void refresh();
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

  // Keep the newest message visible when the keyboard resizes the list.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  /** Tell the peer we started/stopped typing. */
  const sendTypingState = useCallback((isTyping: boolean) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;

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

    socket.send(JSON.stringify({ type: "typing", isTyping }));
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

  // WebSocket connection for real-time messages. The socket reconnects with
  // backoff if it drops, and messages typed while it is connecting are queued
  // and flushed on open instead of failing with "Not connected".
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;
      const token = await getAccessToken();
      if (!token || cancelled) return;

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
        const pending = pendingMessagesRef.current;
        pendingMessagesRef.current = [];
        for (const message of pending) {
          socket.send(JSON.stringify({ type: "message", ...message }));
        }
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
            const senderId =
              typeof data.userId === "string" ? data.userId : null;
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

            const isTyping = data.isTyping === true;
            setPeerTyping(isTyping);
            if (isTyping) {
              // Safety net for a lost "stopped typing" event.
              peerTypingTimerRef.current = setTimeout(() => {
                peerTypingTimerRef.current = null;
                setPeerTyping(false);
              }, 5000);
            }
            return;
          }

          if (data?.type === "message" && data?.message) {
            const m = data.message as ChatMessage;
            if (m.senderId !== currentUserIdRef.current) {
              // A message from the peer means they are done typing.
              if (peerTypingTimerRef.current) {
                clearTimeout(peerTypingTimerRef.current);
                peerTypingTimerRef.current = null;
              }
              setPeerTyping(false);
            }
            setMessages((prev) => {
              if (prev.some((x) => x.id === m.id)) return prev;
              return [...prev, m];
            });
            void cacheMessages(conversationId, [m]);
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
        if (cancelled) return;
        setPeerTyping(false);
        setConnectionState("reconnecting");
        const delay = Math.min(1000 * 2 ** attempt, 10_000);
        attempt += 1;
        reconnectTimerRef.current = setTimeout(() => {
          reconnectTimerRef.current = null;
          void connect();
        }, delay);
      };
    };

    void connect();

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
      typingSentRef.current = false;
      socketRef.current = null;
      socket?.close();
    };
  }, [conversationId]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;

    stopTyping();

    const message = {
      clientMessageId: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text,
    };
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "message", ...message }));
    } else {
      // Hold it until the socket opens; the same clientMessageId makes the
      // server deduplicate if a retry happens.
      pendingMessagesRef.current.push(message);
      if (!socket || socket.readyState === WebSocket.CLOSED) {
        setConnectionState("reconnecting");
      }
    }
    setDraft("");
  };

  const renderItem = ({ item }: { item: ChatListRow }) => {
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
    const bubbleColor = isMine ? palette.myBubble : palette.otherBubble;
    const bubbleText = isMine ? palette.myBubbleText : palette.otherBubbleText;
    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View
          style={[
            styles.bubble,
            {
              backgroundColor: bubbleColor,
              borderTopLeftRadius: palette.radius,
              borderTopRightRadius: palette.radius,
              borderBottomLeftRadius: isMine ? palette.radius : 4,
              borderBottomRightRadius: isMine ? 4 : palette.radius,
            },
          ]}
        >
          <Text style={[styles.bubbleText, { color: bubbleText }]}>{message.text}</Text>
          <Text
            style={[
              styles.bubbleTime,
              { color: isMine ? withAlpha(palette.myBubbleText, 0.7) : palette.muted },
            ]}
          >
            {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>
      </View>
    );
  };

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
      onPress: () => {
        setMuted((value) => !value);
        setMenuOpen(false);
      },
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
              data={listRows}
              renderItem={renderItem}
              keyExtractor={(item) => item.key}
              contentContainerStyle={[
                styles.listContent,
                { paddingTop: appBarHeight },
              ]}
              onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
              ListEmptyComponent={() => (
                <View style={styles.emptyContainer}>
                  <Text style={[styles.emptyText, { color: palette.muted }]}>No messages yet</Text>
                </View>
              )}
              ListFooterComponent={
                peerTyping ? (
                  <TypingIndicator
                    backgroundColor={palette.otherBubble}
                    dotColor={withAlpha(palette.otherBubbleText, 0.65)}
                    radius={palette.radius}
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
              subtitle={peerTyping ? "typing…" : presenceLabel}
              onBack={() => router.back()}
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

          <View
            style={styles.composerDock}
            pointerEvents="box-none"
          >
            <LinearGradient
              pointerEvents="none"
              colors={[transparentBackground, palette.background]}
              style={styles.fadeFill}
            />
            {connectionState !== "open" && (
              <View style={styles.connectionBanner} pointerEvents="none">
                <Text style={[styles.connectionText, { color: palette.muted }]}>
                  {connectionState === "connecting"
                    ? "Connecting…"
                    : "Reconnecting…"}
                </Text>
              </View>
            )}
            <MessageInput
              value={draft}
              onChangeText={handleDraftChange}
              onSend={send}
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
        </View>
      </ChatWallpaper>

      <ChatMenuSheet
        visible={menuOpen}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
  list: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  listContent: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 },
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
  fadeFill: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bubbleRow: { marginVertical: 4, flexDirection: "row" },
  dateRow: { alignItems: "center", marginTop: 12, marginBottom: 4 },
  dateChip: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dateChipText: {
    fontSize: 11,
    fontFamily: "Outfit",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubble: { maxWidth: "78%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  bubbleMine: { borderBottomRightRadius: 4 },
  bubbleTheirs: { borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, fontFamily: "Outfit" },
  bubbleTime: { fontSize: 10, marginTop: 4, alignSelf: "flex-end" },
  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { fontSize: 16, fontFamily: "Outfit" },
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
  connectionBanner: { alignItems: "center", paddingBottom: 4 },
  connectionText: { fontSize: 12, fontFamily: "Outfit" },
});