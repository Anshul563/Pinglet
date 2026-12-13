import { asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  profilesTable,
  usersTable,
  usernamesTable
} from "../../db/schema";
import { requireAuth } from "../../middleware/auth";
import type { AppEnv } from "../../types";
import { ApiResponse } from "../../utils/api-response";

export const adminUserRoutes = new Hono<AppEnv>();

adminUserRoutes.use("*", requireAuth, async (c, next) => {
  const [user] = await c.get("db")
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, c.get("userId")))
    .limit(1);

  if (!user || user.role !== "admin") {
    return ApiResponse.forbidden(c, "Admin access required");
  }

  await next();
});

adminUserRoutes.get("/", async (c) => {
  const query = c.req.query("q")?.trim().toLowerCase() ?? "";
  if (query.length > 100) {
    return ApiResponse.unprocessable(c, "Search query must be 100 characters or fewer");
  }

  const matchingUsers = query
    ? sql`instr(lower(${usersTable.email}), ${query}) > 0
        OR instr(lower(${usersTable.first_name}), ${query}) > 0
        OR instr(lower(${usersTable.last_name}), ${query}) > 0
        OR instr(lower(coalesce(${usernamesTable.username}, '')), ${query}) > 0`
    : undefined;

  const users = await c.get("db")
    .select({
      id: usersTable.id,
      username: usernamesTable.username,
      firstName: usersTable.first_name,
      lastName: usersTable.last_name,
      email: usersTable.email,
      role: usersTable.role,
      avatarKey: sql<string | null>`(
        SELECT ${profilesTable.avatar_key}
        FROM ${profilesTable}
        WHERE ${profilesTable.user_id} = ${usersTable.id}
        LIMIT 1
      )`
    })
    .from(usersTable)
    .leftJoin(usernamesTable, eq(usernamesTable.user_id, usersTable.id))
    .where(matchingUsers)
    .orderBy(asc(usersTable.email))
    .limit(100);

  return ApiResponse.ok(c, "Users retrieved", users);
});
