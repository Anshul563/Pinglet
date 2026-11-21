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
