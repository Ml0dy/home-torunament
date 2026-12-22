---
bootstrapped_at: 2026-12-22T12:35:20Z
starter_id: 10x-astro-starter
starter_name: "10x Astro Starter (Astro + Supabase + Cloudflare)"
project_name: home-tournament
language_family: js
package_manager: npm
cwd_strategy: git-clone
bootstrapper_confidence: first-class
phase_3_status: ok
audit_command: "npm audit --json"
---

## Hand-off

```yaml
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
```

### Why this stack

A solo developer working after hours has two weeks (hard deadline 2027-01-04) to ship a small round-robin tournament web app with email + password sign-up and strict per-organizer data isolation. The 10x Astro Starter is the recommended default for `(web, js)` and clears all four agent-friendly gates. Supabase covers auth (FR-001) and PostgreSQL storage, and Row Level Security enforces "only your own tournaments" (FR-002) at the database layer, so it must be configured early. TypeScript with Zod keeps the schedule-generation and standings logic in explicit, testable contracts. Payments, realtime, AI and background jobs are out of scope per the PRD. Deployment goes to Cloudflare Pages, the starter default, with GitHub Actions auto-deploying on merge to main. Bootstrapper confidence is first-class: scaffolding should mostly go smoothly, with an occasional manual step.

## Pre-scaffold verification

| Signal      | Value                                                     | Severity | Notes                                                                                                                           |
| ----------- | --------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| npm package | not run                                                   | —        | cmd_template starts with `git clone`; no npm CLI package to check                                                               |
| GitHub repo | przeprogramowani/10x-astro-starter last pushed 2026-10-29 | fresh    | from card.docs_url; `gh` CLI not installed, so read from the public GitHub REST API instead (`pushed_at: 2026-10-29T22:28:56Z`) |

Local toolchain at scaffold time: node v26.15.1, npm 11.21.3 (card expects node 22; `.nvmrc` shipped by the starter).

## Scaffold log

**Resolved invocation**: `git clone https://github.com/przeprogramowani/10x-astro-starter .bootstrap-scaffold && cd .bootstrap-scaffold && npm install`
**Strategy**: git-clone
**Exit code**: 0
**Upstream .git/ removed before move-up**: yes
**Files moved**: 50 (excluding `node_modules/`, which was moved as a whole directory: 31,079 files, 640 packages)
**Conflicts (.scaffold siblings)**: `CLAUDE.md` → `CLAUDE.md.scaffold`
**.gitignore handling**: moved silently (absent in cwd)
**.bootstrap-scaffold cleanup**: deleted (empty after move-up, no leftovers)
**context/ handling**: scaffold shipped no `context/`; cwd `context/` untouched

Top-level entries moved: `AGENTS.md`, `astro.config.mjs`, `components.json`, `.env.example`, `eslint.config.js`, `.github/` (includes `workflows/ci.yml` from the starter), `.gitignore`, `.husky/`, `node_modules/`, `.nvmrc`, `package.json`, `package-lock.json`, `.prettierrc.json`, `public/`, `README.md`, `scripts/`, `src/`, `supabase/`, `tsconfig.json`, `.vscode/`, `wrangler.jsonc`.

Notable install output:

```
added 640 packages, and audited 641 packages in 37s
20 vulnerabilities (14 moderate, 4 high, 2 critical)
npm warn install-scripts 2 packages have install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts   workerd@1.20261023.1 (postinstall: node install.js)
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
```

The `esbuild` and `workerd` postinstall scripts did not run. If `npm run dev` or `wrangler` complains about missing binaries, review and approve them (`npm install-scripts approve esbuild workerd`), then reinstall.

## Post-scaffold audit

**Tool**: `npm audit --json` (exit code 1, which is informational)
**Summary**: 2 CRITICAL, 4 HIGH, 14 MODERATE, 0 LOW
**Direct vs transitive**: 0/1/3/0 direct out of 2/4/14/0 total (direct = `wrangler` HIGH; `astro`, `eslint`, `typescript-eslint` MODERATE). npm reports `fixAvailable: true` for every entry.

#### CRITICAL findings

- **vite** 8.3.0–8.3.6 (transitive): advisory 1253290, a network-exposed dev server permits remote code execution. Fixed in >=8.3.7. Relevant only when the dev server is bound to a non-localhost interface.
- **cross-spawn** 7.0.0–7.1.0 (transitive): advisories 1250823, 1251546, 1251581, command and argument injection on **Windows** when spawning batch files or non-plain commands. Fixed in >=7.1.1.

#### HIGH findings

- **ws** 8.0.0–8.22.2 (transitive): advisory 1251030, memory exhaustion DoS via unbounded automatic pong responses. Fixed in >=8.23.0.
- **miniflare** (transitive, via ws), HIGH by inheritance.
- **wrangler** <=4.170.0 (**direct** devDependency, via miniflare), HIGH by inheritance.
- **@cloudflare/vite-plugin** <=1.72.0 (transitive, via miniflare, wrangler, ws), HIGH by inheritance.

#### MODERATE findings

- **astro** (**direct**): advisory 1246685, XSS via attribute injection in dynamic tag names (<=7.4.4). Advisory 1246686, the image endpoint in @astrojs/node can read files from a case-variant sibling of the output dir (>=5.14.3 <=7.4.6). It also reaches astro through svgo.
- **eslint** 10.0.0-alpha.0–10.14.0 (**direct**, via minimatch).
- **typescript-eslint** <=8.72.2 (**direct**, via the @typescript-eslint/* packages).
- **minimatch** 7.0.0–11.0.7 (transitive): advisory 1244623, DoS via globparts amplification. Advisory 1251034, `escape()` output mismatch.
- **semver** 6.0.0–6.3.1 / 7.0.0–7.8.5 (transitive): advisories 1253088 and 1253089, ReDoS in range parsing.
- **css-what** 2.0.0–8.0.0 (transitive): advisories 1252497, 1252498 and 1252499, CSS injection and stack overflow on deeply nested selectors.
- **css-select** (transitive, via css-what).
- **svgo** >=2.0.0 (transitive, via css-select and css-what).
- **@eslint/config-array** 0.23.0–0.23.5 (transitive, via minimatch).
- **@typescript-eslint/eslint-plugin**, **@typescript-eslint/parser**, **@typescript-eslint/typescript-estree**, **@typescript-eslint/type-utils**, **@typescript-eslint/utils** 6.16.0–8.72.2 (transitive, via minimatch).

#### LOW / INFO findings

None.

## Hints recorded but not acted on

| Hint                    | Value                |
| ----------------------- | -------------------- |
| bootstrapper_confidence | first-class          |
| quality_override        | false                |
| path_taken              | standard             |
| self_check_answers      | null                 |
| team_size               | solo                 |
| deployment_target       | cloudflare-pages     |
| ci_provider             | github-actions       |
| ci_default_flow         | auto-deploy-on-merge |
| has_auth                | true                 |
| has_payments            | false                |
| has_realtime            | false                |
| has_ai                  | false                |
| has_background_jobs     | false                |

## Next steps

Next: a future skill will set up agent context (CLAUDE.md, AGENTS.md). For now, your project is scaffolded and verified — happy hacking.

Useful manual steps in the meantime:

- `git init` (if you have not already) to start your own repo history.
- Review any `.scaffold` siblings the conflict policy created and decide which version of each file to keep (`diff CLAUDE.md CLAUDE.md.scaffold`).
- Address audit findings per your project's risk tolerance — the full breakdown is in this log.
