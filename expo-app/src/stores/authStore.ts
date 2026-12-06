import { create } from "zustand";
import { apiRequest, setTokens, clearTokens, getAccessToken } from "@/lib/api";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
import { onAuthCleared } from "@/lib/storage";
import { clearCachedMessages } from "@/lib/messageCache";
import { sendPresenceOffline } from "@/lib/presence";
import type { PrivacyChoice, ProfileStatus } from "@/types/profile";

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  age?: number;
  email: string;
  role?: string;
  username: string | null;
  avatarUrl?: string | null;
  bio: string | null;
  status: ProfileStatus;
  statusUntil: number | null;
  findMe: PrivacyChoice;
  friendRequests: PrivacyChoice;
  chatThemeId?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export type ProfileUpdate = Partial<
  Pick<
    AuthUser,
    "bio" | "status" | "statusUntil" | "findMe" | "friendRequests"
  >
>;

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (firstName: string, lastName: string, age: number, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hydrate: () => Promise<void>;
  setAvatarUrl: (url: string | null) => void;
  updateProfile: (patch: ProfileUpdate) => Promise<void>;
}

let subscribed = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  refreshUser: async () => {
    const token = await getAccessToken();
    if (!token) {
      set({ user: null, isAuthenticated: false });
      return;
    }

    // apiRequest refreshes the access token automatically on 401, so this
    // restores name, email, username and profile details after an app reload.
    const result = await apiRequest<AuthUser>("GET", "/api/auth/me", undefined, {
      authenticated: true,
    });

    if (result.success && result.data) {
      set({ user: normalizeUser(result.data), isAuthenticated: true });
      return;
    }

    // Network failure: keep the session if the token exists, but fall back to
    // the id encoded in the JWT so navigation still works offline.
    if (result.statusCode === 0) {
      const id = decodeUserId(token);
      if (id) {
        set((state) => ({
          user: state.user ?? emptyUser(id),
          isAuthenticated: true,
        }));
      }
      return;
    }

    // Token is invalid/expired and could not be refreshed.
    if (result.statusCode === 401) {
      await clearTokens();
      set({ user: null, isAuthenticated: false });
    }
  },

  hydrate: async () => {
    if (!subscribed) {
      subscribed = true;
      onAuthCleared(() => set({ user: null, isAuthenticated: false }));
    }
    try {
      const token = await getAccessToken();
      if (token) {
        await get().refreshUser();
      }
    } finally {
      set({ isLoading: false });
    }
  },

  login: async (identifier, password) => {
    const result = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
      "POST",
      "/api/auth/login",
      { identifier, password },
      { authenticated: false }
    );
    if (!result.success || !result.data?.accessToken || !result.data?.refreshToken) {
      throw new Error(result.message || "Login failed");
    }
    await setTokens(result.data.accessToken, result.data.refreshToken);
    set({ user: normalizeUser(result.data.user), isAuthenticated: true });
  },

  register: async (firstName, lastName, age, email, password) => {
    const result = await apiRequest("POST", "/api/auth/register", {
      firstName,
      lastName,
      age,
      email,
      password,
    });
    if (!result.success) {
      throw new Error(result.message || "Registration failed");
    }
    await get().login(email, password);
  },

  logout: async () => {
    // Go offline before the access token is removed, but never let a slow
    // network block logout. The 90s presence TTL is the safety net.
    await Promise.race([
      sendPresenceOffline().catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
    // Drop cached conversations so the next account cannot read them.
    await clearCachedMessages();
    await clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  setAvatarUrl: (url) =>
    set((state) =>
      state.user
        ? { user: { ...state.user, avatarUrl: normalizeAvatarUrl(url) } }
        : state
    ),

  updateProfile: async (patch) => {
    const result = await apiRequest<ProfileUpdate>(
      "PATCH",
      "/api/auth/me/profile",
      patch,
      { authenticated: true }
    );
    if (!result.success || !result.data) {
      throw new Error(result.message || "Could not update profile");
    }
    set((state) =>
      state.user ? { user: { ...state.user, ...result.data } } : state
    );
  },
}));

function normalizeAvatarUrl(url: string | null | undefined): string | null {
  return toAbsoluteAvatarUrl(url);
}

function emptyUser(id: string): AuthUser {
  return {
    id,
    firstName: "",
    lastName: "",
    email: "",
    username: null,
    bio: null,
    status: "free",
    statusUntil: null,
    findMe: "everyone",
    friendRequests: "everyone",
  };
}

function normalizeUser(user: AuthUser): AuthUser {
  // Some API versions return the avatar as a raw storage key instead of a URL.
  // Accept every shape so the store always ends up with a loadable URL.
  const raw = user as AuthUser & {
    avatarKey?: string | null;
    avatar_key?: string | null;
    key?: string | null;
    url?: string | null;
  };
  return {
    ...user,
    avatarUrl: toAbsoluteAvatarUrl(
      user.avatarUrl ?? raw.avatarKey ?? raw.avatar_key ?? raw.url ?? raw.key
    ),
    bio: user.bio ?? null,
    status: user.status ?? "free",
    statusUntil: user.statusUntil ?? null,
    findMe: user.findMe ?? "everyone",
    friendRequests: user.friendRequests ?? "everyone",
    chatThemeId: user.chatThemeId ?? null,
  };
}

function decodeUserId(token: string): string | null {
  try {
    const payload = token.split(".")[1];
    const decoded = atob(
      payload
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(payload.length + ((4 - (payload.length % 4)) % 4), "=")
    );
    const json = JSON.parse(decoded);
    return json?._id ?? null;
  } catch {
    return null;
  }
}

// Backwards-compatible hook alias.
export const useAuth = () => useAuthStore();
