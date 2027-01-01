import { and, eq } from "drizzle-orm";
import type { AppDb } from "../db";
import { emailOtpsTable } from "../db/schema";
import type { AppEnv } from "../types";
import { getBrevoEmailConfig } from "../lib/brevo";
import { sendAuthOtpEmail, type AuthOtpPurpose } from "./auth-email";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export type EmailOtpPurpose = AuthOtpPurpose;

export type IssueEmailOtpResult =
  | { sent: true }
  | { sent: false; reason: "cooldown"; retryAfterMs: number };

export type VerifyEmailOtpResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "expired" | "too_many_attempts" };

/** Generate a cryptographically random 6-digit code, preserving leading zeros. */
export function generateOtpCode(): string {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return String(value[0]! % 1_000_000).padStart(6, "0");
}

async function hashOtpCode(
  secret: string,
  email: string,
  purpose: EmailOtpPurpose,
  code: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${purpose}:${email}:${code}`)
  );
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function requireOtpSecret(env: AppEnv["Bindings"]): string {
  const secret = env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Authentication is not configured");
  }
  return secret;
}

export async function deleteEmailOtp(
  db: AppDb,
  email: string,
  purpose: EmailOtpPurpose
): Promise<void> {
  await db
    .delete(emailOtpsTable)
    .where(
      and(
        eq(emailOtpsTable.email, email),
        eq(emailOtpsTable.purpose, purpose)
      )
    );
}

/**
 * Create and email a fresh OTP. Previous codes for the same email and purpose
 * are replaced so only the newest code can be used. Requests within the
 * cooldown window return `{ sent: false, reason: "cooldown" }`.
 */
export async function issueEmailOtp({
  db,
  env,
  email,
  purpose,
  recipientName
}: {
  db: AppDb;
  env: AppEnv["Bindings"];
  email: string;
  purpose: EmailOtpPurpose;
  recipientName?: string | null;
}): Promise<IssueEmailOtpResult> {
  const now = Date.now();
  const secret = requireOtpSecret(env);
  const config = getBrevoEmailConfig(env);

  const [existing] = await db
    .select({ created_at: emailOtpsTable.created_at })
    .from(emailOtpsTable)
    .where(
      and(
        eq(emailOtpsTable.email, email),
        eq(emailOtpsTable.purpose, purpose)
      )
    )
    .limit(1);

  if (existing && now - existing.created_at < OTP_RESEND_COOLDOWN_MS) {
    return {
      sent: false,
      reason: "cooldown",
      retryAfterMs: OTP_RESEND_COOLDOWN_MS - (now - existing.created_at)
    };
  }

  const code = generateOtpCode();
  const codeHash = await hashOtpCode(secret, email, purpose, code);
  const expiresAt = now + OTP_TTL_MS;

  await db
    .insert(emailOtpsTable)
    .values({
      email,
      purpose,
      code_hash: codeHash,
      expires_at: expiresAt,
      attempts: 0,
      created_at: now
    })
    .onConflictDoUpdate({
      target: [emailOtpsTable.email, emailOtpsTable.purpose],
      set: {
        code_hash: codeHash,
        expires_at: expiresAt,
        attempts: 0,
        created_at: now
      }
    });

  try {
    await sendAuthOtpEmail({
      config,
      recipientEmail: email,
      recipientName,
      code,
      purpose,
      expiresInMinutes: Math.round(OTP_TTL_MS / 60_000)
    });
  } catch (error) {
    // Drop the stored code so a failed send does not block an immediate retry.
    await db
      .delete(emailOtpsTable)
      .where(
        and(
          eq(emailOtpsTable.email, email),
          eq(emailOtpsTable.purpose, purpose),
          eq(emailOtpsTable.code_hash, codeHash)
        )
      );
    throw error;
  }

  return { sent: true };
}

/**
 * Check a submitted OTP and track failed attempts. On success the caller must
 * call `deleteEmailOtp` after applying its account change.
 */
export async function verifyEmailOtp({
  db,
  env,
  email,
  purpose,
  code
}: {
  db: AppDb;
  env: AppEnv["Bindings"];
  email: string;
  purpose: EmailOtpPurpose;
  code: string;
}): Promise<VerifyEmailOtpResult> {
  const now = Date.now();
  const secret = requireOtpSecret(env);

  const [row] = await db
    .select()
    .from(emailOtpsTable)
    .where(
      and(
        eq(emailOtpsTable.email, email),
        eq(emailOtpsTable.purpose, purpose)
      )
    )
    .limit(1);

  if (!row) {
    return { ok: false, reason: "invalid" };
  }

  if (row.expires_at <= now) {
    await deleteEmailOtp(db, email, purpose);
    return { ok: false, reason: "expired" };
  }

  if (row.attempts >= OTP_MAX_ATTEMPTS) {
    await deleteEmailOtp(db, email, purpose);
    return { ok: false, reason: "too_many_attempts" };
  }

  const submittedHash = await hashOtpCode(secret, email, purpose, code);
  if (!timingSafeEqual(row.code_hash, submittedHash)) {
    const nextAttempts = row.attempts + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      await deleteEmailOtp(db, email, purpose);
      return { ok: false, reason: "too_many_attempts" };
    }
    await db
      .update(emailOtpsTable)
      .set({ attempts: nextAttempts })
      .where(
        and(
          eq(emailOtpsTable.email, email),
          eq(emailOtpsTable.purpose, purpose)
        )
      );
    return { ok: false, reason: "invalid" };
  }

  return { ok: true };
}
