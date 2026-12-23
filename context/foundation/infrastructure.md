---
project: home-tournament
researched_at: 2026-12-22
recommended_platform: Cloudflare Workers
runner_up: Netlify
context_type: mvp
tech_stack:
  language: TypeScript
  framework: Astro 7 (SSR) + React 19
  runtime: Cloudflare Workers (workerd) via @astrojs/cloudflare 14
---

## Recommendation

**Deploy on Cloudflare Workers.**

Decision (2026-12-22): the developer will use the free plans of Cloudflare Workers and Supabase. Free limits are listed in the risk register and cross-check below.

The stack is already built for it: `@astrojs/cloudflare` 14 compiles the app for workerd and `npm run dev` runs on the same runtime, so every other platform would need an adapter swap and would lose dev/prod parity. The free plan covers a one-organizer app (100,000 requests/day), which matches the "minimize cost" interview answer. Supabase stays as the external data provider (interview: external providers are fine), and a single-region audience means edge placement adds little, so the deciding factors are zero code changes and cost.

Note: `context/foundation/tech-stack.md` says `cloudflare-pages`, but the starter deploys to **Workers** with `npx wrangler deploy` (see `wrangler.jsonc`), and Astro's guide recommends Workers for new projects. Treat Workers as the deployment target.

## Platform Comparison

P = pass, ~ = partial, F = fail. Interview answers: persistent connections unknown (PRD has no realtime/background jobs, so no platform was filtered out), minimize cost, no strong platform experience, single region, external providers fine.

| Platform           | CLI-first | Managed | Agent-readable docs | Stable deploy API | MCP      | Notes                                                                     |
| ------------------ | --------- | ------- | ------------------- | ----------------- | -------- | ------------------------------------------------------------------------- |
| Cloudflare Workers | P         | P       | P                   | P                 | P        | No code change; free plan 100k requests/day                               |
| Netlify            | P         | P       | ~                   | P                 | P        | Free plan 300 credits, 15 per production deploy; needs `@astrojs/netlify` |
| Vercel             | P         | P       | P                   | P                 | ~ (beta) | Hobby plan is non-commercial only; needs adapter swap                     |
| Render             | ~         | P       | ~                   | P                 | F        | Free web service spins down after 15 min idle                             |
| Railway            | P         | P       | ~                   | P                 | ~        | From $5/month; Node adapter                                               |
| Fly.io             | P         | ~       | P                   | P                 | ~        | Sources conflict on free tier; ~$5/month minimum                          |

### Shortlisted Platforms

#### 1. Cloudflare Workers (Recommended)

Only option that needs no adapter change and has a free plan. `wrangler` covers deploy, rollback, secrets and log tailing; docs are available as markdown and `llms.txt`; Cloudflare publishes MCP servers including Workers observability.

#### 2. Netlify

Free plan, official MCP server, SSR through Netlify Functions. Gap: requires replacing the Cloudflare adapter, so local dev no longer matches production, and every production deploy spends credits.

#### 3. Vercel

Strong DX and docs. Gap: Hobby is limited to personal, non-commercial use, MCP is in beta, and the adapter must be replaced.

Sources: [Workers limits](https://developers.cloudflare.com/workers/platform/limits), [Astro on Cloudflare](https://developers.cloudflare.com/workers/framework-guides/web-apps/astro), [Astro deploy guide](https://docs.astro.build/en/guides/deploy/cloudflare), [Netlify credits](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [Netlify MCP](https://docs.netlify.com/welcome/build-with-ai/netlify-mcp-server), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Render free tier](https://render.com/docs/free), [Railway plans](https://docs.railway.com/pricing/plans), [Fly.io pricing](https://fly.io/pricing).

## Anti-Bias Cross-Check: Cloudflare Workers

### Devil's Advocate — Weaknesses

1. The free plan allows 10 ms of CPU time per request and 100,000 requests/day; exceeding the daily cap returns error 1027.
2. The Worker runs at the edge but Supabase lives in one region, so each request adds a Worker-to-database round trip and the edge advantage is lost.
3. Runtime secrets live in Workers, separate from the deploy credentials in GitHub, so there are two places to maintain. (Corrected 2026-12-23: the build itself does not need the Supabase values.)
4. `wrangler.jsonc` named the worker `10x-astro-starter`; renamed to `home-tournament` on 2026-12-22.

### Pre-Mortem — How This Could Fail

The app works fine on tournament night because traffic is tiny. Weeks later the hosted Supabase project, created on a free plan and left idle, is paused by the provider. The next organizer returns after a break, sign-in fails right before the first match, and the team debugs the code for an hour before finding the cause is configuration on the data side. In parallel, hosted Supabase still has "Confirm email" turned on, so sign-up does not log the organizer in immediately, which breaks FR-001. Neither issue shows up locally, because local Supabase has confirmation off and never pauses.

### Unknown Unknowns

- `tech-stack.md` says Pages but the real target is Workers; dashboards, preview flow and docs differ.
- In a hosted Supabase project, "Confirm email" must be turned off (starter README, email confirmation section).
- Free Supabase projects are paused after 7 days of low activity; paid plans are not. An email warns about a week before, and a paused project can be restored from the dashboard within a year ([Supabase docs](https://supabase.com/docs/guides/platform/free-project-pausing)).
- Supabase no longer exposes new tables to the Data API automatically, so they [need explicit grants](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) as well as RLS.
- The $5/month Workers paid-plan price came from a third-party blog, not Cloudflare's own page; do not budget on it unverified.
- Fly.io pricing sources conflict, so its score is cautious.

## Operational Story

- **Deploys**: Every merge to `master` deploys through the `deploy` job in `.github/workflows/ci.yml`, after `ci` and `smoke` pass. Verified 2026-12-23.
- **Preview deploys**: Turned off with `preview_urls: false` in `wrangler.jsonc`, because previews would share the production database.
- **Secrets**: `SUPABASE_URL` and `SUPABASE_KEY` go in Workers secrets (`npx wrangler secret put <NAME>`); `SUPABASE_KEY` is the publishable key, never the secret key. GitHub Actions holds `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` for the deploy, and `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_ID` for the migrations. Local values live in `.env` and `.dev.vars`. Rotate the Supabase key by re-running `wrangler secret put`, and the Cloudflare token by replacing the GitHub secret.
- **Rollback**: `npx wrangler rollback` to the previous version. Time to revert is seconds, but database migrations do not roll back with it.
- **Approval**: Merging to `master` is the approval for a production deploy. A human also approves secret rotation, and any destructive database operation (`supabase db push`, `link`, which `.claude/settings.json` already denies). An agent may build, lint and run the smoke test unattended.
- **Logs**: `observability` is enabled in `wrangler.jsonc`. Read-only: `npx wrangler tail` for live logs, or the Cloudflare observability MCP server for queries.

## Risk Register

| Risk                                                                                   | Source           | Likelihood | Impact | Mitigation                                                                                                                          |
| -------------------------------------------------------------------------------------- | ---------------- | ---------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Free-plan CPU limit (10 ms) exceeded by SSR + Supabase auth                            | Devil's advocate | M          | M      | Measured 2026-12-22: 3 of 8 logged requests used 13-15 ms, all succeeded. Watch for error 1102; move to the paid plan if it appears |
| Daily request cap (100k) hit                                                           | Devil's advocate | L          | L      | Traffic is one organizer; monitor error 1027                                                                                        |
| Worker-to-Supabase latency across regions                                              | Devil's advocate | M          | L      | Create the Supabase project in a region near the organizer                                                                          |
| Secrets missing at build or runtime                                                    | Devil's advocate | M          | M      | Done: `secrets.required` in `wrangler.jsonc` fails a deploy without them                                                            |
| Deploy under the starter's name                                                        | Devil's advocate | L          | L      | Done: `name` in `wrangler.jsonc` is now `home-tournament`                                                                           |
| Free Supabase project pauses after 7 days of low activity (confirmed in Supabase docs) | Pre-mortem       | H          | H      | Sign in to the app a few days before each tournament; restore from the dashboard if paused; upgrade if it keeps happening           |
| New tables are not exposed to the Data API automatically (error `42501`)               | Research finding | M          | M      | Add explicit `GRANT`s as well as RLS policies in every migration that creates a table                                               |
| Email confirmation left on in hosted Supabase                                          | Pre-mortem       | H          | H      | Turn "Confirm email" off and run `npm run smoke` against production                                                                 |
| Docs say Pages, deploy is Workers                                                      | Unknown unknowns | L          | L      | Done: `tech-stack.md` prose now says Workers                                                                                        |
| Paid-plan price unverified                                                             | Research finding | M          | L      | Confirm on Cloudflare's pricing page                                                                                                |

## Getting Started

1. Log in: `npx wrangler login` (the `wrangler` dependency is already in `package.json`).
2. Create a hosted Supabase project, turn off "Confirm email", and copy the project URL and publishable key.
3. Set runtime secrets: `npx wrangler secret put SUPABASE_URL` and `npx wrangler secret put SUPABASE_KEY`.
4. Build and deploy: `npm run build && npx wrangler deploy`, then run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke`.

`npm run dev` already runs on workerd, so a separate `wrangler dev` is not needed.

## Out of Scope

The following were not evaluated in this research:

- Docker image configuration
- CI/CD pipeline setup
- Production-scale architecture (multi-region, HA, DR)
