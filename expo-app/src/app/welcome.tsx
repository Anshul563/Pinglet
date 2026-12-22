import { useRef, useState } from "react";
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { router } from "expo-router";
import { useTheme } from "@/context/ThemeContext";

import Welcome1 from "@/components/WelcomeScreens/1";
import Welcome2 from "@/components/WelcomeScreens/2";
import Welcome3 from "@/components/WelcomeScreens/3";

const PAGES = [Welcome1, Welcome2, Welcome3];

export default function Welcome() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const isDark = theme.name === "dark";
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<FlatList<(typeof PAGES)[number]>>(null);

  const isLast = activeIndex === PAGES.length - 1;
  const mutedText = isDark ? "#B8B3C5" : theme.muted;
  const backgroundColors = isDark
    ? (["#07030D", "#150A28", "#09040F"] as const)
    : (["#F7F2FF", "#F6F6FA", "#FFFFFF"] as const);

  const goToLogin = () => {
    router.replace("/login");
  };

  const handleScrollEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>
  ) => {
    const next = Math.round(
      event.nativeEvent.contentOffset.x / Math.max(width, 1)
    );
    setActiveIndex(Math.max(0, Math.min(PAGES.length - 1, next)));
  };

  const handlePrimary = () => {
    if (isLast) {
      goToLogin();
      return;
    }
    const next = activeIndex + 1;
    setActiveIndex(next);
    listRef.current?.scrollToOffset({ offset: next * width, animated: true });
  };

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <LinearGradient
        colors={backgroundColors}
        locations={[0, 0.48, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Soft brand glows behind the content. */}
      <View
        pointerEvents="none"
        style={[
          styles.orb,
          styles.orbTop,
          {
            backgroundColor: isDark
              ? "rgba(168, 40, 245, 0.30)"
              : "rgba(168, 40, 245, 0.14)",
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.orb,
          styles.orbBottom,
          {
            backgroundColor: isDark
              ? "rgba(79, 124, 255, 0.18)"
              : "rgba(79, 124, 255, 0.10)",
          },
        ]}
      />

      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View
              style={[
                styles.logoBadge,
                {
                  backgroundColor: isDark
                    ? "rgba(255, 255, 255, 0.08)"
                    : "#FFFFFF",
                  borderColor: theme.border,
                },
              ]}
            >
              <Image
                source={require("@/assets/images/Pinglet.png")}
                style={[styles.logo, { tintColor: theme.accent }]}
                contentFit="contain"
              />
            </View>
            <Text style={[styles.brandName, { color: theme.text }]}>
              Pinglet
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.skipButton,
              {
                backgroundColor: isDark
                  ? "rgba(255, 255, 255, 0.06)"
                  : "rgba(255, 255, 255, 0.78)",
                borderColor: theme.border,
              },
            ]}
            onPress={goToLogin}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Skip welcome screens"
          >
            <Text style={[styles.skipText, { color: mutedText }]}>Skip</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={PAGES}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, index) => String(index)}
          renderItem={({ item: Page }) => (
            <View style={{ width, height: "100%" }}>
              <Page />
            </View>
          )}
          getItemLayout={(_, index) => ({
            length: width,
            offset: width * index,
            index,
          })}
          onMomentumScrollEnd={handleScrollEnd}
          decelerationRate="fast"
          style={styles.slider}
        />

        <View style={styles.footer}>
          <View
            style={styles.dotsRow}
            accessibilityLabel={`Page ${activeIndex + 1} of ${PAGES.length}`}
          >
            {PAGES.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      index === activeIndex
                        ? theme.accent
                        : isDark
                          ? "rgba(255, 255, 255, 0.2)"
                          : "rgba(23, 25, 28, 0.14)",
                  },
                  index === activeIndex && styles.dotActive,
                ]}
              />
            ))}
          </View>

          <TouchableOpacity
            style={[
              styles.primaryButton,
              { backgroundColor: theme.accent, shadowColor: theme.accent },
            ]}
            onPress={handlePrimary}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel={
              isLast ? "Get started" : "Continue to next welcome screen"
            }
          >
            <Text style={styles.primaryText}>
              {isLast ? "Get Started" : "Continue"}
            </Text>
            <View style={styles.primaryIcon}>
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={16}
                color="#FFFFFF"
                strokeWidth={2.6}
              />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.signInRow}
            onPress={goToLogin}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Sign in to your account"
            hitSlop={8}
          >
            <Text style={[styles.signInMuted, { color: mutedText }]}>
              Already have an account?
            </Text>
            <Text style={[styles.signInLink, { color: theme.accent }]}>
              Sign in
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: "hidden",
  },
  safe: {
    flex: 1,
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
  },
  orbTop: {
    width: 340,
    height: 340,
    top: -150,
    right: -130,
  },
  orbBottom: {
    width: 300,
    height: 300,
    bottom: -120,
    left: -140,
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 6,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  logo: {
    width: 42,
    height: 42,
  },
  brandName: {
    fontSize: 20,
    fontFamily: "OutfitBold",
    letterSpacing: -0.3,
  },
  skipButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  skipText: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
  },
  slider: {
    flex: 1,
  },
  footer: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 6,
    paddingBottom: 6,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 14,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  dotActive: {
    width: 26,
  },
  primaryButton: {
    width: "100%",
    height: 56,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    marginBottom: 14,
  },
  primaryText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "OutfitSemiBold",
    letterSpacing: 0.2,
  },
  primaryIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  signInRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 2,
  },
  signInMuted: {
    fontSize: 13,
    fontFamily: "Outfit",
  },
  signInLink: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
  },
});
