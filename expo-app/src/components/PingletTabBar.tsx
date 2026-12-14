import { Tabs, router } from "expo-router";
import { Platform, Pressable, Text, StyleSheet, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import CameraAdd01Icon from "@hugeicons/core-free-icons/CameraAdd01Icon";
import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";
import { BlurView } from "expo-blur";
import { GlassView } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

type PingletTab = {
  name: string;
  label: string;
  href: string;
  icon: any;
};

const TABS: PingletTab[] = [
  { name: "index", label: "Chats", href: "/", icon: Message01Icon },
  { name: "pings", label: "Pings", href: "/(tabs)/pings", icon: CameraAdd01Icon },
  {
    name: "search",
    label: "Search",
    href: "/(tabs)/search",
    icon: AiSearchIcon,
  },
];

function TabButton({
  label,
  icon,
  selected,
  onPress,
  circular = false,
  theme,
}: {
  label: string;
  icon: any;
  selected: boolean;
  onPress: () => void;
  circular?: boolean;
  theme: any;
}) {
  const inactiveColor = theme.name === "light" ? theme.muted : theme.text;
  const iconColor = selected ? theme.accent : inactiveColor;
  const labelColor = selected ? theme.accent : inactiveColor;
  const selectedStyle =
    theme.name === "light"
      ? { backgroundColor: theme.accentSoft, borderColor: theme.accent }
      : { backgroundColor: theme.surface, borderColor: theme.selectedBorder };

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        circular ? styles.searchButton : styles.tabButton,
        selected &&
          [
            circular ? styles.searchButtonSelected : styles.tabButtonSelected,
            selectedStyle,
          ],
      ]}
    >
      <HugeiconsIcon
        icon={icon}
        size={circular ? 24 : 21}
        color={iconColor}
        strokeWidth={2.5}
      />
      {!circular && (
        <Text style={[styles.tabLabel, { color: labelColor }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function GlassBackground({ theme }: { theme: any }) {
  if (Platform.OS === "ios") {
    return (
      <GlassView
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        glassEffectStyle="regular"
        tintColor={theme.panel}
        colorScheme={theme.name}
      />
    );
  }

  return (
    <BlurView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      intensity={60}
      tint={theme.name === "dark" ? "dark" : "light"}
    />
  );
}

function PingletTabBar({ state, descriptors, insets }: any) {
  const { theme } = useTheme();

  const renderTab = (name: string, circular = false) => {
    const route = state.routes.find((item: any) => item.name === name);
    const tab = TABS.find((item) => item.name === name);
    if (!route || !tab) return null;

    const focused = state.index === state.routes.indexOf(route);

    const onPress = () => {
      if (!focused) {
        if (Platform.OS !== "web") {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        }
        router.push(tab.href as any);
      }
    };

    return (
      <TabButton
        key={route.key}
        label={tab.label}
        icon={tab.icon}
        selected={focused}
        onPress={onPress}
        circular={circular}
        theme={theme}
      />
    );
  };

  return (
    <View
      style={[
        styles.barContainer,
        {
          paddingBottom: Math.max(insets?.bottom ?? 0, 12),
          backgroundColor: theme.background,
        },
      ]}
    >
      <View style={styles.barRow}>
        <View style={[
          styles.glassCapsule,
          { borderColor: theme.border, backgroundColor: theme.panel },
        ]}>
          <GlassBackground theme={theme} />
          <View style={styles.tabsRow}>
            {renderTab("index")}
            {renderTab("pings")}
          </View>
        </View>
        <View style={[
          styles.glassSearch,
          { borderColor: theme.border, backgroundColor: theme.panel },
        ]}>
          <GlassBackground theme={theme} />
          {renderTab("search", true)}
        </View>
      </View>
    </View>
  );
}

export default function PingletTabs() {
  const { theme } = useTheme();

  return (
    <Tabs
      tabBar={(props) => <PingletTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: theme.background,
        },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{ title: tab.label }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    width: "100%",
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  barRow: {
    width: "100%",
    maxWidth: 254,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  glassCapsule: {
    flex: 1,
    height: 58,
    borderRadius: 29,
    overflow: "hidden",
    borderWidth: 1,
    padding: 3,
  },
  tabsRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  tabButton: {
    flex: 1,
    height: "100%",
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  tabButtonSelected: {
    borderWidth: 1,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
    fontFamily: "Outfit",
  },
  glassSearch: {
    width: 58,
    height: 58,
    borderRadius: 29,
    overflow: "hidden",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchButton: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 29,
  },
  searchButtonSelected: {
    borderWidth: 1.5,
  },
});
