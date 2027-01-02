import { apiRequest } from "@/lib/api";

/**
 * Mirrors backend/src/validators/username.ts. Usernames are stored lowercase,
 * 3-30 chars, start with a letter, end alphanumeric, and only use single
 * underscores between characters.
 */
const USERNAME_PATTERN = /^(?!.*__)[a-z][a-z0-9_]{1,28}[a-z0-9]$/;

const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "help",
  "me",
  "moderator",
  "official",
  "pinglet",
  "root",
  "support",
  "system",
  "team",
]);

export const USERNAME_HINT =
  "3-30 lowercase letters, numbers, or single underscores.";

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase().replace(/^@+/, "");
}

export function validateUsername(value: string): string | null {
  const username = normalizeUsername(value);
  if (!username) return "Enter a username.";
  if (username.length < 3) return "Username must be at least 3 characters.";
  if (username.length > 30) return "Username must be at most 30 characters.";
  if (RESERVED_USERNAMES.has(username)) return "This username is reserved.";
  if (!USERNAME_PATTERN.test(username)) {
    return "Use 3-30 lowercase letters, numbers, or single underscores; start with a letter and end with a letter or number.";
  }
  return null;
}

export interface UsernameAvailability {
  valid: boolean;
  username?: string;
  available?: boolean;
  message?: string;
}

export async function checkUsernameAvailability(
  value: string
): Promise<UsernameAvailability> {
  const username = normalizeUsername(value);
  const validationError = validateUsername(username);
  if (validationError) {
    return { valid: false, message: validationError };
  }

  const result = await apiRequest<{ username: string; available: boolean }>(
    "GET",
    `/api/usernames/check?username=${encodeURIComponent(username)}`,
    undefined,
    { authenticated: false }
  );

  if (!result.success || !result.data) {
    return {
      valid: false,
      message: result.message || "Could not check username availability.",
    };
  }

  return {
    valid: true,
    username: result.data.username,
    available: Boolean(result.data.available),
  };
}
