import { and, eq, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  blocksTable,
  friendshipsTable,
  profilesTable
} from "../db/schema";
import type { AppDb } from "../db";

export type FindMeChoice = "everyone" | "friends_of_friends" | "nobody";
export type FriendRequestChoice = FindMeChoice;

function normalizeChoice(value: string | null | undefined, fallback: FindMeChoice) {
  return value === "everyone" ||
    value === "friends_of_friends" ||
    value === "nobody"
    ? value
    : fallback;
}

export async function getFindMeChoice(
  db: AppDb,
  userId: string
): Promise<FindMeChoice> {
  const [profile] = await db
    .select({ find_me: profilesTable.find_me })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);
  // Users without a profile row use the same default as a new profile.
  return normalizeChoice(profile?.find_me, "everyone");
}

export async function getFriendRequestChoice(
  db: AppDb,
  userId: string
): Promise<FriendRequestChoice> {
  const [profile] = await db
    .select({ friend_requests: profilesTable.friend_requests })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);
  return normalizeChoice(profile?.friend_requests, "everyone");
}

export async function areFriends(
  db: AppDb,
  userId: string,
  otherUserId: string
): Promise<boolean> {
  if (userId === otherUserId) return false;
  const reciprocal = alias(friendshipsTable, "friendship_reciprocal");
  const [row] = await db
    .select({ found: sql`1` })
    .from(friendshipsTable)
    .innerJoin(
      reciprocal,
      and(
        eq(reciprocal.user_id, friendshipsTable.friend_id),
        eq(reciprocal.friend_id, friendshipsTable.user_id)
      )
    )
    .where(
      and(
        eq(friendshipsTable.user_id, userId),
        eq(friendshipsTable.friend_id, otherUserId)
      )
    )
    .limit(1);
  return !!row;
}

/**
 * True when the two users share at least one accepted friend. Friendships are
 * stored as two rows, so this intersects each user's friend list.
 */
export async function haveMutualFriend(
  db: AppDb,
  userId: string,
  otherUserId: string
): Promise<boolean> {
  if (userId === otherUserId) return false;
  const viewerFriends = alias(friendshipsTable, "viewer_friends");
  const otherFriends = alias(friendshipsTable, "other_friends");
  const [row] = await db
    .select({ found: sql`1` })
    .from(viewerFriends)
    .innerJoin(
      otherFriends,
      eq(otherFriends.friend_id, viewerFriends.friend_id)
    )
    .where(
      and(
        eq(viewerFriends.user_id, userId),
        eq(otherFriends.user_id, otherUserId)
      )
    )
    .limit(1);
  return !!row;
}

export async function hasBlockBetween(
  db: AppDb,
  firstUserId: string,
  secondUserId: string
): Promise<boolean> {
  const [row] = await db
    .select({ blocker_id: blocksTable.blocker_id })
    .from(blocksTable)
    .where(
      or(
        and(
          eq(blocksTable.blocker_id, firstUserId),
          eq(blocksTable.blocked_id, secondUserId)
        ),
        and(
          eq(blocksTable.blocker_id, secondUserId),
          eq(blocksTable.blocked_id, firstUserId)
        )
      )
    )
    .limit(1);
  return !!row;
}

/**
 * Whether `viewerId` may discover/open a new chat with `targetId`.
 *
 * Existing friends always keep access to each other. Otherwise the target's
 * "who can find me" setting decides: everyone, mutual friends only, or nobody.
 * Blocking is handled separately because it must hide the user entirely.
 */
export async function canDiscoverUser(
  db: AppDb,
  viewerId: string,
  targetId: string
): Promise<boolean> {
  if (viewerId === targetId) return true;
  if (await areFriends(db, viewerId, targetId)) return true;

  const choice = await getFindMeChoice(db, targetId);
  if (choice === "everyone") return true;
  if (choice === "friends_of_friends") {
    return haveMutualFriend(db, viewerId, targetId);
  }
  return false;
}

export async function canSendFriendRequest(
  db: AppDb,
  senderId: string,
  recipientId: string
): Promise<boolean> {
  const choice = await getFriendRequestChoice(db, recipientId);
  if (choice === "everyone") return true;
  if (choice === "friends_of_friends") {
    return haveMutualFriend(db, senderId, recipientId);
  }
  return false;
}
