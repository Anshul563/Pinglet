import { create } from "zustand";
import { getUnseenCount } from "@/lib/notifications";

interface NotificationState {
  unseenCount: number;
  refreshing: boolean;
  refreshUnseen: () => Promise<void>;
  setUnseenCount: (count: number) => void;
  decrement: (by?: number) => void;
  reset: () => void;
}

let inFlight: Promise<void> | null = null;

export const useNotificationStore = create<NotificationState>((set) => ({
  unseenCount: 0,
  refreshing: false,

  refreshUnseen: async () => {
    if (inFlight) return inFlight;
    set({ refreshing: true });
    inFlight = (async () => {
      try {
        const count = await getUnseenCount();
        set({ unseenCount: Math.max(0, count) });
      } catch {
        // Keep the last known count; the next poll retries.
      } finally {
        set({ refreshing: false });
        inFlight = null;
      }
    })();
    return inFlight;
  },

  setUnseenCount: (count) => set({ unseenCount: Math.max(0, count) }),

  decrement: (by = 1) =>
    set((state) => ({ unseenCount: Math.max(0, state.unseenCount - by) })),

  reset: () => set({ unseenCount: 0 }),
}));
