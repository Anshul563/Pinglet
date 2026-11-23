import { Hono } from "hono";
import { createDb } from "./db";
import { authRoutes } from "./routes/auth";
import { chatRoutes } from "./routes/chats";
import { usernameRoutes } from "./routes/usernames";
import { notificationRoutes } from "./routes/notifications";
import type { AppEnv } from "./types";
import { ApiResponse } from "./utils/api-response";

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  c.set("db", createDb(c.env.DB));
  await next();
});

app.get("/message", (c) => {
  return c.text("Hello Hono!");
});

app.route("/api/usernames", usernameRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/chats", chatRoutes);
app.route("/api/notifications", notificationRoutes);

app.notFound((c) => ApiResponse.notFound(c, "Route not found"));

app.onError((error, c) => {
  console.error(error);
  return ApiResponse.Error(c, "Internal server error");
});

export default app;
export { ChatRoom } from "./durable-objects/chat-room";
