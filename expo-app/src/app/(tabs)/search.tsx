import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Keyboard,
  type TextInputInstance,
} from "react-native";
import { Image } from "expo-image";
import { useRef, useState, useCallback, useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import QrCode01Icon from "@hugeicons/core-free-icons/QrCode01Icon";
import UserSearch01Icon from "@hugeicons/core-free-icons/UserSearch01Icon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { router } from "expo-router";
import { searchUsers, openDirectChat, type ChatUser } from "@/lib/chat";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";

function SearchResultAvatar({
  user,
  initials,
}: {
  user: ChatUser;
  initials: string;
}) {
  const { theme } = useTheme();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const avatarUrl = toAbsoluteAvatarUrl(user.avatarUrl);
  const showAvatar = Boolean(avatarUrl) && avatarUrl !== failedUrl;

  return (
    <View style={[styles.avatar, { backgroundColor: theme.accentSoft }]}>
      {showAvatar && avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          style={styles.avatarImage}
          contentFit="cover"
          recyclingKey={user.id}
          transition={120}
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        <Text
          style={[styles.avatarInitials, { color: theme.accent }]}
          maxFontSizeMultiplier={1.2}
        >
          {initials || "?"}
        </Text>
      )}
    </View>
  );
}

export default function SearchScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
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
    Keyboard.dismiss();
    Haptics.selectionAsync();
    setOpening(u.username);
    try {
      const conv = await openDirectChat(u.username);
      if (conv) {
        const fullName =
          `${conv.participant.firstName} ${conv.participant.lastName}`.trim() ||
          conv.participant.username;
        router.push(
          `/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}` as any
        );
      }
    } finally {
      setOpening(null);
    }
  };

  const openQr = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/qr" as any);
  };

  const clearSearch = () => {
    Haptics.selectionAsync();
    setQuery("");
    inputRef.current?.focus();
  };

  const trimmedQuery = query.trim();
  const isShortQuery = trimmedQuery.length < 3;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={styles.titleRow}>
          <View style={styles.titleText}>
            <Text
              style={[styles.title, { color: theme.text }]}
              maxFontSizeMultiplier={1.2}
            >
              Search
            </Text>
            <Text
              style={[styles.subtitle, { color: theme.muted }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              Find people by name or @username
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.qrButton,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={openQr}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="My QR code"
            hitSlop={4}
          >
            <HugeiconsIcon
              icon={QrCode01Icon}
              size={20}
              color={theme.accent}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
        </View>

        <View
          style={[
            styles.searchWrap,
            {
              backgroundColor: theme.surface,
              borderColor: focused ? theme.accent : theme.border,
            },
          ]}
        >
          <HugeiconsIcon
            icon={Search01Icon}
            size={18}
            color={focused ? theme.accent : theme.muted}
            strokeWidth={2.2}
          />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search users…"
            placeholderTextColor={theme.muted}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
            accessibilityLabel="Search users"
            maxFontSizeMultiplier={1.2}
          />
          {query.length > 0 ? (
            <TouchableOpacity
              style={[styles.clearButton, { backgroundColor: theme.background }]}
              onPress={clearSearch}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                size={14}
                color={theme.muted}
                strokeWidth={2.4}
              />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.accent} />
          <Text style={[styles.stateBody, { color: theme.muted }]}>
            Searching…
          </Text>
        </View>
      ) : results.length === 0 ? (
        <View style={styles.centered}>
          <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
            <HugeiconsIcon
              icon={isShortQuery ? UserSearch01Icon : Search01Icon}
              size={30}
              color={theme.accent}
              strokeWidth={1.8}
            />
          </View>
          <Text
            style={[styles.stateTitle, { color: theme.text }]}
            maxFontSizeMultiplier={1.2}
          >
            {isShortQuery
              ? "Find your people"
              : `No results for “${trimmedQuery}”`}
          </Text>
          <Text
            style={[styles.stateBody, { color: theme.muted }]}
            maxFontSizeMultiplier={1.2}
          >
            {isShortQuery
              ? "Search by name or @username. Enter at least 3 characters."
              : "Try a different name or check the spelling of the username."}
          </Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(u) => u.id ?? u.username}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.resultsHeader}>
              <Text
                style={[styles.sectionLabel, { color: theme.muted }]}
                maxFontSizeMultiplier={1.2}
              >
                People
              </Text>
              <Text
                style={[styles.resultsCount, { color: theme.muted }]}
                maxFontSizeMultiplier={1.2}
              >
                {results.length}
              </Text>
            </View>
          }
          ItemSeparatorComponent={() => <View style={styles.itemGap} />}
          renderItem={({ item }) => {
            const initials =
              `${item.firstName?.[0] ?? ""}${item.lastName?.[0] ?? ""}`.toUpperCase() ||
              item.username[0]?.toUpperCase();
            const fullName =
              `${item.firstName} ${item.lastName}`.trim() || item.username;
            const isOpening = opening === item.username;

            return (
              <TouchableOpacity
                style={[
                  styles.resultCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
                onPress={() => handleSelect(item)}
                disabled={isOpening}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={`Message ${fullName}`}
                accessibilityHint="Opens a direct chat"
                accessibilityState={{ busy: isOpening }}
              >
                <SearchResultAvatar user={item} initials={initials} />
                <View style={styles.rowBody}>
                  <Text
                    style={[styles.rowName, { color: theme.text }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                  >
                    {fullName}
                  </Text>
                  <Text
                    style={[styles.rowUsername, { color: theme.muted }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                  >
                    @{item.username}
                  </Text>
                </View>
                {isOpening ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <View
                    style={[
                      styles.messageBadge,
                      { backgroundColor: theme.accentSoft },
                    ]}
                  >
                    <HugeiconsIcon
                      icon={Message01Icon}
                      size={18}
                      color={theme.accent}
                      strokeWidth={2.2}
                    />
                  </View>
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const AVATAR_SIZE = 44;

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  titleText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: "OutfitBold",
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Outfit",
  },
  qrButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "Outfit",
    paddingVertical: 0,
  },
  clearButton: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingBottom: 80,
    gap: 10,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  stateTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
  },
  stateBody: {
    maxWidth: 280,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 100,
  },
  resultsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    paddingBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "OutfitSemiBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  resultsCount: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "OutfitMedium",
  },
  resultCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 16,
    fontFamily: "OutfitBold",
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowName: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "OutfitSemiBold",
  },
  rowUsername: {
    marginTop: 1,
    fontSize: 13,
    lineHeight: 17,
    fontFamily: "Outfit",
  },
  messageBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  itemGap: { height: 8 },
});
