import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

type Chat = {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  lastMessage: string;
  time: string;
  avatar?: any;
  unreadCount: number;
  online?: boolean;
};

export function ChatItem({ chat, onPress }: { chat: Chat; onPress: () => void }) {
  const { theme } = useTheme();

  const initials = (
    (chat.firstName?.[0] ?? chat.name?.[0] ?? "") +
    (chat.lastName?.[0] ?? "")
  ).toUpperCase();

  const unread = chat.unreadCount > 0;
  const preview = chat.lastMessage?.trim() || "No messages yet";
  const hasMessage = Boolean(chat.lastMessage?.trim());
  const countLabel = chat.unreadCount > 99 ? "99+" : String(chat.unreadCount);

  const handlePress = () => {
    Haptics.selectionAsync();
    onPress();
  };

  return (
    <TouchableOpacity
      style={[
        styles.row,
        unread && { backgroundColor: theme.accentSoft },
      ]}
      onPress={handlePress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={`${chat.name}${unread ? `, ${chat.unreadCount} unread` : ""}. ${preview}`}
      accessibilityHint="Opens this chat"
    >
      <View style={styles.avatarWrap}>
        <View
          style={[
            styles.avatar,
            {
              backgroundColor: unread ? theme.accent : theme.surface,
              borderColor: unread ? "transparent" : theme.border,
            },
          ]}
        >
          {chat.avatar ? (
            <Image source={chat.avatar} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <Text
              style={[
                styles.avatarInitials,
                { color: unread ? theme.white : theme.accent },
              ]}
              maxFontSizeMultiplier={1.2}
            >
              {initials || "?"}
            </Text>
          )}
        </View>
        {chat.online ? (
          <View
            style={[
              styles.onlineDot,
              { borderColor: unread ? theme.accentSoft : theme.background },
            ]}
          />
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.name,
              {
                color: theme.text,
                fontFamily: unread ? "OutfitBold" : "OutfitSemiBold",
              },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {chat.name}
          </Text>
          {chat.time ? (
            <Text
              style={[
                styles.time,
                {
                  color: unread ? theme.accent : theme.muted,
                  fontFamily: unread ? "OutfitSemiBold" : "OutfitMedium",
                },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {chat.time}
            </Text>
          ) : null}
        </View>

        <View style={styles.previewRow}>
          <Text
            style={[
              styles.preview,
              {
                color: unread && hasMessage ? theme.text : theme.muted,
                fontFamily: unread && hasMessage ? "OutfitMedium" : "Outfit",
              },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {preview}
          </Text>
          {unread ? (
            <View style={[styles.countPill, { backgroundColor: theme.accent }]}>
              <Text
                style={[styles.countText, { color: theme.white }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {countLabel}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const AVATAR_SIZE = 46;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    marginRight: 12,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  onlineDot: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    borderWidth: 2,
    backgroundColor: "#22C55E",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 17,
    fontFamily: "OutfitBold",
  },
  body: {
    flex: 1,
    justifyContent: "center",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 3,
  },
  name: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  time: {
    fontSize: 12,
    lineHeight: 16,
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  preview: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  countPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: "OutfitBold",
  },
});
