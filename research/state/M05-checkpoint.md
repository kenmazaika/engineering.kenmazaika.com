# M05 — Default Experience UI: Astro page + CSS + client script (V2)

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M05 · **Board task:** `t_8390d6dd` · **Author:** felix
**Date:** 2026-12-25 (PST)
**Repo/branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/sprint`
**Evidence copy:** `/home/matthew/wiki/projects/manfruit/evidence/M05/` (`M05-checkpoint.md`)
**Companion:** `research/state/M05-checkpoint.md`

## What was delivered

| File | Role |
|---|---|
| `src/pages/tools/ai-harness-cost-calculator.astro` | Tool page: intro band, V2 setup (harness → profile → intensity → background → activities editor → route picker → hosting picker → subscription → CTA), results, breakdown, limits, editorial sections, FAQ, Orbit, related, newsletter; build-time static snapshot + client script. |
| `src/styles/ai-harness-cost-calculator.css` | Page-scoped `.hc-*` styles on global tokens only (no `.dw-*` reuse, `global.css` untouched). |
| `src/lib/harness-cost-ui.js` | Pure UI module shared by build + client: state defaults/normalisation, URL codec (`?h,p,i,b,w,m,s,plan,paid,hst,own,pw,win,mode`), `computeResults()` (buildEngineConfig → validateInputs → calculate), formatters (§8.8), HTML builders (chips, editor rows, route rows/plan rows, hosting cards, headline, cost lines, breakdown, assumptions table, warnings, subscription details, FAQ), route previews via `compareModelRoutes`, profile anchor rows. |
| `tests/harness-cost-ui.test.js` | 41 tests: formatting, band table, URL round-trip/refusals, Appendix A + profile anchors + busy month + hidden-V3 isolation through the UI state, HTML builders, FAQ parity, forbidden copy. |
| `tests/harness-cost-static-content.test.js` | 10 dist tests: one h1, title, canonical, OG 1200×630 JPEG <600 KB, default numbers without JS, editorial sections, JSON-LD + visible FAQ parity, nav surfaces, disabled controls + fallback, forbidden copy, sitemap. |
| `public/images/og/ai-harness-cost-calculator.jpg` + `scripts/generate-harness-og.mjs` | Hand-generated 1200×630 JPEG OG card (51.5 KB). |
| `src/components/Header.astro` | One `tools[]` entry (`AI Harness Cost`) + a scoped `@media (min-width:1080px)` gap tighten so the three-tool inline row no longer wraps the title/"Start here". |

No other page, style, DeepSeek file, `global.css`, `package.json` or build-chain file was changed. Nothing pushed or deployed.

## Behaviour implemented (PRODUCT-SPEC §4–§8, V2 scope)

- **Harness** (OpenClaw / Hermes / Both) is a filter/copy input only — verified it never changes the total.
- **Profile** chips (6, with subtitles) replace preset rows, reset intensity to Typical, re-derive background and hosting. **Custom** copies the current rows as editable.
- **Intensity** Light/Typical/Heavy scales only un-edited preset rows (never scheduled rows) with the assumption note revealed when not Typical.
- **Background work** select (`ask`/`daily`/`frequent`) with the live scheduled-work cost line.
- **Activities editor** (`<details id="activities">`): "Work you ask it to do" / "Work it does automatically", per-row frequency band select + custom numeric input, exact unit counts, row cost, editor header, reset-to-preset, footer total + "Apply my activities".
- **Route picker** (`#route`): API models tab with engine-computed per-route model cost + range for the current workload, premium/freshness/suitability notes, "Subscriptions & local" tab with grouped plans (null-priced plans hidden, "allowance not published").
- **Hosting picker** (`#hosting`): primary cards + "More hosting options" (CFG-06/08), ownership opt-in, electricity line.
- **Subscription**: switch + plan select + "I pay for this now"; routing summary, total/incremental pair, allowance warning, pay-back callout, API-only comparison.
- **Results**: headline total + range + ESTIMATE chip + check date + "What does this mean?"; cost lines with share bar and `LLM only` sub-line (+ hardware line in/out of total); warnings (engine + hosting share/vps/sleeps/payback/freshness/supporting share); usage box; provenance; breakdown ordered by cost; "Show exact workload assumptions" table; range explanation; "Not modelled" list.
- **Editorial (§17)**: what it costs to run a harness (5-profile table computed at build), why bills differ, autonomy economics ($7.59/$7.08/$5.24 scope rule), caching (98.28%→95% = +117%), APIs vs subscriptions ($65.22 vs $20), forgotten costs (43 GB, $15.98), model suitability (no ranking), price reference (routes/hosting/supporting), how these estimates were built (can/can't establish), FAQ.
- **No-JS**: controls ship `disabled`, `<noscript>` fallback note, every result/table/editor row/FAQ present as static HTML.
- **State**: URL → localStorage (`nfdl.harness.state.v1`) → defaults; unknown/invalid URL values dropped with a one-line notice; prohibited route → refusal notice + default; `history.replaceState` keeps the link shareable; "Copy scenario link" with status.
- **A11y**: native radios/selects/checkboxes with labels, fieldsets/legends, panels are native `<details>` (keyboard, Esc closes and returns focus), focus restored across re-renders, `aria-live` only around the headline and silent on first render, 44 px targets, tabular numerals, `role="img"` share bar with sentence label.

## Verification (2026-12-25)

- `node --test tests/harness-cost-ui.test.js tests/harness-cost-static-content.test.js tests/harness-cost-engine.test.js` → **180 tests, 180 pass**.
- DeepSeek + analytics suites → **135 tests, 135 pass**.
- `npm run build` → 58 pages; canonical gate OK; image-budget gate OK (heaviest 0.99 MB, unchanged).
- Full `npm test` → **325 tests, 324 pass, 1 fail** — only the pre-existing `tests/popup-route-coverage.test.mjs` failure (baseline unchanged).
- Real browser (headless Chrome, raw CDP against `astro preview`): default `$6.68` / `$3.79 – $11.36`; harness→Hermes unchanged; casual → `$2.65` and auto host `CFG-01`; heavy → `$10`; background ask → `$5.51`; `CFG-04` → `$28.64` + "Hosting is 84%…" warning; subscription → `$23.42` / extra `$3.42`; route GPT-6 Luna → `$7.14`; row edit W01 → several/day → `$6.03` + `?w=W01%3A60`; deep link `?p=power_user&hst=CFG-05` → `$108`; prohibited route → default + refusal notice; reload without query restores from localStorage; 0 console errors. Screenshots at 390 / 1280 / no-JS reviewed (no horizontal overflow at 360/390/768/1280).
- Fixed during verification: escaped HTML in Astro expressions (`set:html`), `unitsForFrequencyBand` export, preset-row materialisation on first edit, hosting price column clipping on mobile, pick-summary grid, header nav wrap with the third tool, "per hour" copy in editorial (S8).

## Decisions / deviations

1. **Panels are native `<details>`** (inline expansion, D7) instead of JS-toggled `hidden` sections: keyboard/Esc and no-JS come for free and the open state survives innerHTML re-renders.
2. **Range formatting** keeps cents when both ends are under $100 (`$3.79 – $11.36`, `$22.21 – $25.36`) and uses the whole-dollar rule above (`$35 – $177`) — needed for the S6 default-scenario string and the compare cards.
3. **Plan headline and pay-back callout use exact cents** (`$23.42`, `$65.22`) to compare with the plan price, as in mockup 8627 / M01-F08; all other >$10 values follow §8.8.
4. **Local model is listed in the API models tab** (PRODUCT-SPEC §5.6 row 9) and priced from `routePreviews`.
5. **Invalid units from state are clamped to 0** in `normalizeState` (no NaN, no crash); the custom-frequency input blocks negatives with `aria-invalid` + notice.
6. **Header gap tighten** added in `Header.astro`'s scoped `<style>` (global.css untouched) because a third Tools item wrapped the site title at ≥1080.

## Open items for later cards

- **Client JS budget (M06/M07):** the page's client bundle is **540 KB** because it imports the full `harness-cost-data.js` (~468 KB: suitability 95 KB, sources 63 KB, rateLimits 43 KB, models 36 KB). M04 flagged this; M06 (V3) will need suitability/rate limits, so the fix is a generated slim client dataset or a split reference module before M09 C16 (≤150 KB).
- **Four dimension cards** (COST/CAPACITY/CAPABILITY/INFRASTRUCTURE) and compare blocks are left to M06, which owns suitability/capacity copy and comparisons.
- **Analytics**: `harness_cost_view` / `_change` / `_route_change` / `_section_open` / `_copy_link` are emitted via `window.ntflTrack` with a dedupe set; the analytics test card should pin them.
- **M07**: contextual blog links, DeepSeek cross-link, and re-checking the header at 1080–1120 px.
