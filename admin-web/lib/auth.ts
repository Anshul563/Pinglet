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
  login: (token: string, refreshToken: string, user: User) => void
  logout: () => void
  setUser: (user: User) => void
}

export const AUTH_STORAGE_KEY = "pinglet_admin_token"
export const REFRESH_STORAGE_KEY = "pinglet_admin_refresh_token"
const USER_STORAGE_KEY = "pinglet_admin_user"
const AUTH_REFRESHED_EVENT = "pinglet-admin:auth-refreshed"
const AUTH_EXPIRED_EVENT = "pinglet-admin:auth-expired"

type AuthResponse = {
  accessToken: string
  refreshToken: string
  user: User
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseUser(value: unknown): User {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.firstName !== "string" ||
    typeof value.lastName !== "string" ||
    typeof value.email !== "string"
  ) {
    throw new Error("Invalid user in authentication response")
  }
  return {
    id: value.id,
    firstName: value.firstName,
    lastName: value.lastName,
    email: value.email,
    role: typeof value.role === "string" ? value.role : "user",
    username: typeof value.username === "string" ? value.username : null,
  }
}

function parseAuthResponse(value: unknown): AuthResponse {
  const envelope = isRecord(value) ? value : null
  const payload =
    envelope && isRecord(envelope.data) ? envelope.data : envelope
  if (
    !payload ||
    typeof payload.accessToken !== "string" ||
    typeof payload.refreshToken !== "string"
  ) {
    throw new Error("Invalid authentication response")
  }
  return {
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    user: parseUser(payload.user),
  }
}

function clearStoredAuth() {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(AUTH_STORAGE_KEY)
  window.localStorage.removeItem(REFRESH_STORAGE_KEY)
  window.localStorage.removeItem(USER_STORAGE_KEY)
}

function readStoredAuth(): AuthState {
  const token = window.localStorage.getItem(AUTH_STORAGE_KEY)
  const refreshToken = window.localStorage.getItem(REFRESH_STORAGE_KEY)
  const userRaw = window.localStorage.getItem(USER_STORAGE_KEY)
  if (!token || !refreshToken || !userRaw) {
    if (token || refreshToken || userRaw) clearStoredAuth()
    return { user: null, token: null, isLoading: false }
  }

  try {
    return {
      user: parseUser(JSON.parse(userRaw) as unknown),
      token,
      isLoading: false,
    }
  } catch {
    clearStoredAuth()
    return { user: null, token: null, isLoading: false }
  }
}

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

    return readStoredAuth()
  })

  React.useEffect(() => {
    const syncAuth = () => setState(readStoredAuth())
    const expireAuth = () =>
      setState({ user: null, token: null, isLoading: false })
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === AUTH_STORAGE_KEY ||
        event.key === REFRESH_STORAGE_KEY ||
        event.key === USER_STORAGE_KEY ||
        event.key === null
      ) {
        syncAuth()
      }
    }

    window.addEventListener(AUTH_REFRESHED_EVENT, syncAuth)
    window.addEventListener(AUTH_EXPIRED_EVENT, expireAuth)
    window.addEventListener("storage", handleStorage)
    return () => {
      window.removeEventListener(AUTH_REFRESHED_EVENT, syncAuth)
      window.removeEventListener(AUTH_EXPIRED_EVENT, expireAuth)
      window.removeEventListener("storage", handleStorage)
    }
  }, [])

  const login = React.useCallback((token: string, refreshToken: string, user: User) => {
    localStorage.setItem(AUTH_STORAGE_KEY, token)
    localStorage.setItem(REFRESH_STORAGE_KEY, refreshToken)
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user))
    setState({ user, token, isLoading: false })
  }, [])

  const logout = React.useCallback(() => {
    clearStoredAuth()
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
let refreshPromise: Promise<boolean> | null = null

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

function dispatchAuthEvent(name: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(name))
  }
}

export async function refreshAdminSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const refreshToken =
      typeof window !== "undefined"
        ? window.localStorage.getItem(REFRESH_STORAGE_KEY)
        : null
    if (!refreshToken) {
      clearStoredAuth()
      dispatchAuthEvent(AUTH_EXPIRED_EVENT)
      return false
    }

    let response: Response
    try {
      response = await fetch(apiUrl("/api/auth/refresh"), {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refreshToken }),
      })
    } catch {
      throw new ApiError(0, "Network error while refreshing your session")
    }

    if (response.status === 401) {
      clearStoredAuth()
      dispatchAuthEvent(AUTH_EXPIRED_EVENT)
      return false
    }
    if (!response.ok) {
      throw await responseError(response, "Session refresh failed")
    }

    const auth = parseAuthResponse(await response.json() as unknown)
    window.localStorage.setItem(AUTH_STORAGE_KEY, auth.accessToken)
    window.localStorage.setItem(REFRESH_STORAGE_KEY, auth.refreshToken)
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user))
    dispatchAuthEvent(AUTH_REFRESHED_EVENT)
    return true
  })()

  const currentRefresh = refreshPromise
  try {
    return await currentRefresh
  } finally {
    if (refreshPromise === currentRefresh) refreshPromise = null
  }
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
  const authEndpoint =
    String(input).includes("/api/auth/login") ||
    String(input).includes("/api/auth/refresh")
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(AUTH_STORAGE_KEY)
    if (token && !headers.has("Authorization") && !authEndpoint) {
      headers.set("Authorization", `Bearer ${token}`)
    }
  }
  const url = input instanceof Request || input instanceof URL
    ? input
    : `${API_BASE_URL}${input}`
  const retryInput = input instanceof Request ? input.clone() : url
  let response = await fetch(url, {
    ...init,
    headers,
  })

  if (response.status === 401 && headers.has("Authorization") && !authEndpoint) {
    const requestAuthorization = headers.get("Authorization")
    const latestToken =
      typeof window !== "undefined"
        ? window.localStorage.getItem(AUTH_STORAGE_KEY)
        : null
    const refreshed =
      latestToken && requestAuthorization !== `Bearer ${latestToken}`
        ? true
        : await refreshAdminSession()
    if (refreshed) {
      const retryHeaders = new Headers(headers)
      const refreshedToken = window.localStorage.getItem(AUTH_STORAGE_KEY)
      if (refreshedToken) {
        retryHeaders.set("Authorization", `Bearer ${refreshedToken}`)
      }
      response = await fetch(retryInput, { ...init, headers: retryHeaders })
    }
  }

  if (!response.ok) throw await responseError(response, "Request failed")
  return response
}

async function responseError(response: Response, prefix: string): Promise<ApiError> {
  let message = `${prefix} (${response.status})`
  try {
    const body = await response.json()
    message = body?.message ?? message
  } catch {
    // Keep the HTTP status when the server does not return JSON.
  }
  return new ApiError(response.status, message)
}

export async function apiLogin(
  identifier: string,
  password: string
): Promise<AuthResponse> {
  const response = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ identifier, password }),
  })
  return parseAuthResponse(await response.json() as unknown)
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
  await request(path, {
    method: "PUT",
    headers,
    body: file,
  })
}