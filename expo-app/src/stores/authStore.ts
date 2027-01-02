import { create } from "zustand";
import { apiRequest, setTokens, clearTokens, getAccessToken } from "@/lib/api";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
import { onAuthCleared } from "@/lib/storage";
import { clearCachedMessages } from "@/lib/messageCache";
import { cacheUser, clearCachedUser, loadCachedUser } from "@/lib/userCache";
import { clearCachedConversations } from "@/lib/conversationCache";
import { clearCachedChatTheme } from "@/lib/chatThemeCache";
import { useChatThemeStore } from "@/stores/chatThemeStore";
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

export class AuthApiError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = "AuthApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export type ProfileUpdate = Partial<
  Pick<
    AuthUser,
    "bio" | "status" | "statusUntil" | "findMe" | "friendRequests"
  >
>;

export type AccountUpdate = Partial<
  Pick<AuthUser, "firstName" | "lastName" | "age" | "username" | "bio">
>;

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (firstName: string, lastName: string, age: number, email: string, password: string) => Promise<void>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hydrate: () => Promise<void>;
  setAvatarUrl: (url: string | null) => void;
  updateProfile: (patch: ProfileUpdate) => Promise<void>;
  updateAccount: (patch: AccountUpdate) => Promise<void>;
}

let subscribed = false;

/** Drop the cached applied chat theme when the session ends. */
function resetCachedChatTheme(): void {
  void clearCachedChatTheme();
  useChatThemeStore.getState().reset();
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,

  refreshUser: async () => {
    const token = await getAccessToken();
    if (!token) {
      set({ user: null, isAuthenticated: false });
      void clearCachedUser();
      void clearCachedConversations();
      resetCachedChatTheme();
      return;
    }

    // apiRequest refreshes the access token automatically on 401, so this
    // restores name, email, username and profile details after an app reload.
    const result = await apiRequest<AuthUser>("GET", "/api/auth/me", undefined, {
      authenticated: true,
    });

    if (result.success && result.data) {
      const normalized = normalizeUser(result.data);
      set({ user: normalized, isAuthenticated: true });
      // Keep the instant-start copy in sync with the server.
      void cacheUser(normalized);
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
      void clearCachedUser();
      void clearCachedConversations();
      resetCachedChatTheme();
      set({ user: null, isAuthenticated: false });
    }
  },

  hydrate: async () => {
    if (!subscribed) {
      subscribed = true;
      onAuthCleared(() => {
        set({ user: null, isAuthenticated: false });
        void clearCachedUser();
        void clearCachedConversations();
        resetCachedChatTheme();
      });
    }
    try {
      const token = await getAccessToken();
      if (!token) return;

      // Render the last known profile from device storage immediately so the
      // app does not sit on a spinner waiting for `/api/auth/me`. The server
      // refresh below still replaces this copy when it responds.
      const cachedId = decodeUserId(token);
      if (cachedId) {
        const cached = await loadCachedUser(cachedId);
        set({
          user: cached ? normalizeUser(cached) : emptyUser(cachedId),
          isAuthenticated: true,
        });
      }

      void get()
        .refreshUser()
        .catch(() => undefined);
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
      const code = (result.errors as { code?: string } | undefined)?.code;
      throw new AuthApiError(
        result.message || "Login failed",
        result.statusCode,
        code
      );
    }
    await setTokens(result.data.accessToken, result.data.refreshToken);
    const normalized = normalizeUser(result.data.user);
    set({ user: normalized, isAuthenticated: true });
    // Warm the instant-start cache for the next launch.
    void cacheUser(normalized);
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
      const code = (result.errors as { code?: string } | undefined)?.code;
      throw new AuthApiError(
        result.message || "Registration failed",
        result.statusCode,
        code
      );
    }
    // Registration only creates an unverified account; the user signs in
    // after confirming the OTP sent to their email.
  },

  verifyEmail: async (email, code) => {
    const result = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
      "POST",
      "/api/auth/verify-email",
      { email, code },
      { authenticated: false }
    );
    if (!result.success || !result.data?.accessToken || !result.data?.refreshToken) {
      const codeValue = (result.errors as { code?: string } | undefined)?.code;
      throw new AuthApiError(
        result.message || "Could not verify your email",
        result.statusCode,
        codeValue
      );
    }
    await setTokens(result.data.accessToken, result.data.refreshToken);
    const normalized = normalizeUser(result.data.user);
    set({ user: normalized, isAuthenticated: true });
    void cacheUser(normalized);
  },

  logout: async () => {
    // Go offline before the access token is removed, but never let a slow
    // network block logout. The 90s presence TTL is the safety net.
    await Promise.race([
      sendPresenceOffline().catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 1500)),
    ]);
    // Drop cached conversations and profile so the next account cannot read
    // them and never sees a stale home screen.
    await clearCachedMessages();
    await clearCachedUser();
    await clearCachedConversations();
    await clearCachedChatTheme();
    useChatThemeStore.getState().reset();
    await clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  setAvatarUrl: (url) => {
    const current = get().user;
    if (!current) return;
    const updated = { ...current, avatarUrl: normalizeAvatarUrl(url) };
    set({ user: updated });
    void cacheUser(updated);
  },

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
    const current = get().user;
    if (current) {
      const updated = { ...current, ...result.data };
      set({ user: updated });
      void cacheUser(updated);
    }
  },

  updateAccount: async (patch) => {
    const result = await apiRequest<AuthUser>(
      "PATCH",
      "/api/auth/me",
      patch,
      { authenticated: true }
    );
    if (!result.success || !result.data) {
      throw new Error(result.message || "Could not update profile");
    }
    const updated = normalizeUser(result.data);
    set({ user: updated });
    void cacheUser(updated);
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
