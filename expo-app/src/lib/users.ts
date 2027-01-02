import { apiRequest } from "@/lib/api";
import type { ChatUser, FriendshipStatus } from "@/lib/chat";
import type { ProfileStatus } from "@/types/profile";

export interface UserProfile {
  id: string;
  firstName: string;
  lastName: string;
  username: string | null;
  avatarUrl: string | null;
  bio?: string | null;
  status?: ProfileStatus;
  statusUntil?: number | null;
  online?: boolean;
  lastSeenAt?: number | null;
  friendshipStatus?: FriendshipStatus;
  friendRequestId?: string | null;
  conversationId?: string | null;
}

export type UserProfileSeed = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  online?: boolean;
  lastSeenAt?: number | null;
  conversationId?: string | null;
  friendshipStatus?: FriendshipStatus;
  friendRequestId?: string | null;
};

/** Build the route for the public profile page, seeding it for an instant paint. */
export function userProfileHref(seed: UserProfileSeed): string {
  const params: string[] = [];
  const add = (key: string, value: string | number | boolean | null | undefined) => {
    if (value === undefined || value === null || value === "") return;
    params.push(`${key}=${encodeURIComponent(String(value))}`);
  };
  add("firstName", seed.firstName);
  add("lastName", seed.lastName);
  add("username", seed.username);
  add("avatar", seed.avatarUrl);
  add("online", seed.online ? "1" : undefined);
  add("lastSeenAt", typeof seed.lastSeenAt === "number" ? seed.lastSeenAt : undefined);
  add("conversationId", seed.conversationId);
  add("friendshipStatus", seed.friendshipStatus);
  add("friendRequestId", seed.friendRequestId);
  const query = params.length > 0 ? `?${params.join("&")}` : "";
  return `/user/${encodeURIComponent(seed.id)}${query}`;
}

export function userProfileSeedFromChatUser(user: ChatUser): UserProfileSeed {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    username: user.username,
    avatarUrl: user.avatarUrl,
    online: user.online,
    lastSeenAt: user.lastSeenAt,
    friendshipStatus: user.friendshipStatus,
    friendRequestId: user.friendRequestId,
  };
}

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const result = await apiRequest<UserProfile>(
    "GET",
    `/api/users/${encodeURIComponent(userId)}`,
    undefined,
    { authenticated: true }
  );
  if (!result.success || !result.data) return null;
  return result.data;
}
