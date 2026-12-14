import { and, eq, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { createAuthTokens, hashPassword, verifyPassword, verifyRefreshToken } from "../helpers/auth.helpers";
import { profilesTable, usersTable, usernamesTable, notesTable, friendshipsTable, chatThemesTable } from "../db/schema";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { LoginSchema, RefreshSchema, RegisterSchema } from "../validators/auth";

export const authRoutes = new Hono<AppEnv>();

type ProfileRow = {
  avatar_key: string | null;
  bio: string | null;
  status: string;
  status_until: number | null;
  find_me: string;
  friend_requests: string;
  chat_theme_id?: string | null;
};

const STATUS_VALUES = ["free", "busy", "sleeping"] as const;
// Privacy is a binary choice now: everyone or nobody. Older rows may still
// hold `friends_of_friends`; they are normalised by the friend-requests
// migration and keep working through the read helpers.
const PRIVACY_VALUES = ["everyone", "nobody"] as const;

// The client expects one profile shape from every auth response, so keep the
// avatar URL and the editable profile fields together.
function profileFields(profile?: ProfileRow | null) {
  const avatarKey = profile?.avatar_key ?? null;
  return {
    avatarUrl: avatarKey ? `/api/avatars/${avatarKey}` : null,
    bio: profile?.bio ?? null,
    status: profile?.status ?? "free",
    statusUntil: profile?.status_until ?? null,
    findMe: profile?.find_me ?? "everyone",
    friendRequests: profile?.friend_requests ?? "everyone",
    chatThemeId: profile?.chat_theme_id ?? null
  };
}

authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = RegisterSchema.safeParse(body);

  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Invalid registration details",
      parsed.error.issues
    );
  }

  const { firstName, lastName, age, email, password } = parsed.data;
  const db = c.get("db");
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (existing) {
    return ApiResponse.conflict(c, "An account already uses this email");
  }

  const passwordHash = await hashPassword(password);

  try {
    const [user] = await db
      .insert(usersTable)
      .values({
        first_name: firstName,
        last_name: lastName,
        age,
        email,
        password_hash: passwordHash
      })
      .returning({
        id: usersTable.id,
        first_name: usersTable.first_name,
        last_name: usersTable.last_name,
        age: usersTable.age,
        email: usersTable.email
      });

    if (!user) {
      throw new Error("Registration insert returned no user");
    }

    return ApiResponse.created(c, "Account created", {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      age: user.age,
      email: user.email
    });
  } catch (error) {
    if (isEmailUniqueViolation(error)) {
      return ApiResponse.conflict(c, "An account already uses this email");
    }
    throw error;
  }
});

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LoginSchema.safeParse(body);

  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid login details", parsed.error.issues);
  }

  const secret = c.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    return ApiResponse.Error(c, "Authentication is not configured");
  }

  const { identifier, password } = parsed.data;
  const db = c.get("db");
  const isEmail = identifier.includes("@") && !identifier.startsWith("@");
  const [user] = isEmail
    ? await db
        .select({
          id: usersTable.id,
          first_name: usersTable.first_name,
          last_name: usersTable.last_name,
          age: usersTable.age,
          email: usersTable.email,
          role: usersTable.role,
          password_hash: usersTable.password_hash
        })
        .from(usersTable)
        .where(eq(usersTable.email, identifier.toLowerCase()))
        .limit(1)
    : await db
        .select({
          id: usersTable.id,
          first_name: usersTable.first_name,
          last_name: usersTable.last_name,
          age: usersTable.age,
          email: usersTable.email,
          role: usersTable.role,
          password_hash: usersTable.password_hash,
          username: usernamesTable.username
        })
        .from(usersTable)
        .innerJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
        .where(eq(usernamesTable.username, identifier.replace(/^@/, "").toLowerCase()))
        .limit(1);

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return ApiResponse.unauthorized(c, "Incorrect email, username, or password");
  }

  const tokens = await createAuthTokens(user.id, secret);
  const [username] = await db
    .select({ username: usernamesTable.username })
    .from(usernamesTable)
    .where(eq(usernamesTable.user_id, user.id))
    .limit(1);

  const [profile] = await db
    .select({
      avatar_key: profilesTable.avatar_key,
      bio: profilesTable.bio,
      status: profilesTable.status,
      status_until: profilesTable.status_until,
      find_me: profilesTable.find_me,
      friend_requests: profilesTable.friend_requests
    })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, user.id))
    .limit(1);

  return ApiResponse.ok(c, "Signed in", {
    ...tokens,
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      age: user.age,
      email: user.email,
      role: user.role,
      username: username?.username ?? null,
      ...profileFields(profile)
    }
  });
});

authRoutes.post("/refresh", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = RefreshSchema.safeParse(body);

  if (!parsed.success) {
    return ApiResponse.unprocessable(c, "Invalid refresh request", parsed.error.issues);
  }

  const secret = c.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    return ApiResponse.Error(c, "Authentication is not configured");
  }

  const userId = await verifyRefreshToken(parsed.data.refreshToken, secret);
  if (!userId) {
    return ApiResponse.unauthorized(c, "Invalid or expired refresh token");
  }

  const db = c.get("db");
  const [user] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      age: usersTable.age,
      email: usersTable.email,
      role: usersTable.role
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user) {
    return ApiResponse.unauthorized(c, "Invalid or expired refresh token");
  }

  const [username] = await db
    .select({ username: usernamesTable.username })
    .from(usernamesTable)
    .where(eq(usernamesTable.user_id, user.id))
    .limit(1);

  const [profile] = await db
    .select({
      avatar_key: profilesTable.avatar_key,
      bio: profilesTable.bio,
      status: profilesTable.status,
      status_until: profilesTable.status_until,
      find_me: profilesTable.find_me,
      friend_requests: profilesTable.friend_requests
    })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, user.id))
    .limit(1);

  return ApiResponse.ok(c, "Session refreshed", {
    ...await createAuthTokens(user.id, secret),
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      age: user.age,
      email: user.email,
      role: user.role,
      username: username?.username ?? null,
      ...profileFields(profile)
    }
  });
});

authRoutes.get("/me", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");

  const [user] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      age: usersTable.age,
      email: usersTable.email,
      role: usersTable.role
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  if (!user) {
    return ApiResponse.unauthorized(c, "Account not found");
  }

  const [username] = await db
    .select({ username: usernamesTable.username })
    .from(usernamesTable)
    .where(eq(usernamesTable.user_id, user.id))
    .limit(1);

  const [profile] = await db
    .select({
      avatar_key: profilesTable.avatar_key,
      bio: profilesTable.bio,
      status: profilesTable.status,
      status_until: profilesTable.status_until,
      find_me: profilesTable.find_me,
      friend_requests: profilesTable.friend_requests,
      chat_theme_id: profilesTable.chat_theme_id
    })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, user.id))
    .limit(1);

  let safeProfile = profile;
  if (profile?.chat_theme_id) {
    const [theme] = await db
      .select({ status: chatThemesTable.status })
      .from(chatThemesTable)
      .where(eq(chatThemesTable.id, profile.chat_theme_id))
      .limit(1);
    if (theme?.status !== "published") {
      await db
        .update(profilesTable)
        .set({ chat_theme_id: null })
        .where(eq(profilesTable.user_id, user.id));
      safeProfile = profile ? { ...profile, chat_theme_id: null } : profile;
    }
  }

  return ApiResponse.ok(c, "User retrieved", {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    age: user.age,
    email: user.email,
    role: user.role,
    username: username?.username ?? null,
    ...profileFields(safeProfile)
  });
});

authRoutes.patch("/me/profile", requireAuth, async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return ApiResponse.unprocessable(c, "Invalid profile update");
  }

  const input = body as Record<string, unknown>;
  const updates: {
    bio?: string | null;
    status?: string;
    status_until?: number | null;
    find_me?: string;
    friend_requests?: string;
  } = {};

  if ("bio" in input) {
    if (input.bio !== null && typeof input.bio !== "string") {
      return ApiResponse.unprocessable(c, "Bio must be text");
    }
    const bio = typeof input.bio === "string" ? input.bio.trim() : "";
    if (bio.length > 160) {
      return ApiResponse.unprocessable(c, "Bio must be 160 characters or fewer");
    }
    updates.bio = bio || null;
  }

  if ("status" in input) {
    if (
      typeof input.status !== "string" ||
      !STATUS_VALUES.includes(input.status as (typeof STATUS_VALUES)[number])
    ) {
      return ApiResponse.unprocessable(c, "Unknown status");
    }
    updates.status = input.status;
  }

  if ("statusUntil" in input) {
    const until = input.statusUntil;
    if (until !== null && (typeof until !== "number" || !Number.isFinite(until))) {
      return ApiResponse.unprocessable(c, "Status expiry must be a timestamp or null");
    }
    updates.status_until = until === null ? null : Math.floor(until);
  }

  for (const [key, column] of [
    ["findMe", "find_me"],
    ["friendRequests", "friend_requests"]
  ] as const) {
    if (!(key in input)) continue;
    if (
      typeof input[key] !== "string" ||
      !PRIVACY_VALUES.includes(input[key] as (typeof PRIVACY_VALUES)[number])
    ) {
      return ApiResponse.unprocessable(c, "Unknown privacy option");
    }
    updates[column] = input[key] as string;
  }

  if (Object.keys(updates).length === 0) {
    return ApiResponse.unprocessable(c, "No profile changes supplied");
  }

  const db = c.get("db");
  const userId = c.get("userId");
  const [existing] = await db
    .select({ id: profilesTable.id })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  if (existing) {
    await db
      .update(profilesTable)
      .set(updates)
      .where(eq(profilesTable.user_id, userId));
  } else {
    await db.insert(profilesTable).values({
      id: crypto.randomUUID(),
      user_id: userId,
      status: updates.status ?? "free",
      created_at: Date.now(),
      ...updates
    });
  }

  const [profile] = await db
    .select({
      avatar_key: profilesTable.avatar_key,
      bio: profilesTable.bio,
      status: profilesTable.status,
      status_until: profilesTable.status_until,
      find_me: profilesTable.find_me,
      friend_requests: profilesTable.friend_requests
    })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  return ApiResponse.ok(c, "Profile updated", profileFields(profile));
});

authRoutes.get("/me/summary", requireAuth, async (c) => {
  const userId = c.get("userId");
  const db = c.get("db");

  const [profile] = await db
    .select({ created_at: profilesTable.created_at })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, userId))
    .limit(1);

  // Accepted friendships: count distinct peers in either direction.
  const friendshipRows = await db
    .select({ user_id: friendshipsTable.user_id, friend_id: friendshipsTable.friend_id })
    .from(friendshipsTable)
    .where(or(eq(friendshipsTable.user_id, userId), eq(friendshipsTable.friend_id, userId)));
  const friends = new Set(
    friendshipRows.map((r) => (r.user_id === userId ? r.friend_id : r.user_id))
  ).size;

  const noteRows = await db
    .select({ id: notesTable.id })
    .from(notesTable)
    .where(and(eq(notesTable.owner_id, userId), sql`${notesTable.trashed_at} IS NULL`));

  return ApiResponse.ok(c, "Summary retrieved", {
    friends,
    notes: noteRows.length,
    memberSince: profile?.created_at
      ? new Date(profile.created_at).toLocaleString("en-US", { month: "short", year: "numeric" })
      : null
  });
});

authRoutes.post("/logout", requireAuth, async (c) => {
  // Tokens are stateless; the client discards them. Kept for API symmetry.
  return ApiResponse.ok(c, "Signed out", null);
});

function isEmailUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed:\s*users\.email/i.test(message);
}
