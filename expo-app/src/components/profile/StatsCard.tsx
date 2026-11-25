import React from "react";
import { View, StyleSheet, Text } from "react-native";
import { useTheme } from "@/context/ThemeContext";

export function StatsCard({
  friends,
  notes,
  memberSince,
}: {
  friends: number;
  notes: number;
  memberSince: string | null;
}) {
  const { theme } = useTheme();
  const divider = { width: StyleSheet.hairlineWidth, backgroundColor: theme.border, marginVertical: 8 };
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.row}>
        <View style={styles.col}>
          <Text style={[styles.value, { color: theme.text }]}>{friends}</Text>
          <Text style={[styles.label, { color: theme.muted }]}>Friends</Text>
        </View>
        <View style={divider} />
        <View style={styles.col}>
          <Text style={[styles.value, { color: theme.text }]}>{notes}</Text>
          <Text style={[styles.label, { color: theme.muted }]}>Notes</Text>
        </View>
        <View style={divider} />
        <View style={styles.col}>
          <Text style={[styles.value, { color: theme.text }]}>{memberSince ?? "—"}</Text>
          <Text style={[styles.label, { color: theme.muted }]}>Member since</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, paddingVertical: 16, paddingHorizontal: 8, marginHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center" },
  col: { flex: 1, alignItems: "center" },
  value: { fontSize: 20, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  label: { fontSize: 12, marginTop: 2, fontFamily: "Outfit" },
});
