import { apiRequest, getAccessToken, refreshAccessToken, API_BASE_URL } from "@/lib/api";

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

async function readBlob(uri: string, mimeType: string): Promise<Blob> {
  try {
    const fileResponse = await fetch(uri);
    const blob = await fileResponse.blob();
    if (blob.type) return blob;
    return blob.slice(0, blob.size, mimeType);
  } catch {
    const FileSystem = await import("expo-file-system");
    const base64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return new Blob([bytes], { type: mimeType });
  }
}

export async function uploadAvatar(uri: string, mimeType = "image/jpeg"): Promise<string> {
  const type = mimeType || "image/jpeg";
  const ext = type.split("/")[1]?.replace("jpeg", "jpg").split("+")[0] || "jpg";
  const blob = await readBlob(uri, type);

  const post = async (token: string | null) => {
    const form = new FormData();
    form.append("avatar", blob, `avatar.${ext}`);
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
  const url = json?.data?.url;
  if (!url) throw new Error("No URL returned");
  return `${API_BASE_URL}${url}`;
}

export async function removeAvatar(): Promise<boolean> {
  const result = await apiRequest("DELETE", "/api/avatars", undefined, { authenticated: true });
  return !!result.success;
}