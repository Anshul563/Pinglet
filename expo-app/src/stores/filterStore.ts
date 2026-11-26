import { create } from "zustand";
import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";

const STORAGE_PREFIX = "pinglet_chat_filters_v1";

export type CustomFilter = {
  id: string;
  name: string;
  chatIds: string[];
};

export type FilterDraft = {
  id?: string;
  name: string;
  chatIds: string[];
};

type FilterStore = {
  filters: CustomFilter[];
  hydratedFor: string | null;
  hydrate: (userId: string) => Promise<void>;
  saveFilter: (userId: string, draft: FilterDraft) => Promise<CustomFilter>;
  deleteFilter: (userId: string, id: string) => Promise<void>;
};

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}_${userId}`;
}

function makeId(): string {
  return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isCustomFilter(value: unknown): value is CustomFilter {
  if (!value || typeof value !== "object") return false;
  const filter = value as Partial<CustomFilter>;
  return (
    typeof filter.id === "string" &&
    typeof filter.name === "string" &&
    Array.isArray(filter.chatIds) &&
    filter.chatIds.every((id) => typeof id === "string")
  );
}

async function persist(userId: string, filters: CustomFilter[]): Promise<void> {
  try {
    await SQLiteStorage.setItemAsync(
      storageKey(userId),
      JSON.stringify(filters)
    );
  } catch {
    // Filters stay in memory for this session if the local store fails.
  }
}

export const useFilterStore = create<FilterStore>((set, get) => ({
  filters: [],
  hydratedFor: null,

  hydrate: async (userId) => {
    if (get().hydratedFor === userId) return;
    // Never show the previous account's filters while the new ones load.
    set({ filters: [] });
    try {
      const raw = await SQLiteStorage.getItemAsync(storageKey(userId));
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          set({ filters: parsed.filter(isCustomFilter), hydratedFor: userId });
          return;
        }
      }
      set({ filters: [], hydratedFor: userId });
    } catch {
      // Ignore malformed or unreadable saved filters.
      set({ filters: [], hydratedFor: userId });
    }
  },

  saveFilter: async (userId, draft) => {
    const name = draft.name.trim();
    const chatIds = Array.from(new Set(draft.chatIds));

    if (draft.id) {
      const existing = get().filters.find((f) => f.id === draft.id);
      if (existing) {
        const saved: CustomFilter = { ...existing, name, chatIds };
        set((state) => ({
          filters: state.filters.map((f) => (f.id === saved.id ? saved : f)),
        }));
        await persist(userId, get().filters);
        return saved;
      }
    }

    const saved: CustomFilter = { id: makeId(), name, chatIds };
    set((state) => ({ filters: [...state.filters, saved] }));
    await persist(userId, get().filters);
    return saved;
  },

  deleteFilter: async (userId, id) => {
    set((state) => ({ filters: state.filters.filter((f) => f.id !== id) }));
    await persist(userId, get().filters);
  },
}));
