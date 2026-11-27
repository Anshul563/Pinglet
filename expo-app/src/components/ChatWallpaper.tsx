import type { ReactNode } from "react";
import { ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
import type { ChatThemeWallpaper } from "@/lib/chatThemes";

function gradientPoints(angle = 180) {
  // CSS angles: 0deg points up, 180deg points down.
  const rad = ((angle - 90) * Math.PI) / 180;
  const x = Math.cos(rad);
  const y = Math.sin(rad);
  return {
    start: { x: 0.5 - x / 2, y: 0.5 - y / 2 },
    end: { x: 0.5 + x / 2, y: 0.5 + y / 2 },
  };
}

export function ChatWallpaper({
  wallpaper,
  fallbackColor,
  style,
  children,
}: {
  wallpaper: ChatThemeWallpaper | null | undefined;
  fallbackColor: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  if (wallpaper?.type === "gradient") {
    const stops = [...wallpaper.gradient.stops]
      .sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0))
      .map((stop) => stop.color);
    const colors = (
      stops.length >= 2 ? stops : [fallbackColor, fallbackColor]
    ) as unknown as readonly [string, string, ...string[]];
    return (
      <LinearGradient
        colors={colors}
        style={[styles.fill, style]}
        {...gradientPoints(wallpaper.gradient.angle)}
      >
        {children}
      </LinearGradient>
    );
  }

  if (wallpaper?.type === "image") {
    const uri = toAbsoluteAvatarUrl(wallpaper.key);
    if (uri) {
      return (
        <ImageBackground
          source={{ uri }}
          style={[styles.fill, style]}
          resizeMode="cover"
        >
          {children}
        </ImageBackground>
      );
    }
  }

  return (
    <View
      style={[
        styles.fill,
        { backgroundColor: wallpaper?.type === "solid" ? wallpaper.color : fallbackColor },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
