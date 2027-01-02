import { View, StyleSheet, Text, ActivityIndicator, TextInput, TouchableOpacity } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { openDirectChat, searchUsers, type ChatUser } from "@/lib/chat";
import React, { useEffect, useState } from "react";

export default function NewChatScreen() {
  const { username } = useLocalSearchParams<{ username?: string }>();
  const { theme } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChatUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = Array.isArray(username) ? username[0] : username;

  useEffect(() => {
    if (!name) return;
    let cancelled = false;
    setOpening(true);
    (async () => {
      try {
        const conv = await openDirectChat(name);
        if (cancelled) return;
        if (conv) {
          const fullName = `${conv.participant.firstName} ${conv.participant.lastName}`.trim() || conv.participant.username;
          router.replace(`/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}&username=${encodeURIComponent(name)}&userId=${encodeURIComponent(conv.participant.id)}&avatar=${encodeURIComponent(conv.participant.avatarUrl ?? "")}` as any);
        } else {
          setError("Could not open chat with this user.");
          setOpening(false);
        }
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setOpening(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [name]);

  const doSearch = async () => {
    if (query.trim().length < 3) {
      setError("Enter at least 3 characters.");
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const users = await searchUsers(query.trim());
      setResults(users);
      if (users.length === 0) setError("No users found.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const openWith = async (u: ChatUser) => {
    setOpening(true);
    setError(null);
    try {
      const conv = await openDirectChat(u.username);
      if (conv) {
        const fullName = `${conv.participant.firstName} ${conv.participant.lastName}`.trim() || conv.participant.username;
        router.replace(`/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}&username=${encodeURIComponent(u.username)}&userId=${encodeURIComponent(conv.participant.id)}&avatar=${encodeURIComponent(u.avatarUrl ?? conv.participant.avatarUrl ?? "")}` as any);
      } else {
        setError("Could not open chat with this user.");
        setOpening(false);
      }
    } catch (e) {
      setError((e as Error).message);
      setOpening(false);
    }
  };

  if (name || opening) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <BackButton onPress={() => router.back()} />
        </View>
        <View style={styles.centered}>
          {error ? (
            <Text style={[styles.text, { color: theme.muted }]}>{error}</Text>
          ) : (
            <>
              <ActivityIndicator color={theme.accent} />
              <Text style={[styles.text, { color: theme.muted }]}>Opening chat…</Text>
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <BackButton onPress={() => router.back()} />
        <Text style={[styles.title, { color: theme.text }]}>New chat</Text>
      </View>
      <View style={styles.searchRow}>
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          placeholder="Search by username"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={theme.muted}
          onSubmitEditing={doSearch}
        />
        <TouchableOpacity
          style={[styles.searchButton, { backgroundColor: theme.accent }]}
          onPress={doSearch}
          disabled={searching}
        >
          <Text style={[styles.searchButtonText, { color: theme.white }]}>
            {searching ? "…" : "Search"}
          </Text>
        </TouchableOpacity>
      </View>
      {error ? (
        <Text style={[styles.errorText, { color: theme.muted }]}>{error}</Text>
      ) : null}
      <View style={styles.results}>
        {results.map((u) => (
          <TouchableOpacity
            key={u.id}
            style={[styles.resultRow, { borderBottomColor: theme.border }]}
            onPress={() => openWith(u)}
          >
            <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
              <Text style={[styles.avatarText, { color: theme.white }]}>
                {(u.firstName?.[0] ?? u.username?.[0] ?? "?").toUpperCase()}
                {(u.lastName?.[0] ?? "").toUpperCase()}
              </Text>
            </View>
            <View style={styles.resultInfo}>
              <Text style={[styles.resultName, { color: theme.text }]}>
                {`${u.firstName} ${u.lastName}`.trim() || u.username}
              </Text>
              <Text style={[styles.resultUsername, { color: theme.muted }]}>@{u.username}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 52, paddingBottom: 8, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontSize: 18, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  searchRow: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  searchButton: { paddingHorizontal: 16, borderRadius: 12, justifyContent: "center" },
  searchButtonText: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  errorText: { paddingHorizontal: 16, marginTop: 8, fontSize: 14, fontFamily: "Outfit" },
  results: { marginTop: 8 },
  resultRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 16, fontWeight: "700", fontFamily: "OutfitBold" },
  resultInfo: { flex: 1 },
  resultName: { fontSize: 15, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  resultUsername: { fontSize: 13, fontFamily: "Outfit", marginTop: 2 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  text: { fontSize: 16, fontFamily: "Outfit" },
});