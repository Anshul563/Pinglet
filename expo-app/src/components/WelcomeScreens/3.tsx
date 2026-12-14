import { StyleSheet, Text, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import CameraAdd01Icon from "@hugeicons/core-free-icons/CameraAdd01Icon";
import { useTheme } from "@/context/ThemeContext";

export default function WelcomeScreen3() {
  const { theme } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.iconWrapper}>
        <HugeiconsIcon
          icon={CameraAdd01Icon}
          size={80}
          color={theme.accent}
          strokeWidth={2.5}
        />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>
        Share quick moments
      </Text>
      <Text style={[styles.description, { color: theme.muted }]}>
        Post photos, videos, text, or voice pings for friends to view.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  iconWrapper: {
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    fontFamily: "OutfitBold",
    textAlign: "center",
    marginBottom: 12,
  },
  description: {
    fontSize: 16,
    fontFamily: "Outfit",
    textAlign: "center",
    lineHeight: 24,
  },
});
