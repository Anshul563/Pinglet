import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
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
const H_PADDING = 16;
const GAP = 12;

type PreviewTarget = { item: ChatTheme | null };

export default function ChatThemeScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { themes, selected, loading, error, hydrate, select } = useChatThemeStore();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    Haptics.selectionAsync();
    try {
      await hydrate(true);
    } finally {
      setRefreshing(false);
    }
  };

  const cardWidth = (width - H_PADDING * 2 - GAP) / 2;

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

  const openPreview = (item: ChatTheme | null) => {
    Haptics.selectionAsync();
    setPreview({ item });
  };

  const closePreview = () => setPreview(null);

  const isBusy = pendingId !== null;

  const previewPalette = preview
    ? preview.item
      ? buildChatPalette(preview.item.config, theme)
      : defaultChatPalette(theme)
    : null;
  const previewName = preview?.item?.name ?? "Default";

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
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.accent}
            colors={[theme.accent]}
            progressBackgroundColor={theme.surface}
          />
        }
      >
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
              width={cardWidth}
              selected={!selected}
              pending={pendingId === DEFAULT_KEY}
              disabled={isBusy}
              onPress={() => handleSelect(null)}
              onPreview={() => openPreview(null)}
            />

            {themes.map((item) => (
              <ThemeCard
                key={item.id}
                item={item}
                width={cardWidth}
                selected={selected?.id === item.id}
                pending={pendingId === item.id}
                disabled={isBusy}
                onPress={() => handleSelect(item.id)}
                onPreview={() => openPreview(item)}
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

      <Modal
        visible={preview !== null}
        transparent
        animationType="fade"
        onRequestClose={closePreview}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.profile.overlay }]}
            onPress={closePreview}
            accessibilityLabel="Close preview"
          />
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.background, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text
                style={[styles.modalTitle, { color: theme.text }]}
                numberOfLines={1}
              >
                {previewName}
              </Text>
              <TouchableOpacity
                onPress={closePreview}
                style={[styles.closeButton, { backgroundColor: theme.surface }]}
                accessibilityRole="button"
                accessibilityLabel="Close preview"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  size={18}
                  color={theme.text}
                  strokeWidth={2}
                />
              </TouchableOpacity>
            </View>

            {previewPalette ? (
              <ChatThemePreview
                palette={previewPalette}
                name={previewName}
                title="Pinglet"
              />
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function DefaultCard({
  theme,
  width,
  selected,
  pending,
  disabled,
  onPress,
  onPreview,
}: {
  theme: Theme;
  width: number;
  selected: boolean;
  pending: boolean;
  disabled: boolean;
  onPress: () => void;
  onPreview: () => void;
}) {
  return (
    <View
      style={[
        styles.card,
        {
          width,
          backgroundColor: theme.surface,
          borderColor: selected ? theme.accent : theme.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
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

      <EyeButton
        label="Preview default theme"
        surface={theme.surface}
        border={theme.border}
        color={theme.text}
        onPress={onPreview}
      />
    </View>
  );
}

function ThemeCard({
  item,
  width,
  selected,
  pending,
  disabled,
  onPress,
  onPreview,
}: {
  item: ChatTheme;
  width: number;
  selected: boolean;
  pending: boolean;
  disabled: boolean;
  onPress: () => void;
  onPreview: () => void;
}) {
  const { theme } = useTheme();
  const colors = item.config.colors;
  return (
    <View
      style={[
        styles.card,
        {
          width,
          backgroundColor: theme.surface,
          borderColor: selected ? theme.accent : theme.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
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

      <EyeButton
        label={`Preview ${item.name}`}
        surface={theme.surface}
        border={theme.border}
        color={theme.text}
        onPress={onPreview}
      />
    </View>
  );
}

function EyeButton({
  label,
  surface,
  border,
  color,
  onPress,
}: {
  label: string;
  surface: string;
  border: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.eyeButton, { backgroundColor: surface, borderColor: border }]}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
    >
      <HugeiconsIcon icon={ViewIcon} size={16} color={color} strokeWidth={2} />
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
  content: { paddingHorizontal: H_PADDING, paddingTop: 8 },
  centered: { paddingVertical: 40, alignItems: "center" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  card: {
    borderRadius: 16,
    overflow: "hidden",
  },
  swatch: {
    height: 104,
    flex: 0,
    padding: 10,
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
  eyeButton: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  modalRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 6,
    paddingRight: 2,
    paddingBottom: 10,
  },
  modalTitle: { flex: 1, fontSize: 16, fontFamily: "OutfitSemiBold" },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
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
