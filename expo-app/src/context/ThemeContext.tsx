import { createContext, useContext, useState, useMemo, ReactNode } from "react";
import { useColorScheme } from "react-native";
import { Theme, LightTheme, DarkTheme, ThemeName } from "@/theme/theme";

const ThemeContext = createContext<{
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (name: ThemeName) => void;
} | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [userTheme, setUserTheme] = useState<ThemeName | null>(null);

  const effectiveName: ThemeName = useMemo(
    () => (userTheme ?? (scheme === "dark" ? "dark" : "light")),
    [userTheme, scheme]
  );
  const theme = useMemo(
    () => (effectiveName === "dark" ? DarkTheme : LightTheme),
    [effectiveName]
  );

  const setTheme = (name: ThemeName) => {
    setUserTheme(name);
  };

  const toggleTheme = () => {
    setUserTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
