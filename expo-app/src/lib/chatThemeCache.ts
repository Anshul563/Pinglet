import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";
import type { ChatTheme } from "@/lib/chatThemes";

/**
 * On-device copy of the theme the user applied to their chats.
 *
 * The theme is normally fetched from the server, which means a freshly opened
 * chat would paint the default palette first and then switch. Reading the last
 * applied theme synchronously lets the very first frame use the right colours.
 */
const CHAT_THEME_KEY = "pinglet_selected_chat_theme_v1";

type ChatThemeCacheEntry = {
  version: 1;
  theme: ChatTheme | null;
};

function isChatTheme(value: unknown): value is ChatTheme {
  if (!value || typeof value !== "object") return false;
  const theme = value as Partial<ChatTheme>;
  return (
    typeof theme.id === "string" &&
    typeof theme.slug === "string" &&
    typeof theme.name === "string" &&
    !!theme.config &&
    typeof theme.config === "object"
  );
}

function parse(raw: string | null): ChatTheme | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const entry = parsed as Partial<ChatThemeCacheEntry>;
    if (entry.version !== 1) return null;
    return isChatTheme(entry.theme) ? entry.theme : null;
  } catch {
    return null;
  }
}

/** Synchronous read so the saved theme is available on the first render. */
export function loadCachedChatTheme(): ChatTheme | null {
  try {
    return parse(SQLiteStorage.getItemSync(CHAT_THEME_KEY));
  } catch {
    return null;
  }
}

/** Persist the applied theme, or clear it when the default theme is chosen. */
export function cacheChatTheme(theme: ChatTheme | null): void {
  try {
    const entry: ChatThemeCacheEntry = { version: 1, theme };
    SQLiteStorage.setItemSync(CHAT_THEME_KEY, JSON.stringify(entry));
  } catch {
    // The theme still applies for this session if storage is unavailable.
  }
}

export async function clearCachedChatTheme(): Promise<void> {
  try {
    await SQLiteStorage.removeItemAsync(CHAT_THEME_KEY);
  } catch {
    // The next successful selection overwrites the cache.
  }
}
