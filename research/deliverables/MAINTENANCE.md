# AI Harness Cost Calculator — Maintenance Guide

**Sprint:** Manfruit · **Card:** M11
**Tool path:** `/tools/ai-harness-cost-calculator/` in `kenmazaika-blog`
**Last updated:** 2026-12-25 (prices verified 2026-12-23/24; dataset `as_of` 2026-12-24)

This is the "how do I change it later" guide. The rule of thumb: **prices and provider facts are generated from the research bundle; modelling assumptions are hand-written tables in the generator; presentation copy lives in the UI module; nothing else should hold numbers.**

---

## 1. Where everything lives

| Concern | File | Notes |
|---|---|---|
| **All prices, models, providers, access routes, plans, hosting, supporting services, time rules, rate limits, suitability, sources, usage profiles, workload benchmarks** | `src/lib/harness-cost-data.js` | **Generated** (data only, no logic). One export: `HARNESS_COST_DATASET` plus a few named conveniences (`HARNESS_COST_META`, `HARNESS_CURATED_ROUTES`, `HARNESS_WARNING_RULES`, …). Do not hand-edit. |
| **Generator for the above** | `research/scripts/build-harness-cost-data.mjs` | Reads the research bundle JSON files and writes `src/lib/harness-cost-data.js`. Contains the hand-transcribed `M03_TABLES` block (see §4). |
| **Research bundle (source of truth for pricing)** | `/home/matthew/wiki/projects/agent-cost-research/deliverables/datasets/bundle/*.json` | Sprint 08 R14 bundle (`R14-bundle-1.0.0`), 282 sources. Path can be overridden: `node research/scripts/build-harness-cost-data.mjs <bundleDir> <outFile>`. |
| **Calculation engine** | `src/lib/harness-cost-engine.js` | Pure, deterministic, no DOM/clock. `ENGINE_VERSION = '1.0.0'`. Exports `calculate()`, `validateInputs()`, `buildEngineConfig()`, `profilePreset()`, `frequencyBandForUnits()`, `queueUnitsForW09()`, `sprintUnits()`, `electricityFromWatts()`, `hostingCost()`, `supportingCost()`, `compareModelRoutes()`, `compareScenarios()`, `powerEnabled()`. |
| **DeepSeek peak/off-peak + holiday adapter** | `src/lib/harness-cost-deepseek.js` | Imports `src/lib/deepseek-pricing.js`. Never copy windows or holidays into the harness dataset. |
| **DeepSeek windows, prices, holiday calendar** | `src/lib/deepseek-pricing-data.js`, `src/lib/deepseek-pricing.js` | Shared with the existing DeepSeek Usage Windows tool. Dataset version `2026.12.16`; Chinese holidays verified through **2027-12-31**. |
| **UI string builders, state (URL + localStorage), copy, FAQ** | `src/lib/harness-cost-ui.js` | Pure functions shared by the Astro build render and the browser script: `defaultState()`, `normalizeState()`, `encodeState()`/`decodeState()`, `effectiveState()`, `computeResults()`, `provenanceInfo()`, `faqEntries()`, all `*HTML()` builders and formatters (`formatUsd`, `formatUsdRange`, …). `UI_VERSION = '1.0.0'`. |
| **Page shell** | `src/pages/tools/ai-harness-cost-calculator.astro` | Title, description, JSON-LD (`WebApplication` + `FAQPage`), HTML, client `<script>` (init, event handlers, analytics, URL sync). |
| **Styles** | `src/styles/ai-harness-cost-calculator.css` | `.hc-*` classes scoped under `.hc-page`; reuses `global.css` tokens. Pure-CSS charts, tabular numerals. |
| **OG card** | `public/images/og/ai-harness-cost-calculator.jpg` (1200×630) | Regenerate with `node scripts/generate-harness-og.mjs`. |
| **Fixtures** | `tests/fixtures/harness-cost-fixtures.json` | Reference cases (R14 + M01 anchors). Hard-coded expected amounts. |
| **Tests** | `tests/harness-cost-*.test.{js,mjs}` (8 files, 356 tests) | Engine, UI, static/dist, analytics, §21 acceptance, accessibility, integration, M10 remediation. |
| **Design + spec** | `research/PRODUCT-SPEC.md`, `research/ENGINE.md`, `research/BLOG-ARCHITECTURE.md` | What each control maps to in the engine, user-facing wording rules, blog conventions. |

Sources and dates are **in the data**: `HARNESS_COST_DATASET.sources` (282 entries with URL/path + retrieval date) and `HARNESS_COST_DATASET.meta` (`bundleVersion`, `asOf`, `pricingVerifiedAt: '2026-12-24'`, counts). The page shows "prices checked <pricingVerifiedAt>" and the DeepSeek version/holiday coverage through `provenanceInfo()`.

---

## 2. Update prices, plans, or provider facts

1. Refresh the Sprint 08 research bundle (new `as_of`, provider pages re-fetched, source rows updated) at `/home/matthew/wiki/projects/agent-cost-research/deliverables/datasets/bundle/`.
2. Regenerate the data module:
   ```bash
   cd /home/matthew/kenmazaika-blog
   node research/scripts/build-harness-cost-data.mjs
   ```
3. Review the diff of `src/lib/harness-cost-data.js` — every changed price, plan, model, route, hosting row, supporting-service row and suitability cell shows up as a data diff. Nothing was hand-copied, so a changed provider price does **not** require a UI change.
4. If the provider list or model set changed in ways that affect what the UI offers, check the curated lists in §4 (`curatedRoutes`, `fallbackModels`) and the `HOSTING_ORDER_*` / profile choices in `harness-cost-ui.js` (§5).
5. Re-run the tests (§6). Fixtures and the §21 acceptance tests hold hard-coded expected totals on purpose: when prices genuinely change, those numbers **should** fail until you re-derive them from the independent reference (`/home/matthew/wiki/projects/agent-cost-research/deliverables/evidence/R14/scripts/calc_reference.py` + `test_cases.json`) and update the fixture file. Never "fix" a failing fixture by copying the engine's own output.

**Metadata / dates.** `meta.pricingVerifiedAt`, `meta.asOf`, `meta.sourceCount` and `meta.counts` are computed by the generator from the bundle; update the bundle's `as_of`/`verifiedDate` fields rather than editing `meta` by hand. `meta.deepSeekPricingModule` records the DeepSeek dataset version and holiday horizon; the parity test fails if the DeepSeek rate rows in `harness-cost-data.js` drift from `PRICING_DATASET`.

---

## 3. Add or remove a provider, model, access route, or plan

Everything is data-driven from the bundle:
- **API prices:** `pricing.json` → `priceRows` (per 1M tokens: input, output, cache read, cache write windows, context window, max output, concurrency, `changesOn`/`effectiveFrom`, sourceIds, verifiedDate, confidence).
- **Other pricing rows / time rules:** `other_pricing_rules.json`, `time_dependent_pricing.json` → `otherPricingRows`, `timeRules` (peak windows, long-context cliffs, cache-write tiers).
- **Models + capability:** `models.json` → `models` (display name, provider, price regimes/row ids, context, suitability option, known weaknesses, best-fit cells, per-harness support).
- **Access routes + policy:** `access_methods.json`, `framework_compatibility.json` → `accessRoutes`, `frameworkCompatibility` (official vs subscription-supported vs unsupported; `policyRisk`; agent-usable flag).
- **Subscriptions:** `subscription_plans.json` → `plans` (monthly price, included API credits, `allowanceQuantified`; **never** derive tokens from a plan price — unpublished allowances stay `null` with a note).
- **Suitability matrix:** `capability_suitability.json` → `suitability` (options + 220 cells).
- **Capacity / limits:** `rate_limits_quotas.json` → `rateLimits` (tiers, RPM/TPM, spend caps).

After regenerating:
1. **To offer a model as a selectable route in the UI**, add it to `M03_TABLES.curatedRoutes` in the generator (`routeKey`, `provider`, `model`, `regime`, `label`, `subLine`, `tab: 'api' | 'local'`, `premium`, optional `suitabilityNote`/`freshness`/`note`) and re-run the generator. The route cards, comparisons, URL state (`?r=`) and headline context all read `curatedRoutes`.
2. **To offer a subscription plan**, add its `planId` to the plan list the UI renders (see the plan table builder in `harness-cost-ui.js`) if the default provider-scoped list does not already include it.
3. **Fallback models for the "plan exhausts → API fallback" line** live in `M03_TABLES.fallbackModels` (per provider; `null` where there is no sensible fallback).
4. **DeepSeek price changes** go through `src/lib/deepseek-pricing-data.js` (shared with the DeepSeek tool) — update that dataset + its snapshot provenance, then re-run the parity test. Do not add a second copy of DeepSeek rates.
5. **A scheduled price change** (e.g. Gemini 3.8 Flash doubles 2027-01-01) is carried in the pricing row's `changesOn` and surfaced via `curatedRoutes[].freshness`; revisit it after the effective date and regenerate.

---

## 4. Update workload models, usage profiles, frequency bands, intensity, limits copy

The modelling tables the calculator needs beyond the research bundle are hand-transcribed in `M03_TABLES` inside `research/scripts/build-harness-cost-data.mjs` (they mirror `research/PRODUCT-SPEC.md`). Edit the generator and re-run it — never edit `src/lib/harness-cost-data.js` directly.

| What | Key in `M03_TABLES` | Effect |
|---|---|---|
| Frequency band → units/month mapping | `frequencyBands`, `frequencyBandSelection` (`toleranceBelow: 0.75`, `toleranceAbove: 1.4`) | Which "About once a week / Daily / …" option a units count maps to. |
| Light / Typical / Heavy scaling | `intensity` (`scalableWorkloads`, `excludedWorkloads` — W03/W04/W05 excluded) | Scales un-edited preset rows only; hosting, subscriptions and electricity never scale. |
| Background work presets | `background` (`ask`/`daily`/`frequent` → W03/W04/W05 units) + `defaultByProfile` | Sets the W03–W05 rows when a profile loads. |
| Continuous work / queue mapping | `queuePresets` (one small task per active hour, `weeksPerMonth: 4.33`, fill multiplier, hour buckets) | Converts "how long workers run" into W09 units. There is deliberately no $/hour anywhere. |
| Long-horizon sprints/projects | `sprintOptions` (kinds, sizes → W09/W10/W11, durations, frequencies) | Duration affects scheduling/capacity only, never price multipliers. |
| Worker-count buckets | `workerBuckets` (1–2, 3–4, 5–9, 10+ with rate-limit pressure and hosting notes) | Capacity guidance in V3. |
| DeepSeek window choices | `peakModes` (`off_peak`, `mixed_uniform`, `peak`, `schedule`) | Which DeepSeek price window applies. |
| Busy-month multiplier | `busyMonth` (`2.2` ×, ASSUMPTION) | "What a busy month looks like". |
| Electricity formula | `electricityFormula` (watts / 1000 × 24 × 30.4 × $/kWh) | Hosting electricity line (default 15 W → $2.04/mo). |
| Curated UI routes | `curatedRoutes` | Model choices (see §3). |
| Fallback models | `fallbackModels` | Plan-exhaustion fallback line. |
| Warning copy | `warningRules` (`W-01`…`W-15`: capacity, cost, policy warnings keyed by trigger) | The plain-language caveats shown with results. |

**Usage profiles** (`casual_assistant`, `personal_assistant`, `solo_creator_researcher`, `autonomous_developer`, `power_user`) come from the bundle's `usage_profiles.json` → `HARNESS_COST_DATASET.profiles` (mix of activities, units per month, low/typical/high range, anchor notes). To change a preset, edit the bundle and regenerate; then update the profile anchor expectations in `tests/harness-cost-engine.test.js` only if the change is intentional.

**Limits / capabilities copy** (rate limits, plan allowances, long-context cliffs, policy risk) is rendered from `rateLimits`, `plans[].allowanceNote`, `timeRules`, `accessRoutes[].policyNotes` and `frameworkCompatibility` — all bundle data.

---

## 5. Presentation and copy

- **Labels, option lists, defaults, URL encoding:** `src/lib/harness-cost-ui.js` (`HARNESS_CHOICES`, `PROFILE_CHOICES`, `INTENSITY_CHOICES`, `HOSTING_ORDER_PRIMARY` / `HOSTING_ORDER_MORE`, `POWER_WINDOWS`, `SUPPORTING_MODES`, `defaultState()`, `encodeState()`/`decodeState()`).
- **Headlines / ranges / evidence labels:** `harness-cost-ui.js` (`formatUsd`, `formatUsdExact`, `formatUsdRange`, `summaryLine`, `usageSentence`, `routeShortLabel`). Whole-dollar display for $10–$999 is intentional (PRODUCT-SPEC §8.8); exact cents stay in the breakdown and the subscription pair.
- **FAQ + JSON-LD:** `faqEntries()` in `harness-cost-ui.js` feeds both the visible FAQ and the `FAQPage` schema, so they cannot drift. Edit once there.
- **Editorial sections** (why bills differ, autonomous economics, caching, APIs vs subscriptions, costs people forget, suitability, price reference, methodology) are rendered in `ai-harness-cost-calculator.astro` from the data + UI helpers. If you add a section, give it an `id`, an `h2`, and keep the static HTML complete without JS.
- **Page title/description/OG alt:** top of `ai-harness-cost-calculator.astro` (`pageTitle`, `pageDescription`). Keep title ≤ 68 chars (the dist test asserts it).
- **Styles:** `src/styles/ai-harness-cost-calculator.css` — page-global `.hc-*` namespaced classes (Astro scoped styles cannot reach client-rebuilt markup). Reuse `--color-*`, `--font-*`, `--border-radius` tokens; do not reuse `.dw-*`.
- **URL state / localStorage:** keys are `nfdl.harness.*`; the URL query is the shareable state. Current params: `h` harness, `p` profile, `i` intensity, `b` background, `w` activity overrides (`W07:20`, occurrence-aware `W02~2:20`), `m` route key, `s`/`plan`/`paid` subscription, `hst` hosting, `own` existing-hardware opt-in, `pw` power mode, `q`/`pr`/`sp`/`wk`/`am` V3 queue/projects/sprint/workers/autonomous model, `win` or `sd` DeepSeek price window / custom schedule, `adv` advanced assumptions, `fb`/`fbm` fallback share/model, `mode=busy`. Every param is written by `encodeState()` and read by `decodeState()` with validation (unknown keys and out-of-range values drop with a notice; a prohibited route falls back to the default with a refusal notice). Any new state field must be added in both, in `normalizeState()`, and covered by a URL round-trip test.

---

## 6. Tests and rebuild

```bash
cd /home/matthew/kenmazaika-blog
npm run build     # prebuild image optimisation → generate OG → astro build → canonical gate → image-budget gate
npm test          # node --test --test-concurrency=1 over tests/
```

- **Always `npm run build` before `npm test`**: `tests/harness-cost-static-content.test.js` and `tests/deepseek-static-content.test.js` read `dist/` and **skip silently** when `dist/` is missing.
- Targeted runs:
  ```bash
  node --test tests/harness-cost-*.test.js tests/harness-cost-*.test.mjs   # 356 tests
  node --test tests/deepseek-pricing.test.js tests/deepseek-static-content.test.js \
                tests/deepseek-usage-windows-ui.test.js tests/analytics-instrumentation.test.mjs  # 135 tests
  ```
- **Known pre-existing failure:** `tests/popup-route-coverage.test.mjs` fails on three public posts that lack a popup campaign or `showPopup: false` (`how-to-upgrade-openclaw-without-getting-locked-out`, `orbit-a-workspace-for-you-and-your-agent`, `vnc-from-my-phone`). It predates the calculator; the sprint baseline is 500/501 pass. Fix it separately (add each post to `src/lib/popup-routes.ts` or set `showPopup: false` in frontmatter), not as part of a calculator change.
- **Build gates that will stop you:**
  - `scripts/check-canonical-build.mjs` — every canonical, `og:url`, sitemap loc and robots entry must use `https://notesfromtheloop.com`.
  - `scripts/check-image-budget.mjs` — no image file over 600 KB, no page over 2.5 MB of fallback images.
- **If you change data or prices**, expect fixture/anchor tests to fail until you re-derive the expected values from the independent research reference — that is the intended guardrail.
- **Browser check after UI changes:** build, `npm run preview`, then load `/tools/ai-harness-cost-calculator/` at 1280×900 and 390×844; confirm the default total ($6.68 at 2026-12-24 prices), power-user total ($62 displayed), no console errors, and `document.documentElement.scrollWidth === window.innerWidth` on mobile.

---

## 7. Linking, navigation and deploy

**Discovery surfaces**
- **Header Tools list:** one entry per tool in the `tools[]` array at the top of `src/components/Header.astro` (`label`, `href`, `active: pathname.startsWith('/tools/…')`). The same array renders the desktop inline group (≥1080 px), the desktop `<details>` disclosure and the mobile menu, and it already carries `data-track-placement="nav"`.
- **Related reading:** each tool page has a hand-written `nav.related-posts` block; DeepSeek's block links here and this page's block links DeepSeek and the cost/model posts.
- **Blog contextual links:** one sentence each in `cost-to-run-an-agent`, `best-ai-model-for-agent-work`, `my-175-ai-agent-rig`, `my-default-model-stack-for-ai-agent-work`, `a-feature-that-makes-your-agent-show-its-receipts`, `how-do-you-throw-something-at-an-agent-for-nine-hours`. These are plain markdown edits and can be reverted independently.
- **There is no `/tools/` index page.** Do not add a link to one.
- **Sitemap:** automatic for any page under `src/pages/`; do not add the tool to `HIDDEN_PATHS` in `src/consts.ts`.

**SEO surface** (verified in M07/M11): canonical, 47-char title, 161-char description, 1200×630 OG image, `WebApplication` + `FAQPage` JSON-LD built from `faqEntries()`, and all reference tables/FAQ rendered in static HTML without JS.

**Deploy (requires authorization; M11 did not deploy)**
```bash
cd /home/matthew/kenmazaika-blog
git checkout main && git merge --ff-only manfruit/sprint     # or open a PR
npm run deploy    # build + canonical gate + image gate + wrangler deploy
```
Never run a bare `wrangler deploy` (AGENTS.md): it would skip the gates. The Worker (`worker/index.js`) and `wrangler.json` were not changed by this sprint. After deploy, verify `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/` returns 200 with its canonical URL and that the DeepSeek tool still loads.

---

## 8. Quick reference: data flow

```
research bundle JSON  ──►  research/scripts/build-harness-cost-data.mjs  ──►  src/lib/harness-cost-data.js
                                    (M03_TABLES: frequency/intensity/         (HARNESS_COST_DATASET, data only)
                                     background/queue/sprint/worker/
                                     peak/busyMonth/electricity/
                                     curatedRoutes/fallbackModels/warnings)
deepseek-pricing-data.js ──► deepseek-pricing.js ──► harness-cost-deepseek.js ─┐
                                                                                ▼
                                              harness-cost-engine.js  (calculate → totals, range, breakdown, warnings)
                                                                                │
                     state (URL ? … + localStorage nfdl.harness.*)               │
                     harness-cost-ui.js (encode/decode, builders, copy, FAQ) ◄───┤
                                                                                ▼
                            ai-harness-cost-calculator.astro (build-time render + client init)
                                                                                ▼
                                      dist/tools/ai-harness-cost-calculator/index.html
```
