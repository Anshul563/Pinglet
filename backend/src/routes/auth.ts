import { and, eq, or, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { createAuthTokens, hashPassword, verifyPassword, verifyRefreshToken } from "../helpers/auth.helpers";
import { profilesTable, usersTable, usernamesTable, notesTable, friendshipsTable, chatThemesTable } from "../db/schema";
import type { AppDb } from "../db";
import { requireAuth } from "../middleware/auth";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { STATUS_CODES } from "../constants/status-codes";
import { BrevoApiError } from "../lib/brevo";
import {
  deleteEmailOtp,
  issueEmailOtp,
  verifyEmailOtp,
  type VerifyEmailOtpResult
} from "../services/auth-otp";
import {
  ForgotPasswordSchema,
  LoginSchema,
  RefreshSchema,
  RegisterSchema,
  ResendVerificationSchema,
  ResetPasswordSchema,
  VerifyEmailSchema
} from "../validators/auth";
import { UsernameSchema } from "../validators/username";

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

type SessionUser = {
  id: string;
  first_name: string;
  last_name: string;
  age: number;
  email: string;
  role: string;
};

async function createSessionPayload(
  db: AppDb,
  user: SessionUser,
  secret: string
) {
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
      friend_requests: profilesTable.friend_requests,
      chat_theme_id: profilesTable.chat_theme_id
    })
    .from(profilesTable)
    .where(eq(profilesTable.user_id, user.id))
    .limit(1);

  return {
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
  };
}

function otpFailureMessage(result: VerifyEmailOtpResult): string {
  if (result.ok) return "";
  if (result.reason === "expired") {
    return "This code has expired. Request a new code.";
  }
  if (result.reason === "too_many_attempts") {
    return "Too many incorrect attempts. Request a new code.";
  }
  return "Incorrect verification code.";
}

function otpEmailErrorResponse(c: Context<AppEnv>, error: unknown): Response {
  if (error instanceof BrevoApiError) {
    return ApiResponse.Error(
      c,
      `Brevo could not send the email: ${error.message}`,
      STATUS_CODES.BAD_GATEWAY
    );
  }
  if (error instanceof Error && /not configured/i.test(error.message)) {
    return ApiResponse.Error(
      c,
      "Email delivery is not configured",
      STATUS_CODES.SERVICE_UNAVAILABLE
    );
  }
  throw error;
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
    .select({
      id: usersTable.id,
      email_verified_at: usersTable.email_verified_at
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (existing) {
    return ApiResponse.conflict(
      c,
      existing.email_verified_at == null
        ? "This email is already registered but not verified. Verify your email or sign in."
        : "An account already uses this email"
    );
  }

  const passwordHash = await hashPassword(password);
  let userId: string;

  try {
    const [user] = await db
      .insert(usersTable)
      .values({
        first_name: firstName,
        last_name: lastName,
        age,
        email,
        password_hash: passwordHash,
        email_verified_at: null
      })
      .returning({ id: usersTable.id, email: usersTable.email });

    if (!user) {
      throw new Error("Registration insert returned no user");
    }
    userId = user.id;
  } catch (error) {
    if (isEmailUniqueViolation(error)) {
      return ApiResponse.conflict(c, "An account already uses this email");
    }
    throw error;
  }

  try {
    const issued = await issueEmailOtp({
      db,
      env: c.env,
      email,
      purpose: "signup",
      recipientName: firstName
    });
    if (!issued.sent) {
      await db.delete(usersTable).where(eq(usersTable.id, userId));
      return ApiResponse.Error(
        c,
        "Please wait a minute before requesting another code",
        STATUS_CODES.TOO_MANY_REQUESTS
      );
    }
  } catch (error) {
    // Do not leave an unusable account behind if the verification email fails.
    await db.delete(usersTable).where(eq(usersTable.id, userId));
    return otpEmailErrorResponse(c, error);
  }

  return ApiResponse.created(c, "Verification code sent", {
    email,
    requiresVerification: true
  });
});

authRoutes.post("/verify-email/resend", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ResendVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Enter a valid email address",
      parsed.error.issues
    );
  }

  const { email } = parsed.data;
  const db = c.get("db");
  const [user] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      email_verified_at: usersTable.email_verified_at
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  // Keep the response generic so this endpoint cannot be used to probe which
  // addresses have accounts.
  if (!user || user.email_verified_at != null) {
    return ApiResponse.ok(c, "If this account needs verification, a new code was sent", {
      email
    });
  }

  try {
    const issued = await issueEmailOtp({
      db,
      env: c.env,
      email,
      purpose: "signup",
      recipientName: user.first_name
    });
    if (!issued.sent) {
      return ApiResponse.Error(
        c,
        `Please wait ${Math.ceil(issued.retryAfterMs / 1000)} seconds before requesting another code`,
        STATUS_CODES.TOO_MANY_REQUESTS,
        { code: "OTP_COOLDOWN" }
      );
    }
  } catch (error) {
    return otpEmailErrorResponse(c, error);
  }

  return ApiResponse.ok(c, "Verification code sent", { email });
});

authRoutes.post("/verify-email", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = VerifyEmailSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Enter the 6-digit code sent to your email",
      parsed.error.issues
    );
  }

  const secret = c.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    return ApiResponse.Error(c, "Authentication is not configured");
  }

  const { email, code } = parsed.data;
  const db = c.get("db");
  const [user] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name,
      last_name: usersTable.last_name,
      age: usersTable.age,
      email: usersTable.email,
      role: usersTable.role,
      email_verified_at: usersTable.email_verified_at
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!user) {
    return ApiResponse.badRequest(c, "Incorrect verification code.");
  }
  if (user.email_verified_at != null) {
    return ApiResponse.conflict(
      c,
      "Email is already verified. You can sign in."
    );
  }

  const verified = await verifyEmailOtp({
    db,
    env: c.env,
    email,
    purpose: "signup",
    code
  });
  if (!verified.ok) {
    return ApiResponse.badRequest(
      c,
      otpFailureMessage(verified),
      { code: verified.reason.toUpperCase() }
    );
  }

  await db
    .update(usersTable)
    .set({ email_verified_at: Date.now() })
    .where(eq(usersTable.id, user.id));
  await deleteEmailOtp(db, email, "signup");

  return ApiResponse.ok(
    c,
    "Email verified",
    await createSessionPayload(db, user, secret)
  );
});

authRoutes.post("/password/forgot", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Enter a valid email address",
      parsed.error.issues
    );
  }

  const { email } = parsed.data;
  const db = c.get("db");
  const [user] = await db
    .select({
      id: usersTable.id,
      first_name: usersTable.first_name
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (user) {
    try {
      // Cooldowns and delivery failures intentionally produce the same generic
      // response as an unknown email so this endpoint cannot enumerate users.
      await issueEmailOtp({
        db,
        env: c.env,
        email,
        purpose: "password_reset",
        recipientName: user.first_name
      });
    } catch (error) {
      console.error("Failed to send password reset OTP", error);
    }
  }

  return ApiResponse.ok(
    c,
    "If an account exists for this email, we've sent a reset code",
    { email }
  );
});

authRoutes.post("/password/reset", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = ResetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return ApiResponse.unprocessable(
      c,
      "Enter the 6-digit reset code and a password with at least 8 characters",
      parsed.error.issues
    );
  }

  const { email, code, newPassword } = parsed.data;
  const db = c.get("db");
  const [user] = await db
    .select({
      id: usersTable.id,
      email_verified_at: usersTable.email_verified_at
    })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!user) {
    return ApiResponse.badRequest(c, "Incorrect or expired reset code.");
  }

  const verified = await verifyEmailOtp({
    db,
    env: c.env,
    email,
    purpose: "password_reset",
    code
  });
  if (!verified.ok) {
    return ApiResponse.badRequest(
      c,
      otpFailureMessage(verified),
      { code: verified.reason.toUpperCase() }
    );
  }

  const passwordHash = await hashPassword(newPassword);
  await db
    .update(usersTable)
    .set({
      password_hash: passwordHash,
      ...(user.email_verified_at == null
        ? { email_verified_at: Date.now() }
        : {})
    })
    .where(eq(usersTable.id, user.id));
  await deleteEmailOtp(db, email, "password_reset");
  if (user.email_verified_at == null) {
    await deleteEmailOtp(db, email, "signup");
  }

  return ApiResponse.ok(
    c,
    "Password updated. You can sign in with your new password."
  );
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
          password_hash: usersTable.password_hash,
          email_verified_at: usersTable.email_verified_at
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
          email_verified_at: usersTable.email_verified_at
        })
        .from(usersTable)
        .innerJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
        .where(eq(usernamesTable.username, identifier.replace(/^@/, "").toLowerCase()))
        .limit(1);

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return ApiResponse.unauthorized(c, "Incorrect email, username, or password");
  }

  if (user.email_verified_at == null) {
    return ApiResponse.Error(
      c,
      "Please verify your email before signing in",
      STATUS_CODES.FORBIDDEN,
      { code: "EMAIL_NOT_VERIFIED" }
    );
  }

  return ApiResponse.ok(
    c,
    "Signed in",
    await createSessionPayload(db, user, secret)
  );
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

  return ApiResponse.ok(
    c,
    "Session refreshed",
    await createSessionPayload(db, user, secret)
  );
});

async function loadUserPayload(db: AppDb, userId: string) {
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

  if (!user) return null;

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

  return {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    age: user.age,
    email: user.email,
    role: user.role,
    username: username?.username ?? null,
    ...profileFields(safeProfile)
  };
}

authRoutes.get("/me", requireAuth, async (c) => {
  const payload = await loadUserPayload(c.get("db"), c.get("userId"));
  if (!payload) {
    return ApiResponse.unauthorized(c, "Account not found");
  }
  return ApiResponse.ok(c, "User retrieved", payload);
});

/**
 * Update the signed-in user's editable profile fields in one request.
 * Accepts firstName, lastName, age, username and bio.
 */
authRoutes.patch("/me", requireAuth, async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ApiResponse.unprocessable(c, "Invalid profile update");
  }

  const input = body as Record<string, unknown>;
  const userUpdates: {
    first_name?: string;
    last_name?: string;
    age?: number;
  } = {};
  const profileUpdates: { bio?: string | null } = {};
  let nextUsername: string | undefined;

  if ("firstName" in input) {
    if (typeof input.firstName !== "string") {
      return ApiResponse.unprocessable(c, "First name must be text");
    }
    const firstName = input.firstName.trim();
    if (!firstName || firstName.length > 80) {
      return ApiResponse.unprocessable(c, "First name must be 1-80 characters");
    }
    userUpdates.first_name = firstName;
  }

  if ("lastName" in input) {
    if (typeof input.lastName !== "string") {
      return ApiResponse.unprocessable(c, "Last name must be text");
    }
    const lastName = input.lastName.trim();
    if (!lastName || lastName.length > 80) {
      return ApiResponse.unprocessable(c, "Last name must be 1-80 characters");
    }
    userUpdates.last_name = lastName;
  }

  if ("age" in input) {
    if (
      typeof input.age !== "number" ||
      !Number.isInteger(input.age) ||
      input.age < 13 ||
      input.age > 120
    ) {
      return ApiResponse.unprocessable(c, "Age must be between 13 and 120");
    }
    userUpdates.age = input.age;
  }

  if ("username" in input) {
    const parsed = UsernameSchema.safeParse(input.username);
    if (!parsed.success) {
      return ApiResponse.unprocessable(c, "Invalid username", parsed.error.issues);
    }
    nextUsername = parsed.data;
  }

  if ("bio" in input) {
    if (input.bio !== null && typeof input.bio !== "string") {
      return ApiResponse.unprocessable(c, "Bio must be text");
    }
    const bio = typeof input.bio === "string" ? input.bio.trim() : "";
    if (bio.length > 160) {
      return ApiResponse.unprocessable(c, "Bio must be 160 characters or fewer");
    }
    profileUpdates.bio = bio || null;
  }

  if (
    Object.keys(userUpdates).length === 0 &&
    Object.keys(profileUpdates).length === 0 &&
    nextUsername === undefined
  ) {
    return ApiResponse.unprocessable(c, "No profile changes supplied");
  }

  const db = c.get("db");
  const userId = c.get("userId");

  if (nextUsername !== undefined) {
    const [current] = await db
      .select({ username: usernamesTable.username })
      .from(usernamesTable)
      .where(eq(usernamesTable.user_id, userId))
      .limit(1);

    if (current?.username !== nextUsername) {
      const [taken] = await db
        .select({ user_id: usernamesTable.user_id })
        .from(usernamesTable)
        .where(eq(usernamesTable.username, nextUsername))
        .limit(1);

      if (taken && taken.user_id !== userId) {
        return ApiResponse.conflict(c, "Username is already taken");
      }

      const now = Date.now();
      try {
        if (current) {
          await db
            .update(usernamesTable)
            .set({
              username: nextUsername,
              updated_at: now,
              update_count: sql`${usernamesTable.update_count} + 1`
            })
            .where(eq(usernamesTable.user_id, userId));
        } else {
          await db.insert(usernamesTable).values({
            username: nextUsername,
            user_id: userId,
            created_at: now,
            updated_at: now,
            update_count: 0
          });
        }
      } catch (error) {
        if (isUsernameUniqueViolation(error)) {
          return ApiResponse.conflict(c, "Username is already taken");
        }
        throw error;
      }
    }
  }

  if (Object.keys(userUpdates).length > 0) {
    await db
      .update(usersTable)
      .set(userUpdates)
      .where(eq(usersTable.id, userId));
  }

  if ("bio" in profileUpdates) {
    const [existing] = await db
      .select({ id: profilesTable.id })
      .from(profilesTable)
      .where(eq(profilesTable.user_id, userId))
      .limit(1);

    if (existing) {
      await db
        .update(profilesTable)
        .set({ bio: profileUpdates.bio ?? null })
        .where(eq(profilesTable.user_id, userId));
    } else {
      await db.insert(profilesTable).values({
        id: crypto.randomUUID(),
        user_id: userId,
        bio: profileUpdates.bio ?? null,
        status: "free",
        created_at: Date.now()
      });
    }
  }

  const payload = await loadUserPayload(db, userId);
  if (!payload) {
    return ApiResponse.unauthorized(c, "Account not found");
  }
  return ApiResponse.ok(c, "Profile updated", payload);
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

function isUsernameUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed:\s*usernames\.(username|user_id)/i.test(message);
}
