# First production deploy: Cloudflare Workers + hosted Supabase

Manual first deploy, then automatic deploys from GitHub Actions. Target is **Workers** (`wrangler deploy`), not Pages. I tick each box as it is verified. **[You]** = needs your account or a secret; **[Claude]** = I do it.

## Phase 1: Prepare the repo

- [x] [Claude] Create a deploy branch; save this plan as `context/deployment/deploy-plan.md` and track progress there.
- [x] [Claude] `astro.config.mjs`: set `session: false` and `imageService: "passthrough"`. The app uses neither feature, and the [adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) would otherwise provision a KV namespace and an Images binding.
- [x] [Claude] `wrangler.jsonc`: declare both Supabase values under [`secrets.required`](https://developers.cloudflare.com/workers/configuration/secrets/), so a deploy without them fails. Set `preview_urls: false`, since previews would share the production database.
- [x] [Claude] `scripts/smoke.mjs`: add `SMOKE_EMAIL`, with a unique `+smoke-<timestamp>` tag per run. Hosted Supabase [rejects `example.com`](https://supabase.com/docs/guides/auth/debugging/error-codes), so today's script would fail in production.
- [x] [Claude] Run lint, `astro check`, build, local smoke and `wrangler deploy --dry-run`. Confirm that only client files are uploaded as assets, with no `.dev.vars`.
- [x] [Claude] Commit, push and open the first PR; merge it once CI is green. [You] Run `gh auth login` first, as `gh` is not signed in.

## Phase 2: Hosted Supabase

- [x] [You] Create a free project in a region near you.
- [x] [You] Auth settings: turn **Confirm email** off and keep email sign-up on.
- [x] [You] Copy the project URL and the **publishable** key, not the legacy `anon` key ([deprecated in early 2027](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)). Never use the secret key here.

## Phase 3: Cloudflare account and secrets

- [x] [You] Create the account, verify its email, and register a `workers.dev` subdomain.
- [x] [You] Run `npx wrangler login`; I check the account with `wrangler whoami`.
- [x] [You] In your own terminal, run `npx wrangler secret put SUPABASE_URL`, then the same for `SUPABASE_KEY`. Accept the offer to create the Worker. Don't paste values into this chat.
- [x] [Claude] Check both names with `npx wrangler secret list`.

## Phase 4: First deploy (starts only on your explicit go)

- [x] [Claude] `npm run build && npx wrangler deploy`; record the URL and version ID in the plan file.
- [x] [You] Set the Supabase **Site URL** to the Worker URL.
- [x] [Claude] Run smoke against production with an address you choose, while watching `npx wrangler tail`.
- [x] [You] Sign up and sign in on your phone, then delete the test users in Supabase.

## Phase 5: Automatic deploys

- [x] [You] Create a Cloudflare API token limited to editing Workers on this account. Add it to GitHub as `CLOUDFLARE_API_TOKEN`, plus `CLOUDFLARE_ACCOUNT_ID`.
- [x] [Claude] Add a `deploy` job to `ci.yml`: only on push to `master`, after `ci` and `smoke` pass, one deploy at a time.
- [x] [Claude] Set `git push` to "ask" in `.claude/settings.json`. Your uncommitted edit removed its deny rule, and a push to `master` will now deploy.
- [x] [Claude] Open a PR; [You] merge it; [Claude] confirm the new version and rerun smoke.

## Phase 6: Operations and docs

- [x] [Claude] Test `npx wrangler rollback` between two good versions, with your OK, then return to the latest. It does not undo database changes.
- [x] [Claude] Update `infrastructure.md` and the README with the publishable key, smoke email, deploy flow and the Supabase grants rule below.
- [ ] [You] Sign in a few days before each tournament; free Supabase projects pause after about 7 idle days.

## Phase 7: Database migrations (S-01)

- [x] [You] Add `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_ID` to GitHub.
- [x] [Claude] Apply migrations in the `deploy` job, after the build and before `wrangler deploy`. Run `npm run test:rls` in the `smoke` job.
- [x] [You] Confirm that the three secrets point at the project the production app uses, then merge the S-01 PR.
- [x] [Claude] Confirm the first production migration and rerun smoke.

## If something goes wrong

- **Login callback fails:** use a scoped `CLOUDFLARE_API_TOKEN` in your terminal instead.
- **"Supabase nie jest skonfigurowany" banner:** a secret is missing or misnamed; repeat Phase 3.
- **Smoke fails at sign-up:** if it lands on `/auth/signin?error=signed-up-not-in`, Confirm email is on. Otherwise check the address, then the rate limit.
- **Every auth call fails:** check for a paused project or a wrong URL or key before debugging code.
- **Error 1102 / 1027:** CPU limit / daily request cap. Check the logs before considering the paid plan.
- **Bad first deploy:** there is no good version to roll back to, so fix and redeploy. Only you delete Workers or projects.
- **Later tables return `42501`:** new tables [need explicit grants](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) as well as RLS. Follow `supabase/migrations/20261223150434_create_tournaments.sql`.
- **`IPv6 is not supported on your current network` in the migration step, although `supabase link` succeeded:** `SUPABASE_ACCESS_TOKEN` cannot read the pooler address, and `link` hides that error. GitHub runners reach the database only through the IPv4 pooler. Create a token scoped to the production project with read-only Project settings, API keys, API key secrets and Connection pooling, replace the secret, then run `gh run rerun <run-id> --failed` for the newest `master` run (an older one stops on its own). Solved this way on 2026-12-23.
- **The migration step fails:** nothing was deployed and the previous version keeps running. If the message mentions migration versions or files, a migration was deleted, renamed or added with an older timestamp: restore it or give the new one a later timestamp. Otherwise check the three Supabase secrets, then a paused project, then the SQL. Fix the SQL in the same migration only if it was never applied, and mark it with `-- never applied: <run URL>` (see README, "Deployment"); otherwise add a new one.
- **"Production differs from the migrations" in the schema check:** migrations were applied, but the app was not deployed and the previous version keeps running. `MISSING` and `EXTRA` in the log name the statements. Keep a manual change by writing it as a new migration, or let the user revert it in the dashboard; ignore only a permanent difference between local and hosted Supabase, together with a test (see README, "Deployment").
- **The schema check fails before it compares anything:** "no tournaments table" means an empty or incomplete dump. For a connection error see the IPv6 entry above; the dump uses the same secrets as the migrations.

## Decisions

- **Approval (2026-12-22):** merging to `master` approves a production deploy.
- **History:** every change goes branch, commits, PR, green CI, merge commit. No direct pushes to `master`, even when working solo.
- **Migrations (2026-12-23):** CI applies them on merge to `master`, before the deploy. They are additive only, because `wrangler rollback` does not undo them.
- **Two PRs:** Phase 1 is merged before the first deploy; Phase 5 adds the deploy job in its own PR.
- **Not included:** custom domain, staging and database schema.

## Deployment log

- **2026-12-22, first deploy:** https://home-tournament.jakubwosiak99.workers.dev, version `3840c5d4-70fd-49ae-8e09-17c6a123bdb1`, from commit `f179820`. All 8 smoke steps passed.
- **CPU time:** 8 logged requests used 1 to 15 ms, and 3 went over the free plan's 10 ms limit. All succeeded. Watch for error 1102.
- **2026-12-23, first automatic deploy:** version `dcb0b172-63a5-43c6-a10b-bf82f75d42fc`, from commit `9c1483b` (PR #2). All 8 smoke steps passed.
- **2026-12-23, rollback test:** `662a3122` (PR #3) to `dcb0b172` and back. The rollback command took 5 s; pages and the sign-in redirect worked on both versions. `662a3122-1566-42a9-a592-ca95a30b8f77` is live.
