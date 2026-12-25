# M04 Checkpoint — Data Module + Deterministic Engine + Unit Tests

**Card:** M04 · **Task:** `t_dcd91b1d` · **Assignee:** felix
**Date:** 2026-12-25 (PST) · **Status:** complete
**Commit:** `4d675c1` on `manfruit/sprint` (`M04: harness cost data module, deterministic engine, DeepSeek window adapter + 129 tests`)

## Artifacts

| File | What it is |
|---|---|
| `research/ENGINE.md` | Full report: data provenance + source-of-truth relationship, engine/adapter API, test map, verified fixtures, conflict resolutions, handoff notes |
| `src/lib/harness-cost-data.js` | Generated data module (R14-bundle-1.0.0 + M03 tables, data only, ~478 KB) |
| `src/lib/harness-cost-deepseek.js` | DeepSeek window adapter (only importer of `deepseek-pricing.js`) |
| `src/lib/harness-cost-engine.js` | Pure deterministic engine + validation + state→config builder |
| `research/scripts/build-harness-cost-data.mjs` | Data-module generator (re-run when the bundle changes) |
| `tests/fixtures/harness-cost-fixtures.json` | 37 R14 cases + 24 Appendix A reference cases (hard-coded expected values) |
| `tests/harness-cost-engine.test.js` | 129 tests / 11 suites |

Evidence copies live under `/home/matthew/wiki/projects/manfruit/evidence/M04/` (`ENGINE.md`, `M04-checkpoint.md`).

## Verification performed (2026-12-25)

| Check | Command | Result |
|---|---|---|
| Engine test suite | `node --test tests/harness-cost-engine.test.js` | **129 pass, 0 fail** |
| Reference oracle (Python `calc_reference.py` on R14-bundle-1.0.0) | scratch comparison over `test_cases.json` + 24 derived Appendix A configs | **37/37 R14 + 24/24 Appendix A match** to the cent (tol 0.011), flags identical |
| DeepSeek + analytics suites | `node --test tests/deepseek-pricing.test.js tests/deepseek-usage-windows-ui.test.js tests/deepseek-static-content.test.js tests/analytics-instrumentation.test.mjs` | **135 pass, 0 fail** |
| Full suite | `npm test` | **274 tests, 273 pass, 1 fail** — only the pre-existing `tests/popup-route-coverage.test.mjs` failure (baseline 144/145) |
| Build + gates | `npm run build` | OK — 57 pages, canonical gate OK, image budget OK (heaviest 0.99 MB) |

No production page/CSS/build-chain/`deepseek-*` file changed; nothing pushed; nothing deployed; no other branch touched.

## Key facts for downstream cards

- **Source of truth:** all prices/plans/hosting/supporting/benchmarks/profiles/suitability transcribed from the R14 bundle by the generator; DeepSeek peak windows + Chinese holidays stay in `deepseek-pricing-data.js` and are reached only through `harness-cost-deepseek.js` (bundle DeepSeek rows asserted equal to `PRICING_DATASET`).
- **Engine:** `calculate`, `validateInputs`, `buildEngineConfig`, `powerEnabled`, `frequencyBandForUnits`, `queueUnitsForW09`, `sprintUnits`, `electricityFromWatts`, `supportingCost`, `hostingCost`, `compareScenarios`, `compareModelRoutes`. Result keys match `calc_reference` plus `total`, structured `warnings`, `provenance`.
- **New-mapping proofs:** PA light $2.91/$4.95, heavy $8.11/$10.15, ask $3.47/$5.51, frequent $31.62/$33.66, power queue 9 h → 194.8 → $60.57/$62.61, 24 h×7 d → 727.4 → $108.50/$110.54, dev 3 h → 65 → $12.08/$14.12, power hybrid $70.55/$72.59, busy month $132.10/$134.14 ($76.23–$240.47), sprint 1.3/mo → $4.21, PA+Plus $23.42/$3.42/$65.22, hidden V3 fields → $6.68 unchanged.
- **Spec conflicts recorded (see ENGINE.md §5):** frequency-band U2 table is internally inconsistent (implemented 0.75–1.4× band range; matches U2 except 1.3); cache override accepts 0 or 0.90–0.99 (satisfies both E2 cache-0 $324.66 and E4 out_of_range); electricity 133 W formula gives $18.09 vs anchor $18.10; R11 $15.98 manual figure not reproducible from the 1,000-credit rule table (T28–T30 pass); reference adds reliability to `api_equivalent_total` (preserved).
- **M06/M07 bundle note:** data module is ~478 KB (mostly suitability/sources/price notes). If the client JS budget is tight, split reference-only sections at generation time; engine API unchanged.

## Open external items (unchanged, not blockers)

- Price re-verification within 7 days of launch.
- Hermes × Google Ultra pilot / Hermes × OpenAI SIWC support check (GAP-08).
- `$30.93` attribution fix in the OpenClaw post.
- Pre-existing `popup-route-coverage` test failure stays out of scope (M12).

## Next card

M05 starts from `HARNESS_COST_DATASET`, `PRICING_META`/`deepSeekMeta()`, and `research/ENGINE.md` §1/§6.
