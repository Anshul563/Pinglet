import { apiRequest } from "@/lib/api";

const API_BASE_URL = "https://backend.anshulshakya18168.workers.dev";

export async function getMyAvatarUrl(): Promise<string | null> {
  const result = await apiRequest<{ key: string | null; url: string | null }>(
    "GET",
    "/api/avatars/me",
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data?.url) return null;
  return `${API_BASE_URL}${result.data.url}`;
}

export async function uploadAvatar(uri: string, mimeType?: string): Promise<string> {
  const { getAccessToken } = await import("@/lib/api");
  const token = await getAccessToken();
  let blob: Blob;
  try {
    const fileResponse = await fetch(uri);
    blob = await fileResponse.blob();
  } catch {
    const FileSystem = await import("expo-file-system");
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    blob = new Blob([bytes], { type: mimeType || "image/jpeg" });
  }
  const form = new FormData();
  form.append("avatar", blob, "avatar.jpg");

  const res = await fetch(`${API_BASE_URL}/api/avatars`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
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
  const url = json?.data?.url;
  if (!url) throw new Error("No URL returned");
  return `${API_BASE_URL}${url}`;
}

export async function removeAvatar(): Promise<boolean> {
  const result = await apiRequest("DELETE", "/api/avatars", undefined, { authenticated: true });
  return !!result.success;
}