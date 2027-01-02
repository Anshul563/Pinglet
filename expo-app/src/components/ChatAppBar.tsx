import {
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
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/context/ThemeContext";

interface ChatAppBarProps {
  title: string;
  initials?: string;
  avatarUri?: string | null;
  subtitle?: string;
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

const PILL_HEIGHT = 48;

export function ChatAppBar({
  title,
  initials,
  avatarUri,
  subtitle,
  onBack,
  onTitlePress,
  onCallPress,
  onMenuPress,
  colors,
}: ChatAppBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const surface = colors?.surface ?? theme.surface;
  const textColor = colors?.text ?? theme.text;
  const mutedColor = colors?.muted ?? theme.muted;
  const accentColor = colors?.accent ?? theme.accent;

  const pillColors = {
    backgroundColor: surface,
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
          <Avatar
            uri={avatarUri}
            initials={initials}
            size={40}
            backgroundColor={accentColor}
            textColor={theme.white}
            transition={0}
          />

          <View style={styles.textCol}>
            <Text
              style={[styles.title, { color: textColor }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text
                style={[styles.subtitle, { color: mutedColor }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                {subtitle}
              </Text>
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
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  circle: {
    width: PILL_HEIGHT,
    justifyContent: "center",
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    paddingLeft: 4,
    paddingRight: 12,
    gap: 10,
  },
  textCol: {
    flex: 1,
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    lineHeight: 19,
    fontFamily: "OutfitSemiBold",
    includeFontPadding: false,
  },
  subtitle: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 15,
    fontFamily: "Outfit",
    includeFontPadding: false,
  },
  actions: {
    flexDirection: "row",
    minWidth: PILL_HEIGHT,
    paddingHorizontal: 3,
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