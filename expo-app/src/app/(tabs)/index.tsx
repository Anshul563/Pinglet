import { View, Text, StyleSheet, FlatList } from "react-native";
import { useTheme } from "@/context/ThemeContext";
import { TopAppBar } from "@/components/TopAppBar";
import { ChatItem } from "@/components/ChatItem";
import { router } from "expo-router";

type Chat = {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  avatar: any;
  unreadCount: number;
};

const DUMMY_CHATS: Chat[] = [
  {
    id: "1",
    name: "Sarah Chen",
    lastMessage: "Hey, are we still meeting tomorrow?",
    time: "9:41 AM",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 2,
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
  },
  {
    id: "4",
    name: "David Park",
    lastMessage: "See you at the office",
    time: "Mon",
    avatar: require("@/assets/images/Pinglet.png"),
    unreadCount: 0,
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

export default function Chats() {
  const { theme } = useTheme();
  const onProfilePress = () => {
    router.push("/profile");
  };

  const renderItem = ({ item }: { item: Chat }) => (
    <ChatItem
      chat={item}
      onPress={() => router.push(`/chat/${item.id}` as any)}
    />
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <TopAppBar onProfilePress={onProfilePress} />
      <FlatList
        data={DUMMY_CHATS}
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
