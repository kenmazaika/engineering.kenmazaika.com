# M06 — Power-User Experience (V3) + Advanced Costs + Comparisons

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M06 · **Board task:** `t_a5a5dc95` · **Author:** felix
**Date:** 2026-12-25 (PST)
**Repo/branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/sprint`
**Code commit:** `7aa223f` — M06: power-user (V3) experience, advanced costs, dimension cards, comparisons and what-ifs
**Evidence copy:** `/home/matthew/wiki/projects/manfruit/evidence/M06/` (`M06-report.md`, `M06-checkpoint.md`, screenshots)

## What was delivered

| File | Change |
|---|---|
| `src/lib/harness-cost-ui.js` | Full V3 state model (power queue/projects/sprint/workers/autonomous model/schedule, advanced assumptions, supporting volumes, fallback share/model), hidden-input gating in `effectiveState()`, V3 URL codec (`q, pr, sp, wk, am, sd, adv, fb, fbm`), V3 panel builders (`powerSetupHTML`, `windowPanelHTML`, `busyMonthHTML`, `capacityPanelHTML`, `advancedHTML`, `v3WorkHTML`), grouped V3 breakdown, four dimension cards (`dimensionCards`/`dimensionCardsHTML`), compare cards (`compareCards`/`compareHTML`/`compareIntro`), what-if previews + shared pure `applyWhatIfState()`, resolved fallback model, schedule coverage helper, dimension/suitability helpers. |
| `src/pages/tools/ai-harness-cost-calculator.astro` | Power-mode switch in setup; V3 containers (`data-hc-v3="work|busy|capacity"`, empty in the default static HTML); Compare section (`#compare`, static V2 cards, V3 swap); client handlers for every V3/advanced/supporting/fallback control; what-if Apply buttons; open-state preservation for `<details>`. |
| `src/styles/ai-harness-cost-calculator.css` | `.hc-*` styles for V3 sections, window strip, grouped breakdown, dimension cards, compare cards, what-ifs, advanced drawer; mobile single-column V3 grid. Global tokens only. |
| `tests/harness-cost-ui.test.js` | +18 tests → 59 total: V3 visibility/triggers, switch copy, power truth table, hidden-input isolation (V3, advanced, supporting, electricity), V3 URL round-trip, Appendix A queue/sprint values, hybrid routes, subscription/fallback blending, DeepSeek windows + 26 h schedule (q 0.2692), compare cards (V2/V3, no ranking), what-if preview = applied result, dimension cards (order/vocabulary), grouped breakdown sums, busy/capacity/advanced panels. |
| `tests/harness-cost-static-content.test.js` | +1 test → 11 total: static HTML ships the V2 dimension cards + compare block, keeps V3 sections out of the default DOM, power switch present, no forbidden copy. |

No engine source change was needed: `buildEngineConfig` already accepted every V3/advanced/supporting/fallback field; M06 only extended the UI state, gating and URL codec (plus pure UI helpers). `harness-cost-engine.js`, `harness-cost-data.js`, DeepSeek files, `global.css` and the build chain are untouched.

## Behaviour delivered (PRODUCT-SPEC §7–§8, §6.5–§6.8)

**Conditional V3**
- `powerEnabled` unchanged (engine): power_user automatic, `power.explicit` switch for any profile (copy: "I run extended autonomous work" for autonomous developer, "Show power-user questions" otherwise), custom mix with W10/W11.
- V3 sections render only when power is on; the default static HTML contains empty `data-hc-v3` containers and no V3 copy.
- Switching simple ↔ detailed never resets inputs; all `power.*` values and touched flags persist in state and URL; hidden fields are excluded from the engine (verified by tests and by toggling off in the browser back to the V2 total).
- Controls: queue (active hours bucket or custom 1–24 h, days/week 1–7, queue fill usually/sometimes with resolved small-task line and "Replaces the profile's N"), multi-hour project frequency, sprint kind/size/duration/frequency, pay block + measured 26 h/$7.59 scope callout, parallel worker buckets, separate autonomous model select with live W09–W11 model cost per route, DeepSeek window radios + custom schedule (weekday/time/IANA zone/duration) with 19 h/7 h strip and 1.27× disclosure, busy month (2.2×) with measured anchors, "Will it keep running for hours?" (worker pressure, provider limits, plan interruption, V3 hosting set, measured-setup callout).
- Advanced drawer (only in power mode): retry/validation 15% (W09–W11), cache-hit 90–99%, cache-write share, token multiplier 0.5–2.0, watts / electricity override, hardware amortisation, supporting-service mode (free tier / list price / explicit volumes / none, free-allowance toggle), fallback share (0/1/5/10/custom%) and fallback model.

**Results enhancements**
- Four dimension cards in fixed order COST → CAPACITY → CAPABILITY → INFRASTRUCTURE, each a `<details>` with eyebrow/verdict/support + expanded evidence; capacity and capability verdicts use the closed vocabularies only; "Insufficient evidence" carries the test-on-10-tasks prompt; no numeric quality ranking.
- V3 breakdown grouped into Autonomous work (standalone tasks / multi-hour projects / overnight sprints + Adjust link), Conversations & everyday questions, Scheduled work & memory, Research & editorial work; groups sum to the model bill.
- Compare configurations (V2: current, subscription conditional estimate, GPT-6.2 Sol + Claude Sonnet 5.6 HYPOTHETICAL repricing) vs Compare model routes (V3: current window, DeepSeek mixed, GPT-6 Luna when suitable for the dominant workload, plan + API, GPT-6.2 Sol), same workload on every row, current row marked, no "best".
- What-if previews computed on the engine: double autonomous workload, autonomous off-peak, all off-peak, move to existing computer, continuous mixed week, cheaper model — each with a one-click Apply that produces exactly the quoted number (`applyWhatIfState`, shared by preview and button).
- Subscription total vs incremental and limit warnings unchanged — pinned by tests again here.

## Verified numbers (all engine-computed; hard-coded in tests)

| Scenario (state) | Result |
|---|---|
| default | $6.68 total / $4.64 model — unchanged by hidden V3/advanced/supporting/electricity fields |
| power_user | $62.09 total / $60.05 model ($35.76–$110.42) |
| power_user queue 6–12 h × 5 d | W09 194.8 → $62.61 total / $60.57 model |
| power_user queue continuous × 7 d | W09 727.4 → $110.54 / $108.50 |
| power_user queue 8 h × 5 d × 0.5 | W09 86.6 → $52.87 / $50.83 |
| developer + switch + 3 h × 5 d | W09 65 → $14.12 / $12.08 |
| power hybrid (ordinary GPT-6 Luna, autonomous DeepSeek) | $72.59 / $70.55 |
| power reverse hybrid (ordinary DeepSeek, autonomous Luna) | $87.54 / $85.50 |
| power windows off-peak / mixed / peak | $62.09 / $74.60 / $122.13 |
| power 26 h custom schedule Thu 12:00 PST (stock week) | q 0.2692 (19 h off-peak, 7 h peak) → $78.25 / $76.21 |
| dev + Plus + 5% fallback | $44.34 total / $22.30 model |
| dev + 5% fallback (no plan) | $23.78 model (+ 1% 14.06, 10% 35.94, 100% 254.78) |
| sprint W11 1.3/mo | $4.21/mo (4.2143 exact) |
| advanced cache-hit 95% (PA) | $7.24 / $5.20 |
| advanced retry 15% (dev) | $15.22 / $13.18 |
| creator supporting list price | $2.96 supporting → $10.68 total |
| compare V3 rows | $62.09 current, $74.60 mixed, $144.79 Pro + DeepSeek, $1,263 GPT-6.2 Sol hypothetical |

## Verification (2026-12-25)

- `node --test tests/harness-cost-ui.test.js tests/harness-cost-engine.test.js tests/harness-cost-static-content.test.js` → 59 + 129 + 11, all pass.
- Full `npm test` → **344 tests, 343 pass, 1 fail** — only the pre-existing `tests/popup-route-coverage.test.mjs` failure (baseline unchanged).
- `npm run build` → 58 pages, canonical gate OK, image-budget gate OK (heaviest 0.99 MB).
- Real browser (headless Chrome, raw CDP against `astro preview`, desktop 1280 + mobile 390): **24/24 checks pass** — default $6.68 and no V3 DOM; power_user $62 with V3 panels, route compare heading, grouped breakdown; queue 6–12 → $63 (194.8 tasks line); peak → $123; what-if Apply $97 matching preview; developer switch reveals/hides V3 and restores the default; custom 3 h queue → $14; advanced 95% cache moves the total; subscription pair + limit warning; mobile 390 no horizontal overflow; 0 console errors. Screenshots reviewed (desktop default/power/results/breakdown/compare/windows, mobile power/V3).

## Decisions and deviations

1. **No engine extension.** The existing `buildEngineConfig` contract covered every required V3 field; M06 only added UI state, gating and pure helpers. Hidden-input isolation for advanced electricity/supporting overrides lives in `effectiveState()` (hosting override + supporting mode are forced to defaults unless the Advanced panel is on and the field is touched), because `buildEngineConfig` reads those from `hosting`/`supporting` directly.
2. **Fallback default without a plan.** `resolvedFallbackModel()` falls back to the current provider's premium route (DeepSeek → GPT-6.2 Sol, the same list price as Sonnet) when no plan is selected; with a plan, the dataset's provider fallback applies and Nous/Ollama stay unset (no published fallback price).
3. **`applyWhatIfState` is pure in the UI module** so the quoted preview and the applied state cannot drift; when a touched power control drives W09–W11, doubling doubles that control (custom hours/days, project/sprint frequency) instead of writing rows the engine would override. Queue doubling that exceeds 24 h/day is expressed as 24 h × adjusted days (capped at 7).
4. **What-if copy uses the §8.8 whole-dollar formatter** (`$60 → about $93`) rather than the mockup's cents; the exact figures stay in the breakdown and tests.
5. **Schedule previews depend on the reference instant** (holiday-aware): on 25 Dec 2026 the default 26 h Thursday-noon run lands on New Year's Day, so its window price equals off-peak until the date is moved — disclosed by the strip/caption, not a bug.
6. **Worker buckets never change price** (capacity + hosting guidance only), per PRODUCT-SPEC §6.5.4.
7. **`advanced.enabled` is preserved by `normalizeState`** (it is a real UI toggle); `power.enabled` stays derived. The M05 test asserting `advanced.enabled === false` was updated accordingly.

## Open items for later cards

- **Client JS budget (M07/M09 C16):** the page's client script is now **602 KB** (was 540 KB) because the page imports the full `harness-cost-data.js`; a generated slim client dataset or split reference module is still needed before M09 C16 (≤150 KB).
- **Analytics:** new events emitted via `window.ntflTrack` — `harness_cost_power_toggle`, `harness_cost_whatif_apply`, `harness_cost_advanced_change`; the analytics test card should pin them and the `fallback_blend` warning copy.
- **M07:** contextual blog links, DeepSeek cross-link, header check at 1080–1120 px; the "Your typical usage" sentence shows two W02 rows with the same label in the power preset (inherited from M05's `activityLabel`).
- **M08/M09:** clean-room pass on the V3 flow at 360 px and with keyboard-only navigation.
