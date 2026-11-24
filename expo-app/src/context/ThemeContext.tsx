import React, { useEffect } from "react";
import { useColorScheme } from "react-native";
import { useThemeStore } from "@/stores/themeStore";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const setSystemScheme = useThemeStore((s) => s.setSystemScheme);
  useEffect(() => {
    setSystemScheme(scheme === "dark" ? "dark" : "light");
  }, [scheme, setSystemScheme]);
  return <>{children}</>;
}

export { useTheme } from "@/stores/themeStore";