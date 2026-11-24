import { create } from "zustand";
import { apiRequest, setTokens, clearTokens, getAccessToken } from "@/lib/api";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";
import { onAuthCleared } from "@/lib/storage";

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  age?: number;
  email: string;
  role?: string;
  username: string | null;
  avatarUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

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
    // restores name, email and username after an app reload.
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
          user:
            state.user ??
            ({ id, firstName: "", lastName: "", email: "", username: null } as AuthUser),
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
    await clearTokens();
    set({ user: null, isAuthenticated: false });
  },

  setAvatarUrl: (url) =>
    set((state) =>
      state.user
        ? { user: { ...state.user, avatarUrl: normalizeAvatarUrl(url) } }
        : state
    ),
}));

function normalizeAvatarUrl(url: string | null | undefined): string | null {
  return toAbsoluteAvatarUrl(url);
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