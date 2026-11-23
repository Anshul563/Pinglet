import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/context/ThemeContext";

type Chat = {
  id: string;
  name: string;
  lastMessage: string;
  time: string;
  avatar: any;
  unreadCount: number;
};

export function ChatItem({ chat, onPress }: { chat: Chat; onPress: () => void }) {
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      style={[
        styles.row,
        chat.unreadCount > 0 && styles.unreadRow,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={styles.avatarWrapper}>
        <Image source={chat.avatar} style={styles.avatar} />
        {chat.unreadCount > 0 && (
          <View style={[styles.badge, { backgroundColor: theme.accent }]}>
            <Text style={[styles.badgeText, { color: theme.white }]}>
              {chat.unreadCount}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text style={[styles.name, { color: theme.text }]}>{chat.name}</Text>
          <Text style={[styles.time, { color: theme.muted }]}>{chat.time}</Text>
        </View>
        <Text
          style={[styles.preview, { color: theme.muted }]}
          numberOfLines={1}
        >
          {chat.lastMessage}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    
  },
  unreadRow: {
    backgroundColor: "#1A1A1A",
  },
  avatarWrapper: {
    position: "relative",
    width: 52,
    height: 52,
    marginRight: 12,
  },
  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 26,
  },
  badge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#1A1A1A",
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  body: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
  time: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  preview: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
});
