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
| `POST` | `/api/auth/register` | No | Create an account |
| `POST` | `/api/auth/login` | No | Sign in with email or username |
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
returns `201` with the created user's public fields (`id`, `firstName`,
`lastName`, `age`, and `email`). Password hashes are never returned. Invalid
input returns `422`; a duplicate email returns `409`.

`POST /api/auth/login` accepts `identifier` (email or username) and
`password`. Successful login returns a 15-minute access token, a 7-day refresh
token, and the user's public profile. Incorrect credentials return `401` with
a generic message. `POST /api/auth/refresh` accepts `{ "refreshToken": "..." }`
and returns a renewed token pair and the current public profile if the token is valid. Both tokens are
signed with the Worker `JWT_ACCESS_SECRET`; configure this secret before
deploying. Use a random value of at least 32 characters and configure it with
`wrangler secret put JWT_ACCESS_SECRET`. Email OTP is not part of this flow.

Apply the checked-in Drizzle migrations to the target D1 database before using
these APIs.
