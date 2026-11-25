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

async function webUriToBlob(uri: string, mimeType: string): Promise<Blob> {
  const response = await fetch(uri);
  const blob = await response.blob();
  return blob.type ? blob : blob.slice(0, blob.size, mimeType);
}

export async function uploadAvatar(uri: string, mimeType = "image/jpeg"): Promise<string> {
  const type = mimeType || "image/jpeg";
  const ext = type.split("/")[1]?.replace("jpeg", "jpg").split("+")[0] || "jpg";
  const filename = `avatar.${ext}`;

  const post = async (token: string | null) => {
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await webUriToBlob(uri, type);
      form.append("avatar", blob, filename);
    } else {
      // Expo SDK 58's WinterCG fetch does not support RN's `{ uri }` parts
      // ("Unsupported FormDataPart implementation"), and RN's Blob cannot be
      // created from an ArrayBuffer. Expose the local file's bytes through a
      // plain part object, which convertFormDataAsync knows how to encode.
      const { File } = await import("expo-file-system");
      const file = new File(uri);
      const part = {
        name: filename,
        type,
        async bytes() {
          return (file as unknown as { bytes(): Promise<Uint8Array<ArrayBuffer>> }).bytes();
        },
      };
      form.append("avatar", part as unknown as Blob);
    }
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
