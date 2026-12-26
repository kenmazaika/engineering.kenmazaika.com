# A03 — Implementation notes: immediate answer, three-control estimator, live result

**Card:** A03 (implementation) · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum`
**Code commit:** `6b94d6a` ("A03: immediate answer, three-control estimator and live whole-dollar result")
**Spec followed:** `research/addendum/REDESIGN-SPEC.md` §1–§4, §7.2 (breakdown/driver only), §11 + `COPY-DECK.md` CD-1…CD-4.
**Engine/data:** byte-identical to the A01/A02 baseline — `harness-cost-engine.js` `6380dbcd…`, `harness-cost-data.js` `7e3ea5e5…`, `harness-cost-deepseek.js` `023b1cc6…`. No calculation math changed.

Audience: **A04** (comparison), **A05** (Customize), **A06** (breakdown/recommendations/editorial), **A08** (regression/a11y), **A09** (acceptance). Where this deviates from A02's spec, the deviation is listed in §8 with the measurement that forced it.

---

## 1. What shipped

| Area | Change |
|---|---|
| **Immediate answer** (`#the-answer`) | New section directly after the hero/intro. CD-2.1 headline ($6–$200 framing), CD-2.2 qualifications (premium / very light / heaviest), "My own measured spending" card with ~$49 (90 days) and ~$131 (December run rate) computed from `DATASET.observedActuals.monthlyLedgerEstimates`, CD-2.5 qualification visible, CD-2.6 anchor to the estimator, CD-2.7 provenance line (the old `.hc-basis` left the intro band). |
| **Primary estimator** (`#build-your-setup`) | Exactly three fieldsets, 15 radios, no select / switch / submit: **usage** (6 tiles → existing presets), **model** (7 chips in Budget/Premium rows + "Currently:" line + link opening the full list), **hosting** (existing computer / cloud VPS with data-driven assumption lines). Help lines, the `Customize my setup ↓` link and one note when a non-primary host is active. No harness decision, no tokens/sessions/decimal counts. |
| **Live result** (`#your-monthly-cost`) | `<aside>` in a two-column grid (controls left, result right, sticky only ≥1100 px and only inside that grid) or directly beneath on phones (no sticky). One large whole-dollar total, one whole-dollar range, scenario context, ESTIMATE chips + "What does this mean?" legend, four included rows (Model usage / Subscriptions / Hosting & electricity / Additional services) that sum to the total, cost-driver sentence, `Copy scenario link`, and `See the numbers ›` holding the exact cost lines (`costLinesHTML`), per-activity breakdown, fit cards and provenance. |
| **Everything else** | The old primary controls (harness, profile chips, intensity, background, activities editor, route picker, hosting picker, subscription block, power switch), the V3 containers and the assumptions table now live inside one collapsed `<details id="customize" data-hc-panel="customize">` placed after `#compare`. Nothing was deleted; A05 restructures it into the nine groups. |
| **Engine side-effects** | DeepSeek route chips keep the pricing window in sync (`power.priceWindow` follows the off-peak/peak chip); they never set `power.explicit`. |
| **Analytics** | No new event names. `harness_cost_change` gains `usage` (option id) and reuses `hosting`; `harness_cost_route_change` unchanged; dedupe/debounce and the `harness_cost_view` shape untouched. |
| **Unlisted / SEO** | No metadata, canonical, OG, JSON-LD, FAQ, `HIDDEN_PATHS`, `noindex` change. No new images (hero unchanged). No links to or from other pages. No deploy. |

### Files

- `src/lib/harness-cost-ui.js` — new pure exports: `USAGE_OPTIONS`, `MODEL_CHIPS`, `MODEL_GROUPS`, `usageOptionLabel`, `usageOptionFor`, `applyUsageOption`, `formatUsdWhole`, `formatUsdRangeWhole`, `wholeDollarParts`, `usageTilesHTML`, `modelChipsHTML`, `hostingTilesHTML`, `hostingCustomNote`, `includedBreakdown`, `includedHTML`, `costDriver`, `costDriverSentence`, `resultLiveHTML`, `measuredSpending`. `resultsLiveHTML` now returns `resultLiveHTML` (the old `headlineHTML` is kept for its existing pure tests).
- `src/pages/tools/ai-harness-cost-calculator.astro` — answer block, new estimator, result aside, interim `#customize`, render regions, handlers (`usage`, `hosting-quick`, route→window), error copy in the live region.
- `src/styles/ai-harness-cost-calculator.css` — answer, tile/chip controls (44 px), estimator grid, included rows, driver, customize summary, first-viewport budget (hero cap, intro band, h1/deck) and desktop-only sticky.
- `tests/harness-cost-a03.test.mjs` — **46 new tests** (§0.4 totals, precision, included reconciliation, cost driver, measured spending, chips/tiles, built-page DOM counts and first-screen content).
- `tests/harness-cost-accessibility.test.js`, `tests/harness-cost-static-content.test.js`, `tests/harness-cost-ui.test.js`, `tests/harness-cost-acceptance.test.js` — copy/behaviour assertions updated exactly as A02 §11.3 listed (legends, whole-dollar primary copy, subscription pair, `/estimated range/i`, `.hc-tool` width, `.hc-intro` width).

---

## 2. Verification (all run on `6b94d6a`)

| Check | Result |
|---|---|
| `npm run build` | exit 0 · 58 pages · canonical gate OK · image budget OK (heaviest page 0.99 MB) |
| `node --test tests/harness-cost-*.test.*` | **399 tests, 399 pass, 0 fail** (353 pre-existing + 46 new) |
| `npm test` | 544 tests, 543 pass, **1 fail = the known pre-existing `tests/popup-route-coverage.test.mjs`** |
| Engine/data hashes | identical to A01 `CODE-AND-DATA-INVENTORY.md` and A02 `VERIFICATION.md` |
| Working tree | clean after the code commit |

### Interactive checks in real Chrome (CDP, built page served locally)

Desktop 1440×900, default load:

- 3 fieldsets, 15 radios, 0 selects in `#build-your-setup`; total `$7`, range `$4 – $11`, driver "Conversations and everyday questions make up 70% of your estimated model bill.", included rows `$5 / none / $2 / free tiers`.
- Clicking `#hc-usage-heavy` → `$115`, `$67 – $203`, "Autonomous work is 59%…", included `$113 / none / $2 / free tiers`, URL `?p=power_user&i=heavy`, focus stays on the radio.
- `gpt-6-2-sol` chip → `$2,400`, `$1,400 – $4,200`; `deepseek-flash-peak` chip → `$228`, `$132 – $404`, URL `…&m=deepseek-flash-peak&win=peak` (window kept in sync, round-trips to 227.53); back to the off-peak chip → `$115`, URL drops `win`.
- `CFG-04` tile → `$137`, `$89 – $225`, included hosting `$24` captioned "electricity included", URL `&hst=CFG-04`.
- `#compare` re-renders with each change (old compare cards today; A04 replaces them).
- Arrow keys move within the usage radiogroup (native radios) and the total updates; Tab from `Estimate your own setup ↓` → provenance link → usage radio → model radio → "All models and payment options ›".
- No-JS (script execution disabled): total `$7`, range `$4 – $11`, driver sentence, 4 included rows, 15 disabled radios, fallback paragraph, answer block present.

Mobile 390×844:

- Result panel `position: static`; zero sticky elements anywhere on the page; no horizontal overflow at 390 or 375 px; minimum tile height 44 px across the 15 tiles/chips.
- Tapping a usage tile from the result panel changes `$7 → $115` with `window.scrollY` unchanged (no scroll, no jump).

### Measured first-viewport numbers (1440×900 / 390×844, fonts loaded)

| Check (A02 §2.3) | Target | Desktop | Mobile |
|---|---|---|---|
| `.hc-masthead-img` height | ≤380 / ≤230 | **234** | **219** |
| Top of `#the-answer` | ≤700 / ≤620 | **639** | **612** |
| Bottom of CD-2.5 qualification | ≤900 / ≤844 | **889** ✅ | **965** ❌ (see §8.2) |
| `#build-your-setup` section top | — | 1067 | 1272 |
| Controls top | ≤980 / ≤760 | **1171** ❌ | 1272 |
| Result top | ≤1150 desktop / controls+750 mobile | **1171** ❌ (21 px over) | 2709 (= controls + 1437) |
| Sticky | none <1100 px | sticky inside grid (unpins at section end) | none |

A02's y-targets were written before the answer block existed: answer top ≤700 **and** controls ≤980 leaves 280 px for a 440 px block (heading + qualifications + measured card + CTA + provenance). Something had to give, and the answer block is the addendum's first criterion, so the estimator and result moved down by ~190 px on desktop. What the targets were protecting still holds: on desktop the result column is sticky inside the 600 px grid, so changing any control keeps the total on screen; on a phone the result is directly under the last tile and updates in place with no scroll jump.

Mobile result top is measured after the whole controls column. The "controls top + 750" target assumed a shorter control stack; the estimator is 1437 px tall on a phone because six usage tiles + seven chips + two host tiles are full-width touch targets (44–52 px). A visitor still reaches the result in one short scroll after the last tile.

---

## 3. Screenshots (`evidence/A03/screenshots/`)

| File | What it shows |
|---|---|
| `desktop-1440x900-first-viewport.png` | Hero, h1, deck and the immediate answer block in one screen |
| `desktop-estimator-and-result.png` | Default estimator: three controls + live result beside them |
| `desktop-estimator-heavy-sol.png` | Heavy + GPT-6.2 Sol: `$2,400`, included rows, driver |
| `desktop-1440-full-page.png` | Whole page (desktop) |
| `mobile-390x844-first-viewport.png` | iPhone first screen: framing + "About $49 a month…" |
| `mobile-estimator-and-result.png` | iPhone estimator with the result directly beneath |
| `mobile-estimator-heavy-sol.png` | iPhone Heavy + SOL state |
| `mobile-390x844-estimator.png`, `mobile-390x844-result.png`, `mobile-390x844-heavy-selected.png` | Scrolled states captured during the interaction run |

---

## 4. Pure-helper contract for downstream cards

```js
USAGE_OPTIONS         // frozen [{id,label,description,profile,intensity,background}] × 6
usageOptionFor(state) // 'occasional'|…|'heavy'|null (null when activities were edited/added, background differs, or profile is custom)
applyUsageOption(state, id) // pure U1: sets profile/intensity/background, clears activities, touches nothing else
modelChipsHTML(state), usageTilesHTML(state), hostingTilesHTML(state, result), hostingCustomNote(state, result)
includedBreakdown(state, result) // [{key,label,exact,whole,display,caption}] × 4; exact sums to the total, whole sums to the rounded total
costDriver(result) / costDriverSentence(result)
resultLiveHTML(state, result) // the live-region content
measuredSpending() // {ninetyDay:49, decemberRunRate:131, ninetyDayTotal:146.1614, decemberTotal:100.8309, tokensLabel:'15.1B', …}
formatUsdWhole / formatUsdRangeWhole / wholeDollarParts
```

`wholeDollarParts(parts, total)` takes an **array** of part amounts and returns an array of integers (largest remainder, ties in fixed order) — the four included rows go through it so `$113 + $0 + $2 + $0 = $115`.

---

## 5. What A04–A06 should know

- **A04**: `#compare` is still the V2/V3 card compare. It sits between the estimator and the interim `#customize`, and it already re-renders on every primary control change (the page has `regions.compare`). `comparisonRows` / `comparisonHTML` are not implemented yet.
- **A05**: `#customize` is a single collapsed `<details data-hc-panel="customize">` containing the previous form controls in their old order plus `[data-hc-v3="work"|"busy"|"capacity"]` and the assumptions table. The harness fieldset is still inside it as a legacy control — A05 should delete it (state/URL keep `h`). `effectiveState()` still gates advanced on `powerOn && advanced.enabled`; the §0.2 change and the `remediation.test.js` M2 assertion updates belong to A05.
- **A06**: result-panel takeaways (`recommendations()`), the what-if guards, the measured card in `#what-it-costs`, the editorial reorder (`#limitations` below `#suitability`) and subscription-copy consolidation are all untouched. `#bill-breakdown` is now the `<details>` inside the result panel; the standalone "What's eating your bill?" section is gone.
- **A08**: assertions updated beyond the A02 §11.3 list — `.hc-tool` 720→840 px (`accessibility.test.js`), `.hc-intro` 640→720 px, `/estimated range/i` in `acceptance.test.js`. No engine/acceptance fixture values changed.

---

## 6. Layout budget that forced the hero cap (flag for A08/A09)

A02 §1.2 assumed `max-height: 42vh`. Measured at 1440×900 with the original intro typography that put `#the-answer` at **y 883** and its qualification at **y 1224** — the 10-second answer was effectively below the fold. To land the answer in the first screen the following were changed together (all in `ai-harness-cost-calculator.css`):

| Rule | Before | After | Why |
|---|---|---|---|
| `.hc-masthead-img` @ ≥1024 px | `max-height: 58vh` | `max-height: min(26vh, 288px)` | keeps the art as a full-bleed banner, 234 px rendered at 1440×900 |
| `.hc-header h1` | `clamp(2.15rem, 4.6vw, 3.4rem)`, 20ch | `clamp(1.9rem, 3.1vw, 2.5rem)`, 26ch | h1 from 3 lines / 166 px to 2 lines / 94 px |
| `.hc-page .hc-intro-shell` padding | `clamp(1.6rem, 3.5vw, 3rem)` / `clamp(1.2rem, 2vw, 1.7rem)` | `clamp(1rem, 1.6vw, 1.5rem)` / `clamp(0.8rem, 1.2vw, 1.1rem)` | trims the band without touching type |
| `.hc-intro` | `margin-bottom: 0.9rem`, `max-width: 640px` | `margin: 0`, `max-width: 720px` | deck from 4 to 2 lines on desktop |
| `.hc-tool` | `max-width: 720px` | `max-width: 840px` | room for the two-column estimator inside the 840 px shell |
| mobile `h1` / intro band padding | `clamp(2rem, 9vw, 2.5rem)`, `1.8rem/2rem` | `clamp(1.75rem, 7.6vw, 2.1rem)`, `1.3rem/1.4rem` | answer top 698 → 612 px |

The hero is still the winged-lobster illustration, full-bleed, `fetchpriority="high"`, nothing removed; it is simply short enough not to push the answer off screen. A08 should treat `max-height: min(26vh, 288px)` as the asserted value (and the ≤42vh ceiling as the constraint).

---

## 7. Measured-spending rule (documented because the raw rounding differs)

`monthlyLedgerEstimates` gives $146.1614 over 90 days and $100.8309 over the first 23 days of December. Raw monthly equivalents are 48.72 and **131.52** — `Math.round` gives `$49` and `$132`, but the addendum and CD-2.4 say **$131**. `measuredSpending()` therefore rounds the **daily** rate to cents first and then scales to a 30-day month:

- $146.16 / 90 = $1.62/day → × 30 = $48.60 → **$49**
- $100.83 / 23 = $4.38/day → × 30 = $131.40 → **$131**

Both figures match the addendum, the copy deck and `DATASET.observedActuals.profileAnchors` (48.72 / 131.5). The raw values are returned alongside (`rawNinetyDay`, `rawDecember`) so A09 can check the arithmetic. No number is typed into the page.

---

## 8. Deviations from A02 and open items

1. **Hero cap 26vh (not 42vh)** and the intro-band typography trims — see §6. Measured answer top 639 / 612 (spec ≤700 / ≤620).
2. **Estimator/result y-targets** — controls top 1171 px (spec ≤980) and result top 1171 px (spec ≤1150) on desktop because the 440 px answer block precedes them; §2 explains why the two targets cannot both hold. The experience goal (result stays on screen while changing a control) is met by the sticky result column.
3. **Mobile qualification not fully in the first 844 px viewport** (bottom at 965 px). The headline, both qualifications and the measured figures ($49 / $131) are in the first screen; the CD-2.5 scope note continues 120 px below the fold. Desktop meets the 900 px target (889). Reaching the mobile target would mean dropping the h1, the deck or half the qualification sentence, all of which the brief requires. Flagged for A09 to judge; no content was deleted to force a number.
4. **Mobile result is further than "controls top + 750 px"** from the controls top because the six usage tiles, seven chips and two host tiles are stacked full-width touch targets (44–52 px). The result panel is directly under the last tile and updates in place; there is no sticky element on a phone.
5. **`measuredSpending()` daily-cents rule** — §7.
6. **Interim `#customize`** — the old controls, V3 containers and assumptions table are wrapped, not reorganized; the harness question is still present there until A05 removes it. The advanced gate (`powerOn && advanced.enabled`) is unchanged so the existing M2 remediation test still holds; A05 owns the §0.2 flip.
7. **Primary plan copy**: with a subscription on, the live region shows the whole-dollar total (`$23`) plus "Extra on top of plan $3.42 a month" (cents kept so it compares with the plan price) and the eyebrow "Monthly estimates assuming the plan covers conversations". The old "Total operating cost · estimate" / `$23.42` headline is gone from the primary area; `$23.42` and the pay-back math remain in `See the numbers` (`costLinesHTML`, `subscriptionDetailsHTML`).
8. **`#bill-breakdown`** is a `<details>` inside the result panel (`See the numbers ›`); the standalone section and the "What's eating your bill? ›" link were removed. The assumptions table moved into `#customize`.
9. **Takeaways and what-ifs** are not in the result panel yet (A06); `recommendations()` and the §7.4 guards are unimplemented.
10. **Compare** is still the old card compare (A04), so `data-hc-cmp-row` / bar-table hooks from A02 §5 do not exist yet.
