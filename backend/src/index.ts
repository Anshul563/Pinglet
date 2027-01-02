import { Hono } from "hono";
import { cors } from "hono/cors";
import { createDb } from "./db";
import { authRoutes } from "./routes/auth";
import { ablyRoutes } from "./routes/ably";
import { chatRoutes } from "./routes/chats";
import { usernameRoutes } from "./routes/usernames";
import { userRoutes } from "./routes/users";
import { friendRoutes } from "./routes/friends";
import { notificationRoutes } from "./routes/notifications";
import { presenceRoutes } from "./routes/presence";
import { avatarRoutes } from "./routes/avatars";
import { adminRoutes } from "./routes/admin/notifications";
import { themeRoutes } from "./routes/themes";
import { adminThemeRoutes } from "./routes/admin/themes";
import { appReleaseRoutes } from "./routes/app-releases";
import { adminAppReleaseRoutes } from "./routes/admin/app-releases";
import { adminUserRoutes } from "./routes/admin/users";
import { adminDashboardRoutes } from "./routes/admin/dashboard";
import { pingRoutes } from "./routes/pings";
import type { AppEnv } from "./types";
import { ApiResponse } from "./utils/api-response";
import { cleanupExpiredPings } from "./services/ping-cleanup";
import { cleanupChatImages } from "./services/chat-image-cleanup";

const app = new Hono<AppEnv>();

app.use("*", cors({
  origin: (origin) => {
    if (!origin) return origin;
    if (
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:") ||
      origin === "https://admin.anshulshakya18168.workers.dev" ||
      origin === "https://pingletadmin.vercel.app"
    ) {
      return origin;
    }
    return "";
  },
  allowHeaders: [
    "Content-Type",
    "Authorization",
    "X-Content-SHA256",
    "If-None-Match",
    "Range"
  ],
  allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  exposeHeaders: [
    "Content-Length",
    "Content-Range",
    "Accept-Ranges",
    "ETag"
  ],
  maxAge: 600,
  credentials: true,
}));

app.use("*", async (c, next) => {
  c.set("db", createDb(c.env.DB));
  await next();
});

app.get("/message", (c) => {
  return c.text("Hello Hono!");
});

app.route("/api/usernames", usernameRoutes);
app.route("/api/users", userRoutes);
app.route("/api/friends", friendRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/ably", ablyRoutes);
app.route("/api/chats", chatRoutes);
app.route("/api/pings", pingRoutes);
app.route("/api/presence", presenceRoutes);
app.route("/api/notifications", notificationRoutes);
app.route("/api/avatars", avatarRoutes);
app.route("/api/admin/notifications", adminRoutes);
app.route("/api/admin/users", adminUserRoutes);
app.route("/api/admin/dashboard", adminDashboardRoutes);
app.route("/api", themeRoutes);
app.route("/api/admin/themes", adminThemeRoutes);
app.route("/app", appReleaseRoutes);
app.route("/api/admin/app/releases", adminAppReleaseRoutes);

app.notFound((c) => ApiResponse.notFound(c, "Route not found"));

app.onError((error, c) => {
  console.error(error);
  return ApiResponse.Error(c, "Internal server error");
});

const worker = {
  fetch: (
    request: Request,
    env: AppEnv["Bindings"],
    executionCtx: ExecutionContext
  ) => app.fetch(request, env, executionCtx),
  scheduled(
    _controller: ScheduledController,
    env: AppEnv["Bindings"],
    executionCtx: ExecutionContext
  ) {
    executionCtx.waitUntil(
      Promise.all([
        cleanupExpiredPings(env),
        cleanupChatImages(env),
      ])
        .then(([pings, images]) => {
          console.log("Scheduled cleanup completed", { pings, images });
        })
        .catch((error: unknown) => {
          console.error("Scheduled cleanup failed", error);
          throw error;
        })
    );
  }
};

export default worker;
export { ChatRoom } from "./durable-objects/chat-room";
export { ThemeBroadcaster } from "./durable-objects/theme-broadcaster";
