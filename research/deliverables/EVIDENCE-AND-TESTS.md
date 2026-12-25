# Manfruit — Evidence, Testing and Verification Summary

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Date:** 2026-12-25
**Branch:** `manfruit/sprint` in `kenmazaika-blog`, head commit `1e12f9e` (docs) / `884b579` (implementation); base `main` `b4f682b` untouched
**Status:** release candidate, not deployed

This document is the supporting evidence layer for the sprint readout (`00-START-HERE.md`). It records what was tested, how, with what result, and where the raw logs live.

---

## 1. What was verified, in order

| Stage | What ran | Result |
|---|---|---|
| M04 engine | `node --test tests/harness-cost-engine.test.js`; Python reference oracle (`calc_reference.py`) on all 37 R14 cases + 24 derived spec cases | 129 tests pass; 37/37 + 24/24 match to the cent (tol 0.011), warning flags identical |
| M05–M07 UI, content, SEO | harness UI/static/integration tests, built-HTML checks, 58-page build gates | pass; 357 tests at M07, 1 pre-existing failure |
| M08 automated acceptance | 3 new test files (acceptance 87, accessibility 18, analytics 9) on top of the existing 357 | 471 tests, 470 pass, 1 fail (pre-existing) |
| M09 clean-room acceptance | Independent reviewer, headless Chrome 149 via CDP, 390×844 / 360×640 / 768×1024 / 1280 / 1440, real clicks and key events, axe-core, 20-scenario script (C1–C20), 4 personas | **PASS with 5 majors, 9 minors, 0 blockers**; 10/10 cost reconciliations exact |
| M10 defect remediation | All 5 majors fixed + 5 minors; re-verified in browser | 30 new remediation tests; 500/501 full suite; axe 0 violations on desktop default and desktop power-user |
| M11 release candidate | `npm run build`, `npm test` (before and after rebuild, and after docs commit), focused DeepSeek + analytics run, harness-only run, browser smoke on the fresh `dist` | Build exit 0 (58 pages, canonical OK, image budget OK); 501 tests / 500 pass / 1 fail (pre-existing); 135/135 DeepSeek + analytics; 356/356 harness; 0 console errors |

## 2. Test suite inventory

| File | Tests | Covers |
|---|---:|---|
| `tests/harness-cost-engine.test.js` | 129 | pure engine: presets, breakdown, ranges, validation, DeepSeek windows, subscriptions, hosting/electricity, fallback, busy month, comparisons, hidden-input isolation |
| `tests/harness-cost-ui.test.js` | 59 | state + URL codec, formatters, HTML builders, power-mode visibility, what-if parity, dimension cards, FAQ parity |
| `tests/harness-cost-static-content.test.js` | 11 | built HTML: h1/title/canonical, OG card, no-JS numbers and editorial, JSON-LD + visible FAQ parity, nav surfaces, forbidden copy |
| `tests/harness-cost-acceptance.test.js` | 87 | PROMPT §21: the 16 required scenarios, 5 independent reconciliations, double-count, subscription, hosting, units/currency, hidden inputs, comparison workload parity, ranges, recomputation on 17 controls, zero/extreme/invalid inputs |
| `tests/harness-cost-accessibility.test.js` | 18 | labels, fieldsets, ARIA tab pattern, error announcements, live region, focus rules, 44 px targets, reduced motion, responsive breakpoints, built HTML id/label/heading checks |
| `tests/harness-cost-analytics.test.mjs` | 9 | closed event set, wrapper, dedupe, enum-only values, resource links |
| `tests/harness-cost-integration.test.mjs` | 13 | Tools nav (3 surfaces), active state, related links, six blog backlinks, DeepSeek cross-link, every internal href resolves in `dist/`, sitemap |
| `tests/harness-cost-remediation.test.js` | 30 | M09 → M10 fixes (duplicate rows, Advanced leak, window context, persistent live region, add/remove activities, plan labels, copy, a11y, holiday note, restored-setup notice) |
| **Harness subtotal** | **356** | |
| `tests/deepseek-pricing.test.js`, `-static-content.test.js`, `-usage-windows-ui.test.js`, `analytics-instrumentation.test.mjs` | 135 | existing DeepSeek calculator and site analytics unchanged |

Full `npm test`: **501 tests, 500 pass, 1 fail, 0 skipped**. The single failure is `tests/popup-route-coverage.test.mjs` — pre-existing on `main` (`b4f682b`), unrelated to the calculator: three older blog posts have neither a popup campaign nor `showPopup: false`. Baseline before the sprint was 145 tests / 144 pass with the same failure.

## 3. Clean-room acceptance findings (M09) and their disposition (M10)

| ID | Defect | Disposition |
|---|---|---|
| M1 | Power-user editor rendered two identical "Work through a problem" rows with duplicate DOM ids | Fixed: distinct labels, occurrence-aware row keys and URL tokens; browser-verified 12 rows, 0 duplicate ids, $7.51 / $9.65 |
| M2 | Advanced (V3) settings kept inflating the default total after power mode was switched off | Fixed: gate on effective power state; direct `adv=on` link now yields the default total |
| M3 | Headline context still said "(off-peak)" with Mixed/Peak DeepSeek windows selected | Fixed: suffix derived from applied window (off-peak / mixed peak-off-peak / peak / custom schedule) |
| M4 | `aria-live` region was replaced on each re-render, so total changes were never announced | Fixed: persistent live node updated in place; MutationObserver confirmed same node + 1 mutation |
| M5 | No "+ Add an activity" control in the editor | Fixed: add (W01–W11, with the double-count rules enforced) and per-row remove, with URL round-trip |
| m1, m2, m5, m6, m7 | Repeated provider names in plan labels; missing space in copy; contrast/link/list/scroll-wrapper a11y; holiday note for custom schedule; notice when last setup restored | Fixed and verified |
| m3, m4, m8, m9, part of m5 | Whole-dollar headline rounding; some sub-44px touch targets; client JS 622 KB raw / 144 KB gzip; no per-field `aria-describedby` on advanced inputs; site-wide mobile header `.site-title` link name | Deliberate deferrals, rationale in `RELEASE-CANDIDATE.md` §6 |

Axe-core after remediation: **0 violations** on desktop default and desktop power-user; the only mobile violation is the shared Header `.site-title` link name (affects the whole site, not this page).

## 4. Cost reconciliation against the independent research reference

The reviewer in M09 ran its own configs through the Sprint 08 reference implementation (Python, separate codebase) and compared them with the values displayed by the built page:

| Scenario | Reference total (range) | Displayed (range) |
|---|---|---|
| Default (personal assistant, typical, existing computer) | $6.68 ($3.79–$11.36) | $6.68 ($3.79–$11.36) |
| Casual | $2.65 ($2.16–$3.51) | $2.65 ($2.16–$3.51) |
| Creator / researcher | $7.72 ($4.23–$13.83) | $7.72 ($4.23–$13.83) |
| Autonomous developer | $13.67 ($8.72–$23.18) | $14 ($8.72–$23.18) |
| Power user | $62.09 ($35.76–$110.42) | $62 ($36–$110) |
| Developer + standard VPS | $35.63 ($30.68–$45.14) | $36 ($30.68–$45.14) |
| Developer + powerful VPS | $59.63 ($54.68–$69.14) | $60 ($54.68–$69.14) |
| Personal assistant + ChatGPT Plus | $23.42 ($22.21–$25.36), extra $3.42 | $23.42 / $3.42 |
| Developer + Plus + standard VPS | $54.84 ($50.51–$63.30) | $54.84 ($50.51–$63.30) |
| Power user DeepSeek off-peak / mixed / peak | totals $62.09 / $74.60 / $122.13 | $62 / $75 / $122 |

Differences are display rounding only (headline totals in the $10–$999 band render as whole dollars; the breakdown keeps cents).

## 5. Browser smoke on the release-candidate build (M11)

Served from the fresh `dist/` with `astro preview`, driven by headless Chrome 149 via CDP:

- desktop 1280×900 default: **$6.68**, live region "$3.79 – $11.36 estimated range"
- desktop power user (`?p=power_user`): **$62**
- mobile 390×844 default: **$6.68**; power user: **$62**; no horizontal overflow (`scrollWidth == innerWidth`)
- 0 console errors / exceptions on all four loads
- `/tools/deepseek-usage-windows/` still loads and responds

## 6. Build gates

`npm run build` (exit 0): OG generation → Astro build → canonical check → image budget check.

- 58 pages built
- canonical: OK — every canonical, sitemap loc and robots entry uses notesfromtheloop.com
- image budget: OK — 58 pages, heaviest 0.99 MB (limit 2.5 MB page / 600 KB asset)
- new page: 105.7 KB HTML (23.6 KB gzip); CSS 27 KB; client JS 622 KB raw / 144 KB gzip; shared DeepSeek pricing module 14.7 KB
- JSON-LD on the page: `WebApplication`, `FAQPage` (6 questions matching the visible FAQ), plus site-wide `Person` and `WebSite`
- the default total `$6.68` is present in the static HTML (readers with JavaScript disabled get real numbers)
- sitemap includes `/tools/ai-harness-cost-calculator/`

## 7. Raw evidence layer (local, durable)

All raw logs, screenshots and reports live under the sprint evidence root on the agent's machine, one folder per card (`M01`–`M11`):

- M01 evidence ingestion and build data map; M02 blog/DeepSeek architecture review; M03 product and interaction spec; M04 engine and data report; M05–M07 build checkpoints; M08 test reports and TAP logs; M09 acceptance report, axe JSON, ~50 browser screenshots; M10 fix log, browser verification JSON, axe JSON, screenshots; M11 build log, three full test logs, browser state JSON, screenshots.
- Evidence is not uploaded here in full (large binary screenshots, raw TAP). The summaries above are derived from those files; the top-line numbers are reproducible with the commands in `MAINTENANCE.md` §"Tests".
