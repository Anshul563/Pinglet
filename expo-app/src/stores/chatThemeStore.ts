import { create } from "zustand";
import {
  getChatThemes,
  getMyChatThemeId,
  selectChatTheme,
  type ChatTheme,
} from "@/lib/chatThemes";
import { cacheChatTheme, loadCachedChatTheme } from "@/lib/chatThemeCache";

interface ChatThemeState {
  themes: ChatTheme[];
  selected: ChatTheme | null;
  loading: boolean;
  hydrated: boolean;
  error: string | null;
  hydrate: (force?: boolean) => Promise<void>;
  select: (themeId: string | null) => Promise<void>;
  reset: () => void;
}

// Apply the last saved theme on the very first render instead of waiting for
// the network request in `hydrate` to resolve.
const cachedTheme = loadCachedChatTheme();

let inFlight: Promise<void> | null = null;

export const useChatThemeStore = create<ChatThemeState>((set, get) => ({
  themes: [],
  selected: cachedTheme,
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
        const selected =
          themes.find((theme) => theme.id === selectedId) ?? null;
        set({
          themes,
          selected,
          hydrated: true,
          error: null,
        });
        // Keep the instant-start copy in sync with the server.
        cacheChatTheme(selected);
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
    const selected = themeId
      ? themes.find((theme) => theme.id === themeId) ?? null
      : null;
    set({ selected });
    // Persist immediately so the next chat opens with this theme from frame 1.
    cacheChatTheme(selected);
  },

  reset: () => {
    set({
      themes: [],
      selected: null,
      loading: false,
      hydrated: false,
      error: null,
    });
  },
}));
