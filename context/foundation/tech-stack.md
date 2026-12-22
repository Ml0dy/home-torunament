---
starter_id: 10x-astro-starter
package_manager: npm
project_name: home-tournament
hints:
  language_family: js
  team_size: solo
  deployment_target: cloudflare-pages
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: first-class
  path_taken: standard
  quality_override: false
  self_check_answers: null
  has_auth: true
  has_payments: false
  has_realtime: false
  has_ai: false
  has_background_jobs: false
---

## Why this stack

A solo developer working after hours has two weeks (hard deadline 2027-01-04) to ship a small round-robin tournament web app with email + password sign-up and strict per-organizer data isolation. The 10x Astro Starter is the recommended default for `(web, js)` and clears all four agent-friendly gates. Supabase covers auth (FR-001) and PostgreSQL storage, and Row Level Security enforces "only your own tournaments" (FR-002) at the database layer, so it must be configured early. TypeScript with Zod keeps the schedule-generation and standings logic in explicit, testable contracts. Payments, realtime, AI and background jobs are out of scope per the PRD. Deployment goes to Cloudflare Workers (the starter deploys with `wrangler deploy` through `@astrojs/cloudflare`; the `cloudflare-pages` value in `deployment_target` is the registry's label for this Cloudflare option), with GitHub Actions auto-deploying on merge to main. Bootstrapper confidence is first-class: scaffolding should mostly go smoothly, with an occasional manual step.
