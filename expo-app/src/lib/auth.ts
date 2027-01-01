import { apiRequest } from "@/lib/api";

export interface OtpActionResult {
  ok: boolean;
  statusCode: number;
  code?: string;
  message: string;
}

function errorCode(errors: unknown): string | undefined {
  if (!errors || typeof errors !== "object") return undefined;
  const code = (errors as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

export async function resendVerificationEmail(email: string): Promise<OtpActionResult> {
  const result = await apiRequest(
    "POST",
    "/api/auth/verify-email/resend",
    { email },
    { authenticated: false }
  );
  return {
    ok: !!result.success,
    statusCode: result.statusCode,
    code: errorCode(result.errors),
    message:
      result.message ||
      (result.success ? "Verification code sent" : "Could not send verification code"),
  };
}

export async function requestPasswordReset(email: string): Promise<OtpActionResult> {
  const result = await apiRequest(
    "POST",
    "/api/auth/password/forgot",
    { email },
    { authenticated: false }
  );
  return {
    ok: !!result.success,
    statusCode: result.statusCode,
    code: errorCode(result.errors),
    message:
      result.message ||
      (result.success ? "Reset code sent" : "Could not send reset code"),
  };
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<OtpActionResult> {
  const result = await apiRequest(
    "POST",
    "/api/auth/password/reset",
    { email, code, newPassword },
    { authenticated: false }
  );
  return {
    ok: !!result.success,
    statusCode: result.statusCode,
    code: errorCode(result.errors),
    message:
      result.message ||
      (result.success ? "Password updated" : "Could not reset password"),
  };
}
