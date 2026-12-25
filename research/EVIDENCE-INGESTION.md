# M01 — Evidence Ingestion: Sprint 08 → Calculator Build Data Map

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M01 · **Board task:** `t_e251fc42` · **Author:** felix
**Date:** 2026-12-25 (PST)
**Repo/branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/sprint`
**Companion files:** `research/BUILD-DATA-MAP.json` (machine-readable input→data map, full compact datasets, fixtures, gaps, conflicts), `research/state/M01-checkpoint.md`
**Evidence copy:** `/home/matthew/wiki/projects/manfruit/evidence/M01/`

**Read this first if you are M02–M06:** §3 (engine contract) and §5 (build-data map) tell you every key, default, range and transformation. `BUILD-DATA-MAP.json → inputs[]` is the authoritative field-by-field mapping; `fixtures[]` holds canonical scenarios with verified expected numbers. Do not hand-recompute numbers; run `calc_reference.py` or the fixture expectations.

---

## 0. What was verified in this card

All facts below were read from the Sprint 08 deliverables and bundle at `/home/matthew/wiki/projects/agent-cost-research/deliverables/`, and the bundle/reference engine were actually run on 2026-12-25:

| Check | Command | Result |
|---|---|---|
| Bundle validates | `python3 deliverables/datasets/bundle/validate_bundle.py` | **PASS** — 0 errors, 1 warning (privacy false-positive on `source_references.json`), 36 checks; `validation_report.json` |
| 37 R14 fixtures | `python3 evidence/R14/validate_test_cases.py` | **37/37 pass** |
| R04 profile anchors | `python3 evidence/R14/scripts/calc_reference.py --anchors` | **5/5 OK** (0.61 / 4.64 / 5.68 / 11.63 / 60.05) |
| Derived M01 fixtures | `calc_reference.Bundle().calculate(...)` for hosting/2.2×/26h/24-7/edge cases | values recorded in §6 and `fixtures[]` |
| 16 mockups | viewed with vision, sampled values cross-checked against the engine | inventory §7; 12 conflicts recorded (9 minor/none, 3 material) |

No network fetch, no pricing re-verification, no secrets. Prices below are dated list prices retrieved **2026-12-23/24**; dataset version **`R14-bundle-1.0.0`** (`as_of 2026-12-24`).

---

## 1. Sprint 08 in one screen

**Core answer (all ESTIMATEs at dated list prices on measured shapes):** for the measured agent workloads, model spend on DeepSeek V4.1 Flash off-peak is **$0.61 / $4.64 / $5.68 / $11.63 / $60.05 per month** for casual / personal / solo creator-researcher / autonomous developer / power user, with p25–p90 ranges roughly 3–5× wide. On a computer you already own, adding electricity gives about **$2.65–$62/month** total. The observed ceiling: Ken's combined Hermes + OpenClaw usage over 90 days was **$146.16 for 15.1B tokens (~$48.72/month average; December 2026 ran ~$131/month run-rate)**; the same work on a frontier model would be 15–23× more.

**Fifteen findings that shape the build:**

1. **Cache share is the dominant lever.** 98.28% → 95% on the coding shape = **+117%**; uniform peak exposure is only **+20.8%**.
2. **Volume dominates unit price month to month.** Same person: Nov 0.56× expected, Dec 2.19×; 90-day average 0.81×. Show a range; make frequency editable; never present expected as a forecast.
3. **Price side is validated out-of-sample; work side is not held out.** DeepSeek blended rate predicted $0.00934 vs Dec dashboard $0.00918 (**+1.7%**); xAI invoices match **60/63** token-rate lines; the $7.59 sprint reconciles to **$7.08** at account scope (−6.7%) and **$5.24** for Hermes-linked workers alone.
4. **Subscriptions are access routes with unpublished limits, not discounts.** Only Z.ai GLM Coding Plan quantifies an allowance. Total vs incremental cost, "if the plan covers it", and an exhaustion line are the honest design.
5. **Hosting is first-order, not an optional afterthought.** For casual/personal/solo-creator the cheapest credible always-on hosting ($6.42–$24) exceeds the model bill ($0.61–$5.68). Electricity is a visible auto-filled line ($2.04 typical desktop; $1.09 mini/sleep; $18.10 GPU); amortisation is shown but excluded from the monthly total unless opted in.
6. **Supporting services are a visible $0 line with a cliff.** Ken paid $0 cash in 90 days (free tiers); above ~1,000 searches/month, search can exceed a cheap model bill ($8 model + 1,500 searches = **$15.98**).
7. **Model choice dominates harness choice, but cost per outcome flips the answer.** Terminal-Bench 4.1: DeepSeek $1.51 per solved task vs Sonnet 5.6 $2.95, Opus 5.6 $3.81 (cheap model uses 15–25× more tokens). Break-even failure cost is $0.19–$1.00 everyday work and $0.86–$7.46 hard engineering.
8. **Hybrids are cliffs.** 5% of tokens on a 20×-priced fallback nearly doubles the autonomous-developer bill (+104.5%); 1% costs +20.9%.
9. **A subscription pays for itself at low volume only for interactive-heavy profiles.** Personal assistant: interactive API equivalent $65.22 vs a $20 plan (yes); autonomous developer: $14.84 vs $20 (no).
10. **A measured 2018 6-core / 16 GB desktop ran the power-user workload** (peak 18 concurrent sessions, 43 GB state in 6–9 months). Hardware is not the bottleneck; RAM/disk are. "Running a big model via API does not require a big computer."
11. **Prohibited routes are blocked, not warned about** (unofficial OAuth proxies, Codex token reuse). Pilot/at-risk routes (Claude plan via CLI, Google Ultra pilot ending 2027-01-09, xAI OAuth) are selectable with an amber label.
12. **Four verdicts in fixed order — Cost → Capacity → Capability → Infrastructure.** No leaderboard, no overall score; capability is per-workload five-class with confidence and a binding layer (model / provider_access / capacity / framework).
13. **Epistemic labels travel with every number:** MEASURED / ESTIMATE / HYPOTHETICAL / ASSUMPTION / INFERENCE (+ UNKNOWN). Every headline dollar carries low–high, a label, and a check date.
14. **v1.0 ships the default path first.** MVP-Backlog cuts H2 upgrade toggle, H4 fallback share, Advanced drawer and compare-pinning to v1.1 — this overrules Product-Spec I6 for v1.0 (see CONFLICT-05).
15. **One versioned data bundle is the build contract.** `R14-bundle-1.0.0` (21 files); never auto-publish a changed price; unknown stays `null`; stale data gets a visible banner.

**Confidence:** high on provider list prices/limits (2026-12-23/24) and measured token volumes; medium–high on DeepSeek blended rates and sprint reconciliation; medium on workload distributions, repricing, suitability, hosting; low–medium on ordinary-user frequencies, electricity, supporting coverage.

---

## 2. Calculator implementation recommendations (from Sprint 08)

### 2.1 Default vs advanced

**Default screen — exactly these decisions (Product-Spec §5.1; MVP-Backlog §2 Epics B–G):**

| # | Question | Control | Default |
|---|---|---|---|
| I1 | What should your agent do? | 5 profile chips + Custom activities | `personal_assistant` |
| I2 | Who runs the model? | 10 curated route rows + "See all 59 price rows" | DeepSeek V4.1 Flash · API · off-peak |
| I3 | Where will it run? | single-select over CFG-01…CFG-07 (+ local GPU advanced) | CFG-01 existing computer; CFG-02 always-on when profile has scheduled work |
| I4 | Do you already pay for a subscription? | switch + plan picker | off |
| I5 | Runs around the clock (24/7) | switch | off → sets scheduled checks + memory sweeps to 24/day (720/mo), number shown and editable, labelled ASSUMPTION |

**v1.0 cut line — what is NOT on the default screen yet (MVP-Backlog §0.3, §3, §5, §7):**

- **I6 / H2 "Upgrade finished work" toggle** → v1.1 (P1-2). Compare view already shows the premium route on the same workload.
- **H4 fallback share picker** (0/1/5%) → v1.1 (P1-1). v1.0 shows the 100%-fallback ceiling sentence (W-07).
- **Advanced drawer** (cache-hit override, cache-write share, reliability adder, token multiplier, time-of-day selector, 3-group route override, supporting volumes, electricity watts/kWh, amortisation opt-in, token inspector) → v1.1 (P1-3).
- **Compare pinning & cadence preset** → v1.1 (P1-4/P1-5).
- **Do not build:** token-input mode, leaderboard/quality stars, live usage import, signup/accounts, plan-exhaustion predictor, per-workload fallback matrix, credits converter, supporting-vendor comparison, charts without data.
- **Engine must already support all of it** (fixtures T18/T20/T31/T34 pass) so v1.1 is UI-only.

**Progressive disclosure rule:** if a field cannot change the user's decision ≥10% or flip a verdict, it is advanced-only. Hidden V3 fields never enter V2 totals.

### 2.2 Four dimensions (output order fixed)

**Cost → Capacity → Capability → Infrastructure**, each a verdict chip + one sentence + expandable detail.

| Card | Collapsed | Expanded |
|---|---|---|
| **Cost** | `$6.68/mo typical · $3.79–$11.36` + `ESTIMATE` | cost lines (Model / Supporting services / Hosting / Electricity → Total; plus LLM-only sub-line; optional Hardware line), top levers, excluded |
| **Capacity** | verdict word + one sentence | named published constraints, window shape, exhaustion behaviour (`pauses` / `usage credits at API rates` / `stops` / `requires API key`), fallback cost sentence, source + check date |
| **Capability** | five-class label for dominant workload(s) + confidence + one-line rationale + binding-layer tag | full rationale, tested generation, weaknesses, `insufficient evidence` → "test on 10 of your own tasks" |
| **Infrastructure** | sentence + numbers (`Existing desktop, always on · $0/mo + ~$2.04 · comfortable to 6–9 parallel workers`) | specs, browser headroom, upfront/amortised, payback rule, upgrade path, disk note (43 GB state) |

Capacity verdict vocabulary: `Likely sufficient` · `May pause between usage windows` · `Parallel workers may hit concurrency limits` · `Limits not published by the provider` · `Not a durable contract` · `Not supported — not priced`.
Capability five classes: `Well suited` · `Adequate` · `Suitable with limitations` · `Not recommended` · `Insufficient evidence`.
Title/chips never colour-only; max one danger, two warnings, then a "N more" disclosure.

### 2.3 Uncertainty and labels

- **Three numbers, always:** typical (expected = mean per unit × units) + low (p25) + high (p90). A single point estimate is a defect.
- **Range meaning:** 25th–90th percentile of the real unit distribution, **not a confidence interval**. "A typical month lands here if your frequency is right; a month can land outside this band."
- **Why mean, not median:** five categories have mean ≥ 2× median (briefing 3.4×, monitoring 5.8×, editorial 2.8×, research 2.1×, short chat 1.6×). Medians understate automation-heavy profiles by 20–50%.
- **One confidence label per result** = weakest material input (almost always `medium` for profile projections) + reason sentence.
- **Hypothetical tag** on any non-DeepSeek model figure: "same work priced at <model> list rates, tokens held constant — a real model may use 2–3× more or fewer tokens."
- **Not modelled** visible under totals: taxes · cache writes where charged (lower bound) · long-context cliffs not crossed · setup/maintenance time · quality beyond the verdict · post-check-date price changes.
- **Formatting:** <$10 two decimals; $10–$999 whole dollars; ≥$1,000 two significant figures; percentages whole numbers, <1% as `<1%`; never 4-decimal dollars in UI.
- **Unknowns stay unknown:** `not published`, `insufficient evidence`, `we didn't model this` — never zero, never invented.

### 2.4 Subscriptions: total vs incremental (H1 is the subscription path)

```
total_monthly       = plan_price + API cost of units NOT covered by the plan
                      + reliability on uncovered engineering units
                      + supporting services + hosting + electricity
incremental_monthly = total_monthly − plan_price  (when plan_already_paid)
api_equivalent_total      = all units at the configured API route
interactive_api_equivalent = covered units (W01/W02) at premium_model list rates
```

- Selecting a plan routes **W01/W02 to the plan**, leaves background/engineering on the chosen API route (`plan_workloads` default `["W01","W02"]`).
- Plan-covered units cost $0 in the engine and take **no reliability adder** (reruns happen inside the plan).
- **Never convert a plan price into tokens.** Only `zai-glm-coding-plan-lite-pro-max-plan` has `allowance_quantified=true`.
- Emit `subscription_allowance_unverified` (or `..._verified_only_as_credit_windows` for Z.ai) every time. Copy always says "if the plan covers it".
- Pay-back line: `interactive_api_equivalent ≥ plan_price` → pays for itself. PA/ChatGPT Plus: $65.22 ≥ $20 yes. Dev/ChatGPT Plus: $14.84 < $20 no. Casual: plan is not worth buying ($0.55 interactive API).
- Exhaustion behaviour from `rate_limits_quotas.json`: OpenAI pauses until reset unless usage credits; Anthropic wait/upgrade/usage credits; Z.ai no cash fallback; Google Ultra pilot needs API key; Nous → free model/wait/PAYG. Bundle credits are separate money (W-14).

### 2.5 No token knowledge

- Inputs are activities and frequencies in units/month; profile + defaults is a complete answer. The only token-facing inputs (cache share, token multiplier) are advanced and pre-filled from measurement. Tokens are an inspectable output.
- Work editor: non-zero rows for the selected profile; stepper + typed number (`inputmode="decimal"`, 0–10,000, "~33 a day" helper above 1,000); "Add an activity" exposes W01–W13 with double-count rules enforced; "Reset to preset"; "What's typical?" helper shows preset frequency + measured unit range.
- The 5 profiles are "shopping carts of measured units", every quantity editable. `power_user` is labelled **"Observed heavy user (Ken, Sep–Dec 2026)"**, not "recommended".

### 2.6 Warning policy

- **W-01…W-15** are the fixed inventory (Provider doc Part 3 §3; exact copy in Product-Spec §6.4). Map records from `rate_limits_quotas.json` → warnings; no provider number hard-coded in UI; **rule table must be transcribed into a data module** (GAP-10).
- **Blocked, not warned:** `policy_risk = prohibited_do_not_use` routes (`access-openai-oauth-token-reuse`, `access-anthropic-max-proxy`) are absent from the picker and unpurchasable by URL; a hand-edited URL shows the plain-language refusal and falls back to default.
- **At-risk/pilot routes** selectable with amber label + W-10: `access-anthropic-claude-cli-route`, `access-xai-oauth`, `access-google-ultra-pilot` (ends 2027-01-09), `access-google-antigravity-cli`, `access-google-gemini-cli`.
- **Hosting warnings:** "Hosting costs more than your model bill" · "A 2 GB server will not run browser automation" · "Your agent stops when this machine sleeps" · "$899 upfront ≈ 37 months of a $24/month VPS" · "Disk: a busy agent produced 43 GB of state in 6–9 months."
- **Supporting warnings:** beyond free search tier (1,000/mo) · >25% of total bill ("a pricier model won't fix that") · deep-research runs priced per run ($0.30–$3, $15–$150/mo band).
- **Freshness inline:** "Gemini 3.8 Flash price doubles on 1 Jan 2027" · "Google AI Ultra pilot ends 9 Jan 2027".
- **Never:** "unlimited", "free forever", "no limits"; never a quota the provider doesn't publish; never "likely sufficient" when limits are unknown.

### 2.7 Engine contract (from Product-Spec §7 + actual `calc_reference.calculate`)

UI is a pure function of `(scenario state) → calc_reference result`. No clock or network at render time.

**Inputs:** `profile_id` or `activity_mix[{workload_id, band, units_per_month, cost_mean/cost_p25/cost_p90/tokens_median}]`; `model_ref{provider, model, regime}` (alias `model`); `hybrid[{workloads:[ids], model|model_ref}]`; `fallback{share, model}`; `subscription{plan_id, plan_already_paid, plan_workloads, premium_model}`; `peak{mode, start_utc, duration_h, fraction}`; `reliability` (`off`|`engineering_15`); `cache_share_override`; `cache_write_share`; `token_multiplier`; `hosting_id` (`CFG-01`…`CFG-08`) or `hosting_usd`/`electricity_usd`; `show_ownership`; `supporting_mode` (`default_free_tier`|`list_price`|`explicit`|`none`) + `supporting_explicit`.

**Outputs:** `cost_usd{llm_api_expected, llm_api_low_p25, llm_api_high_p90, reliability_added, fixed_subscription, supporting_services, hosting, electricity, hardware_amortization_excluded, total_monthly_expected, incremental_monthly_expected, api_equivalent_total, interactive_api_equivalent}`; `range_usd{low, expected, high}`; `breakdown[]`; `tokens_per_month{}`; `supporting_detail`; `hosting_detail`; `confidence`; `evidence_labels`; `flags[]`; `notes[]`; `inputs{}`; `assumptions{}`.

**Derived by UI layer (not the engine):** capacity verdict + warnings; suitability cells; infrastructure card; labels/confidence; provenance (dataset version, checked date, source ids); "not modelled"; formatting.

---

## 3. Build-data map — narrative (full detail in `BUILD-DATA-MAP.json → inputs[IN-01…IN-23]`)

All bundle paths below are relative to `/home/matthew/wiki/projects/agent-cost-research/deliverables/datasets/bundle/`.

### 3.1 Harness (IN-01)

| Aspect | Mapping |
|---|---|
| Calculator input | OpenClaw / Hermes / Both (enum) |
| Source keys | `framework_compatibility.json.rows[].hermes / .openclaw / .agent_usable / .support_status`; `workload_benchmarks.json.rows[].primary.harness / secondary[].harness`; `usage_profiles.json.profiles[power_user].anchor` (combined measured) |
| Units / default | n/a; default **Both** (title reads both harnesses) |
| Transformation | **No price multiplier.** Filters route compatibility and "works in X" copy. `Both` = one combined activity mix (power_user is the combined anchor). Never sum Hermes and OpenClaw totals for the same period (double-count rule 4). R14 engine has **no harness key** — same profile/model/hosting must yield identical cost regardless of harness selection. |
| Confidence / label | n/a (not a priced input) |
| Note | Prompt §6 requires the selector; V2 mockup has no visible control. Measured shapes are harness-labelled (W01–W08 OpenClaw-primary, W09–W11 Hermes); no harness token multiplier exists in the bundle — do not invent one. |

### 3.2 Profiles and intensity (IN-02, IN-03)

**`usage_profiles.json.meta.editable_defaults`:** `activity_mix[].units_per_month` (number ≥0, default per profile); `parallel_busy_days_per_month` (0–31, per profile); `reliability_overhead_pct` (default 15%, off in anchors); `cache_share_pct` per workload (90–98.7%); `model_and_provider` (DeepSeek V4.1 Flash); `time_of_day_offpeak` (off-peak).

| profile_id | Units/mo | Model low / expected / high ($/mo, DS Flash off-peak) | Tokens/mo (approx) | Confidence / basis |
|---|---:|---|---:|---|
| `casual_assistant` | 17 | 0.12 / **0.61** / 1.47 | 46M | composite: unit costs measured, frequencies ASSUMPTION |
| `personal_assistant` | 131 | 1.75 / **4.64** / 9.32 | 364M | composite; default profile |
| `solo_creator_researcher` | 158 | 2.19 / **5.68** / 11.79 | 469M | composite; added by R04 for non-coding editorial work |
| `autonomous_developer` | 140.5 | 6.68 / **11.63** / 21.14 | 1.44B | composite |
| `power_user` | 1,027.6 | 33.72 / **60.05** / 108.38 | 6.05B | MEASURED anchor for 90-day decomposition; typical-month expectation is an estimate |

`BUILD-DATA-MAP.json → data.profiles[].activity_mix[]` holds every row (workload_id, band, activity label, unit, units_per_month, basis, per-unit median/mean/p25/p90, tokens_per_unit_median, confidence).

**Intensity (Light / Typical / Heavy):** not in the bundle. Product-Spec §5.7 defines it as a cadence preset ×0.5/×1/×2, labelled ASSUMPTION; MVP-Backlog P1-5 defers cadence presets to v1.1; mockup IMG_8620 shows it on the default screen. **Conservative resolution (CONFLICT-01):** scale **activity frequency only**, label the assumption, never scale hosting/electricity/plan/supporting; prefer profile-specific mixes if M03 authors them.

### 3.3 Activities and work (IN-04 … IN-09)

`workload_benchmarks.json` rows = the 13-category catalogue (W01–W13). Key fields: `workload_id, name, unit, plain_language_example, tokens{mean_total,total{p10..max},input_uncached.median,cache_read.median,output.median}, cost_usd{median,mean,p25,p90,min,max}, requests, frequency_default{typical_per_month,range_per_month,basis,observed_ken_per_month}, sample_size, confidence, evidence_label, primary, secondary`.

| ID | Unit | n | Median $ | Mean $ | p25 $ | p90 $ | Cache share | Confidence |
|---|---|---:|---:|---:|---:|---:|---:|---|
| W01 Short conversation | one session ≤20 calls | 37 | 0.0091 | 0.0149 | 0.0000 | 0.0343 | 90.0% | medium |
| W02 Extended conversation | one session >200 calls (medium band 21–200) | 56 | 0.9205 | 1.0725 | 0.6773 | 1.6851 | 98.1% | medium |
| W03 Daily briefing | one briefing run | 226 | 0.0067 | 0.0227 | 0.0000 | 0.0584 | 97.2% | medium |
| W04 Scheduled monitoring | one check run | 610 | 0.0009 | 0.0052 | 0.0000 | 0.0106 | 92.8% | medium |
| W05 Memory/maintenance | one maintenance run | 1,455 | 0.0073 | 0.0112 | 0.0053 | 0.0229 | 94.9% | medium |
| W06 Simple research | one session ≤50 calls | 174 | 0.0099 | 0.0205 | 0.0008 | 0.0564 | 94.6% | medium |
| W07 Deep research | one session >50 calls / card | 127 | 0.0442 | 0.0427 | 0.0172 | 0.0798 | 97.3% | medium |
| W08 Editorial workflow | one editorial run | 313 | 0.0042 | 0.0118 | 0.0000 | 0.0415 | 95.8% | medium |
| W09 Small coding task | one agent task/card | 566 | 0.0805 | 0.0900 | 0.0486 | 0.1753 | 98.3% | **high** (Hermes+DeepSeek basis only) |
| W10 Medium engineering project | one board 10–24 tasks | 22 | 1.5326 | 1.6654 | 1.0741 | 2.7700 | 98.3% | medium |
| W11 Long autonomous sprint | one board ≥25 tasks | 4 | 2.6300 | 3.2418 | 2.5700 | 4.4664 | 98.2% | **low** |
| W12 Parallel agent workload | one parallel-busy day (not a token unit) | 91 days | 2.9300 | 3.2206 | — | 4.4300 | 98.1% | medium (association) |
| W13 Delegated subagent | one subagent session | 272 | 0.0180 | 0.0226 | 0.0143 | 0.0369 | 92.6% | medium |

**Double-count rules (enforce in UI and engine):** never add W09 to W10/W11; never add W13 to parents (nested); never add W08 to a W10 board that may contain editorial cards; never sum Hermes and OpenClaw totals for the same period; W12 is a day multiplier, not an extra workload; a profile is a sum over its own activity mix.

**Token shapes (`calc_reference._build_shapes`):** W01–W08/W13 from median buckets (normalised); W09/W10/W12 = 98.28% cache + non-cached split from W11 buckets (7.44M uncached / 3.03M output); W11 = Peach Garden buckets (7.44M / 769.6M / 3.03M → 0.95% / 98.66% / 0.39%). Reasoning is a subset of output. Unit tokens `T_w` = `tokens.mean_total` where measured; otherwise **DERIVED** `cost_mean ÷ blend(shape, DS off-peak) × 1e6` (W09–W11 and banded W02 rows).

**Advanced controls:** `cache_share_override` (fraction; 0.9828→0.95 on W09 = +117.0%, T31); `cache_write_share` (default 0; applies only where price row has write rate; T33 +1.8%); `token_multiplier` (default 1.0, range 0.5–2.0; T34 ×2 → $23.25); `reliability` (`off` default; `engineering_15` adds 0.15 × W09–W11 subtotals; T15 $11.63→$13.18).

### 3.4 Power-user runtime, queues, sprints (IN-10 … IN-13)

| Question (mockup) | Data mapping | Conservative rule |
|---|---|---|
| Active runtime per day / days per week (V3 IMG_8633) | **No dataset maps hours→units.** `time_dependent_pricing.json.rows[TD-deepseek-peak]` + engine `peak.schedule{start_utc,duration_h}`; `hardware_hosting.json` capacity notes | Runtime does **not** convert to tokens; no $/hour. Map to editable activity units/month (show resolved units), `peak.schedule` duration for DeepSeek exposure, and capacity copy. |
| Workers in parallel on busy days (V3 IMG_8633/8638) | `workload_benchmarks.json.rows[W12]` buckets (1: $0.0401 med; 2: $0.0791; 3–4: $1.6484; 5–9: $2.93 med / $3.2206 mean; 10+: $4.43 med); `hardware_hosting.json.rows[CFG-02].parallel_worker_capacity` (peak 18, p90 6, p95 9); CFG-04 "1–3 sessions"; CFG-05 "6–12" | Workers affect **capacity, RAM, disk, rate-limit pressure**, not a per-worker price multiplier. 4 workers on fixed work ≠ 4× cost. W12 only if busy days explicitly modeled; never alongside the underlying work. |
| Substantial multi-hour projects (W10) | `rows[W10]`: mean $1.6654, p25 $1.0741, p90 $2.77; unit = board 10–24 tasks incl. retries | Per-board cost; never add W09 cards inside. |
| Long/overnight sprints (W11) | `rows[W11]`: mean $3.2418, p25 $2.57, p90 $4.4664, median $2.63; n=4 low confidence; Peach Garden 42 cards/67 runs/57 sessions/5,661 calls/26h15m, $5.243 linked | Cost is per sprint board (≥25 tasks, all runs/retries). "Once or twice a month" ≈ observed 1.3/mo → $4.21/mo (mockup 8633). Duration 24–48h is illustrative: 26h from 12:00 PST Thu = 7/26 peak → q 0.2692 → ×1.2692 → **$4.11**. Observed anchor: dashboard **$7.59**, account reconciliation **$7.08**, Hermes-linked **$5.24** — scope differs; never promise "$7.59 per sprint". |
| Continuous queue / busy month | `observed_actuals.monthly_ledger_estimates` (Dec run-rate $131.50), `usage_profiles.power_user` | Busy month = ×2.2 power-user activity scaling (electricity fixed): verified engine **model $132.10, total $134.14, range $76.23–$240.47** (mockup 8635 "$134", "$76–$240"). |

### 3.5 Models, routes, hybrid (IN-14, IN-15)

**Price lookup.** `pricing.json.rows[]`: `price_id, provider, model_or_plan, access_method, price_regime, price_input_per_1m, price_output_per_1m, price_cache_read_per_1m, price_cache_write_5m_per_1m, price_cache_write_1h_per_1m, context_window_tokens, changes_on, time_dependent, verified_date, confidence, source_ids` — 59 rows / 13 providers. `other_pricing_rules.json` carries the local-inference row (`provider:"local"`, `model_or_plan:"self-hosted open weights"`, `row_type:"local_inference"`) and 22 non-API rows (plans/fees/rules). `models.json` (53 rows) links display names, price rows/regimes, context, framework support and `suitability_option_id`.

**Curated route picker (Product-Spec §5.3; mockup 8625 order):**

| Row | provider / model / regime | Input / output / cache-read per 1M |
|---|---|---|
| DeepSeek V4.1 Flash API off-peak | `deepseek` / `deepseek-flash` / `off_peak` | 0.15 / 0.60 / 0.003 |
| DeepSeek V4.1 Flash API peak | same / `peak` | 0.30 / 1.20 / 0.006 (2×; Mon–Fri 01–04, 06–10 UTC) |
| GPT-6 Luna | `openai` / `gpt-6-luna` / `standard` | 0.10 / 0.50 / 0.01 |
| Claude Haiku 5.5 | `anthropic` / `claude-haiku-5-5` / `standard` | 0.10 / 0.50 / 0.01 (5× over 100k prompt) |
| GLM-5.3 Flash | `zai` / `GLM-5.3-Flash` / `standard` | 0.15 / 0.50 / 0.03 |
| GPT-6.2 Sol | `openai` / `gpt-6.2-sol` / `standard` | 2.00 / 10.00 / 0.10 |
| Claude Sonnet 5.6 | `anthropic` / `claude-sonnet-5-6` / `standard` | 2.00 / 10.00 / 0.10 |
| Gemini 3.8 Flash | `google` / `gemini-3.8-flash` / `standard` | 0.75 / 3.75 / 0.075 (doubles 2027-01-01) |
| Local model | `local` / `self-hosted open weights` / `standard` | $0 API; hardware + electricity |
| See all 59 price rows | full `pricing.json` | — |

Regimes are **never averaged**. Default regime: `off_peak` for deepseek, `standard` otherwise. Aliases: `short` → `short_context (<200k prompt)`, `long` → `long_context (>=200k prompt)` (xAI Grok 4.7 casual = $29.26 short row, T35; not $58.52).

**Engine transformation:** `ratio r_w = blend(shape,target) / blend(shape, DS off-peak)`; `unit_cost = cost_mean × r_w × (1 + q if DS off-peak) × k`. `p_cache` falls back to `p_in` with flag `cache_price_unknown`. Every non-DeepSeek figure is **HYPOTHETICAL**. Missing price row / unknown regime must **raise or flag**, never become $0 (GAP-02).

**Access routes / policy (`access_methods.json`, `framework_compatibility.json`):** 26 routes. `policy_risk` values: `supported`, `supported_with_limits`, `discretionary_at_risk`, `pilot_may_end`, `self_supported`, `not_suitable_for_agents`, `prohibited_do_not_use`. Prohibited: `access-openai-oauth-token-reuse`, `access-anthropic-max-proxy` (block). At-risk/pilot: `access-anthropic-claude-cli-route`, `access-xai-oauth`, `access-google-ultra-pilot` (ends 2027-01-09), `access-google-antigravity-cli`, `access-google-gemini-cli`. Supported subscription routes: OpenAI SIWC (`access-openai-siwc`) / Codex OAuth (`access-openai-codex-oauth`), Z.ai Coding Plan, Nous Portal, Ollama Cloud (and Google Ultra pilot until expiry). Unresolved: Hermes × Google Ultra pilot; Hermes × OpenAI SIWC — verify installed build before showing as verified (GAP-08).

**Hybrid / fallback:** `hybrid[{workloads, model}]` assigns a price per workload (H2/H3 style), default none; `fallback{share, model}` blends `(1−share)·primary + share·alt`, default 0, flags `fallback_blend`. 1%/5%/10% on Sonnet = +20.9% / +104.5% / +209.1% (dev $14.06 / $23.79 / $35.95); 100% = $254.78.

### 3.6 Subscriptions (IN-16, IN-17)

- **Plans:** `subscription_plans.json.rows[]` — 32 rows, keys `plan_id, provider, plan_name, plan_type, monthly_price_usd, included_api_credits_usd_month, price_regime, allowance_quantified, allowance_note, agent_use_note, documented_terms, source_ids, verified_date, confidence`.
- **Curated picker:** ChatGPT Free $0 / Go $8 / Plus $20 / Pro $100 · Claude Pro $20 / Max $100 / Ultra $200 · Google AI Plus $4.99 / AI Pro $19.99 / Ultra 5x $99.99 / Ultra 20x $199.99 · Z.ai GLM Coding Plan Lite/Pro/Max from $18 (only `allowance_quantified=true`; credit windows Lite 2,000/5h & 10,000/wk; Pro 12,000/60,000; Max 28,000/140,000) · Nous Portal Free $0 / Plus $20 / Super $100 / Ultra $200 · Ollama Cloud PAYG $0 / Pro $20 / Max $100 · None.
- **`allowance_quantified` is false for every plan except Z.ai.** `qwen-...-plan` has `monthly_price_usd: null` → hide/disable, never display as $0 (GAP-12).
- **Included API credits** (separate money, W-14): Anthropic Max $100 / Ultra $200; Google AI Pro $10 / Ultra 5x $40 / Ultra 20x $100; Ollama Pro $60 (from records); etc. — read the row fields, don't hard-code.
- **Windows/exhaustion (`rate_limits_quotas.json`):** `oa-sub-windows` 5-hour + weekly (Pro: no 5h on eligible tiers, weekly still applies → W-15); `oa-sub-exhaustion` pause until reset unless usage credits; `an-sub-windows` 5-hour + weekly; `an-sub-exhaustion` wait/upgrade/usage credits; `go-ultra-pilot-terms` 30-day pilot to 2027-01-09, personal Ultra only; `zai-plan-*-credits`; `np-windows` daily+weekly+monthly, no allowance published; `ol-plans` monthly credits.
- **Engine input/output formulas** in §2.4. T21/T22/T23 expected values in §6.

### 3.7 Hosting and electricity (IN-18, IN-19)

`hardware_hosting.json.rows[]` — `id, configuration, category, upfront_cost_usd{typical,low,high}, monthly_recurring_usd{typical,low,high}, electricity_monthly_usd{typical,low,high}, amortized_hardware_monthly_usd_36mo, total_monthly_ownership_usd_typical, specs, browser_automation, parallel_worker_capacity, best_for, os_framework_compat, confidence, notes`. Also `profile_recommendations[]` (per-profile minimum viable / recommended / upgrade path / range), `economics[]` (payback months), `calculator_treatment` (default fields), `electricity_anchors_usd_per_month` (4–400 W), `electricity_assumptions` (`rate_usd_per_kwh: 0.1864`, EIA Oct 2026).

| CFG | Configuration | Upfront | Monthly | Electricity | Amortised (36 mo) | Capacity / note |
|---|---|---:|---:|---:|---:|---|
| CFG-01 | Existing laptop/desktop (not always on) | 0 | 0 | 2.04 (1.09–4.76) | 0 | 1–3 sessions; stops when it sleeps |
| CFG-02 | Existing always-on home computer (the-rig) | 0 | 0 | 2.04 (1.09–4.76) | 0 | measured peak 18 concurrent; p90 6, p95 9; high confidence |
| CFG-03 | New Mac mini / home server | 899 (899–1699) | 0 | 1.09 (0.54–3.40) | 24.97 | 5–10 sessions on 16 GB |
| CFG-04 | Small cloud VPS (2 vCPU/4 GB) | 0 | 24 (6.42–24) | 0 | 0 | 1–3 sessions; marginal browser at 4 GB |
| CFG-05 | Powerful cloud VPS (4–8 vCPU/8–16 GB) | 0 | 48 (35.67–96) | 0 | 0 | 6–12 sessions; browser comfortable |
| CFG-06 | Local GPU inference | 4500 (2499–6500) | 0 | 18.10 (10.89–54.43) | 125.00 | 133 W; does not pay back at single-user spend; advanced only |
| CFG-07 | Managed agent hosting | 0 | 19.90 (6–49) | 0 | 0 | low confidence vendors; 4 vCPU/8 GB example |
| CFG-08 | Rented cloud GPU | 0 | 343 (343–3200) | 0 | 0 | advanced only |

- **Default total** = `monthly_recurring.typical + electricity.typical`; amortisation excluded and returned in `hardware_amortization_excluded_usd` + flag `hardware_amortization_excluded`; `show_ownership=true` adds it.
- **Defaults:** CFG-01 for casual/chat-only; CFG-02 when profile/background includes scheduled work (mockup 8620 default) — CONFLICT-04.
- **Payback:** `upfront ÷ monthly hosting (or spend)`; $899 Mac mini ≈ 37.5 months of a $24 VPS; vs $48 VPS 18.7 months; vs managed $19.90 45.2 months.
- **Browser automation:** +0.7–1.1 GB RAM per concurrent browser; flips <4 GB VPS to inadequate.
- **Electricity formula:** watts/1000 × 24 × 30.4 × rate → matches anchors (15 W → $2.04; 8 W → $1.09; 133 W → $18.10). VPS/managed = $0 (included).

### 3.8 Supporting services (IN-20, IN-21)

`supporting_service_costs.json`: `defaults[]` per profile; `rows[]` (65; 51 non-calibration) with `id, category, service, plan_or_tier, billing_model, metric, unit_price_usd, unit, free_tier, calculator_role, essentiality, confidence, source_id, retrieved_utc`; `scenarios{}` (measured 90d, research-heavy month, optional add-ons).

| Profile | Searches/mo | Extracts/mo | Other defaults | Default cost |
|---|---:|---:|---|---:|
| casual | 15 | 5 | images 0, browser 0, embeddings 0, storage 0, Workers off | $0 |
| personal | 150 | 30 | same | $0 |
| solo creator/researcher | 400 | 120 | same | $0 (list price $2.96) |
| autonomous developer | 200 | 80 | same | $0 |
| power user | 650 (measured 664) | 220 (measured 221) | same | $0 |

**Calculator rules (currently hard-coded in `calc_reference.supporting_cost`; codify in data module, GAP-04):**
`search = max(0, calls − 1000)/1000 × $5.00` (SVC-WS-02; SVC-WS-01 $1/1k turbo toggle) · `extract = max(0, calls − 1000) × $0.008` (SVC-RE-02) · `images = n × $0.053` (SVC-IM-02) · `browser = hours × $0.12` (SVC-BR-03) · `embeddings = tokens/1M × $0.02` (SVC-EM-01). Modes: `default_free_tier` ($0 via allowances), `list_price` (charge from first call; uses profile defaults), `explicit` (arbitrary volumes with allowances), `none`. Independent line, never folded into LLM rate.
**Not in reference engine (advanced add-ons, rows exist with `calculator_role`):** Cloudflare Workers Paid $5/mo (SVC-CL-04), R2 $0.0185/GB-month after 10 GB free, D1, Pinecone Builder $20, Zep $125, deep-research runs $0.30–$3/run. Excluded by default: Apollo, Instantly, MailerLite, Airtable, HeyGen.
**Measured calibration:** Ken 90d — 1,994 searches, 661 extractions, 8 images, 489 local browser sessions, 0 embedding API calls; **$0 cash paid**; list-price equivalent ~$2–$10 (≤ ~9% of model spend). Research-heavy scenario: $8 LLM + 1,500 searches + 300 extracts = **$15.98** (search $7.50 + extract $2.40) — see GAP-03 for why the reference engine can't reproduce it.

### 3.9 DeepSeek pricing windows (IN-22, IN-23)

- **Rule:** `time_dependent_pricing.json.rows[TD-deepseek-peak]` — peak **Mon–Fri 01:00–04:00 and 06:00–10:00 UTC**, excluding Chinese public holidays (makeup working weekends off-peak all day); multiplier 2.0; effective 2026-09-10T04:00Z. 35 peak hours / 168 = **0.20833**.
- **Modes (`peak`):** `off_peak` (0, default) · `uniform_week` (0.20833 → ×1.2083, +20.8%) · `schedule` (`start_utc` + `duration_h`, 10-minute steps; q = peak hours ÷ duration) · `fraction` (explicit q). Effective multiplier on DeepSeek **off-peak rows** = `1 + q`; 2× on peak rows already in price. Non-DeepSeek schedules emit `peak_schedule_ignored`. Never average peak/off-peak rows.
- **Verified examples:** T16 power user uniform $72.56; T17 dev 8h from 06:00Z Tue q=0.5 → $17.44; 26h Thu noon PST q=0.2692 → ×1.2692 (mockup 1.27×; W11 $4.11); 8h 22:00 PST Mon ×1.50; 8h Tue 02:00–09:00 PST ×1.00; 24h weekday ×1.29; weekend ×1.00.
- **Share with the existing DeepSeek calculator:** reuse `src/lib/deepseek-pricing.js` (`createPricingRules`, `classifyInstant`, `getPeakIntervals`, `getSegments`, `getNextTransition`, `getCoverage`, `multiplierForDurations`) and `src/lib/deepseek-pricing-data.js` (`PRICING_DATASET` version 2026.12.16, `HOLIDAY_DATASET` verified through 2027-12-31). Do **not** copy rates or rebuild peak windows/holiday precedence; link both ways. The old tool answers "what share of this window is peak"; the new one answers "what will my month cost" — keep both and state the even-spread assumption.
- **Other time rules:** `TD-xai-long-context` (≥200k prompt 2× whole request), `TD-openai-long-context` (>272k input reprices whole request), `TD-anthropic-haiku-step` (>100k 5×), `TD-anthropic-cache-write-tiers`, `TD-google-gemini-3x-step` (doubles 2027-01-01), `TD-zai-plan-peak` (06–10 UTC off-peak credit rate 50%), `TD-ollama-cloud-peak`, `TD-openai-batch-background` (Batch 50%, Background −30/−40%, Fast 2×, Ultrafast 3× to 2027-02-28), `TD-expiring-promos` (OpenAI Fast Business 2026-12-31; Google Ultra pilot 2027-01-09; Z.ai Flash promo 2027-01-31; Ultrafast 2027-02-28).

### 3.10 Capability and limits (derived by UI)

- **Suitability:** `capability_suitability.json` — 20 options × 11 workloads (C01–C11) = 220 cells; each `{option_id, provider, model, family, workload_id, workload, suitability, confidence, constraint_layer, rationale, evidence_ids}`. Classes: Well suited 48 / Adequate 87 / Suitable with limitations 32 / Not recommended 31 / Insufficient evidence 22. Confidence: high 2 / medium 123 / low 73 / insufficient 22. Workloads map to R04: C01←W01–W02, C02←W03–W04–W06, C03←W04–W05, C04←W05, C05←W06, C06←W07, C07←W08, C08←W09–W10, C09←W11, C10←W12–W13, C11←none (vision). Map pricing models to options via `models.json.suitability_option_id` (GAP-13). 10 `calculator_requirements` (R08-01…10) and `layer_separation` (model / provider_access / capacity / framework / cost) are in the map JSON.
- **Limits:** `rate_limits_quotas.json` — 123 records (`documented` 104, `unknown` 13, `community_observed` 6; `record_type` values include `rate_limit`, `concurrency`, `spend_cap`, `subscription_window`, `subscription_economics`, `unknown_limit`, `policy`). 15 warning rules W-01…W-15 (Provider doc Part 3 §3 + Product-Spec §6.4). Key anchors: DeepSeek concurrency 2,500 Flash / 500 V4-Pro, no published RPM/TPM; Google Tier 1 $10 per rolling 10 min; Anthropic excludes cache reads from ITPM, OpenAI/xAI count cached; OpenAI >272k cliff; xAI ≥200k 2×; Haiku >100k 5×. No "likely sufficient" for unknown limits.
- **Provenance:** `source_references.json` (282), `flags.json` (244; read policy there), `bundle.json` (versions, counts, sha256, limitations, refresh pointers).

---

## 4. Output contract → UI

`BUILD-DATA-MAP.json → outputs` lists exact keys. Practical rules:

- **Cost lines order:** Model (API) · Supporting services (search & tools) · Hosting · Electricity → Total monthly cost of ownership. Always show **LLM only** sub-line. Optional `Hardware ($899 ÷ 36 mo) +$24.97` only when ownership toggle on.
- **Range display** uses the engine `range_usd` (or `llm_api_low_p25/high_p90` for model-only route rows) — remember total ranges include hosting/electricity; route-picker ranges do not.
- **Breakdown ("What's eating your bill")** rows ordered by expected cost: activity name, units ("2 per month"), share of model bill, typical $; expanded row shows tokens/unit, calls, cache %, basis (n, window, confidence), source, inline what-if stepper. V3 groups into Autonomous work (W09/W10/W11 sub-rows) · Strategic conversations · Scheduled work & memory · Research & editorial (mockup 8636).
- **Provenance footer:** `dataset_version R14-bundle-1.0.0`, `as_of / prices checked 24 Dec 2026`, source count, method link, "not affiliated with Nous Research / OpenClaw".
- **Flags → warnings:** engine flags (`fallback_blend`, `token_multiplier_sensitivity`, `cache_share_override`, `hardware_amortization_excluded`, `local_model_api_zero`, `subscription_allowance_unverified`, `subscription_allowance_verified_only_as_credit_windows`, `peak_schedule_ignored`, `cache_price_unknown`) plus record lookups drive the cards.

---

## 5. Canonical reference scenarios / fixtures (M01-F01 … M01-F15)

All numbers below were executed against `calc_reference` + `R14-bundle-1.0.0` on 2026-12-25; full configs/variants are in `BUILD-DATA-MAP.json → fixtures[]`. Model = DeepSeek Flash off-peak unless stated; reliability off; supporting default free tier; hosting none unless stated. (All are ESTIMATEs; non-DeepSeek model figures are HYPOTHETICAL.)

| ID | Scenario | Config summary | Expected (verified) | R14 tests / mockups |
|---|---|---|---|---|
| **M01-F01** | Casual assistant, existing computer | casual + CFG-01 | model **$0.61** (0.12–1.47), electricity $2.04, total **$2.65** (range 2.16–3.51) | T01; J1 |
| **M01-F02** | Personal assistant (default), existing always-on | personal + CFG-02 | model **$4.64** (1.75–9.32), electricity $2.04, total **$6.68** (3.79–11.36); activity subtotals 0.37 / 0.74 / 2.15 / 0.68 / 0.16 / 0.34 / 0.21 | T02; 8621/8624/8626/8627/8628/8629 |
| **M01-F03** | Solo creator / researcher | solo_creator_researcher | **$5.68** (2.19–11.79); supporting list price +$2.96 → $8.64 (T28); free tier $0 (T29); Gemini 3.8 Flash $61.09 (T12) | T03, T12, T28, T29 |
| **M01-F04** | Autonomous developer | autonomous_developer | **$11.63** (6.68–21.14); +15% reliability $13.18 (+$1.55, T15); +CFG-02 $13.67 (T26); Sonnet 5.6 $254.78 (T10/T14) / with reliability $289.53 (T19) / H2 $267.65 (T18); existing desktop $13.67 | T04, T10, T14, T15, T18, T19, T26; 8633/8636 |
| **M01-F05** | Both harnesses = power_user combined | power_user + CFG-02 | model **$60.05** (33.72–108.38), electricity $2.04, total **$62.09** (35.76–110.42); anchor $146.16/90d = $48.72/mo, Dec ~$131.50/mo | T05; 8635/8636 |
| **M01-F06** | Continuous queue / busy month (×2.2) | power_user mix ×2.2 + CFG-02 | model **$132.10** (74.19–238.43), total **$134.14**, range **$76.23–$240.47** | derived M01; 8635 |
| **M01-F07** | Overnight sprint (W11) | W11 ×1 | **$3.24** (2.57–4.47); 26h Thu noon PST schedule q=0.2692 → **$4.11**; 8h 06:00Z q=0.5 → $4.86; at 1.3/mo = $4.21/mo; observed $7.59 / $7.08 / $5.24 | T17 method, T32 anchor; 8633/8634 |
| **M01-F08** | Existing subscription (H1) | PA + ChatGPT Plus $20 paid + premium GPT-6.2 Sol | total **$21.38**, incremental **$1.38**, api equiv $4.64, interactive equiv **$65.22**; +CFG-02 → **$23.42** (22.21–25.36) / incremental **$3.42** (2.21–5.36); +CFG-05 $24 → $45.38 / $25.38; power_user+Pro $100 → $142.75 / $42.75 (T22); dev+Plus → $30.84 / $10.84, interactive $14.84 (does not pay, T23) | T21, T22, T23; 8627/8628 |
| **M01-F09** | API fallback share | dev + fallback Sonnet | 5% **$23.79** (+104.5%); 1% $14.06; 10% $35.95; 100% $254.78 (ceiling); flag fallback_blend | T20; 8637 |
| **M01-F10** | Existing computer vs VPS vs new Mac vs GPU | PA + CFG-04 / CFG-05 / CFG-03; local+CFG-06 | VPS small **$28.64** (25.75–33.32); VPS powerful $52.64 (CFG-05 typical $48); Mac mini $5.73 + amort excl $24.97; local GPU $18.10 + amort excl $125.00; dev+CFG-02 $13.67 | T24, T25, T26, T27; 8629/8638 |
| **M01-F11** | Search / supporting costs | solo_creator list_price; explicit; defaults | list $2.96 → $8.64 (T28); default $0 (T29); explicit 1,500/300/20 images/10h = $4.76 (T30); R11 $15.98 manual (not engine-representable) | T28, T29, T30; 8629 |
| **M01-F12** | DeepSeek windows: off-peak / mixed / peak | power_user uniform_week; peak rows; dev 8h schedule | uniform $72.56 (q=0.20833, +20.8%), +CFG-02 $74.60; all-peak rows power $120.09 (casual $1.22 T06); dev 8h 06:00Z q=0.5 → $17.44 (T17); dev all-peak $23.25 | T01–T07, T16, T17; 8634/8637 |
| **M01-F13** | Mode switching + 24/7 mapping | V2 default = F02; I5 sets W04=W05=720/mo | default total $6.68 unchanged by hidden V3 fields; PA 24/7: model **$15.96** (5.41–32.44), +CFG-02 total **$18.00** (7.45–34.48) | T02; 8620/8623/8635 |
| **M01-F14** | Zero / extreme / invalid | zero units; local no hosting; cache 0.95; ×2; cache 0; 10,000 units; unknown ids; negative units | zero → $0.00 (T36); local no hosting → $0 + flag (T37); W09×100 95% cache → $19.53 (T31); baseline $9.00 (T32); write share 0.2 → $90.65 (T33); ×2 → $23.25 (T34); grok-4.7 short $29.26 (T35); W01×10,000 → $149.00; W09×100 cache 0 → $324.66; unknown regime/workload → KeyError; **negative units → −$0.07 (BUG — must reject)** | T31–T36; GAP-02 |
| **M01-F15** | Local model + picker/compare samples | local, CFG-06; mockup 8625 / 8628 values | local $0 API; CFG-06 $18.10 + amort excl $125.00 (T27); PA route list: DS off-peak $4.64 (1.75–9.32), peak $9.28 (3.50–18.65), GPT-6 Luna $6.43 (2.67–12.58), Haiku 5.5 $6.43, Sol/Sonnet $89 (35–177); compare Sol $91 (37–179) incl. electricity | T27, T37, T13; 8625/8628 |

**Prompt §21 acceptance scenarios mapped:** casual → F01; personal + scheduled → F02; researcher → F03; autonomous developer → F04; both harnesses → F05; continuous queue power user → F06; overnight sprints → F07; existing subscription → F08; API fallback → F09; existing computer → F10/F04; VPS → F10; search costs → F11; DeepSeek off-peak → F01–F05; mixed windows → F12/F07; mode switching → F13; zero/extreme/missing/invalid → F14.

Additional engine checks required by prompt §21 that the fixtures already encode: breakdown sums = totals (T02 sum matches), standalone not double-counted in projects (rules; W09/W10/W11 exclusion), subscriptions not double-counted (T21–T23), hosting/electricity treatment (T24–T27), consistent USD/tokens units, hidden inputs don't affect default totals (F13), same workload for model comparisons (repricing matrix), ranges described correctly, dependency updates (UI tests).

---

## 6. Mockup inventory (16 screens) and conflicts

**V2 default experience — IMG_8620…8629**

| Image | Screen | Data displayed / samples (all verified against bundle/engine unless noted) |
|---|---|---|
| 8620 | Setup (default) | Title "How much does it cost to run an AI agent?" · profile chips Casual assistant / **Personal assistant** / Creator / researcher / Autonomous developer / Power user / Custom activities · **How heavily will you use it?** Light / **Typical** / Heavy · **When does it do background work?** **Daily scheduled tasks** (options Only when I ask / Daily / Frequent) · "Customize activities and frequencies" · Who runs the model: **DeepSeek V4.1 Flash API · off-peak** · Where: **Existing always-on computer** · "I already pay for an AI subscription" off · CTA "See monthly cost" · "No account or token knowledge needed." |
| 8621 | Edit activities | Personal assistant · Typical · Quick questions **Most days** · Work through a problem **About once a week** · In-depth thinking/planning **Twice a month** · Web research **A few times a week** · Morning briefings **Daily** · Monitoring and checks **Daily** · Memory and upkeep **Daily** · "Add an activity" · "Show exact workload assumptions" · **$6.68, $3.79–$11.36 range** |
| 8622 | Quick questions frequency sheet | Never / About once a week / A few times a week / **Most days** / Several times a day / Throughout the day · "Set a custom frequency" · **Estimated model cost $0.37/month, $0.00–$0.86** (= W01 25 × 0.0149; p25 0; p90 0.0343) |
| 8623 | Background work sheet | Only when I ask / **Daily scheduled tasks** / Frequent background work · **"Estimated cost of scheduled AI work $1.17/month, $0.16–$2.76"** (= W03+W04+W05 at 30/mo: 0.68+0.16+0.34; low 0+0+0.16; high 1.75+0.32+0.69) · note "only changes recurring background activities" |
| 8624 | Monthly cost result (V2) | Personal assistant · Typical · DeepSeek Flash (off-peak) · Existing computer · **$6.68, $3.79–$11.36** · Model $4.64 · Electricity $2.04 · Hosting $0.00 · Search & tools (free tiers) $0.00 · four cards: Cost ("Model costs under $5/month… Electricity about a third"), Capacity ("Concurrency likely sufficient. Other rate limits are not published"), Capability ("Well suited to everyday tasks. Medium confidence…"), Infrastructure ("You probably don't need new hardware…") · Compare configurations · Copy scenario link · Prices checked Dec 24, 2026 |
| 8625 | Who runs the model (route picker) | API models / Subscriptions & local · **DeepSeek V4.1 Flash $4.64/mo ($1.75–$9.32)** · DeepSeek V4.1 Flash Peak $9.28 ($3.50–$18.65) · GPT-6 Luna $6.43 ($2.67–$12.58) · Claude Haiku 5.5 $6.43 ($2.67–$12.58) · GPT-6.2 Sol $89 ($35–$177) · Claude Sonnet 5.6 $89 ($35–$177) · More providers (Gemini, Grok, GLM) · "Model-only estimates and ranges. Alternatives hold token usage constant… Prices checked Dec 24, 2026." (matches R14 matrix: PA Sol/Haiku 89.05/6.43, DS peak 9.28; HYPOTHETICAL repricing) |
| 8626 | What's eating your bill (V2) | Model $4.64 ($1.75–$9.32) · In-depth thinking $2.15 (twice a month, 46%) · Work through a problem $0.74 (once a week, 16%) · Morning briefings $0.68 (daily, 15%) · Quick questions $0.37 (most days, 8%) · Memory and upkeep $0.34 (daily, 7%) · Web research $0.21 (a few times a week, 4%) · Monitoring and checks $0.16 (daily, 3%) · "$1.07 typical per in-depth request" (= W02 extended mean 1.0725) |
| 8627 | Already pay for ChatGPT? (H1) | ChatGPT Plus $20/mo · conversations → plan "included if covered"; background → DeepSeek Flash API off-peak · **Total operating $23.42 ($22.21–$25.36)** / **Extra on top of plan $3.42 ($2.21–$5.36)** · ChatGPT Plus $20.00 · Background and research API $1.38 · Electricity $2.04 · warning limits may interrupt · "same conversations ~$65.22 on GPT-6.2 Sol API" |
| 8628 | Compare configurations (V2) | DeepSeek Flash API **$6.68 ($3.79–$11.36)**; ChatGPT Plus + DeepSeek **$23.42 ($22.21–$25.36)** extra $3.42 if paid; GPT-6.2 Sol API **$91 ($37–$179)** "Hypothetical · same token usage"; delta "+$84 more than DeepSeek"; note price isn't the whole story; "Premium comparison excludes additional cache-write fees. Checked Dec 24, 2026." |
| 8629 | Costs outside the model + supporting | Existing always-on $2.04/mo electricity only · **Cloud VPS · standard $24/mo** (2 vCPU/4 GB, electricity included) · New Mac mini $1.09/mo (upfront $899, not amortized) · **Updated total $28.64 ($25.75–$33.32)** · "Hosting is 84% of your monthly bill; same agent on existing computer $6.68/mo" · Search (free tier) $0.00 · Page extraction (free tier) $0.00 |

**V3 extended power-user experience — IMG_8633…8638**

| Image | Screen | Data displayed / samples |
|---|---|---|
| 8633 | Long-running autonomous sprints | Work kind **Coding and engineering** · size **Major project / large sprint** · duration **24–48 hours** ("Illustrative runtime · choose your own") · frequency **Once or twice a month** · workers **5–9** · **"Estimated model cost per sprint $3.24 ($2.57–$4.47); $4.21/month at the preset frequency"** (= W11 mean 3.2418, p25 2.57, p90 4.4664; ×1.3 = 4.21) · "Real example: 26-hour sprint $7.59 on the API dashboard" · "Elapsed hours shape scheduling and capacity, not a universal hourly price." |
| 8634 | When will your workers run? (pricing windows) | Off-peak reference **$60.05** · Mixed schedule **$72.56** · Peak reference **$120.09** · "Estimated monthly model spend for the same power-user workload" · "26-hour run from noon Thursday: Off-peak 19h, Peak 7h → **Estimated 1.27× price multiplier**, only if token use is spread evenly across the run" · link to DeepSeek usage-window planner |
| 8635 | Power-user monthly harness cost | OpenClaw & Hermes · Power user · Typical pace · DeepSeek Flash off-peak reference · existing PC · **$62.09 ($35.76–$110.42)** · Model $60.05 · Electricity $2.04 · Hosting $0.00 · Search & tools $0.00 · **Typical power-user pace $62/mo** vs **Busy month $134/mo** ("illustrative 2.2× activity mix; fixed electricity unchanged"; range $76–$240) · 90-day average **~$49/mo** · December run-rate **~$131/mo** ("$146.16 over 90 days; $100.83 in first 23 December days") · "uniform weekly pricing ~$74.60/mo including electricity" |
| 8636 | Power-user bill breakdown | Model $60.05 ($33.72–$108.38) · **Autonomous work $33.38 (56%)**: Standalone worker tasks $17.01 (189 cards × 0.09), Multi-hour projects $12.16 (7.3 × 1.6654), Overnight/multi-day sprints $4.21 (1.3 × 3.2418); **Strategic conversations $17.29 (29%)** (9×0.0149 + 7×1.0725 + 9×1.0725); **Scheduled work & memory $7.35 (12%)**; **Research & editorial $2.02 (3%)** · what-if double autonomous → **$93.43** (60.05 + 33.38) |
| 8637 | Compare model routes (V3) | DeepSeek Flash API **$62/mo ($36–$110)** · DeepSeek mixed hours **$75 ($43–$133)** · GPT-6 Luna **$98 ($58–$172)** · ChatGPT Pro + DeepSeek **$145 ($125–$183)** ("if plan covers conversations; autonomous work remains on API") · GPT-6.2 Sol **$1,263 ($724–$2,255)** · all include estimated electricity · warning rate limits & completion quality matter as much as price |
| 8638 | Will it keep running for hours? (capacity/hosting) | Workers 5–9 · "Concurrency is not a per-worker price multiplier. It helps estimate rate-limit pressure, memory and disk requirements." · DeepSeek API concurrency relatively generous, other throughput limits not published · Subscription routes warning · Hosting: **Existing dedicated computer ~$2/mo** (16 GB min), Upgrade existing machine (32 GB + 1 TB recommended; hardware upfront), **Larger cloud VPS $96/mo** (8 vCPU/16 GB; electricity included) · "measured setup: 2018 desktop handled peak 18 concurrent Hermes workers. Storage and RAM were the constraints, not a GPU." · "GPU hardware is unnecessary for remote API models." |

**Version split:** 8620–8629 are the V2 default flow; 8633–8638 are the V3 conditional power-user flow. Keep V3-only questions and their sample values out of the default mode (CONFLICT-09). The mockup sample numbers were recomputed and agree with R14/bundle except where noted below; they are *illustrations from the data*, not independent sources.

---

## 7. Conflicts and gaps — conservative resolutions

Full machine-readable list: `BUILD-DATA-MAP.json → conflicts[]` (12) and `gaps[]` (15). Material ones for M02–M06:

| # | Conflict / gap | Research says | Prompt / mockup says | Conservative resolution |
|---|---|---|---|---|
| **CONFLICT-01** | Intensity control | Product-Spec ×0.5/×1/×2 cadence scaling as a labelled ASSUMPTION; MVP P1-5 defers; research rejects arbitrary blanket multipliers | Prompt §6 asks Light/Typical/Heavy; mockup 8620 shows it by default | Keep control in V2; scale **activity frequency only**, label assumption, show what changed; never scale hosting/electricity/plan/supporting; prefer per-profile explicit mixes if authored |
| **CONFLICT-02** | Background work question | Product-Spec I5 binary 24/7 switch → 24/day checks+sweeps | Mockup 8620/8623: Only when I ask / Daily scheduled tasks / Frequent background work | Use mockup question as V2 default, map to bundle units: 0 / 30 per W03–W05 / 720 per W04+W05; show counts; label mapping ASSUMPTION ($1.17 sample verified for Daily) |
| **CONFLICT-03** | Larger VPS price | CFG-05 typical $48 (band $35.67–$96) | Mockup 8638 "$96/mo" | Default CFG-05 typical $48; expose band with $96 as high/8 vCPU-16 GB preset; never present $96 as the only price |
| **CONFLICT-04** | Default hosting | CFG-01 for casual; CFG-02 preselected if scheduled work | Mockup setup selects "Existing always-on computer" for Personal assistant | Follow Product-Spec: CFG-01 when no scheduled work, CFG-02 otherwise; label electricity $2.04 |
| **CONFLICT-05** | v1.0 scope: I6/H2, H4, Advanced drawer | Product-Spec §5.1 puts I6 on default screen; MVP-Backlog §0.3/§5/§7 moves H2, H4, Advanced drawer, compare pinning to v1.1; 00-START-HERE records deferral | Prompt §7 conditional V3; mockups don't show I6 on V2 | Build v1.0 default = I1–I5; engine supports all (fixtures pass); defer H2/H4/advanced to v1.1; don't promise deferred controls on page |
| **CONFLICT-06** | Harness control | No harness key in engine; shapes are harness-labelled | Prompt §6 requires selector; V2 mockup omits it | Add as compatibility/copy filter; default Both; never a price multiplier; both = one combined mix |
| **CONFLICT-07** | Route picker | 10 curated rows + 59 total | Mockup 8625 shows 6 rows + "more providers" | Use curated 10-row sheet; all values from engine (HYPOTHETICAL for non-DS); keep xAI short/long separate |
| **CONFLICT-08** | Power-user numbers | Product-Spec J5 $62.09 / $35.76–$110.42; avg $48.72; Dec ~$131 | Mockup 8635–8637 match | No conflict; reproduce from engine + CFG-02; keep "ranges, not promises" copy |
| **CONFLICT-09** | V3 screens in default | V3 only on Power User / extended workload | 8633–8638 are V3 | Treat as conditional; hidden V3 fields must not affect default totals (F13) |
| **CONFLICT-10** | Subscription copy | "if the plan covers it"; allowance unverified | Mockup 8627 says "Included if covered", $65.22 equivalent, warning | Match wording; total $23.42 / extra $3.42 with CFG-02; never claim coverage |
| **CONFLICT-11** | Line label | "Supporting services" | Mockup "Search & tools (free tiers)" | Copy choice; keep free-tier caption/cliff; data unchanged |
| **CONFLICT-12** | Rounding/range basis | §6.8 rounding rules; total ranges include hosting+electricity | Route-picker ranges model-only; compare includes electricity | Apply §6.8; route rows model-only; totals include electricity; recompute strings from engine (busy month 132.10, not 132.11) |
| **GAP-01** | Harness has no engine input | — | — | Filter only; document; never multiply |
| **GAP-02** | No input validation in calc_reference (negative units → negative cost; unknown ids raise raw KeyError) | — | — | M02/M04 validation layer: finite numeric 0–10,000; reject negatives/NaN; unknown ids → error or dropped URL override with notice; missing price never $0 |
| **GAP-03** | Supporting mode can't express custom volumes without allowances | R11 research-heavy $15.98 | — | Extend config (volumes + allowance); keep T28–T30 passing |
| **GAP-04** | Supporting unit prices hard-coded; R11 extras (1 free browser hour, deep-research $0.30/run) not implemented | R11 rules table | — | Move constants into data module keyed to SVC rows; document browser-hour omission (keeps T30 $4.76 pinned) |
| **GAP-05** | Runtime hours & workers have no cost mapping | No universal $/hour | Prompt §8, V3 runtime/workers | Runtime → editable units/month + peak schedule duration + capacity copy; workers → capacity/RAM/limits only (W12 optional) |
| **GAP-06** | Intensity not in dataset | P1-5 cadence preset only | V2 mockup uses it | See CONFLICT-01 |
| **GAP-07** | Scope conflict Product-Spec vs MVP-Backlog | Backlog owns sequencing | — | Follow MVP-Backlog; M03 records decision |
| **GAP-08** | Unresolved claims: $30.93 attribution; Hermes×Google Ultra pilot; Hermes×OpenAI SIWC | Provider doc open items | — | Keep $30.93 account-level; don't show pilot/SIWC as verified for Hermes without build check; label at-risk |
| **GAP-09** | No explicit "both harnesses" profile | power_user is the combined anchor | Prompt asks Both | Use power_user for Both; note combined mix; no double count |
| **GAP-10** | W-01…W-15 live in docs, not bundle as rules | Provider doc Part 3 §3 | — | Transcribe to data module keyed by record_type/metric/documented_status; pin by table test |
| **GAP-11** | Busy-month 2.2× and worker presets not rows | — | Mockup samples | Busy month = ×2.2 activity scaling; verified values 132.10/134.14/76.23–240.47; workers as capacity |
| **GAP-12** | One plan has null price (qwen) | — | — | Hide/disable; never render null as $0 |
| **GAP-13** | Suitability option_ids ≠ pricing model ids | — | — | Use `models.json.suitability_option_id` + r04_ids mapping; 22 insufficient cells show eval prompt |
| **GAP-14** | xAI supporting unit prices not in supporting dataset | observed_actuals.xai_unit_prices | — | No xAI supporting defaults; defer to refresh |
| **GAP-15** | Electricity watts/kWh + advanced custom fields not engine inputs | R10 defaults | — | Extend electricity calc in engine/UI; keep CFG typical defaults so T24–T27 unchanged |

**No blocker.** The dataset, engine and fixtures are sufficient to build M02–M06. The only pre-existing unresolved items are external verification tasks (pricing re-check within 7 days of launch; Hermes×pilot conflict; $30.93 attribution) and the v1.0/v1.1 scope choice owned by M03.

---

## 8. Measured historical anchors vs estimates (mandatory distinction)

**Measured provider-side anchors (`observed_actuals.json`, `MEASURED`)**

| Anchor | Value | Scope / caveat |
|---|---|---|
| xAI invoices Aug–Nov 2026 | usage consumed **$170.61** ($55.59 + $87.88 + $22.12 + $5.02); cash top-ups Aug–Dec **$240.00** | $69.39 sits as prepaid credit — not spend; invoice totals read $0.00 due to prepaid offset. 60/63 token-rate lines match bundle short-context rows; 3 Aug grok-4.6 lines at 2× (long-context/priority regime). Web/X search = 36.7% of Sep invoice — supporting services material. |
| DeepSeek dashboard Sep 5–Oct 5 2026 | **$30.93** / 1.753B tokens / 14,347 req → $0.01764/1M | Account-level all API keys; no export. Published blog misattributed it to OpenClaw. |
| DeepSeek dashboard Nov 2026 | **$44.83** / 3.560B tokens / 26,628 req → $0.01259/1M | "Last month", Project=All, Key=All. Implies ~94.2% cache share on W01-like split. |
| DeepSeek dashboard Dec 1–23 2026 | **$127.77** / 13.913B tokens / 103,283 req → $0.00918/1M | Partial month (23/31); out-of-sample validation: predicted $0.00934 (+1.7%). |
| $7.59 26-hour sprint | reported dashboard **$7.59**; account-scope reconciliation **$7.08** (−6.7%); Hermes-linked workers **$5.24** (−30.9%) | 26h15m, 42 cards, 67 runs, 34 done. A scope-sensitive dashboard example, not a per-workflow price. |
| ChatGPT/Codex plan ~$20/mo | **$20.00/month** | REPORTED estimate, no receipt — label "reported", not measured. |

**Measured local usage, valued at dated list prices (usage MEASURED; USD ESTIMATE — no DeepSeek invoice)**

| Anchor | Value |
|---|---|
| Hermes 90d | 1,113 sessions, 55,084 calls, 7.141B tokens, 97.8% cache, **$61.15** at off-peak list rates ($61–71 with peak exposure); 83% of spend = autonomous Kanban workers at **$0.100/completed card** |
| OpenClaw 90d | 3,176 sessions, 75,895 calls, 7.955B tokens, 97.4% cache, **$85.01** recomputed (own `log_cost` claimed $271.65 — 3.2× wrong) |
| Combined 90d | **$146.16**, 15.1B tokens, **$48.72/mo average**; monthly ledger Sep $1.50 → Oct $10.42 → Nov $33.40 → Dec 1–23 $100.83 (~$131.50/mo run-rate) |
| Supporting services 90d | 1,994 searches, 661 extractions, 8 images, 489 local browser sessions, 0 embedding API calls; **$0 cash paid**; list-price equivalent ~$2–$10 |
| 2018 6-core / 16 GB desktop | peak 18 concurrent Hermes sessions, 43 GB state, 23 days uptime — hardware not the bottleneck, disk at 99% was |

**Estimates / hypotheticals (never quote as bills):** all five profile monthly LLM projections and ranges; every non-DeepSeek model figure (shape-constant repricing, ±50% sensitivity); hosting totals, electricity, amortisation; supporting projections; mixed-window multipliers (uniform 1.2083, 26h noon PST 1.2692, 8h 06:00Z 1.50); suitability cells and cost-per-outcome evidence; capacity verdicts and the 10%-of-limit heuristic.

**Scope rules:** never compare an account-level total with a per-workflow estimate; never sum Hermes + OpenClaw as independent work; never present xAI cash top-ups as spend; never present the DeepSeek dashboard as a DeepSeek invoice; never convert a plan price to tokens.

---

## 9. Handoff

- **M02** — Port `calc_reference.calculate()` unchanged; load `R14-bundle-1.0.0` at build; add input validation (IN-GAP-02); pin all 37 R14 fixtures + M01-F01…F15 expected values; bundle version/as-of in footer.
- **M03** — Decide v1.0/v1.1 scope (CONFLICT-05), intensity mapping (CONFLICT-01), background-work question (CONFLICT-02), harness filter (CONFLICT-06); V3 conditional reveal (F13).
- **M04** — Use `inputs[]` as the contract; supporting explicit-no-allowance extension (GAP-03) and data-driven supporting constants (GAP-04); reuse `deepseek-pricing.js` + `deepseek-pricing-data.js` for peak/holidays (`getCoverage`, `classifyInstant`, `multiplierForDurations`); electricity formula (GAP-15).
- **M05** — Capacity verdicts + W-01…W-15 data table (GAP-10); suitability from `capability_suitability.json` with `suitability_option_id` mapping (GAP-13); infrastructure card from `hardware_hosting.json`; route picker policy/at-risk labels.
- **M06** — Method/provenance page: dataset version, check dates, labels, limitations, rule/capability vocabularies, not-affiliated notice, refresh pointers (`Data-Maintenance-Strategy.md`).
- **M10/M11** — Editorial can cite measured anchors and profile estimates; $7.59/$7.08/$5.24 scope distinction mandatory; $30.93 account-level; don't quote xAI cost figures until the 2× lines and Dec invoice are read.

**Suggested reading order for a new worker:** this file §2–§7 → `BUILD-DATA-MAP.json → inputs[]` → `fixtures[]` → run `validate_test_cases.py` and `calc_reference.py --anchors` once to prove the environment → then only open a Sprint 08 document when a specific rationale question remains (`Calculation-Methodology.md`, `Product-Spec.md`, `MVP-Backlog.md` are the top three).
