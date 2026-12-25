# M03 — Product + Interaction Spec: AI Harness Cost Calculator (OpenClaw & Hermes)

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M03 · **Board task:** `t_182ad854` · **Author:** felix
**Date:** 2026-12-25 (PST)
**Repo/branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/sprint`
**Companion:** `research/state/M03-checkpoint.md`
**Evidence copy:** `/home/matthew/wiki/projects/manfruit/evidence/M03/`

**Who reads what**
- **Engine/data implementer:** §3 (state model), §6 (engine→UI mapping), §6.5–§6.9 (new modeling tables), §6.10 (validation), Appendix A (verified reference outputs).
- **UI implementer:** §4 (page map), §5 (V2 flow + all copy), §7 (V3 flow + all copy), §8 (results/comparisons/warnings), §9 (editorial/SEO/a11y/analytics).
- **Editorial / integration:** §9.
- **Test author (M08) and clean-room reviewer (M09):** §10 (acceptance checklist), §11 (must-not-happen), §12 (clean-room question bank).

**Authority:** `source/PROMPT.md` is the product contract. Research numbers come from `R14-bundle-1.0.0` via `research/EVIDENCE-INGESTION.md` and `research/BUILD-DATA-MAP.json`. Existing blog conventions come from `research/BLOG-ARCHITECTURE.md`. Where the 16 mockups differ from the research or the blog design system, the research and the design system win (§0.3). No production code is written in this card.

---

## 0. Decisions register (owned here, binding downstream)

| ID | Decision | Why / what it overrules |
|---|---|---|
| **D1 · v1.0 scope** | v1.0 ships **V2 = I1–I5** (profile, route, hosting, H1 subscription, background cadence) **plus** the conditional **V3 power mode** and an **Advanced (optional)** drawer inside V3. Upgraded-work toggle (H2/I6), compare pinning, and cadence presets are not built. | `MVP-Backlog` deferred H2/H4/drawer to v1.1, but PROMPT §7–§13 explicitly require conditional power-user runtime, sprints, workers, separate models, capacity limits, fallback share, custom schedules and custom supporting costs. The prompt is the product contract; the engine already supports every input (fixtures T18/T20/T31/T34 pass), so this is UI-only work. Supersedes CONFLICT-05/GAP-07 as: **V3 fields ship; H2 upgrade toggle + compare pinning do not.** |
| **D2 · Harness is a filter, not a price** | OpenClaw / Hermes / Both never multiplies price. It filters route compatibility, labels and copy. `Both` = one combined activity mix. | CONFLICT-06/GAP-01. Engine has no harness key. |
| **D3 · Intensity is frequency-only, labelled** | Light/Typical/Heavy = ×0.5/×1/×2 on **profile-preset flexible rows only** (everything except W03/W04/W05). Never scales scheduled rows, hosting, electricity, plans, supporting services, or any row the user edited or added or any V3-set row. Copy states the assumption. | CONFLICT-01; PROMPT §6 ("avoid simply multiplying every component"). Verified outputs in App. A. |
| **D4 · Background work replaces intensity for scheduled rows** | "When does it do background work?" = `ask` (W03/W04/W05 = 0) · `daily` (30 each) · `frequent` (720 each). It is the only V2 control that sets scheduled rows. Preset-derived initial label; picking the already-displayed level is a no-op (presets such as Power user's 63/156/456 survive untouched). | CONFLICT-02. Keeps F01–F15 bit-exact and avoids "60 daily briefings". |
| **D5 · V3 is derived, never destructive** | Power mode is a boolean derived from `(profile, explicit switch, mix contents)`. V3 values live under `state.power` and are **excluded from the engine config whenever power mode is off**. Switching never clears inputs; re-entering restores them; hidden V3 fields cannot change a V2 total. | PROMPT §7; M01-F13 ($6.68 unchanged). Encoded as a hard test in §10. |
| **D6 · New modeling is a labelled preset table, not a formula in the UI** | Runtime hours, queue fill, project/sprint frequency, worker buckets and frequency bands resolve through one deterministic table in `harness-cost-data.js`. Every resolved value shows the unit count it produced. No `$/hour`, no per-worker multiplier, no "hours × rate = cost". | PROMPT §8/§10; GAP-05. |
| **D7 · Inline expansion, not bottom sheets** | The mockups' "activity editor" / "route picker" / "sprint" screens become **inline expanding sections** on the same scrollable page, opened by the control they edit, with focus moved to the section heading and a "Back to setup" link. No modal, no focus trap. | Blog = interactive post (PROMPT §5); DeepSeek page pattern; simpler a11y + no-JS behaviour. |
| **D8 · Results update live; the CTA scrolls** | All inputs recalculate on change (debounce 150 ms). "See monthly cost" scrolls to and focuses the results heading; it is never required to compute. No-JS visitors see the server-rendered default scenario. | Mockup 8620 CTA + BLOG-ARCHITECTURE §2.3 static snapshot pattern. |
| **D9 · URL state is the shareable contract** | Readable query params in the Product-Spec §4.2 style, extended for intensity/background/harness/V3/advanced. Unknown or invalid values are dropped with a one-line notice, never a failure. Precedence: URL → `localStorage` (`nfdl.harness.state.v1`) → defaults. | Product-Spec §4.2; PROMPT §22 (refresh/state). |
| **D10 · One-sided honesty about plans and windows** | Plan-covered units are $0 and carry the `subscription_allowance_unverified` line every time; peak/mixed pricing only ever applies to DeepSeek off-peak rows, and the mixed multiplier is always captioned with the even-spread assumption. | §13/§14 of PROMPT; §8 of this spec. |
| **D11 · Busy month is a scenario, not an edit** | "Busy month" = all activity units ×2.2 with fixed costs unchanged; it changes what the results show (`state.scenario`), never the setup values. | GAP-11; mockup 8635; verified $134.14 / $76.23–$240.47. |
| **D12 · Editorial is evergreen structure, not an SEO essay** | Section list, headings, FAQ and JSON-LD fixed in §9; every claim cites a measured anchor or a labelled estimate; no keyword-stuffed intro, no thin companion pages. | PROMPT §17/§18. |

**Conflicts accepted from M01, not re-litigated:** CONFLICT-01 (intensity → D3), 02 (background → D4), 03 (larger VPS: CFG-05 typical $48 with $96 shown as the high band / 8 vCPU–16 GB preset), 04 (hosting default → CFG-02 when scheduled work, CFG-01 otherwise), 06 (harness → D2), 07 (curated 10-row picker + "see all 59"), 10 (subscription copy "included if covered"), 11 ("Search & tools" line label), 12 (formatting/rounding).

---

## 1. Product frame

**One-liner:** *What does it actually cost to run OpenClaw or Hermes?* Estimate the monthly bill — model spend, subscriptions, hosting, electricity and supporting services — from 90 days of measured OpenClaw + Hermes usage.

**Surface:** `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/` — one scrollable page in the blog's existing tool pattern (masthead → estimator → results → breakdown → power-user sections → editorial reference → Orbit → related → newsletter). No framework, no account, no server, no third-party scripts.

**Audiences and the path each one takes**

| Persona | Path | Result they should be able to defend |
|---|---|---|
| Curious about installing a harness | Harness → Casual / Personal → Typical → "See monthly cost" | "About $3–$7 a month, mostly electricity." (F01/F02) |
| Personal assistant user with schedules | Default state, nothing touched | $6.68/mo, $3.79–$11.36 (F02) |
| Creator / researcher | Profile = Creator / researcher, maybe subscription | $5.68/mo + optional search/tools (F03/F11) |
| Autonomous developer | Profile = Autonomous developer, may flip "I run extended autonomous work" | $11.63/mo; V3 sprints/queues if enabled (F04) |
| Already pays for ChatGPT/Claude | Subscription switch + plan | $23.42 total / $3.42 extra on top of plan (F08) |
| Power user (Ken) | Profile = Power user (V3 opens automatically) | $62.09/mo typical, $134/mo busy month, ~$49 90-day avg, ~$131 Dec run-rate (F05/F06, mockups 8635–8636) |
| Newcomer with no numbers | Never sees a token count; answers in "most days", "twice a month", "6–12 hours" | Understands every question without knowing sessions or tokens |

**Tone:** first person, plain English, short sentences, no hype, no "unleash", no "unlimited". Numbers are estimates and say so. Second person for instructions ("your agent"), first person for measured experience ("my 90 days of usage", "my measured setup"). Never a sales page: the tool says "you probably don't need new hardware" when that is true.

**Non-goals:** token calculator, quality leaderboard, signup, usage import, plan-exhaustion predictor, per-workload fallback matrix, credits converter, vendor comparison, charts without data.

---

## 2. Page map

| # | Section (visible H2 unless noted) | Interactive? | Notes |
|---|---|---|---|
| 1 | **Intro band** — eyebrow `Tools / AI agent costs`, H1, deck, measured-basis line | static | Full-bleed `--color-bg-secondary`, masthead `<Picture>` (eager, `fetchpriority="high"`), `article-shell` |
| 2 | **Build your setup** | yes | V2 setup: harness, profile, intensity, background, "Customize activities and frequencies ›", route summary, hosting summary, subscription switch, power-mode switch, CTA |
| 3 | **What does your agent do?** (editor; `#activities`) | yes | Inline expansion of the activities editor (D7). Collapsed by default; opens from the setup link. Rendered at build as static default-mix rows so no-JS users see the assumptions. |
| 4 | **Who runs the model?** (route picker; `#route`) | yes | Inline expansion: API models / Subscriptions & local tabs, curated rows with engine-computed prices, "More providers & models" |
| 5 | **Where does the work happen?** (`#hosting`) | yes | Inline expansion: hosting radio cards + hardware/share opt-in + electricity line |
| 6 | **Your monthly cost** | yes (results) | Headline card, range, cost lines, usage summary, labels, provenance line |
| 7 | **Is this setup a good fit?** | partial | Four expandable dimension cards: COST · CAPACITY · CAPABILITY · INFRASTRUCTURE |
| 8 | **What's eating your bill?** | yes | Activity breakdown with inline frequency selects, what-if lines, "Show exact workload assumptions ›" |
| 9 | **Power-user setup: continuous work** (V3 only) | yes | Queue hours/days/fill, multi-hour projects, sprints, workers, separate autonomous model |
| 10 | **When will your workers run?** (V3, DeepSeek routes only) | yes | Off-peak / mixed / peak / custom schedule, 26-hour strip, link to DeepSeek planner |
| 11 | **What a busy month looks like** (V3 only) | yes | Typical vs Busy month (2.2×) + "How this compares to my usage" anchors |
| 12 | **Compare configurations** (V2) / **Compare model routes** (V3) | yes | Same-workload cost comparison cards, four dimension one-liners per row |
| 13 | **Will it keep running for hours?** (V3 only) | partial | Provider and plan limits, interruption verdicts, hosting for parallel workers, measured-setup note |
| 14 | **The costs outside the model** | yes | Hosting + supporting services selector/table, search & tools lines, warning callouts |
| 15 | **What it costs to run a harness** | static | Five-profile table with ranges + measured anchors (90-day $146.16 → $48.72/mo; Dec ~$131) |
| 16 | **Why two people running the same harness have different bills** | static | Frequency and volume are the levers; Nov 0.56× vs Dec 2.19× |
| 17 | **Why autonomous work changes the economics** | static | Online ≠ working; 4 workers ≠ 4× cost; the 26-hour sprint ($7.59 / $7.08 / $5.24 scope rules); "not a universal hourly price" |
| 18 | **How caching changes the bill** | static | 98.28% → 95% = +117% on coding; caching is the biggest lever; peak is ≤ +20.8% |
| 19 | **APIs vs subscriptions: what you're buying** | static | Access vs discount; windows; exhaustion behaviour; total vs incremental |
| 20 | **Costs people forget** | static | Hosting/electricity, hardware amortisation, search APIs, disk (43 GB state), the 2018 desktop that ran peak 18 workers |
| 21 | **Is the model good enough for the job?** | static | Five classes, per-workload, confidence, binding layer, cost-per-outcome evidence, no numerical ranking |
| 22 | **Reference: routes, plans, hosting, search & tools, limits** | static | All 59 price rows, curated plans, 8 hosting configs, supporting rows, W-01…W-15 rules, sources & check dates |
| 23 | **How these estimates were built** | static | Method, dataset version, as-of, what the research can and cannot establish, not-affiliated notice, maintenance pointer |
| 24 | **Questions people ask** | static | FAQ (6 entries) shared verbatim with `FAQPage` JSON-LD |
| 25 | Orbit CTA → Related reading → Newsletter | static | Existing components, `placement="ai_harness_cost_calculator"` |

Sections 9–13 are **hidden** (not rendered, not in the DOM) unless power mode is on. The server-rendered HTML ships sections 1–8, 14–25 for the default scenario.

---

## 3. State model (single source of truth)

One plain object; the UI is `render(state) → results`, the engine config is `buildEngineConfig(state) → calc config`. Nothing else holds state.

```jsonc
{
  "v": 1,
  "harness": "both",                    // openclaw | hermes | both        default both
  "profile": "personal_assistant",      // casual_assistant | personal_assistant | solo_creator_researcher
                                        // | autonomous_developer | power_user | custom
  "intensity": "typical",               // light | typical | heavy
  "background": "daily",                // ask | daily | frequent   (derived label; writes W03/W04/W05)
  "activities": [                        // ordered rows; the engine mix for V2
    // { workload_id, band|null, label, unit, units_per_month, source: "preset|edit|add|background|power", edited: bool }
  ],
  "route": { "provider": "deepseek", "model": "deepseek-flash", "regime": "off_peak", "routeKey": "deepseek-flash" },
  "subscription": {
    "enabled": false,
    "planId": null,                     // subscription_plans.plan_id
    "alreadyPaid": true,                // "I pay for this now"
    "premiumModel": null,               // for interactive_api_equivalent (data-driven from plan)
    "fallbackShare": 0,                 // 0 | 0.01 | 0.05 | 0.10 | custom   (V3 control; 0 in V2)
    "fallbackModel": null,              // default: plan provider's API premium route
    "planWorkloads": ["W01", "W02"]
  },
  "hosting": {
    "id": "CFG-02",                     // CFG-01..CFG-08
    "touched": false,                   // false → auto rule (see §6.4)
    "ownershipOptIn": false,            // include amortisation in monthly total
    "electricityOverrideUsd": null,     // advanced
    "wattsOverride": null,              // advanced
    "kwhRate": 0.1864                   // advanced, locked to bundle unless advanced on
  },
  "supporting": {
    "mode": "default_free_tier",        // default_free_tier | list_price | explicit | none
    "volumes": null,                    // {search_calls, extract_calls, images, browser_hours, embedding_tokens}
    "includeFreeAllowances": true       // explicit mode: apply 1,000-call allowances
  },
  "power": {
    "enabled": false,                   // derived flag mirrored here for rendering; see §7.1
    "explicit": false,                  // user flipped the switch
    "touched": { "queue": false, "projects": false, "sprint": false, "workers": false, "model": false, "window": false },
    "queue":   { "hoursBucket": null, "hours": null, "daysPerWeek": 5, "fill": "usually" },   // fill: usually(1.0) | sometimes(0.5)
    "projects":{ "frequency": null },                                                        // W10 units/month
    "sprint":  { "kind": "coding_engineering", "size": "sprint", "durationKey": "24_48", "durationHours": 36,
                 "frequency": 1.3, "frequencyKey": "once_or_twice" },                         // W11 (or W10 / W09 by size)
    "workers": "5_9",                   // 1_2 | 3_4 | 5_9 | 10plus
    "autonomousModel": null,            // null = same as route; else {provider, model, regime, routeKey}
    "priceWindow": "off_peak",          // off_peak | mixed_uniform | peak | schedule
    "schedule": { "weekday": 4, "time": "12:00", "timeZone": "America/Los_Angeles", "durationHours": 26 }
  },
  "advanced": {
    "enabled": false,
    "touched": { "reliability": false, "cacheShare": false, "cacheWrite": false, "tokenMultiplier": false,
                 "electricity": false, "ownership": false, "supporting": false },
    "reliability": "off",               // off | engineering_15
    "cacheShareOverride": null,         // 0.90–0.99
    "cacheWriteShare": 0,               // 0–1
    "tokenMultiplier": 1.0              // 0.5–2.0
  },
  "view": {
    "editorOpen": false, "routeOpen": false, "hostingOpen": false,
    "assumptionsOpen": false, "advancedOpen": false, "scenario": "typical"   // typical | busy
  }
}
```

**Rules**
1. `state` is plain JSON; serialise/deserialise through `encodeState` / `decodeState` (pure, in `harness-cost-ui.js`).
2. Derived values (`power.enabled`, `hosting.id` when untouched, `background` label, `activities` when untouched) are computed by pure helpers in `harness-cost-ui.js` — never stored as truth. `effectiveState(state) → state` resolves them before `buildEngineConfig`.
3. Changing `profile` (a) replaces `activities` with that profile's preset rows, (b) resets `intensity` to `typical`, (c) re-derives `background`, (d) re-derives `hosting.id` if `hosting.touched === false`, (e) keeps harness, route, subscription, advanced, and **all `state.power` values** (touched flags included).
4. "Reset to preset" (per profile) clears `activities`, `intensity`, `background`, `hosting.touched`; keeps V3/advanced values but re-derives V3 untouched defaults from the new profile.
5. `view.scenario = "busy"` multiplies every activity's `units_per_month` by 2.2 inside `buildEngineConfig` only (electricity, hosting, plan unchanged), and is only selectable when power mode is on.
6. `localStorage` key `nfdl.harness.state.v1`, write behind try/catch, debounce 250 ms. Never store anything but the state object.
7. URL params (D9): `v=1`, `h` harness, `p` profile, `i` intensity, `b` background, `w` overrides (`W01:25,W02e:2,W09:129.9`, `e` suffix = extended band, `m` = medium band; `+` prefix = added row), `m` route key, `plan`, `paid`, `fb`, `hst` hosting, `own=1`, `pw=1`, `q` queue (`h6.d5.f1`), `pr` projects frequency, `sp` sprint (`coding.sprint.36.1.3`), `wk` workers, `am` autonomous model key, `win` window (`offpeak|mixed|peak|sched`), `sd` schedule (`4.12:00.America/Los_Angeles.26`), `adv` (`rel=1,cache=0.95,k=2`), `s=1` subscribe, `mode=busy`. Order fixed; defaults omitted; unknown keys and unparseable values are dropped with a notice.

---

## 4. Layout, responsive and state behaviour

**Structure:** `.hc-page` → `.hc-intro-band` → `.article-shell.hc-tool-shell` → `.hc-tool[data-hc-root]` (max-width 720 px) → `.article-shell` editorial → `.hc-orbit` → `nav.related-posts` → `.hc-newsletter`. Same rhythm as the DeepSeek page: `.hc-section` = `margin-top: 1.7rem; padding-top: 1.6rem; border-top: 1px solid var(--color-border)`; first two sections tighter. All classes `.hc-*`; tokens only from `global.css`; never reuse or edit `.dw-*` (BLOG-ARCHITECTURE §5.5).

**Breakpoints:** 1080 (header inline tools) · 761 (masthead cap) · 680 (mobile header, shell width `min(100% - 2.5rem, 840px)`) · 520 (two-column grids collapse to one; stat grid values 1.42 rem) · 380 (chip grids stay 2-up at 380 only if labels fit, otherwise 1-up).

**Control grid on mobile (≤520):** profile chips 2 columns → 1 column under 380 when a label wraps; intensity and worker segmented controls 3/4 equal columns with 44 px min height; route rows full width with name line + price/range line; host cards full width; selects full width.

**Live results:** every control change → `render()` (debounce 150 ms) → updates results, breakdown, comparison, URL (`history.replaceState`). Initial render on `DOMContentLoaded` from URL → localStorage → defaults; controls enabled; build-time stamps removed; `aria-live` region is **silent on the first render** (never announce the default total).

**No-JS:** controls ship `disabled`; `.hc-fallback` note: "Interactive controls need JavaScript. This is the default scenario: Personal assistant, typical use, DeepSeek V4.1 Flash API (off-peak), existing always-on computer." Every result, table, editorial section and FAQ is present in the static HTML.

**Anchor behaviour (D7):** opening a section sets `aria-expanded="true"`, sets `hidden` off, moves focus to the section heading (`tabindex="-1"`), and shows a "Back to setup" link at the top of the section that closes it and returns focus to the originating control. `Esc` inside a section closes it (bound on the section, not global).

---

## 5. V2 default flow — controls, labels, help copy, defaults

Copy below is the implementation text. Where a string contains a placeholder, the value is produced by the engine/UI helper (never hand-computed).

### 5.1 Harness — "Which harness do you run?"

| Element | Text |
|---|---|
| Label | `Which harness do you run?` |
| Options (radio group) | `OpenClaw` · `Hermes` · `Both` |
| Default | `Both` |
| Help (always) | `OpenClaw and Hermes work the same way here — pick one, or pick both.` |
| Help (`both` selected) | `Running both? Describe your combined usage once. We don't add two bills or multiply anything — this is your total across both harnesses.` |
| Help (`openclaw` / `hermes`) | `Routes marked "not supported in <other harness>" are hidden from the model picker.` |

Behaviour: filters unavailable routes; switches framework note in the Capability card and the suitability wording; **never changes a dollar**. When `harness === "both"` and `profile !== "power_user"`, show under the profile chips: `Running OpenClaw and Hermes? The Power user preset is the measured combined mix.` with a link button `Use the combined preset`.

### 5.2 Profile — "What do you use your agent for?"

Six chips (`role="radio"` group) with a one-line subtitle shown under the chips for the selected one:

| Value | Label | Subtitle (help) | Preset rows |
|---|---|---|---|
| `casual_assistant` | `Casual assistant` | `A few quick questions and some light research. Mostly chat.` | W01 12 · W02m 2 · W06 3 |
| `personal_assistant` **(default)** | `Personal assistant` | `Daily briefings, monitoring and memory, plus conversations and a little research.` | W01 25 · W02m 4 · W02e 2 · W03 30 · W04 30 · W05 30 · W06 10 |
| `solo_creator_researcher` | `Creator / researcher` | `Research, drafting and an editorial pipeline, with a finished piece most months.` | W01 20 · W02m 4 · W02e 1 · W03 30 · W04 30 · W05 30 · W06 20 · W07 2 · W08 20 · W10 1 |
| `autonomous_developer` | `Autonomous developer` | `Coding tasks on a board, a project or two, and an occasional long sprint.` | W01 15 · W02m 3 · W04 30 · W05 30 · W09 60 · W10 2 · W11 0.5 |
| `power_user` | `Power user` | `Observed heavy use: parallel workers, multi-hour projects and long autonomous sprints. Not a recommendation — it's what I actually ran.` | W01 9 · W02 7 · W02 9 · W03 63 · W04 156 · W05 456 · W06 42 · W07 4 · W08 84 · W09 189 · W10 7.3 · W11 1.3 |
| `custom` | `Custom activities` | `Start from what you have and edit every row yourself.` | copies the previously selected profile's rows, then `source: "edit"` |

Help under the group: `Not sure? Personal assistant is the most common starting point.` Selected chip shows a `✓` glyph *and* `aria-checked` (never colour alone).

### 5.3 Intensity — "How heavily will you use it?"

| Element | Text |
|---|---|
| Label | `How heavily will you use it?` |
| Options | `Light` · `Typical` · `Heavy` |
| Default | `Typical` |
| Helper (live) | `Quick questions most days · weekly problem-solving · a couple of longer requests each month · daily background work` — generated by `resolvedFrequenciesSummary(mix)` (top four rows by expected cost, each `<short activity> <frequency phrase>`, joined with ` · `) |
| Assumption note (shown when not Typical, or in the assumptions list) | `Light assumes about half your activity frequency and Heavy about double. Scheduled jobs, hosting, subscriptions and electricity are not scaled. Rows you edit or add are left as you set them.` |

### 5.4 Background work — "When does it do background work?"

| Element | Text |
|---|---|
| Label | `When does it do background work?` |
| Control | `<select>` (native) — options below |
| Default | derived from profile: casual → `Only when I ask`; personal, creator, developer → `Daily scheduled tasks`; power → `Frequent background work` |
| Helper (always) | `This is work it actually does, not just when it is online.` |
| Live cost line | `Scheduled work at this setting: $1.17/month · $0.16–$2.76` (sum of the W03/W04/W05 rows in the current results; omitted when $0) |

| Option | Value | Write rule | Option sub-line (in `#activities` and in a `<details>` under the select) |
|---|---|---|---|
| `Only when I ask` | `ask` | W03, W04, W05 = 0 (rows hidden) | `No recurring work in the background.` |
| `Daily scheduled tasks` | `daily` | W03 = W04 = W05 = 30 | `Daily briefings, monitoring and memory upkeep.` |
| `Frequent background work` | `frequent` | W03 = W04 = W05 = 720 | `Checks and maintenance throughout the day (24 runs a day each — the 24/7 setting).` |

Writing a level sets the three rows to the value, creating any missing row (using that workload's standard anchors) and marking `source: "background"`. Cost-impact copy before applying is shown by the live cost line. Picking the level already displayed is a no-op.

### 5.5 "Customize activities and frequencies ›" and the editor (`#activities`)

Opens §2 section 3. Editor copy:

- Heading `What does your agent do?`
- Deck `We've filled in typical activities for a personal assistant. Adjust anything that doesn't sound like you.` (profile name substituted)
- Header chip row: `<Profile> · <Intensity> use` + `Reset to <profile>` button
- Group 1 heading `Work you ask it to do` — rows in this order: W01, W02 medium, W02 extended, W06, W07, W08
- Group 2 heading `Work it does automatically` — W03, W04, W05
- Each row: **label** (plain-language name), **one-line description**, **frequency select**, **exact count** helper (`≈ 25 a month · about 1 a day`), expected cost for that row (small, tabular).
- `+ Add an activity` → list of W01–W12 (W13 excluded: `Subagents are already counted inside the session that starts them.`; W12 excluded from the editor: it is a busy-day measure, asked in the power-user section).
- `Show exact workload assumptions ›` → table (see §5.5.3).
- Footer: `Estimated monthly total $6.68` + `$3.79–$11.36 range` + primary button `Apply my activities` (closes the section and returns focus to "Customize activities and frequencies ›"; values already applied live).

Row names and descriptions (used in editor and breakdown):

| Row | Editor label | Description |
|---|---|---|
| W01 | `Quick questions` | `Short answers, small requests and quick help.` |
| W02 medium | `Work through a problem` | `Brainstorm, plan or think through a decision.` |
| W02 extended | `In-depth thinking and planning` | `Explore a complex topic or develop a detailed strategy.` |
| W03 | `Morning briefings` | `Summarize your day, inbox or priorities.` |
| W04 | `Monitoring and checks` | `Watch feeds, jobs, alerts or changes.` |
| W05 | `Memory and upkeep` | `Organize notes and keep its memory useful.` |
| W06 | `Web research` | `Ask it to look through a few web sources.` |
| W07 | `Deep research` | `A research task that runs for dozens of steps.` |
| W08 | `Editorial runs` | `Idea, references, draft and revision passes.` |
| W09 | `Small coding tasks` | `One task or card for one worker session.` |
| W10 | `Multi-hour projects` | `A board of 10–24 tasks, retries included.` |
| W11 | `Overnight or multi-day sprints` | `A board of 25+ tasks that runs for hours or days.` |
| W02 (power preset) | `Strategic conversations` | `Long working sessions on a plan or a decision.` |
| W12 | (V3 only) | `A day when several workers run at once.` |

#### 5.5.1 Frequency selects (one table, used everywhere)

| Band key | Label | units/month | Sub-line |
|---|---|---:|---|
| `never` | `Never` | 0 | `I don't use my agent this way.` |
| `monthly` | `About once a month` | 1 | `An occasional one-off.` |
| `weekly` | `About once a week` | 4.3 | `A quick question now and then.` |
| `few_week` | `A few times a week` | 10 | `A few requests spread across the week.` |
| `most_days` | `Most days` | 20 | `Usually on a day I use it.` |
| `daily` | `Daily` | 30 | `Once a day.` |
| `several_day` | `Several times a day` | 60 | `A regular part of my day.` |
| `throughout` | `Throughout the day` | 120 | `My agent is always part of my workflow.` |
| `custom` | `Custom…` | typed | numeric input, `inputmode="decimal"`, min 0, max 10,000, step 0.1 / 1 |

**Selection rule (deterministic, pure):** `bandForUnits(units)`: units = 0 → `never`; else pick the band minimising `|ln(units / band.units)|`; if the minimum is greater than `ln(1.5)`, select `custom`. The helper text always shows the exact count (`≈ 25 a month · about 1 a day`), so a nearest-band label never hides the real number. Choosing a band writes its exact units. Example resolutions: 25 → Most days; 4 → About once a week; 30 → Daily; 63 → Several times a day; 156 → Throughout the day; 456 → Custom; 189 → Custom; 7.3 → Custom; 1.3 → Custom; 15 → Most days; 9 → A few times a week.

#### 5.5.2 Double-count rules (blocking, in the editor)

| Condition | Behaviour | Message |
|---|---|---|
| Add W09 when a W10 or W11 row has units > 0 | **Blocked** (row disabled with reason) | `Small coding tasks are already counted inside your projects and sprints. Adding them would count the same work twice.` |
| Add W10 when W11 > 0 | Allowed, no warning (a sprint board and a project board are distinct boards) | — |
| Add W08 when W10 > 0 | Allowed with amber inline note | `Editorial runs may already be inside your multi-hour projects — don't count the same work twice.` |
| W13 | Never offered | `Subagents are already counted inside the session that starts them.` |
| W12 | Never offered in the editor | asked in power mode (`How many workers run at once?`) — never priced |
| Harness `both` | No summing control exists | copy only |

#### 5.5.3 "Show exact workload assumptions" table

Columns: `Activity` · `One unit is` · `Typical` (units/month) · `Typical cost each` · `Range each` · `Tokens per unit` · `Model calls` · `Cached` · `Basis` (MEASURED/ASSUMPTION, n, window) · `Confidence`. Source: `activity.meta`. Ends with `Edit any of this in the activity editor`.

### 5.6 Route — "Who runs the model?"

Setup control: a button-style field showing `DeepSeek V4.1 Flash` / `API · off-peak` and the line `≈ $4.64/mo · $1.75–$9.32 for this workload`. Clicking opens §2 section 4 (inline).

Picker copy:

- Heading `Who runs the model?`
- Deck `Estimated monthly model costs for your typical <profile>. Your activities stay the same.`
- Tabs: `API models` · `Subscriptions & local`
- Rows (radio, ordered): see table. Row anatomy: name, sub-line (`<access> · <regime note>`), suitability word + (if premium) `· premium`, price `$4.64/mo`, range `$1.75–$9.32`. Selecting a row updates the totals live; the section stays open until `Use selected model` (closes, focus back to the field).
- More: `More providers & models` → `Gemini, Grok, GLM and 49 more API routes` + link `See all 59 pricing routes ›` (anchor to the static reference table in §2 section 22).
- Footnote: `Model-only estimates and ranges. Alternatives hold token usage constant; actual costs may differ. Prices checked 24 Dec 2026.`
- Primary: `Use selected model`

| # | Row label | Sub-line | State route key | Curated price note |
|---|---|---|---|---|
| 1 | `DeepSeek V4.1 Flash` | `API · off-peak` | `deepseek-flash` | $0.15 / $0.60 / $0.003 per 1M (in/out/cached) |
| 2 | `DeepSeek V4.1 Flash` | `API · peak` | `deepseek-flash-peak` | 2× off-peak; Mon–Fri 01–04, 06–10 UTC |
| 3 | `GPT-6 Luna` | `OpenAI API` | `gpt-6-luna` | `Suitable for routine work` |
| 4 | `Claude Haiku 5.5` | `Anthropic API` | `claude-haiku-5-5` | 5× over 100k prompt |
| 5 | `GLM-5.3 Flash` | `Z.ai API` | `glm-5-3-flash` | — |
| 6 | `GPT-6.2 Sol` | `OpenAI API` | `gpt-6-2-sol` | `Well suited · premium` |
| 7 | `Claude Sonnet 5.6` | `Anthropic API` | `claude-sonnet-5-6` | `Well suited · premium` |
| 8 | `Gemini 3.8 Flash` | `Google API · price doubles 1 Jan 2027` | `gemini-3-8-flash` | freshness note |
| 9 | `Local model` | `No API fee · your own GPU` | `local` | $0 API; hardware + electricity (§8.9) |
| 10 | `See all 59 pricing routes ›` | — | — | anchor to static table |

**Row rules**
- Price and range come from the engine for the current mix (`HYPOTHETICAL` tag on every row except DeepSeek rows selected as the reference; range = model-only p25–p90).
- Suitability word from `matrix[option_id][dominantWorkload]`; if the harness is incompatible (`framework_compatibility` says unsupported for the selected harness): row disabled with `Not supported in <harness>`; if the policy risk is `prohibited_do_not_use`: **never rendered** (see §11).
- At-risk/pilot routes carry an amber tag (`pilot ends 9 Jan 2027`, `at risk: third-party use may be limited`) and W-10 in the Capacity card.
- `Gemini 3.8 Flash` and any other row with `changes_on` within 60 days of the check date shows the freshness note inline (data-driven, not hardcoded text).

**Subscriptions & local tab:** groups `ChatGPT` (Free $0, Go $8, Plus $20, Pro $100) · `Claude` (Pro $20, Max $100, Ultra $200) · `Google` (AI Plus $4.99, AI Pro $19.99, Ultra 5x $99.99, Ultra 20x $199.99) · `Z.ai GLM Coding Plan` (Lite/Pro/Max from $18) · `Nous Portal` (Free $0, Plus $20, Super $100, Ultra $200) · `Ollama Cloud` (PAYG $0, Pro $20, Max $100) · `Local model`. A plan row shows: price, `allowance not published` (or Z.ai's published credit windows), window shape, exhaustion behaviour in one line (`pauses until reset`, `usage credits at API rates`, `stops — no cash fallback`, `requires your own API key`). Selecting a plan row sets the plan and turns the subscription switch on. A plan with a null price is hidden (GAP-12) and never shown as $0.

### 5.7 Subscription (H1) — "I already pay for an AI subscription"

| Element | Text |
|---|---|
| Label | `I already pay for an AI subscription` (switch, `role="switch"`) |
| Default | off |
| On → plan field | `Your plan` — select grouped by provider, shows `<Plan> · $20 / month` |
| Plan help | `Plans cover what you ask for interactively. Autonomous and background work usually stays on the API. We only treat a plan as covering your conversations — "included if covered", not guaranteed.` |
| Already-paid switch | `I pay for this now` (default on) → changes what the headline card shows (total vs extra) |
| Routing summary | `Your conversations → ChatGPT Plus` / `Included if covered` ; `Your background work → DeepSeek Flash API · off-peak` / `$1.38/mo` |
| Routing note | `This scenario also routes simple web research to the API.` |
| Headline pair (when on) | `Total operating cost $23.42` / `$22.21–$25.36 / mo` and `Extra on top of plan $3.42` / `$2.21–$5.36 / mo` |
| Caption | `Monthly estimates assuming the plan covers conversations.` |
| Amber warning | `Limits may interrupt long runs. <Plan> does not publish a fixed token allowance for this plan. Usage windows may pause work; API fallback costs extra.` |
| Purple callout (pay-back) | `Is the subscription worth it? The same conversations would cost an estimated $65.22 on GPT-6.2 Sol API, if token usage stayed the same.` — or, when `interactive_api_equivalent < plan price`: `The plan costs more than your conversations would on the API (~$X). It pays for itself only if you also value the app or other features.` |
| Link | `Compare with API-only setup ›` (opens Compare, adds the API-only row) |
| Included credits (separate money) | when `included_api_credits_usd_month > 0`: `Includes $100 of monthly API credits — separate from plan usage.` (W-14) |

`plan_already_paid` on = the headline shows both total and incremental; off = only the total, labelled `If you subscribed to <Plan>`. Selecting the plan never converts price into tokens or credits.

### 5.8 Hosting — "Where will it run?"

Setup control: a button-style field showing the current host label and `$2.04/mo` (or `$0.00 + electricity $2.04`). Clicking opens §2 section 5 (inline).

Picker copy:

- Heading `Where will it run?`
- Deck `Your agent runs <background-summary>. It needs a computer that stays on when work is due — but that doesn't necessarily mean buying hardware.`
- Radio cards (see table); each shows the monthly number on the right and a sub-line.
- `More hosting options ›` → CFG-06 local GPU rig, CFG-08 rented cloud GPU (advanced; marked `advanced`).
- Checkbox: `Include the purchase price in the monthly total` (default off) with helper `Off by default. If your Mac mini / GPU cost $899, that's about $24.97 a month spread over 36 months.`
- Electricity line: `Electricity $2.04/mo` + `15 W average at $0.1864/kWh (EIA, Oct 2026). Edit in Advanced.` (read-only in V2; editable values in V3 Advanced).
- Primary: `Use this host`

| Option | CFG | Monthly shown | Sub-line | Default |
|---|---|---|---|---|
| `Existing laptop or desktop` | CFG-01 | `$0.00 + ~$2.04 electricity` | `Not always on. Stops when it sleeps.` | when no scheduled work and power off |
| `Existing always-on computer` | CFG-02 | `electricity only · $2.04/mo` | `The measured box: 6-core desktop, 16 GB. Comfortable to 6–9 parallel workers.` | when scheduled work or power on |
| `New Mac mini / home server` | CFG-03 | `$1.09/mo electricity + $899 upfront` | `Upfront $899, shown as ~$24.97/mo if you include hardware (36-month share).` | — |
| `Cloud VPS · standard` | CFG-04 | `$24/mo` | `2 vCPU / 4 GB RAM · electricity included` | — |
| `Cloud VPS · powerful` | CFG-05 | `$48/mo` | `4–8 vCPU / 8–16 GB · band $36–$96 (8 vCPU/16 GB is the $96 tier) · browser comfortable` | — |
| `Managed agent hosting` | CFG-07 | `$19.90/mo` | `Vendors are unvetted; no SLA read. Low confidence.` | — |
| `Local GPU rig` (more) | CFG-06 | `$18.10/mo electricity + $4,500 upfront` | `133 W · needed only for local models; doesn't pay back at single-user spend.` | — |
| `Rented cloud GPU` (more) | CFG-08 | `$343/mo` | `For local-model workloads; advanced.` | — |

Warnings rendered under the host list when triggered (see §8.7): hosting > model bill (`Hosting is 84% of your monthly bill. If you already have a computer that stays on, the same agent costs an estimated $6.68/month.`); `<4 GB` VPS + browser automation; machine sleeps; payback (`$899 upfront ≈ 37 months of a $24/month VPS.`).

### 5.9 Power-mode switch

Label depends on profile:

| Condition | Label | Helper |
|---|---|---|
| `profile === "autonomous_developer"` | `I run extended autonomous work` | `Worker queues running for hours, multi-hour projects, overnight or multi-day sprints.` |
| any other profile | `Show power-user questions` | `Runtime, queues, sprints, parallel workers, separate models for autonomous work, and DeepSeek pricing windows.` |

Default off, except `power_user` (auto-on; the switch shows on). Toggling it sets `power.explicit` and `power.enabled`.

### 5.10 Primary CTA

`See monthly cost` (accent button, 44 px min height, full width on mobile). With JS: scrolls to `#your-monthly-cost` and focuses the heading. Without JS: `#your-monthly-cost`. Under it: `No account or token knowledge needed.`

---

## 6. Engine → UI mapping

### 6.1 `buildEngineConfig(effectiveState)` — the only place state meets the engine

```js
{
  profile_id,                       // omitted whenever state.activities differs from the preset (see below)
  activity_mix: [{workload_id, band, label, units_per_month, cost_mean, cost_p25, cost_p90, tokens_median}],
  model_ref: {provider, model, regime},
  hybrid: [{workloads: ["W09","W10","W11"], model: {...}}]   // only when power on and autonomousModel differs
  subscription: {plan_id, plan_already_paid, plan_workloads, premium_model}   // omitted when subscription off
  fallback: {share, model}                                    // only when fallbackShare > 0
  peak: {mode, start_utc?, duration_h?, fraction?}            // only when power on and route is DeepSeek
  reliability, cache_share_override, cache_write_share, token_multiplier   // only when advanced.enabled and touched
  hosting_id, show_ownership,
  supporting_mode, supporting_explicit                        // explicit only when advanced.enabled and supporting touched
}
```

**Profile passthrough (important for fixture parity):** when `activities` is byte-equivalent to the profile preset (no edit, intensity `typical`, no power/added rows, no scenario), the config sends `profile_id` only — exactly the M01 fixture configs. As soon as any row differs, send the resolved `activity_mix` with the **row's own anchors** (`cost_mean`, `cost_p25`, `cost_p90`, `tokens_median`, `band`) copied from `HARNESS_COST_DATASET.activities[workload_id+band]` / the profile row — `calc_reference` requires per-row anchors for banded rows (W02 medium and extended carry different means: 0.186 vs 1.0725). A row without anchors, or a banded row without its band, is a validation error, not a default.

**Hidden-input exclusion (D5):** the builder reads `state.power.*` only under `power.enabled`, `state.advanced.*` only under `advanced.enabled && touched[field]`, `state.subscription.fallbackShare` only under `power.enabled` or a plan being selected with fallback > 0 (see §7.7). Everything else is dropped. `state.activities` rows with `source === "power"` are ignored while power mode is off (the profile preset is used).

### 6.2 Control → state → engine key (complete)

| UI control | State key | Engine key / transform | Default | Evidence |
|---|---|---|---|---|
| Harness chips | `harness` | none (filter/copy only) | `both` | IN-01 |
| Profile chips | `profile` | `profile_id` (passthrough) | `personal_assistant` | IN-02 |
| Intensity segment | `intensity` | multiplies `units_per_month` of `source==="preset"` rows except W03/W04/W05 | `typical` (×1) | IN-03, D3 |
| Background select | `background` | writes W03/W04/W05 = 0 / 30 / 720 | derived | IN-03, D4 |
| Editor row frequency | `activities[i].units_per_month`, `.source="edit"`, `.edited=true` | `activity_mix[i].units_per_month` | preset | IN-04 |
| Add activity | new row `source:"add"` | `activity_mix` row | — | IN-04, §5.5.2 |
| Reset to preset | `profile` preset re-applied | `profile_id` passthrough again | — | — |
| Route row | `route` | `model_ref` (+ `hybrid` if autonomous model set) | deepseek/deepseek-flash/off_peak | IN-14, IN-15 |
| Plan select | `subscription.planId` | `subscription.plan_id` | none | IN-16 |
| "I pay for this now" | `subscription.alreadyPaid` | `subscription.plan_already_paid` | true | IN-16 |
| Subscription switch | `subscription.enabled` | presence of `subscription` | off | IN-16 |
| Host radio | `hosting.id`, `hosting.touched=true` | `hosting_id` | CFG-02 / CFG-01 auto | IN-18 |
| Hardware share opt-in | `hosting.ownershipOptIn` | `show_ownership` | false | IN-18 |
| Electricity override (adv) | `hosting.electricityOverrideUsd` / `wattsOverride` + `hosting.kwhRate` | `electricity_usd` (or computed from watts) | CFG typical | IN-19 |
| Supporting mode (V2 = free tier; V3 explicit/list) | `supporting.mode`, `.volumes`, `.includeFreeAllowances` | `supporting_mode`, `supporting_explicit` | `default_free_tier` | IN-20/21 |
| Power switch | `power.enabled`, `.explicit` | gate only | off (auto for power_user) | PROMPT §7 |
| Queue hours / days / fill | `power.queue.*` | replaces/creates W09 `units_per_month` | derived from profile W09 | IN-10, IN-13 |
| Project frequency | `power.projects.frequency` | replaces/creates W10 | derived from profile W10 | IN-12 |
| Sprint size / kind / duration / frequency | `power.sprint.*` | replaces/creates W09 (task) · W10 (project) · W11 (sprint) | derived from profile W11 | IN-12 |
| Workers | `power.workers` | none (capacity/copy + W12 flag only) | profile-derived | IN-11 |
| Autonomous model | `power.autonomousModel` | `hybrid[{workloads:[W09,W10,W11], model}]` | same as route | §7.5 |
| Price window | `power.priceWindow`, `power.schedule` | `peak.mode` and/or `model_ref.regime` | `off_peak` | IN-22 |
| Fallback share / model | `subscription.fallbackShare`, `.fallbackModel` | `fallback{share, model}` | 0 | IN-16, §7.7 |
| Busy month | `view.scenario="busy"` | all `activity_mix` units × 2.2 | typical | IN-13, D11 |
| Reliability (adv) | `advanced.reliability` | `reliability` | `off` | IN-09 |
| Cache share (adv) | `advanced.cacheShareOverride` | `cache_share_override` | null | IN-06 |
| Cache write share (adv) | `advanced.cacheWriteShare` | `cache_write_share` | 0 | IN-07 |
| Token multiplier (adv) | `advanced.tokenMultiplier` | `token_multiplier` | 1.0 | IN-08 |
| All results | — | `calculate(config)` output, unchanged | — | Appendix A |

**No number is computed in the UI layer.** Picker row prices, block totals, what-if previews, comparison cards, cost lines, ranges, the scheduled-work line and the busy-month figures are all produced by calling `calculate()` with a modified config. Formatters and labels are pure string helpers.

### 6.3 Derived values the UI layer owns (not engine)

| Derived thing | Source | Rule |
|---|---|---|
| Capacity verdict + warnings | `flags[]`, `rate_limits_quotas.json`, W-01…W-15 rule table | §8.6, §8.7; vocabulary fixed; never "likely sufficient" when limits are unpublished |
| Suitability | `capability_suitability.matrix[option_id][workload_id]`, `models.json.suitability_option_id` | per dominant workload (top 2 by expected subtotal; top 3 in power mode), five-class label + confidence + binding layer; no aggregation into a score |
| Dominant workloads | `workload_id → C-category` map: C01←W01,W02 · C02←W03,W04,W06 · C03←W04,W05 · C04←W05 · C05←W06 · C06←W07 · C07←W08 · C08←W09,W10 · C09←W11 · C10←W12,W13 · C11←none | pick by expected subtotal share |
| Infrastructure card | `hardware_hosting` row, `parallel_worker_capacity`, `economics`, `profile_recommendations` | §8.5 |
| Confidence label | weakest material input | profile projections = medium; non-DeepSeek = HYPOTHETICAL tag; plan coverage = UNVERIFIED |
| Labels | engine `evidence_labels`, `flags[]` | every headline carries low/expected/high + label + check date |
| Not modelled | static list + "long-context cliff" only when the selected category crosses one | §8.8 |
| Peak share (custom schedule) | `harness-cost-deepseek.js` → `getCoverage` from `deepseek-pricing.js` | §6.6; bundle `q` used where a rule exists, with a parity test |
| Formatting | — | §8.9 |

### 6.4 Derived defaults

1. **Hosting auto rule:** `hostingId = (mixHasScheduledWork || power.enabled) ? "CFG-02" : "CFG-01"` while `hosting.touched === false`. `mixHasScheduledWork` = any of W03/W04/W05 with units > 0. F01 (casual, CFG-01) and F02 (personal, CFG-02) fall out of this.
2. **Background label:** from the profile preset (casual `ask`; personal/creator/developer `daily`; power `frequent`); `custom` keeps the last level.
3. **Power defaults from profile (untouched):** queue bucket/hour count from the preset W09 (dev 60 → ~2.8 h → `1_3`; power 189 → ~8.7 h → `6_12`); projects from preset W10 (dev 2 → `couple`; power 7.3 → `custom 7.3`); sprint frequency from preset W11 (dev 0.5 → `rarely`; power 1.3 → `once_or_twice`; others 0 → `never` until enabled); workers from profile (`1_2` for casual/personal/creator, `3_4` for developer, `5_9` for power); price window `off_peak`; autonomous model = same as route.
4. **Intensity label in the editor header** shows `Typical`/`Light`/`Heavy` and, if any row is edited/added, `+ edited rows`.

### 6.5 New modeling tables (M04: put these in `harness-cost-data.js`; every value labelled ASSUMPTION)

**6.5.1 Queue → small coding tasks (W09).** *No $/hour. Runtime resolves to a count of task units the user can see and edit.*

| Bucket key | Label | Active hours/day |
|---|---|---:|
| `lt1` | `Less than an hour` | 0.5 |
| `1_3` | `One to three hours` | 2 |
| `3_6` | `Three to six hours` | 4.5 |
| `6_12` | `Six to twelve hours` | 9 |
| `most` | `Most of the day` | 16 |
| `continuous` | `Essentially continuously` | 24 |

`W09_units_per_month = round1(hours × daysPerWeek × 4.33 × fill)` where `fill = 1.0` for `usually` ("workers usually have another task ready") and `0.5` for `sometimes` ("the queue runs dry between tasks"). Basis: one small task (card) per active hour; calibrated to the measured presets — developer 60 cards/mo ≈ 2.8 h/day × 5 days, power user 189/mo ≈ 8.7 h/day × 5 days. UI copy beside the control: `Your queue hours resolve to about <N> small tasks a month (1 task per working hour, 4.33 weeks a month). This is an assumption — edit the count in the activity editor.` When the profile preset already has W09, show `Replaces the profile's <M> small tasks a month with <N> from your queue hours.`

**6.5.2 Multi-hour projects (W10).** Frequency select: `never` 0 · `monthly` 1 · `couple` 2 (`A couple of times a month`) · `weekly` 4.3 · `several` 10 · `custom`. Unit = one board of 10–24 tasks with retries included. Copy: `One unit is a whole project board: 10–24 tasks, including retries. Don't also count its tasks as small tasks.`

**6.5.3 Long-running sprints (W11, or W10/W09 by size).** *Elapsed hours shape scheduling and capacity, never a price.*

| Control | Options | Effect |
|---|---|---|
| `What kind of work?` | `Coding and engineering` (default) · `Deep research` · `Multi-step implementation` · `Testing and validation` · `Documentation` · `Mixed workloads` | Copy + evidence label only. Coding, multi-step implementation, testing/validation = measured engineering board anchor (W11). Deep research, documentation, mixed = `proxy` (same board price, lower confidence, reason shown). |
| `How big is a typical run?` | `A single task or small job` (`task`) · `A multi-hour project` (`project`) · `Major project / large sprint` (`sprint`, default) | Selects the unit: `task` = W09 ×1 card · `project` = W10 ×1 board · `sprint` = W11 ×1 board |
| `How long does it tend to run?` | `Under 1 hour` 0.5 · `1–3 hours` 3 · `3–6 hours` 6 · `6–12 hours` 12 · `12–24 hours` 24 · `24–48 hours` 36 (default) · `2–3 days` 72 · `Custom…` (1–336 h) | Feeds the schedule builder default and capacity copy. **Not a price multiplier.** |
| `How often do you do this?` | `Never` 0 · `Rarely` 0.5 · `Once or twice a month` 1.3 (default) · `About once a week` 4.3 · `Several times a week` 10 · `Custom…` | Multiplies the unit: `units_per_month = frequency × 1` |

Model pay block: `Estimated model cost per sprint` / `$3.24` / `$2.57–$4.47 range` then `<freq> a month → $4.21/month at this frequency` (`per-run × frequency`). Example callout (measured, scope-stated): `Real example: one 26-hour autonomous coding sprint showed $7.59 on the API dashboard. The account-level reconciliation of the same window was $7.08 and the Hermes-linked worker share was $5.24 — the number depends on scope. A larger or harder job can cost considerably more than the typical estimate.` Footnote: `Off-peak baseline from the measured engineering board (4 sprints observed; low confidence). Other work kinds use it as a proxy. Elapsed hours shape scheduling and capacity, not a universal hourly price.`

**6.5.4 Parallel workers.** Buckets `1–2` · `3–4` · `5–9` · `10+`. Copy under the control (mockup 8638): `Parallel workers affect capacity and how much can get done. They do not automatically multiply the project bill.` Usage: Capacity verdict, RAM/disk advice (`a 2018 desktop ran a peak of 18 concurrent workers; RAM and disk were the limits, not a GPU`), rate-limit pressure warning, hosting recommendation (CFG-05 `6–12 sessions`, CFG-04 `1–3`). **No cost row, no multiplier.** W12 exists in the engine for a future "busy parallel days" control and is not used in v1.0.

**6.5.5 Frequency bands** — §5.5.1 table (single copy in `HARNESS_FREQUENCY_BANDS`).

**6.6 DeepSeek pricing windows (V3, DeepSeek routes only).**

`power.priceWindow` selects:

| Option | Label | Sub-line | Engine config | Verified output (power-user mix, CFG-02) |
|---|---|---|---|---|
| `off_peak` | `Off-peak reference` | `Useful for comparing prices; only attainable if all work fits cheap hours.` | `model_ref.regime="off_peak"`, `peak.mode="off_peak"` | $60.05 model / $62.09 total |
| `mixed_uniform` | `Mixed schedule` | `Jobs run throughout the week, including some surge hours.` | `model_ref.regime="off_peak"`, `peak={mode:"uniform_week"}` (q = 0.20833) | $72.56 model / $74.60 total |
| `peak` | `Peak reference` | `Upper reference if all work lands in expensive windows.` | `model_ref.regime="peak"`, `peak.mode="off_peak"` | $120.09 model / $122.13 total |
| `schedule` | `Custom schedule` | `Pick when a long run starts and how long it lasts.` | `model_ref.regime="off_peak"`, `peak={mode:"schedule", start_utc, duration_h}` | 26 h from noon Thursday (America/Los_Angeles) → q = 0.2692 → ×1.2692 |

- The three reference rows display **their own live price for the current workload** (not hardcoded), with the header `Estimated monthly model spend for the same <power-user> workload`.
- **Custom schedule builder:** `Starts` (weekday select Mon–Sun + time select in 30-minute steps) · `Time zone` (select; default browser IANA zone, fallback `UTC`; shown because the peak rule is UTC) · `Lasts` (hours, 1–336, prefilled from the sprint duration). Conversion is done by `harness-cost-deepseek.js` (`scheduleFrom({weekday, time, timeZone, referenceMs}) → {startUtc, durationH, peakShare, basis}`) using `deepseek-pricing.js` (`getCoverage`). `referenceMs` is the start of the next occurrence of that weekday in the user's zone (passed in explicitly; the engine stays pure). Output line: `Thu 12:00 → Fri 14:00 (26 h): off-peak 19 h, peak 7 h → 1.27× price multiplier, only if token use is spread evenly across the run.`
- **Illustrative strip** (mockup 8634): CSS segments `Off-peak · 19h` / `Peak · 7h` over `Thu 12pm → Fri 2pm`, `role="img"` + aria-label sentence; text row supplies the same data.
- Link: `Open the DeepSeek usage-window planner ›` → `/tools/deepseek-usage-windows/` (`data-resource="deepseek_windows_planner"`).
- Footnote: `Your actual bill depends on the model calls that happen during each window, not just how many hours the harness is online.`
- Non-DeepSeek route: the whole section is replaced by one line — `Time-of-day pricing applies to DeepSeek routes only. <Model> is priced the same all day.` — and no `peak` key is sent (never emit a schedule for a non-DeepSeek route).
- DeepSeek peak row selected in the picker ⇒ `priceWindow` shows `Peak reference`; choosing any other window switches the route row back to the off-peak row (one source of truth, §3).
- Where a bundle time rule already carries `q`, use it and assert the adapter agrees within tolerance (BLOG-ARCHITECTURE §4.4; fixtures T16/T17, W11 26 h → $4.11, 8 h 06:00Z → $4.86).

**6.7 Subscription capacity + fallback share.**

- **Fallback** (power mode on, or plan active): `If the plan hits its limit, what share of work falls back to the API?` options `Nothing — it pauses and resumes` (0, default) · `About 1%` · `About 5%` · `About 10%` · `Custom…` (0–100%). Fallback model: default = the plan provider's premium API route (OpenAI → GPT-6.2 Sol; Anthropic → Claude Sonnet 5.6; Google → its flagship API row; Z.ai → GLM; Nous/Ollama → their API row if priced, else disabled with `No published API fallback price`). Copy: `A small fallback share is expensive: 5% of tokens on a 20× priced model nearly doubles an autonomous engineering bill.` Engine config `fallback{share, model}`; flags `fallback_blend`. Verified: developer + 5% Sonnet = $23.79 (+104.5%); 1% $14.06; 10% $35.95; 100% $254.78 (ceiling sentence shown when share = 0: `If every token fell back to GPT-6.2 Sol, this workload would cost about $255/month.`).
- **Interruption verdict** (Capacity card): derived from the plan's window shape + the longest run (`power.sprint.durationHours` when power on) — e.g. `May pause between usage windows` with sentence `Usage comes in 5-hour and weekly windows; a 36-hour run will likely be interrupted and should pause and resume, or fall back to an API key.` Only vocabulary from §8.5 is allowed.
- Plan copy and the allowance caveat are mandatory on every screen where the plan appears (D10).

**6.8 Advanced settings (V3 only, `<details>` "Advanced assumptions").**

Collapsed; every field has its own reset and shows `changed` when touched. Nothing in this group affects the config unless `advanced.enabled` and the individual field is touched.

| Group | Field | Default | Copy / guardrail |
|---|---|---|---|
| Work | `Retry and validation overhead` | `Off` (also `Add 15% to engineering work (W09–W11)`) | `Measured failed attempts and retries add about 15% to engineering work; profile totals already include retries inside projects.` |
| Model | `Cache-hit rate` | measured (90–98.7% per workload) | slider 90–99% with live `+X%` reading; note `98.28% → 95% on coding tasks costs +117%` |
| Model | `Cache-write share` | 0 | `Only some providers charge for writing to cache; 0 is a lower bound.` |
| Model | `Token multiplier` | 1.0 (0.5–2.0) | `Same task, different token use. Shown as ±50% sensitivity, not a point.` |
| Hosting | `Electricity` | CFG typical; watts + `$0.1864/kWh` | formula `watts / 1000 × 24 × 30.4 × rate` shown under the value; editable watts or direct $/month |
| Hosting | `Include hardware in the monthly total` | off | duplicates the hosting picker checkbox |
| Supporting | `Search & tool usage` | profile volumes, free allowances applied | volumes: search calls, page extracts, images, cloud browser hours, embedding tokens; toggle `Charge from the first call (list price)`; warnings at 1,000-search boundary and >25% of the bill |
| Work | `Busy parallel days` | off | not costed in v1.0 — helper text only (`W12 exists in the data; we don't add a cost line for busy days because days and tasks overlap`) |

### 6.9 Validation (GAP-02) — `validateInputs(input)` before every `calculate()`

Reject (with `{field, code, message}` and an inline error, keeping the last valid results on screen):

| Rule | Code | Message |
|---|---|---|
| Non-finite (`NaN`, `Infinity`, null, undefined) or negative `units_per_month` | `invalid_units` | `Enter a number between 0 and 10,000.` |
| `units_per_month` > 10,000 | `units_too_large` | `That's more than 10,000 a month — check for an extra zero.` |
| Unknown `workload_id` / `band` / `profile_id` / `model` / `regime` / `hosting_id` / `plan_id` | `unknown_id` | never `$0`; refuse and fall back to the default with a notice (`We don't have a price for that route, so we didn't estimate it.`) |
| Missing price row for a selected model/regime | `missing_price` | row disabled in picker; URL → notice + default; never silent zero |
| `cache_share` outside 0.90–0.99, `token_multiplier` outside 0.5–2.0, `cache_write_share` outside 0–1, `fallback.share` outside 0–1 | `out_of_range` | `Enter a value between X and Y.` |
| Plan with `monthly_price_usd: null` (qwen) | `unpriced_plan` | hidden from the picker; never $0 |
| `schedule.start_utc` unparseable / `duration_h` ≤ 0 or > 336 | `invalid_schedule` | `Choose a start time and a duration between 1 and 336 hours.` |
| Prohibited route in the URL | `route_prohibited` | `That route isn't supported by the provider and is against its terms, so we don't price it. Use the API key route.` → default route |
| At-risk/pilot route | allowed | amber badge + W-10 |
| Zero work with no fixed costs | allowed | `$0.00` is correct (F14/T36) |
| Local model with no hosting | allowed | `$0.00 API` + `local_model_api_zero` flag + `You'll still pay for hardware and electricity — add a computer below.` |

`validateInputs` returns `{ok, errors[]}`; `calculate` throws on invalid input; the page never renders `NaN`, `undefined`, `—` or `$0` in place of an unknown price.

### 6.10 Notes for the engine port (M04)

1. Port `calc_reference.calculate()` behaviour unchanged; pin all 37 R14 cases + M01-F01…F15 (BLOG-ARCHITECTURE §4.5).
2. `HARNESS_COST_DATASET.activities` must carry **per-(workload, band) anchors** (mean/p25/p90/median/tokens) — for W02 that means separate `medium` (mean 0.186) and `extended` (mean 1.0725) entries — and per-profile row anchors verbatim from `usage_profiles.json` (power user's two W02 rows use the extended anchor, band null).
3. `peak_schedule_ignored` flag: emit only when **no** row in the mix uses a DeepSeek off-peak price (a hybrid with DeepSeek autonomous rows *did* get the multiplier; the reference engine currently flags per non-DeepSeek row). Warning copy: `Time-of-day pricing applies to DeepSeek rows only; your <provider> rows are priced flat.`
4. Supporting extension (GAP-03/GAP-04): data-driven unit prices from `supporting_service_costs.rows`, explicit volumes with an allowance toggle, and a `list_price` mode; keep T28–T30 pinned.
5. `validateInputs` as in §6.9; never mutate the caller's state object.
6. Purity: `harness-cost-engine.js` contains no `Date.now(`, `new Date(`, `Math.random(`; two identical calls are deep-equal (BLOG-ARCHITECTURE §4.5.3).
7. `harness-cost-deepseek.js` is the only importer of `deepseek-pricing.js`; do not import `deepseek-usage-windows-ui.js`.
8. Electricity formula (`watts/1000 × 24 × 30.4 × rate`) as an engine/UI helper; CFG typical values must reproduce T24–T27 unchanged (GAP-15).

---

## 7. V3 conditional power mode

### 7.1 Triggers (`powerEnabled(state)` — pure)

`power.enabled` is **true** when any of:
1. `profile === "power_user"` (automatic; the switch shows on and reads `Power-user questions are on for this preset`);
2. `power.explicit === true` (the user flipped the switch for any profile, including `autonomous_developer`);
3. `profile === "custom"` and the activity mix contains W10 > 0 or W11 > 0.

It is **false** otherwise (casual, personal assistant, creator/researcher, autonomous developer with the switch off). The sections in §2 #9–#13 render only when true (not hidden with CSS — omitted from the render and removed from the engine config).

### 7.2 Switching simple ↔ detailed without starting over

- Flipping the switch does not change `profile`, `activities`, `route`, `hosting`, `subscription`.
- Entering V3 for the first time populates untouched `power.*` values from the current profile (§6.4.3). It does **not** rewrite `activities` until the user changes a V3 control (`touched`).
- Leaving V3 keeps every `power.*` value and `touched` flag in `state`; the six V3 sections disappear; the config builder stops reading `state.power`. Rows with `source === "power"` are parked (not in the V2 mix, not in the editor list unless power mode is on — the editor shows them with a `power-user` tag and a note `Only counted while power-user questions are on`).
- Re-entering restores the values exactly. A banner in V3 states it: `Your power-user answers are saved. Turn this off and they stop counting toward the total.`
- The V2 total with hidden V3 edits is identical to the same V2 state without V3 edits — **hard test** (§10 M08-E15).

### 7.3 Section 9 — "Power-user setup: continuous work"

Deck: `Most agent bills get big in the middle of long autonomous work — not while the harness sits idle. Answer these the way you actually run.`

**a. Queue — "How much of a typical day is your harness actively working?"**

Helper: `An agent that's online all day doesn't necessarily use AI all day. This is time workers are actually churning through a queue.`
Controls: hours bucket (paragraph §6.5.1 labels) · `Days a week` (`1`–`7`, default 5) · `Does the queue run dry between tasks?` (`Usually — a backlog waits most of the time` fill 1.0 · `Sometimes — it waits for me` fill 0.5).
Resolved line: `≈ 130 small tasks a month (about 6 a day on working days). Replaces the profile's 60.` (both numbers shown; the resolved count is editable in the activity editor).

**b. Multi-hour projects — "How often do you start a substantial multi-hour project?"** (§6.5.2). Helper: `One unit is a project board of 10–24 tasks. A rule of thumb: a half-day to two days of agent work.`

**c. Sprints — "Long-running autonomous sprints"** (§6.5.3), with the pay block, the measured example callout and the footnote. Controls: `What kind of work?` · `How big is a typical run?` · `How long does it tend to run?` · `How often do you do this?` · (workers moved to the capacity section).

**d. Workers — "How many workers run at once on busy days?"** (§6.5.4).

**e. Separate models for ordinary vs autonomous work** (optional, default off): a checkbox `Use a different model for autonomous work` → exposes a route select of the curated API rows (same rows as the V2 picker, plans excluded) with live model-only prices for W09–W11 at the current mix. Copy: `Conversations and background work stay on <route>. Tasks, projects and sprints run on <autonomous> — a common split is a stronger model for conversations and DeepSeek for high-volume engineering work.` Breakdown rows show their route. If the models differ, both get their own tags (`HYPOTHETICAL` on any non-DeepSeek figure).

### 7.4 Section 10 — "When will your workers run?" (§6.6)

Shown for DeepSeek routes; otherwise the one-line note. Selecting a window updates the whole result (not just a preview) and writes `priceWindow` to state/URL.

### 7.5 Section 11 — "What a busy month looks like"

Two radio cards:
1. `Typical power-user pace` — `$62/mo` · `90-day activity mix used for this estimate.` (current results)
2. `Busy month` — `$134/mo` · `Illustrative 2.2× activity mix; fixed electricity unchanged.`

Caption: `Busy-month estimate range: $76–$240/month at off-peak rates.` (live from the engine at the busy config). Selecting the busy card sets `view.scenario = "busy"`: the headline card, cost lines, breakdown and comparisons switch to the busy scenario, and a chip appears next to the results heading: `Busy month · 2.2× typical activity · illustrative` with `Back to typical` (also sets `scenario = "typical"`). The setup values do not change.

Below: `How this compares to my usage` — two-cell stat block: `90-day average ~$49/mo` · `December run-rate ~$131/mo`; caption `Local model ledgers · excluding subscription and extras`; explanation `Reconstructed $146.16 over 90 days; $100.83 in the first 23 December days. The recent pace is higher than the historical average.` (MEASURED usage valued at list prices — label `MEASURED usage · ESTIMATE at list prices`.) Then the standing line: `Want to run continuously through peak and off-peak? The same typical activity mix is about $74.60/month including electricity under a uniform weekly pricing assumption.` (computed live, not typed).

Link: `Edit workload & timing ›` (opens §9, §10).
Link: `Edit the activity-level mix ›` (opens the editor).

### 7.6 Section 12 — "Compare model routes" (V3)

Deck: `<Harness label> · Power user · same workload and <host>. Costs include estimated electricity.`

Rows (deterministic, all computed by the engine on the identical workload and hosting):
1. `DeepSeek Flash · API` — current window; sub-line `Off-peak reference. Long jobs may cross surge windows.` (or the selected window's sub-line)
2. `DeepSeek · mixed hours` — `Uniform weekly peak/off-peak exposure.` (only when the route is DeepSeek; omitted when window = mixed)
3. Cheapest other flash route with an `Adequate`/`Well suited` cell for the dominant autonomous workload — default `GPT-6 Luna · API`; sub-line `Routine work may fit; complex autonomous tasks need testing.`
4. `ChatGPT Pro + DeepSeek` (or the user's selected plan if a plan is active; else the highest ChatGPT plan that exists in the data) — `If plan covers conversations; autonomous work remains on API.` (labelled `Conditional estimate`; uses `plan_workloads = [W01, W02]`)
5. `GPT-6.2 Sol · API` — `Hypothetical constant-token repricing; not a performance comparison.`

Footnote: `Estimates from the research's dated rates and token shapes. Subscription coverage is unverified; actual model usage, retries and quality can differ.` Purple callout: `For long autonomous work, rate limits and completion quality matter as much as price. An inexpensive attempt that fails can cost more than a successful premium attempt.` No row is marked "best". Empty states: if only one route is available (e.g. local model), show one card plus the sentence `We only have one priced route for this setup.`

### 7.7 Section 13 — "Will it keep running for hours?"

Deck: `A harness running multi-hour jobs and parallel workers has different requirements from a chatbot.`
Blocks:
1. **Workers summary** — the same bucket control (§6.5.4) shown compactly for continuity, with the "not a per-worker multiplier" callout.
2. **Provider and plan limits** — `DeepSeek API` + the current route's Capacity facts (named published limits, unknown limits stated as unknown); `Subscription routes` — the plan's windows and exhaustion behaviour, with the interruption sentence for the longest run and the fallback sentence with a dollar figure.
3. **Where should it run?** — hosting radio cards filtered to the V3 set: `Existing dedicated computer` (CFG-02, `16 GB RAM minimum reference; enough free SSD space`) · `Upgrade existing machine` (`32 GB RAM + 1 TB SSD recommended; hardware upfront` — CFG-02 + ownership opt-in labelled `hardware upgrade`) · `Larger cloud VPS` (`$48/mo` typical; the `$96` 8 vCPU/16 GB tier shown as its own card labelled `Larger cloud VPS · 8 vCPU / 16 GB`) · `Small cloud VPS` · `Managed hosting`. (CONFLICT-03: never present $96 as the only VPS price; exactly these cards, in this order, with CFG-05 typical $48 and the $96 tier explicitly labelled.)
4. Measured-setup callout: `My measured setup: a 2018 desktop handled a peak of 18 concurrent Hermes workers. Storage and RAM were the constraints, not a GPU.` Then footnote: `GPU hardware is unnecessary for remote API models. Costs and recommendations are based on the research snapshot, not a hardware benchmark.`
5. Link: `Edit hosting and supporting costs ›`.

---

## 8. Results, comparisons, warnings, limitations

### 8.1 Result anatomy (`#your-monthly-cost`)

1. **H2** `Your monthly cost` (+ scenario chip when busy).
2. **Summary line:** `<Harness> · <Profile> · <Intensity> pace` newline `<Route> · <window> · <host>` — e.g. `OpenClaw & Hermes · Power user · Typical pace` / `DeepSeek Flash · off-peak reference · existing PC`; default: `OpenClaw & Hermes · Personal assistant · Typical use` / `DeepSeek Flash (off-peak) · Existing computer`.
3. **Headline card** (`--color-bg-secondary`, 1 px border, 6 px radius):
   - eyebrow `Typical monthly total · estimate`
   - `$6.68` (`/ month`) — heading font, tabular numerals, largest text on the page
   - `$3.79 – $11.36 estimated range`
   - context line `<Profile> · <Route> · <ESTIMATE>` and label chips: `ESTIMATE` · `prices checked 24 Dec 2026` · `What does this mean?` disclosure (ESTIMATE / MEASURED / HYPOTHETICAL in two sentences each).
4. **Explanation line:** `Calculated from measured activity costs and assumed frequencies; not a guaranteed bill.`
5. **Cost lines** (with a thin share bar above; text carries the data):
   - `Model (API)` `$4.64`
   - `Supporting services (search & tools)` — `$0.00` with caption `free tiers` (or the paid caption when > 0)
   - `Hosting` `$0.00`
   - `Electricity` `$2.04`
   - `Total monthly cost of ownership` `$6.68` and the always-present sub-line `LLM only: $4.64`
   - optional `Hardware ($899 ÷ 36 mo)` `+$24.97` only when ownership opt-in is on
   - plan case: `Total operating cost` + `Extra on top of plan` side by side (§5.7)
6. **Your typical usage** box: one generated sentence (`Quick questions most days, weekly problem-solving, occasional long requests and daily background work.`) + link `Edit usage ›`.
7. **"Is this setup a good fit?"** → four dimension cards, fixed order.
8. Links: `Compare configurations ›` · `Copy scenario link` (copies URL, toast `Link copied`, event).
9. **Provenance footer:** `Prices checked Dec 24, 2026 · Cost assumptions` (anchor to §6.9 detail) + `Dataset R14-bundle-1.0.0 · deepseek windows 2026.12.16 · Not affiliated with Nous Research or OpenClaw.`

### 8.2 Four dimension cards — rules

Order fixed: **COST → CAPACITY → CAPABILITY → INFRASTRUCTURE**. Each card: uppercase eyebrow, one bold verdict sentence, one supporting sentence, chevron; expands to detail. Colour is never the only signal (word + icon). Max one danger, two warnings, then `N more`.

| Card | Collapsed example (default PA + CFG-02) | Expanded content |
|---|---|---|
| COST | `Model costs under $5/month` · `Electricity is about a third of the total.` | The cost lines; top levers with live shares (frequency, cache share, fallback, window); what is excluded |
| CAPACITY | `Concurrency likely sufficient` · `Other rate limits are not published.` | Named published constraints; window shape; exhaustion behaviour; fallback cost sentence; source + check date |
| CAPABILITY | `Well suited to everyday tasks` · `Medium confidence · harder work may need a stronger model.` | Per dominant workload: five-class label, confidence, rationale, binding layer (`model` / `provider_access` / `capacity` / `framework`); for `Insufficient evidence`: `Not validated for this work — test it on 10 of your own tasks before relying on it.` |
| INFRASTRUCTURE | `You probably don't need new hardware` · `Keep your computer on for scheduled tasks.` | Specs, browser headroom, upfront/amortised, payback vs the user's spend, upgrade path (`more RAM before more CPU; a GPU is irrelevant for API models`), disk note (43 GB state in 6–9 months) |

Verdict vocabularies are closed sets:
- **Capacity:** `Likely sufficient` · `May pause between usage windows` · `Parallel workers may hit concurrency limits` · `Limits not published by the provider` · `Not a durable contract` · `Not supported — not priced`.
- **Capability:** `Well suited` · `Adequate` · `Suitable with limitations` · `Not recommended` · `Insufficient evidence`.

Card sentences are generated from thresholds, never hand-written per screenshot:
- Cost: `Model costs under $5/month` (< $10), `Model costs about $X/month` (other), `Electricity is about a third of the total` when electricity/total ∈ [0.25, 0.45], `Hosting is X% of your monthly bill` when hosting > 0.
- Capacity: first matching rule from W-01…W-15 for the selected route/plan/workload; unknown limits → `Limits not published by the provider`.
- Capability: label + confidence + `harder work may need a stronger model` when the top workload's cell is `Adequate`; `binding limit: <layer>` when `constraint_layer !== "none"`.
- Infrastructure: `You probably don't need new hardware` when hosting ∈ {CFG-01, CFG-02}; else the payback sentence; scheduled-work line when W03/W04/W05 > 0.

### 8.3 Breakdown — "What's eating your bill?" (V2)

- Summary sentence naming the top driver: `Your occasional in-depth requests cost more than your everyday briefings, checks and quick questions.` (template: top row by expected cost; `Your top activity, <label> (<share>%), is <comparative>.`)
- Stat card: `Model cost · estimate` `$4.64 /mo` + `$1.75–$9.32 estimated range`.
- Rows ordered by expected cost. Row: `<label>` · right `$2.15` · sub-line `Twice a month · 46% of model bill` · share bar (proportional, text carries info).
- First row expanded by default with the frequency select inline (`How often?`, same band select) and `$1.07 typical per in-depth request.`
- **V3 grouping** (power mode on, mockup 8636): group rows into `Autonomous work` (sub-rows `Standalone worker tasks` / `Multi-hour projects` / `Overnight / multi-day sprints` + `Adjust autonomous work ›`) · `Strategic conversations` · `Scheduled work & memory` · `Research & editorial work`. Group = sum of its rows; shares of the model bill. Caption: `Grouped estimates rounded independently. Includes retries within measured project costs; no separate worker multiplier.`
- Footnote: `Shares and amounts rounded independently. Costs vary by request.` (or grouped caption above).
- `Show exact workload assumptions ›` → §5.5.3 table, plus the assumptions block (§8.8).

### 8.4 What-if lines

Deterministic previews computed by the engine on a modified copy of the current config (never typed). Candidate list, evaluated in order, keep the first two available plus one contextual:

| Key | Trigger | Preview copy (computed) | Apply |
|---|---|---|---|
| `double_autonomous` | W09+W10+W11 subtotal > 0 | `Double just your autonomous workload. The estimated model bill rises from $60.05 to about $93.43, before any changes to other work or timing.` | multiplies W09/W10/W11 units ×2 (editable) |
| `autonomous_offpeak` | autonomous rows exist and ordinary route ≠ DeepSeek off-peak | `Run autonomous work on DeepSeek V4.1 Flash off-peak: $X → $Y a month.` | sets `autonomousModel` = DeepSeek off-peak |
| `all_offpeak` | route is DeepSeek and `priceWindow !== "off_peak"` | `Move every job to DeepSeek off-peak hours: $X → $Y a month.` | sets `priceWindow = "off_peak"` |
| `cheaper_host` | host ∉ {CFG-01, CFG-02} | `Move from <host> to the computer you already have: $X → $Y a month.` | sets host CFG-02 |
| `all_offpeak_continuous` | power mode on and window = off_peak | `If your workers ran through peak and off-peak all week, this mix is about $74.60/month including electricity (uniform weekly pricing assumption).` | sets `priceWindow = "mixed_uniform"` |
| `cheaper_model` | any non-DeepSeek, non-local route | `Run the same work on DeepSeek V4.1 Flash off-peak: $X → $Y a month (same tokens held constant).` | sets route |

Copy for `cheaper_model` must carry `(same tokens held constant)` — it is a price comparison, not a benchmark. Applying a what-if never resets other state; a toast says `Applied · Undo` (one level).

### 8.5 Compare configurations (V2, mockup 8628)

Deck: `Your <profile>, with typical usage and the same computer. Only the way you pay for the model changes.` (adapts when hosting differs.)

Cards, top to bottom (all computed on the same workload/host, all include electricity):
1. **Current setup** — marked `Current setup`; title `<Route> · API`; cost + range; `Estimate · <window>`; four one-line rows (Cost / Capacity / Capability / Infrastructure).
2. **Subscription comparison** (when a plan is selected or one pays for itself for this profile): `ChatGPT Plus + DeepSeek` — `Conditional estimate · if plan covers chats`; `$23.42/mo` `$22.21–$25.36`; Cost row `$3.42 extra if already paid`; Capacity `Plan limits may pause conversations`; Capability `Premium conversation model`; Infrastructure `Existing computer`.
3. **Premium repricing** (2 rows): `GPT-6.2 Sol · API` and `Claude Sonnet 5.6 · API` — `Hypothetical · same token usage`; `$91/mo` `$37–$179`; Cost `About $84 more than DeepSeek`; Capacity `Depends on API tier limits`; Capability `Well suited; premium reasoning`; Infrastructure `Existing computer`.
4. Purple callout: `Price isn't the whole story. A stronger model may finish complex work with fewer attempts. The best route depends on the task.`
5. Footnote: `Estimates use dated list prices; actual token usage may differ. Premium comparison excludes additional cache-write fees. Checked Dec 24, 2026.`

Rules: no ordering by "best" (order is current → subscription → premium, never sorted by cost into a winner); no badges other than `Current setup`; max 4 cards on mobile; any row whose underlying config is invalid is omitted rather than shown at $0.

### 8.6 Warnings — inventory and placement

Warnings are data-driven (rule table in `harness-cost-data.js`, transcribed from Sprint 08 Provider doc Part 3 §3 / Product-Spec §6.4 — GAP-10) and rendered under the dimension they belong to, plus inline where the control lives.

| Rule | Where | Copy |
|---|---|---|
| W-01 | Capacity | `This plan doesn't publish how many tokens or requests it includes. The fixed price is real; capacity isn't comparable to an API rate card.` |
| W-02 | Capacity | `May hit limits during long sessions: usage comes in 5-hour and weekly windows; work pauses until the window resets.` |
| W-03 | Capacity | `Background work may need to pause between usage windows, or fall back to an API key.` |
| W-04 | Capacity | `Parallel workers may hit rate or concurrency limits: DeepSeek publishes 2,500 concurrent requests for Flash.` |
| W-05 | Cost | `Spend stops at HTTP 429 once the API tier cap is reached; raise the cap or wait for the month to reset.` |
| W-06 | Capacity | `Cache accounting differs by provider: Anthropic cache reads don't count toward the input rate limit; OpenAI and xAI cached tokens still do; DeepSeek has no per-minute token limit.` |
| W-07 | Cost + Capacity | `If the plan runs out: usage credits are billed at standard API rates — about $X/month for this workload on a premium model, $Y on DeepSeek.` |
| W-08 | Cost | `Above 272k input tokens OpenAI re-prices the whole request (2×). A long coding context can cross that.` |
| W-09 | Cost | `DeepSeek peak hours are Mon–Fri 01:00–04:00 and 06:00–10:00 UTC (2×). Moving flexible jobs off-peak saves up to half of that job's bill.` |
| W-10 | Capacity | `Not a durable contract: third-party use of this plan may be restricted. Keep an API key configured as a fallback.` |
| W-11 | never shown as a route | prohibited routes are blocked before rendering; URL path shows the refusal (§6.9) |
| W-12 | Capacity | `Per-model rate limits are not published by <provider>; check the console. Limits may vary with capacity.` |
| W-13 | Capacity | `Likely sufficient for your selected workload based on published limits. Estimate, not a guarantee.` |
| W-14 | Cost | `Includes $100 of monthly API credits — separate from plan usage.` |
| W-15 | Capacity | `OpenAI Pro has no 5-hour limit on eligible tiers; weekly limits still apply.` |
| Hosting | Infrastructure + host list | `Hosting costs more than your model bill.` · `A 2 GB server will not run browser automation.` · `Your agent stops when this machine sleeps.` · `$899 upfront is about 37 months of a $24/month VPS.` · `Disk: a busy agent produced 43 GB of state in 6–9 months.` |
| Supporting | Cost line | `You're beyond the free search tier (1,000 a month) — add a search budget.` · `At this volume search and tool costs are a large share of your bill — a pricier model won't fix that.` |
| Freshness | route row + Cost line | `Gemini 3.8 Flash price doubles on 1 Jan 2027.` · `Google AI Ultra pilot ends 9 Jan 2027.` |

Never: `unlimited`, `free forever`, `no limits`; never a quota the provider does not publish; never `likely sufficient` when limits are unknown.

### 8.7 Limitations and "Not modelled" (visible, under the totals)

Collapsed line: **Not modelled:** taxes · cache writes where the provider charges them (quoted figures are a lower bound there) · long-context price cliffs unless your selected category crosses one · setup time and your own maintenance · quality differences beyond the capability verdict · provider price changes after the check date. Expand → one line each + `long-horizon sprints are priced from 4 observed sprints (low confidence)` + `queue hours resolve to task counts at 1 per working hour — an assumption you can edit`.

Range explanation in place: `Low and high are how much a month can vary for this kind of work (25th–90th percentile of real runs), not a confidence interval. Your frequency is the biggest uncertainty: a month can land outside this band.`

### 8.8 Formatting and rounding (fixed)

Under $10: two decimals (`$4.64`) · $10–$999: whole dollars (`$268`) · ≥ $1,000: two significant figures (`$1,300`) · ranges same rule with an en dash and spaces (`$3.79 – $11.36`) · percentages whole numbers, `<1%` below that · never more than two decimals anywhere · `tabular-nums` on all numeric cells. Every dollar traces to `calculate()` output. Round-trip test: `$132.10` is busy-month model cost (not `$132.11`).

---

## 9. Editorial, SEO, accessibility, instrumentation

### 9.1 Metadata and structured data

| Field | Value |
|---|---|
| `<title>` | `AI Harness Cost Calculator: OpenClaw & Hermes` (45 chars, no site suffix) |
| Meta description | `Estimate the monthly cost of running OpenClaw or Hermes: model API spend, subscriptions, hosting, electricity and search, from 90 days of measured usage.` |
| Canonical / og:url | `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/` (Astro `Astro.site` + pathname — never hardcoded) |
| `og:type` | `website` |
| `og:image` | `/images/og/ai-harness-cost-calculator.jpg` (1200×630 JPEG < 600 KB, hand-made) |
| `imageAlt` | `AI Harness Cost Calculator for OpenClaw and Hermes — monthly cost estimate` |
| H1 | `AI harness cost calculator: OpenClaw & Hermes` |
| Deck | `What does it actually cost to run OpenClaw or Hermes? Model spend, subscriptions, hosting, electricity and search — estimated from 90 days of my measured usage.` |
| Eyebrow | `Tools / AI agent costs` |
| Basis line | `Based on 90 days of my OpenClaw and Hermes usage · 15.1B tokens · $146.16 at list prices · prices checked 24 Dec 2026` |

**JSON-LD** (emitted by the page, build-time):
- `WebApplication`: `name`, `url` (canonical), `applicationCategory: "UtilitiesApplication"`, `operatingSystem: "Any"`, `browserRequirements: "Requires JavaScript for interactive controls; the default scenario and reference tables render without it."`, `offers: {price: "0", priceCurrency: "USD"}`, `description`, `isAccessibleForFree: true`.
- `FAQPage`: answers generated by the **same** `faqEntries(dataset)` helper that renders the visible FAQ; answer text must appear verbatim in the visible HTML (dist test).
- Site-wide `Person`/`WebSite` stay as they are (BaseHead).

**FAQ entries** (question + answer, each answer cites an anchor or a labelled estimate, ≤ 60 words):
1. `How much does it cost to run OpenClaw?` → `Measured over 90 days, my OpenClaw usage was 7.9B tokens and about $85 at DeepSeek off-peak list prices, or roughly $28/month. A casual user doing a few questions a day is nearer $2.65/month including electricity.` (ESTIMATE at list prices; link to the method section.)
2. `How much does Hermes cost per month?` → `My Hermes usage was 7.1B tokens and about $61 over 90 days ($20/month), 83% of it autonomous Kanban workers. On a frontier model the same work costs 15–23× more.`
3. `Is ChatGPT Plus cheaper than paying for the API?` → `For conversations, often yes: the same conversations cost about $65 on premium API rates versus $20 for Plus. But a plan doesn't cover unattended work — that stays on the API, and the plans don't publish token allowances.`
4. `Do I need a GPU to run an AI harness?` → `No, if the model runs in the API. A 2018 6-core desktop with 16 GB handled a peak of 18 concurrent workers; RAM and disk were the constraints. A local model is the only case that needs a GPU, and it usually costs more than API spend.`
5. `Why did my agent bill jump from one month to the next?` → `Volume, not price: the same person ran 0.56× the expected volume in November and 2.19× in December 2026. Frequency is the biggest uncertainty, which is why every estimate has a range.`
6. `Does DeepSeek off-peak pricing matter for autonomous work?` → `Yes, up to 50%: off-peak is half the peak rate, and peak hours are Mon–Fri 01:00–04:00 and 06:00–10:00 UTC. A run that spans both windows is priced as a mix only if tokens are spread evenly across it.`

### 9.2 Editorial sections (all static, crawlable, build-time)

Each section: one H2, 2–5 short paragraphs, one table or callout where it helps, and a `Source:` line with ids/check dates. Written for a reader who came from search; no keyword stuffing; no repeated intro; the calculator sits above, so none of this is required reading first.

| Section | Key content | Must include |
|---|---|---|
| What it costs to run a harness | 5-profile table (model $ / range / total incl. electricity), measured 90-day anchors | The five verified numbers: $0.61 / $4.64 / $5.68 / $11.63 / $60.05 model; $2.65 / $6.68 / … headlined as ESTIMATE; $146.16 / 90 days / $48.72 avg / Dec ~$131 run-rate as MEASURED usage at list prices |
| Why two people with the same harness have different bills | Frequency, volume, model, cache, scheduling | Nov 0.56× vs Dec 2.19× observed months; range explanation |
| Why autonomous work changes the economics | Online ≠ working; queues; boards; sprints; concurrency vs cost | 42 cards / 67 runs / 26 h example; $7.59 dashboard, $7.08 account, $5.24 linked; "not a per-hour price"; 4 workers ≠ 4× cost |
| How caching changes the bill | Cache reads as first-class cost; the 98% lever | 98.28% → 95% = +117% on coding; peak exposure ≤ +20.8% |
| APIs vs subscriptions: what you're buying | Access route not discount; windows; exhaustion; total vs incremental | "if the plan covers it"; Z.ai only quantified allowance; $65.22 vs $20 pay-back |
| Costs people forget | Hosting, electricity, amortisation, search APIs, storage | $24 VPS vs $6.68 default bill; 43 GB state; 1,500 searches + $8 model = $15.98; Ken paid $0 cash on free tiers |
| Is the model good enough for the job? | Five classes, per-workload, confidence, binding layer, cost-per-outcome | Terminal-Bench classes evidence ($1.51 / $2.95 / $3.81 per solved task; 15–25× more tokens on the cheap model); break-even failure cost $0.19–$1.00 everyday, $0.86–$7.46 hard engineering; "pricing comparison, not a benchmark" |
| Reference: routes, plans, hosting, search & tools, limits | 59 price rows table (grouped by provider), curated plans table, 8 hosting configs, supporting rows, W-01…W-15 table, source list | Every row carries its `verified_date`, regime and source ids; unknown = `not published` |
| How these estimates were built | Method in 6 bullets, dataset version, as-of, what the research cannot establish, maintenance pointer (`Data-Maintenance-Strategy.md`), not-affiliated notice | `R14-bundle-1.0.0`, `as_of 2026-12-24`, DeepSeek window data `2026.12.16`, holiday coverage through `2027-12-31` |
| Questions people ask | The 6 FAQ entries | Verbatim match with JSON-LD |

### 9.3 Tool discovery and internal links

- **Header Tools entry:** one line in `src/components/Header.astro` `tools[]` — `{ label: 'AI Harness Cost', href: '/tools/ai-harness-cost-calculator/', active: pathname.startsWith('/tools/ai-harness-cost-calculator') }` — which feeds all three nav surfaces (inline ≥1080, `<details>` 680–1080, mobile menu ≤680). No `/tools/` index exists; do not link to one.
- **Related reading** (`nav.related-posts`, 5 links): `/tools/deepseek-usage-windows/`, `/blog/cost-to-run-an-agent/`, `/blog/best-ai-model-for-agent-work/`, `/blog/my-175-ai-agent-rig/`, `/blog/how-do-you-throw-something-at-an-agent-for-nine-hours/`.
- **Contextual blog links** (separate commit in the integration card): `cost-to-run-an-agent`, `best-ai-model-for-agent-work`, `my-175-ai-agent-rig`, `my-default-model-stack-for-ai-agent-work`, `a-feature-that-makes-your-agent-show-its-receipts`, `how-do-you-throw-something-at-an-agent-for-nine-hours` — one sentence each, linking to the tool (or to a deep link such as `?p=power_user`).
- **Link from the DeepSeek calculator** (optional, separate commit, re-run its tests): a related-reading row pointing here; the two pages cross-link with descriptive anchors (`DeepSeek usage windows` / `AI harness cost calculator`).
- **Sitemap:** automatic (`src/pages/tools/...`); do not touch `HIDDEN_PATHS`.
- **Deep links** documented for sharing: `?p=casual_assistant`, `?p=power_user`, `?p=personal_assistant&s=1`, `?p=autonomous_developer&pw=1`.

### 9.4 Accessibility

- Landmarks: header, `<main id="main">`, footer; skip link (existing); one `<h1>`, sections `<h2>` in order (no skipped levels); each inline-expanded editor/picker is a `<section aria-labelledby>` with its heading `tabindex="-1"` for focus.
- Every control is a native form element with a visible `<label for>`: radio groups in `<fieldset><legend>` (chips are styled `<label>`s over real `<input type="radio">`, `:focus-visible` ring on the label), selects native, the subscription switch `<input type="checkbox" role="switch">`, numbers `<input type="number" inputmode="decimal">` with `min`/`max`/`step` and `aria-describedby` pointing at the helper.
- Validation errors: text next to the field, `aria-invalid="true"`, `role="alert"` on the first error only; the last valid results stay on screen.
- Results announcements: one `aria-live="polite"` region wrapping the headline total + range, updated after the 150 ms debounce; `aria-atomic="true"`; silent on first render. Segment changes announce once, never per keystroke.
- Charts: the 26-hour strip is `role="img"` with a full-sentence `aria-label`, and the same numbers appear as text beneath.
- Touch targets ≥ 44 × 44 px; no hover-only affordance; `prefers-reduced-motion` disables bar/strip transitions; focus rings `outline: 2px solid var(--color-accent); outline-offset: 2px`; contrast ≥ 4.5:1 using existing tokens; colour never the only carrier of a verdict or selection (`✓`, words, `aria-checked`).
- Tables: real `<table>` with `<caption class="hc-sr">` on desktop; the breakdown and comparison stack into definition lists under 520 px while keeping row labels visible. Horizontal scroll wrapper for the 59-row reference table (`overflow-x: auto`, `-webkit-overflow-scrolling: touch`).
- Keyboard: full tab path in visual order; sections open with Enter/Space, close with Esc; focus returns to the trigger; no focus trap; results `Copy scenario link` announces success in a polite live region.
- Performance budget: page client JS ≤ 150 KB (expect ~45–60 KB: engine + data + ui + deepseek adapter), no third-party scripts, LCP < 1.5 s on 4G, Lighthouse a11y ≥ 95, no layout shift from results injection (reserve min-height on the results container or render statically).
- Refresh/state: reloading a deep link reproduces the scenario; back/forward does not break; `localStorage` unavailable → page still works.

### 9.5 Analytics (no PII, deduped, `window.ntflTrack` only)

Wrap `ntflTrack` in `track(event, params)` adding `tool: 'ai-harness-cost-calculator'` and `page_path`. Never `dataLayer.push({event:…})`. No free text, no emails, no dollar amounts — enumerated values and buckets only.

| Event | When | Params (enumerated) |
|---|---|---|
| `harness_cost_view` | once on init | `profile`, `harness`, `power_mode` (`on`/`off`) |
| `harness_cost_change` | after a settled change (debounced 600 ms, deduped per field+value in a `Set`) | `field`, `value` (enum key only) |
| `harness_cost_power_toggle` | switch flipped | `state` (`on`/`off`), `profile` |
| `harness_cost_route_change` | route row used | `route` (`routeKey`) |
| `harness_cost_section_open` | editor / route / hosting / assumptions opened | `section` |
| `harness_cost_whatif_apply` | what-if applied | `what_if` (key), `total_bucket` (`<10`, `10_50`, `50_200`, `200_plus`) |
| `harness_cost_compare_open` | compare block scrolled into view once | `variant` (`v2`/`v3`) |
| `harness_cost_copy_link` | copy button | `result` (`ok`/`fail`) |
| `harness_cost_advanced_change` | advanced field changed | `field`, `value` (enum/number) |
| `resource_click` (existing) | outbound links | `data-resource` + `data-track-placement` on every link: `deepseek_windows_planner`, `deepseek_pricing_source`, `research_method`, `orbit`, plus `data-track-placement="cost_calculator"` |

---

## 10. Acceptance checklist

### 10.1 M08 — automated tests (`tests/harness-cost-*.test.js`)

**Engine (fixtures must be independent of the code under test — hard-coded expected values):**
- [ ] E1 · All 37 R14 cases pinned; 5 profile anchors reproduce to the cent (0.61 / 4.64 / 5.68 / 11.63 / 60.05).
- [ ] E2 · M01-F01…F15 pinned, including: PA+CFG-02 $6.68 (3.79–11.36); PA+CFG-01 (casual) $2.65; busy month ×2.2 → model $132.10 / total $134.14 / $76.23–$240.47; PA + Plus total $23.42 / incremental $3.42 / interactive equiv $65.22; VPS small $28.64 / powerful $52.64; W01×10,000 $149.00; W09×100 cache-0 $324.66; zero work $0.00; local + no hosting $0 + flag.
- [ ] E3 · Every headline carries `low`/`expected`/`high` and a label; no single-point total is reachable through the engine API.
- [ ] E4 · Validation: negative units, NaN, Infinity, `units > 10,000`, unknown profile/workload/band/model/regime/hosting/plan, null-price plan, out-of-range cache/multiplier/fallback, invalid schedule → `validateInputs` errors; `calculate` throws; no code path returns `$0` for an unknown price.
- [ ] E5 · Purity: source has no `Date.now(`, `new Date(`, `Math.random(`; two calls deep-equal.
- [ ] E6 · Harness never changes cost: same profile/model/hosting with `openclaw`, `hermes`, `both` → deep-equal results.
- [ ] E7 · Double-count rules: W09 rejected/ignored when W10 or W11 present; W13 and W12 never enter a priced mix; no profile preset double counts (assert per-profile sets).
- [ ] E8 · Breakdown sums equal engine totals to the cent for every fixture; cost lines add up (Model + Supporting + Hosting + Electricity + optional Hardware = Total); `LLM only` sub-line equals model cost.
- [ ] E9 · Subscriptions: plan-covered units cost $0 and take no reliability adder; total vs incremental maths; plan price never converted to tokens; `subscription_allowance_unverified` emitted for every plan except Z.ai's verified credit windows; API-equivalent and interactive-equivalent totals.
- [ ] E10 · Hosting: amortisation excluded by default and returned separately; `show_ownership` adds it; VPS/managed electricity $0; electricity formula matches anchors (15 W → $2.04, 8 W → $1.09, 133 W → $18.10).
- [ ] E11 · DeepSeek adapter: W11 off-peak $3.24; 26 h from Thu 12:00 America/Los_Angeles q = 0.2692 → $4.11 (×1.2692); 8 h from 06:00 UTC q = 0.5 → $4.86; uniform week q = 0.20833 → PA $5.61 / power $72.56; bundle `timeRule.q` equals computed share where expressible; holiday date reclassifies; `unverifiedHolidayPeriod` past 2027-12-31; DeepSeek price parity between the bundle row and `PRICING_DATASET`; `PRICING_META` surfaced.
- [ ] E12 · Peak applied per row: hybrid ordinary (non-DeepSeek) + autonomous DeepSeek with a schedule multiplies only the DeepSeek rows; `peak_schedule_ignored` emitted only when no DeepSeek off-peak row exists.
- [ ] E13 · Fallback: dev + 5% Sonnet $23.79 (+104.5%), 1% $14.06, 10% $35.95, 100% $254.78; `fallback_blend` flag.
- [ ] E14 · New mapping tables produce the Appendix A values: intensity (PA light $2.91 model / $4.95 total; heavy $8.11 / $10.15), background (PA ask $3.47 / $5.51; frequent $31.62 / $33.66), queue (power 9 h×5 d → W09 194.8 → $60.57 model; 24 h×7 d → 727.4 → $108.50; developer 3 h×5 d → 65 → $12.08), hybrid (power: ordinary GPT-6 Luna + autonomous DeepSeek → $70.55 model), project/sprint frequency resolution (once or twice a month = 1.3 → $4.21/mo).
- [ ] E15 · **Hidden-input isolation:** a state with V3 fields set (queue, sprints, workers, autonomous model, window, fallback, advanced) and power mode off produces results deep-equal to the same state without any V3 fields; toggling power on then off restores the exact V2 result ($6.68 for the default).
- [ ] E16 · Profile passthrough: untouched profile states send `profile_id` only; edited states send `activity_mix` with per-row anchors (assert banded W02 medium vs extended anchors differ and are carried).
- [ ] E17 · Busy scenario: `view.scenario="busy"` → model $132.10 / total $134.14 / range $76.23–$240.47 with electricity unchanged; setup values unchanged.
- [ ] E18 · Model comparison holds workload constant: every comparison/what-if config has identical `activity_mix` units to the current state; every non-DeepSeek figure is tagged HYPOTHETICAL.
- [ ] E19 · Dependency propagation: changing any input (profile, intensity, background, one row, route, host, plan, window, fallback, queue) changes every dependent output (totals, lines, breakdown shares, compare rows, what-if previews) — assert on a matrix of at least 10 inputs.

**UI helpers (`harness-cost-ui.test.js`):**
- [ ] U1 · `formatUsd` conventions (`$0.30`, `$4.64`, `$268`, `$1,300`, ranges `$3.79 – $11.36`); `formatPct` (`<1%`, whole numbers).
- [ ] U2 · `bandForUnits` truth table: 0→never, 1→monthly, 4→weekly, 4.3→weekly, 10→few_week, 15→most_days, 20→most_days, 25→most_days, 30→daily, 60→several_day, 63→several_day, 120→throughout, 156→throughout, 189→custom, 456→custom, 7.3→custom, 1.3→custom, 9→few_week, 12→few_week, 42→daily, 84→several_day.
- [ ] U3 · `encodeState`/`decodeState` round-trip for every field; unknown keys and invalid values dropped with notices; defaults omitted; forbidden route id → default + refusal notice; deterministic string for a given state.
- [ ] U4 · `buildEngineConfig` excludes power/advanced keys when off (stringify the config and assert absent).
- [ ] U5 · One snapshot-style assertion per HTML builder (profile chips, route rows, hosting cards, headline, cost lines, breakdown, compare cards, assumptions table, FAQ) with hand-derived strings; no `NaN`/`undefined`/`—` for valid input; every headline string contains the word `estimate`.
- [ ] U6 · `faqEntries()` output is byte-identical to the FAQ HTML answers and to the JSON-LD answers.
- [ ] U7 · Power trigger truth table: casual/personal/creator → off; autonomous_developer → off until switch; power_user → on; custom with W10 or W11 > 0 → on; V2 (power off) never renders sections 9–13.

**Static/dist (`harness-cost-static-content.test.js`, `skip` when `dist/` absent):**
- [ ] S1 · Exactly one `<h1>`; title ≤ 68 chars containing `OpenClaw`, `Hermes`, `harness cost`; canonical `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/`.
- [ ] S2 · OG image file exists, 1200×630 JPEG, < 600 KB; masthead asset goes through `<Picture>` with `fetchpriority="high"`.
- [ ] S3 · All editorial sections and the reference tables are in the HTML with `<script>` stripped; FAQ answers verbatim; `WebApplication` + `FAQPage` JSON-LD parse and match visible text; `Person`/`WebSite` still present.
- [ ] S4 · ≥ 3 static nav links to the new tool (inline, disclosure, mobile); DeepSeek's 3 nav links intact; no link to `/tools/`.
- [ ] S5 · Interactive hooks present (`data-hc-root`, control ids); controls `disabled` in the static HTML; fallback note present; build-time stamps removed by the client script.
- [ ] S6 · Default scenario numbers present in static HTML ($6.68, $3.79 – $11.36, $4.64, $2.04, `Prices checked Dec 24, 2026`).
- [ ] S7 · Image budget gate and canonical gate pass (`npm run build`).
- [ ] S8 · No string `unlimited`, `free forever`, `no limits`, `$/hour`, `per hour` in rendered copy (static test greps the dist HTML and the UI strings module).

**Analytics/integration (`harness-cost-analytics.test.mjs`):**
- [ ] A1 · Page uses `ntflTrack` (no `dataLayer.push({event`), declares `tool: 'ai-harness-cost-calculator'`, dedupes, emits only §9.5 event names, sends no free text or PII.
- [ ] A2 · Outbound links carry `data-resource` + `data-track-placement`; Orbit CTA uses `data-track-placement="cost_calculator"`.
- [ ] A3 · `Header.astro` `tools[]` contains both tools; deepseek tests remain green.
- [ ] A4 · `npm test` baseline: only the pre-existing `tests/popup-route-coverage.test.mjs` failure remains; DeepSeek 135 tests pass.

### 10.2 M09 — clean-room acceptance (independent, read-only reviewer, real browser)

Use the actual built page (local preview or verified preview URL), not the source. Personas: (P1) someone who has never installed a harness; (P2) an experienced Hermes power user; (P3) a creator who pays for ChatGPT Plus; (P4) an autonomous developer on a small VPS.

**Scenarios to run and record (screenshots for each on mobile and desktop):**
- [ ] C1 · Fresh visit on iPhone-size (390×844): default scenario visible without JS? With JS, first render shows $6.68 / $3.79 – $11.36; controls usable with one thumb; no horizontal scroll.
- [ ] C2 · P1: picks Casual; reads no token/session wording; reaches $2.65 and can say why (electricity + a few questions).
- [ ] C3 · P1 flips harness to OpenClaw, then Hermes, then Both → total unchanged; copy explains combined usage; route picker hides routes unsupported in the chosen harness.
- [ ] C4 · P2: picks Power user → V3 sections appear; enters 6–12 h/day, 5 days, usually a backlog, once or twice a month sprints, 5–9 workers, DeepSeek windows → numbers move and every change is explained (resolved task counts visible; no $/hour anywhere).
- [ ] C5 · P2 switches power mode off and on → settings preserved; total returns to the V2 value; no V3 input inflates it.
- [ ] C6 · P3: turns on subscription, picks ChatGPT Plus → total $23.42 / extra $3.42; sees the allowance uncertainty; sets fallback 5% → total rises and the warning explains why.
- [ ] C7 · P4: picks Autonomous developer, small VPS → $28.64; switches to powerful VPS → $52.64; sees the hosting-share warning and payback line; hardware opt-in adds the amortisation line only when checked.
- [ ] C8 · DeepSeek windows: off-peak → mixed → peak for the power-user state → $62.09 / $74.60 / $122.13 (total) and a 26 h custom schedule from Thu 12:00 shows 19 h/7 h and 1.27×; link to the DeepSeek planner works.
- [ ] C9 · Compare configurations (V2) and Compare model routes (V3): no row labelled best/winner; every alternative shows it holds tokens constant; current row marked.
- [ ] C10 · Edit an activity frequency inline; add an activity (W09 blocked while W10/W11 present); reset to preset; totals update everywhere.
- [ ] C11 · Invalid input paths: type `-5`, `abc`, `99999` in a frequency → field error, last valid result stays, no NaN; hand-edited URL with `m=access-anthropic-max-proxy` → refusal notice and default route.
- [ ] C12 · Refresh preserves state; copied scenario link opens the same scenario in a new incognito window; unknown URL value shows a notice; localStorage cleared → defaults.
- [ ] C13 · Keyboard only: tab through every control in visual order; open/close each inline section; Esc closes; focus returns; the total announcement fires once per change; the strip chart has an accessible name.
- [ ] C14 · Sizes: 360×640, 390×844, 768×1024, 1280×800, 1440×900 — no overlap, no clipped labels, chip grids readable, tables scroll, sticky header doesn't cover focused controls.
- [ ] C15 · Visual consistency with the DeepSeek calculator: same header/typography/palette/controls/callouts; side-by-side screenshots; new tool in the header Tools list on all three surfaces.
- [ ] C16 · Performance: no console errors; client JS ≤ 150 KB; LCP < 1.5 s on throttled 4G; Lighthouse a11y ≥ 95.
- [ ] C17 · Calculation spot-checks against the research (independent of the implementation): copy five displayed results (default, casual, creator, dev, power user) and reconcile them with `calc_reference.py` configs written by the reviewer; exact to the cent.
- [ ] C18 · Uncertainty: every headline total has a range and a label; "Not modelled" is visible under the totals; the range explanation is present; `HYPOTHETICAL` on every non-DeepSeek model figure; `MEASURED` anchors never presented as a bill.
- [ ] C19 · Editorial: every editorial section reads as notes-from-the-loop (specific numbers, dates, first person), no generic SEO filler; FAQ answers match the schema; no keyword-stuffed paragraphs; source ids and check dates shown.
- [ ] C20 · Regression: DeepSeek calculator still works (planner, week chart, tables); blog build gates pass; sitemap contains the new URL; link to `/tools/` nowhere.

**Reviewer sign-off questions (from PROMPT §22):**
1. Would a normal person understand the questions? *(All V2 labels are activity names and frequencies; no token/session term appears outside `Show exact workload assumptions`.)*
2. Would Ken recognise his actual usage in the power-user experience? *(Power user preset = measured 90-day mix; V3 queue resolves 8.7 h/day to ~189 cards; sprints once or twice a month; workers 5–9; busy month 2.2×; Dec run-rate anchor shown.)*
3. Can someone estimate costs without knowing token or session counts? *(Yes: every input is a frequency, a bucket or a plan.)*
4. Does the page look like Notes from the Loop? *(Same tokens, typography, section rhythm, callout pattern as the DeepSeek tool.)*
5. Do the estimates seem credible against the research? *(Reconcile in C17.)*
6. Can a user understand why one setup is more expensive than another? *(Cost lines, breakdown shares, what-if sentences, compare deltas, no false ranking.)*

---

## 11. Must-not-happen edge cases

**Cost modeling (PROMPT §10)**
1. Any `$ per hour` or `cost per hour` figure, or any sentence that multiplies hours by a price.
2. Multiplying a project/sprint cost by the number of workers (4 workers ≠ 4× cost) or treating "online 24/7" as active work.
3. Adding W09 cards inside a W10 project or W11 sprint; adding W13 subagents anywhere; adding W12 as an activity; adding W08 to a W10 board without the double-count note.
4. Summing OpenClaw and Hermes totals for the same period, or any harness-driven price difference (D2).
5. Scaling hosting, electricity, plan price, supporting services or user-edited rows with intensity (D3), or applying intensity to W03/W04/W05.
6. Treating a plan's price as tokens/credits, or marking a plan-covered unit as "free" without the `if the plan covers it` caveat.
7. Presenting an unsupported assumption as a finding: queue hours, frequency bands, sprint durations and the busy-month 2.2× must never appear without an assumption label or without showing the resolved unit count.
8. Averaging DeepSeek peak and off-peak rows, applying a schedule to a non-DeepSeek route, or stating a mixed multiplier without the even-spread assumption.
9. A single point estimate with no range; a range described as a confidence interval.
10. Silently turning an unknown price, a null plan price or a missing route into `$0`.

**Capability / suitability (PROMPT §12)**
11. A numerical quality score, star rating, "best model" badge, "winner" column, or ordering presented as a ranking.
12. A cost comparison that does not state it holds tokens constant / is not a benchmark.
13. Showing an `Insufficient evidence` cell as a verdict (must show the "test on 10 of your own tasks" prompt).
14. A capability claim that ignores the binding layer (model vs provider access vs capacity vs framework).

**Calculation and state (PROMPT §21)**
15. Hidden V3 inputs changing a V2 total in any direction; switching modes resetting or losing the user's settings.
16. Cost lines not summing to the total; `LLM only` disagreeing with model cost; range computed from a different config than the expected value.
17. Double-counting subscriptions (plan price inside the API line, or incremental = total − plan when the plan is not already paid).
18. Amortised hardware silently in the monthly total, or electricity dropped for home hosts, or electricity double-counted for VPS/managed.
19. Negative, NaN, `Infinity`, >10,000 or missing-unit values reaching the engine; results rendering `NaN`/`undefined`; a negative dollar amount.
20. Changing an input that does not update every dependent output (breakdown shares, compare rows, what-if sentences, URL).
21. A prohibited route rendered, priced or selectable; an at-risk route without its amber badge; an invented subscription quota; the word `unlimited`.
22. Presenting `$7.59` as the price of a 26-hour sprint without the scope note ($7.59 dashboard / $7.08 account / $5.24 Hermes-linked).
23. Stating "likely sufficient" for a route whose limits are unpublished.

**Copy, trust, and surfaces**
24. "Free forever", "no limits", "unlimited", or any absolute promise; calling estimates "bills", "invoices" or "forecasts".
25. Presenting the DeepSeek dashboard as an invoice, or the $30.93 account-level figure as OpenClaw's cost.
26. A generic SEO article: keyword-stuffed intro, thin FAQ, a wall of text before the calculator, or a page that requires reading the article to use the tool.
27. Another `/tools/` index page being linked, a canonical/og:url on any other origin, or an OG image that is not 1200×630 JPEG under 600 KB.
28. Editing `deepseek-usage-windows.astro`, `deepseek-usage-windows.css`, `deepseek-pricing*.js` semantics, `global.css`, `package.json` build chain, or adding a dependency/framework.
29. `dataLayer.push({event:…})` for analytics, any PII/free text in events, or per-keystroke event spam.
30. Deploying to production, pushing main/master, or touching another branch in this sprint.

---

## 12. Clean-room question bank (PROMPT §22) — what the spec commits to

| Clean-room question | Where answered | Pass condition |
|---|---|---|
| Would a normal person understand the questions? | §5.1–§5.8 (every label is an activity, a frequency, a bucket or a dollar) | P1 completes the flow without opening any disclosure and can paraphrase every question |
| Would Ken recognise his actual usage? | §5.2 power preset, §7.3, §7.5 | Power user preset reproduces the measured mix (1,027.6 units → $60.05); queue 8.7 h/day ≈ 189 cards; busy month $134; anchors ~$49 / ~$131 |
| Can someone estimate without token/session counts? | §5.5.1, §6.5 | No token or session input outside `Show exact workload assumptions` |
| Does the page look like Notes from the Loop? | §4, §9.2, BLOG-ARCHITECTURE §2.2 | Side-by-side with the DeepSeek tool shows the same system |
| Do the estimates seem credible? | Appendix A, E1–E19 | 5 independent reconciliations match `calc_reference.py` to the cent |
| Can a user explain why one setup costs more? | §8.1–§8.5 | On each scenario the reviewer can name the driver from the breakdown and what-if lines |
| Is uncertainty clear? | §8.2, §8.7 | Range + label on every headline; "Not modelled" visible |
| Does refresh/state behave? | D9, §3 rule 7 | C12 passes |

---

## 13. Handoff

| Card | Take from this spec |
|---|---|
| Engine/data implementation | §3, §6.1–§6.10, Appendix A. Build `HARNESS_COST_DATASET` with per-(workload,band) anchors; add the five new tables (`HARNESS_FREQUENCY_BANDS`, `HARNESS_INTENSITY`, `HARNESS_BACKGROUND`, `HARNESS_QUEUE_PRESETS`, `HARNESS_SPRINT_OPTIONS`, `HARNESS_WORKER_BUCKETS`, `HARNESS_PEAK_MODES`) to `harness-cost-data.js`; `validateInputs`; `buildEngineConfig` with hidden-input exclusion; the two engine-port notes (`peak_schedule_ignored` scope, supporting extension). |
| UI implementation | §2, §4, §5, §7, §8, §9.4. Inline expansion pattern (D7), live results (D8), URL codec (D9), all copy tables, the four cards, compare blocks, warnings, formatting. |
| Editorial / reference content | §9.2 (section list + required numbers), §9.1 (metadata, FAQ, JSON-LD), §8.8 (formatting). Every table generated from the dataset at build time. |
| Integration | §9.3 (Header entry, related posts, contextual links, sitemap, OG/masthead assets). |
| M08 tests | §10.1 checklist; fixtures from M01 `fixtures[]` plus Appendix A as the oracle for new mappings. |
| M09 clean room | §10.2 script + §11 must-not-happen + §12 questions. |
| Later cards (editorial/SEO/release) | §0 decisions (D1 scope), §9.2 sources and dates, §11 item 22 for the $7.59 scope rule, §8.7 known limitations, Appendix A verified numbers. |

**Open external items (not blockers):** price re-verification within 7 days of launch; Hermes × Google Ultra pilot and Hermes × OpenAI SIWC support check before claiming verified compatibility; `$30.93` attribution fix in the OpenClaw post.

---

## Appendix A — Verified reference outputs for new mappings

Run with `calc_reference.Bundle().calculate()` against `R14-bundle-1.0.0` on 2026-12-25 (hosting CFG-02 where a total is shown; supporting `default_free_tier`; reliability off; DeepSeek V4.1 Flash off-peak unless stated). **All ESTIMATEs.**

| Case | Config | Model $/mo | Model range | Total $/mo | Total range |
|---|---|---:|---|---:|---|
| PA Typical (baseline) | profile personal_assistant + CFG-02 | 4.64 | 1.75–9.32 | 6.68 | 3.79–11.36 |
| PA Light | interactive preset rows ×0.5, W03/W04/W05 = 30 | 2.91 | 0.95–6.04 | 4.95 | 2.99–8.08 |
| PA Heavy | interactive preset rows ×2, W03/W04/W05 = 30 | 8.11 | 3.34–15.89 | 10.15 | 5.38–17.93 |
| PA background "Only when I ask" | W03/W04/W05 = 0 | 3.47 | 1.59–6.57 | 5.51 | 3.63–8.61 |
| PA background "Frequent" (24/7) | W03/W04/W05 = 720 | 31.62 | 5.41–72.74 | 33.66 | 7.45–74.78 |
| PA, 2× extended thinking (what-if) | W02 extended 2 → 4 | 6.78 | 3.10–12.69 | 8.82 | 5.14–14.73 |
| PA on GPT-6.2 Sol | HYPOTHETICAL | 89.05 | 35.41–176.54 | 91.09 | 37.45–178.58 |
| PA DeepSeek mixed (uniform week) | peak uniform_week (q 0.20833) | 5.61 | 2.11–11.27 | 7.65 | 4.15–13.31 |
| PA DeepSeek peak row | regime peak | 9.28 | 3.50–18.65 | 11.32 | 5.54–20.69 |
| Power user queue 3 h × 5 d × 1.0 | W09 replaced: 65.0 | 48.89 | 27.70–86.64 | 50.93 | 29.74–88.68 |
| Power user queue 6 h × 5 d × 1.0 | W09 replaced: 129.9 | 54.73 | 30.85–98.02 | 56.77 | 32.89–100.06 |
| Power user queue 9 h × 5 d × 1.0 | W09 replaced: 194.8 (≈ preset 189) | 60.57 | 34.01–109.40 | 62.61 | 36.05–111.44 |
| Power user queue 12 h × 5 d × 1.0 | W09 replaced: 259.8 | 66.42 | 37.16–120.79 | 68.46 | 39.20–122.83 |
| Power user queue 24 h × 7 d × 1.0 | W09 replaced: 727.4 | 108.50 | 59.89–202.76 | 110.54 | 61.93–204.80 |
| Power user queue 8 h × 5 d × 0.5 | W09 replaced: 86.6 | 50.83 | 28.75–90.43 | 52.87 | 30.79–92.47 |
| Developer queue 3 h × 5 d × 1.0 | W09 replaced: 65.0 | 12.08 | 6.92–22.02 | 14.12 | 8.96–24.06 |
| Developer queue 6 h × 5 d × 1.0 | W09 replaced: 129.9 | 17.92 | 10.08–33.40 | 19.96 | 12.12–35.44 |
| Power user hybrid: ordinary GPT-6 Luna, autonomous DeepSeek off-peak | `hybrid[W09,W10,W11]` | 70.55 | 40.07–125.22 | 72.59 | 42.11–127.26 |
| Power user all GPT-6 Luna | HYPOTHETICAL | 96.00 | 55.72–170.07 | 98.04 | 57.76–172.11 |
| Developer hybrid: ordinary DeepSeek, autonomous GPT-6.2 Sol | HYPOTHETICAL | 232.91 | 142.72–411.46 | 234.95 | 144.76–413.50 |
| Developer + ChatGPT Plus + 5% Sonnet fallback | plan paid, fallback blend | 22.30 | 13.43–39.61 | 44.34 | 35.47–61.65 |
| Busy month (power user ×2.2) | M01-F06 | 132.10 | 74.19–238.43 | 134.14 | 76.23–240.47 |
| Sprint 26 h from Thu 12:00 PST | W11, peak schedule q = 0.2692 | 4.11 (×1.2692 on $3.24) | — | — | — |

Derived figures quoted in this spec and already verified in M01: PA + ChatGPT Plus total $23.42 / incremental $3.42 / interactive equivalent $65.22; PA + CFG-04 $28.64 (25.75–33.32); CFG-02 + power user $62.09 (35.76–110.42); power user uniform week + CFG-02 $74.60; power user all-peak $120.09; developer + 5% Sonnet $23.79; local model CFG-06 $18.10 with amortisation excl. $125.00; supporting list-price creator $2.96 → $8.64; W01×10,000 $149.00.
