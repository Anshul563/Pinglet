import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { VideoView, useVideoPlayer } from "expo-video";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import * as Crypto from "expo-crypto";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/context/AuthContext";
import {
  absolutePingMediaUrl,
  deletePing,
  getMyPings,
  getPing,
  getPingFeed,
  getPingViewers,
  markPingViewed,
  mutePingOwner,
  removePingReaction,
  replyToPing,
  reportPing,
  setPingReaction,
  type Ping,
  type PingOwner,
} from "@/lib/pings";
import { getAccessToken } from "@/lib/api";
import { userProfileHref } from "@/lib/users";
import { useTheme } from "@/context/ThemeContext";
import { useAppSettingsStore } from "@/stores/appSettingsStore";

const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"] as const;

function PingVideo({
  uri,
  token,
  paused,
}: {
  uri: string;
  token: string | null;
  paused: boolean;
}) {
  const player = useVideoPlayer(
    { uri, headers: token ? { Authorization: `Bearer ${token}` } : {} },
    (videoPlayer) => {
      videoPlayer.loop = false;
      videoPlayer.muted = false;
    }
  );
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
    />
  );
}

function PingVideoPreloader({
  uri,
  token,
}: {
  uri: string;
  token: string | null;
}) {
  useVideoPlayer(
    { uri, headers: token ? { Authorization: `Bearer ${token}` } : {} },
    (videoPlayer) => {
      videoPlayer.muted = true;
      videoPlayer.loop = false;
    }
  );
  return null;
}

function PingAudioPreloader({
  uri,
  token,
}: {
  uri: string;
  token: string | null;
}) {
  useAudioPlayer({
    uri,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return null;
}

function PingVoice({
  uri,
  token,
  paused,
}: {
  uri: string;
  token: string | null;
  paused: boolean;
}) {
  const player = useAudioPlayer({
    uri,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const status = useAudioPlayerStatus(player);
  useEffect(() => {
    if (paused) player.pause();
    else if (!status.playing && !status.didJustFinish) player.play();
  }, [paused, player, status.didJustFinish, status.playing]);
  return null;
}

type ViewerEntry = {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  avatarUrl: string | null;
  viewedAt: number;
};

function displayName(owner?: PingOwner, user?: { firstName?: string; lastName?: string }) {
  if (owner) return `${owner.firstName} ${owner.lastName}`.trim() || owner.username || "Friend";
  return `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "You";
}

export default function PingViewerScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const lowDataMode = useAppSettingsStore((state) => state.lowDataMode);
  const settingsHydratedFor = useAppSettingsStore((state) => state.hydratedFor);
  const hydrateAppSettings = useAppSettingsStore((state) => state.hydrate);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ ownerId?: string; pingId?: string }>();
  const ownerId = Array.isArray(params.ownerId) ? params.ownerId[0] : params.ownerId;
  const initialPingId = Array.isArray(params.pingId) ? params.pingId[0] : params.pingId;
  const [pings, setPings] = useState<Ping[]>([]);
  const [index, setIndex] = useState(0);
  const [owner, setOwner] = useState<PingOwner | undefined>();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [paused, setPaused] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [reply, setReply] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [selectedReaction, setSelectedReaction] = useState<string | null>(null);
  const [viewers, setViewers] = useState<ViewerEntry[]>([]);
  const [viewersVisible, setViewersVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const longPressStarted = useRef(false);
  const currentPing = pings[index];
  const isMine = Boolean(user?.id && ownerId === user.id);
  const durationMs =
    currentPing?.type === "image" || currentPing?.type === "text"
      ? 5000
      : currentPing?.durationMs ?? 15_000;
  const currentMediaUrl = absolutePingMediaUrl(currentPing?.mediaUrl ?? null);
  const currentThumbnailUrl = absolutePingMediaUrl(currentPing?.thumbnailUrl ?? null);
  const nextPing = pings[index + 1];
  const nextMediaUrl = absolutePingMediaUrl(nextPing?.mediaUrl ?? null);
  const nextThumbnailUrl = absolutePingMediaUrl(nextPing?.thumbnailUrl ?? null);

  useEffect(() => {
    if (user?.id && settingsHydratedFor !== user.id) {
      void hydrateAppSettings(user.id);
    }
  }, [hydrateAppSettings, settingsHydratedFor, user]);

  const load = useCallback(async () => {
    if (!initialPingId || !ownerId) {
      setError("This ping link is invalid.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [current, feed, mine, accessToken] = await Promise.all([
        getPing(initialPingId),
        getPingFeed(),
        getMyPings(),
        getAccessToken(),
      ]);
      const feedOwner = feed.find((item) => item.ownerId === ownerId);
      const group = ownerId === user?.id ? mine : feedOwner?.pings ?? [];
      const sequence = group.length > 0 ? group : [current];
      const currentIndex = Math.max(
        0,
        sequence.findIndex((ping) => ping.id === initialPingId)
      );
      setPings(sequence);
      setIndex(currentIndex);
      setOwner(feedOwner);
      setToken(accessToken);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "This ping is no longer available."
      );
    } finally {
      setLoading(false);
    }
  }, [initialPingId, ownerId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (isMine || !currentPing) return;
    const timer = setTimeout(() => {
      void markPingViewed(currentPing.id).catch((viewError) => {
        console.warn("Could not mark ping as viewed", viewError);
      });
    }, 1000);
    return () => clearTimeout(timer);
  }, [currentPing, isMine]);

  useEffect(() => {
    if (paused || !currentPing || AppState.currentState !== "active") return;
    const timer = setInterval(() => {
      setElapsedMs((current) => {
        const next = current + 50;
        return Math.min(next, durationMs);
      });
    }, 50);
    return () => clearInterval(timer);
  }, [currentPing, durationMs, paused]);

  useEffect(() => {
    setElapsedMs(0);
    setPaused(false);
  }, [index]);

  useEffect(() => {
    // The reaction state is per ping; carrying it across a swipe would show a
    // reaction the viewer never sent on the next ping.
    setSelectedReaction(currentPing?.reaction ?? null);
  }, [currentPing?.id, currentPing?.reaction]);

  useEffect(() => {
    if (!token || !nextPing) return;
    const imageUrl =
      nextPing.type === "image" ? nextMediaUrl : nextThumbnailUrl;
    if (imageUrl) {
      void Image.prefetch(imageUrl, {
        cachePolicy: "memory-disk",
        headers: { Authorization: `Bearer ${token}` },
      }).catch((prefetchError: unknown) => {
        console.warn("Could not preload the next ping preview", prefetchError);
      });
    }
  }, [nextMediaUrl, nextPing, nextThumbnailUrl, token]);

  useEffect(() => {
    if (elapsedMs < durationMs) return;
    if (index + 1 >= pings.length) {
      router.back();
      return;
    }
    setIndex(index + 1);
  }, [durationMs, elapsedMs, index, pings.length]);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0) return;
      if (nextIndex >= pings.length) {
        router.back();
        return;
      }
      setIndex(nextIndex);
    },
    [pings.length]
  );

  const openViewers = useCallback(async () => {
    if (!isMine || !currentPing) return;
    try {
      setViewers(await getPingViewers(currentPing.id));
      setViewersVisible(true);
    } catch (viewerError) {
      Alert.alert(
        "Viewers unavailable",
        viewerError instanceof Error ? viewerError.message : "Could not load viewers."
      );
    }
  }, [currentPing, isMine]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dy) > 24 || Math.abs(gesture.dx) > 32,
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > 70) router.back();
          else if (gesture.dy < -70 && isMine) void openViewers();
          else if (gesture.dx < -65) goTo(index + 1);
          else if (gesture.dx > 65) goTo(index - 1);
        },
      }),
    [goTo, index, isMine, openViewers]
  );

  const toggleReaction = async (emoji: string) => {
    if (!currentPing || isMine) return;
    const pingId = currentPing.id;
    const previousReaction = selectedReaction;
    const removing = previousReaction === emoji;
    const nextReaction = removing ? null : emoji;
    setSelectedReaction(nextReaction);
    setPings((current) =>
      current.map((ping) =>
        ping.id === pingId ? { ...ping, reaction: nextReaction } : ping
      )
    );
    try {
      if (removing) {
        await removePingReaction(pingId);
      } else {
        await setPingReaction(pingId, emoji);
      }
    } catch (reactionError) {
      setSelectedReaction(previousReaction);
      setPings((current) =>
        current.map((ping) =>
          ping.id === pingId ? { ...ping, reaction: previousReaction } : ping
        )
      );
      Alert.alert(
        "Reaction not sent",
        reactionError instanceof Error ? reactionError.message : "Try again."
      );
    }
  };

  const sendReply = async () => {
    if (!currentPing || !reply.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await replyToPing(currentPing.id, reply.trim(), Crypto.randomUUID());
      setReply("");
      Alert.alert("Reply sent", "Your reply was sent in chat.");
    } catch (replyError) {
      Alert.alert(
        "Reply not sent",
        replyError instanceof Error ? replyError.message : "Try again."
      );
    } finally {
      setSendingReply(false);
    }
  };

  const openMenu = () => {
    if (!currentPing) return;
    const options = isMine
      ? [
          { text: "Viewers", onPress: () => void openViewers() },
          {
            text: "Delete ping",
            style: "destructive" as const,
            onPress: () =>
              Alert.alert("Delete this ping?", "This cannot be undone.", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Delete",
                  style: "destructive",
                  onPress: () =>
                    void deletePing(currentPing.id)
                      .then(() => router.back())
                      .catch((deleteError) =>
                        Alert.alert(
                          "Could not delete ping",
                          deleteError instanceof Error ? deleteError.message : "Try again."
                        )
                      ),
                },
              ]),
          },
        ]
      : [
          {
            text: "Report ping",
            onPress: () =>
              Alert.alert("Report this ping?", "Send a report to the Pinglet team?", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Report",
                  style: "destructive",
                  onPress: () =>
                    void reportPing(currentPing.id, "Reported from ping viewer")
                      .then(() =>
                        Alert.alert(
                          "Report sent",
                          "Thank you for helping keep Pinglet safe."
                        )
                      )
                      .catch((reportError) =>
                        Alert.alert(
                          "Could not send report",
                          reportError instanceof Error
                            ? reportError.message
                            : "Try again."
                        )
                      ),
                },
              ]),
          },
          {
            text: "Mute this friend's pings",
            onPress: () =>
              Alert.alert("Mute this friend?", "Their future pings will be hidden.", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Mute",
                  style: "destructive",
                  onPress: () =>
                    void mutePingOwner(ownerId ?? "")
                      .then(() => router.back())
                      .catch((muteError) =>
                        Alert.alert(
                          "Could not mute this friend",
                          muteError instanceof Error
                            ? muteError.message
                            : "Try again."
                        )
                      ),
                },
              ]),
          },
        ];
    Alert.alert(isMine ? "Your ping" : "Ping options", undefined, [
      ...options,
      { text: "Cancel", style: "cancel" },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.loading, { backgroundColor: "#0B0910" }]}>
        <Text style={styles.loadingText}>Opening ping…</Text>
      </SafeAreaView>
    );
  }
  if (!currentPing) {
    return (
      <SafeAreaView style={[styles.loading, { backgroundColor: "#0B0910" }]}>
        <Text style={styles.loadingText}>{error ?? "Ping is no longer available."}</Text>
        <Pressable onPress={() => router.back()} style={styles.closeButton}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const imageHeaders = token ? { Authorization: `Bearer ${token}` } : undefined;
  const progress = Math.min(1, elapsedMs / Math.max(1, durationMs));

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: "#0B0910" }]}
      edges={["top", "bottom"]}
      {...panResponder.panHandlers}
    >
      <View style={[styles.progressRow, { marginTop: Math.max(4, insets.top ? 0 : 6) }]}>
        {pings.map((ping, pingIndex) => (
          <View key={ping.id} style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width:
                    pingIndex < index
                      ? "100%"
                      : pingIndex === index
                        ? `${progress * 100}%`
                        : "0%",
                },
              ]}
            />
          </View>
        ))}
      </View>

      <View style={styles.header}>
        {!isMine && owner ? (
          <Pressable
            onPress={() =>
              router.push(
                userProfileHref({
                  id: owner.ownerId,
                  firstName: owner.firstName,
                  lastName: owner.lastName,
                  username: owner.username,
                  avatarUrl: owner.avatarUrl,
                }) as any
              )
            }
            accessibilityRole="button"
            accessibilityLabel={`Open ${owner.firstName} ${owner.lastName} profile`}
            hitSlop={6}
          >
            <Avatar
              uri={owner.avatarUrl}
              initials={`${owner.firstName.slice(0, 1)}${owner.lastName.slice(0, 1)}`}
              size={36}
            />
          </Pressable>
        ) : (
          <Avatar
            uri={user?.avatarUrl ?? null}
            initials={`${user?.firstName?.slice(0, 1) ?? ""}${user?.lastName?.slice(0, 1) ?? ""}`}
            size={36}
          />
        )}
        <View style={styles.headerCopy}>
          <Text style={styles.ownerName}>{displayName(owner, user ?? undefined)}</Text>
          <Text style={styles.timestamp}>
            {new Date(currentPing.createdAt).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
          </Text>
        </View>
        {isMine ? (
          <Pressable onPress={() => void openViewers()} style={styles.viewCountButton}>
            <Text style={styles.headerIcon}>◉</Text>
            <Text style={styles.viewCount}>{currentPing.viewCount ?? 0}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityLabel="Ping options" onPress={openMenu} style={styles.iconButton}>
          <Text style={styles.headerIcon}>⋯</Text>
        </Pressable>
        <Pressable accessibilityLabel="Close ping" onPress={() => router.back()} style={styles.iconButton}>
          <Text style={styles.headerIcon}>×</Text>
        </Pressable>
      </View>

      <View style={styles.viewerBody}>
        <View style={styles.mediaStage} {...panResponder.panHandlers}>
          {currentPing.type === "text" ? (
            <View style={[styles.textPing, { backgroundColor: currentPing.bg ?? "#6D4AFF" }]}>
              <Text style={styles.textPingBody}>{currentPing.body}</Text>
            </View>
          ) : currentPing.type === "image" && currentMediaUrl ? (
            <Image
              source={{ uri: currentMediaUrl, headers: imageHeaders }}
              placeholder={
                currentPing.blurHash
                  ? { blurhash: currentPing.blurHash }
                  : undefined
              }
              placeholderContentFit="contain"
              style={styles.media}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          ) : currentPing.type === "video" && currentMediaUrl ? (
            <PingVideo
              key={currentPing.id}
              uri={currentMediaUrl}
              token={token}
              paused={paused}
            />
          ) : currentPing.type === "voice" && currentMediaUrl ? (
            <View style={styles.voiceStage}>
              {currentThumbnailUrl ? (
                <Image
                  source={{ uri: currentThumbnailUrl, headers: imageHeaders }}
                  placeholder={
                    currentPing.blurHash
                      ? { blurhash: currentPing.blurHash }
                      : undefined
                  }
                  placeholderContentFit="cover"
                  style={styles.voiceThumbnail}
                  contentFit="cover"
                />
              ) : null}
              <Text style={styles.voiceGlyph}>♪</Text>
              <PingVoice
                key={currentPing.id}
                uri={currentMediaUrl}
                token={token}
                paused={paused}
              />
            </View>
          ) : (
            <View style={styles.unavailable}>
              <Text style={styles.unavailableText}>This ping media is unavailable.</Text>
            </View>
          )}
          <View pointerEvents="box-none" style={styles.tapZones}>
            <Pressable
              onPress={() => {
                if (longPressStarted.current) {
                  longPressStarted.current = false;
                  return;
                }
                goTo(index - 1);
              }}
              onPressIn={() => {
                longPressStarted.current = false;
                setPaused(true);
              }}
              onLongPress={() => {
                longPressStarted.current = true;
              }}
              onPressOut={() => setPaused(false)}
              style={styles.tapZone}
            />
            <Pressable
              onPress={() => {
                if (longPressStarted.current) {
                  longPressStarted.current = false;
                  return;
                }
                goTo(index + 1);
              }}
              onPressIn={() => {
                longPressStarted.current = false;
                setPaused(true);
              }}
              onLongPress={() => {
                longPressStarted.current = true;
              }}
              onPressOut={() => setPaused(false)}
              style={styles.tapZone}
            />
          </View>
        </View>
        {nextPing?.type === "video" &&
        !lowDataMode &&
        settingsHydratedFor === user?.id &&
        nextMediaUrl ? (
          <PingVideoPreloader uri={nextMediaUrl} token={token} />
        ) : null}
        {nextPing?.type === "voice" && nextMediaUrl ? (
          <PingAudioPreloader uri={nextMediaUrl} token={token} />
        ) : null}
      </View>

      {isMine ? (
        <Pressable onPress={() => void openViewers()} style={styles.ownerFooter}>
          <Text style={styles.footerText}>Swipe up to see viewers</Text>
          <Text style={styles.footerChevron}>⌃</Text>
        </Pressable>
      ) : (
        <View style={styles.bottomBar}>
          <View style={styles.reactionRow}>
            {REACTIONS.map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityLabel={`React ${emoji}`}
                onPress={() => void toggleReaction(emoji)}
                style={[
                  styles.reactionButton,
                  selectedReaction === emoji && styles.reactionSelected,
                ]}
              >
                <Text style={styles.reaction}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.replyRow}>
            <TextInput
              value={reply}
              onChangeText={setReply}
              placeholder="Reply to ping…"
              placeholderTextColor="rgba(255,255,255,0.65)"
              style={styles.replyInput}
              maxLength={4000}
              returnKeyType="send"
              onSubmitEditing={() => void sendReply()}
            />
            <Pressable
              onPress={() => void sendReply()}
              disabled={!reply.trim() || sendingReply}
              style={styles.sendButton}
            >
              <Text style={styles.sendButtonText}>{sendingReply ? "…" : "Send"}</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Modal
        visible={viewersVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setViewersVisible(false)}
      >
        <View style={styles.modalScrim}>
          <View style={[styles.viewersSheet, { backgroundColor: theme.surface }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Viewers</Text>
              <Pressable onPress={() => setViewersVisible(false)}>
                <Text style={[styles.closeSheet, { color: theme.muted }]}>Close</Text>
              </Pressable>
            </View>
            <Text style={[styles.viewerCountLabel, { color: theme.muted }]}>
              {viewers.length} {viewers.length === 1 ? "viewer" : "viewers"}
            </Text>
            <ScrollView>
              {viewers.map((viewer) => (
                <View key={viewer.id} style={styles.viewerRow}>
                  <Pressable
                    onPress={() => {
                      setViewersVisible(false);
                      router.push(
                        userProfileHref({
                          id: viewer.id,
                          firstName: viewer.firstName,
                          lastName: viewer.lastName,
                          username: viewer.username,
                          avatarUrl: viewer.avatarUrl,
                        }) as any
                      );
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${viewer.firstName} ${viewer.lastName} profile`}
                    hitSlop={6}
                  >
                    <Avatar
                      uri={viewer.avatarUrl}
                      initials={`${viewer.firstName.slice(0, 1)}${viewer.lastName.slice(0, 1)}`}
                      size={42}
                    />
                  </Pressable>
                  <View style={styles.viewerCopy}>
                    <Text style={[styles.viewerName, { color: theme.text }]}>
                      {`${viewer.firstName} ${viewer.lastName}`.trim() || viewer.username}
                    </Text>
                    <Text style={[styles.viewerDate, { color: theme.muted }]}>
                      {new Date(viewer.viewedAt).toLocaleString()}
                    </Text>
                  </View>
                </View>
              ))}
              {viewers.length === 0 ? (
                <Text style={[styles.noViewers, { color: theme.muted }]}>
                  No one has viewed this ping yet.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  loadingText: { color: "#FFFFFF", fontSize: 15, fontFamily: "OutfitMedium", textAlign: "center" },
  closeButton: { marginTop: 16, paddingVertical: 10, paddingHorizontal: 18 },
  closeText: { color: "#FFFFFF", fontFamily: "OutfitSemiBold" },
  progressRow: { flexDirection: "row", gap: 4, paddingHorizontal: 12, height: 3 },
  progressTrack: { flex: 1, backgroundColor: "rgba(255,255,255,0.35)", borderRadius: 2, overflow: "hidden" },
  progressFill: { height: 3, backgroundColor: "#FFFFFF", borderRadius: 2 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12, gap: 9 },
  headerCopy: { flex: 1 },
  ownerName: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
  timestamp: { color: "rgba(255,255,255,0.72)", fontSize: 11, marginTop: 2, fontFamily: "Outfit" },
  iconButton: { width: 34, height: 38, alignItems: "center", justifyContent: "center" },
  headerIcon: { color: "#FFFFFF", fontSize: 24, lineHeight: 28, fontFamily: "OutfitBold" },
  viewCountButton: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6 },
  viewCount: { color: "#FFFFFF", fontSize: 12, fontFamily: "OutfitMedium" },
  viewerBody: { flex: 1 },
  mediaStage: { flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  media: { width: "100%", height: "100%" },
  textPing: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center", padding: 30 },
  textPingBody: { color: "#FFFFFF", fontSize: 30, lineHeight: 39, textAlign: "center", fontFamily: "OutfitBold" },
  voiceStage: { flex: 1, width: "100%", alignItems: "center", justifyContent: "center", gap: 20 },
  voiceThumbnail: { ...StyleSheet.absoluteFill, opacity: 0.3 },
  voiceGlyph: { color: "#FFFFFF", fontSize: 94, fontFamily: "OutfitBold" },
  unavailable: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20 },
  unavailableText: { color: "#FFFFFF", textAlign: "center", fontFamily: "Outfit" },
  tapZones: { ...StyleSheet.absoluteFill, flexDirection: "row" },
  tapZone: { flex: 1 },
  bottomBar: { paddingHorizontal: 13, paddingTop: 8, paddingBottom: 8 },
  reactionRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10 },
  reactionButton: { width: 45, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.11)" },
  reactionSelected: { backgroundColor: "rgba(109,74,255,0.65)", borderWidth: 1, borderColor: "#FFFFFF" },
  reaction: { fontSize: 21 },
  replyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  replyInput: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: "rgba(255,255,255,0.7)", borderRadius: 23, paddingHorizontal: 16, color: "#FFFFFF", fontFamily: "Outfit", fontSize: 14 },
  sendButton: { paddingHorizontal: 12, paddingVertical: 10 },
  sendButtonText: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
  ownerFooter: { alignItems: "center", paddingVertical: 12 },
  footerText: { color: "#FFFFFF", fontSize: 13, fontFamily: "OutfitMedium" },
  footerChevron: { color: "#FFFFFF", fontSize: 20, lineHeight: 20 },
  modalScrim: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.48)" },
  viewersSheet: { minHeight: "40%", maxHeight: "72%", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 26 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#929292", alignSelf: "center", marginBottom: 16 },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { fontSize: 19, fontFamily: "OutfitSemiBold" },
  closeSheet: { fontSize: 14, fontFamily: "OutfitMedium" },
  viewerCountLabel: { fontSize: 13, fontFamily: "Outfit", marginTop: 5, marginBottom: 12 },
  viewerRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 8 },
  viewerCopy: { flex: 1 },
  viewerName: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  viewerDate: { fontSize: 11, fontFamily: "Outfit", marginTop: 2 },
  noViewers: { textAlign: "center", paddingVertical: 24, fontSize: 13, fontFamily: "Outfit" },
});
