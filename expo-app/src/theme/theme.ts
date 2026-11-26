import { Colors } from "@/constants/colors";

export type ThemeName = "light" | "dark";

export type ProfilePalette = {
  header: string;
  sheet: string;
  card: string;
  cardBorder: string;
  chip: string;
  onBrand: string;
  onBrandMuted: string;
  onBrandAccent: string;
  divider: string;
  muted: string;
  icon: string;
  iconBackground: string;
  danger: string;
  dangerBackground: string;
  overlay: string;
  statusFree: string;
  statusBusy: string;
  statusSleeping: string;
};

export type Theme = {
  name: ThemeName;
  background: string;
  surface: string;
  panel: string;
  text: string;
  muted: string;
  border: string;
  pillBorder: string;
  selectedBorder: string;
  accent: string;
  accentLight: string;
  accentSoft: string;
  card: string;
  white: string;
  profile: ProfilePalette;
};

const sharedProfile = {
  header: Colors.profileHeader,
  chip: Colors.profileCardDark,
  onBrand: Colors.white,
  onBrandMuted: "rgba(255, 255, 255, 0.75)",
  onBrandAccent: Colors.violetLight,
  dangerBackground: "rgba(255, 107, 107, 0.14)",
  overlay: "rgba(8, 3, 16, 0.6)",
  statusFree: Colors.statusFree,
  statusBusy: Colors.statusBusy,
  statusSleeping: Colors.statusSleeping,
} as const;

export const LightTheme: Theme = {
  name: "light",
  background: Colors.lightBackground,
  surface: Colors.white,
  panel: Colors.white,
  text: Colors.lightText,
  muted: Colors.lightMuted,
  border: "rgba(27, 16, 48, 0.12)",
  pillBorder: "rgba(27, 16, 48, 0.18)",
  selectedBorder: Colors.selectedBorder,
  accent: Colors.violet,
  accentLight: Colors.violetLight,
  accentSoft: "rgba(168, 40, 245, 0.08)",
  card: Colors.white,
  white: Colors.white,
  profile: {
    ...sharedProfile,
    sheet: Colors.lightBackground,
    card: Colors.profileCardLight,
    cardBorder: "rgba(27, 16, 48, 0.06)",
    divider: "rgba(27, 16, 48, 0.08)",
    muted: Colors.profileMutedLight,
    icon: "#7A1BBF",
    iconBackground: "rgba(168, 40, 245, 0.12)",
    danger: Colors.profileDangerLight,
    dangerBackground: "rgba(198, 46, 46, 0.09)",
  },
};

export const DarkTheme: Theme = {
  name: "dark",
  background: Colors.darkBackground,
  surface: Colors.darkSurface,
  panel: Colors.darkPanel,
  text: Colors.iconWhite,
  muted: Colors.muted,
  border: "rgba(255, 255, 255, 0.12)",
  pillBorder: "rgba(255, 255, 255, 0.16)",
  selectedBorder: Colors.selectedBorder,
  accent: Colors.violet,
  accentLight: Colors.violetLight,
  accentSoft: "rgba(199, 125, 255, 0.14)",
  card: Colors.darkSurface,
  white: Colors.white,
  profile: {
    ...sharedProfile,
    sheet: Colors.profileSheetDark,
    card: Colors.profileCardDark,
    cardBorder: "rgba(255, 255, 255, 0.05)",
    divider: "rgba(255, 255, 255, 0.08)",
    muted: Colors.profileMutedDark,
    icon: Colors.violetLight,
    iconBackground: "rgba(199, 125, 255, 0.14)",
    danger: Colors.profileDangerDark,
  },
};

export const getTheme = (name: ThemeName): Theme =>
  name === "dark" ? DarkTheme : LightTheme;
