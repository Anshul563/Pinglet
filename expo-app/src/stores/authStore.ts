import { create } from "zustand";
import { apiRequest, setTokens, clearTokens, getAccessToken } from "@/lib/api";

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string | null;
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
    try {
      const payload = token.split(".")[1];
      const decoded = atob(
        payload
          .replace(/-/g, "+")
          .replace(/_/g, "/")
          .padEnd(payload.length + ((4 - (payload.length % 4)) % 4), "=")
      );
      const json = JSON.parse(decoded);
      if (json?._id) {
        set((state) => ({
          user:
            state.user ?? ({ id: json._id, firstName: "", lastName: "", email: "", username: null } as AuthUser),
          isAuthenticated: true,
        }));
      }
    } catch {
      // ignore
    }
  },

  hydrate: async () => {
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

// Backwards-compatible hook alias.
export const useAuth = () => useAuthStore();