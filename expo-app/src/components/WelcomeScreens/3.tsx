import { StyleSheet, Text, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiFileIcon from "@hugeicons/core-free-icons/AiFileIcon";
import { useTheme } from "@/context/ThemeContext";

export default function WelcomeScreen3() {
  const { theme } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.iconWrapper}>
        <HugeiconsIcon
          icon={AiFileIcon}
          size={80}
          color={theme.accent}
          strokeWidth={2.5}
        />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>
        Organize your notes
      </Text>
      <Text style={[styles.description, { color: theme.muted }]}>
        Capture ideas and keep them synced across your devices.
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
