import { View, StyleSheet, Text } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";

export default function ProfileScreen() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.headerRow}>
        <BackButton onPress={() => router.back()} />
      </View>
      <View style={styles.header}>
        <Image
          source={require("@/assets/images/Pinglet.png")}
          style={styles.avatar}
        />
        <Text style={[styles.name, { color: theme.text }]}>Pinglet User</Text>
      </View>
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Account
        </Text>
      </View>
      <View style={styles.content}>
        <Text style={[styles.text, { color: theme.muted }]}>
          Profile settings coming soon.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 8,
  },
  header: {
    alignItems: "center",
    paddingBottom: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
  },
  section: {
    paddingHorizontal: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  text: {
    fontSize: 16,
  },
});
