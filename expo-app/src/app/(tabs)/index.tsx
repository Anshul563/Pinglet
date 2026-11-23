import { View, Text, StyleSheet, FlatList, TouchableOpacity } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AddCircleIcon from "@hugeicons/core-free-icons/AddCircleIcon";
import { useTheme } from "@/context/ThemeContext";
import { TopAppBar } from "@/components/TopAppBar";
import { ChatItem } from "@/components/ChatItem";
import { router } from "expo-router";
import React from "react";

type Chat = {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  avatar: any;
  unreadCount: number;
  favorite?: boolean;
  group?: boolean;
};

const DUMMY_CHATS: Chat[] = [
  {
    id: "1",
    name: "Sarah Chen",
    lastMessage: "Hey, are we still meeting tomorrow?",
    time: "9:41 AM",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 2,
    favorite: true,
  },
  {
    id: "2",
    name: "Mike Rodriguez",
    lastMessage: "Can you send me the notes from today?",
    time: "Yesterday",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 0,
  },
  {
    id: "3",
    name: "Emily Watson",
    lastMessage: "That looks great! Thanks!",
    time: "Yesterday",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 1,
    favorite: true,
  },
  {
    id: "4",
    name: "Design Team",
    lastMessage: "New mockups are ready for review",
    time: "Mon",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 0,
    group: true,
  },
  {
    id: "5",
    name: "Lisa Thompson",
    lastMessage: "Did you see the latest update?",
    time: "Mon",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 3,
  },
];

type Filter = "all" | "unread" | "favorite" | "groups";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "favorite", label: "Favorite" },
  { key: "groups", label: "Groups" },
];

export default function Chats() {
  const { theme } = useTheme();
  const [filter, setFilter] = React.useState<Filter>("all");

  const onProfilePress = () => {
    router.push("/profile");
  };

  const onCreateChat = () => {
    router.push("/chat/new" as any);
  };

  const filteredChats = DUMMY_CHATS.filter((chat) => {
    if (filter === "unread") return chat.unreadCount > 0;
    if (filter === "favorite") return chat.favorite === true;
    if (filter === "groups") return chat.group === true;
    return true;
  });

  const renderItem = ({ item }: { item: Chat }) => (
    <ChatItem
      chat={item}
      onPress={() => router.push(`/chat/${item.id}` as any)}
    />
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <TopAppBar onProfilePress={onProfilePress} />
      <View style={styles.filtersContainer}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[
                styles.filterPill,
                active && styles.filterPillActive,
              ]}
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
          style={[
            styles.createButton,
            { backgroundColor: theme.accent },
          ]}
          onPress={onCreateChat}
          accessibilityLabel="Create new chat"
        >
          <HugeiconsIcon
            icon={AddCircleIcon}
            size={20}
            color={theme.white}
            strokeWidth={2.5}
          />
        </TouchableOpacity>
      </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#B8B8B8",
    backgroundColor: "transparent",
  },
  filterPillActive: {
    backgroundColor: "#1A1A1A",
    borderColor: "#A828F5",
  },
  filterLabel: {
    fontSize: 14,
    fontFamily: "Outfit",
    fontWeight: "500",
  },
  filterLabelActive: {
    fontWeight: "600",
  },
  createButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  listContent: {
    paddingBottom: 100,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 100,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: "Outfit",
  },
});
