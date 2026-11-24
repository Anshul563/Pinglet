import { View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList, ActivityIndicator } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import QrCode01Icon from "@hugeicons/core-free-icons/QrCode01Icon";
import UserIcon from "@hugeicons/core-free-icons/UserIcon";
import { useTheme } from "@/context/ThemeContext";
import { router } from "expo-router";
import { useState, useCallback, useEffect } from "react";
import { searchUsers, openDirectChat, type ChatUser } from "@/lib/chat";

export default function SearchScreen() {
  const { theme } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 3) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const users = await searchUsers(trimmed);
      setResults(users);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => runSearch(query), 300);
    return () => clearTimeout(t);
  }, [query, runSearch]);

  const handleSelect = async (u: ChatUser) => {
    setOpening(u.username);
    try {
      const conv = await openDirectChat(u.username);
      if (conv) {
        const fullName = `${conv.participant.firstName} ${conv.participant.lastName}`.trim() || conv.participant.username;
        router.push(
          `/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}` as any
        );
      }
    } finally {
      setOpening(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.searchRow}>
        <View style={[styles.searchWrap, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <HugeiconsIcon icon={Search01Icon} size={18} color={theme.muted} strokeWidth={2} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search users…"
            placeholderTextColor={theme.muted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        <TouchableOpacity
          style={[styles.qrButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => router.push("/qr" as any)}
          accessibilityLabel="Scan QR code"
        >
          <HugeiconsIcon icon={QrCode01Icon} size={22} color={theme.text} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : results.length === 0 ? (
        <View style={styles.centered}>
          <HugeiconsIcon icon={UserIcon} size={48} color={theme.muted} strokeWidth={1.5} />
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            {query.trim().length < 3 ? "Type at least 3 characters to search" : "No users found"}
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(u) => u.id ?? u.username}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const initials = `${item.firstName?.[0] ?? ""}${item.lastName?.[0] ?? ""}`.toUpperCase() || item.username[0]?.toUpperCase();
            const fullName = `${item.firstName} ${item.lastName}`.trim() || item.username;
            return (
              <TouchableOpacity
                style={styles.row}
                onPress={() => handleSelect(item)}
                disabled={opening === item.username}
                activeOpacity={0.7}
              >
                <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
                  <Text style={[styles.avatarInitials, { color: theme.white }]}>{initials}</Text>
                </View>
                <View style={styles.rowBody}>
                  <Text style={[styles.rowName, { color: theme.text }]}>{fullName}</Text>
                  <Text style={[styles.rowUsername, { color: theme.muted }]}>@{item.username}</Text>
                </View>
                {opening === item.username && <ActivityIndicator size="small" color={theme.accent} />}
              </TouchableOpacity>
            );
          }}
          ItemSeparatorComponent={() => (
            <View style={[styles.separator, { backgroundColor: theme.border }]} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 52,
    paddingBottom: 12,
    gap: 10,
  },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 48,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 0,
  },
  qrButton: {
    width: 48,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Outfit" },
  listContent: { paddingHorizontal: 8, paddingBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: { fontSize: 16, fontWeight: "700", fontFamily: "OutfitBold" },
  rowBody: { flex: 1, gap: 2 },
  rowName: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  rowUsername: { fontSize: 13, fontFamily: "Outfit" },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
});