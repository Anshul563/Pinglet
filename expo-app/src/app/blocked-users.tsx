import { View, StyleSheet, Text, ScrollView } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { HugeiconsIcon } from "@hugeicons/react-native";
import UserBlock01Icon from "@hugeicons/core-free-icons/UserBlock01Icon";

export default function BlockedUsersScreen() {
  const { theme } = useTheme();
  const blocked: { id: string; name: string }[] = [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.headerRow}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.headerTitle, { color: theme.text }]}>Blocked Users</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {blocked.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.surface }]}>
              <HugeiconsIcon icon={UserBlock01Icon} size={32} color={theme.muted} strokeWidth={2} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No blocked users</Text>
            <Text style={[styles.emptySubtitle, { color: theme.muted }]}>
              Users you block will appear here.
            </Text>
          </View>
        ) : (
          blocked.map((u) => (
            <View key={u.id} style={[styles.row, { borderBottomColor: theme.border }]}>
              <Text style={[styles.rowLabel, { color: theme.text }]}>{u.name}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
  },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "700", fontFamily: "OutfitBold" },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32, flexGrow: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 80, gap: 12 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 18, fontWeight: "700", fontFamily: "OutfitBold" },
  emptySubtitle: { fontSize: 14, fontFamily: "Outfit", textAlign: "center" },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 16, fontFamily: "OutfitSemiBold" },
});
