# Litform

Gamified survey platform — surveys asked one question at a time, with points,
streaks and badges that carry respondents to the last answer.

Originally a 2022 BE major project; being rebuilt from scratch on a current
stack. The original implementation is preserved on the
[`legacy/2022`](https://github.com/Team-Technophile/litform/tree/legacy/2022) branch.

## Status

Under active development.

| Phase | |
|---|---|
| 0 · Secure &amp; salvage | ✅ done |
| 1 · Foundation — auth, database, CI | ✅ done |
| 2 · Form builder | in progress |
| 3 · Conversational respondent runtime | planned |
| 4 · Gamification engine | planned |
| 5 · Brand templates &amp; results | planned |
| 6 · Ship — a11y, E2E, deploy | planned |

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Postgres 18 · Prisma 7 ·
better-auth · Tailwind CSS 4 · Zod · Vitest · Playwright

## Getting started

Requires Node 24+, pnpm, and Docker.

```bash
pnpm install
cp .env.example .env          # then set BETTER_AUTH_SECRET
pnpm db:up                    # Postgres on :5433
pnpm db:migrate               # apply migrations
pnpm dev                      # http://localhost:3000
```

Generate an auth secret with `openssl rand -base64 32`.

### Scripts

| | |
|---|---|
| `pnpm dev` | dev server |
| `pnpm build` / `pnpm start` | production build and serve |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | the checks CI runs |
| `pnpm test:e2e` | Playwright end-to-end |
| `pnpm db:up` / `pnpm db:down` | local Postgres |
| `pnpm db:migrate` · `pnpm db:generate` · `pnpm db:studio` | Prisma |
| `pnpm db:check` | verify the database connection |

## Architecture

```
src/
├── app/
│   ├── (auth)/        sign-in, sign-up
│   ├── (app)/         authed: dashboard, builder, results
│   ├── f/[slug]/      public respondent runtime
│   └── api/auth/      better-auth handler
├── components/ui/     primitives
└── lib/
    ├── auth/          better-auth server + client config
    ├── gamification/  points, levels, streaks, badge rules (pure, unit-tested)
    └── db.ts          Prisma singleton
```

Notes worth knowing:

- **Prisma 7 requires a driver adapter.** The connection string goes to
  `PrismaPg`, not the `PrismaClient` constructor. The generated client is
  gitignored — run `pnpm db:generate` after cloning.
- **Postgres 18 changed its volume layout.** `docker-compose.yml` mounts
  `/var/lib/postgresql`, not `/var/lib/postgresql/data`.
- **Local Postgres uses port 5433** to avoid colliding with an existing install.
- Gamification rules are pure functions over an event, so the balancing is
  testable without touching the database.

## Credits

The original 2022 project was built by **Ashish Chawda**, **Avinash Choudhary**,
**Avneet Kaur Bhatia** and **Shruti Bhutda**, under the guidance of Dr. Megha
Mishra at Shri Shankaracharya Technical Campus, Bhilai.

This rebuild is by Ashish Chawda.

## License

ISC — see [LICENSE](LICENSE).
