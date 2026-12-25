# M08 checkpoint — automated tests + accessibility/responsive + build gate

**Task:** `t_af418b76` · **Branch:** `manfruit/sprint` · **Commits:** see `git log manfruit/sprint` (M08: acceptance tests / a11y + fixes / checkpoint)
**Full report + matrix:** `/home/matthew/wiki/projects/manfruit/evidence/M08/M08-report.md`

## What this card changed

1. **`tests/harness-cost-acceptance.test.js` (new, 87 tests):** the PROMPT §21 matrix in executable form —
   all 16 minimum scenarios through the UI state, 9 explicit checks (breakdown sums, no project/standalone
   double count, subscriptions, hosting/electricity, units/currencies, hidden power inputs, model
   comparisons, ranges, input-dependent recomputation), plus zero/extreme/missing/invalid values.
   Expected values are hard-coded research numbers or recomputed independently from the dataset anchors
   (`independentModel`, `elec`), never from the function under test.
2. **`tests/harness-cost-accessibility.test.js` (new, 18 tests):** fieldset/legend, labels, ARIA tab
   pattern, Esc/focus return, `aria-invalid` + role=alert errors, live regions, focus rings, 44 px
   targets, reduced motion, responsive breakpoints and no fixed widths > 360 px; built-HTML checks for
   landmarks, one h1, heading order, unique ids, every aria reference resolving, every control labelled,
   and the editorial/FAQ/numbers present with `<script>` stripped.
3. **`tests/harness-cost-analytics.test.mjs` (new, 9 tests):** §10.1 A1–A3 — closed §9.5 event set with all
   9 events wired, `ntflTrack` wrapper + dedupe + 600 ms debounce, no `dataLayer.push`, enum-only values,
   resource-link attribution, header `tools[]` both entries.
4. **Hardening fixes (small, scoped):**
   - ARIA tab pattern completed in `ai-harness-cost-calculator.astro` (ids, `aria-controls`, `role="tabpanel"`,
     `aria-labelledby`, roving `tabindex`, ArrowLeft/ArrowRight/Home/End) + `.hc-tabpanel:focus-visible`.
   - Field errors: `aria-describedby="hc-notice"`, `role="alert"` on the notice, restored to `role="status"`
     for general notices.
   - `harness_cost_compare_open` (IntersectionObserver, once per v2/v3); `harness_cost_view.power_mode`
     uses the derived power state.
   - DeepSeek pricing-source link (`data-resource="deepseek_pricing_source"`) in "How these estimates
     were built"; `provenanceInfo().deepseekSourceUrl` from the shared pricing module.
   - `.hc-check-row { min-height: 44px }`.

## Verification

- `node --test` on the seven harness files: **326 tests, 326 pass** (acceptance 87, a11y 18, analytics 9,
  engine 129, ui 59, static 11, integration 13) — `evidence/M08/harness-tests.tap`.
- `npm run build`: **58 pages, canonical gate OK, image budget OK** (heaviest 0.99 MB) — `evidence/M08/build.txt`.
- `npm test`: **471 tests, 470 pass, 1 fail** — only the pre-existing `tests/popup-route-coverage.test.mjs`
  baseline (4 unrelated posts) — `evidence/M08/full-suite.tap`.

## Key scenario numbers pinned (hard-coded)

casual $2.65 · PA $6.68 · creator $7.72 · creator+search $10.68 · dev $13.67 · both harnesses $6.68 ·
power $62.09 · power queue 24×7 $110.54 · power queue 6–12×5 $62.61 · PA+Plus $23.42 (extra $3.42) ·
dev+5% fallback $25.82 · VPS small $28.64 · VPS large $52.64 · local GPU $18.10 · mixed windows $74.60 ·
busy month $134.14.

## Open for M09 / M10

- **P1 (not a test gap):** no `+ Add an activity` control in the editor (PRODUCT-SPEC §5.5 / §5.5.2,
  M09 C10). §21's double-count rule is pinned at engine/preset/row-replacement level; the add-flow block
  (W09 disabled while W10/W11 > 0, W08 amber note) needs a remediation card.
- **P2:** `research_method` resource link has no target yet; advanced/V3 number inputs rely on
  `<label for>` + help text instead of per-field `aria-describedby`; the visual switch is 26 px tall inside
  a 44 px clickable row.
- **P3:** 133 W electricity anchor prints $18.10 (730 h) while the formula gives $18.09 (729.6 h) — documented.
- **No browser pass in M08:** CDP blocks localhost URLs; keyboard/viewport behaviour is verified statically
  and by the earlier M06 screenshots. M09 owns the live pass.
- Client bundle still 602 KiB (unchanged by M08; M06/M09 C16 item).
