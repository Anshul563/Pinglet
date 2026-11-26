import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { TopAppBar } from "@/components/TopAppBar";
import { ChatItem } from "@/components/ChatItem";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import React, { useCallback, useEffect, useState } from "react";
import { getConversations } from "@/lib/chat";
import { getAccessToken } from "@/lib/api";

type Chat = {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  lastMessage: string;
  time: string;
  unreadCount: number;
  favorite?: boolean;
  group?: boolean;
};

type Filter = "all" | "unread" | "favorite" | "groups";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "favorite", label: "Favorite" },
  { key: "groups", label: "Groups" },
];

export default function Chats() {
  const { theme } = useTheme();
  const { isAuthenticated } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        setError("Please sign in to view your chats.");
        setChats([]);
        return;
      }
      const convs = await getConversations();
      const mapped: Chat[] = convs.map((c) => ({
        id: c.id,
        name: `${c.participant.firstName} ${c.participant.lastName}`.trim() || c.participant.username,
        firstName: c.participant.firstName,
        lastName: c.participant.lastName,
        lastMessage: "",
        time: "",
        unreadCount: 0,
      }));
      setChats(mapped);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      load();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, load]);

  const onProfilePress = () => {
    router.push("/profile");
  };
  const onNotificationPress = () => {
    router.push("/notifications" as any);
  };

  const onCreateChat = () => {
    router.push("/chat/new" as any);
  };

  const filteredChats = chats.filter((chat) => {
    if (filter === "unread") return chat.unreadCount > 0;
    if (filter === "favorite") return chat.favorite === true;
    if (filter === "groups") return chat.group === true;
    return true;
  });

  const renderItem = ({ item }: { item: Chat }) => (
    <ChatItem
      chat={item}
      onPress={() => router.push(`/chat/${item.id}?name=${encodeURIComponent(item.name)}&firstName=${encodeURIComponent(item.firstName ?? "")}&lastName=${encodeURIComponent(item.lastName ?? "")}` as any)}
    />
  );

  const renderSeparator = () => (
    <View style={[styles.separator, { backgroundColor: theme.border }]} />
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
        </ScrollView>
        <TouchableOpacity
          style={[
            styles.createButton,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={onCreateChat}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Create new chat"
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
          <TouchableOpacity onPress={load} style={styles.retryButton}>
            <Text style={[styles.retryText, { color: theme.accent }]}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredChats}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={renderSeparator}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={() => (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: theme.muted }]}>
                No chats yet
              </Text>
            </View>
          )}
        />
      )}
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
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
});