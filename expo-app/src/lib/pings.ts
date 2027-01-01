import { File, UploadType } from "expo-file-system";
import {
  API_BASE_URL,
  apiRequest,
  getAccessToken,
  refreshAccessToken,
} from "@/lib/api";

export type PingType = "image" | "video" | "text" | "voice";
export type PingAudienceType = "friends" | "selected";

export interface Ping {
  id: string;
  ownerId: string;
  type: PingType;
  body: string | null;
  bg: string | null;
  createdAt: number;
  expiresAt: number;
  durationMs: number | null;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  /** BlurHash placeholder shown while the image/thumbnail loads. */
  blurHash?: string | null;
  seen?: boolean;
  viewCount?: number;
  reaction?: string | null;
}

export interface PingOwner {
  ownerId: string;
  firstName: string;
  lastName: string;
  username: string | null;
  avatarUrl: string | null;
  unseenCount: number;
  pings: Ping[];
}

export interface PingFriend {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  avatarUrl: string | null;
}

export interface PingUploadTicket {
  uploadId: string;
  uploadUrl: string;
  thumbnailUploadUrl: string | null;
  expiresAt: number;
  maxSizeBytes: number;
}

type UploadProgress = (progress: number) => void;

function requireData<T>(
  result: Awaited<ReturnType<typeof apiRequest<T>>>,
  fallback: string
): T {
  if (!result.success || result.data === undefined || result.data === null) {
    throw new Error(result.message || fallback);
  }
  return result.data;
}

export async function getPingFeed(): Promise<PingOwner[]> {
  return requireData(
    await apiRequest<PingOwner[]>("GET", "/api/pings/feed", undefined, {
      authenticated: true,
    }),
    "Could not load pings"
  );
}

export async function getMyPings(): Promise<Ping[]> {
  return requireData(
    await apiRequest<Ping[]>("GET", "/api/pings/mine", undefined, {
      authenticated: true,
    }),
    "Could not load your pings"
  );
}

export async function getPingFriends(): Promise<PingFriend[]> {
  return requireData(
    await apiRequest<PingFriend[]>("GET", "/api/pings/friends", undefined, {
      authenticated: true,
    }),
    "Could not load friends"
  );
}

export async function getPing(pingId: string): Promise<Ping> {
  return requireData(
    await apiRequest<Ping>(
      "GET",
      `/api/pings/${encodeURIComponent(pingId)}`,
      undefined,
      { authenticated: true }
    ),
    "Ping is no longer available"
  );
}

export async function createPingUpload(
  request: {
    type: "image" | "video" | "voice";
    mimeType: string;
    sizeBytes: number;
    durationMs?: number;
    width?: number;
    height?: number;
    blurHash?: string;
  }
): Promise<PingUploadTicket> {
  return requireData(
    await apiRequest<PingUploadTicket>(
      "POST",
      "/api/pings/upload-url",
      request,
      { authenticated: true }
    ),
    "Could not prepare ping upload"
  );
}

async function uploadFileOnce(
  uri: string,
  url: string,
  fieldName: string,
  mimeType: string,
  parameters: Record<string, string>,
  onProgress?: UploadProgress
): Promise<void> {
  const token = await getAccessToken();
  const result = await new File(uri).upload(url, {
    uploadType: UploadType.MULTIPART,
    fieldName,
    mimeType,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    parameters,
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress?.(Math.min(1, bytesSent / totalBytes));
    },
  });

  if (result.status === 401 && (await refreshAccessToken())) {
    const refreshedToken = await getAccessToken();
    const retry = await new File(uri).upload(url, {
      uploadType: UploadType.MULTIPART,
      fieldName,
      mimeType,
      headers: refreshedToken
        ? { Authorization: `Bearer ${refreshedToken}` }
        : {},
      parameters,
      onProgress: ({ bytesSent, totalBytes }) => {
        if (totalBytes > 0) onProgress?.(Math.min(1, bytesSent / totalBytes));
      },
    });
    if (retry.status < 200 || retry.status >= 300) {
      throw new Error(readUploadError(retry.body, "Ping upload failed"));
    }
    return;
  }

  if (result.status < 200 || result.status >= 300) {
    throw new Error(readUploadError(result.body, "Ping upload failed"));
  }
}

function readUploadError(body: string, fallback: string): string {
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    return typeof parsed.message === "string" ? parsed.message : fallback;
  } catch {
    return fallback;
  }
}

export async function uploadPingMedia(
  ticket: PingUploadTicket,
  file: { uri: string; mimeType: string; width?: number; height?: number },
  onProgress?: UploadProgress
): Promise<void> {
  await uploadFileOnce(
    file.uri,
    ticket.uploadUrl,
    "media",
    file.mimeType,
    {
      ...(file.width ? { width: String(file.width) } : {}),
      ...(file.height ? { height: String(file.height) } : {}),
    },
    onProgress
  );
}

export async function uploadPingThumbnail(
  ticket: PingUploadTicket,
  file: { uri: string; mimeType: string; blurHash?: string | null },
  onProgress?: UploadProgress
): Promise<void> {
  if (!ticket.thumbnailUploadUrl) {
    throw new Error("A ping thumbnail upload URL is missing");
  }
  await uploadFileOnce(
    file.uri,
    ticket.thumbnailUploadUrl,
    "thumbnail",
    file.mimeType,
    file.blurHash ? { blurHash: file.blurHash } : {},
    onProgress
  );
}

export async function createPing(input: {
  type: PingType;
  body?: string;
  bg?: string;
  attachmentId?: string;
  audienceType: PingAudienceType;
  selectedUserIds: string[];
  durationHours: 1 | 6 | 24;
}): Promise<Ping> {
  return requireData(
    await apiRequest<Ping>("POST", "/api/pings", input, {
      authenticated: true,
    }),
    "Could not share ping"
  );
}

export async function markPingViewed(pingId: string): Promise<void> {
  const result = await apiRequest(
    "POST",
    `/api/pings/${encodeURIComponent(pingId)}/view`,
    {},
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not mark ping viewed");
}

export async function getPingViewers(
  pingId: string
): Promise<{ id: string; firstName: string; lastName: string; username: string | null; avatarUrl: string | null; viewedAt: number }[]> {
  return requireData(
    await apiRequest(
      "GET",
      `/api/pings/${encodeURIComponent(pingId)}/viewers`,
      undefined,
      { authenticated: true }
    ),
    "Could not load ping viewers"
  );
}

export async function setPingReaction(
  pingId: string,
  emoji: string
): Promise<void> {
  const result = await apiRequest(
    "PUT",
    `/api/pings/${encodeURIComponent(pingId)}/reaction`,
    { emoji },
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not react to ping");
}

export async function removePingReaction(pingId: string): Promise<void> {
  const result = await apiRequest(
    "DELETE",
    `/api/pings/${encodeURIComponent(pingId)}/reaction`,
    undefined,
    { authenticated: true }
  );
  if (!result.success) {
    throw new Error(result.message || "Could not remove ping reaction");
  }
}

export async function replyToPing(
  pingId: string,
  text: string,
  clientMessageId: string
): Promise<void> {
  const result = await apiRequest(
    "POST",
    `/api/pings/${encodeURIComponent(pingId)}/reply`,
    { text, clientMessageId },
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not send ping reply");
}

export async function deletePing(pingId: string): Promise<void> {
  const result = await apiRequest(
    "DELETE",
    `/api/pings/${encodeURIComponent(pingId)}`,
    undefined,
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not delete ping");
}

export async function mutePingOwner(ownerId: string): Promise<void> {
  const result = await apiRequest(
    "PUT",
    `/api/pings/mutes/${encodeURIComponent(ownerId)}`,
    {},
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not mute pings");
}

export async function reportPing(
  pingId: string,
  reason: string
): Promise<void> {
  const result = await apiRequest(
    "POST",
    `/api/pings/${encodeURIComponent(pingId)}/report`,
    { reason },
    { authenticated: true }
  );
  if (!result.success) throw new Error(result.message || "Could not report ping");
}

export function absolutePingMediaUrl(path: string | null): string | null {
  if (!path) return null;
  return /^https?:\/\//i.test(path)
    ? path
    : `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
