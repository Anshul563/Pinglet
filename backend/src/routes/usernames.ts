import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
import { usernamesTable } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { SetUsernameSchema, UsernameSchema } from "../validators/username";

export const usernameRoutes = new Hono<AppEnv>();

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
