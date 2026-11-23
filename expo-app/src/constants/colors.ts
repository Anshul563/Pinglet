export const Colors = {
  violet: "#A828F5",
  violetLight: "#C77DFF",
  glassBorder: "#B8B8B8",
  selectedBorder: "#454545",
  iconWhite: "#F7F7F7",
  darkBackground: "#0A0A0A",
  darkSurface: "#1A1A1A",
  darkPanel: "#111111",
  lightBackground: "#FBF5FF",
  lightText: "#1B1030",
  lightMuted: "#453555",
  muted: "#666666",
  white: "#FFFFFF",
  black: "#000000",
  transparent: "transparent",
} as const;

export type ColorKey = keyof typeof Colors;
