import { create } from "zustand";
import { LightTheme, DarkTheme } from "@/theme/theme";
import type { Theme, ThemeName } from "@/theme/theme";

interface ThemeState {
  userTheme: ThemeName | null;
  systemScheme: "light" | "dark";
  setTheme: (name: ThemeName | null) => void;
  toggleTheme: () => void;
  setSystemScheme: (scheme: "light" | "dark") => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  userTheme: null,
  systemScheme: "light",
  setTheme: (name) => set({ userTheme: name }),
  toggleTheme: () =>
    set((state) => ({
      userTheme: (state.userTheme ?? (state.systemScheme === "dark" ? "dark" : "light")) === "dark" ? "light" : "dark",
    })),
  setSystemScheme: (scheme) => set({ systemScheme: scheme }),
}));

export function useEffectiveThemeName(): ThemeName {
  const userTheme = useThemeStore((s) => s.userTheme);
  const systemScheme = useThemeStore((s) => s.systemScheme);
  return userTheme ?? (systemScheme === "dark" ? "dark" : "light");
}

export function useEffectiveTheme(): Theme {
  const name = useEffectiveThemeName();
  return name === "dark" ? DarkTheme : LightTheme;
}

// Backwards-compatible hook.
export function useTheme() {
  const theme = useEffectiveTheme();
  const setTheme = useThemeStore((s) => s.setTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  return { theme, setTheme, toggleTheme };
}