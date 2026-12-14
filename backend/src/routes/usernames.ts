import { Hono } from "hono";
import { and, eq, inArray, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  blocksTable,
  friendRequestsTable,
  friendshipsTable,
  usersTable,
  usernamesTable,
  profilesTable
} from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { SetUsernameSchema, UsernameSchema } from "../validators/username";

export const usernameRoutes = new Hono<AppEnv>();

usernameRoutes.get("/search", requireAuth, async (c) => {
  const query = c.req.query("q")?.trim().toLowerCase() ?? "";
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(query)) {
    return ApiResponse.unprocessable(
      c,
      "Search with at least 3 letters, numbers, or underscores"
    );
  }

  const userId = c.get("userId");
  const db = c.get("db");
  const searchBlock = alias(blocksTable, "search_block");
  const users = await db
    .select({
      id: usersTable.id,
      username: usernamesTable.username,
      firstName: usersTable.first_name,
      lastName: usersTable.last_name,
      avatarUrl: profilesTable.avatar_key
    })
    .from(usernamesTable)
    .innerJoin(usersTable, eq(usersTable.id, usernamesTable.user_id))
    .leftJoin(profilesTable, eq(profilesTable.user_id, usersTable.id))
    .where(
      and(
        ne(usersTable.id, userId),
        sql`substr(${usernamesTable.username}, 1, ${query.length}) = ${query}`,
        notExists(
          db
            .select({ found: sql`1` })
            .from(searchBlock)
            .where(
              or(
                and(
                  eq(searchBlock.blocker_id, userId),
                  eq(searchBlock.blocked_id, usersTable.id)
                ),
                and(
                  eq(searchBlock.blocker_id, usersTable.id),
                  eq(searchBlock.blocked_id, userId)
                )
              )
            )
        ),
        or(
          // A user without a profile row still has the default setting.
          isNull(profilesTable.find_me),
          eq(profilesTable.find_me, "everyone"),
          and(
            eq(profilesTable.find_me, "friends_of_friends"),
            sql`EXISTS (
              SELECT 1
              FROM friendships viewer_friends
              INNER JOIN friendships target_friends
                ON target_friends.friend_id = viewer_friends.friend_id
              WHERE viewer_friends.user_id = ${userId}
                AND target_friends.user_id = ${usersTable.id}
            )`
          )
        )
      )
    )
    .orderBy(usernamesTable.username)
    .limit(20);

  const ids = users.map((user) => user.id);
  const states = new Map<
    string,
    { friendshipStatus: "none" | "friends" | "request_sent" | "request_received"; friendRequestId: string | null }
  >();
  if (ids.length > 0) {
    const friendRows = await db
      .select({ friend_id: friendshipsTable.friend_id })
      .from(friendshipsTable)
      .where(
        and(
          eq(friendshipsTable.user_id, userId),
          inArray(friendshipsTable.friend_id, ids)
        )
      );
    for (const row of friendRows) {
      states.set(row.friend_id, {
        friendshipStatus: "friends",
        friendRequestId: null
      });
    }

    const pendingRows = await db
      .select({
        id: friendRequestsTable.id,
        sender_id: friendRequestsTable.sender_id,
        recipient_id: friendRequestsTable.recipient_id
      })
      .from(friendRequestsTable)
      .where(
        and(
          eq(friendRequestsTable.status, "pending"),
          or(
            and(
              eq(friendRequestsTable.sender_id, userId),
              inArray(friendRequestsTable.recipient_id, ids)
            ),
            and(
              eq(friendRequestsTable.recipient_id, userId),
              inArray(friendRequestsTable.sender_id, ids)
            )
          )
        )
      );
    for (const row of pendingRows) {
      const otherId = row.sender_id === userId ? row.recipient_id : row.sender_id;
      if (states.get(otherId)?.friendshipStatus === "friends") continue;
      states.set(otherId, {
        friendshipStatus:
          row.sender_id === userId ? "request_sent" : "request_received",
        friendRequestId: row.sender_id === userId ? null : row.id
      });
    }
  }

  return ApiResponse.ok(
    c,
    "Users retrieved",
    users.map((user) => ({
      ...user,
      friendshipStatus: states.get(user.id)?.friendshipStatus ?? "none",
      friendRequestId: states.get(user.id)?.friendRequestId ?? null
    }))
  );
});

/**
 * Public availability check for the username picker.
 * GET /api/usernames/check?username=alice
 */
usernameRoutes.get("/check", async (c) => {
  const parsed = UsernameSchema.safeParse(c.req.query("username"));

  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid username",
      parsed.error.issues
    );
  }

  const username = parsed.data;
  const [existing] = await c
    .get("db")
    .select({ username: usernamesTable.username })
    .from(usernamesTable)
    .where(eq(usernamesTable.username, username))
    .limit(1);

  return ApiResponse.ok(
    c,
    existing ? "Username is taken" : "Username is available",
    { username, available: !existing }
  );
});

/**
 * Current user's username.
 * GET /api/usernames/me
 */
usernameRoutes.get("/me", requireAuth, async (c) => {
  const [row] = await c
    .get("db")
    .select()
    .from(usernamesTable)
    .where(eq(usernamesTable.user_id, c.get("userId")))
    .limit(1);

  if (!row) {
    return ApiResponse.notFound(c, "Username not set");
  }

  return ApiResponse.ok(c, "Username retrieved", row);
});

/**
 * Claim the first username or change the current one.
 * PUT /api/usernames/me  { "username": "alice" }
 *
 * The insert/upsert is what makes the claim atomic:
 * - user_id unique  -> a returning user updates their existing row
 * - username primary key -> two users cannot claim the same handle
 */
usernameRoutes.put("/me", requireAuth, async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = SetUsernameSchema.safeParse(body);

  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid username",
      parsed.error.issues
    );
  }

  const { username } = parsed.data;
  const userId = c.get("userId");
  const db = c.get("db");

  const [current] = await db
    .select()
    .from(usernamesTable)
    .where(eq(usernamesTable.user_id, userId))
    .limit(1);

  if (current?.username === username) {
    return ApiResponse.ok(c, "Username unchanged", current);
  }

  const [taken] = await db
    .select({ user_id: usernamesTable.user_id })
    .from(usernamesTable)
    .where(eq(usernamesTable.username, username))
    .limit(1);

  if (taken && taken.user_id !== userId) {
    return ApiResponse.conflict(c, "Username is already taken");
  }

  const now = Date.now();

  try {
    const [row] = await db
      .insert(usernamesTable)
      .values({
        username,
        user_id: userId,
        created_at: now,
        updated_at: now,
        update_count: 0
      })
      .onConflictDoUpdate({
        target: usernamesTable.user_id,
        set: {
          username,
          updated_at: now,
          update_count: sql`${usernamesTable.update_count} + 1`
        }
      })
      .returning();

    if (!row) {
      return ApiResponse.conflict(c, "Username is already taken");
    }

    return current
      ? ApiResponse.ok(c, "Username updated", row)
      : ApiResponse.created(c, "Username created", row);
  } catch (error) {
    // A concurrent claim can slip past the pre-check; the PK is the source of truth.
    if (isUniqueViolation(error)) {
      return ApiResponse.conflict(c, "Username is already taken");
    }
    throw error;
  }
});

function isUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed:\s*usernames\.(username|user_id)/i.test(
    message
  );
}
