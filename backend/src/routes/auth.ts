import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { hashPassword } from "../helpers/auth.helpers";
import { usersTable } from "../db/schema";
import type { AppEnv } from "../types";
import { ApiResponse } from "../utils/api-response";
import { RegisterSchema } from "../validators/auth";

export const authRoutes = new Hono<AppEnv>();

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

function isEmailUniqueViolation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /UNIQUE constraint failed:\s*users\.email/i.test(message);
}
