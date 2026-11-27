import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import ColorsIcon from "@hugeicons/core-free-icons/ColorsIcon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { ChatThemePreview } from "@/components/ChatThemePreview";
import { useChatThemeStore } from "@/stores/chatThemeStore";
import {
  buildChatPalette,
  defaultChatPalette,
  type ChatTheme,
} from "@/lib/chatThemes";
import type { Theme } from "@/theme/theme";

const DEFAULT_KEY = "default";

export default function ChatThemeScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { themes, selected, loading, error, hydrate, select } = useChatThemeStore();
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const palette = selected
    ? buildChatPalette(selected.config, theme)
    : defaultChatPalette(theme);

  const handleSelect = async (themeId: string | null) => {
    if (pendingId) return;
    if (themeId === (selected?.id ?? null)) return;
    Haptics.selectionAsync();
    setPendingId(themeId ?? DEFAULT_KEY);
    try {
      await select(themeId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      const message = (e as Error).message || "Could not save this theme";
      Alert.alert(
        message.toLowerCase().includes("plus") ? "Plus required" : "Theme",
        message
      );
    } finally {
      setPendingId(null);
    }
  };

  const isBusy = pendingId !== null;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerRow, { paddingTop: insets.top + 8 }]}>
        <BackButton onPress={() => router.back()} isBackgroundVisible={false} />
        <Text style={[styles.headerTitle, { color: theme.text }]}>Chat Theme</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionTitle, { color: theme.muted }]}>
          PREVIEW
        </Text>
        <ChatThemePreview
          palette={palette}
          name={selected?.name ?? "Default"}
          title="Pinglet"
        />

        <Text style={[styles.sectionTitle, { color: theme.muted, marginTop: 20 }]}>
          THEMES
        </Text>

        {loading && themes.length === 0 ? (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : error && themes.length === 0 ? (
          <View
            style={[
              styles.errorCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.errorText, { color: theme.muted }]}>
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => hydrate(true)}
              style={[styles.retry, { backgroundColor: theme.accent }]}
              activeOpacity={0.85}
            >
              <Text style={[styles.retryText, { color: theme.white }]}>
                Try again
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.grid}>
            <DefaultCard
              theme={theme}
              selected={!selected}
              pending={pendingId === DEFAULT_KEY}
              disabled={isBusy}
              onPress={() => handleSelect(null)}
            />

            {themes.map((item) => (
              <ThemeCard
                key={item.id}
                item={item}
                selected={selected?.id === item.id}
                pending={pendingId === item.id}
                disabled={isBusy}
                onPress={() => handleSelect(item.id)}
              />
            ))}
          </View>
        )}

        {!loading && !error && themes.length === 0 ? (
          <View
            style={[
              styles.empty,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <HugeiconsIcon
              icon={ColorsIcon}
              size={26}
              color={theme.muted}
              strokeWidth={1.8}
            />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              No themes yet
            </Text>
            <Text style={[styles.emptyText, { color: theme.muted }]}>
              New chat themes will appear here once they are published.
            </Text>
          </View>
        ) : null}

        <Text style={[styles.footnote, { color: theme.muted }]}>
          Themes apply to your chats only. Premium themes require Pinglet Plus.
        </Text>
      </ScrollView>
    </View>
  );
}

function DefaultCard({
  theme,
  selected,
  pending,
  disabled,
  onPress,
}: {
  theme: Theme;
  selected: boolean;
  pending: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: selected ? theme.accent : theme.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel="Default chat theme"
    >
      <View style={[styles.swatch, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.miniBubble,
            styles.miniBubbleLeft,
            { backgroundColor: theme.surface },
          ]}
        />
        <View
          style={[
            styles.miniBubble,
            styles.miniBubbleRight,
            { backgroundColor: theme.accent },
          ]}
        />
      </View>
      <View style={styles.cardFooter}>
        <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>
          Default
        </Text>
        {pending ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : selected ? (
          <View style={[styles.check, { backgroundColor: theme.accent }]}>
            <HugeiconsIcon
              icon={Tick02Icon}
              size={12}
              color={theme.white}
              strokeWidth={3}
            />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function ThemeCard({
  item,
  selected,
  pending,
  disabled,
  onPress,
}: {
  item: ChatTheme;
  selected: boolean;
  pending: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const colors = item.config.colors;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: selected ? theme.accent : theme.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${item.name}${item.isPremium ? ", premium" : ""}`}
    >
      <ChatWallpaper
        wallpaper={item.config.wallpaper}
        fallbackColor={colors.background}
        style={styles.swatch}
      >
        <View style={styles.miniBubbles}>
          <View
            style={[
              styles.miniBubble,
              styles.miniBubbleLeft,
              { backgroundColor: colors.secondary ?? colors.surface },
            ]}
          />
          <View
            style={[
              styles.miniBubble,
              styles.miniBubbleRight,
              { backgroundColor: colors.primary },
            ]}
          />
        </View>
      </ChatWallpaper>
      <View style={styles.cardFooter}>
        <View style={styles.cardTitleRow}>
          <Text
            style={[styles.cardName, { color: theme.text }]}
            numberOfLines={1}
          >
            {item.name}
          </Text>
          {item.isPremium ? (
            <View
              style={[styles.premium, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.premiumText}>PLUS</Text>
            </View>
          ) : null}
        </View>
        {pending ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : selected ? (
          <View style={[styles.check, { backgroundColor: theme.accent }]}>
            <HugeiconsIcon
              icon={Tick02Icon}
              size={12}
              color={theme.white}
              strokeWidth={3}
            />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontFamily: "OutfitBold",
  },
  headerSpacer: { width: 36 },
  content: { paddingHorizontal: 16, paddingTop: 8 },
  sectionTitle: {
    fontSize: 12,
    fontFamily: "OutfitSemiBold",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  centered: { paddingVertical: 40, alignItems: "center" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  card: {
    width: "48%",
    borderRadius: 16,
    overflow: "hidden",
  },
  swatch: {
    height: 84,
    flex: 0,
    padding: 8,
    justifyContent: "center",
    gap: 5,
  },
  miniBubbles: { gap: 5 },
  miniBubble: { height: 12, borderRadius: 6 },
  miniBubbleLeft: { width: "62%", alignSelf: "flex-start" },
  miniBubbleRight: { width: "50%", alignSelf: "flex-end" },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    minHeight: 44,
  },
  cardTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardName: { flexShrink: 1, fontSize: 13, fontFamily: "OutfitSemiBold" },
  premium: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  premiumText: {
    fontSize: 8,
    fontFamily: "OutfitBold",
    color: "#FFFFFF",
    letterSpacing: 0.4,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  errorCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    alignItems: "center",
    gap: 12,
  },
  errorText: { fontSize: 14, fontFamily: "Outfit", textAlign: "center" },
  retry: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
  },
  retryText: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  empty: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  emptyText: {
    fontSize: 13,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  footnote: {
    marginTop: 18,
    fontSize: 12,
    fontFamily: "Outfit",
    textAlign: "center",
  },
});
