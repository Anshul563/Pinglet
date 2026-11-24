import { View, StyleSheet, TouchableOpacity, Text } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { getMyAvatarUrl } from "@/lib/avatars";
import { useState, useEffect, useCallback } from "react";
import { useFocusEffect } from "expo-router";

export function TopAppBar({ onProfilePress, onNotificationPress }: {
  onProfilePress?: () => void;
  onNotificationPress?: () => void;
}) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const url = await getMyAvatarUrl();
      setAvatarUrl(url);
    } catch {
      setAvatarUrl(null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const initials = user
    ? `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() || (user.email?.[0] ?? "?").toUpperCase()
    : "?";

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.left}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.logo}
          contentFit="contain"
        />
        <Text style={[styles.title, { color: theme.text }]}>Pinglet</Text>
      </View>
      <View style={styles.right}>
        <TouchableOpacity
          style={[
            styles.notificationButton,
            { backgroundColor: theme.surface },
          ]}
          onPress={onNotificationPress}
          accessibilityLabel="Notifications"
        >
          <HugeiconsIcon
            icon={BellIcon}
            size={22}
            color={theme.text}
            strokeWidth={2.5}
          />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.profileContainer, { backgroundColor: avatarUrl ? "transparent" : theme.accent }]}
          onPress={onProfilePress}
          accessibilityLabel="Open profile"
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.profileImage} contentFit="cover" />
          ) : (
            <Text style={[styles.profileInitials, { color: theme.white }]}>
              {initials}
            </Text>
          )}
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
    paddingVertical: 10,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  notificationButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
  },
  profileContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  profileInitials: {
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  profileImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
});