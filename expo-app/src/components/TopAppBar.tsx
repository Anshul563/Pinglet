import { View, StyleSheet, TouchableOpacity, Text } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "@/context/ThemeContext";

export function TopAppBar({ onProfilePress }: { onProfilePress?: () => void }) {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.left}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.logo}
        />
        <Text style={[styles.title, { color: theme.text }]}>Pinglet</Text>
      </View>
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
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 42,
    paddingBottom: 12,
    height: 72,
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
