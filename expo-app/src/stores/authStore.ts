import { create } from "zustand";
import { apiRequest, setTokens, clearTokens, getAccessToken, refreshAccessToken } from "@/lib/api";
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

    // Try the real profile endpoint first, refreshing the access token if
    // needed. This restores name, email and username after an app reload.
    let result = await apiRequest<AuthUser>("GET", "/api/auth/me", undefined, {
      authenticated: true,
    });

    if (!result.success && result.statusCode === 401) {
      if (await refreshAccessToken()) {
        result = await apiRequest<AuthUser>("GET", "/api/auth/me", undefined, {
          authenticated: true,
        });
      }
    }

    if (result.success && result.data) {
      set({ user: result.data, isAuthenticated: true });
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
    set({ user: result.data.user, isAuthenticated: true });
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
}));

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