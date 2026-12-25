# AI Harness Cost Calculator — Release Candidate

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M11 (release candidate + technical docs + maintenance + branch push)
**Date:** 2026-12-25
**Branch:** `manfruit/sprint` in `kenmazaika-blog` (base `b4f682b`, 18 sprint commits)
**Tool URL after deploy:** https://notesfromtheloop.com/tools/ai-harness-cost-calculator/
**Status:** release candidate only — **no production deploy has been made**

---

## 1. What this is

A new Notes from the Loop interactive tool that answers "what does it actually cost to run OpenClaw or Hermes?"

- **Default (V2) experience, one scrollable page:** harness (OpenClaw / Hermes / both) → usage profile (casual assistant, personal assistant, creator/researcher, autonomous developer, power user, custom) → intensity (light / typical / heavy) → background work → editable activity mix → model route → subscription → hosting → results card with a range → breakdown → comparisons. A beginner never sees a token count or a session count.
- **Conditional power-user (V3) experience:** a single "I run extended autonomous work" switch adds continuous worker queues, long-horizon projects/sprints, DeepSeek window scheduling, "busy month", route comparisons, capacity/queue-runway checks and advanced assumptions (supporting services, electricity overrides, fallback). Hidden V3 inputs never affect V2 totals (enforced by tests and browser verification).
- **Static reference content (crawlable without JS):** what it costs to run a harness, why two people's bills differ, why autonomous work changes the economics, caching, APIs vs subscriptions, costs people forget, model suitability, price reference, methodology and sources, FAQ.
- **Trust rules baked in:** every headline has a low/expected/high range and an evidence label (MEASURED / ESTIMATE / HYPOTHETICAL / ASSUMPTION / INFERENCE); unknown prices are shown as unknown, never $0; subscriptions are access routes (total *and* incremental cost shown); hosting, electricity and supporting services are separate lines; the breakdown always adds up to the total.

Representative outputs from the built page (browser-read, desktop 1280×900):

| Setup | Typical monthly total | Range |
|---|---|---|
| Personal assistant, typical use, DeepSeek V4.1 Flash (off-peak), existing computer | **$6.68** | $3.79 – $11.36 |
| Power user, typical use, DeepSeek V4.1 Flash (off-peak), existing computer | **$62** | $36 – $110 |

(`$62` is the whole-dollar display of the $62.09 reference total; the exact figure stays in the breakdown — see known limits.)

---

## 2. What changed (files, 39 total vs `main`)

**New calculator code**
- `src/pages/tools/ai-harness-cost-calculator.astro` — page shell: security/JSON-LD head, static render from the same pure helpers the browser uses, client init script (1,688 lines)
- `src/styles/ai-harness-cost-calculator.css` — page-scoped `.hc-*` styles reusing `global.css` tokens (2,045 lines)
- `src/lib/harness-cost-data.js` — generated data module (prices, models, access routes, plans, hosting, supporting services, time rules, rate limits, suitability, sources, M03 modelling tables). 15 providers / 53 models / 59 API price rows / 32 subscription plans / 8 hosting configurations / 65 supporting-service rows / 282 sources
- `src/lib/harness-cost-engine.js` — pure deterministic engine: `calculate()`, `validateInputs()`, profiles/presets, breakdown, ranges, warnings (1,920 lines)
- `src/lib/harness-cost-deepseek.js` — DeepSeek peak/off-peak adapter; imports `deepseek-pricing.js` so windows and holidays have one source
- `src/lib/harness-cost-ui.js` — pure string builders + formatters shared by the Astro render and the browser bundle (3,865 lines)
- `public/images/og/ai-harness-cost-calculator.jpg` — 1200×630 OG card (51 KB)
- `scripts/generate-harness-og.mjs` — script that produced the OG card

**Existing files touched (small, deliberate)**
- `src/components/Header.astro` — one entry added to the shared `tools[]` array (lights up inline nav, desktop disclosure and mobile menu) + tighter desktop nav gaps for three tools + `aria-current="page"` in the mobile menu
- `src/pages/tools/deepseek-usage-windows.astro` — one cross-link added to its related-reading block
- `src/content/blog/*.md` (6 posts) — one contextual sentence linking to the calculator: `cost-to-run-an-agent`, `best-ai-model-for-agent-work`, `my-175-ai-agent-rig`, `my-default-model-stack-for-ai-agent-work`, `a-feature-that-makes-your-agent-show-its-receipts`, `how-do-you-throw-something-at-an-agent-for-nine-hours`
- No changes to `astro.config.mjs`, `package.json`, `src/consts.ts`, `global.css`, `src/lib/deepseek-*`, the Worker, or any other page.

**Tests and sprint docs**
- `tests/harness-cost-engine.test.js`, `-ui.test.js`, `-static-content.test.js`, `-analytics.test.mjs`, `-acceptance.test.js`, `-accessibility.test.js`, `-integration.test.mjs`, `-remediation.test.js`, `tests/fixtures/harness-cost-fixtures.json` — 8 files, **356 tests** (`node --test tests/harness-cost-*.test.*` → 356 pass, 0 fail)
- `research/` — `PRODUCT-SPEC.md`, `ENGINE.md`, `BLOG-ARCHITECTURE.md`, `EVIDENCE-INGESTION.md`, `BUILD-DATA-MAP.json`, `scripts/build-harness-cost-data.mjs` (data generator), `state/M01..M08 checkpoint` files, and this release's `deliverables/` docs

---

## 3. Preview locally (no deploy)

```bash
cd /home/matthew/kenmazaika-blog
git checkout manfruit/sprint
npm run build          # generate OG + astro build + canonical gate + image-budget gate
npm run preview        # astro preview, serves ./dist (default http://localhost:4321)
# open http://localhost:4321/tools/ai-harness-cost-calculator/
```

Or during development (per AGENTS.md): `astro dev --background`, then `astro dev stop` / `astro dev status`.

Useful deep links for review (state lives in the URL query):
- default: `/tools/ai-harness-cost-calculator/`
- power user: `/tools/ai-harness-cost-calculator/?p=power_user`
- advanced supporting costs: `?p=power_user&adv=on,sup=list_price`
- DeepSeek custom window: `?p=power_user&sd=4.12:00.America/Los_Angeles.26`

---

## 4. Verification run for this release candidate

All commands run from `/home/matthew/kenmazaika-blog` on `manfruit/sprint` at commit `884b579` (clean tree) on 2026-12-25, Node v22.22.3, npm 10.9.8.

| Check | Command | Result |
|---|---|---|
| Full test suite (before rebuild, `dist/` from M10) | `npm test` | **501 tests, 500 pass, 1 fail** — the only failure is `tests/popup-route-coverage.test.mjs`, pre-existing on `main` (base `b4f682b`) and unrelated: three public blog posts (`how-to-upgrade-openclaw-without-getting-locked-out`, `orbit-a-workspace-for-you-and-your-agent`, `vnc-from-my-phone`) have neither a popup campaign nor `showPopup: false`. Reproduced on the unmodified branch, stashed-changes check in M10. Raw log: `evidence/M11/npm-test.txt` |
| Production build + gates | `npm run build` | **exit 0** — 58 pages built; `canonical: OK — every canonical, sitemap loc, and robots entry uses notesfromtheloop.com`; `images: OK — 58 pages, heaviest 0.99 MB (blog/orbit-a-workspace-for-you-and-your-agent/index.html)`. Raw log: `evidence/M11/npm-build.txt` |
| Full test suite after rebuild | `npm test` | **501 tests, 500 pass, 1 fail** (same single pre-existing failure; dist-level tests now run against the fresh build — 0 skipped). Raw log: `evidence/M11/npm-test-postbuild.txt` |
| DeepSeek calculator + analytics (focused) | `node --test tests/deepseek-pricing.test.js tests/deepseek-static-content.test.js tests/deepseek-usage-windows-ui.test.js tests/analytics-instrumentation.test.mjs` | **135 tests, 135 pass, 0 skipped** — the existing calculator and its dist-level checks are green |
| New page in build output | `dist/tools/ai-harness-cost-calculator/index.html` | present, 105.7 KB HTML (23.6 KB gzip); `<title>AI Harness Cost Calculator: OpenClaw &amp; Hermes</title>`; canonical `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/`; `og:image` present and on disk; `WebApplication` + `FAQPage` JSON-LD alongside the site-wide `Person`/`WebSite`; URL present in `sitemap-0.xml`; the default total `$6.68` is in the static HTML (no-JS readers get real numbers) |
| Page assets | `dist/_astro/` | `ai-harness-cost-calculator.BwhPRcZT.css` 27 KB; client JS `ai-harness-cost-calculator.astro_astro_type_script_index_0_lang.Bq1Q4hyP.js` 622 KB raw / 144 KB gzip; `deepseek-pricing.*.js` 14.7 KB shared |
| Nav / internal links | built HTML | calculator has 3 nav links (inline, disclosure, mobile menu); home page carries 3; DeepSeek page's related-reading links to it; six blog posts link it |
| Browser smoke (headless Chrome 149 via CDP, `astro preview` of the fresh `dist`) | `node shots.mjs` (scratch: `~/.hermes/profiles/felix/cache/scratch/m11/`) | desktop default total **$6.68** (live region "$3.79 – $11.36 estimated range"); desktop power user **$62**; mobile 390×844 default **$6.68**, power user **$62**; no horizontal overflow (`scrollWidth == innerWidth` at 390 px); **zero console errors / exceptions** on all four loads; DeepSeek page loads with its heading and live regime element. Raw JSON: `evidence/M11/screenshots-state.json` |

Prior acceptance evidence (read, not re-run): M09 clean-room acceptance found 5 majors + 9 minors; M10 fixed all 5 majors and 5 minors, deferring m3/m4/m5-partial/m8/m9 with rationale (`evidence/M09/ACCEPTANCE.md`, `evidence/M10/FIXES.md`, `evidence/M10/verify.json`, `evidence/M10/axe.json`). Axe-core on the remediated build: **0 violations** on desktop default and desktop power-user; the only mobile violation is the site-wide header `.site-title` link-name (shared Header, not this page).

---

## 5. Screenshots (final build, `deliverables/screenshots/`)

Captured 2026-12-25 from `astro preview` of the fresh `npm run build` output in headless Chrome 149:

| File | What it shows |
|---|---|
| `desktop-default-hero.png` | 1280×900 viewport: nav, title, intro, harness/profile controls |
| `desktop-default-full.png` | full desktop default page (13857 px tall) |
| `desktop-power-user-hero.png` | 1280×900 with `?p=power_user` |
| `desktop-power-user-full.png`, `desktop-power-user-full-part2.png` | full desktop power-user page in two segments |
| `mobile-default-hero.png` | 390×844 @3x default |
| `mobile-default-full.png`, `-part2.png`, `-part3.png` | full mobile default page in three segments |
| `mobile-power-user-hero.png` | 390×844 @3x power user |
| `mobile-power-user-full.png`, `-part2.png`, `-part3.png` | full mobile power-user page in three segments |

Hero screenshots also copied to `evidence/M11/screenshots/`.

---

## 6. Known limits and deferred items

These are carried forward from M09/M10 and are not regressions:

1. **No production deploy.** The tool is not live; the URL above only resolves after an authorized `npm run deploy` (build + gates + `wrangler deploy`). Do not run a bare `wrangler deploy`.
2. **Pre-existing unrelated test failure.** `tests/popup-route-coverage.test.mjs` fails on three blog posts that predate this sprint (documented in M02, left untouched on purpose). Baseline was 144/145 before sprint work; it is 500/501 now. Fix separately if desired.
3. **Client JS weight (M10 m8).** 622 KB raw / 144 KB gzip — inside the ≤150 KB transfer budget and 572 ms LCP on throttled 4G in M09, but the raw size is large. Splitting the bundle is a follow-up refactor.
4. **Mixed rounding (m3).** Headline totals in the $10–$999 range display as whole dollars ($62) by design (PRODUCT-SPEC §8.8); the breakdown, per-activity rows and the subscription pair stay to the cent ($62.09, $23.42).
5. **Some sub-44px touch targets (m4).** Switch rows, summary toggles, copy-link and reset buttons are below 44 px; links and table scroll wrappers were fixed. Polish pass recommended.
6. **Advanced/V3 number inputs (m9).** Rely on label + adjacent help text rather than per-field `aria-describedby`. No axe violation.
7. **Mobile header `.site-title` link-name (m5 partial).** Site-wide Header component issue, not this page; fixing it would touch every page, so it is out of scope here.
8. **Data freshness.** Prices verified 2026-12-23/24, dataset `as_of` 2026-12-24, 282 sources. DeepSeek windows/holidays come from the shared DeepSeek dataset (version 2026.12.16), which covers Chinese holidays through 2027-12-31 and flags anything past that as unverified. The page states the price-check date; a known scheduled change is encoded (Gemini 3.8 Flash doubles on 2027-01-01).
9. **Estimates, not bills.** All outputs carry evidence labels and ranges; the page says plainly it is not a guaranteed bill.
10. **No `/tools/` index page exists** on the blog; discovery is the header Tools list, the related-reading block, and the six blog links.

---

## 7. Release handoff

- Branch `manfruit/sprint` pushed to `origin` (see `evidence/M11/RELEASE.md` for the remote SHA). `main`/`master` untouched.
- To ship: fast-forward or PR `manfruit/sprint` → `main`, then `npm run deploy` from a clean tree. Preview steps are in §3.
- Maintenance (pricing changes, new providers, workload/profile edits, source dates, tests, deploy) is in `MAINTENANCE.md` in this folder.
