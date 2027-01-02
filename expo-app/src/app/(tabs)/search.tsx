import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  Keyboard,
  type TextInputInstance,
} from "react-native";
import { useRef, useState, useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import QrCode01Icon from "@hugeicons/core-free-icons/QrCode01Icon";
import UserSearch01Icon from "@hugeicons/core-free-icons/UserSearch01Icon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import * as Haptics from "expo-haptics";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/context/ThemeContext";
import { router } from "expo-router";
import { searchUsers, openDirectChat, type ChatUser } from "@/lib/chat";
import { acceptFriendRequest, sendFriendRequest } from "@/lib/friends";
import { userProfileHref, userProfileSeedFromChatUser } from "@/lib/users";

export default function SearchScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInputInstance>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState<ChatUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [friendActionId, setFriendActionId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setLoading(false);
      return;
    }

    // Debounce keystrokes and cancel the previous request so slow, stale
    // responses cannot overwrite results for the current query.
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (controller.signal.aborted) return;
      setLoading(true);
      try {
        const users = await searchUsers(trimmed, controller.signal);
        if (!controller.signal.aborted) setResults(users);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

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
          `/chat/${conv.id}?name=${encodeURIComponent(fullName)}&firstName=${encodeURIComponent(conv.participant.firstName)}&lastName=${encodeURIComponent(conv.participant.lastName)}&username=${encodeURIComponent(u.username)}&userId=${encodeURIComponent(conv.participant.id)}&avatar=${encodeURIComponent(u.avatarUrl ?? conv.participant.avatarUrl ?? "")}` as any
        );
      }
    } finally {
      setOpening(null);
    }
  };

  const handleFriendAction = async (u: ChatUser) => {
    const status = u.friendshipStatus ?? "none";
    if (status === "friends") {
      await handleSelect(u);
      return;
    }
    if (status === "request_sent") return;

    Keyboard.dismiss();
    Haptics.selectionAsync();
    setFriendActionId(u.id);
    try {
      if (status === "request_received" && u.friendRequestId) {
        const result = await acceptFriendRequest(u.friendRequestId);
        if (!result.ok) {
          Alert.alert(
            "Couldn't accept request",
            result.message ?? "Please try again."
          );
          return;
        }
        setResults((prev) =>
          prev.map((user) =>
            user.id === u.id
              ? { ...user, friendshipStatus: "friends", friendRequestId: null }
              : user
          )
        );
        const fullName =
          `${u.firstName} ${u.lastName}`.trim() || u.username;
        Alert.alert("Friend added", `${fullName} is now your friend.`);
        return;
      }

      const result = await sendFriendRequest({ userId: u.id });
      if (!result.ok) {
        Alert.alert(
          "Couldn't send request",
          result.message ?? "Please try again."
        );
        return;
      }

      const incoming = !!result.request?.incoming;
      setResults((prev) =>
        prev.map((user) =>
          user.id === u.id
            ? {
                ...user,
                friendshipStatus: incoming ? "request_received" : "request_sent",
                friendRequestId: incoming ? result.request?.id ?? null : null,
              }
            : user
        )
      );
    } catch (e) {
      Alert.alert(
        "Something went wrong",
        (e as Error).message || "Please try again."
      );
    } finally {
      setFriendActionId(null);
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
            const friendshipStatus = item.friendshipStatus ?? "none";
            const isFriendActionBusy = friendActionId === item.id;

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
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    router.push(
                      userProfileHref(userProfileSeedFromChatUser(item)) as any
                    );
                  }}
                  disabled={isOpening}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${fullName} profile`}
                  hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                >
                  <Avatar
                    uri={item.avatarUrl}
                    initials={initials}
                    size={AVATAR_SIZE}
                    backgroundColor={theme.accentSoft}
                    textColor={theme.accent}
                    recyclingKey={item.id}
                  />
                </TouchableOpacity>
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
                {isOpening || isFriendActionBusy ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : friendshipStatus === "request_sent" ? (
                  <View
                    style={[
                      styles.friendStateBadge,
                      { backgroundColor: theme.accentSoft },
                    ]}
                  >
                    <HugeiconsIcon
                      icon={Tick02Icon}
                      size={16}
                      color={theme.accent}
                      strokeWidth={2.4}
                    />
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.friendActionBadge,
                      {
                        backgroundColor:
                          friendshipStatus === "request_received"
                            ? theme.accent
                            : theme.accentSoft,
                      },
                    ]}
                    onPress={() => {
                      void handleFriendAction(item);
                    }}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={
                      friendshipStatus === "friends"
                        ? `Message ${fullName}`
                        : friendshipStatus === "request_received"
                          ? `Accept friend request from ${fullName}`
                          : `Add ${fullName} as a friend`
                    }
                  >
                    {friendshipStatus === "request_received" ? (
                      <Text
                        style={[
                          styles.friendActionLabel,
                          { color: theme.white },
                        ]}
                      >
                        Accept
                      </Text>
                    ) : (
                      <HugeiconsIcon
                        icon={
                          friendshipStatus === "friends"
                            ? Message01Icon
                            : UserAdd01Icon
                        }
                        size={18}
                        color={theme.accent}
                        strokeWidth={2.2}
                      />
                    )}
                  </TouchableOpacity>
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
  friendStateBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  friendActionBadge: {
    minWidth: 34,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  friendActionLabel: {
    fontSize: 12,
    fontFamily: "OutfitSemiBold",
  },
  itemGap: { height: 8 },
});
