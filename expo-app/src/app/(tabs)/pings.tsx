import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import {
  absolutePingMediaUrl,
  getMyPings,
  getPingFeed,
  type Ping,
  type PingOwner,
} from "@/lib/pings";
import { getAccessToken } from "@/lib/api";
import { userProfileHref } from "@/lib/users";
import {
  createUserAblyClient,
  getAblyUserToken,
  userChannelName,
  type UserAblyClient,
} from "@/lib/ably";

type FeedItem = {
  key: string;
  owner: PingOwner;
  ping: Ping;
};

function initials(firstName: string, lastName: string): string {
  return `${firstName.slice(0, 1)}${lastName.slice(0, 1)}`.toUpperCase();
}

function timeLabel(createdAt: number): string {
  const minutes = Math.max(0, Math.floor((Date.now() - createdAt) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

const StoryAvatar = memo(function StoryAvatar({
  label,
  uri,
  name,
  hasPing,
  unseen,
  onPress,
  isMine = false,
}: {
  label: string;
  uri: string | null;
  name: string;
  hasPing: boolean;
  unseen: boolean;
  onPress: () => void;
  isMine?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.storyTile}
    >
      <View
        style={[
          styles.storyRing,
          {
            borderColor: hasPing
              ? unseen
                ? theme.accent
                : theme.muted
              : theme.border,
          },
        ]}
      >
        <Avatar
          uri={uri}
          initials={name}
          size={58}
          backgroundColor={theme.accentSoft}
          textColor={theme.accent}
        />
        {isMine ? (
          <View style={[styles.addBadge, { backgroundColor: theme.accent }]}>
            <Text style={styles.addBadgeText}>+</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.storyLabel, { color: theme.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});

const PingThumbnail = memo(function PingThumbnail({
  ping,
  token,
}: {
  ping: Ping;
  token: string | null;
}) {
  const { theme } = useTheme();
  const thumbnail = absolutePingMediaUrl(
    ping.thumbnailUrl ?? (ping.type === "image" ? ping.mediaUrl : null)
  );
  if (ping.type === "text") {
    return (
      <View
        style={[
          styles.pingThumbnail,
          styles.textThumbnail,
          { backgroundColor: ping.bg ?? theme.accent },
        ]}
      >
        <Text style={styles.textThumbnailText} numberOfLines={4}>
          {ping.body}
        </Text>
      </View>
    );
  }
  if (thumbnail && token) {
    return (
      <Image
        source={{ uri: thumbnail, headers: { Authorization: `Bearer ${token}` } }}
        placeholder={ping.blurHash ? { blurhash: ping.blurHash } : undefined}
        placeholderContentFit="cover"
        style={styles.pingThumbnail}
        contentFit="cover"
        cachePolicy="memory-disk"
        accessibilityLabel={`${ping.type} ping`}
      />
    );
  }
  return (
    <View
      style={[
        styles.pingThumbnail,
        styles.mediaPlaceholder,
        { backgroundColor: theme.accentSoft },
      ]}
    >
      <Text style={[styles.placeholderGlyph, { color: theme.accent }]}>
        {ping.type === "video" ? "▶" : ping.type === "voice" ? "♪" : "●"}
      </Text>
      <Text style={[styles.placeholderLabel, { color: theme.text }]}>
        {ping.type === "video" ? "Video" : ping.type === "voice" ? "Voice" : "Photo"}
      </Text>
    </View>
  );
});

const PingCardSkeleton = memo(function PingCardSkeleton() {
  const { theme } = useTheme();
  const fill = theme.accentSoft;
  return (
    <View
      style={[
        styles.pingCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <View
        style={[styles.pingThumbnail, { backgroundColor: fill }]}
      />
      <View style={styles.cardContent}>
        <View style={styles.skeletonOwnerRow}>
          <View style={[styles.skeletonAvatar, { backgroundColor: fill }]} />
          <View style={styles.skeletonCopy}>
            <View
              style={[
                styles.skeletonLine,
                { width: "72%", backgroundColor: fill },
              ]}
            />
            <View
              style={[
                styles.skeletonLine,
                { width: "32%", backgroundColor: fill },
              ]}
            />
          </View>
        </View>
        <View
          style={[
            styles.skeletonLine,
            styles.skeletonTextLine,
            { backgroundColor: fill },
          ]}
        />
      </View>
    </View>
  );
});

const PingCard = memo(function PingCard({
  item,
  token,
  onOpen,
  onOpenProfile,
}: {
  item: FeedItem;
  token: string | null;
  onOpen: (ownerId: string, pingId: string) => void;
  onOpenProfile: (owner: PingOwner) => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={() => onOpen(item.owner.ownerId, item.ping.id)}
      style={[
        styles.pingCard,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <PingThumbnail ping={item.ping} token={token} />
      <View style={styles.cardContent}>
        <View style={styles.cardOwnerRow}>
          <Pressable
            onPress={() => onOpenProfile(item.owner)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.owner.firstName} ${item.owner.lastName} profile`}
            hitSlop={6}
          >
            <Avatar
              uri={item.owner.avatarUrl}
              initials={initials(item.owner.firstName, item.owner.lastName)}
              size={34}
            />
          </Pressable>
          <View style={styles.cardOwnerCopy}>
            <Text
              style={[styles.ownerName, { color: theme.text }]}
              numberOfLines={1}
            >
              {item.owner.firstName} {item.owner.lastName}
            </Text>
            <Text style={[styles.pingTime, { color: theme.muted }]}>
              {timeLabel(item.ping.createdAt)}
            </Text>
          </View>
        </View>
        {item.ping.type === "text" ? (
          <Text
            style={[styles.cardText, { color: theme.text }]}
            numberOfLines={2}
          >
            {item.ping.body}
          </Text>
        ) : (
          <Text style={[styles.cardHint, { color: theme.muted }]}>
            {item.ping.type === "video"
              ? "Tap to watch"
              : item.ping.type === "voice"
                ? "Tap to listen"
                : "Tap to view"}
          </Text>
        )}
      </View>
      <Text
        style={[
          styles.unseenDot,
          { color: item.ping.seen ? theme.muted : theme.accent },
        ]}
      >
        {item.ping.seen ? "•" : "●"}
      </Text>
    </Pressable>
  );
});

export default function PingsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const [feed, setFeed] = useState<PingOwner[]>([]);
  const [mine, setMine] = useState<Ping[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const refreshQueuedRef = useRef(false);
  const loadPingsRef = useRef<(showSpinner?: boolean) => Promise<void>>(
    async () => {}
  );

  const loadPings = useCallback((showSpinner = false): Promise<void> => {
    if (showSpinner) setRefreshing(true);
    // Focus, foreground and realtime events can fire together. Collapse them
    // into the active request plus at most one follow-up refresh.
    if (inFlightRef.current) {
      refreshQueuedRef.current = true;
      return inFlightRef.current;
    }

    const run = (async () => {
      setError(null);
      try {
        const [nextFeed, nextMine, accessToken] = await Promise.all([
          getPingFeed(),
          getMyPings(),
          getAccessToken(),
        ]);
        setFeed(nextFeed);
        setMine(nextMine);
        setToken(accessToken);
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message : "Could not load pings";
        setError(message);
      } finally {
        setLoading(false);
        if (!refreshQueuedRef.current) setRefreshing(false);
      }
    })();

    inFlightRef.current = run;
    void run
      .finally(() => {
        if (inFlightRef.current === run) inFlightRef.current = null;
        if (refreshQueuedRef.current) {
          refreshQueuedRef.current = false;
          void loadPingsRef.current();
        }
      })
      .catch(() => {});
    return run;
  }, []);

  useEffect(() => {
    loadPingsRef.current = loadPings;
  }, [loadPings]);

  useFocusEffect(
    useCallback(() => {
      void loadPings();
      const appStateSubscription = AppState.addEventListener(
        "change",
        (state) => {
          if (state === "active") void loadPings();
        }
      );

      let cancelled = false;
      let client: UserAblyClient | null = null;
      const scheduleRefresh = () => {
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        debounceTimer.current = setTimeout(() => {
          void loadPings();
        }, 350);
      };

      if (user?.id) {
        void (async () => {
          const ablyToken = await getAblyUserToken();
          if (cancelled || !ablyToken) return;
          client = createUserAblyClient(ablyToken);
          const channel = client.channels.get(userChannelName(user.id));
          await channel.subscribe("ping.new", scheduleRefresh);
          await channel.subscribe("ping.reaction", scheduleRefresh);
        })().catch((subscribeError: unknown) => {
          if (!cancelled) {
            console.warn("Could not subscribe to ping updates", subscribeError);
          }
        });
      }

      return () => {
        cancelled = true;
        appStateSubscription.remove();
        if (debounceTimer.current) clearTimeout(debounceTimer.current);
        client?.close();
      };
    }, [loadPings, user])
  );

  const items = useMemo<FeedItem[]>(
    () =>
      feed.flatMap((owner) =>
        owner.pings.map((ping) => ({
          key: `${owner.ownerId}:${ping.id}`,
          owner,
          ping,
        }))
      ),
    [feed]
  );

  const openViewer = useCallback((ownerId: string, pingId: string) => {
    router.push({
      pathname: "/ping/viewer",
      params: { ownerId, pingId },
    });
  }, []);

  const openMine = useCallback(() => {
    if (mine[0]) openViewer(user?.id ?? "", mine[0].id);
    else router.push("/ping/create");
  }, [mine, openViewer, user?.id]);

  const openProfile = useCallback((owner: PingOwner) => {
    router.push(
      userProfileHref({
        id: owner.ownerId,
        firstName: owner.firstName,
        lastName: owner.lastName,
        username: owner.username,
        avatarUrl: owner.avatarUrl,
      }) as any
    );
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: FeedItem }) => (
      <PingCard
        item={item}
        token={token}
        onOpen={openViewer}
        onOpenProfile={openProfile}
      />
    ),
    [openProfile, openViewer, token]
  );

  const keyExtractor = useCallback((item: FeedItem) => item.key, []);

  const listLoading = useMemo(
    () => (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading pings"
        style={styles.skeletonList}
      >
        {[0, 1, 2].map((index) => (
          <PingCardSkeleton key={index} />
        ))}
      </View>
    ),
    []
  );

  const listHeader = useMemo(
    () => (
    <View>
      <View style={styles.topRow}>
        <View>
          <Text style={[styles.screenTitle, { color: theme.text }]}>Pings</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            Moments from your friends
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create a ping"
          onPress={() => router.push("/ping/create")}
          style={[styles.createButton, { backgroundColor: theme.accent }]}
        >
          <Text style={styles.createButtonText}>+</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storyRow}
      >
        <StoryAvatar
          label="Your ping"
          uri={user?.avatarUrl ?? null}
          name={initials(user?.firstName ?? "", user?.lastName ?? "")}
          hasPing={mine.length > 0}
          unseen={mine.length > 0}
          isMine
          onPress={openMine}
        />
        {feed.map((owner) => {
          const firstUnseen = owner.pings.find((ping) => !ping.seen);
          const firstPing = firstUnseen ?? owner.pings[0];
          return (
            <StoryAvatar
              key={owner.ownerId}
              label={owner.firstName || owner.username || "Friend"}
              uri={owner.avatarUrl}
              name={initials(owner.firstName, owner.lastName)}
              hasPing
              unseen={owner.unseenCount > 0}
              onPress={() => openViewer(owner.ownerId, firstPing.id)}
            />
          );
        })}
      </ScrollView>

      <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent pings</Text>
    </View>
    ),
    [feed, mine.length, openMine, openViewer, theme.accent, theme.muted, theme.text, user?.avatarUrl, user?.firstName, user?.lastName]
  );

  const listEmpty = useMemo(
    () => (
      <View style={styles.emptyState}>
        <Image
          source={require("../../../assets/images/Pinglet.png")}
          style={styles.mascot}
          contentFit="contain"
          accessibilityLabel="Pinglet mascot"
        />
        <Text style={[styles.emptyTitle, { color: theme.text }]}>
          No pings yet
        </Text>
        <Text style={[styles.emptyMessage, { color: theme.muted }]}>
          Share a little moment with your friends.
        </Text>
        <Pressable
          onPress={() => router.push("/ping/create")}
          style={[styles.emptyButton, { backgroundColor: theme.accent }]}
        >
          <Text style={styles.emptyButtonText}>Post your first ping</Text>
        </Pressable>
      </View>
    ),
    [theme.accent, theme.muted, theme.text]
  );

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + 10,
        },
      ]}
    >
      <FlatList
        data={items}
        ListHeaderComponent={listHeader}
        contentContainerStyle={[
          styles.listContent,
          items.length === 0 && styles.emptyListContent,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadPings(true)}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        }
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        updateCellsBatchingPeriod={40}
        removeClippedSubviews={Platform.OS === "android"}
        ListEmptyComponent={loading ? listLoading : listEmpty}
        ListFooterComponent={
          error ? (
            <Pressable onPress={() => void loadPings()} style={styles.errorBox}>
              <Text style={[styles.errorText, { color: theme.muted }]}>
                {error}  ·  Tap to retry
              </Text>
            </Pressable>
          ) : (
            <View style={{ height: 110 }} />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  listContent: { paddingHorizontal: 18, paddingBottom: 8 },
  emptyListContent: { flexGrow: 1 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 14,
  },
  screenTitle: { fontSize: 28, fontFamily: "OutfitBold" },
  subtitle: { fontSize: 14, fontFamily: "Outfit", marginTop: 1 },
  createButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  createButtonText: { color: "#FFFFFF", fontSize: 28, lineHeight: 31, fontFamily: "Outfit" },
  storyRow: { gap: 15, paddingVertical: 8, paddingRight: 18 },
  storyTile: { width: 72, alignItems: "center", gap: 5 },
  storyRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  addBadge: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  addBadgeText: { color: "#FFFFFF", fontSize: 17, lineHeight: 18, fontFamily: "OutfitBold" },
  storyLabel: { maxWidth: 72, fontSize: 11, fontFamily: "OutfitMedium" },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "OutfitSemiBold",
    marginTop: 14,
    marginBottom: 12,
  },
  pingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 10,
    marginBottom: 10,
  },
  pingThumbnail: {
    width: 82,
    height: 96,
    borderRadius: 12,
    overflow: "hidden",
  },
  skeletonList: { paddingTop: 2 },
  skeletonOwnerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  skeletonAvatar: { width: 34, height: 34, borderRadius: 17 },
  skeletonCopy: { flex: 1, gap: 7 },
  skeletonLine: { height: 10, borderRadius: 5 },
  skeletonTextLine: { width: "68%", marginTop: 12 },
  textThumbnail: { padding: 9, justifyContent: "center" },
  textThumbnailText: { color: "#FFFFFF", fontSize: 12, fontFamily: "OutfitSemiBold" },
  mediaPlaceholder: { alignItems: "center", justifyContent: "center", gap: 4 },
  placeholderGlyph: { fontSize: 25, fontFamily: "OutfitBold" },
  placeholderLabel: { fontSize: 10, fontFamily: "OutfitMedium" },
  cardContent: { flex: 1, minWidth: 0, justifyContent: "center" },
  cardOwnerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardOwnerCopy: { flex: 1, minWidth: 0 },
  ownerName: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  pingTime: { fontSize: 11, fontFamily: "Outfit", marginTop: 2 },
  cardText: { fontSize: 13, fontFamily: "Outfit", marginTop: 9 },
  cardHint: { fontSize: 12, fontFamily: "Outfit", marginTop: 8 },
  unseenDot: { fontSize: 10, paddingHorizontal: 3 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 28 },
  mascot: { width: 120, height: 120, marginBottom: 8 },
  emptyTitle: { fontSize: 20, fontFamily: "OutfitSemiBold", marginTop: 4 },
  emptyMessage: { fontSize: 14, textAlign: "center", marginTop: 6, marginBottom: 18, fontFamily: "Outfit" },
  emptyButton: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 18 },
  emptyButtonText: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
  errorBox: { alignItems: "center", paddingVertical: 16 },
  errorText: { fontSize: 13, fontFamily: "Outfit" },
});
