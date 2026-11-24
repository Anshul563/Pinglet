import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Add01Icon from "@hugeicons/core-free-icons/Add01Icon";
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

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <TopAppBar onProfilePress={onProfilePress} onNotificationPress={onNotificationPress} />
      <View style={styles.filtersContainer}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text
                style={[
                  styles.filterLabel,
                  active && styles.filterLabelActive,
                  { color: active ? theme.accent : theme.muted },
                ]}
              >
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={styles.createButton}
          onPress={onCreateChat}
          accessibilityLabel="Create new chat"
        >
          <HugeiconsIcon icon={Add01Icon} size={20} color={theme.muted} strokeWidth={1.7} />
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
  filtersContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#B8B8B8",
    backgroundColor: "transparent",
  },
  filterPillActive: {
    backgroundColor: "#1A1A1A",
    borderColor: "#A828F5",
  },
  filterLabel: { fontSize: 14, fontFamily: "Outfit", fontWeight: "500" },
  filterLabelActive: { fontWeight: "600" },
  createButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
    borderWidth: 1,
    borderColor: "#B8B8B8",
  },
  listContent: { paddingBottom: 100 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { fontSize: 16, fontFamily: "Outfit" },
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
});