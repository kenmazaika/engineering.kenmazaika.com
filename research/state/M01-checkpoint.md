# M01 Checkpoint — Evidence Ingestion + Build Data Map

**Card:** M01 · **Task:** `t_e251fc42` · **Assignee:** felix
**Date:** 2026-12-25 (PST) · **Status:** complete
**Scope delivered:** evidence ingestion only (no UI design, no production code). M02–M06 can start from these files without re-reading all of Sprint 08.

## Artifacts

| File | What it is |
|---|---|
| `research/EVIDENCE-INGESTION.md` | Narrative synthesis: Sprint 08 conclusions, calculator recommendations (default vs advanced, four dimensions, uncertainty, subscription total/incremental, no-token-knowledge, warning policy, engine contract), build-data map narrative with source paths/keys, 15 canonical fixtures, 16-mockup inventory, 12 conflicts + 15 gaps with conservative resolutions, measured-vs-estimate distinction, handoff |
| `research/BUILD-DATA-MAP.json` | Machine-readable contract (≈640 KB): 23 `inputs[]` (calculator input → engine key → exact source file/key → units/default/range/confidence/transformation), `outputs{}` + UI-derived fields, 15 `fixtures[]` with verified expected values, `data{}` compact copies of the bundle (5 profiles with activity mixes, 13 benchmarks, 59 price rows, 26 routes, framework matrix, 32 plans, 10 time rules, 123 capacity records, 8 hosting configs + economics + recommendations, supporting defaults/prices/scenarios, suitability workloads/summary/220 cells, observed actuals), `measured_vs_estimated`, `gaps[]`, `conflicts[]`, `handoff{}` |
| `research/state/M01-checkpoint.md` | This checkpoint |
| `evidence/M01/` (wiki) | Copy of the report + checkpoint for the sprint evidence root |

**Branch/commit:** `manfruit/sprint` — commit `5a7eaf7` (M01: ingest Sprint 08 evidence into calculator build data map; may be rewritten by a subsequent amend/rebase — see completion summary for the final hash). No other branches touched; nothing pushed; no deploy.

## Verification performed (2026-12-25)

- `validate_bundle.py` → **PASS**, 0 errors, 1 warning (privacy false-positive), 36 checks.
- `validate_test_cases.py` → **37/37 pass**.
- `calc_reference.py --anchors` → **5/5** profile anchors reproduce to the cent (0.61 / 4.64 / 5.68 / 11.63 / 60.05).
- Re-ran `calc_reference.Bundle().calculate()` for derived fixtures: casual+CFG-01 $2.65 (2.16–3.51); PA+CFG-02 $6.68 (3.79–11.36); PA+CFG-05 $52.64; busy month ×2.2 power_user+CFG-02 model $132.10 / total $134.14 / range $76.23–$240.47; W11 off-peak $3.24 (2.57–4.47), 26h noon-PST schedule q=0.2692 → $4.11, 8h 06:00Z q=0.5 → $4.86; 100% fallback $254.78; PA+Plus ranges (model-only 20.17–23.32; +CFG-02 22.21–25.36, total $23.42 / incremental $3.42); PA+Plus+CFG-04 $45.38 / $25.38; power_user uniform+CFG-02 $74.60; PA 24/7 mapping model $15.96 / total $18.00 (7.45–34.48); W01×10,000 $149.00; W09×100 cache 0 $324.66; negative units −$0.07 (validation must reject); unknown regime/workload raise KeyError.
- All 16 mockups inspected; sample values recomputed against the bundle/engine (PA $6.68/$3.79–$11.36, quick questions $0.37/$0–$0.86, daily background $1.17/$0.16–$2.76, route picker $4.64/$9.28/$6.43/$89, subscription $23.42/$3.42/$65.22, breakdown rows 2.15/0.74/0.68/0.37/0.34/0.21/0.16, VPS $28.64/$25.75–$33.32, sprint $3.24/$2.57–$4.47/$4.21, windows $60.05/$72.56/$120.09/1.27×, power user $62.09/$35.76–$110.42/$134/$76–$240/$49/$131/$74.60, breakdown $33.38/$17.29/$7.35/$2.02/$93.43, compare $62/$75/$98/$145/$1,263).

## Key decisions / findings recorded

1. **One contract for M02–M06:** `R14-bundle-1.0.0` + `calc_reference.calculate()` behaviour; no number hard-coded in UI; DeepSeek schedule/holiday data and `deepseek-pricing.js` shared with the existing calculator (import, not copy).
2. **v1.0 scope follows MVP-Backlog** (later card overrules Product-Spec): default = I1 profile, I2 route, I3 hosting, I4 subscription (H1), I5 24/7; H2 upgrade toggle (I6), H4 fallback share, Advanced drawer, compare pinning are v1.1 — engine already supports them (fixtures T18/T20/T31/T34 pass).
3. **Conflicts resolved conservatively** (12 recorded; material: intensity Light/Typical/Heavy scales activity frequency only as labelled ASSUMPTION; background-work question maps 0 / 30 / 720 per month; CFG-05 larger VPS default $48 with $96 as high band; harness selector is a compatibility/copy filter, never a price multiplier; mockup samples mostly reproduce exactly, busy month is 132.10 not 132.11).
4. **Gaps flagged for owners** (15 recorded; material: calc_reference has no input validation — negative units yield negative cost; supporting config can't express custom volumes without free allowance; supporting constants hard-coded and R11 browser free hour/deep-research row not implemented; W-01…W-15 live in docs not bundle; runtime hours/workers have no cost mapping — never a $/hour).
5. **Measured vs estimated kept separate:** provider invoices/dashboard anchors ($170.61 xAI usage, $240 cash; DeepSeek $30.93 / $44.83 / $127.77 dashboards; $7.59 → $7.08 account / $5.24 linked), measured local usage valued at list prices ($146.16/90d, $48.72 avg, ~$131.50 Dec run-rate, $0 supporting cash), and all estimates/hypotheticals listed.
6. **No blocker.** External follow-ups remain: price re-verification within 7 days of launch (release gate), Hermes×Google Ultra pilot / Hermes×OpenAI SIWC build check, $30.93 attribution fix in the OpenClaw post (content gate).

## Next cards (from `handoff{}` in BUILD-DATA-MAP.json)

- **M02** port/wrap engine + validation layer; pin 37 R14 + M01-F01…F15 fixtures; bundle at build time.
- **M03** product/UX decisions from §2 + conflicts; V2/V3 conditional reveal.
- **M04** engine contract wiring, supporting extension, DeepSeek schedule reuse.
- **M05** capacity verdicts + W-rule table, suitability cells, infrastructure card, route policy badges.
- **M06** method/provenance page, check dates, labels, limitations, not-affiliated notice.

## Usage

```bash
# reproduce fixture checks from the Sprint 08 repo
cd /home/matthew/wiki/projects/agent-cost-research
python3 deliverables/datasets/bundle/validate_bundle.py
python3 evidence/R14/validate_test_cases.py
python3 evidence/R14/scripts/calc_reference.py --anchors
python3 evidence/R14/scripts/calc_reference.py --case '<config from BUILD-DATA-MAP.json fixtures>'
```

Read `research/EVIDENCE-INGESTION.md` §2–§7 first; `BUILD-DATA-MAP.json → inputs[]` is the field contract; `fixtures[]` is the test oracle.
