import { create } from "zustand";
import { AsyncStorage } from "expo-sqlite/kv-store";

const STORAGE_PREFIX = "pinglet_app_settings_v1";

type AppSettingsState = {
  lowDataMode: boolean;
  hydratedFor: string | null;
  hydrate: (userId: string) => Promise<void>;
  setLowDataMode: (userId: string, enabled: boolean) => Promise<void>;
};

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}_${userId}`;
}

export const useAppSettingsStore = create<AppSettingsState>((set) => ({
  lowDataMode: false,
  hydratedFor: null,

  hydrate: async (userId) => {
    set({ lowDataMode: false, hydratedFor: null });
    try {
      const raw = await AsyncStorage.getItemAsync(storageKey(userId));
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      const lowDataMode =
        parsed &&
        typeof parsed === "object" &&
        "lowDataMode" in parsed &&
        typeof parsed.lowDataMode === "boolean"
          ? parsed.lowDataMode
          : false;
      set({ lowDataMode, hydratedFor: userId });
    } catch (error) {
      console.warn("Could not load app settings", error);
      set({ lowDataMode: false, hydratedFor: userId });
    }
  },

  setLowDataMode: async (userId, enabled) => {
    set({ lowDataMode: enabled, hydratedFor: userId });
    try {
      await AsyncStorage.setItemAsync(
        storageKey(userId),
        JSON.stringify({ lowDataMode: enabled })
      );
    } catch (error) {
      console.warn("Could not save app settings", error);
    }
  },
}));
