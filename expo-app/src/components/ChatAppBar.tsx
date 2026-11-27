import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import Call02Icon from "@hugeicons/core-free-icons/Call02Icon";
import MoreVerticalIcon from "@hugeicons/core-free-icons/MoreVerticalIcon";
import { useTheme } from "@/context/ThemeContext";

interface ChatAppBarProps {
  title: string;
  initials?: string;
  avatarUri?: string | null;
  subtitle?: string;
  statusDotColor?: string;
  onBack: () => void;
  onTitlePress?: () => void;
  onCallPress?: () => void;
  onMenuPress?: () => void;
  colors?: {
    surface: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
  };
}

const PILL_HEIGHT = 46;

export function ChatAppBar({
  title,
  initials,
  avatarUri,
  subtitle,
  statusDotColor,
  onBack,
  onTitlePress,
  onCallPress,
  onMenuPress,
  colors,
}: ChatAppBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const surface = colors?.surface ?? theme.surface;
  const border = colors?.border ?? theme.pillBorder;
  const textColor = colors?.text ?? theme.text;
  const mutedColor = colors?.muted ?? theme.muted;
  const accentColor = colors?.accent ?? theme.accent;

  const pillColors = {
    backgroundColor: surface,
    borderColor: border,
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingTop: insets.top + 8 }]}
    >
      <View style={styles.row}>
        <TouchableOpacity
          onPress={onBack}
          style={[styles.pill, styles.circle, pillColors]}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            size={22}
            color={textColor}
            strokeWidth={2.2}
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onTitlePress}
          disabled={!onTitlePress}
          style={[styles.pill, styles.identity, pillColors]}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Open ${title} profile`}
        >
          <View style={[styles.avatar, { backgroundColor: accentColor }]}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : (
              <Text style={[styles.avatarInitials, { color: theme.white }]}>
                {initials || "?"}
              </Text>
            )}
          </View>

          <View style={styles.textCol}>
            <Text
              style={[styles.title, { color: textColor }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {title}
            </Text>
            {subtitle ? (
              <View style={styles.subtitleRow}>
                {statusDotColor ? (
                  <View
                    style={[styles.dot, { backgroundColor: statusDotColor }]}
                  />
                ) : null}
                <Text
                  style={[styles.subtitle, { color: mutedColor }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {subtitle}
                </Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>

        <View style={[styles.pill, styles.actions, pillColors]}>
          {onCallPress ? (
            <TouchableOpacity
              onPress={onCallPress}
              style={styles.actionButton}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Call"
            >
              <HugeiconsIcon
                icon={Call02Icon}
                size={20}
                color={textColor}
                strokeWidth={2}
              />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={onMenuPress}
            style={styles.actionButton}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Chat menu"
          >
            <HugeiconsIcon
              icon={MoreVerticalIcon}
              size={20}
              color={textColor}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: 1,
    alignItems: "center",
  },
  circle: {
    width: PILL_HEIGHT,
    justifyContent: "center",
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    paddingLeft: 3,
    paddingRight: 14,
    gap: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: {
    width: 40,
    height: 40,
  },
  avatarInitials: {
    fontSize: 14,
    fontFamily: "OutfitBold",
  },
  textCol: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    lineHeight: 20,
    fontFamily: "OutfitSemiBold",
    includeFontPadding: false,
  },
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  subtitle: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 16,
    fontFamily: "OutfitMedium",
    includeFontPadding: false,
  },
  actions: {
    flexDirection: "row",
    minWidth: PILL_HEIGHT,
    paddingHorizontal: 2,
    justifyContent: "center",
  },
  actionButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});