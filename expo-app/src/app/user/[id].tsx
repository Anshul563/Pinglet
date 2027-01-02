import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { prefetchAblyToken } from "@/lib/ably";
import { openDirectChat, type ChatUser } from "@/lib/chat";
import { loadCachedConversations } from "@/lib/conversationCache";
import { getPresence, formatLastSeen } from "@/lib/presence";
import { STATUS_LABELS, type ProfileStatus } from "@/types/profile";
import { getUserProfile, type UserProfile } from "@/lib/users";

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function fullName(firstName: string, lastName: string, username: string | null) {
  return `${firstName} ${lastName}`.trim() || username || "Pinglet user";
}

export default function UserProfileScreen() {
  const params = useLocalSearchParams<{
    id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
    online?: string;
    lastSeenAt?: string;
    conversationId?: string;
    friendshipStatus?: string;
    friendRequestId?: string;
  }>();
  const userId = firstParam(params.id);
  const initialFirstName = firstParam(params.firstName);
  const initialLastName = firstParam(params.lastName);
  const initialUsername = firstParam(params.username) || null;
  const initialAvatar = firstParam(params.avatar) || null;
  const initialOnline = firstParam(params.online) === "1";
  const initialLastSeen = Number(firstParam(params.lastSeenAt)) || null;
  const initialConversationId = firstParam(params.conversationId) || null;
  const initialFriendshipStatus =
    (firstParam(params.friendshipStatus) as UserProfile["friendshipStatus"]) ||
    undefined;
  const initialFriendRequestId =
    firstParam(params.friendRequestId) || null;

  const { theme } = useTheme();
  const { user: currentUser } = useAuth();
  const insets = useSafeAreaInsets();
  const palette = theme.profile;

  const [profile, setProfile] = useState<UserProfile>({
    id: userId,
    firstName: initialFirstName,
    lastName: initialLastName,
    username: initialUsername,
    avatarUrl: initialAvatar,
    online: initialOnline,
    lastSeenAt: initialLastSeen,
    conversationId: initialConversationId,
    friendshipStatus: initialFriendshipStatus,
    friendRequestId: initialFriendRequestId,
  });
  const [loading, setLoading] = useState(
    !initialFirstName && !initialLastName && !initialUsername && !initialAvatar
  );
  const [notFound, setNotFound] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [profile.statusUntil]);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    let cancelled = false;

    const load = async () => {
      // Seed from the cached chat list for routes opened without preview data
      // (push notifications, deep links), then refresh from the server.
      if (currentUser?.id) {
        const cached = await loadCachedConversations(currentUser.id);
        if (cancelled) return;
        const match =
          cached.find((item) => item.id === initialConversationId) ??
          cached.find((item) => item.participant.id === userId);
        if (match) {
          const participant = match.participant;
          setProfile((previous) => ({
            ...previous,
            firstName: participant.firstName || previous.firstName,
            lastName: participant.lastName || previous.lastName,
            username: participant.username || previous.username,
            avatarUrl: participant.avatarUrl || previous.avatarUrl,
            conversationId: previous.conversationId ?? match.id,
            online: participant.online ?? previous.online,
            lastSeenAt: participant.lastSeenAt ?? previous.lastSeenAt,
          }));
          setLoading(false);
        }
      }

      const remote = await getUserProfile(userId);
      if (cancelled) return;
      if (remote) {
        setProfile((previous) => ({ ...previous, ...remote }));
        setNotFound(false);
        setLoading(false);
      } else {
        // Older backends may not expose the profile endpoint yet; keep the
        // route preview and fill in live presence when possible.
        const presence = currentUser?.id !== userId
          ? await getPresence([userId])
          : null;
        if (cancelled) return;
        const online = presence?.[userId];
        if (online) {
          setProfile((previous) => ({
            ...previous,
            online: online.online,
            lastSeenAt: online.lastSeenAt,
          }));
        }
        setLoading(false);
        setNotFound(
          !initialFirstName &&
            !initialLastName &&
            !initialUsername &&
            !initialAvatar &&
            !online
        );
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, currentUser?.id]);

  const hasKnownIdentity = Boolean(
    profile.firstName || profile.lastName || profile.username || profile.avatarUrl
  );
  const displayName = useMemo(
    () => fullName(profile.firstName, profile.lastName, profile.username),
    [profile.firstName, profile.lastName, profile.username]
  );
  const initials = useMemo(
    () =>
      (
        (profile.firstName?.[0] ?? displayName[0] ?? "") +
        (profile.lastName?.[0] ?? "")
      ).toUpperCase(),
    [displayName, profile.firstName, profile.lastName]
  );

  const status: ProfileStatus =
    profile.status &&
    !(
      profile.statusUntil &&
      now > 0 &&
      profile.statusUntil <= now
    )
      ? profile.status
      : "free";
  const statusColor =
    status === "busy"
      ? palette.statusBusy
      : status === "sleeping"
        ? palette.statusSleeping
        : palette.statusFree;
  const isSelf = Boolean(currentUser?.id && currentUser.id === userId);
  const presenceLabel = profile.online
    ? "Online"
    : profile.lastSeenAt
      ? formatLastSeen(profile.lastSeenAt)
      : null;
  const canMessage = Boolean(profile.username || profile.conversationId);

  const copyUsername = useCallback(async () => {
    if (!profile.username) return;
    await Clipboard.setStringAsync(`@${profile.username}`);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  }, [profile.username]);

  const handleMessage = useCallback(async () => {
    if (messaging || !canMessage || isSelf) return;
    setMessaging(true);
    try {
      let conversationId = profile.conversationId;
      let participant: {
        id: string;
        username: string;
        firstName: string;
        lastName: string;
        avatarUrl: string | null;
      } = {
        id: profile.id,
        username: profile.username ?? "",
        firstName: profile.firstName,
        lastName: profile.lastName,
        avatarUrl: profile.avatarUrl,
      };

      if (!conversationId) {
        if (!profile.username) {
          Alert.alert("Cannot message", "This user has no username yet.");
          return;
        }
        const conversation = await openDirectChat(profile.username);
        if (!conversation) {
          Alert.alert(
            "Could not open chat",
            "Check your connection and try again."
          );
          return;
        }
        conversationId = conversation.id;
        const peer = conversation.participant as Partial<ChatUser>;
        participant = {
          id: peer.id || profile.id,
          username: peer.username || profile.username,
          firstName: peer.firstName || profile.firstName,
          lastName: peer.lastName || profile.lastName,
          avatarUrl: peer.avatarUrl || profile.avatarUrl,
        };
      }

      prefetchAblyToken(conversationId);
      const name = fullName(
        participant.firstName,
        participant.lastName,
        participant.username || null
      );
      router.push(
        `/chat/${conversationId}?name=${encodeURIComponent(name)}&firstName=${encodeURIComponent(participant.firstName)}&lastName=${encodeURIComponent(participant.lastName)}&userId=${encodeURIComponent(participant.id)}&username=${encodeURIComponent(participant.username)}&avatar=${encodeURIComponent(participant.avatarUrl ?? "")}` as any
      );
    } catch {
      Alert.alert("Could not open chat", "Check your connection and try again.");
    } finally {
      setMessaging(false);
    }
  }, [canMessage, isSelf, messaging, profile]);

  if (loading && !hasKnownIdentity) {
    return (
      <View style={[styles.container, { backgroundColor: palette.header }]}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={22}
              color={palette.onBrand}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: palette.onBrand }]}>
            Profile
          </Text>
          <View style={styles.backButton} />
        </View>
        <View style={styles.centered}>
          <ActivityIndicator color={palette.onBrand} />
        </View>
      </View>
    );
  }

  if (notFound && !hasKnownIdentity) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={22}
              color={theme.text}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: theme.text }]}>Profile</Text>
          <View style={styles.backButton} />
        </View>
        <View style={styles.centered}>
          <Text style={[styles.notFoundText, { color: theme.muted }]}>
            This user could not be found.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: palette.sheet }]}>
      <View style={{ backgroundColor: palette.header }}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={22}
              color={palette.onBrand}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
          <Text style={[styles.topTitle, { color: palette.onBrand }]}>
            Profile
          </Text>
          <View style={styles.backButton} />
        </View>

        <View style={styles.hero}>
          <View style={styles.avatarWrap}>
            <View
              style={[
                styles.avatarRing,
                {
                  borderColor: palette.accent,
                  backgroundColor: palette.header,
                },
              ]}
            >
              <Avatar
                uri={profile.avatarUrl}
                initials={initials}
                size={AVATAR_SIZE}
                backgroundColor={palette.accent}
                textColor={palette.onBrand}
                recyclingKey={profile.id}
                transition={0}
                textStyle={styles.initials}
              />
            </View>
            {profile.online ? (
              <View
                style={[
                  styles.onlineDot,
                  { borderColor: palette.header, backgroundColor: palette.statusFree },
                ]}
              />
            ) : null}
          </View>

          <Text
            style={[styles.name, { color: palette.onBrand }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
          >
            {displayName}
          </Text>
          {profile.username ? (
            <TouchableOpacity
              onPress={copyUsername}
              activeOpacity={0.8}
              style={styles.usernameRow}
              accessibilityRole="button"
              accessibilityLabel={`Copy @${profile.username}`}
              hitSlop={6}
            >
              <Text
                style={[styles.username, { color: palette.onBrandAccent }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                @{profile.username}
              </Text>
              <HugeiconsIcon
                icon={copied ? Tick02Icon : Copy01Icon}
                size={14}
                color={palette.onBrandAccent}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
          ) : null}
          {presenceLabel ? (
            <Text
              style={[styles.presence, { color: palette.onBrandMuted }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {presenceLabel}
            </Text>
          ) : null}
        </View>
      </View>

      <ScrollView
        style={[
          styles.sheet,
          { backgroundColor: palette.sheet },
        ]}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.actionCard,
            { backgroundColor: palette.card, borderColor: palette.cardBorder },
          ]}
        >
          {isSelf ? (
            <TouchableOpacity
              onPress={() => router.push("/profile")}
              activeOpacity={0.85}
              style={[styles.primaryButton, { backgroundColor: palette.accent }]}
              accessibilityRole="button"
              accessibilityLabel="Open my profile"
            >
              <HugeiconsIcon
                icon={Message01Icon}
                size={19}
                color={palette.onBrand}
                strokeWidth={2.2}
              />
              <Text style={[styles.primaryText, { color: palette.onBrand }]}>
                Open my profile
              </Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => void handleMessage()}
              disabled={!canMessage || messaging}
              activeOpacity={0.85}
              style={[
                styles.primaryButton,
                {
                  backgroundColor: palette.accent,
                  opacity: !canMessage ? 0.55 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Message ${displayName}`}
            >
              {messaging ? (
                <ActivityIndicator size="small" color={palette.onBrand} />
              ) : (
                <HugeiconsIcon
                  icon={Message01Icon}
                  size={19}
                  color={palette.onBrand}
                  strokeWidth={2.2}
                />
              )}
              <Text style={[styles.primaryText, { color: palette.onBrand }]}>
                Message
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {profile.bio ? (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.cardBorder },
            ]}
          >
            <Text style={[styles.sectionLabel, { color: palette.muted }]}>
              About
            </Text>
            <Text style={[styles.bio, { color: theme.text }]}>
              {profile.bio}
            </Text>
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.cardBorder },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: palette.muted }]}>
            Info
          </Text>
          {profile.username ? (
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: palette.muted }]}>
                Username
              </Text>
              <Text
                style={[styles.infoValue, { color: theme.text }]}
                numberOfLines={1}
              >
                @{profile.username}
              </Text>
            </View>
          ) : null}
          {profile.status ? (
            <View
              style={[
                styles.infoRow,
                profile.username && styles.infoDivider,
                { borderTopColor: palette.divider },
              ]}
            >
              <Text style={[styles.infoLabel, { color: palette.muted }]}>
                Status
              </Text>
              <View style={styles.statusValue}>
                <View
                  style={[styles.statusDot, { backgroundColor: statusColor }]}
                />
                <Text style={[styles.infoValue, { color: theme.text }]}>
                  {STATUS_LABELS[status]}
                </Text>
              </View>
            </View>
          ) : null}
          {presenceLabel ? (
            <View
              style={[
                styles.infoRow,
                (profile.username || profile.status) && styles.infoDivider,
                { borderTopColor: palette.divider },
              ]}
            >
              <Text style={[styles.infoLabel, { color: palette.muted }]}>
                Presence
              </Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>
                {presenceLabel}
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const AVATAR_SIZE = 104;

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -8,
  },
  topTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontFamily: "OutfitSemiBold",
  },
  hero: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  avatarWrap: { position: "relative" },
  avatarRing: {
    width: AVATAR_SIZE + 12,
    height: AVATAR_SIZE + 12,
    borderRadius: (AVATAR_SIZE + 12) / 2,
    borderWidth: 3,
    padding: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontSize: 34, fontFamily: "OutfitBold" },
  onlineDot: {
    position: "absolute",
    right: 5,
    bottom: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
  },
  name: {
    marginTop: 14,
    fontSize: 24,
    lineHeight: 30,
    fontFamily: "OutfitSemiBold",
    textAlign: "center",
  },
  usernameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  username: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: "OutfitMedium",
  },
  presence: {
    marginTop: 8,
    fontSize: 13,
    fontFamily: "Outfit",
  },
  sheet: {
    flex: 1,
    marginTop: -18,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 14,
  },
  actionCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryText: {
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
  },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: "OutfitSemiBold",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  bio: {
    fontSize: 15,
    lineHeight: 21,
    fontFamily: "Outfit",
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    minHeight: 40,
  },
  infoDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  infoLabel: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  infoValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: 14,
    fontFamily: "OutfitMedium",
  },
  statusValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  notFoundText: {
    fontSize: 15,
    fontFamily: "Outfit",
  },
});
