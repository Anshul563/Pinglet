import { memo } from "react";
import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import * as Haptics from "expo-haptics";
import { HugeiconsIcon } from "@hugeicons/react-native";
import PinIcon from "@hugeicons/core-free-icons/PinIcon";
import StarIcon from "@hugeicons/core-free-icons/StarIcon";
import BellOffIcon from "@hugeicons/core-free-icons/BellOffIcon";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/context/ThemeContext";

type Chat = {
  id: string;
  participantId: string;
  name: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  lastMessage: string;
  time: string;
  avatarUrl?: string | null;
  unreadCount: number;
  lastMessageIsMine?: boolean;
  online?: boolean;
  pinned?: boolean;
  favorite?: boolean;
  muted?: boolean;
};

export const ChatItem = memo(function ChatItem({
  chat,
  onPress,
  onLongPress,
  onAvatarPress,
}: {
  chat: Chat;
  onPress: (chat: Chat) => void;
  onLongPress?: (chat: Chat) => void;
  onAvatarPress?: (chat: Chat) => void;
}) {
  const { theme } = useTheme();

  const initials = (
    (chat.firstName?.[0] ?? chat.name?.[0] ?? "") +
    (chat.lastName?.[0] ?? "")
  ).toUpperCase();

  const unread = chat.unreadCount > 0;
  const previewText = chat.lastMessage?.trim();
  const preview = previewText
    ? chat.lastMessageIsMine
      ? `You: ${previewText}`
      : previewText
    : "No messages yet";
  const countLabel = chat.unreadCount > 99 ? "99+" : String(chat.unreadCount);

  const handlePress = () => {
    Haptics.selectionAsync();
    onPress(chat);
  };

  const handleLongPress = () => {
    if (!onLongPress) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onLongPress(chat);
  };

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      delayLongPress={350}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${chat.name}${unread ? `, ${chat.unreadCount} unread` : ""}${chat.muted ? ", muted" : ""}${chat.pinned ? ", pinned" : ""}${chat.favorite ? ", favorite" : ""}. ${preview}`}
      accessibilityHint={
        onLongPress
          ? "Opens this chat. Long press for pin, mute, nickname and delete options"
          : "Opens this chat"
      }
    >
      <TouchableOpacity
        style={styles.avatarWrap}
        onPress={() => {
          if (!onAvatarPress) return;
          Haptics.selectionAsync();
          onAvatarPress(chat);
        }}
        disabled={!onAvatarPress}
        activeOpacity={0.75}
        accessibilityRole={onAvatarPress ? "button" : undefined}
        accessibilityLabel={onAvatarPress ? `Open ${chat.name} profile` : undefined}
        hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      >
        <Avatar
          uri={chat.avatarUrl}
          initials={initials}
          size={AVATAR_SIZE}
          backgroundColor={theme.accentSoft}
          textColor={theme.accent}
          recyclingKey={chat.id}
          textStyle={styles.avatarInitials}
        />
        {chat.online ? (
          <View
            style={[styles.onlineDot, { borderColor: theme.background }]}
          />
        ) : null}
      </TouchableOpacity>

      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text
            style={[
              styles.name,
              {
                color: theme.text,
                fontFamily: unread ? "OutfitSemiBold" : "OutfitMedium",
              },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {chat.name}
          </Text>
          {chat.pinned || chat.favorite || chat.muted ? (
            <View style={styles.badges}>
              {chat.pinned ? (
                <HugeiconsIcon
                  icon={PinIcon}
                  size={13}
                  color={theme.accent}
                  strokeWidth={2.2}
                />
              ) : null}
              {chat.favorite ? (
                <HugeiconsIcon
                  icon={StarIcon}
                  size={13}
                  color={theme.accent}
                  strokeWidth={2.2}
                />
              ) : null}
              {chat.muted ? (
                <HugeiconsIcon
                  icon={BellOffIcon}
                  size={13}
                  color={theme.muted}
                  strokeWidth={2.2}
                />
              ) : null}
            </View>
          ) : null}
          {chat.time ? (
            <Text
              style={[
                styles.time,
                {
                  color: unread ? theme.accent : theme.muted,
                  fontFamily: unread ? "OutfitSemiBold" : "Outfit",
                },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {chat.time}
            </Text>
          ) : null}
        </View>

        <View style={styles.bottomRow}>
          <Text
            style={[
              styles.preview,
              {
                color: unread ? theme.text : theme.muted,
                fontFamily: unread ? "OutfitMedium" : "Outfit",
              },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {preview}
          </Text>
          {unread ? (
            <View
              style={[
                styles.countPill,
                {
                  backgroundColor: chat.muted ? theme.muted : theme.accent,
                },
              ]}
            >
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
});

const AVATAR_SIZE = 46;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    marginRight: 12,
  },
  avatarInitials: {
    fontFamily: "OutfitSemiBold",
  },
  onlineDot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    backgroundColor: "#22C55E",
  },
  body: {
    flex: 1,
    justifyContent: "center",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  badges: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  time: {
    fontSize: 12,
    lineHeight: 16,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 2,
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
