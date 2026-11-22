import type { AppDb } from "./db";
import type { ChatRoom } from "./durable-objects/chat-room";

// Worker secrets are not part of the generated CloudflareBindings type until
// `wrangler types` sees them, so add the ones the API reads here.
export type AppBindings = CloudflareBindings & {
  JWT_ACCESS_SECRET: string;
  CHAT_ROOMS: DurableObjectNamespace<ChatRoom>;
};

export type AppEnv = {
  Bindings: AppBindings;
  Variables: {
    db: AppDb;
    userId: string;
  };
};
