import { getAccessToken, getRefreshToken, setTokens, clearTokens } from "@/lib/storage";

const API_BASE_URL = "https://backend.anshulshakya18168.workers.dev";

export { getAccessToken, getRefreshToken, setTokens, clearTokens } from "@/lib/storage";
export { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from "@/lib/storage";

export interface ApiResult<T> {
  success: boolean;
  message?: string;
  statusCode: number;
  data?: T;
  errors?: unknown;
}

export async function apiRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  opts: { authenticated?: boolean; retryOn401?: boolean } = { retryOn401: true }
): Promise<ApiResult<T>> {
  const retryOn401 = opts.retryOn401 ?? true;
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

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { success: false, statusCode: 0, message: "Network error" };
  }

  const text = await response.text();
  let json: ApiResult<T> | null = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    return { success: false, statusCode: response.status, message: "Invalid response" };
  }

  if (response.status === 401 && retryOn401 && opts.authenticated) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      headers.Authorization = `Bearer ${await getAccessToken()}`;
      const retryResponse = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const retryText = await retryResponse.text();
      try {
        return JSON.parse(retryText);
      } catch {
        return { success: false, statusCode: retryResponse.status, message: "Invalid response" };
      }
    }
  }

  return json ?? { success: false, statusCode: response.status };
}

export async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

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
}

export { API_BASE_URL };