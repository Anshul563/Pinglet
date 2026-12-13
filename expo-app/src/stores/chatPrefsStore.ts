import { create } from "zustand";
import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";

/**
 * Device-local, per-account chat preferences: pin, nickname, mute and the
 * "deleted from this device" marker. Nothing here is sent to the server except
 * the mute flag, which is synced separately so notifications really stop.
 *
 * Entries are keyed by the other participant's user id so a nickname survives
 * a conversation being recreated and can be reused on the chat screen.
 */
const STORAGE_PREFIX = "pinglet_chat_prefs_v1";

/** Sentinel for a permanent mute (JSON has no Infinity). */
export const MUTE_FOREVER = Number.MAX_SAFE_INTEGER;

export type ChatPref = {
  pinned?: boolean;
  favorite?: boolean;
  nickname?: string | null;
  /** Absolute timestamp; `MUTE_FOREVER` means muted until turned off. */
  mutedUntil?: number | null;
  /** When the conversation was removed from this device's list. */
  hiddenAt?: number | null;
};

type PrefMap = Record<string, ChatPref>;

type ChatPrefsStore = {
  prefs: PrefMap;
  hydratedFor: string | null;
  hydrate: (userId: string) => Promise<void>;
  updatePref: (
    userId: string,
    participantId: string,
    patch: Partial<ChatPref>
  ) => Promise<void>;
  reset: () => void;
};

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}_${userId}`;
}

function isChatPref(value: unknown): value is ChatPref {
  if (!value || typeof value !== "object") return false;
  const pref = value as ChatPref;
  return (
    (pref.pinned === undefined || typeof pref.pinned === "boolean") &&
    (pref.favorite === undefined || typeof pref.favorite === "boolean") &&
    (pref.nickname === undefined ||
      pref.nickname === null ||
      typeof pref.nickname === "string") &&
    (pref.mutedUntil === undefined ||
      pref.mutedUntil === null ||
      typeof pref.mutedUntil === "number") &&
    (pref.hiddenAt === undefined ||
      pref.hiddenAt === null ||
      typeof pref.hiddenAt === "number")
  );
}

/** True when the chat's local mute is still active. */
export function isChatMuted(
  pref: ChatPref | undefined,
  now = Date.now()
): boolean {
  return !!pref && typeof pref.mutedUntil === "number" && pref.mutedUntil > now;
}

/** Drop empty fields so the stored map stays small and easy to filter. */
function normalizePref(merged: ChatPref): ChatPref | null {
  const pref: ChatPref = {};
  if (merged.pinned) pref.pinned = true;
  if (merged.favorite) pref.favorite = true;
  const nickname = merged.nickname?.trim();
  if (nickname) pref.nickname = nickname;
  if (typeof merged.mutedUntil === "number" && merged.mutedUntil > Date.now()) {
    pref.mutedUntil = merged.mutedUntil;
  }
  if (typeof merged.hiddenAt === "number" && merged.hiddenAt > 0) {
    pref.hiddenAt = merged.hiddenAt;
  }
  return Object.keys(pref).length > 0 ? pref : null;
}

async function persist(userId: string, prefs: PrefMap): Promise<void> {
  try {
    await SQLiteStorage.setItemAsync(storageKey(userId), JSON.stringify(prefs));
  } catch {
    // Preferences still apply for this session if the write fails.
  }
}

export const useChatPrefsStore = create<ChatPrefsStore>((set, get) => ({
  prefs: {},
  hydratedFor: null,

  hydrate: async (userId) => {
    if (get().hydratedFor === userId) return;
    // Never leak the previous account's preferences while loading.
    set({ prefs: {}, hydratedFor: null });
    try {
      const raw = await SQLiteStorage.getItemAsync(storageKey(userId));
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      const prefs: PrefMap = {};
      if (parsed && typeof parsed === "object") {
        for (const [key, value] of Object.entries(parsed)) {
          if (isChatPref(value)) prefs[key] = value;
        }
      }
      set({ prefs, hydratedFor: userId });
    } catch {
      set({ prefs: {}, hydratedFor: userId });
    }
  },

  updatePref: async (userId, participantId, patch) => {
    const current = get().prefs;
    const merged: ChatPref = { ...(current[participantId] ?? {}), ...patch };
    const normalized = normalizePref(merged);
    const next: PrefMap = { ...current };
    if (normalized) next[participantId] = normalized;
    else delete next[participantId];
    set({ prefs: next });
    await persist(userId, next);
  },

  reset: () => set({ prefs: {}, hydratedFor: null }),
}));
