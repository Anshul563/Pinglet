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

## Backend database

The backend uses a D1 database binding and Drizzle ORM. Generate and apply local
migrations from `backend/`:

```sh
pnpm db:generate
pnpm db:migrate:local
```

See the [backend README](./backend/README.md) for remote D1 setup and migration
instructions.
