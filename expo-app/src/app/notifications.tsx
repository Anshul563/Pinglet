import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AtSignIcon from "@hugeicons/core-free-icons/AtSignIcon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import HeartIcon from "@hugeicons/core-free-icons/HeartIcon";
import UserAdd01Icon from "@hugeicons/core-free-icons/UserAdd01Icon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import BellIcon from "@hugeicons/core-free-icons/BellIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { router } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  type NotificationItem,
} from "@/lib/notifications";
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

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const refreshUnseen = useNotificationStore((s) => s.refreshUnseen);
  const decrement = useNotificationStore((s) => s.decrement);
  const setUnseenCount = useNotificationStore((s) => s.setUnseenCount);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await getNotifications(50);
      setItems(result.items.filter((item) => item.type !== "message"));
      void refreshUnseen();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUnseen]);

  useEffect(() => {
    load();
  }, [load]);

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

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      const changed = await markAllNotificationsRead();
      if (changed > 0) {
        setUnseenCount(0);
        setItems((prev) =>
          prev.map((n) => ({ ...n, readAt: n.readAt ?? Date.now() }))
        );
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const hasUnread = items.some((n) => !n.readAt);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.title, { color: theme.text }]}>Notifications</Text>
        <TouchableOpacity
          style={styles.markAllButton}
          onPress={handleMarkAll}
          disabled={!hasUnread || markingAll}
          accessibilityLabel="Mark all as read"
        >
          <Text
            style={[
              styles.markAllText,
              { color: hasUnread && !markingAll ? theme.accent : theme.muted },
            ]}
          >
            {markingAll ? "…" : "Mark all read"}
          </Text>
        </TouchableOpacity>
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
  markAllButton: { paddingHorizontal: 8, paddingVertical: 6 },
  markAllText: { fontSize: 13, fontWeight: "600", fontFamily: "OutfitSemiBold" },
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
  dot: { width: 8, height: 8, borderRadius: 4 },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 68 },
});