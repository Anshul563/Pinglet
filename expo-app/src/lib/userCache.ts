import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";
import type { AuthUser } from "@/stores/authStore";

/**
 * On-device copy of the signed-in user's profile.
 *
 * The app reads this during startup so the home screen can render instantly
 * instead of waiting for `/api/auth/me`. The network response still wins when
 * it arrives and refreshes this copy.
 */
const USER_KEY_PREFIX = "pinglet_cached_user_v1";

function userKey(userId: string): string {
  return `${USER_KEY_PREFIX}_${userId}`;
}

function isCachedUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const user = value as Partial<AuthUser>;
  return typeof user.id === "string" && user.id.length > 0;
}

export async function loadCachedUser(
  userId: string
): Promise<AuthUser | null> {
  try {
    const raw = await SQLiteStorage.getItemAsync(userKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isCachedUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function cacheUser(user: AuthUser): Promise<void> {
  try {
    await SQLiteStorage.setItemAsync(userKey(user.id), JSON.stringify(user));
  } catch {
    // A failed write only costs a slower next launch.
  }
}

/** Remove one user's cached profile, or every cached profile on logout. */
export async function clearCachedUser(userId?: string): Promise<void> {
  try {
    if (userId) {
      await SQLiteStorage.removeItemAsync(userKey(userId));
      return;
    }
    const keys = await SQLiteStorage.getAllKeysAsync();
    const cachedKeys = keys.filter((key) => key.startsWith(USER_KEY_PREFIX));
    if (cachedKeys.length > 0) {
      await SQLiteStorage.multiRemove(cachedKeys);
    }
  } catch {
    // Nothing to do: the next sign-in overwrites the cache.
  }
}
