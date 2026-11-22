import { z } from "zod";

/**
 * Usernames are stored lowercase so SQLite's case-sensitive primary key still
 * provides case-insensitive uniqueness.
 *
 * Rules: 3-30 chars, starts with a letter, ends alphanumeric, and may contain
 * single underscores between characters.
 */
const USERNAME_PATTERN = /^(?!.*__)[a-z][a-z0-9_]{1,28}[a-z0-9]$/;

// Keep obvious impersonation handles out of the namespace.
export const RESERVED_USERNAMES = new Set([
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
  "team"
]);

export const UsernameSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be at most 30 characters")
    .regex(
      USERNAME_PATTERN,
      "Use 3-30 lowercase letters, numbers, or single underscores; start with a letter and end with a letter or number"
    )
    .refine(
      (value) => !RESERVED_USERNAMES.has(value),
      "This username is reserved"
    )
);

export const SetUsernameSchema = z.object({
  username: UsernameSchema
});

export type SetUsernameInput = z.infer<typeof SetUsernameSchema>;
