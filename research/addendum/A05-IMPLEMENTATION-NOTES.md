# A05 — Implementation notes: Customize my setup (progressive disclosure)

**Card:** A05 · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum` (main untouched, nothing deployed, page still unlisted)
**Spec:** `research/addendum/REDESIGN-SPEC.md` §0.2, §3.5 (W1), §6.1–6.6; `COPY-DECK.md` CD-6.

## What changed

1. **One visible disclosure.** `#customize` remains a single `<details>` immediately after `#compare` and before `#what-it-costs`, collapsed by default in every state. Its summary shows the title, the live status line (CD-6.2: `{usage option} · {route display} · {host short}`) and the sub-line (CD-6.3). The body opens with the CD-6.4 intro.
2. **Nine labelled groups inside it**, each a nested `<details class="hc-customize-group">` with a summary value (CD-6.10–6.90):
   - `#activities` What your agent does — preset chips, intensity ("How often?"), background select, activity editor rows, add/remove, reset.
   - `#subscriptions` Subscriptions you pay for — switch, plan select, paid switch, plan details.
   - `#models` All models and payment options — API models / plans & local tabs, all 9 curated routes, 26 plan/local rows.
   - `#windows` DeepSeek pricing window — four modes + custom schedule (always present now, not only in power mode). Changing the window to anything but off-peak sets `power.explicit = true` (W1) so the window applies on non-power profiles.
   - `#autonomous` Autonomous work — power-user switch, then the V3 controls (continuous queue, projects, sprint kind/size/duration/frequency, parallel workers, separate autonomous model, busy month, capacity/runway) rendered when power is on.
   - `#hosting` Where it runs — all 8 CFG cards (primary + more), ownership checkbox, electricity line.
   - `#services` Search and supporting services — mode, explicit volumes, free-tier allowances; shows "Turn on “Use advanced assumptions” to change these." while advanced is off.
   - `#advanced-assumptions` Advanced assumptions — master switch (CD-6.97/6.98), reliability/retry, cache-hit, cache-write, token multiplier, watts/electricity overrides, subscription fallback share/model.
   - `#assumptions` Detailed workload assumptions — assumptions table.
3. **Harness question deleted** from the page (state and URL keep `h`; totals identical for both/openclaw/hermes).
4. **Advanced gate (§0.2).** `effectiveState()` now uses `advancedOn = state.advanced?.enabled === true` (the `powerOn &&` condition is gone). `encodeState` writes `adv=` whenever the advanced switch is on. Default (`advanced.enabled=false`) stays inert, so default totals are unchanged; with the switch on, supporting/electricity overrides apply even outside power mode.
5. **New UI helpers** (pure, exported): `customizeStatus(state, result)`, `customizeGroupValues(state, result)`, `CUSTOMIZE_GROUP_ORDER`. `advancedHTML` is split into `supportingPanelHTML` and `advancedPanelHTML` (with `advancedHTML` kept as an alias of the latter). `v3WorkHTML` now returns only the power-user continuous-work section; the window and advanced panels are their own groups.
6. **Deep links.** `data-hc-open` now opens every ancestor `<details>` and focuses the first `h2, h3` inside; the "All models and payment options ›" link targets `#models` directly. Escape still closes the nearest disclosure and returns focus to its summary.
7. **CSS.** Summary/status/sub styles, grouped disclosure cards, `min-height: 48px` group summaries (≥ 44 px touch targets), `focus-visible` outlines, mobile wrap rules under 560 px. No sticky elements added; no engine/data/CSS elsewhere touched.

## Files

- `src/lib/harness-cost-ui.js`
- `src/pages/tools/ai-harness-cost-calculator.astro`
- `src/styles/ai-harness-cost-calculator.css`
- `tests/harness-cost-a05.test.mjs` (new, 29 tests)
- `tests/harness-cost-accessibility.test.js`, `tests/harness-cost-remediation.test.js`, `tests/harness-cost-ui.test.js` (copy/structure assertions updated for the new disclosure and advanced gate)

## Verification

- Harness suite: 458/458 pass (includes the 29 new A05 tests).
- `npm test`: 602/603 pass; the only failure is the known pre-existing `tests/popup-route-coverage.test.mjs`.
- `npm run build`: exit 0, 58 pages, canonical gate OK, image budget OK.
- Engine/data hashes unchanged from the A01–A04 baseline (`harness-cost-engine.js` `6380dbcd…`, `harness-cost-data.js` `7e3ea5e5…`, `harness-cost-deepseek.js` `023b1cc6…`).
- Browser (Chrome headless via CDP, desktop 1440×900, 390×844, 375×667): 23/23 checks pass, screenshots in `evidence/A05/screenshots/`.
