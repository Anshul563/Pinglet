import { View, StyleSheet, Text, TouchableOpacity } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
import { useTheme } from "@/context/ThemeContext";
import { BackButton } from "@/components/BackButton";

interface ChatAppBarProps {
  title: string;
  initials?: string;
  onBack: () => void;
  onMenuPress?: () => void;
}

export function ChatAppBar({ title, initials, onBack, onMenuPress }: ChatAppBarProps) {
  const { theme } = useTheme();

  return (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      <BackButton onPress={onBack} isBackgroundVisible={false} />
      <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
        <Text style={[styles.avatarInitials, { color: theme.white }]}>
          {initials || "?"}
        </Text>
      </View>
      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
        {title}
      </Text>
      <TouchableOpacity
        style={styles.menuButton}
        onPress={onMenuPress}
        accessibilityLabel="Menu"
      >
        <HugeiconsIcon icon={Menu01Icon} size={22} color={theme.text} strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  title: { flex: 1, fontSize: 17, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  menuButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
});