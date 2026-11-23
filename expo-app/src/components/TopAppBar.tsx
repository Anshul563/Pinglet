import { View, StyleSheet, TouchableOpacity, Text } from "react-native";
import { Image } from "expo-image";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import { useTheme } from "@/context/ThemeContext";

export function TopAppBar({ onProfilePress, onNotificationPress }: {
  onProfilePress?: () => void;
  onNotificationPress?: () => void;
}) {
  const { theme } = useTheme();

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.left}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.logo}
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
          style={[styles.profileContainer, { backgroundColor: theme.surface }]}
          onPress={onProfilePress}
          accessibilityLabel="Open profile"
        >
          <Image
            source={require("@/assets/images/Pinglet.png")}
            style={styles.profile}
          />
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
    paddingVertical: 8,
  },
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  notificationButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  profileContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: "hidden",
  },
  profile: {
    width: "100%",
    height: "100%",
  },
});
