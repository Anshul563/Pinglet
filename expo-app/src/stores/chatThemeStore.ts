import { create } from "zustand";
import {
  getChatThemes,
  getMyChatThemeId,
  selectChatTheme,
  type ChatTheme,
} from "@/lib/chatThemes";

interface ChatThemeState {
  themes: ChatTheme[];
  selected: ChatTheme | null;
  loading: boolean;
  hydrated: boolean;
  error: string | null;
  hydrate: (force?: boolean) => Promise<void>;
  select: (themeId: string | null) => Promise<void>;
}

let inFlight: Promise<void> | null = null;

export const useChatThemeStore = create<ChatThemeState>((set, get) => ({
  themes: [],
  selected: null,
  loading: false,
  hydrated: false,
  error: null,

  hydrate: async (force = false) => {
    if (inFlight) return inFlight;
    if (get().hydrated && !force) return;

    set({ loading: true, error: null });
    inFlight = (async () => {
      try {
        const [themes, selectedId] = await Promise.all([
          getChatThemes(),
          getMyChatThemeId(),
        ]);
        set({
          themes,
          selected: themes.find((theme) => theme.id === selectedId) ?? null,
          hydrated: true,
          error: null,
        });
      } catch (e) {
        set({ error: (e as Error).message || "Could not load themes" });
      } finally {
        set({ loading: false });
        inFlight = null;
      }
    })();
    return inFlight;
  },

  select: async (themeId) => {
    await selectChatTheme(themeId);
    const themes = get().themes;
    set({
      selected: themeId
        ? themes.find((theme) => theme.id === themeId) ?? null
        : null,
    });
  },
}));
