import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";

// Generic placeholder for routes that are planned but not built yet.
// Tapping back returns to the previous screen.
export default function ComingSoon() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <View style={[styles.iconWrap, { backgroundColor: theme.accentLight }]}>
          <HugeiconsIcon icon={Message01Icon} size={32} color={theme.accent} strokeWidth={2} />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>Coming soon</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>
          This screen is still being built. Check back in a future update.
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.backButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onPress={() => router.back()}
        accessibilityLabel="Go back"
      >
        <Text style={[styles.backText, { color: theme.accent }]}>Go back</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 24 },
  content: { alignItems: "center", gap: 12, maxWidth: 320 },
  iconWrap: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  title: { fontSize: 22, fontWeight: "700", fontFamily: "OutfitBold" },
  subtitle: { fontSize: 15, fontFamily: "Outfit", textAlign: "center", lineHeight: 22 },
  backButton: {
    borderWidth: 1, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 24,
  },
  backText: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
});