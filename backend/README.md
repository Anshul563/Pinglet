```txt
npm install
npm run dev
```

```txt
npm run deploy
```

[For generating/synchronizing types based on your Worker configuration run](https://developers.cloudflare.com/workers/wrangler/commands/#types):

```txt
npm run cf-typegen
```

Pass the `CloudflareBindings` as generics when instantiating `Hono`:

```ts
// src/index.ts
const app = new Hono<{ Bindings: CloudflareBindings }>()
```

## Drizzle ORM and D1

The `DB` binding is configured in `wrangler.jsonc`; `src/db/schema.ts` contains
the Drizzle schema, and `src/db/index.ts` creates a typed Drizzle client for
Hono requests.

Generate a migration after changing the schema, then apply it to local D1:

```sh
pnpm db:generate
pnpm db:migrate:local
```

To create the remote D1 database and add its ID to `wrangler.jsonc`, authenticate
with Wrangler and run:

```sh
pnpm exec wrangler d1 create pinglet-db --update-config
pnpm db:migrate:remote
```

To use `pnpm db:push` instead of migrations, copy `.env.example` to `.env` and
fill in the Cloudflare account ID, D1 database ID, and an API token with D1
access. Prefer generated migrations for production changes.

## Username API

Copy `.dev.vars.example` to `.dev.vars` and set `JWT_ACCESS_SECRET` before
`pnpm dev`. It must be the same secret the auth service uses to sign access
tokens (HS256, `_id` claim, optional `exp`).

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/usernames/check?username=alice` | No | Availability check for the picker |
| `GET` | `/api/usernames/search?q=ali` | Yes | Search usernames (minimum 3 characters; private users require mutual friendship) |
| `GET` | `/api/usernames/me` | Bearer | Read the caller's username |
| `PUT` | `/api/usernames/me` | Bearer | Claim the first username or rename |

`PUT /api/usernames/me` accepts `{ "username": "alice" }`. Usernames are
trimmed and lowercased before validation and storage: 3–30 characters, start
with a letter, end with a letter or number, single underscores only, and no
reserved names (`admin`, `support`, `pinglet`, …). Claims return `201`; renames
return `200` and bump `update_count`; a handle owned by someone else returns
`409`.

All responses use the envelope in `src/utils/api-response.ts`:

```json
{
  "success": true,
  "message": "Username is available",
  "statusCode": 200,
  "data": { "username": "alice", "available": true }
}
```

The `usernames` table has `username` as its primary key and a unique `user_id`,
so the database itself prevents duplicate handles and gives each account at most
one row. A `usernames_format_check` constraint also rejects direct SQL writes
that are not lowercase or not 3–30 characters.

## Auth API

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | No | Create an unverified account and email an OTP |
| `POST` | `/api/auth/verify-email` | No | Confirm the signup OTP and start a session |
| `POST` | `/api/auth/verify-email/resend` | No | Send a fresh signup OTP |
| `POST` | `/api/auth/login` | No | Sign in with email or username |
| `POST` | `/api/auth/password/forgot` | No | Request a password-reset OTP |
| `POST` | `/api/auth/password/reset` | No | Confirm the reset OTP and set a new password |
| `POST` | `/api/auth/refresh` | No | Validate a refresh token and return the current profile |

`POST /api/auth/register` accepts:

```json
{
  "firstName": "Alex",
  "lastName": "Morgan",
  "age": 20,
  "email": "alex@example.com",
  "password": "a-strong-password"
}
```

Names are trimmed and limited to 80 characters, age must be 13–120, email is
trimmed and lowercased, and passwords must be 8–128 characters. Success
returns `201` and emails a six-digit verification code through Brevo; the
account cannot sign in until `POST /api/auth/verify-email` consumes that code
with `{ "email": "...", "code": "123456" }`. Verification returns the same
token/profile payload as login. Invalid input returns `422`; a duplicate email
returns `409`.

`POST /api/auth/verify-email/resend` accepts `{ "email": "..." }` and is
rate-limited to one code per minute per address. `POST /api/auth/password/forgot`
also accepts `{ "email": "..." }`; it always returns the same generic `200`
response so it cannot be used to discover which emails have accounts.
`POST /api/auth/password/reset` accepts `{ "email", "code", "newPassword" }`
and updates the password so the user can sign in with it. OTPs are stored as
HMAC hashes, expire after 10 minutes, allow five attempts, and are replaced
when a new code is requested.

`POST /api/auth/login` accepts `identifier` (email or username) and
`password`. Successful login returns a 15-minute access token, a 7-day refresh
token, and the user's public profile. Incorrect credentials return `401` with
a generic message; unverified accounts return `403` with code
`EMAIL_NOT_VERIFIED`. `POST /api/auth/refresh` accepts `{ "refreshToken": "..." }`
and returns a renewed token pair and the current public profile if the token is valid. Both tokens are
signed with the Worker `JWT_ACCESS_SECRET`; configure this secret before
deploying. Use a random value of at least 32 characters and configure it with
`wrangler secret put JWT_ACCESS_SECRET`. OTP delivery requires `BREVO_API_KEY`,
`BREVO_SENDER_EMAIL`, and `BREVO_SENDER_NAME` (or the default sender vars in
`wrangler.jsonc`).

Apply the checked-in Drizzle migrations to the target D1 database before using
these APIs. Existing accounts are marked email-verified by the email OTP
migration so they can keep signing in.

## Real-time chat API

Chat endpoints require `Authorization: Bearer <access-token>`. Apply the
checked-in chat D1 migration before using the endpoints. Direct chats are created
by username; blocked users cannot start, list, read, or connect to a chat.
Starting a chat with a private account requires a mutual friendship.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/chats` | List the caller's direct chats |
| `POST` | `/api/chats/direct` | Find or create a direct chat |
| `POST` | `/api/chats/:conversationId/read` | Clear the caller's unread counter |
| `POST` | `/api/chats/:conversationId/mute` | Mute or unmute message notifications |
| `GET` | `/api/chats/:conversationId/messages?limit=50&before=...` | Read message history |
| `POST` | `/api/chats/:conversationId/messages` | Send a message (stored, then fanned out over Ably) |
| `GET` | `/api/chats/:conversationId/ws` | Upgrade to a real-time WebSocket |
| `GET` | `/api/ably/token?conversationId=...` | Issue a conversation-scoped Ably JWT |

`GET /api/chats` returns each conversation with `lastMessage`,
`lastMessageAt`, `lastMessageSenderId`, and the caller's `unreadCount`. These
are mirrored into D1 when a message is stored so the chat list renders in one
query. `POST /api/chats/:conversationId/read` resets the caller's unread count
for that conversation. `POST /api/chats/:conversationId/mute` accepts
`{ "muted": true }` or `{ "muted": false }`; muting is per participant and
suppresses message notification delivery without changing chat unread counts.

`POST /api/chats/:conversationId/messages` accepts
`{ "clientMessageId": "...", "text": "..." }`. The Durable Object persists and
deduplicates the message, broadcasts it to any connected WebSocket clients,
creates recipient notifications, and publishes it to Ably. It returns the
stored message (`201`, or `200` for a retry that matched an existing
`clientMessageId`).

`POST /api/chats/direct` accepts `{ "username": "alice" }` and returns the
conversation ID and participant. History pages contain up to 100 messages,
ordered oldest-to-newest. Pass the returned `nextCursor` as the `before`
query parameter to read an older page.

Connect to `/api/chats/:conversationId/ws` with the access token in the
`Authorization` header. Send each message as JSON with a unique, client-
generated ID so retries are idempotent:

```json
{
  "type": "message",
  "clientMessageId": "client-generated-id",
  "text": "Hey!"
}
```

The server broadcasts `{ "type": "message", "message": { ... } }` to every
connected participant. Message text is limited to 4,000 characters. Clients
can send `{ "type": "typing", "isTyping": true }` (or `false`) for ephemeral
typing updates. On connection, the server sends
`{ "type": "presence", "onlineUserIds": ["..."] }`; other clients receive
`{ "type": "presence", "userId": "...", "status": "online" }` and the
corresponding `"offline"` event when the user's last connection closes. A
typing event is also cleared when the sender goes offline. Invalid payloads
receive `{ "type": "error", "code": "...", "message": "..." }`.

A Durable Object with SQLite-backed message history is assigned to each
conversation; hibernatable WebSockets keep inactive rooms inexpensive. Deploy
the D1 migration and Worker Durable Object migration together before enabling
this API in production.

### Ably realtime fan-out

New clients receive messages over [Ably](https://ably.com/docs/pub-sub) while
the Durable Object remains the source of truth. Sending always goes through the
HTTP endpoint above, so a message is persisted even when Ably is unreachable.

1. Create an Ably app and API key with `publish`, `subscribe`, `presence`, and
   `history` capabilities.
2. Store the full key (`<keyName>:<keySecret>`) as a Worker secret:
   `pnpm exec wrangler secret put ABLY_API_KEY`. Add it to `.dev.vars` for local
   development.
3. Deploy the Worker. Clients fall back to the legacy WebSocket automatically
   when the key is not configured, so old app builds keep working.

The Worker issues an HS256 JWT from `/api/ably/token` after the usual chat
participant and block checks. Each token is scoped to one conversation and one
`clientId` (the user id), so a device cannot subscribe to chats it is not part
of. The API key never leaves the Worker.

| Channel | Server | Client |
| --- | --- | --- |
| `chat:<conversationId>` | publish | subscribe |
| `chat:<conversationId>:typing` | — | publish + subscribe |

Message events use the name `message` and carry the same object returned by the
messages API; typing events use the name `typing` with
`{ "userId": "...", "isTyping": true }`. The legacy WebSocket path bridges its
typing events to Ably so mixed old/new clients still see the indicator.

## Push notifications

External notification delivery requires QStash and Firebase Cloud Messaging
configuration. Set `QSTASH_URL`, `QSTASH_TOKEN`,
`QSTASH_CURRENT_SIGNING_KEY`, and `QSTASH_NEXT_SIGNING_KEY`, along with
`FCM_SERVICE_ACCOUNT_KEY` (the Firebase service-account JSON with FCM send
permission) and `FCM_PROJECT_ID`. `QSTASH_CALLBACK_URL` must be the public
Worker origin, for example `https://backend.example.workers.dev`; the Worker
adds `/api/notifications/qstash/deliver` when publishing delivery jobs. Put
local values in `.dev.vars` and configure production values as Worker variables
or secrets.

The Android app registers its FCM token after sign-in and whenever Firebase
refreshes it. Android 13 and later also require the user to grant notification
permission before notifications can appear in the device panel.

## Email notifications (Brevo)

Notification email is sent with the [Brevo](https://www.brevo.com/)
transactional email API (`POST https://api.brevo.com/v3/smtp/email`).

1. Create a Brevo API key under **SMTP & API → API keys** and verify the sender
   address or sending domain in Brevo.
2. Configure Worker secrets/variables (and `.dev.vars` locally):

   | Variable | Description |
   | --- | --- |
   | `BREVO_API_KEY` | Brevo API key (secret) |
   | `BREVO_SENDER_EMAIL` | Verified sender address (for example `mail@pinglet.xyz`); falls back to `EMAIL_FROM` |
   | `BREVO_SENDER_NAME` | Sender display name (defaults to `Pinglet`) |

For production use `pnpm exec wrangler secret put BREVO_API_KEY` and set the
sender variables with `wrangler secret put` or in `wrangler.jsonc` vars.

Email is opt-in: `email` in notification preferences defaults to `false`.
Users enable it in the app under **Settings → Notifications → Email
Notifications**, or via `PUT /api/notifications/preferences` with
`{ "email": true }`. Chat messages and friend requests automatically include
the `email` channel; category switches and channel preferences are still
honored at delivery time. When a channel is skipped (for example email is
disabled or the user has no address), the QStash delivery callback returns
`delivered: false` and does not mark that channel delivered, so QStash can retry
transient Brevo failures without falsely recording delivery. Permanent failures
such as Brevo 4xx responses are returned as errors for operator visibility.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/notifications/email/test` | Bearer | Send a branded test email to the signed-in user (60s cooldown per user when Redis is configured) |
| `GET` | `/api/notifications/preferences` | Bearer | Read notification preferences (including `email`) |
| `PUT` | `/api/notifications/preferences` | Bearer | Update notification preferences |

## Sideload APK releases

Create the separate APK bucket once with
`pnpm exec wrangler r2 bucket create pinglet-app-releases`, then apply the checked-in
D1 migration. Admin release management requires a valid access token for a user
whose database role is `admin`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/app/version?channel=sideload` | Public latest active release, with ETag |
| `GET` | `/app/releases/:id/apk` | Public streamed APK download |
| `GET` | `/api/admin/app/releases` | Admin release list |
| `POST` | `/api/admin/app/releases` | Create an inactive release and receive its authenticated APK `uploadUrl` |
| `PUT` | `/api/admin/app/releases/:id/apk` | Upload APK bytes to R2 |
| `POST` | `/api/admin/app/releases/:id/activate` | Activate an uploaded release |
| `POST` | `/api/admin/app/releases/:id/deactivate` | Deactivate a release |

Uploads are checked against the declared byte size and SHA-256 before R2 stores
them, and activation only succeeds once the stored object matches both. The
public APK route supports HTTP `Range` requests so an interrupted app download
can resume where it stopped; it also returns an `ETag` for immutable releases.

Supply `versionCode`, `versionName`, `minSupportedVersionCode`, `sha256`,
`sizeBytes`, and optional string-array `notes` when creating a release. Compute
`sha256` from the exact APK file before creation (for example with `sha256sum`).
Use the returned `uploadHeaders` in the PUT request; the upload checks the
declared byte size and supplied SHA-256 and stores the digest with the R2 object.
Android independently checks both size and SHA-256 before installation.
Only activate a release after its upload succeeds. The APK upload URL is a
server-authenticated Worker endpoint that streams the body into the
`APP_RELEASES` R2 binding. The declared APK size is capped at 100 MiB to fit
Cloudflare's standard incoming Worker request-body limit; larger APKs need a
direct-to-R2 presigned upload flow.
