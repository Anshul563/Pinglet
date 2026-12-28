# Pinglet

Pinglet is a multi-project application repository containing the Expo mobile
app, web app, admin web app, and Hono API backend.

## Repository layout

| Directory | Project |
| --- | --- |
| [`expo-app/`](./expo-app/) | Expo / React Native mobile app |
| [`web/`](./web/) | Next.js web app |
| [`admin-web/`](./admin-web/) | Next.js admin web app |
| [`backend/`](./backend/) | Hono API on Cloudflare Workers, with D1 and Drizzle ORM |

## Prerequisites

- Node.js and pnpm for the mobile app, web apps, and backend
- Android Studio or Xcode for native mobile builds
- Wrangler authentication for deploying the backend or managing remote D1

## Run locally

Install dependencies in each JavaScript project, then start the project you want:

```sh
cd expo-app && pnpm install && pnpm start
```

```sh
cd web && pnpm install && pnpm dev
```

```sh
cd admin-web && pnpm install && pnpm dev
```

```sh
cd backend && pnpm install && pnpm dev
```

## Push notifications (FCM)

Android push is delivered through Firebase Cloud Messaging.

- `expo-app/google-services.json` registers the `com.anshulll_84.expoapp`
  Android app with the `pinglet-514a8` Firebase project. It is referenced from
  `expo-app/app.json` via `android.googleServicesFile`.
- Remote push needs a development build; it is not available in Expo Go. Build
  and install it with `cd expo-app && npx expo run:android` (run
  `npx expo prebuild -p android` first if `android/` is missing).
- The backend sends pushes with the `FCM_SERVICE_ACCOUNT_KEY` and
  `FCM_PROJECT_ID` Worker secrets. Both are already configured in production.
- In the app, notification permission is requested from **Settings → Push
  notifications**. Once granted, the FCM token is registered with the backend
  automatically on every launch and whenever FCM rotates it.

## Email notifications (Brevo)

Transactional notification email is delivered through Brevo.

- Configure the backend Worker with `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`
  (`mail@pinglet.xyz`, verified in Brevo, falls back to `EMAIL_FROM`), and
  `BREVO_SENDER_NAME` (defaults to `Pinglet`). Add the same values to
  `backend/.dev.vars` for local development.
- Email is opt-in. Users enable it in **Settings → Notifications → Email
  Notifications** and can send a one-off verification email from **Send test
  email** (`POST /api/notifications/email/test`).
- When enabled, chat messages and friend requests can be delivered by email in
  addition to in-app and push notifications. Existing category and channel
  preference switches still apply, and skipped channels are not marked as
  delivered.

## Android APK releases

The `.github/workflows/android-apk-release.yml` workflow builds a release APK
with the native Android toolchain and attaches it to a GitHub release.

- Push a version tag to build and publish automatically:

  ```sh
  git tag v1.0.0
  git push origin v1.0.0
  ```

- Or run **Android APK Release** manually from the Actions tab. Leave the tag
  input empty to publish `v<version from expo-app/app.json>`.

The workflow runs `expo prebuild` with `SIDELOAD_BUILD=true`, so the APK
includes the in-app updater and the install-packages permission. Bump
`expo.android.versionCode` and `expo.version` in `expo-app/app.json` before
tagging if the release is an update.

Signing is optional. Without secrets, the workflow signs with the generated
debug key so it still produces an installable APK. For proper release signing,
add these repository secrets:

| Secret | Description |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 of the release `.keystore` file |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

Keep the same keystore for every release so installed apps can update in place.

## Online presence

Presence is global (not tied to a single chat) and backed by Upstash Redis:

- While the app is in the foreground, `PresenceBridge` sends
  `POST /api/presence/heartbeat` immediately and every 45 seconds.
  `POST /api/presence/offline` is sent when the app backgrounds or the user
  logs out.
- `presence:online:<userId>` expires after 90 seconds, so a killed app or lost
  connection falls back to offline automatically. `presence:lastseen:<userId>`
  is kept for 30 days for the "last online" label.
- `GET /api/presence?userIds=...` returns `{ online, lastSeenAt }` for up to
  100 users. The chat list and `GET /api/chats/:id` include the same fields.
- The home screen shows a green dot on online chat avatars and refreshes
  presence every 30 seconds. The chat app bar shows `connecting` /
  `reconnecting` from the socket, then `online`, `offline`, or
  `last online …` for the other participant, refreshing every 15 seconds.
- If Redis is not configured, everyone reads as offline; the rest of the app
  keeps working.

## Chat history caching

Chat history is cached at two layers so conversations open instantly:

- **On device:** the last 24 hours of each conversation are stored in SQLite
  (`expo-app/src/lib/messageCache.ts`). The chat screen renders cached messages
  immediately, then reconciles with the server in the background and walks
  older pages (bounded to four extra pages) until the 24h window is covered.
  Expired rows are pruned on every read/write, and the cache is cleared on
  logout.
- **On the backend:** the first page (`limit=100`, no cursor) of each
  conversation is cached in Upstash Redis for 60 seconds
  (`backend/src/lib/chat-history-cache.ts`). New messages delete the key, so a
  fresh open always sees the latest state. This avoids the Worker → Durable
  Object round trip for repeat opens.

Redis is optional: if `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`
are missing, reads fall back to the Durable Object and the cache becomes a
no-op.

## Backend database

The backend uses a D1 database binding and Drizzle ORM. Generate and apply local
migrations from `backend/`:

```sh
pnpm db:generate
pnpm db:migrate:local
```

See the [backend README](./backend/README.md) for remote D1 setup and migration
instructions.
