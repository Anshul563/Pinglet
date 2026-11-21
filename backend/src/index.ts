import { Hono } from "hono";
import { createDb, type AppDb } from "./db";

const app = new Hono<{
  Bindings: CloudflareBindings;
  Variables: { db: AppDb };
}>();

app.use("*", async (c, next) => {
  c.set("db", createDb(c.env.DB));
  await next();
});

app.get("/message", (c) => {
  return c.text("Hello Hono!");
});

export default app;
