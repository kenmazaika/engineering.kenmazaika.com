# A02 — Copy Deck (every user-facing string in the redesigned calculator)

**Card:** A02 (spec only — no production code)
**Date:** 2026-12-25
**Branch:** `manfruit/addendum` @ `6e715a7`
**Companion:** `REDESIGN-SPEC.md` (in this directory). Copy IDs (`CD-n.n`) are referenced from the spec.
**Rule for implementers:** use these strings verbatim. Dynamic slots are shown as `{name}` with the source in parentheses. Where a string is marked **KEEP**, it already exists on the branch and must not be reworded.

Evidence-label vocabulary (unchanged): **ESTIMATE**, **MEASURED**, **HYPOTHETICAL**, **UNVERIFIED**, plus one new display tag **CONDITIONAL** (defined in CD-4.14).

---

## CD-1 · Hero and intro band (hero illustration kept)

| ID | Slot | String |
|---|---|---|
| CD-1.1 | Eyebrow | **KEEP** `Tools / AI agent costs` |
| CD-1.2 | H1 | **KEEP** `AI harness cost calculator: OpenClaw & Hermes` |
| CD-1.3 | Deck (h1 sub) | `What does it actually cost to run OpenClaw or Hermes? Model spend, subscriptions, hosting, electricity and search — estimated from 90 days of my measured usage.` (**KEEP**, same text as today) |
| CD-1.4 | Basis line | **MOVED** — remove from the intro band; it becomes the provenance line in the immediate-answer footnote (CD-2.7) and in methodology (`#how-built`). Text unchanged: `Based on 90 days of my OpenClaw and Hermes usage · 15.1B tokens · $146.16 at list prices · prices checked {date}` |

No other change to the hero markup. Height rule is in REDESIGN-SPEC §2.3 (L5).

---

## CD-2 · Immediate answer block (`#the-answer`)

| ID | Slot | String |
|---|---|---|
| CD-2.1 | Heading (display, serif) | `Running OpenClaw or Hermes with DeepSeek costs roughly $6–$200 a month.` |
| CD-2.2 | Sub-line | `It depends on how much work you hand it. Premium models cost considerably more for the same work, very light use can cost a few dollars, and the heaviest workloads can cost more.` |
| CD-2.3 | Measured heading (small eyebrow) | `My own measured spending` |
| CD-2.4 | Measured line (two figures) | `About $49 a month averaged over 90 days — $131 a month at the December 2026 run rate (first 23 days).` |
| CD-2.5 | Measured qualification (must sit on the same block, visible without interaction) | `Measured model spending, reconstructed from my local Hermes and OpenClaw ledgers at dated list prices. It excludes subscriptions, hosting, hardware and other extras, and it is not a complete operating cost.` |
| CD-2.6 | Primary action (anchor to estimator) | `Estimate your own setup ↓` |
| CD-2.7 | Footnote / provenance | `Based on 90 days of my OpenClaw and Hermes usage · 15.1B tokens · $146.16 at list prices · prices checked {pricingVerifiedAt, e.g. Dec 24, 2026} · ` + link `How these numbers were built ›` (`#how-built`) |

Fixed strings inside CD-2.5 that must appear literally: **Measured model spending**, **reconstructed**, **excludes subscriptions, hosting, hardware and other extras**, **not a complete operating cost**. A09 checks these.

---

## CD-3 · Compact estimator (`#build-your-setup`)

| ID | Slot | String |
|---|---|---|
| CD-3.1 | Section h2 | `Estimate your monthly cost` |
| CD-3.2 | Section lead | `Three choices. The estimate updates as you change them.` |
| CD-3.3 | Control 1 legend | `How do you use your agent?` |
| CD-3.4 | Control 1 customised help (shown only when the state matches no preset) | `Your setup is customized. Choosing an option above resets the activities to that option's preset.` |
| CD-3.5 | Control 2 legend | `Which model?` |
| CD-3.6 | Control 2 current-selection line | `Currently: {route display name}` |
| CD-3.7 | Control 2 group label (budget rows) | `Budget` |
| CD-3.8 | Control 2 group label (premium rows) | `Premium` |
| CD-3.9 | Control 2 secondary link | `All models and payment options ›` (opens `#customize` and its `#models` panel) |
| CD-3.10 | Control 2 help | `Changing the model keeps your workload exactly the same.` |
| CD-3.11 | Control 3 legend | `Where will it run?` |
| CD-3.12 | Control 3 help | `More options — a Mac mini, a GPU rig, managed hosting, a bigger VPS — are under Customize my setup.` |
| CD-3.13 | Customize link under controls | `Customize my setup ↓` (anchor to `#customize`) |

### CD-3.20 · Control 1 options (radio tiles, in this order)

| Value | Label | Description |
|---|---|---|
| `occasional` | `Occasional use` | `A few questions a week. Nothing runs in the background.` |
| `everyday` | `Everyday personal assistant` | `Daily briefings, reminders, a few longer conversations and light research.` |
| `research` | `Regular research and creative work` | `Research, drafting and an editorial pipeline most weeks.` |
| `autonomous` | `Autonomous coding and project work` | `An agent working through coding tasks on a board, with a project or two and the odd long sprint.` |
| `power` | `Power user` | `Parallel workers, multi-hour projects and long autonomous runs — the workload I actually ran.` |
| `heavy` | `Heavy power user` | `Workers running for hours at a time, on several projects in parallel.` |

No option label or description contains a count, a decimal, "tokens", or "sessions". A09 checks this.

### CD-3.30 · Control 2 options (radio chips, budget row then premium row)

| Value (routeKey) | Label | Group |
|---|---|---|
| `deepseek-flash` (default) | `DeepSeek V4.1 Flash · off-peak` | Budget |
| `deepseek-flash-peak` | `DeepSeek V4.1 Flash · peak hours` | Budget |
| `gpt-6-luna` | `GPT-6 Luna · OpenAI` | Budget |
| `glm-5-3-flash` | `GLM-5.3 Flash · Z.ai` | Budget |
| `gemini-3-8-flash` | `Gemini 3.8 Flash · Google` | Premium |
| `gpt-6-2-sol` | `GPT-6.2 Sol · OpenAI` | Premium |
| `claude-sonnet-5-6` | `Claude Sonnet 5.6 · Anthropic` | Premium |

CD-3.6 renders the existing route display name (`routeShortLabel`): e.g. `DeepSeek V4.1 Flash (off-peak)`, `GPT-6.2 Sol`, `Claude Haiku 5.5` (when chosen from the full list).

### CD-3.40 · Control 3 options (radio tiles, in this order)

| Value | Label | Assumption line rendered inside the tile |
|---|---|---|
| `CFG-02` | `My existing computer` | `Stays on when work is due. About $2/month of electricity.` |
| `CFG-04` | `A cloud VPS` | `2 vCPU / 4 GB, $24/month, electricity included.` |

Assumption amounts are rendered from `result.cost_usd.electricity` and the CFG-04 hosting row via `formatUsdWhole` / `formatUsd` — never hard-coded as text. Default renders: `$2` and `$24`.

---

## CD-4 · Live result (`#your-monthly-cost`)

| ID | Slot | String |
|---|---|---|
| CD-4.1 | Panel heading (small) | `Your monthly cost` |
| CD-4.2 | Big total | `{total}` + unit `/ month` — e.g. `$7` `/ month` (`formatUsdWhole`) |
| CD-4.3 | Range line | `Estimated range {low} – {high} a month` — e.g. `Estimated range $4 – $11 a month` |
| CD-4.4 | Context line | `{usage option label or "Customized usage"} · {route display name} · {host short label}` — e.g. `Everyday personal assistant · DeepSeek V4.1 Flash (off-peak) · Existing computer` |
| CD-4.5 | Evidence chips | `ESTIMATE` · `Prices checked {pricingVerifiedAt}` (**KEEP** chip component) |
| CD-4.6 | "What does this mean?" summary | **KEEP** `What does this mean?` and the three definitions (`ESTIMATE`, `MEASURED`, `HYPOTHETICAL`), add: `CONDITIONAL — assumes a plan covers conversation work; plans don't publish token allowances (UNVERIFIED).` and `UNVERIFIED — the research could not confirm this.` |
| CD-4.7 | Included breakdown heading | `What's included` |
| CD-4.8 | Breakdown rows | `Model usage` · `Subscriptions` · `Hosting & electricity` · `Additional services` |
| CD-4.9 | Zero-value captions | Subscriptions: `none` (no plan) or `{plan name}`; Additional services: `free tiers` when $0, `paid usage` when > $0; Hosting & electricity: `electricity only` when hosting is $0, `electricity included` when the host includes it |
| CD-4.10 | Rounding caption | `Rounded to whole dollars. Exact figures are under "See the numbers".` |
| CD-4.11 | Cost-driver sentence | `{Group phrase} {verb} {share} of your estimated model bill.` — `{Group phrase}`/`{verb}`: `Autonomous work` / `is`; `Conversations and everyday questions` / `make up`; `Scheduled work and memory` / `make up`; `Research and editorial work` / `makes up`. Example: `Autonomous work is 59% of your estimated model bill.` |
| CD-4.12 | Cost-driver empty state | `No work selected yet. Add an activity under Customize my setup.` |
| CD-4.13 | "See the numbers" details summary (id `bill-breakdown` on the `<details>`) | `See the numbers ›` |
| CD-4.14 | Details footnote | **KEEP** `Calculated from measured activity costs and assumed frequencies; not a guaranteed bill.` |
| CD-4.15 | Copy link | **KEEP** `Copy scenario link` / status texts |
| CD-4.16 | What-if block heading | `Ways to lower this bill` |
| CD-4.17 | What-if card format | `{change sentence}: {current total} → {new total} a month (same tokens held constant).` — totals are whole dollars, both sides the **total monthly estimate** (not the model bill) |
| CD-4.18 | What-if apply button | `Apply · {short label}` (**KEEP** component) |
| CD-4.19 | Takeaway block heading | `What this means for you` |
| CD-4.20 | Empty-result line (all activities zero) | `Nothing is selected to run yet, so this is just hosting and electricity.` |
| CD-4.21 | No-JS paragraph (replaces today's `hc-fallback`) | `Interactive controls need JavaScript. This is the default setup: everyday personal assistant, DeepSeek V4.1 Flash (off-peak), your existing computer. Every number, comparison and explanation below is still readable.` |
| CD-4.22 | Invalid-input notice | **KEEP** existing per-field notices (e.g. `Enter a number between 0 and 10,000.`), plus `That value isn't valid — the estimate still shows your last valid setup.` |

### CD-4.30 · Takeaway templates (rule-based, max 2; conditions in REDESIGN-SPEC §7.2)

| Rule key | Template |
|---|---|
| `premium_route` | `You picked a premium model: about {n}× what the same work costs on DeepSeek V4.1 Flash off-peak.` |
| `autonomous_cheapest` | `Autonomous work is {share} of your model bill. DeepSeek V4.1 Flash is the cheapest route here — about {n}× less than GPT-6.2 Sol for the same tokens.` |
| `autonomous_generic` | `Autonomous work is {share} of your model bill — the part where the model choice matters most.` |
| `deepseek_peak` | `Peak-hour DeepSeek pricing is double off-peak. The same work off-peak is about {save_pct}% less.` |
| `subscription_plus_api` | `A plan can cover your conversations; autonomous work stays on the API. This estimate is {total} a month, of which {extra} is on top of the plan.` |
| `hosting_biggest` | `Hosting is {share} of your monthly bill — the line you control most.` |
| `existing_computer` | `Your existing computer is enough for this workload: hosting adds only {electricity} a month of electricity.` |

---

## CD-5 · Provider comparison centerpiece (`#compare`)

| ID | Slot | String |
|---|---|---|
| CD-5.1 | Section h2 | `What the same work costs on other models` |
| CD-5.2 | Deck | `Same workload, same computer, same tokens — priced at each model's list rates.` |
| CD-5.3 | Axis label | `Estimated monthly cost` |
| CD-5.4 | Current-row tag | `Your selection` |
| CD-5.5 | Delta tags | `about the same` (ratio < 1.10) · `{n}× more` · `{n}× less` · `save {n}×` is **not** used |
| CD-5.6 | Evidence tags on rows | `ESTIMATE` (current route and DeepSeek rows) · `HYPOTHETICAL` (same tokens on another model) · `CONDITIONAL` (plan + API row) |
| CD-5.7 | Plan + API row title | `{plan label} + {route label}` — default `ChatGPT Plus + DeepSeek V4.1 Flash` |
| CD-5.8 | Plan + API row sub | `If your plan covers conversation work; autonomous work stays on the API.` |
| CD-5.9 | Mixed-hours row title | `DeepSeek V4.1 Flash · mixed hours` |
| CD-5.10 | Mixed-hours row sub | `Work spread evenly across peak and off-peak hours all week.` |
| CD-5.11 | Peak/off-peak contrast row sub | `Same work in peak pricing windows.` / `Same work in off-peak pricing windows.` |
| CD-5.12 | Same-estimate footnote (per row, when a collapsed duplicate exists) | `Same estimate as {other model}` — e.g. `Same estimate as Claude Haiku 5.5` |
| CD-5.13 | Qualification line (always visible, directly under the bars) | `Token use is held constant and no model is marked "best". A price comparison is not a test of how well a model does the work.` |
| CD-5.14 | Details summary | `All routes and the numbers behind them ›` |
| CD-5.15 | Details table headers | `Route` · `Estimated monthly cost` · `Range` · `Evidence` · `Note` |
| CD-5.16 | Assessment details summary | `Capacity, capability and infrastructure for your selection ›` (hosts the existing four dimension cards unchanged) |
| CD-5.17 | Callout (kept from today, one line only) | Power on: `For long autonomous work, rate limits and completion quality matter as much as price. An inexpensive attempt that fails can cost more than a successful premium attempt.` Off: `Price isn't the whole story. A stronger model may finish complex work with fewer attempts. The best route depends on the task.` |
| CD-5.18 | Caption | **KEEP** `Estimates use dated list prices; actual token usage may differ. Premium comparison excludes additional cache-write fees. No row is marked “best”. Checked {date}.` |
| CD-5.19 | Single-row caption | **KEEP** `We only have one priced route for this setup.` |
| CD-5.20 | Empty-state (no rows computable) | `We can't price another model for this setup yet.` |
| CD-5.21 | Local-model note (details table only) | `Local model: no API fee. Needs a GPU you host — not included unless you add it under Customize my setup.` |

---

## CD-6 · Customize my setup (`#customize`)

Outer element: `<details id="customize" class="hc-section hc-customize" data-hc-panel="customize">`.

| ID | Slot | String |
|---|---|---|
| CD-6.1 | Summary label | `Customize my setup` |
| CD-6.2 | Summary status (right side) | `{usage option label} · {route display name} · {host short label}` — or `Customized · open to review` when the state matches no usage preset |
| CD-6.3 | Summary sub-line | `Activities, subscriptions, models, autonomous workers, hosting, services and assumptions.` |
| CD-6.4 | Panel intro | `Everything here is optional. The estimate above already includes realistic defaults for the usage you picked.` |
| CD-6.5 | Copy link (inside panel) | **KEEP** `Copy scenario link` |

Nested `<details>` groups (all collapsed by default, in this order). Each summary shows its group title and a right-side status (existing `*SummaryText` / count strings where they exist).

| ID | Group title (summary) | Status slot | Contents (all existing controls move here unchanged) |
|---|---|---|---|
| CD-6.10 | `What your agent does` | `{activity count} activities · {Light/Typical/Heavy}` | Activities editor (`editorRowsHTML`, `addActivityHTML`, `editorFootHTML`, `Reset to preset`), intensity segment relabelled `How often?` (`Light` / `Typical` / `Heavy`), help `Light assumes about half your activity frequency and Heavy about double.` + `INTENSITY_ASSUMPTION_COPY`, background select `When does it do background work?` with its existing options |
| CD-6.20 | `Subscriptions you pay for` | `{plan label}` or `none` | `I already pay for an AI subscription` switch, `Your plan` select, `I pay for this now` switch, plan details, fallback share/model controls |
| CD-6.30 | `All models and payment options` | `{route display name}` | Existing `#route` panel: tabs `API models` and `Subscriptions & local models`, all 9 curated routes, 26 plan/local rows |
| CD-6.40 | `DeepSeek pricing window` | `{Off-peak / Mixed schedule / Peak reference / Custom schedule}` | Existing window panel (four modes + custom schedule weekday/time/time-zone/duration). Shown whenever the selected route is DeepSeek. |
| CD-6.50 | `Autonomous work` | `{workers label}` or `off` | `Power-user controls` switch (for profiles that are not power presets), worker queue (hours/days/fill), project frequency, sprint kind/size/duration/frequency, parallel workers bucket, separate model for autonomous work, busy-month scenario, queue runway/capacity |
| CD-6.60 | `Where it runs` | `{hosting label}` | All 8 hosting cards, `Include the purchase price in the monthly total`, electricity line, watts / $/kWh overrides |
| CD-6.70 | `Search and supporting services` | `{mode label}` | Supporting-service mode (`Free tiers` / `List price` / `Exact volumes` / `None`), volume inputs, `include free allowances` toggle |
| CD-6.80 | `Advanced assumptions` | `off` or `on` | Advanced master switch, reliability/retry, cache-hit share override, cache-write share, token multiplier, fallback share |
| CD-6.90 | `Detailed workload assumptions` | — | Existing assumptions table (`assumptionsTableHTML`), intensity note, electricity rate line, provenance |

| ID | Slot | String |
|---|---|---|
| CD-6.95 | Subscription helper (the ONE inline explanation of plan coverage; replaces the route-panel caption and the subscription-block paragraph) | `Plans cover what you ask for interactively. We count a plan as covering conversations only — never autonomous work — and plans don't publish token allowances, so that coverage stays UNVERIFIED.` |
| CD-6.96 | DeepSeek window helper | `Off-peak is half the peak rate. Changing this window switches on the power-user controls so the pricing applies.` |
| CD-6.97 | Advanced master switch label | `Use advanced assumptions` |
| CD-6.98 | Advanced master help | `Off by default. When it's off, nothing in the other advanced fields affects the estimate.` |
| CD-6.99 | Models full-list caption | `Model-only estimates and ranges. Alternatives hold token usage constant; actual costs may differ. Prices checked {date}.` (**KEEP**) |

---

## CD-7 · Real-world usage examples (`#usage-examples`)

| ID | Slot | String |
|---|---|---|
| CD-7.1 | Section h2 | `What it costs to run a harness` (**KEEP** heading; this is today's `#what-it-costs` section, moved up with its id) |
| CD-7.2 | Intro paragraph | **KEEP** today's first paragraph (`The monthly bill is mostly two things…`) |
| CD-7.3 | Profile table | **KEEP** `profileAnchorsTableHTML()` and its caption |
| CD-7.4 | Measured card heading | `My measured 90-day spend` |
| CD-7.5 | Measured card body | `$146.16 over 90 days for 15.1B tokens — about $49/month on average, and about $131/month at the December 2026 run rate (first 23 days).` |
| CD-7.6 | Measured card label | `MEASURED model spending · reconstructed from local Hermes + OpenClaw ledgers at dated list prices (Hermes off-peak, OpenClaw per-call peak). Excludes subscriptions, hosting and other extras. Not a complete operating cost.` |
| CD-7.7 | Measured paragraph (editorial, replaces today's paragraph that lacks the scope label) | `That range, $49 to $131 a month, is the honest shape of “what it costs”: the same person, the same harness, a different month. Both figures are model spending only — reconstructed from my local ledgers at list prices, excluding subscriptions, hosting and other extras — so they are not a complete operating cost.` |
| CD-7.8 | Source line | **KEEP** `Source: R04/R14 measured ledgers (Ken, Sep–Dec 2026) · R14-bundle-1.0.0, as of {date} · {n} source references.` |

---

## CD-8 · Supporting editorial (order and headings)

Order after `#usage-examples`: `#why-bills-differ`, `#autonomous-work`, `#caching`, `#api-vs-subscription`, `#forgotten-costs`, `#suitability`, `#limitations`, `#reference`, `#how-built`, `#faq`, Orbit CTA, newsletter, related reading.

| ID | Slot | String |
|---|---|---|
| CD-8.1 | All editorial bodies | **KEEP verbatim** (including `#why-bills-differ`, `#autonomous-work`, `#caching`, `#api-vs-subscription`, `#forgotten-costs`, `#suitability`, `#reference` tables, `#how-built`, `#faq`) |
| CD-8.2 | `#limitations` heading | **KEEP** `Limits and what this estimate leaves out`; moved below `#suitability`; the `Not modelled` details and evidence caption **KEEP** |
| CD-8.3 | `#autonomous-work` first paragraph — one sentence edit to match the new estimator | `…That is why the default experience asks what your agent does with it, not how long it is switched on.` (replace `asks what your agent does, not how long it is switched on`) |
| CD-8.4 | `#api-vs-subscription` | **KEEP** as the single authoritative explanation of plan coverage; the interactive UI keeps only CD-6.95 and CD-5.8 |
| CD-8.5 | `#faq` | **KEEP** all six Q&As verbatim (FAQPage schema parity) |

### CD-8.10 · Strings to DELETE from the page

| Deleted string | Was at |
|---|---|
| `Which harness do you run?` + OpenClaw / Hermes / Both + `harnessNote()` help | setup fieldset 1 |
| `Who runs the model?` (twice) | `#route` summary + panel h2 |
| `Your {profile}, with typical usage and the same computer. Only the way you pay for the model changes.` | compare deck |
| `Estimated monthly model costs for your typical usage.` | route panel deck |
| `Plans are an access route, not a discount. Plans don't publish token allowances…` | route-panel plans caption |
| `Plans cover what you ask for interactively. Autonomous and background work usually stays on the API. We only treat a plan as covering your conversations — "included if covered", not guaranteed.` | subscription block help (replaced by CD-6.95) |
| `Conditional estimate · if the plan covers conversations` | compare card label (replaced by CD-5.6 + CD-5.8) |
| `Work through a problem a few times a week · Work through a problem 7 a month` (and all decimal frequency help) | intensity help |
| `See monthly cost` CTA + `No account or token knowledge needed.` | setup CTA |
| `$0.1864/kWh`, `15 W average`, `7.3 a month`, `14.6 a month`, `$6.68`, `$3.79 – $11.36`, `$4.64`, `$2.04` **in the primary result area** | primary result card (exact figures move into `See the numbers` and Customize) |
| `Your typical usage` box with decimal counts | results |

---

## CD-9 · Numbers rendered in the default states (for copy review and tests)

Whole-dollar display, default hosting and route unless stated. Exact engine values in parentheses.

| Usage option | Total | Range | Model usage | Hosting & electricity | Cost-driver sentence |
|---|---|---|---|---|---|
| Occasional use | `$2` (2.35) | `$2 – $3` (2.10–2.77) | `$0` (0.31) | `$2` (2.04) | `Conversations and everyday questions make up 89% of your estimated model bill.` |
| Everyday personal assistant | `$7` (6.68) | `$4 – $11` (3.79–11.36) | `$5` (4.64) | `$2` (2.04) | `Conversations and everyday questions are 70% of your estimated model bill.` |
| Regular research and creative work | `$8` (7.72) | `$4 – $14` (4.23–13.83) | `$6` (5.68) | `$2` (2.04) | `Conversations and everyday questions are 37% of your estimated model bill.` |
| Autonomous coding and project work | `$14` (13.67) | `$9 – $23` (8.72–23.18) | `$12` (11.63) | `$2` (2.04) | `Autonomous work is 89% of your estimated model bill.` |
| Power user | `$62` (62.09) | `$36 – $110` (35.76–110.42) | `$60` (60.05) | `$2` (2.04) | `Autonomous work is 56% of your estimated model bill.` |
| Heavy power user | `$115` (114.79) | `$67 – $203` (67.07–203.02) | `$113` (112.75) | `$2` (2.04) | `Autonomous work is 59% of your estimated model bill.` |

Sentences for groups whose name is plural take `are` / `make up`; singular `Autonomous work` / `Research & editorial work` take `is`. Implementers must render grammar from the group key — see REDESIGN-SPEC §7.1.

On a cloud VPS (`CFG-04`): Everyday `$29` (28.64), range `$26 – $33` (25.75–33.32); Heavy `$137` (136.75), range `$89 – $225` (89.03–224.98); Everyday + ChatGPT Plus `$23` extra `$3.42`; Heavy + ChatGPT Plus `$100` extra `$80.20`.

Heavy power user comparison rows (DeepSeek off-peak selected): 
`ChatGPT Plus + DeepSeek V4.1 Flash` `$100` (100.20, `CONDITIONAL`, `1.1× less`) · `DeepSeek V4.1 Flash · off-peak` `$115` (114.79, `Your selection`) · `DeepSeek V4.1 Flash · mixed hours` `$138` (138.28, `1.2× more`) · `GPT-6 Luna` `$186` (186.40, `1.6× more`) · `DeepSeek V4.1 Flash · peak hours` `$228` (227.53, `2× more`) · `GPT-6.2 Sol` `$2,400` (2,399.71, `21× more`) — sorted ascending by exact total.

The three verified addendum figures stand: Heavy off-peak `$115`, Heavy mixed `$138`, Heavy GPT-6.2 Sol `$2,400`.
