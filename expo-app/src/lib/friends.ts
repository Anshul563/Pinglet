import { apiRequest } from "@/lib/api";

export interface FriendUser {
  id: string;
  username: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface FriendRequestSummary {
  id: string;
  createdAt: number;
  sender: FriendUser;
}

export interface OutgoingFriendRequestSummary {
  id: string;
  createdAt: number;
  recipient: FriendUser;
}

export interface FriendRequestList {
  incoming: FriendRequestSummary[];
  outgoing: OutgoingFriendRequestSummary[];
}

export interface SentFriendRequest {
  id: string;
  status: string;
  outgoing: boolean;
  incoming: boolean;
  recipient: FriendUser | null;
}

export interface FriendActionResult {
  ok: boolean;
  message?: string;
}

function fullName(user: FriendUser): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.username || "User";
}

export function friendDisplayName(user: FriendUser): string {
  return fullName(user);
}

/** Friends and request lists share the compact user-card shape. */
export async function getFriends(): Promise<FriendUser[] | null> {
  const result = await apiRequest<FriendUser[]>(
    "GET",
    "/api/friends",
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}

export async function getFriendRequests(): Promise<FriendRequestList | null> {
  const result = await apiRequest<FriendRequestList>(
    "GET",
    "/api/friends/requests",
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}

export async function sendFriendRequest(input: {
  userId?: string;
  username?: string;
}): Promise<{ ok: boolean; message?: string; request?: SentFriendRequest }> {
  const result = await apiRequest<SentFriendRequest>(
    "POST",
    "/api/friends/requests",
    input,
    { authenticated: true }
  );
  return {
    ok: !!result.success,
    message: result.message,
    request: result.data ?? undefined,
  };
}

export async function acceptFriendRequest(
  requestId: string
): Promise<FriendActionResult & { friend?: FriendUser | null }> {
  const result = await apiRequest<{ friend: FriendUser | null }>(
    "POST",
    `/api/friends/requests/${encodeURIComponent(requestId)}/accept`,
    {},
    { authenticated: true }
  );
  return {
    ok: !!result.success,
    message: result.message,
    friend: result.data?.friend ?? null,
  };
}

export async function declineFriendRequest(
  requestId: string
): Promise<FriendActionResult> {
  const result = await apiRequest(
    "POST",
    `/api/friends/requests/${encodeURIComponent(requestId)}/decline`,
    {},
    { authenticated: true }
  );
  return { ok: !!result.success, message: result.message };
}

export async function cancelFriendRequest(
  requestId: string
): Promise<FriendActionResult> {
  const result = await apiRequest(
    "DELETE",
    `/api/friends/requests/${encodeURIComponent(requestId)}`,
    undefined,
    { authenticated: true }
  );
  return { ok: !!result.success, message: result.message };
}
