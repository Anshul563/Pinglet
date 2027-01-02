import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputInstance,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { useShareIntentContext } from "expo-share-intent";
import * as Haptics from "expo-haptics";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import {
  getConversations,
  openDirectChat,
  searchUsers,
  type ChatConversation,
  type ChatUser,
} from "@/lib/chat";
import { loadCachedConversations } from "@/lib/conversationCache";
import { prefetchAblyToken } from "@/lib/ably";
import {
  sendSharedImage,
  useShareIntentStore,
  type SharedImage,
} from "@/lib/shareIntent";

type Recipient = {
  id: string;
  username: string;
  name: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  conversationId: string | null;
  subtitle: string;
};

type Row =
  | { type: "section"; key: string; label: string }
  | { type: "recipient"; key: string; recipient: Recipient };

function fullName(firstName: string, lastName: string, fallback: string): string {
  return `${firstName} ${lastName}`.trim() || fallback;
}

function conversationToRecipient(conversation: ChatConversation): Recipient {
  const { participant } = conversation;
  const name = fullName(
    participant.firstName,
    participant.lastName,
    participant.username
  );
  return {
    id: participant.id,
    username: participant.username,
    name,
    firstName: participant.firstName,
    lastName: participant.lastName,
    avatarUrl: participant.avatarUrl ?? null,
    conversationId: conversation.id,
    subtitle:
      conversation.lastMessage?.trim() || `@${participant.username}`,
  };
}

function userToRecipient(user: ChatUser): Recipient {
  return {
    id: user.id,
    username: user.username,
    name: fullName(user.firstName, user.lastName, user.username),
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl ?? null,
    conversationId: null,
    subtitle: `@${user.username}`,
  };
}

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function PreviewStrip({ images }: { images: SharedImage[] }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.previewCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={styles.previewHeader}>
        <Text
          style={[styles.previewCount, { color: theme.text }]}
          maxFontSizeMultiplier={1.2}
        >
          {images.length} photo{images.length === 1 ? "" : "s"}
        </Text>
        <Text
          style={[styles.previewHint, { color: theme.muted }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          Choose a chat to send
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.previewRow}
      >
        {images.map((image) => (
          <Image
            key={image.id}
            source={{ uri: image.uri }}
            style={[styles.previewImage, { backgroundColor: theme.accentSoft }]}
            contentFit="cover"
            transition={100}
          />
        ))}
      </ScrollView>
    </View>
  );
}

export default function ShareScreen() {
  const { theme } = useTheme();
  const { user, isAuthenticated, isLoading } = useAuth();
  const { isReady: shareIntentReady } = useShareIntentContext();
  const images = useShareIntentStore((state) => state.images);
  const preparing = useShareIntentStore((state) => state.preparing);
  const removeSharedImage = useShareIntentStore((state) => state.removeImage);
  const clearSharedImages = useShareIntentStore((state) => state.clearImages);

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loadingChats, setLoadingChats] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [userResults, setUserResults] = useState<ChatUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const inputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    sendingRef.current = sending;
  }, [sending]);

  useEffect(() => {
    if (!user?.id) {
      setLoadingChats(false);
      return;
    }
    let cancelled = false;
    setLoadingChats(true);
    setLoadError(null);
    (async () => {
      const cached = await loadCachedConversations(user.id);
      if (cancelled) return;
      if (cached.length > 0) {
        setConversations(cached);
        setLoadingChats(false);
      }
      const fresh = await getConversations();
      if (cancelled) return;
      if (fresh) {
        setConversations(fresh);
        setLoadError(null);
      } else if (cached.length === 0) {
        setLoadError("Couldn't load your chats. Search for a username instead.");
      }
      setLoadingChats(false);
    })().catch(() => {
      if (!cancelled) {
        setLoadingChats(false);
        setLoadError("Couldn't load your chats. Search for a username instead.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setUserResults([]);
      setSearchingUsers(false);
      return;
    }
    const controller = new AbortController();
    setSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchUsers(trimmed, controller.signal);
        if (!controller.signal.aborted) setUserResults(results);
      } catch {
        if (!controller.signal.aborted) setUserResults([]);
      } finally {
        if (!controller.signal.aborted) setSearchingUsers(false);
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const cancelShare = useCallback(() => {
    if (sendingRef.current) return;
    clearSharedImages();
    router.replace(isAuthenticated ? "/(tabs)" : "/welcome");
  }, [clearSharedImages, isAuthenticated]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (sendingRef.current) return true;
        cancelShare();
        return true;
      }
    );
    return () => subscription.remove();
  }, [cancelShare]);

  const openChat = useCallback((conversationId: string, participant: ChatUser) => {
    prefetchAblyToken(conversationId);
    const name = fullName(
      participant.firstName,
      participant.lastName,
      participant.username
    );
    router.replace(
      `/chat/${conversationId}?name=${encodeURIComponent(name)}&firstName=${encodeURIComponent(participant.firstName)}&lastName=${encodeURIComponent(participant.lastName)}&username=${encodeURIComponent(participant.username)}&userId=${encodeURIComponent(participant.id)}&avatar=${encodeURIComponent(participant.avatarUrl ?? "")}` as any
    );
  }, []);

  const handleSelectRecipient = useCallback(
    async (recipient: Recipient) => {
      if (sendingRef.current) return;
      const pending = useShareIntentStore.getState().images;
      if (pending.length === 0) return;

      Keyboard.dismiss();
      Haptics.selectionAsync();
      sendingRef.current = true;
      setSending(true);
      setError(null);
      setProgress({ current: 0, total: pending.length });

      let conversationId = recipient.conversationId;
      let participant: ChatUser = {
        id: recipient.id,
        username: recipient.username,
        firstName: recipient.firstName,
        lastName: recipient.lastName,
        avatarUrl: recipient.avatarUrl,
      };

      try {
        if (!conversationId) {
          const conversation = await openDirectChat(recipient.username);
          if (!conversation) {
            throw new Error("Could not start a chat with this user.");
          }
          conversationId = conversation.id;
          participant = conversation.participant;
        }

        let sentCount = 0;
        let failedCount = 0;
        for (const [index, image] of pending.entries()) {
          setProgress({ current: index + 1, total: pending.length });
          try {
            await sendSharedImage(conversationId, image);
            sentCount += 1;
            removeSharedImage(image.id);
          } catch (sendError) {
            console.warn("Could not send shared image", sendError);
            failedCount += 1;
          }
        }

        if (sentCount > 0 && failedCount === 0) {
          clearSharedImages();
          sendingRef.current = false;
          setSending(false);
          openChat(conversationId, participant);
          return;
        }

        sendingRef.current = false;
        setSending(false);

        if (sentCount > 0) {
          const targetId = conversationId;
          Alert.alert(
            "Some photos weren't sent",
            `Sent ${sentCount} of ${pending.length} photos.`,
            [
              { text: "Try again", style: "cancel" },
              {
                text: "Open chat",
                onPress: () => {
                  clearSharedImages();
                  openChat(targetId, participant);
                },
              },
            ]
          );
          return;
        }

        setError(
          "Could not send your photos. Check your connection and try again."
        );
      } catch (selectionError) {
        console.warn("Could not send to selected chat", selectionError);
        sendingRef.current = false;
        setSending(false);
        setError(
          (selectionError as Error).message ||
            "Could not send your photos. Please try again."
        );
      }
    },
    [clearSharedImages, openChat, removeSharedImage]
  );

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.replace(/^@/, "").toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter((conversation) => {
      const participant = conversation.participant;
      const haystack =
        `${participant.firstName} ${participant.lastName} ${participant.username}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [conversations, normalizedQuery]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (filteredConversations.length > 0) {
      out.push({
        type: "section",
        key: "section-chats",
        label: normalizedQuery ? "Chats" : "Recent chats",
      });
      for (const conversation of filteredConversations) {
        out.push({
          type: "recipient",
          key: `chat-${conversation.id}`,
          recipient: conversationToRecipient(conversation),
        });
      }
    }

    const existingUsernames = new Set(
      conversations.map((conversation) =>
        conversation.participant.username.toLowerCase()
      )
    );
    const extras =
      trimmedQuery.length >= 3
        ? userResults.filter(
            (result) => !existingUsernames.has(result.username.toLowerCase())
          )
        : [];
    if (extras.length > 0) {
      out.push({ type: "section", key: "section-people", label: "People" });
      for (const result of extras) {
        out.push({
          type: "recipient",
          key: `user-${result.id}`,
          recipient: userToRecipient(result),
        });
      }
    }
    return out;
  }, [
    conversations,
    filteredConversations,
    normalizedQuery,
    trimmedQuery,
    userResults,
  ]);

  const renderRow = useCallback(
    ({ item }: { item: Row }) => {
      if (item.type === "section") {
        return (
          <Text
            style={[styles.sectionLabel, { color: theme.muted }]}
            maxFontSizeMultiplier={1.2}
          >
            {item.label}
          </Text>
        );
      }
      const recipient = item.recipient;
      return (
        <TouchableOpacity
          style={styles.recipientRow}
          activeOpacity={0.75}
          onPress={() => void handleSelectRecipient(recipient)}
          disabled={sending}
          accessibilityRole="button"
          accessibilityLabel={`Send to ${recipient.name}`}
          accessibilityHint="Sends the shared photos to this chat"
        >
          <Avatar
            uri={recipient.avatarUrl}
            initials={initialsFor(recipient.name)}
            size={46}
            recyclingKey={recipient.avatarUrl ?? recipient.id}
          />
          <View style={styles.recipientInfo}>
            <Text
              style={[styles.recipientName, { color: theme.text }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {recipient.name}
            </Text>
            <Text
              style={[styles.recipientSubtitle, { color: theme.muted }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {recipient.subtitle}
            </Text>
          </View>
        </TouchableOpacity>
      );
    },
    [handleSelectRecipient, sending, theme.muted, theme.text]
  );

  const loading =
    isLoading ||
    (!shareIntentReady && Platform.OS !== "web") ||
    preparing;

  if (loading) {
    return (
      <View
        style={[styles.centered, { backgroundColor: theme.background }]}
      >
        <ActivityIndicator color={theme.accent} />
        <Text style={[styles.centeredText, { color: theme.muted }]}>
          Preparing your photos…
        </Text>
      </View>
    );
  }

  if (images.length === 0) {
    return (
      <SafeAreaView
        edges={["top", "bottom"]}
        style={[styles.centered, { backgroundColor: theme.background }]}
      >
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          Nothing to share
        </Text>
        <Text style={[styles.centeredText, { color: theme.muted }]}>
          Pick a photo in your gallery, tap Share, then choose Pinglet.
        </Text>
        <TouchableOpacity
          style={[styles.primaryButton, { backgroundColor: theme.accent }]}
          onPress={() =>
            router.replace(isAuthenticated ? "/(tabs)" : "/welcome")
          }
          activeOpacity={0.85}
        >
          <Text style={[styles.primaryButtonText, { color: theme.white }]}>
            Go to Pinglet
          </Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!isAuthenticated) {
    return (
      <SafeAreaView
        edges={["top", "bottom"]}
        style={[styles.container, { backgroundColor: theme.background }]}
      >
        <View style={styles.gateHeader}>
          <TouchableOpacity
            style={[
              styles.iconButton,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={cancelShare}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Cancel sharing"
            hitSlop={6}
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={20}
              color={theme.text}
              strokeWidth={2.4}
            />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            Share to Pinglet
          </Text>
        </View>
        <View style={styles.gateContent}>
          <PreviewStrip images={images} />
          <Text style={[styles.gateTitle, { color: theme.text }]}>
            Sign in to send your photos
          </Text>
          <Text style={[styles.gateBody, { color: theme.muted }]}>
            Your photos will be waiting right here after you sign in.
          </Text>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: theme.accent }]}
            onPress={() => router.push("/login")}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Sign in"
          >
            <Text style={[styles.primaryButtonText, { color: theme.white }]}>
              Sign in
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.secondaryButton,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={() => router.push("/create-account")}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Create an account"
          >
            <Text style={[styles.secondaryButtonText, { color: theme.text }]}>
              Create account
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const emptyMessage = normalizedQuery
    ? searchingUsers
      ? "Searching…"
      : "No chats or people found."
    : loadError ?? "No chats yet. Search by username to start one.";

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={[
            styles.iconButton,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={cancelShare}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Cancel sharing"
          hitSlop={6}
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            size={20}
            color={theme.text}
            strokeWidth={2.4}
          />
        </TouchableOpacity>
        <View style={styles.headerText}>
          <Text
            style={[styles.headerTitle, { color: theme.text }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            Share to Pinglet
          </Text>
          <Text
            style={[styles.headerSubtitle, { color: theme.muted }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            Select a chat to send
          </Text>
        </View>
      </View>

      <View style={styles.fixedTop}>
        <PreviewStrip images={images} />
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
            placeholder="Search chats or @username"
            placeholderTextColor={theme.muted}
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setError(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search chats or people"
          />
          {query.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                size={17}
                color={theme.muted}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
          ) : null}
        </View>
        {error ? (
          <View
            style={[
              styles.errorBanner,
              { backgroundColor: theme.accentSoft, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.errorText, { color: theme.text }]}>
              {error}
            </Text>
          </View>
        ) : null}
        {loadError && normalizedQuery ? (
          <Text style={[styles.loadErrorText, { color: theme.muted }]}>
            {loadError}
          </Text>
        ) : null}
      </View>

      {loadingChats && conversations.length === 0 ? (
        <View style={styles.listLoader}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : (
        <FlatList
          data={rows}
          renderItem={renderRow}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.listEmpty}>
              {searchingUsers ? (
                <ActivityIndicator color={theme.accent} />
              ) : null}
              <Text style={[styles.listEmptyText, { color: theme.muted }]}>
                {emptyMessage}
              </Text>
            </View>
          }
        />
      )}

      <Modal
        transparent
        visible={sending}
        animationType="fade"
        onRequestClose={() => undefined}
      >
        <View style={styles.sendingBackdrop}>
          <View
            style={[
              styles.sendingCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={[styles.sendingText, { color: theme.text }]}>
              {progress.current > 0
                ? `Sending photo ${progress.current} of ${progress.total}`
                : "Opening chat…"}
            </Text>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
  },
  centeredText: {
    fontSize: 14,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "OutfitBold",
    textAlign: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  gateHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  headerText: { flex: 1 },
  headerTitle: {
    fontSize: 19,
    fontFamily: "OutfitBold",
  },
  headerSubtitle: {
    fontSize: 13,
    fontFamily: "Outfit",
    marginTop: 1,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  fixedTop: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 12,
  },
  previewCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 12,
    gap: 10,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  previewCount: {
    fontSize: 14,
    fontFamily: "OutfitSemiBold",
  },
  previewHint: {
    fontSize: 12,
    fontFamily: "Outfit",
    flexShrink: 1,
  },
  previewRow: {
    gap: 8,
    paddingRight: 4,
  },
  previewImage: {
    width: 68,
    height: 68,
    borderRadius: 13,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 13,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Outfit",
    paddingVertical: 10,
  },
  errorBanner: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    fontFamily: "OutfitMedium",
  },
  loadErrorText: {
    fontSize: 12,
    fontFamily: "Outfit",
    paddingHorizontal: 4,
  },
  listLoader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: "OutfitSemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    paddingTop: 10,
    paddingBottom: 6,
  },
  recipientRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
  },
  recipientInfo: { flex: 1, minWidth: 0 },
  recipientName: {
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
  },
  recipientSubtitle: {
    fontSize: 13,
    fontFamily: "Outfit",
    marginTop: 1,
  },
  listEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    gap: 10,
    paddingHorizontal: 24,
  },
  listEmptyText: {
    fontSize: 14,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  gateContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 12,
  },
  gateTitle: {
    fontSize: 24,
    fontFamily: "OutfitBold",
    marginTop: 10,
  },
  gateBody: {
    fontSize: 15,
    fontFamily: "Outfit",
    marginBottom: 12,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    marginTop: 8,
    alignSelf: "stretch",
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
  },
  secondaryButton: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    alignSelf: "stretch",
  },
  secondaryButtonText: {
    fontSize: 15,
    fontFamily: "OutfitSemiBold",
  },
  sendingBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    padding: 32,
  },
  sendingCard: {
    width: "100%",
    maxWidth: 300,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: "center",
    gap: 14,
  },
  sendingText: {
    fontSize: 15,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
  },
});
