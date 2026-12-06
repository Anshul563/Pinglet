import { apiRequest } from "@/lib/api";

export type PresenceState = {
  online: boolean;
  lastSeenAt: number | null;
};

export const EMPTY_PRESENCE: PresenceState = {
  online: false,
  lastSeenAt: null,
};

/** Mark the signed-in user online and refresh last-seen. */
export async function sendPresenceHeartbeat(): Promise<void> {
  await apiRequest(
    "POST",
    "/api/presence/heartbeat",
    {},
    { authenticated: true }
  );
}

/** Mark the signed-in user offline (background / logout). */
export async function sendPresenceOffline(): Promise<void> {
  await apiRequest(
    "POST",
    "/api/presence/offline",
    {},
    { authenticated: true }
  );
}

/** Presence snapshot for up to 100 users. */
export async function getPresence(
  userIds: string[]
): Promise<Record<string, PresenceState>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return {};

  const result = await apiRequest<Record<string, PresenceState>>(
    "GET",
    `/api/presence?userIds=${encodeURIComponent(unique.join(","))}`,
    undefined,
    { authenticated: true }
  );
  return result.success && result.data ? result.data : {};
}

/** Human-readable "last online" label used under the chat title. */
export function formatLastSeen(
  lastSeenAt: number | null,
  now = Date.now()
): string {
  if (!lastSeenAt) return "offline";

  const diff = Math.max(0, now - lastSeenAt);
  if (diff < 60_000) return "last online just now";

  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `last online ${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `last online ${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `last online ${days}d ago`;

  return `last online ${new Date(lastSeenAt).toLocaleDateString()}`;
}
