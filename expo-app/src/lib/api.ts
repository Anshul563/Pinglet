import { getAccessToken, getRefreshToken, setTokens, clearTokens } from "@/lib/storage";

const API_BASE_URL = "https://backend.anshulshakya18168.workers.dev";
const DEFAULT_TIMEOUT_MS = 20_000;

export { getAccessToken, getRefreshToken, setTokens, clearTokens } from "@/lib/storage";
export { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from "@/lib/storage";

export interface ApiResult<T> {
  success: boolean;
  message?: string;
  statusCode: number;
  data?: T;
  errors?: unknown;
}

type ApiRequestOptions = {
  authenticated?: boolean;
  retryOn401?: boolean;
  /** Abort the underlying HTTP request when this signal fires. */
  signal?: AbortSignal;
  /** Override the default request deadline (milliseconds). */
  timeoutMs?: number;
};

/** Shared in-flight GET requests, keyed by URL + auth header. */
const inFlightGets = new Map<string, Promise<ApiResult<unknown>>>();
let refreshPromise: Promise<boolean> | null = null;

function parseResponse<T>(text: string, statusCode: number): ApiResult<T> {
  if (!text) return { success: false, statusCode };
  try {
    return JSON.parse(text) as ApiResult<T>;
  } catch {
    return { success: false, statusCode, message: "Invalid response" };
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<{ response?: Response; error?: ApiResult<never> }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortFromExternal = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abortFromExternal, { once: true });
  }
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    return { response };
  } catch {
    return {
      error: {
        success: false,
        statusCode: 0,
        message: timedOut
          ? "Request timed out"
          : externalSignal?.aborted
            ? "Request cancelled"
            : "Network error",
      },
    };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", abortFromExternal);
  }
}

export async function apiRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  opts: ApiRequestOptions = { retryOn401: true }
): Promise<ApiResult<T>> {
  const retryOn401 = opts.retryOn401 ?? true;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `${API_BASE_URL}${path}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  if (opts.authenticated) {
    const token = await getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  // Collapse concurrent identical GETs (focus refresh + poll + realtime
  // reload, for example) into one network request. Requests with a caller
  // supplied abort signal are not shared so one caller cannot cancel another.
  const canDedupe = method === "GET" && !opts.signal;
  const requestKey = `${url}\n${headers.Authorization ?? ""}`;
  if (canDedupe) {
    const existing = inFlightGets.get(requestKey);
    if (existing) return existing as Promise<ApiResult<T>>;
  }

  let shared: Promise<ApiResult<T>> | null = null;
  const run = async (): Promise<ApiResult<T>> => {
    try {
      const serializedBody = body ? JSON.stringify(body) : undefined;
      const first = await fetchWithTimeout(
        url,
        { method, headers, body: serializedBody },
        timeoutMs,
        opts.signal
      );
      if (!first.response) {
        return first.error ?? { success: false, statusCode: 0, message: "Network error" };
      }

      const response = first.response;
      const text = await response.text();

      if (response.status === 401 && retryOn401 && opts.authenticated) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const refreshedToken = await getAccessToken();
          if (refreshedToken) headers.Authorization = `Bearer ${refreshedToken}`;
          const retry = await fetchWithTimeout(
            url,
            { method, headers, body: serializedBody },
            timeoutMs,
            opts.signal
          );
          if (!retry.response) {
            return retry.error ?? { success: false, statusCode: 0, message: "Network error" };
          }
          const retryText = await retry.response.text();
          return parseResponse<T>(retryText, retry.response.status);
        }
      }

      return parseResponse<T>(text, response.status);
    } finally {
      if (shared && inFlightGets.get(requestKey) === shared) {
        inFlightGets.delete(requestKey);
      }
    }
  };

  const promise = run();
  if (canDedupe) {
    shared = promise;
    inFlightGets.set(requestKey, promise as Promise<ApiResult<unknown>>);
  }
  return promise;
}

export function refreshAccessToken(): Promise<boolean> {
  // Several requests can hit a 401 at the same time; only rotate the refresh
  // token once and let the rest wait on the same result.
  if (refreshPromise) return refreshPromise;
  const pending = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return false;

    const result = await fetchWithTimeout(
      `${API_BASE_URL}/api/auth/refresh`,
      {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      },
      DEFAULT_TIMEOUT_MS
    );
    const response = result.response;
    if (!response) return false;
    if (!response.ok) {
      await clearTokens();
      return false;
    }

    const json = await response.json();
    if (json?.data?.accessToken && json?.data?.refreshToken) {
      await setTokens(json.data.accessToken, json.data.refreshToken);
      return true;
    }
    return false;
  })();

  refreshPromise = pending;
  void pending.finally(() => {
    if (refreshPromise === pending) refreshPromise = null;
  }).catch(() => {});
  return pending;
}

export { API_BASE_URL };
