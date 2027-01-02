import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  AppState,
  Platform,
} from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { TopAppBar } from "@/components/TopAppBar";
import { ChatItem } from "@/components/ChatItem";
import { ChatActionsSheet, type ChatActionTarget } from "@/components/ChatActionsSheet";
import { FilterSheet } from "@/components/FilterSheet";
import { useFilterStore, type CustomFilter } from "@/stores/filterStore";
import { useChatPrefsStore, isChatMuted } from "@/stores/chatPrefsStore";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getConversations, setConversationMuted, type ChatConversation } from "@/lib/chat";
import {
  createUserAblyClient,
  getAblyUserToken,
  prefetchAblyToken,
  userChannelName,
  type UserAblyClient,
} from "@/lib/ably";
import { getAccessToken } from "@/lib/api";
import { userProfileHref } from "@/lib/users";
import { getPresence } from "@/lib/presence";
import { clearCachedMessages } from "@/lib/messageCache";
import {
  cacheConversations,
  loadCachedConversations,
  removeCachedConversation,
} from "@/lib/conversationCache";

type Chat = {
  id: string;
  participantId: string;
  name: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  avatarUrl?: string | null;
  lastMessage: string;
  lastMessageAt?: number | null;
  time: string;
  unreadCount: number;
  lastMessageIsMine?: boolean;
  favorite?: boolean;
  group?: boolean;
  online?: boolean;
  lastSeenAt?: number | null;
  /** Server-side mute flag (synced from the chat screen or the mute sheet). */
  serverMuted?: boolean;
  /** Derived from local preferences. */
  pinned?: boolean;
  muted?: boolean;
};

type Filter = "all" | "unread" | "favorite" | "groups";

/**
 * Realtime patch published to `user:<id>` when a conversation's preview or
 * unread count changes. Fields are optional so a read receipt can send only
 * the unread change.
 */
type ChatListUpdate = {
  conversationId: string;
  lastMessage?: string | null;
  lastMessageAt?: number | null;
  lastMessageSenderId?: string | null;
  unreadCount?: number;
};

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "favorite", label: "Favorite" },
  { key: "groups", label: "Groups" },
];

const CUSTOM_PREFIX = "custom:";

function ChatListSeparator() {
  const { theme } = useTheme();
  return <View style={[styles.separator, { backgroundColor: theme.border }]} />;
}

/**
 * Compact timestamp for the chat list, similar to WhatsApp: the time for
 * today, "Yesterday", the weekday within the last week, then a date.
 */
function formatChatListTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  const dayStart = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const daysAgo = Math.round((dayStart(now) - dayStart(date)) / 86_400_000);
  if (daysAgo >= 0 && daysAgo < 7) {
    return date.toLocaleDateString([], { weekday: "short" });
  }

  return date.toLocaleDateString([], {
    day: "2-digit",
    month: "2-digit",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "2-digit" }),
  });
}

/** Map the API conversation shape to the row rendered by the chat list. */
function toChat(
  conversation: ChatConversation,
  currentUserId: string | undefined
): Chat {
  const { participant } = conversation;
  const lastMessage = conversation.lastMessage?.trim() ?? "";
  const lastMessageAt = conversation.lastMessageAt;
  return {
    id: conversation.id,
    participantId: participant.id,
    name:
      `${participant.firstName} ${participant.lastName}`.trim() ||
      participant.username,
    firstName: participant.firstName,
    lastName: participant.lastName,
    username: participant.username,
    avatarUrl: participant.avatarUrl ?? null,
    lastMessage,
    lastMessageAt,
    time: lastMessageAt ? formatChatListTime(lastMessageAt) : "",
    unreadCount: conversation.unreadCount ?? 0,
    lastMessageIsMine:
      lastMessage.length > 0 &&
      !!currentUserId &&
      conversation.lastMessageSenderId === currentUserId,
    online: participant.online ?? false,
    lastSeenAt: participant.lastSeenAt ?? null,
    serverMuted: conversation.muted === true,
  };
}

/**
 * Timed mutes are stored locally, but the server also has a boolean mute flag
 * that drives push/email. When a timed mute runs out, turn the server flag off
 * again so notifications resume. Permanent mutes never expire.
 */
async function expireChatMutes(
  conversations: ChatConversation[],
  userId: string
): Promise<void> {
  const store = useChatPrefsStore.getState();
  if (store.hydratedFor !== userId) return;
  const snapshot = store.prefs;
  const now = Date.now();
  for (const conversation of conversations) {
    const pref = snapshot[conversation.participant.id];
    if (!pref?.mutedUntil || pref.mutedUntil > now) continue;
    if (conversation.muted) {
      // Keep the local pref until the server acknowledges, so a failed
      // request is retried on the next refresh instead of leaving push
      // notifications muted forever.
      const applied = await setConversationMuted(conversation.id, false);
      if (applied === null) continue;
    }
    await store.updatePref(userId, conversation.participant.id, {
      mutedUntil: null,
    });
  }
}

export default function Chats() {
  const { theme } = useTheme();
  const { user, isAuthenticated } = useAuth();
  const userId = user?.id;
  const [filter, setFilter] = useState<string>("all");
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [editingFilter, setEditingFilter] = useState<CustomFilter | null>(null);
  const hasLoadedRef = useRef(false);
  const inFlightLoadRef = useRef<{
    userId: string;
    promise: Promise<void>;
  } | null>(null);
  const lastLoadAtRef = useRef(0);

  const customFilters = useFilterStore((state) => state.filters);
  const hydrateFilters = useFilterStore((state) => state.hydrate);
  const saveFilter = useFilterStore((state) => state.saveFilter);
  const deleteFilter = useFilterStore((state) => state.deleteFilter);

  const chatPrefs = useChatPrefsStore((state) => state.prefs);
  const hydrateChatPrefs = useChatPrefsStore((state) => state.hydrate);
  const updateChatPref = useChatPrefsStore((state) => state.updatePref);

  // The chat whose long-press options sheet is open.
  const [actionChat, setActionChat] = useState<Chat | null>(null);
  // Ticking clock so timed mutes disappear from the list when they expire.
  // Starts at 0 so any positive `mutedUntil` reads as muted until the first
  // effect pass.
  const [now, setNow] = useState(0);

  useEffect(() => {
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (user?.id) hydrateFilters(user.id);
  }, [user?.id, hydrateFilters]);

  useEffect(() => {
    if (userId) void hydrateChatPrefs(userId);
  }, [userId, hydrateChatPrefs]);

  const load = useCallback(
    (options: { fromCache?: boolean } = {}): Promise<void> => {
      if (!userId) {
        setLoading(false);
        return Promise.resolve();
      }
      const existing = inFlightLoadRef.current;
      if (existing?.userId === userId) return existing.promise;

      // Only read SQLite on the first load (or an explicit retry). Subsequent
      // focus/poll refreshes go straight to the network so a stale cache
      // snapshot never flashes over realtime updates.
      const fromCache = options.fromCache ?? !hasLoadedRef.current;
      const run = (async () => {
        setError(null);
        let hasCached = false;

        if (fromCache) {
          const cached = await loadCachedConversations(userId);
          hasCached = cached.length > 0;
          if (hasCached) {
            setChats(cached.map((conversation) => toChat(conversation, userId)));
            setLoading(false);
          } else if (!hasLoadedRef.current) {
            setLoading(true);
          }
        } else if (!hasLoadedRef.current) {
          setLoading(true);
        }

        try {
          const token = await getAccessToken();
          if (!token) {
            if (!hasCached) {
              setError("Please sign in to view your chats.");
              setChats([]);
            }
            return;
          }

          const convs = await getConversations();
          if (convs === null) {
            // Network failure: keep showing the cached list rather than an error.
            if (!hasCached && !hasLoadedRef.current) {
              setError("Could not load your chats.");
            }
            return;
          }

          setChats(convs.map((conversation) => toChat(conversation, userId)));
          // Store the raw server shape so the next launch can restore it.
          void cacheConversations(userId, convs);
          // Turn off server mutes whose local timer has run out.
          void expireChatMutes(convs, userId);
        } catch (e) {
          if (!hasCached && !hasLoadedRef.current) {
            setError((e as Error).message);
          }
        } finally {
          hasLoadedRef.current = true;
          lastLoadAtRef.current = Date.now();
          setLoading(false);
        }
      })();

      inFlightLoadRef.current = { userId, promise: run };
      void run
        .finally(() => {
          if (inFlightLoadRef.current?.promise === run) {
            inFlightLoadRef.current = null;
          }
        })
        .catch(() => {});
      return run;
    },
    [userId]
  );

  // A different account starts its own first load.
  useEffect(() => {
    hasLoadedRef.current = false;
    inFlightLoadRef.current = null;
    lastLoadAtRef.current = 0;
  }, [userId]);

  // Fast lookup of which conversations are already on screen, used to decide
  // whether a realtime event can patch a row or needs a refetch.
  const chatIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    chatIdsRef.current = new Set(chats.map((chat) => chat.id));
  }, [chats]);

  // Coalesce realtime events that need a full reload (new conversation) into a
  // single request instead of hammering the API.
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestReload = useCallback(() => {
    if (reloadTimerRef.current) return;
    reloadTimerRef.current = setTimeout(() => {
      reloadTimerRef.current = null;
      void load();
    }, 600);
  }, [load]);

  useEffect(
    () => () => {
      if (reloadTimerRef.current) {
        clearTimeout(reloadTimerRef.current);
        reloadTimerRef.current = null;
      }
    },
    []
  );

  // Subscribe to the signed-in user's private Ably channel so new messages,
  // read receipts and unread resets update this list without waiting for the
  // 30s poll. If Ably is unavailable the poll below keeps the list current.
  useEffect(() => {
    if (!isAuthenticated || !userId) return;
    let cancelled = false;
    let client: UserAblyClient | null = null;

    const applyUpdate = (raw: unknown) => {
      if (!raw || typeof raw !== "object") return;
      const update = raw as ChatListUpdate;
      if (typeof update.conversationId !== "string") return;

      // A conversation we have never listed (for example the first message in
      // a brand-new chat) cannot be patched; refetch instead.
      if (!chatIdsRef.current.has(update.conversationId)) {
        requestReload();
        return;
      }

      setChats((previous) => {
        const index = previous.findIndex(
          (chat) => chat.id === update.conversationId
        );
        if (index === -1) return previous;

        const current = previous[index];
        const next: Chat = { ...current };
        if (update.lastMessage !== undefined) {
          next.lastMessage = update.lastMessage?.trim() ?? "";
          next.lastMessageIsMine =
            next.lastMessage.length > 0 &&
            !!userId &&
            update.lastMessageSenderId === userId;
        }
        if (update.lastMessageAt !== undefined) {
          next.lastMessageAt = update.lastMessageAt;
          next.time = update.lastMessageAt
            ? formatChatListTime(update.lastMessageAt)
            : "";
        }
        if (update.unreadCount !== undefined) {
          next.unreadCount = update.unreadCount;
        }

        // A new message moves the conversation to the top, like WhatsApp. A
        // read receipt only clears the badge, so keep the existing order.
        if (update.lastMessageAt === undefined) {
          const copy = previous.slice();
          copy[index] = next;
          return copy;
        }
        return [
          next,
          ...previous.filter((chat) => chat.id !== update.conversationId),
        ];
      });
    };

    const start = async () => {
      const token = await getAblyUserToken();
      if (cancelled || !token) return;

      client = createUserAblyClient(token);
      const channel = client.channels.get(userChannelName(userId));
      try {
        await channel.subscribe("conversation", (message) => {
          applyUpdate(message.data);
        });
      } catch (error) {
        if (cancelled) return;
        console.warn("Could not subscribe to Ably user channel", error);
        client?.close();
        client = null;
      }
    };

    void start();
    return () => {
      cancelled = true;
      client?.close();
      client = null;
    };
  }, [isAuthenticated, userId, requestReload]);

  // Refresh the preview/unread list when the tab regains focus (for example
  // after reading a chat) and poll lightly while it is visible so new messages
  // appear without reopening the app.
  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) {
        setChats([]);
        setLoading(false);
        return;
      }

      // Focus after returning from a chat should reconcile immediately, but
      // avoid firing again when the tab was only briefly blurred.
      if (Date.now() - lastLoadAtRef.current > 750) {
        void load();
      }
      const interval = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 30_000);
      return () => clearInterval(interval);
    }, [isAuthenticated, load])
  );

  // Keep the green online dots fresh while the home screen is visible.
  const participantKey = useMemo(
    () => chats.map((chat) => chat.participantId).filter(Boolean).join(","),
    [chats]
  );

  useEffect(() => {
    if (!isAuthenticated || !participantKey) return;
    const userIds = participantKey.split(",");
    let cancelled = false;

    const refresh = async () => {
      const presence = await getPresence(userIds);
      if (cancelled) return;
      setChats((previous) =>
        previous.map((chat) => {
          const state = presence[chat.participantId];
          if (!state) return chat;
          if (
            chat.online === state.online &&
            chat.lastSeenAt === state.lastSeenAt
          ) {
            return chat;
          }
          return {
            ...chat,
            online: state.online,
            lastSeenAt: state.lastSeenAt,
          };
        })
      );
    };

    void refresh();
    const interval = setInterval(() => {
      void refresh();
    }, 30_000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      cancelled = true;
      clearInterval(interval);
      subscription.remove();
    };
  }, [isAuthenticated, participantKey]);

  const onProfilePress = () => {
    router.push("/profile");
  };
  const onNotificationPress = () => {
    router.push("/notifications" as any);
  };

  const activeCustomFilter =
    customFilters.find((f) => `${CUSTOM_PREFIX}${f.id}` === filter) ?? null;

  // A filter can disappear while it is selected (e.g. deleted from its sheet).
  useEffect(() => {
    if (!filter.startsWith(CUSTOM_PREFIX)) return;
    if (!customFilters.some((f) => `${CUSTOM_PREFIX}${f.id}` === filter)) {
      setFilter("all");
    }
  }, [customFilters, filter]);

  const openCreateFilter = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingFilter(null);
    setFilterSheetOpen(true);
  };

  const closeFilterSheet = () => {
    setFilterSheetOpen(false);
    setEditingFilter(null);
  };

  const handleSaveFilter = async (draft: {
    id?: string;
    name: string;
    chatIds: string[];
  }) => {
    if (!user?.id) throw new Error("Please sign in to save filters.");
    const saved = await saveFilter(user.id, draft);
    setFilter(`${CUSTOM_PREFIX}${saved.id}`);
  };

  const handleDeleteFilter = async () => {
    if (!editingFilter || !user?.id) return;
    await deleteFilter(user.id, editingFilter.id);
    if (filter === `${CUSTOM_PREFIX}${editingFilter.id}`) {
      setFilter("all");
    }
    setEditingFilter(null);
  };

  // Apply local preferences (nickname, pin, mute) and drop chats the user
  // removed from this device; a newer message brings the chat back.
  const decoratedChats = useMemo(() => {
    return chats
      .filter((chat) => {
        const pref = chatPrefs[chat.participantId];
        if (!pref?.hiddenAt) return true;
        return (chat.lastMessageAt ?? 0) > pref.hiddenAt;
      })
      .map((chat) => {
        const pref = chatPrefs[chat.participantId];
        return {
          ...chat,
          name: pref?.nickname?.trim() || chat.name,
          pinned: pref?.pinned === true,
          favorite: pref?.favorite === true || chat.favorite === true,
          muted: isChatMuted(pref, now) || chat.serverMuted === true,
        };
      });
  }, [chats, chatPrefs, now]);

  const filteredChats = useMemo(() => {
    const visible = decoratedChats.filter((chat) => {
      if (activeCustomFilter) {
        return activeCustomFilter.chatIds.includes(chat.id);
      }
      if (filter === "unread") return chat.unreadCount > 0;
      if (filter === "favorite") return chat.favorite === true;
      if (filter === "groups") return chat.group === true;
      return true;
    });
    // Pinned chats float to the top; sort is stable so they keep their order.
    return [...visible].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [decoratedChats, activeCustomFilter, filter]);

  const actionPref = actionChat
    ? chatPrefs[actionChat.participantId]
    : undefined;
  const actionTarget: ChatActionTarget | null = actionChat
    ? {
        conversationId: actionChat.id,
        participantId: actionChat.participantId,
        name: actionPref?.nickname?.trim() || actionChat.name,
        nickname: actionPref?.nickname?.trim() || null,
        pinned: actionPref?.pinned === true,
        favorite:
          actionPref?.favorite === true || actionChat.favorite === true,
        muted: isChatMuted(actionPref, now) || actionChat.serverMuted === true,
      }
    : null;

  const handleTogglePin = async () => {
    if (!userId || !actionChat) return;
    await updateChatPref(userId, actionChat.participantId, {
      pinned: !(actionPref?.pinned === true),
    });
  };

  const handleToggleFavorite = async () => {
    if (!userId || !actionChat) return;
    await updateChatPref(userId, actionChat.participantId, {
      favorite: !(actionPref?.favorite === true),
    });
  };

  const handleMuteChat = async (mutedUntil: number | null) => {
    if (!userId || !actionChat) return;
    const target = actionChat;
    await updateChatPref(userId, target.participantId, { mutedUntil });
    // Reflect the change immediately; the server flag is what actually stops
    // push and email notifications.
    setChats((previous) =>
      previous.map((chat) =>
        chat.id === target.id
          ? { ...chat, serverMuted: mutedUntil !== null }
          : chat
      )
    );
    await setConversationMuted(target.id, mutedUntil !== null);
  };

  const handleRenameChat = async (nickname: string | null) => {
    if (!userId || !actionChat) return;
    await updateChatPref(userId, actionChat.participantId, { nickname });
  };

  const handleDeleteChat = async () => {
    if (!userId || !actionChat) return;
    const target = actionChat;
    await updateChatPref(userId, target.participantId, {
      hiddenAt: Date.now(),
    });
    setChats((previous) => previous.filter((chat) => chat.id !== target.id));
    await Promise.all([
      clearCachedMessages(target.id),
      removeCachedConversation(userId, target.id),
    ]);
  };

  const handleOpenChat = useCallback((chat: Chat) => {
    // Start the realtime token request before navigating so the chat can
    // connect immediately instead of waiting on its own round-trip.
    prefetchAblyToken(chat.id);
    router.push(
      `/chat/${chat.id}?name=${encodeURIComponent(chat.name)}&firstName=${encodeURIComponent(chat.firstName ?? "")}&lastName=${encodeURIComponent(chat.lastName ?? "")}&username=${encodeURIComponent(chat.username ?? "")}&userId=${encodeURIComponent(chat.participantId)}&avatar=${encodeURIComponent(chat.avatarUrl ?? "")}` as any
    );
  }, []);

  const handleOpenProfile = useCallback((chat: Chat) => {
    router.push(
      userProfileHref({
        id: chat.participantId,
        firstName: chat.firstName,
        lastName: chat.lastName,
        username: chat.username,
        avatarUrl: chat.avatarUrl,
        online: chat.online,
        lastSeenAt: chat.lastSeenAt,
        conversationId: chat.id,
      }) as any
    );
  }, []);

  const handleLongPressChat = useCallback((chat: Chat) => {
    setActionChat(chat);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Chat }) => (
      <ChatItem
        chat={item}
        onPress={handleOpenChat}
        onLongPress={handleLongPressChat}
        onAvatarPress={handleOpenProfile}
      />
    ),
    [handleOpenChat, handleLongPressChat, handleOpenProfile]
  );

  const keyExtractor = useCallback((item: Chat) => item.id, []);

  const openEditFilter = useCallback((customFilter: CustomFilter) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingFilter(customFilter);
    setFilterSheetOpen(true);
  }, []);

  const renderEmptyChats = useCallback(
    () => (
      <View style={styles.emptyContainer}>
        <Text style={[styles.emptyText, { color: theme.muted }]}>
          {activeCustomFilter
            ? "No chats in this filter"
            : filter === "all"
              ? "No chats yet"
              : "No chats here yet"}
        </Text>
        {activeCustomFilter ? (
          <TouchableOpacity
            onPress={() => openEditFilter(activeCustomFilter)}
            style={styles.emptyAction}
            accessibilityRole="button"
            accessibilityLabel="Edit this filter"
          >
            <Text style={[styles.emptyActionText, { color: theme.accent }]}>
              Edit filter
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    ),
    [activeCustomFilter, filter, openEditFilter, theme.accent, theme.muted]
  );

  const filterSheetChats = useMemo(
    () =>
      decoratedChats.map((chat) => ({
        id: chat.id,
        name: chat.name,
        firstName: chat.firstName,
        lastName: chat.lastName,
        avatarUrl: chat.avatarUrl,
      })),
    [decoratedChats]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <TopAppBar onProfilePress={onProfilePress} onNotificationPress={onNotificationPress} />
      <View style={styles.filtersRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filtersScroll}
          contentContainerStyle={styles.filtersContent}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
                onPress={() => {
                  if (active) return;
                  Haptics.selectionAsync();
                  setFilter(f.key);
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${f.label} chats`}
              >
                <Text
                  style={[
                    styles.filterLabel,
                    {
                      color: active ? theme.white : theme.muted,
                      fontFamily: active ? "OutfitSemiBold" : "OutfitMedium",
                    },
                  ]}
                  maxFontSizeMultiplier={1.2}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
          {customFilters.map((customFilter) => {
            const key = `${CUSTOM_PREFIX}${customFilter.id}`;
            const active = filter === key;
            return (
              <TouchableOpacity
                key={customFilter.id}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
                onPress={() => {
                  if (active) return;
                  Haptics.selectionAsync();
                  setFilter(key);
                }}
                onLongPress={() => openEditFilter(customFilter)}
                delayLongPress={350}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${customFilter.name} filter`}
                accessibilityHint="Long press to edit or delete this filter"
              >
                <Text
                  style={[
                    styles.filterLabel,
                    {
                      color: active ? theme.white : theme.muted,
                      fontFamily: active ? "OutfitSemiBold" : "OutfitMedium",
                    },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {customFilter.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <TouchableOpacity
          style={[
            styles.createButton,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={openCreateFilter}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Create a chat filter"
          hitSlop={6}
        >
          <HugeiconsIcon
            icon={Add01Icon}
            size={20}
            color={theme.accent}
            strokeWidth={2}
          />
        </TouchableOpacity>
      </View>
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: theme.muted }]}>{error}</Text>
          <TouchableOpacity onPress={() => void load()} style={styles.retryButton}>
            <Text style={[styles.retryText, { color: theme.accent }]}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredChats}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ItemSeparatorComponent={ChatListSeparator}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmptyChats}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === "android"}
        />
      )}

      <FilterSheet
        visible={filterSheetOpen}
        chats={filterSheetChats}
        initialFilter={editingFilter}
        onSave={handleSaveFilter}
        onDelete={editingFilter ? handleDeleteFilter : undefined}
        onClose={closeFilterSheet}
      />

      <ChatActionsSheet
        visible={actionChat !== null}
        target={actionTarget}
        onClose={() => setActionChat(null)}
        onTogglePin={handleTogglePin}
        onToggleFavorite={handleToggleFavorite}
        onMute={handleMuteChat}
        onRename={handleRenameChat}
        onDelete={handleDeleteChat}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filtersRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: 4,
    paddingBottom: 12,
    gap: 10,
  },
  filtersScroll: { flex: 1, alignSelf: "stretch" },
  filtersContent: {
    alignItems: "center",
    gap: 8,
    paddingRight: 2,
  },
  filterPill: {
    height: 36,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  filterLabel: { fontSize: 14, lineHeight: 18 },
  createButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  listContent: { paddingBottom: 100 },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 74,
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { fontSize: 16, fontFamily: "Outfit" },
  emptyAction: {
    marginTop: 2,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  emptyActionText: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
});