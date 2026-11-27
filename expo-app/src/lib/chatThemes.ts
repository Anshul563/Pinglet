import { apiRequest } from "@/lib/api";
import type { Theme } from "@/theme/theme";

export type ChatThemeWallpaper =
  | { type: "solid"; color: string }
  | {
      type: "gradient";
      gradient: { stops: { color: string; offset?: number }[]; angle?: number };
    }
  | { type: "image"; key: string };

export type ChatThemeConfig = {
  colors: {
    primary: string;
    secondary?: string;
    background: string;
    surface: string;
    text: string;
    accent: string;
  };
  radius: number;
  wallpaper: ChatThemeWallpaper;
  gradients?: { stops: { color: string; offset?: number }[]; angle?: number }[];
};

export type ChatTheme = {
  id: string;
  slug: string;
  name: string;
  isPremium: boolean;
  sortOrder: number;
  config: ChatThemeConfig;
  wallpaperKey: string | null;
  previewKey: string | null;
};

export type ChatThemePalette = {
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  myBubble: string;
  myBubbleText: string;
  otherBubble: string;
  otherBubbleText: string;
  radius: number;
  wallpaper: ChatThemeWallpaper | null;
};

function normalizeHex(value: string): string {
  const hex = value.replace("#", "").trim();
  return hex.length >= 6 ? hex.slice(0, 8) : hex.padEnd(6, "0");
}

/** Append/replace the alpha channel on a #RRGGBB or #RRGGBBAA color. */
export function withAlpha(value: string, alpha: number): string {
  const hex = normalizeHex(value);
  const rgb = hex.slice(0, 6);
  const byte = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, "0");
  return `#${rgb}${byte}`;
}

function luminance(value: string): number {
  const hex = normalizeHex(value).slice(0, 6);
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const channel = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Pick black or white text that reads best on the given background. */
export function readableOn(background: string): string {
  const l = luminance(background);
  const whiteContrast = 1.05 / (l + 0.05);
  const blackContrast = (l + 0.05) / 0.05;
  return whiteContrast >= blackContrast ? "#FFFFFF" : "#111111";
}

export function buildChatPalette(
  config: ChatThemeConfig | null | undefined,
  fallback: Theme
): ChatThemePalette {
  if (!config || typeof config !== "object" || !config.colors) {
    return defaultChatPalette(fallback);
  }
  const colors = config.colors;
  const myBubble = colors.primary;
  return {
    background: colors.background,
    surface: colors.surface,
    text: colors.text,
    muted: withAlpha(colors.text, 0.6),
    border: withAlpha(colors.text, 0.16),
    accent: colors.accent,
    myBubble,
    myBubbleText: readableOn(myBubble),
    otherBubble: colors.secondary ?? colors.surface,
    otherBubbleText: colors.text,
    radius: typeof config.radius === "number" ? config.radius : 16,
    wallpaper: config.wallpaper ?? null,
  };
}

export function defaultChatPalette(theme: Theme): ChatThemePalette {
  return {
    background: theme.background,
    surface: theme.surface,
    text: theme.text,
    muted: theme.muted,
    border: theme.border,
    accent: theme.accent,
    myBubble: theme.accent,
    myBubbleText: theme.white,
    otherBubble: theme.surface,
    otherBubbleText: theme.text,
    radius: 16,
    wallpaper: null,
  };
}

export async function getChatThemes(): Promise<ChatTheme[]> {
  // `/api/themes` returns the raw { version, themes } payload rather than the
  // usual { success, data } envelope, so read it directly.
  const raw = (await apiRequest("GET", "/api/themes", undefined, {
    authenticated: true,
  })) as unknown as { themes?: ChatTheme[]; message?: string };
  if (!Array.isArray(raw?.themes)) {
    throw new Error(raw?.message || "Could not load themes");
  }
  return raw.themes;
}

export async function getMyChatThemeId(): Promise<string | null> {
  const result = await apiRequest<{ chatThemeId?: string | null }>(
    "GET",
    "/api/auth/me",
    undefined,
    { authenticated: true }
  );
  return result.data?.chatThemeId ?? null;
}

export async function selectChatTheme(themeId: string | null): Promise<string | null> {
  const result = await apiRequest<{ chatThemeId: string | null }>(
    "PUT",
    "/api/me/chat-theme",
    { themeId },
    { authenticated: true }
  );
  if (!result.success) {
    throw new Error(result.message || "Could not save theme");
  }
  return result.data?.chatThemeId ?? null;
}
