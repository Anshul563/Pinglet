import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import { useTheme } from "@/context/ThemeContext";
import { withAlpha } from "@/lib/chatThemes";

export function useAuthAppearance() {
  const { theme } = useTheme();
  const isDark = theme.name === "dark";
  const mutedText = isDark ? "#B8B3C5" : theme.muted;
  const placeholderText = isDark ? "rgba(184, 179, 197, 0.58)" : theme.muted;
  const palette = {
    gradient: isDark
      ? (["#07030D", "#150A28", "#09040F"] as const)
      : (["#F7F2FF", "#F6F6FA", "#FFFFFF"] as const),
    card: isDark ? "rgba(24, 19, 35, 0.92)" : "#FFFFFF",
    field: isDark ? "rgba(255, 255, 255, 0.045)" : "#F8F7FC",
    fieldBorder: isDark
      ? "rgba(255, 255, 255, 0.1)"
      : "rgba(27, 16, 48, 0.1)",
    fieldShadow: isDark ? "#000000" : "#1C1230",
  };

  return { theme, isDark, mutedText, placeholderText, palette };
}

export type AuthPalette = ReturnType<typeof useAuthAppearance>["palette"];

export function authFieldIconBackground(accent: string, isDark: boolean) {
  return withAlpha(accent, isDark ? 0.18 : 0.1);
}

type AuthScreenProps = {
  eyebrow: string;
  heading: string;
  subtitle: string;
  onBack: () => void;
  children: ReactNode;
  footer?: ReactNode;
  footnote?: string;
};

export function AuthScreen({
  eyebrow,
  heading,
  subtitle,
  onBack,
  children,
  footer,
  footnote,
}: AuthScreenProps) {
  const { theme, isDark, mutedText, palette } = useAuthAppearance();
  const { height } = useWindowDimensions();
  const compact = height < 720;

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <LinearGradient
        colors={palette.gradient}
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
              ? "rgba(168, 40, 245, 0.28)"
              : "rgba(168, 40, 245, 0.13)",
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
              : "rgba(79, 124, 255, 0.1)",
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
                style={styles.logo}
                tintColor={theme.accent}
                contentFit="contain"
              />
            </View>
            <Text style={[styles.brandName, { color: theme.text }]}>
              Pinglet
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.backButton,
              {
                backgroundColor: isDark
                  ? "rgba(255, 255, 255, 0.06)"
                  : "rgba(255, 255, 255, 0.78)",
                borderColor: theme.border,
              },
            ]}
            onPress={onBack}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              size={14}
              color={mutedText}
              strokeWidth={2.4}
            />
            <Text style={[styles.backText, { color: mutedText }]}>Back</Text>
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={[
              styles.content,
              compact && styles.contentCompact,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.main}>
              <View style={[styles.intro, compact && styles.introCompact]}>
                <View style={styles.eyebrowRow}>
                  <View
                    style={[
                      styles.eyebrowDot,
                      { backgroundColor: theme.accent },
                    ]}
                  />
                  <Text style={[styles.eyebrow, { color: theme.accent }]}>
                    {eyebrow}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.heading,
                    compact && styles.headingCompact,
                    { color: theme.text },
                  ]}
                >
                  {heading}
                </Text>
                <Text
                  style={[
                    styles.subtitle,
                    compact && styles.subtitleCompact,
                    { color: mutedText },
                  ]}
                >
                  {subtitle}
                </Text>
              </View>

              <View
                style={[
                  styles.card,
                  compact && styles.cardCompact,
                  {
                    backgroundColor: palette.card,
                    borderColor: theme.border,
                    shadowColor: palette.fieldShadow,
                    shadowOpacity: isDark ? 0.35 : 0.08,
                  },
                ]}
              >
                {children}
              </View>

              {footer}

              {footnote ? (
                <Text
                  style={[
                    styles.footnote,
                    {
                      color: isDark
                        ? "rgba(184, 179, 197, 0.68)"
                        : mutedText,
                    },
                  ]}
                >
                  {footnote}
                </Text>
              ) : null}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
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
  flex: {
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
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  backText: {
    fontSize: 13,
    fontFamily: "OutfitSemiBold",
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 18,
  },
  contentCompact: {
    justifyContent: "flex-start",
    paddingTop: 8,
    paddingBottom: 14,
  },
  main: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  intro: {
    marginBottom: 22,
  },
  introCompact: {
    marginBottom: 14,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 10,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    fontFamily: "OutfitSemiBold",
  },
  heading: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: "OutfitBold",
    letterSpacing: -0.8,
  },
  headingCompact: {
    fontSize: 28,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: "Outfit",
    marginTop: 10,
    maxWidth: 360,
  },
  subtitleCompact: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
  cardCompact: {
    borderRadius: 20,
    padding: 16,
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    fontFamily: "Outfit",
    textAlign: "center",
    marginTop: 12,
    paddingHorizontal: 12,
  },
});
