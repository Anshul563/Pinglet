import type { AppDb } from "./db";
import type { ChatRoom } from "./durable-objects/chat-room";
import type { ThemeBroadcaster } from "./durable-objects/theme-broadcaster";

// Worker secrets are not part of the generated CloudflareBindings type until
// `wrangler types` sees them, so add the ones the API reads here.
export type AppBindings = CloudflareBindings & {
  JWT_ACCESS_SECRET: string;
  CHAT_ROOMS: DurableObjectNamespace<ChatRoom>;
  THEME_BROADCASTER: DurableObjectNamespace<ThemeBroadcaster>;
  AVATARS: R2Bucket;
  APP_RELEASES: R2Bucket;
  CHAT_IMAGES: R2Bucket;
  PINGS: R2Bucket;
  UPSTASH_REDIS_REST_URL: string;
  UPSTASH_REDIS_REST_TOKEN: string;
  QSTASH_URL: string;
  QSTASH_TOKEN: string;
  // Public URL QStash calls back to deliver notifications (no trailing slash).
  QSTASH_CALLBACK_URL: string;
  // QStash signing key names (sig_...), used to verify callback signatures.
  QSTASH_CURRENT_SIGNING_KEY: string;
  QSTASH_NEXT_SIGNING_KEY: string;
  // Firebase service-account credentials are configured as Worker secrets.
  FCM_SERVICE_ACCOUNT_KEY?: string;
  FCM_PROJECT_ID?: string;
  // Optional: enables Ably realtime fan-out. Format is `<keyName>:<keySecret>`.
  ABLY_API_KEY?: string;
  // Brevo transactional email delivery for notification emails.
  BREVO_API_KEY?: string;
  // Verified Brevo sender address/name. Falls back to EMAIL_FROM when present.
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  EMAIL_FROM?: string;
};

export type AppEnv = {
  Bindings: AppBindings;
  Variables: {
    db: AppDb;
    userId: string;
  };
};
