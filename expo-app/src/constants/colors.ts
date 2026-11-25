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

  // Profile surface palette. The header is brand-dark in both themes, so the
  // chip colours are shared while sheet/card colours flip per theme.
  profileHeader: "#140B22",
  profileSheetDark: "#1B1030",
  profileCardDark: "#2A1B42",
  profileCardLight: "#F0E6FA",
  profileMutedDark: "#B7A9CB",
  profileMutedLight: "#5B4B6E",
  profileDangerDark: "#FF6B6B",
  profileDangerLight: "#C62E2E",
  statusFree: "#22C55E",
  statusBusy: "#F5B942",
  statusSleeping: "#9CA3AF",
} as const;

export type ColorKey = keyof typeof Colors;
