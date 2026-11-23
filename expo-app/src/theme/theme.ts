import { Colors } from "@/constants/colors";

export type ThemeName = "light" | "dark";

export type Theme = {
  name: ThemeName;
  background: string;
  surface: string;
  panel: string;
  text: string;
  muted: string;
  border: string;
  selectedBorder: string;
  accent: string;
  accentLight: string;
  card: string;
  white: string;
};

export const LightTheme: Theme = {
  name: "light",
  background: Colors.lightBackground,
  surface: Colors.white,
  panel: Colors.white,
  text: Colors.lightText,
  muted: Colors.lightMuted,
  border: Colors.glassBorder,
  selectedBorder: Colors.selectedBorder,
  accent: Colors.violet,
  accentLight: Colors.violetLight,
  card: Colors.white,
  white: Colors.white,
};

export const DarkTheme: Theme = {
  name: "dark",
  background: Colors.darkBackground,
  surface: Colors.darkSurface,
  panel: Colors.darkPanel,
  text: Colors.iconWhite,
  muted: Colors.muted,
  border: Colors.glassBorder,
  selectedBorder: Colors.selectedBorder,
  accent: Colors.violet,
  accentLight: Colors.violetLight,
  card: Colors.darkSurface,
  white: Colors.white,
};

export const getTheme = (name: ThemeName): Theme =>
  name === "dark" ? DarkTheme : LightTheme;
