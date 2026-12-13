import { View, StyleSheet, TouchableOpacity, Text } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { useNotificationStore } from "@/stores/notificationStore";
import { useState } from "react";

export function TopAppBar({
  onProfilePress,
  onNotificationPress,
}: {
  onProfilePress?: () => void;
  onNotificationPress?: () => void;
}) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const unseenCount = useNotificationStore((s) => s.unseenCount);
  const avatarUrl = user?.avatarUrl ?? null;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showAvatar = !!avatarUrl && avatarUrl !== failedUrl;

  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() ||
      (user.email?.[0] ?? "?").toUpperCase()
    : "?";
  const greeting = user?.firstName ? `Hey, ${user.firstName}` : "Welcome back";

  const handleNotificationPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onNotificationPress?.();
  };

  const handleProfilePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onProfilePress?.();
  };

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.left}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={[styles.logo, { tintColor: theme.accent }]}
          contentFit="contain"
        />
        <View style={styles.brand}>
          <Text
            style={[styles.title, { color: theme.text }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            Pinglet
          </Text>
          <Text
            style={[styles.subtitle, { color: theme.muted }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            {greeting}
          </Text>
        </View>
      </View>

      <View style={styles.right}>
        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={handleNotificationPress}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          hitSlop={4}
        >
          <HugeiconsIcon
            icon={BellIcon}
            size={20}
            color={theme.text}
            strokeWidth={2.2}
          />
          {unseenCount > 0 ? (
            <View
              style={[
                styles.unreadBadge,
                { backgroundColor: theme.accent, borderColor: theme.background },
              ]}
            >
              <Text style={[styles.unreadBadgeText, { color: theme.white }]}>
                {unseenCount > 9 ? "9+" : unseenCount}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.avatarRing, { borderColor: theme.accent }]}
          onPress={handleProfilePress}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          hitSlop={4}
        >
          <View style={[styles.avatarInner, { backgroundColor: theme.accent }]}>
            {showAvatar ? (
              <Image
                source={{ uri: avatarUrl }}
                style={styles.avatarImage}
                contentFit="cover"
                onError={() => setFailedUrl(avatarUrl)}
              />
            ) : (
              <Text style={[styles.avatarInitials, { color: theme.white }]}>
                {initials}
              </Text>
            )}
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  left: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 12,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
  },
  brand: {
    flexShrink: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 23,
    lineHeight: 27,
    fontFamily: "OutfitBold",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: "OutfitMedium",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  unreadBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontFamily: "OutfitBold",
  },
  avatarRing: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    overflow: "hidden",
  },
  avatarInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 14,
    fontFamily: "OutfitBold",
  },
});
