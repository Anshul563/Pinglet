import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl, Alert } from "react-native";
import * as Application from "expo-application";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AtSignIcon from "@hugeicons/core-free-icons/AtSignIcon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import HeartIcon from "@hugeicons/core-free-icons/HeartIcon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import { useTheme } from "@/context/ThemeContext";
import { useAppUpdateController } from "@/context/AppUpdateContext";
import { BackButton } from "@/components/BackButton";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  parseAppUpdateNotification,
  parseFriendRequestNotification,
  type NotificationItem,
} from "@/lib/notifications";
import {
  acceptFriendRequest,
  declineFriendRequest,
} from "@/lib/friends";
import { useNotificationStore } from "@/stores/notificationStore";

const ICONS: Record<string, any> = {
  mention: AtSignIcon,
  message: Message01Icon,
  reaction: HeartIcon,
  follow: UserAdd01Icon,
  system: InformationCircleIcon,
  reminder: BellIcon,
  invite: Mail01Icon,
};

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function isInstalledAppUpdate(item: NotificationItem): boolean {
  const appUpdate = parseAppUpdateNotification(item.data);
  const installedVersion = Application.nativeBuildVersion;
  if (!appUpdate?.versionCode || !installedVersion) return false;

  const installedVersionCode = Number(installedVersion);
  return (
    Number.isFinite(installedVersionCode) &&
    appUpdate.versionCode <= installedVersionCode
  );
}

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const update = useAppUpdateController();
  const refreshUnseen = useNotificationStore((s) => s.refreshUnseen);
  const decrement = useNotificationStore((s) => s.decrement);
  const setUnseenCount = useNotificationStore((s) => s.setUnseenCount);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingUpdateId, setCheckingUpdateId] = useState<string | null>(null);
  const [friendAction, setFriendAction] = useState<{
    notificationId: string;
    action: "accept" | "decline";
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await getNotifications(50);
      const visibleItems = result.items.filter(
        (item) => item.type !== "message" && !isInstalledAppUpdate(item)
      );
      if (
        result.items.some(
          (item) => item.type !== "message" && !item.readAt
        )
      ) {
        const changed = await markAllNotificationsRead();
        if (changed === null) {
          setItems(visibleItems);
          setError("Could not mark notifications as read. Please try again.");
          return;
        }
        const readAt = Date.now();
        setItems(
          visibleItems.map((item) => ({
            ...item,
            readAt: item.readAt ?? readAt,
          }))
        );
        setUnseenCount(0);
      } else {
        setItems(visibleItems);
        void refreshUnseen();
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUnseen, setUnseenCount]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const handlePress = async (item: NotificationItem) => {
    if (!item.readAt) {
      const ok = await markNotificationRead(item.id);
      if (ok) {
        decrement(1);
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, readAt: Date.now() } : n))
        );
      }
    }
    if (item.targetConversationId) {
      router.push(`/chat/${item.targetConversationId}` as any);
    }
  };

  const handleUpdatePress = async (item: NotificationItem) => {
    if (!item.readAt) {
      const ok = await markNotificationRead(item.id);
      if (ok) {
        decrement(1);
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, readAt: Date.now() } : n))
        );
      }
    }

    if (!update) {
      Alert.alert(
        "Updates unavailable",
        "This build cannot install app updates automatically. Download the latest Pinglet APK from the release page."
      );
      return;
    }

    setCheckingUpdateId(item.id);
    try {
      // The user explicitly asked to update, so show the published release
      // even if it has the same version code (rebuilt APK) or was dismissed.
      const result = await update.checkForUpdate(true, {
        allowSameVersion: true,
        ignoreDismissed: true,
      });
      if (!result.release) {
        Alert.alert(
          result.error ? "Couldn't check for updates" : "You're up to date",
          result.error ??
            "Pinglet is already on the latest published version."
        );
        return;
      }

      // The shared modal is now visible with release details; start the
      // download immediately because the user tapped "Update now".
      void update.download();
    } finally {
      setCheckingUpdateId(null);
    }
  };

  const handleFriendRequestAction = async (
    item: NotificationItem,
    action: "accept" | "decline"
  ) => {
    const request = parseFriendRequestNotification(item.data);
    if (!request) return;

    setFriendAction({ notificationId: item.id, action });
    try {
      const result =
        action === "accept"
          ? await acceptFriendRequest(request.requestId)
          : await declineFriendRequest(request.requestId);

      if (!result.ok) {
        Alert.alert(
          action === "accept"
            ? "Couldn't accept request"
            : "Couldn't decline request",
          result.message ?? "Please try again."
        );
        return;
      }

      const resolvedKind =
        action === "accept"
          ? "friend_request_accepted"
          : "friend_request_declined";
      setItems((prev) =>
        prev.map((notification) =>
          notification.id === item.id
            ? {
                ...notification,
                title:
                  action === "accept"
                    ? "Friend request accepted"
                    : "Friend request declined",
                body:
                  action === "accept"
                    ? "You are now friends."
                    : "You declined this friend request.",
                data: JSON.stringify({ ...request, kind: resolvedKind }),
              }
            : notification
        )
      );

      if (action === "accept") {
        const friendName = request.senderName ?? "They";
        Alert.alert("Friend added", `${friendName} is now your friend.`);
      }
    } catch (e) {
      Alert.alert(
        "Something went wrong",
        (e as Error).message || "Please try again."
      );
    } finally {
      setFriendAction(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.title, { color: theme.text }]}>Notifications</Text>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={[styles.emptyText, { color: theme.muted }]}>{error}</Text>
          <TouchableOpacity onPress={() => load()}>
            <Text style={[styles.retryText, { color: theme.accent }]}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centered}>
          <HugeiconsIcon icon={BellIcon} size={48} color={theme.muted} strokeWidth={1.5} />
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            No notifications yet
          </Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={theme.accent}
            />
          }
          renderItem={({ item }) => {
            const Icon = ICONS[item.type] ?? BellIcon;
            const unread = !item.readAt;
            const appUpdate = parseAppUpdateNotification(item.data);
            const friendRequest = parseFriendRequestNotification(item.data);
            const checkingUpdate = checkingUpdateId === item.id;
            const resolvingFriend =
              friendAction?.notificationId === item.id
                ? friendAction.action
                : null;
            return (
              <TouchableOpacity
                style={[
                  styles.row,
                  { backgroundColor: unread ? theme.surface : "transparent" },
                ]}
                onPress={() => handlePress(item)}
                activeOpacity={0.7}
              >
                <View style={[styles.iconWrap, { backgroundColor: theme.accentLight }]}>
                  <HugeiconsIcon icon={Icon} size={18} color={theme.accent} strokeWidth={2} />
                </View>
                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text
                      style={[
                        styles.rowTitle,
                        { color: theme.text, fontWeight: unread ? "700" : "500" },
                      ]}
                      numberOfLines={2}
                    >
                      {item.title}
                    </Text>
                    {unread && <View style={[styles.dot, { backgroundColor: theme.accent }]} />}
                  </View>
                  {item.body ? (
                    <Text style={[styles.rowBodyText, { color: theme.muted }]} numberOfLines={2}>
                      {item.body}
                    </Text>
                  ) : null}
                  <Text style={[styles.rowTime, { color: theme.muted }]}>
                    {relativeTime(item.createdAt)}
                  </Text>
                </View>
                {friendRequest ? (
                  <View style={styles.friendActions}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Accept friend request from ${friendRequest.senderName ?? "this user"}`}
                      style={[
                        styles.friendAcceptButton,
                        {
                          backgroundColor: theme.accent,
                          opacity: resolvingFriend ? 0.6 : 1,
                        },
                      ]}
                      onPress={() => {
                        void handleFriendRequestAction(item, "accept");
                      }}
                      disabled={resolvingFriend !== null}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.friendActionText, { color: theme.white }]}>
                        {resolvingFriend === "accept" ? "Adding…" : "Accept"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={`Decline friend request from ${friendRequest.senderName ?? "this user"}`}
                      style={[
                        styles.friendDeclineButton,
                        {
                          borderColor: theme.border,
                          opacity: resolvingFriend ? 0.6 : 1,
                        },
                      ]}
                      onPress={() => {
                        void handleFriendRequestAction(item, "decline");
                      }}
                      disabled={resolvingFriend !== null}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.friendActionText, { color: theme.muted }]}>
                        {resolvingFriend === "decline" ? "Declining…" : "Decline"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : appUpdate ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={[
                      styles.updateButton,
                      { backgroundColor: theme.accent, opacity: checkingUpdate ? 0.7 : 1 },
                    ]}
                    onPress={() => {
                      void handleUpdatePress(item);
                    }}
                    disabled={checkingUpdate}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.updateButtonText, { color: theme.white }]}>
                      {checkingUpdate ? "Checking…" : "Update"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  title: { flex: 1, fontSize: 18, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Outfit" },
  retryText: { fontSize: 14, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  listContent: { paddingVertical: 8 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { flex: 1, fontSize: 15, fontFamily: "Outfit" },
  rowBodyText: { fontSize: 14, fontFamily: "Outfit", lineHeight: 18 },
  rowTime: { fontSize: 12, fontFamily: "Outfit" },
  updateButton: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  updateButtonText: { fontSize: 13, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  friendActions: { gap: 6, alignItems: "stretch" },
  friendAcceptButton: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
  },
  friendDeclineButton: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
  },
  friendActionText: { fontSize: 12, fontWeight: "600", fontFamily: "OutfitSemiBold" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
});