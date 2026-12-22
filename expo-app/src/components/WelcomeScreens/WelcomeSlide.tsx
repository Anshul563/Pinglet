import type { ComponentProps } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/context/ThemeContext";
import { withAlpha } from "@/lib/chatThemes";

type IconType = ComponentProps<typeof HugeiconsIcon>["icon"];

export interface WelcomeSlideProps {
  icon: IconType;
  accent: string;
  accentLight: string;
  eyebrow: string;
  title: string;
  description: string;
  chips: { icon: IconType; label: string }[];
  bubbleTop: string;
  bubbleBottom: string;
  bubbleIcon: IconType;
}

export default function WelcomeSlide({
  icon,
  accent,
  accentLight,
  eyebrow,
  title,
  description,
  chips,
  bubbleTop,
  bubbleBottom,
  bubbleIcon,
}: WelcomeSlideProps) {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const isDark = theme.name === "dark";
  const compact = height < 700;

  const heroSize = Math.max(
    compact ? 146 : 178,
    Math.min(
      compact ? 190 : 236,
      Math.min(width * 0.58, height * 0.27)
    )
  );
  const midSize = heroSize * 0.78;
  const coreSize = heroSize * 0.56;
  const mutedText = isDark ? "#B8B3C5" : theme.muted;
  const cardSurface = isDark ? "rgba(27, 20, 43, 0.94)" : "#FFFFFF";
  const chipSurface = isDark
    ? "rgba(255, 255, 255, 0.06)"
    : "rgba(255, 255, 255, 0.82)";

  return (
    <View style={styles.slide}>
      <View
        style={[
          styles.hero,
          {
            width: heroSize,
            height: heroSize,
            marginBottom: compact ? 18 : 24,
          },
        ]}
      >
        <View
          style={[
            styles.ring,
            {
              width: heroSize,
              height: heroSize,
              borderRadius: heroSize / 2,
              borderColor: withAlpha(accent, 0.2),
              backgroundColor: withAlpha(accent, isDark ? 0.08 : 0.05),
            },
          ]}
        />
        <View
          style={[
            styles.ring,
            {
              width: midSize,
              height: midSize,
              borderRadius: midSize / 2,
              borderColor: withAlpha(accent, 0.3),
            },
          ]}
        />
        <LinearGradient
          colors={[accentLight, accent]}
          start={{ x: 0.1, y: 0.05 }}
          end={{ x: 0.9, y: 0.95 }}
          style={[
            styles.core,
            {
              width: coreSize,
              height: coreSize,
              borderRadius: coreSize / 2,
              shadowColor: accent,
            },
          ]}
        >
          <HugeiconsIcon
            icon={icon}
            size={coreSize * 0.42}
            color="#FFFFFF"
            strokeWidth={2}
          />
        </LinearGradient>

        <View
          style={[
            styles.floatBubble,
            styles.floatTop,
            { backgroundColor: cardSurface, borderColor: theme.border },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: accent }]} />
          <Text
            style={[
              styles.floatText,
              { color: theme.text, fontSize: compact ? 11 : 12 },
            ]}
          >
            {bubbleTop}
          </Text>
        </View>

        <View
          style={[
            styles.floatBubble,
            styles.floatBottom,
            { backgroundColor: cardSurface, borderColor: theme.border },
          ]}
        >
          <View
            style={[
              styles.floatIcon,
              {
                backgroundColor: withAlpha(accent, isDark ? 0.22 : 0.12),
                width: compact ? 20 : 22,
                height: compact ? 20 : 22,
                borderRadius: compact ? 10 : 11,
              },
            ]}
          >
            <HugeiconsIcon
              icon={bubbleIcon}
              size={compact ? 11 : 12}
              color={accent}
              strokeWidth={2.4}
            />
          </View>
          <Text
            style={[
              styles.floatText,
              { color: theme.text, fontSize: compact ? 11 : 12 },
            ]}
          >
            {bubbleBottom}
          </Text>
        </View>
      </View>

      <Text
        style={[
          styles.eyebrow,
          { color: accent, marginBottom: compact ? 6 : 8 },
        ]}
      >
        {eyebrow}
      </Text>
      <Text
        style={[
          styles.title,
          compact && styles.titleCompact,
          { color: theme.text },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          styles.description,
          compact && styles.descriptionCompact,
          { color: mutedText },
        ]}
      >
        {description}
      </Text>

      <View style={styles.chipsRow}>
        {chips.map((chip) => (
          <View
            key={chip.label}
            style={[
              styles.chip,
              { backgroundColor: chipSurface, borderColor: theme.border },
            ]}
          >
            <HugeiconsIcon
              icon={chip.icon}
              size={13}
              color={accent}
              strokeWidth={2.4}
            />
            <Text style={[styles.chipText, { color: theme.text }]}>
              {chip.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  hero: {
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    borderWidth: 1.5,
  },
  core: {
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  floatBubble: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  floatTop: {
    top: 4,
    right: -2,
    transform: [{ rotate: "-3deg" }],
  },
  floatBottom: {
    bottom: 0,
    left: -6,
    transform: [{ rotate: "2.5deg" }],
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  floatIcon: {
    alignItems: "center",
    justifyContent: "center",
  },
  floatText: {
    fontFamily: "OutfitSemiBold",
  },
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    fontFamily: "OutfitSemiBold",
  },
  title: {
    maxWidth: 340,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.8,
    fontFamily: "OutfitBold",
    textAlign: "center",
    marginBottom: 10,
  },
  titleCompact: {
    fontSize: 27,
    lineHeight: 33,
    marginBottom: 8,
  },
  description: {
    maxWidth: 320,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: "Outfit",
    textAlign: "center",
    marginBottom: 18,
  },
  descriptionCompact: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontFamily: "OutfitSemiBold",
  },
});
