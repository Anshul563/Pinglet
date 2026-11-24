import { AsyncStorage as SQLiteStorage } from "expo-sqlite/kv-store";

const ACCESS_TOKEN_KEY = "pinglet_access_token";
const REFRESH_TOKEN_KEY = "pinglet_refresh_token";

export { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY };

type Listener = () => void;
const authClearedListeners = new Set<Listener>();

export function onAuthCleared(listener: Listener): () => void {
  authClearedListeners.add(listener);
  return () => authClearedListeners.delete(listener);
}

function emitAuthCleared() {
  for (const listener of authClearedListeners) listener();
}

export async function getAccessToken(): Promise<string | null> {
  return SQLiteStorage.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return SQLiteStorage.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  await SQLiteStorage.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
  await SQLiteStorage.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  await SQLiteStorage.removeItemAsync(ACCESS_TOKEN_KEY);
  await SQLiteStorage.removeItemAsync(REFRESH_TOKEN_KEY);
  emitAuthCleared();
}