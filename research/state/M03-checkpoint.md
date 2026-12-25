# M03 Checkpoint — Product + Interaction Spec (V2 default + V3 power-user mode)

**Card:** M03 · **Task:** `t_182ad854` · **Assignee:** felix
**Date:** 2026-12-25 (PST) · **Status:** complete
**Scope delivered:** design/interaction spec only. No production code, no CSS, no data module written; nothing pushed or deployed.

## Artifacts

| File | What it is |
|---|---|
| `research/PRODUCT-SPEC.md` | Implementation-ready spec: decisions register (D1–D12), state schema + URL codec, page map, full V2 flow with all labels/help copy/defaults, conditional V3 flow with trigger rules and switching semantics, engine→UI mapping (control → state → engine key), five new modelling tables, validation, results/comparisons/warnings/limitations/formatting, editorial+SEO+a11y+analytics, acceptance checklist for M08/M09, 30 must-not-happen edge cases, clean-room question bank, handoff, Appendix A verified outputs |
| `research/state/M03-checkpoint.md` | This checkpoint |
| `evidence/M03/` (wiki) | Copy of both files under `/home/matthew/wiki/projects/manfruit/evidence/M03/` |

**Branch/commit:** `manfruit/sprint` — commit recorded in the completion summary (`M03: product + interaction spec → research/PRODUCT-SPEC.md`). No other branch touched; nothing pushed; nothing deployed; no production file changed.

## Verification performed (2026-12-25)

- **All 16 mockups viewed with vision** (transcribed controls, labels, numbers, layout): V2 default = `IMG_8620`–`IMG_8629`; V3 extended = `IMG_8633`–`IMG_8638`. Mapped each screen to a section in §2 of the spec (8620 → setup; 8621/8622 → editor + frequency band; 8623 → background sheet; 8624 → results + four cards; 8625 → route picker; 8626 → breakdown; 8627 → subscription H1; 8628 → compare; 8629 → hosting + supporting; 8633 → sprints; 8634 → pricing windows; 8635 → power-user total + busy month; 8636 → power-user breakdown; 8637 → compare routes; 8638 → capacity/limits/hosting).
- **Reference engine runs** (`calc_reference.Bundle().calculate()` against `R14-bundle-1.0.0`, 2026-12-25) to verify every new mapping introduced by this card — results in Appendix A of the spec: PA light $2.91 model / $4.95 total; heavy $8.11 / $10.15; background "ask" $3.47 / $5.51; background "frequent" (24/7) $31.62 / $33.66; PA 2× extended thinking $6.78 / $8.82; PA GPT-6.2 Sol $89.05 / $91.09; PA uniform-week $5.61 / $7.65; PA peak row $9.28 / $11.32; power-user queue 3/6/9/12 h × 5 d and 24 h × 7 d and 8 h × 5 d × 0.5 (e.g. 9 h → W09 194.8 → $60.57 model / $62.61 total; 24×7 → 727.4 → $108.50 / $110.54); developer queue 3 h (65.0 → $12.08) and 6 h (129.9 → $17.92); power-user hybrid ordinary GPT-6 Luna + autonomous DeepSeek $70.55 model / $72.59 total; all GPT-6 Luna $96.00 / $98.04; developer hybrid autonomous GPT-6.2 Sol $232.91 / $234.95; developer + ChatGPT Plus + 5% Sonnet fallback $22.30 model, $44.34 total, flags `fallback_blend` + `subscription_allowance_unverified`.
- **Source check on the reference engine** (`calc_reference.py`): activity-mix rows must carry their own per-band anchors (W02 medium mean 0.186 vs extended 1.0725; power-user W02 rows use the extended anchor with band null); peak share is applied per row (so a DeepSeek autonomous route under a hybrid still gets the window multiplier, while `peak_schedule_ignored` is emitted per non-DeepSeek row — flagged as a port note for M04).
- **Baseline:** repo clean at `cf0ebcb` on `manfruit/sprint` before writing; only `research/` files added.

## Key decisions recorded (full register in spec §0)

1. **D1 — v1.0 scope.** Ships V2 (I1–I5 + harness) **plus** the conditional V3 power mode and an Advanced drawer inside V3. Defers only H2 upgrade toggle and compare pinning. This resolves CONFLICT-05/GAP-07 in favour of the prompt (§7–§13 require V3), since the engine already supports every input.
2. **D2–D4 — three V2 mechanics that keep fixtures bit-exact.** Harness is a filter never a price; intensity scales only *un-edited, non-scheduled, preset* rows by 0.5/1/2 as a labelled assumption; the background select is the only control that writes W03/W04/W05 (0/30/720) and picking the already-displayed level is a no-op so the Power user 63/156/456 and Developer presets survive.
3. **D5 — V3 is derived, never destructive.** `power.enabled` from `(profile = power_user) ∨ explicit switch ∨ (custom mix with W10/W11 > 0)`. V3 values persist in state and are excluded from the engine config whenever power mode is off; hard test E15.
4. **D6/D7/D8/D9 — deterministic by construction.** New modelling (queue hours, frequency bands, sprint kinds/sizes/durations, worker buckets) lives in named data tables with resolved unit counts shown; sections expand inline instead of sheets; results update live while the CTA scrolls; state rides a readable versioned URL codec.
5. **D10/D11/D12 — honesty defaults.** Plan coverage always "included if covered"; peak pricing only on DeepSeek off-peak rows with the even-spread caption; busy month is a scenario (×2.2, fixed costs unchanged) not an edit; editorial sections are fixed and evidence-cited, not an SEO essay.

## What implementers must not miss

- **M04:** per-(workload, band) anchors in `HARNESS_COST_DATASET.activities`; `profile_id` passthrough for untouched states and `activity_mix` with anchors once edited; `peak_schedule_ignored` scope fix; `validateInputs` rules (§6.9); supporting explicit-volumes extension (GAP-03/04); electricity formula; DeepSeek adapter with bundle-`q` parity.
- **UI (M05/M06/M07):** the copy tables in §5/§7 are the implementation strings; four dimension cards use the closed verdict vocabularies and generated sentences (§8.2); warnings W-01…W-15 come from a data rule table (§8.6); formatting/rounding §8.8; inline sections with focus return; `aria-live` silent on first render; 26-hour strip `role="img"` + text equivalent.
- **Editorial/SEO:** title/H1/deck/description/FAQ/JSON-LD fixed in §9.1; 10 editorial sections in §9.2 with the required measured anchors; Header Tools one-liner and related links §9.3; no `/tools/` index, no `HIDDEN_PATHS` change.
- **M08:** §10.1 checklist (E1–E19 engine incl. E15 hidden-input isolation and E14 new-mapping values; U1–U7 UI; S1–S8 dist; A1–A4 analytics/integration). Appendix A is the oracle for new mappings.
- **M09:** §10.2 scenario script C1–C20 with personas P1–P4, §11's 30 must-not-happen items, §12 clean-room question bank.

## Open external items (not blockers)

- Price re-verification within 7 days of launch (release gate).
- Hermes × Google Ultra pilot and Hermes × OpenAI SIWC support check before showing either as verified for Hermes (GAP-08).
- `$30.93` account-level attribution fix in the OpenClaw post (content gate).
- Pre-existing `tests/popup-route-coverage.test.mjs` failure stays out of scope for this sprint (M12 notes it).

## Next card

M04 starts from spec §3, §6.1–§6.10 and Appendix A; `research/BUILD-DATA-MAP.json → inputs[]` remains the field contract and `fixtures[]` the base oracle.
