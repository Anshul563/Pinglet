import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Copy01Icon from "@hugeicons/core-free-icons/Copy01Icon";
import CornerUpLeftIcon from "@hugeicons/core-free-icons/CornerUpLeftIcon";
import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import Share01Icon from "@hugeicons/core-free-icons/Share01Icon";
import { saveChatImageToGallery } from "@/lib/chatImages";
import {
  getImageViewerGallery,
  requestImageViewerReply,
  type ImageViewerItem,
} from "@/lib/imageViewerStore";

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatViewerDate(timestamp: number | null | undefined): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const today = new Date();
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dateDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const difference = Math.round((todayDay - dateDay) / 86_400_000);
  const dayLabel =
    difference === 0
      ? "Today"
      : difference === 1
        ? "Yesterday"
        : `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${
            date.getFullYear() === today.getFullYear() ? "" : `${date.getFullYear()} `
          }`.trim();
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes()
  ).padStart(2, "0")}`;
  return `${dayLabel}, ${time}`;
}

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatMimeType(mimeType: string | null | undefined): string {
  if (!mimeType) return "";
  const subtype = mimeType.split("/")[1];
  return subtype ? `${subtype.toUpperCase()} image` : mimeType;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function resolveInitialGallery(params: {
  uri?: string | string[];
  viewerId?: string | string[];
}): { items: ImageViewerItem[]; index: number } {
  const viewerId = firstParam(params.viewerId);
  const stored = getImageViewerGallery();
  if (stored && viewerId && stored.nonce === viewerId && stored.items.length > 0) {
    return { items: stored.items, index: stored.index };
  }
  const uri = firstParam(params.uri);
  return {
    items: uri
      ? [
          {
            messageId: "preview",
            uri,
            senderLabel: "Photo",
          },
        ]
      : [],
    index: 0,
  };
}

function ViewerPage({
  item,
  width,
  height,
  onToggleChrome,
}: {
  item: ImageViewerItem;
  width: number;
  height: number;
  onToggleChrome: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  return (
    <View style={{ width, height }}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onToggleChrome}
        accessibilityRole="imagebutton"
        accessibilityLabel="Photo. Tap to show or hide controls."
      >
        {!failed ? (
          <Image
            source={{ uri: item.uri }}
            placeholder={
              item.blurHash ? { blurhash: item.blurHash } : undefined
            }
            placeholderContentFit="contain"
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={120}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
            accessibilityLabel="Full screen chat image"
          />
        ) : (
          <View style={styles.centered}>
            <Text style={styles.errorText}>
              This image could not be opened.
            </Text>
          </View>
        )}
      </Pressable>

      {loading && !failed ? (
        <View style={styles.centered} pointerEvents="none">
          <ActivityIndicator color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}

function ViewerAction({
  icon,
  label,
  onPress,
}: {
  icon: any;
  label: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.actionButton}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
    >
      <View style={styles.actionIcon}>
        <HugeiconsIcon icon={icon} size={21} color="#ffffff" strokeWidth={2} />
      </View>
      <Text style={styles.actionLabel} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} selectable>
        {value}
      </Text>
    </View>
  );
}

/**
 * Full-screen chat image viewer. The chat screen passes every image in the
 * conversation so the user can swipe between them, just like a messenger
 * gallery, along with the sender, time and attachment details.
 */
export default function ImageViewerScreen() {
  const params = useLocalSearchParams<{
    uri?: string | string[];
    viewerId?: string | string[];
  }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [gallery] = useState(() => resolveInitialGallery(params));
  const { items } = gallery;
  const initialIndex = Math.min(
    Math.max(gallery.index, 0),
    Math.max(items.length - 1, 0)
  );
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeItem = items[activeIndex] ?? items[0];

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (detailsOpen) {
          setDetailsOpen(false);
          return true;
        }
        return false;
      }
    );
    return () => subscription.remove();
  }, [detailsOpen]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  const toggleChrome = useCallback(() => {
    setDetailsOpen(false);
    setChromeVisible((visible) => !visible);
  }, []);

  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (width <= 0) return;
      const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
      const clamped = Math.min(Math.max(nextIndex, 0), items.length - 1);
      setActiveIndex(clamped);
      setDetailsOpen(false);
    },
    [items.length, width]
  );

  const getItemLayout = useCallback(
    (_data: ArrayLike<ImageViewerItem> | null | undefined, index: number) => ({
      length: width,
      offset: width * index,
      index,
    }),
    [width]
  );

  const handleSave = async () => {
    if (!activeItem) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const saved = await saveChatImageToGallery(activeItem.uri);
    if (saved) {
      showToast("Saved to Pinglet Images");
    } else {
      Alert.alert(
        "Could not save image",
        "Allow photo access in Settings and try again."
      );
    }
  };

  const handleShare = async () => {
    if (!activeItem) return;
    void Haptics.selectionAsync();
    try {
      await Share.share({
        url: activeItem.uri,
        message: activeItem.caption?.trim()
          ? activeItem.caption
          : "Photo shared from Pinglet",
      });
    } catch {
      Alert.alert("Could not share", "The share sheet could not be opened.");
    }
  };

  const handleCopyCaption = async () => {
    const caption = activeItem?.caption?.trim();
    if (!caption) return;
    void Haptics.selectionAsync();
    try {
      await Clipboard.setStringAsync(caption);
      showToast("Caption copied");
    } catch {
      Alert.alert("Could not copy", "The caption could not be copied.");
    }
  };

  const handleReply = () => {
    if (!activeItem) return;
    const messageId = activeItem.messageId;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    close();
    // Wait for the modal to leave the screen so the chat composer can take
    // focus and open the keyboard with the reply banner visible.
    setTimeout(() => requestImageViewerReply(messageId), 180);
  };

  if (!activeItem) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={styles.centered}>
          <Text style={styles.errorText}>No image to show.</Text>
        </View>
        <TouchableOpacity
          style={[
            styles.topIconButton,
            styles.emptyCloseButton,
            { top: insets.top + 12, left: insets.left + 16 },
          ]}
          onPress={close}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Close image preview"
          hitSlop={10}
        >
          <HugeiconsIcon
            icon={Cancel01Icon}
            size={24}
            color="#ffffff"
            strokeWidth={2.4}
          />
        </TouchableOpacity>
      </View>
    );
  }

  const dateLabel = formatViewerDate(activeItem.createdAt);
  const positionLabel =
    items.length > 1 ? `${activeIndex + 1} of ${items.length}` : "";
  const subtitle = [dateLabel, positionLabel].filter(Boolean).join(" · ");
  const caption = activeItem.caption?.trim() ?? "";

  return (
    <View style={styles.container}>
      <StatusBar style="light" hidden={!chromeVisible} />

      <FlatList
        data={items}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        keyExtractor={(item, index) => `${item.messageId}-${index}`}
        renderItem={({ item }) => (
          <ViewerPage
            item={item}
            width={width}
            height={height}
            onToggleChrome={toggleChrome}
          />
        )}
        initialScrollIndex={initialIndex}
        getItemLayout={getItemLayout}
        onMomentumScrollEnd={handleScrollEnd}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
      />

      {chromeVisible ? (
        <>
          <LinearGradient
            pointerEvents="box-none"
            colors={["rgba(0, 0, 0, 0.82)", "transparent"]}
            style={[
              styles.topBar,
              { paddingTop: insets.top + 8 },
            ]}
          >
            <TouchableOpacity
              style={styles.topIconButton}
              onPress={close}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Close image preview"
              hitSlop={8}
            >
              <HugeiconsIcon
                icon={ArrowLeft01Icon}
                size={23}
                color="#ffffff"
                strokeWidth={2.2}
              />
            </TouchableOpacity>

            <View style={styles.headerText}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {activeItem.senderLabel}
              </Text>
              {subtitle ? (
                <Text style={styles.headerSubtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>

            <TouchableOpacity
              style={[
                styles.topIconButton,
                detailsOpen ? styles.topIconButtonActive : null,
              ]}
              onPress={() => setDetailsOpen((open) => !open)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Photo details"
              hitSlop={8}
            >
              <HugeiconsIcon
                icon={InformationCircleIcon}
                size={22}
                color="#ffffff"
                strokeWidth={2}
              />
            </TouchableOpacity>
          </LinearGradient>

          <LinearGradient
            pointerEvents="box-none"
            colors={["transparent", "rgba(0, 0, 0, 0.88)"]}
            style={[
              styles.bottomBar,
              { paddingBottom: insets.bottom + 12 },
            ]}
          >
            <View style={styles.actionsRow}>
              <ViewerAction
                icon={CornerUpLeftIcon}
                label="Reply"
                onPress={handleReply}
              />
              <ViewerAction
                icon={Share01Icon}
                label="Share"
                onPress={handleShare}
              />
              <ViewerAction
                icon={Download01Icon}
                label="Save"
                onPress={handleSave}
              />
              {caption ? (
                <ViewerAction
                  icon={Copy01Icon}
                  label="Copy"
                  onPress={handleCopyCaption}
                />
              ) : null}
            </View>
          </LinearGradient>
        </>
      ) : null}

      {toast ? (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            { bottom: insets.bottom + 106 },
          ]}
        >
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        </View>
      ) : null}

      {detailsOpen ? (
        <>
          <Pressable
            style={styles.detailsBackdrop}
            onPress={() => setDetailsOpen(false)}
            accessibilityLabel="Close photo details"
          />
          <View
            style={[
              styles.detailsSheet,
              { paddingBottom: insets.bottom + 16 },
            ]}
          >
            <View style={styles.detailsHandle} />
            <View style={styles.detailsHeader}>
              <Text style={styles.detailsTitle}>Details</Text>
              <TouchableOpacity
                onPress={() => setDetailsOpen(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close details"
              >
                <HugeiconsIcon
                  icon={Cancel01Icon}
                  size={20}
                  color="rgba(255, 255, 255, 0.72)"
                  strokeWidth={2.2}
                />
              </TouchableOpacity>
            </View>
            <DetailRow label="Sent by" value={activeItem.senderLabel} />
            <DetailRow label="Date" value={dateLabel} />
            {activeItem.width && activeItem.height ? (
              <DetailRow
                label="Dimensions"
                value={`${activeItem.width} × ${activeItem.height}`}
              />
            ) : null}
            <DetailRow
              label="File size"
              value={formatFileSize(activeItem.sizeBytes)}
            />
            <DetailRow
              label="Type"
              value={formatMimeType(activeItem.mimeType)}
            />
            {caption ? <DetailRow label="Caption" value={caption} /> : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centered: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  errorText: {
    color: "#ffffff",
    fontSize: 15,
    fontFamily: "Outfit",
    textAlign: "center",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 40,
  },
  topIconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  topIconButtonActive: {
    backgroundColor: "rgba(255, 255, 255, 0.26)",
  },
  emptyCloseButton: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 16,
    lineHeight: 20,
    fontFamily: "OutfitSemiBold",
  },
  headerSubtitle: {
    color: "rgba(255, 255, 255, 0.72)",
    fontSize: 12,
    lineHeight: 16,
    fontFamily: "Outfit",
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    paddingTop: 56,
    paddingHorizontal: 8,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-around",
  },
  actionButton: {
    alignItems: "center",
    justifyContent: "center",
    width: 68,
    gap: 5,
  },
  actionIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  actionLabel: {
    color: "#ffffff",
    fontSize: 11,
    fontFamily: "OutfitMedium",
  },
  toastWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 25,
  },
  toast: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "rgba(28, 28, 32, 0.94)",
  },
  toastText: {
    color: "#ffffff",
    fontSize: 13,
    fontFamily: "OutfitMedium",
  },
  detailsBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  detailsSheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    backgroundColor: "#17181C",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  detailsHandle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255, 255, 255, 0.24)",
    marginBottom: 12,
  },
  detailsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  detailsTitle: {
    color: "#ffffff",
    fontSize: 17,
    fontFamily: "OutfitSemiBold",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 18,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255, 255, 255, 0.09)",
  },
  detailLabel: {
    color: "rgba(255, 255, 255, 0.55)",
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "Outfit",
  },
  detailValue: {
    flex: 1,
    color: "#ffffff",
    fontSize: 13,
    lineHeight: 18,
    fontFamily: "OutfitMedium",
    textAlign: "right",
  },
});
