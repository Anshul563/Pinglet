import { Tabs, router } from "expo-router";
import { Platform, Pressable, Text, StyleSheet, View } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import AiChat01Icon from "@hugeicons/core-free-icons/AiChat01Icon";
import AiFileIcon from "@hugeicons/core-free-icons/AiFileIcon";
import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";
import { BlurView } from "expo-blur";
import { GlassView } from "expo-glass-effect";

const VIOLET = "#A828F5";
const GLASS_BORDER = "#B8B8B8";
const SELECTED_BORDER = "#454545";
const ICON_WHITE = "#F7F7F7";

type PingletTab = {
  name: string;
  label: string;
  href: string;
  icon: any;
};

const TABS: PingletTab[] = [
  { name: "index", label: "Chats", href: "/", icon: AiChat01Icon },
  { name: "notes", label: "Notes", href: "/(tabs)/notes", icon: AiFileIcon },
  { name: "search", label: "Search", href: "/(tabs)/search", icon: AiSearchIcon },
];

function TabButton({
  label,
  icon,
  selected,
  onPress,
  circular = false,
}: {
  label: string;
  icon: any;
  selected: boolean;
  onPress: () => void;
  circular?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        circular ? styles.searchButton : styles.tabButton,
        selected && (circular ? styles.searchButtonSelected : styles.tabButtonSelected),
      ]}
    >
      <HugeiconsIcon
        icon={icon}
        size={circular ? 24 : 21}
        color={selected ? VIOLET : ICON_WHITE}
        strokeWidth={2.5}
      />
      {!circular && (
        <Text style={styles.tabLabel} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

function GlassBackground() {
  if (Platform.OS === "ios") {
    return (
      <GlassView
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        glassEffectStyle="regular"
        tintColor="#202020"
        colorScheme="dark"
      />
    );
  }

  return (
    <BlurView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      intensity={60}
      tint="dark"
    />
  );
}

function PingletTabBar({ state, descriptors, insets }: any) {
  const renderTab = (name: string, circular = false) => {
    const route = state.routes.find((item: any) => item.name === name);
    const tab = TABS.find((item) => item.name === name);
    if (!route || !tab) return null;

    const focused = state.index === state.routes.indexOf(route);

    const onPress = () => {
      if (!focused) {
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
      />
    );
  };

  return (
    <View
      style={[
        styles.barContainer,
        { paddingBottom: Math.max(insets?.bottom ?? 0, 12) },
      ]}
    >
      <View style={styles.barRow}>
        <View style={styles.glassCapsule}>
          <GlassBackground />
          <View style={styles.tabsRow}>
            {renderTab("index")}
            {renderTab("notes")}
          </View>
        </View>
        <View style={styles.glassSearch}>
          <GlassBackground />
          {renderTab("search", true)}
        </View>
      </View>
    </View>
  );
}

export default function PingletTabs() {
  return (
    <Tabs
      tabBar={(props) => <PingletTabBar {...props} />}
      screenOptions={{ headerShown: false }}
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
    borderColor: GLASS_BORDER,
    borderWidth: 1,
    backgroundColor: "rgba(17, 17, 17, 0.72)",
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
    backgroundColor: "rgba(36, 36, 36, 0.82)",
    borderColor: SELECTED_BORDER,
    borderWidth: 1,
  },
  tabLabel: {
    color: ICON_WHITE,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  glassSearch: {
    width: 58,
    height: 58,
    borderRadius: 29,
    overflow: "hidden",
    borderColor: GLASS_BORDER,
    borderWidth: 1,
    backgroundColor: "rgba(17, 17, 17, 0.72)",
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
    borderColor: VIOLET,
    borderWidth: 1.5,
  },
});
