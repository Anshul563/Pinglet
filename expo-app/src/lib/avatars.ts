import { Platform } from "react-native";
import { apiRequest, getAccessToken, refreshAccessToken, API_BASE_URL } from "@/lib/api";

/**
 * Convert whatever the API returns (absolute URL, `/api/...` path, or a raw
 * R2 object key) into a full URL the app can load. The store must never hold
 * a bare storage key.
 */
export function toAbsoluteAvatarUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/api/")) return `${API_BASE_URL}${value}`;
  const key = value.replace(/^\/+/, "");
  return `${API_BASE_URL}/api/avatars/${key}`;
}

async function readBlob(uri: string, mimeType: string): Promise<Blob> {
  try {
    const fileResponse = await fetch(uri);
    const blob = await fileResponse.blob();
    if (blob.type) return blob;
    return blob.slice(0, blob.size, mimeType);
  } catch {
    // New expo-file-system API (SDK 54+): read the file directly.
    const { File } = await import("expo-file-system");
    const buffer = await new File(uri).arrayBuffer();
    return new Blob([buffer], { type: mimeType });
  }
}

export async function uploadAvatar(uri: string, mimeType = "image/jpeg"): Promise<string> {
  const type = mimeType || "image/jpeg";
  const ext = type.split("/")[1]?.replace("jpeg", "jpg").split("+")[0] || "jpg";
  const filename = `avatar.${ext}`;

  const buildForm = async () => {
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await readBlob(uri, type);
      form.append("avatar", blob, filename);
    } else {
      // React Native serializes this object form directly from the file URI.
      form.append("avatar", { uri, name: filename, type } as unknown as Blob);
    }
    return form;
  };

  const post = async (token: string | null) => {
    const form = await buildForm();
    return fetch(`${API_BASE_URL}/api/avatars`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
  };

  let res = await post(await getAccessToken());

  if (res.status === 401 && (await refreshAccessToken())) {
    res = await post(await getAccessToken());
  }

  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // ignore
  }
  if (!res.ok || !json?.success) {
    throw new Error(json?.message || `Upload failed (HTTP ${res.status})`);
  }

  const data = json?.data ?? {};
  const url = toAbsoluteAvatarUrl(data.url ?? data.avatarUrl ?? data.key);
  if (!url) throw new Error("No URL returned");
  return url;
}

export async function getMyAvatarUrl(): Promise<string | null> {
  const result = await apiRequest<{ key: string | null; url: string | null }>(
    "GET",
    "/api/avatars/me",
    undefined,
    { authenticated: true }
  );
  if (!result.success) return null;
  return toAbsoluteAvatarUrl(result.data?.url ?? result.data?.key);
}

export async function removeAvatar(): Promise<boolean> {
  const result = await apiRequest("DELETE", "/api/avatars", undefined, { authenticated: true });
  return !!result.success;
}
