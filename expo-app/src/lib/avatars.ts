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

export async function uploadAvatar(uri: string, mimeType?: string): Promise<string | null> {
  const token = await (await import("@/lib/api")).getAccessToken();
  const form = new FormData();
  form.append("avatar", {
    uri,
    name: "avatar.jpg",
    type: mimeType || "image/jpeg",
  } as any);

  const res = await fetch(`${API_BASE_URL}/api/avatars`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) return null;
  const url = json?.data?.url;
  return url ? `${API_BASE_URL}${url}` : null;
}

export async function removeAvatar(): Promise<boolean> {
  const result = await apiRequest("DELETE", "/api/avatars", undefined, { authenticated: true });
  return !!result.success;
}