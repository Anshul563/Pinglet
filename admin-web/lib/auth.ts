"use client"

import * as React from "react"

type User = {
  id: string
  firstName: string
  lastName: string
  email: string
  role: string
  username: string | null
}

type AuthState = {
  user: User | null
  token: string | null
  isLoading: boolean
}

type AuthActions = {
  login: (token: string, user: User) => void
  logout: () => void
  setUser: (user: User) => void
}

export const AUTH_STORAGE_KEY = "pinglet_admin_token"
const USER_STORAGE_KEY = "pinglet_admin_user"

const defaultState: AuthState = {
  user: null,
  token: null,
  isLoading: true,
}

const AuthContext = React.createContext<{
  state: AuthState
  actions: AuthActions
} | null>(null)

export function useAuth() {
  const context = React.useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}

export function AuthProvider({
  children,
}: { children: React.ReactNode }) {
  const [state, setState] = React.useState<AuthState>(() => {
    if (typeof window === "undefined") {
      return defaultState
    }

    const token = window.localStorage.getItem(AUTH_STORAGE_KEY)
    const userRaw = window.localStorage.getItem(USER_STORAGE_KEY)
    if (!token || !userRaw) {
      return { user: null, token: null, isLoading: false }
    }

    try {
      return {
        user: JSON.parse(userRaw) as User,
        token,
        isLoading: false,
      }
    } catch {
      window.localStorage.removeItem(AUTH_STORAGE_KEY)
      window.localStorage.removeItem(USER_STORAGE_KEY)
      return { user: null, token: null, isLoading: false }
    }
  })

  const login = React.useCallback((token: string, user: User) => {
    localStorage.setItem(AUTH_STORAGE_KEY, token)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    setState({ user, token, isLoading: false })
  }, [])

  const logout = React.useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY)
    localStorage.removeItem(USER_STORAGE_KEY)
    setState({ user: null, token: null, isLoading: false })
  }, [])

  const setUser = React.useCallback((user: User) => {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    setState((prev) => ({ ...prev, user }))
  }, [])

  return React.createElement(
    AuthContext.Provider,
    { value: { state, actions: { login, logout, setUser } } },
    children
  )
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = "ApiError"
  }
}

const API_BASE_URL = "https://backend.anshulshakya18168.workers.dev"

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

async function request(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("Accept", "application/json")
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`)
    }
  }
  const response = await fetch(`${API_BASE_URL}${input}`, {
    ...init,
    headers,
  })
  if (response.status >= 400) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      message = body?.message ?? message
    } catch {
      // ignore
    }
    throw new ApiError(response.status, message)
  }
  return response
}

export async function apiLogin(
  identifier: string,
  password: string
): Promise<{ accessToken: string; user: User }> {
  const response = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  })
  const data = await response.json()
  // Backend wraps response in { data: { accessToken, user } }
  const payload = data.data ?? data
  return {
    accessToken: payload.accessToken,
    user: {
      id: payload.user.id,
      firstName: payload.user.firstName,
      lastName: payload.user.lastName,
      email: payload.user.email,
      role: payload.user.role ?? "user",
      username: payload.user.username ?? null,
    },
  }
}

export async function apiGet<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await request(path, init)
  const data = await response.json() as { data?: T }
  return (data.data ?? data) as T
}

export async function apiPost<T = unknown>(
  path: string,
  body: unknown,
  init: RequestInit = {}
): Promise<T> {
  const response = await request(path, {
    method: "POST",
    body: JSON.stringify(body),
    ...init,
  })
  const data = await response.json() as { data?: T }
  return (data.data ?? data) as T
}

export async function apiPut<T = unknown>(
  path: string,
  body: unknown,
  init: RequestInit = {}
): Promise<T> {
  const response = await request(path, {
    method: "PUT",
    body: JSON.stringify(body),
    ...init,
  })
  const data = await response.json() as { data?: T }
  return (data.data ?? data) as T
}

export async function apiDelete<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await request(path, {
    method: "DELETE",
    ...init,
  })
  const data = await response.json() as { data?: T }
  return (data.data ?? data) as T
}

export async function apiUploadFile(path: string, file: File): Promise<void> {
  const headers = new Headers()
  headers.set("Content-Type", file.type)
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (token) headers.set("Authorization", `Bearer ${token}`)
  }
  const response = await fetch(apiUrl(path), {
    method: "PUT",
    headers,
    body: file,
  })
  if (!response.ok) {
    let message = `Upload failed (${response.status})`
    try {
      const body = await response.json()
      message = body?.message ?? message
    } catch {
      // ignore
    }
    throw new ApiError(response.status, message)
  }
}