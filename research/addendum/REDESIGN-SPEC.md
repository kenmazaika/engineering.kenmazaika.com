# A02 — Redesign Spec: AI Harness Cost Calculator (IA, UX, controls, calculations mapping, acceptance)

**Card:** A02 — UX + Information Architecture spec (no production code)
**Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum`, HEAD `6e715a7` (clean tree; no repo file changed by A02)
**Live (unlisted):** https://notesfromtheloop.com/tools/ai-harness-cost-calculator/
**Evidence root:** `/home/matthew/wiki/projects/manfruit-addendum/evidence/A02/`
**Companions:** `COPY-DECK.md` (all user-facing strings; IDs `CD-n.n` used below), `VERIFICATION.md` (commands + hashes)
**Contract:** `00-PROJECT-BRIEF.md` and `source/Second-pass.md` (the addendum). Where this spec and the addendum disagree, the addendum wins — but every number in this spec was computed from the branch's own engine (see §0.4), not typed by hand.

Audience for this document: **A03** (immediate answer + estimator + live results), **A04** (provider comparison), **A05** (Customize my setup), **A06** (breakdown, recommendations, editorial hierarchy), **A07** (§9 fixes), **A08** (regression/accessibility/build), **A09** (independent acceptance). If something is not specified here, do not invent it: ask via the card comment thread.

---

## 0. Ground rules

### 0.1 What must not change

- `src/lib/harness-cost-engine.js`, `src/lib/harness-cost-data.js`, `src/lib/harness-cost-deepseek.js`: **unchanged, byte for byte**. Nothing in this spec requires an engine change. `ui` layer (`src/lib/harness-cost-ui.js`) and page/CSS change; the pure helpers are added to the UI module.
- All 353 harness tests must still pass, **except** the copy-coupled assertions enumerated in §11.3 (they assert old labels/decimals). Engine/data/fixture assertions must stay untouched and green.
- Winged-lobster hero (`src/assets/headers/ai-harness-cost-calculator.jpg`), OG card, `BaseHead` metadata, canonical URL, `WebApplication` + `FAQPage` JSON-LD, FAQ text, `HIDDEN_PATHS` entry, `noindex, nofollow`, no nav/internal links, no links back, no sitemap entry.
- URL state codec: every existing query parameter (`v,h,p,i,b,w,m,s,plan,paid,hst,own,pw,win,mode,acc,q,pr,sp,wk,am,sd,adv,fb,fbm`) must still decode and encode; existing shared links must land on the same estimate. `h` (harness) stays in state and in the URL, default `both`, but is no longer a control.
- Analytics: no new event names. `harness_cost_view` keeps its exact shape (`profile`, `harness`, `power_mode`); `harness_cost_change`, `harness_cost_route_change`, `harness_cost_power_toggle`, `harness_cost_advanced_change`, `harness_cost_section_open`, `harness_cost_compare_open`, `harness_cost_whatif_apply`, `harness_cost_copy_link` all remain. New field value `usage` for control 1 (see §3.7).
- No-JS: every number and paragraph must still be in the served HTML (the page is built statically today; keep it that way).
- Unlisted: no deploy, no publish, no links to the page from anywhere.

### 0.2 The one deliberate UI-layer behaviour change (flagged for A08)

Today `effectiveState()` gates the advanced overrides (electricity/watts/rate, supporting services) on `powerOn && advanced.enabled`. The addendum requires supporting services and advanced hosting to live in Customize for everybody, so:

> `advancedOn = state.advanced?.enabled === true` (drop the `powerOn &&` condition).

Invariant preserved: when `advanced.enabled` is false (the default), every advanced/supporting override is inert and totals are identical to today. A08 must add regression cases: default state unchanged for all six usage presets with the new Customize structure; advanced off ⇒ overriding electricity/supporting has zero effect; advanced on ⇒ it applies in non-power mode. This is a UI-module change only; the engine is untouched.

### 0.3 The six usage presets (single source of truth)

Defined in the UI module as a frozen table `USAGE_OPTIONS` (new export). Values are the four state fields `profile`, `intensity`, `background`, plus derived `powerEnabled`. "Host" is the resolved host when hosting is untouched.

| id | Label (CD-3.20) | profile | intensity | background (state) | power (derived) | worker bucket | Preset activity rows after background + intensity | Host (untouched) |
|---|---|---|---|---|---|---|---|---|
| `occasional` | Occasional use | `casual_assistant` | `light` | `ask` | off | `1_2` | W01×6, W02:medium×1, W06×1.5 | CFG-01 |
| `everyday` | Everyday personal assistant | `personal_assistant` | `typical` | `null` (→`daily`) | off | `1_2` | W01×25, W02:medium×4, W02:extended×2, W03×30, W04×30, W05×30, W06×10 | CFG-02 |
| `research` | Regular research and creative work | `solo_creator_researcher` | `typical` | `null` (→`daily`) | off | `1_2` | W01×20, W02:medium×4, W02:extended×1, W03×30, W04×30, W05×30, W06×20, W07×2, W08×20, W10×1 | CFG-02 |
| `autonomous` | Autonomous coding and project work | `autonomous_developer` | `typical` | `null` (→`daily`) | off | `3_4` | W01×15, W02:medium×3, W04×30, W05×30, W09×60, W10×2, W11×0.5 | CFG-02 |
| `power` | Power user | `power_user` | `typical` | `null` (→`frequent`) | on | `5_9` | W01×9, W02×7, W02×9, W03×63, W04×156, W05×456, W06×42, W07×4, W08×84, W09×189, W10×7.3, W11×1.3 | CFG-02 |
| `heavy` | Heavy power user | `power_user` | `heavy` | `null` (→`frequent`) | on | `5_9` | same rows with intensity ×2 on un-edited preset rows (not W03–W05): W09×378, W10×14.6, W11×2.6, … | CFG-02 |

These are exactly today's `PROFILE_CHOICES` presets and `DATASET.background.defaultByProfile`; no new workload maths. Engine inputs, for the mapping A03 needs: `buildEngineConfig()` receives `profile_id` (or `activity_mix` when rows are edited), `model_ref {provider, model, regime}`, `hosting_id`, `subscription`, `peak` (DeepSeek windows), `hybrid` (separate autonomous model). Intensity is a UI-layer multiplier on un-edited preset rows; background is a UI-layer override of W03–W05 units; `powerEnabled(state)` is the engine export and stays the single definition of "power mode on".

### 0.4 Verified figures (engine output on `6e715a7`)

Computed with `computeResults()` from `src/lib/harness-cost-ui.js` at the default route/host unless noted. Exact dollars in parentheses; display values use `formatUsdWhole` (§4.2). These are the numbers A08/A09 assert.

| Scenario | Exact total | Display | Exact range | Display range |
|---|---:|---:|---|---|
| Occasional use, DeepSeek Flash off-peak, existing computer | 2.35 | `$2` | 2.10–2.77 | `$2 – $3` |
| Everyday personal assistant, same | 6.68 | `$7` | 3.79–11.36 | `$4 – $11` |
| Regular research and creative work | 7.72 | `$8` | 4.23–13.83 | `$4 – $14` |
| Autonomous coding and project work | 13.67 | `$14` | 8.72–23.18 | `$9 – $23` |
| Power user | 62.09 | `$62` | 35.76–110.42 | `$36 – $110` |
| Heavy power user | 114.79 | `$115` | 67.07–203.02 | `$67 – $203` |
| Heavy, DeepSeek mixed hours | 138.28 | `$138` | 80.62–244.89 | `$81 – $245` |
| Heavy, DeepSeek peak | 227.53 | `$228` | — | — |
| Heavy, GPT-6.2 Sol API | 2,399.71 | `$2,400` | 1,403.36–4,239.06 | `$1,400 – $4,200` |
| Heavy, ChatGPT Plus + DeepSeek Flash | 100.20 | `$100` | — | — |
| Everyday, cloud VPS `CFG-04` | 28.64 | `$29` | 25.75–33.32 | `$26 – $33` |
| Heavy, cloud VPS `CFG-04` | 136.75 | `$137` | 89.03–224.98 | `$89 – $225` |
| Heavy, GPT-6.2 Sol, cloud VPS | 2,421.67 | `$2,400` | — | — |
| Measured 90-day average (`$146.16 / 90 × 30`) | 48.72 | `~$49` | — | — |
| Measured December run rate (`$100.83 / 23 × 30`) | 131.52 | `~$131` | — | — |

Addendum reconciliation: `$115`, `$138`, `$2,400` and `~$49` / `~$131` all reproduce exactly. **Note for A09:** A01 quoted the Heavy off-peak range as `$65.03 – $200.98`; the canonical range on this commit for the preset as specified here is `$67.07 – $203.02`. The framing copy `$6–$200` is the published headline (everyday typical ≈ $6.68 floor, heavy p90 ≈ $200 high) and is stated as *roughly*; the estimator's own range for Heavy shows `$67 – $203`. Assert the engine values above, not A01's range.

---

## 1. Page order and layout

### 1.1 Target order (top to bottom)

| # | Section | id | What it is | On page y-target (desktop 1440×900 / mobile 390×844) |
|---:|---|---|---|---|
| 1 | Hero + intro band | `.hc-intro-band` | Winged-lobster hero, eyebrow, h1, deck | hero top 69/59; h1 ≤ 500/280 |
| 2 | **Immediate answer** | `#the-answer` | $6–$200 framing + measured $49/$131 + qualification + CTA to estimator | top **≤ 700 / ≤ 620**; fully visible in first viewport |
| 3 | **Estimator + live result** | `#build-your-setup` containing `#your-monthly-cost` | 3 controls (left) and live result (right, ≥ 1100 px) / result directly below (mobile) | controls start ≤ 980 / ≤ 760; result top ≤ 1,150 desktop (right column), ≤ controls top + 750 mobile |
| 4 | **Provider comparison** | `#compare` | Compact bar table for the selected workload + all-routes details + assessment details | ≤ 1,900 / ≤ 2,400 |
| 5 | **Customize my setup** | `#customize` | One visible `<details>` expander containing every §6 item | ≤ 2,900 / ≤ 3,600 |
| 6 | **Real-world usage examples** | `#what-it-costs` (existing id, moved up) | Measured 90-day / December card, profile anchor table, measured paragraph | below Customize |
| 7 | **Supporting editorial** | `#why-bills-differ`, `#autonomous-work`, `#caching`, `#api-vs-subscription`, `#forgotten-costs`, `#suitability` | Existing research text, verbatim | below |
| 8 | **Limits, references, methodology, FAQ** | `#limitations`, `#reference`, `#how-built`, `#faq`, Orbit CTA, newsletter, related reading | Unchanged content | bottom |

### 1.2 What is removed or moved, and why

| Change | Justification |
|---|---|
| Hero capped to `max-height: 42vh` on desktop (≥ 1024 px); natural height on mobile; basis line removed from the intro band | Today the hero is 522 px + h1/deck puts everything useful below the 900 px fold (A01 §2.1). The addendum's 10-second criterion cannot be met otherwise without removing the hero, which is forbidden. Target: immediate answer visible in the first viewport. |
| `#bill-breakdown` section deleted as a standalone section; its content becomes the result panel's `See the numbers` details (id `bill-breakdown` kept on the `<details>`) | It repeated the monthly total a third time 1,400 px below the result (A01 §2.4). Deep link `#bill-breakdown` still lands and opens the details. |
| `#limitations` moved from position 17 to beside `#how-built` | It is research apparatus, not a step in the calculator flow. |
| `#what-it-costs` moved up to position 6 | It holds the profile anchors and the measured paragraph: the "real-world usage examples" the addendum wants after the tool. Id and heading kept. |
| V3 power sections (`#power-user-setup`, `#worker-windows`, `#busy-month`, `#will-it-keep-running`) removed from the page flow and moved inside `#customize` | They inserted 3,000–5,000 px of configuration before the comparison (A01 §2.5). |
| Harness fieldset, intensity segment, background select, subscription block, power switch, "See monthly cost" CTA removed from the primary estimator | Seven effective decisions before an answer; two had zero cost effect. All except harness remain inside `#customize`. |
| Compare cards replaced by the bar table | "One of the most compelling parts of the tool… buried too far down" (addendum §5). |
| No new sticky elements. Desktop result column may be `position: sticky; top: 76px` **inside** the estimator section only (it unpins at the end of the section, which is ~600 px tall); no sticky on `< 1100 px`. | Addendum §4 / hard constraint: no large sticky interface on iPhone. |

### 1.3 DOM skeleton

```html
<main id="main" class="hc-page">
  <div class="hc-intro-band"> hero, h1, deck </div>
  <div class="article-shell hc-tool-shell">
    <div class="hc-tool" data-hc-root>
      <section class="hc-answer" id="the-answer" aria-labelledby="hc-answer-heading"> … </section>
      <section class="hc-section hc-setup" id="build-your-setup" aria-labelledby="hc-setup-heading">
        <h2 id="hc-setup-heading">Estimate your monthly cost</h2>
        <div class="hc-estimator-grid">
          <div class="hc-controls" data-hc-controls> usage / model / hosting fieldsets; "Customize my setup ↓" link </div>
          <aside class="hc-results" id="your-monthly-cost" aria-labelledby="hc-results-heading">
            <h2 id="hc-results-heading">Your monthly cost</h2>
            <div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true"> total · range · context </div>
            <div class="hc-included" data-hc-included> 4 rows </div>
            <p data-hc-driver> cost-driver sentence </p>
            <div data-hc-takeaways> 0–2 takeaways </div>
            <div data-hc-whatifs> 0–2 what-if cards </div>
            <details id="bill-breakdown" class="hc-sub-details"><summary>See the numbers ›</summary> exact lines · per-activity breakdown · assumptions link · legend </details>
            <p class="hc-result-links"> copy scenario link · status </p>
          </aside>
        </div>
      </section>
      <section class="hc-section" id="compare" aria-labelledby="hc-compare-heading"> … </section>
      <details class="hc-section hc-customize" id="customize" data-hc-panel="customize"> … </details>
      <section class="hc-section hc-editorial" id="what-it-costs"> … </section>
      … editorial, #limitations, #reference, #how-built, #faq, Orbit CTA, newsletter, related …
    </div>
  </div>
</main>
```

---

## 2. Immediate answer (`#the-answer`)

### 2.1 Copy

Use CD-2.1 … CD-2.7 verbatim. Structure: display headline (CD-2.1), sub-line (CD-2.2), a small "My own measured spending" card (CD-2.3 – CD-2.5), primary anchor (CD-2.6), provenance footnote (CD-2.7).

### 2.2 Data rules

- `$6–$200` is a **fixed headline string**, validated (everyday typical $6.68 ↔ heavy power-use p90 $200.98 before the range changes in §0.4). It is *roughly*, so the display rounding of the estimator (`$7`, `$203`) does not contradict it; CD-2.2's "very light use can cost a few dollars, and the heaviest workloads can cost more" covers the true extremes ($2.35 occasional-light, $227.53 heavy-peak).
- `$49` and `$131` are computed at build time from `DATASET.observedActuals.monthlyLedgerEstimates` with the existing formula (`sum / 90 × 30`, `dec / 23 × 30`) and rendered as `About ${Math.round(x)}` — never typed. Expected: `$49`, `$131`.
- CD-2.5 must be visible (not in a details, not a caption that collapses). A09 checks the four literal phrases listed after the copy table.

### 2.3 Layout constraints (measured by A08/A09)

| Check | Desktop 1440×900 | Mobile 390×844 |
|---|---|---|
| `.hc-masthead-img` rendered height | ≤ 380 px (`42vh`) | ≤ 230 px (unchanged) |
| Top of `#the-answer` | ≤ 700 px | ≤ 620 px |
| Bottom of CD-2.5 (qualification) | within first viewport (≤ 900 px) | within first viewport (≤ 844 px) |
| Time-to-understanding script (A09): first-time reader, no scrolling, is asked "roughly what does it cost to run one of these?" | answers "a few dollars to a couple hundred a month, more for premium" | same |

---

## 3. Primary estimator (exactly three controls)

### 3.1 Controls

| # | Legend (CD) | Input type | Options | Default |
|---|---|---|---|---|
| 1 | `How do you use your agent?` (CD-3.3) | radio tiles, `name="usage"`, single-select | six `USAGE_OPTIONS` ids (CD-3.20) | `everyday` |
| 2 | `Which model?` (CD-3.5) | radio chips, `name="model"`, two visual rows (`Budget`, `Premium`) | 7 route keys (CD-3.30); secondary link opens the full list in Customize | `deepseek-flash` |
| 3 | `Where will it run?` (CD-3.11) | radio tiles, `name="hosting"` | `CFG-02` (My existing computer), `CFG-04` (A cloud VPS) (CD-3.40) | derived from state (see §3.4) |

No other interactive control may appear in `#build-your-setup` before `#your-monthly-cost`. The only other elements are the three help lines, the Customize link (CD-3.13), and the live result panel. A09 counts: **3 fieldsets / 15 radio inputs max** (6 + 7 + 2) and **no select, switch, or submit button**.

### 3.2 Control 1 → state and engine mapping

Selecting option `O` performs **U1** (§3.4). Engine view:

| Option | profile (engine `profile_id`) | intensity | background | `powerEnabled` | Engine inputs that change |
|---|---|---|---|---|---|
| `occasional` | `casual_assistant` | light (×0.5) | `ask` | false | activity mix, `peak` off, host resolves `CFG-01` |
| `everyday` | `personal_assistant` | typical (×1) | default `daily` | false | activity mix (incl. W03–W05 daily units) |
| `research` | `solo_creator_researcher` | typical | `daily` | false | activity mix incl. W07/W08 and one W10 project |
| `autonomous` | `autonomous_developer` | typical | `daily` | false | activity mix incl. W09×60, W10×2, W11×0.5; worker bucket `3_4` |
| `power` | `power_user` | typical | `frequent` | **true** | preset includes W09×189 / W10×7.3 / W11×1.3; window `state.power.priceWindow`; worker bucket `5_9` |
| `heavy` | `power_user` | heavy (×2) | `frequent` | **true** | as `power` with un-edited preset rows doubled (W09×378, W10×14.6, W11×2.6) |

"Power preset auto-populates a realistic autonomous workload" is satisfied by the preset rows themselves, not by extra questions: `power` and `heavy` show nothing extra to configure; queue/projects/sprints resolve from preset units through the existing `presetWorkloadUnits`/`queueAssignment`/`sprintAssignment` helpers. A05/A08 verify by opening Customize → Autonomous work after clicking each: `power` must show the profile-preset queue/projects/sprint values without any touched flags.

### 3.3 Control 2 → route mapping

| Chip value | Route object (`provider`, `model`, `regime`, `routeKey`) | Engine | Side-effect on window (§3.5) |
|---|---|---|---|
| `deepseek-flash` | `deepseek`, `deepseek-flash`, `off_peak`, `deepseek-flash` | model_ref + DeepSeek off-peak rates (`peak` none) | `power.priceWindow = 'off_peak'` |
| `deepseek-flash-peak` | `deepseek`, `deepseek-flash`, `peak`, `deepseek-flash-peak` | model_ref peak regime | `power.priceWindow = 'peak'` |
| `gpt-6-luna` | `openai`, `gpt-6-luna`, `standard` | model_ref | none |
| `glm-5-3-flash` | `zai`, `GLM-5.3-Flash`, `standard` | model_ref | none |
| `gemini-3-8-flash` | `google`, `gemini-3-8-flash`, `standard` | model_ref | none |
| `gpt-6-2-sol` | `openai`, `gpt-6.2-sol`, `standard` | model_ref | none |
| `claude-sonnet-5-6` | `anthropic`, `claude-sonnet-5-6`, `standard` | model_ref | none |

Full list (in Customize, `#models`): all 9 `curatedRoutes` (adds `claude-haiku-5-5` and `local`) plus the 26 plan/local rows, keeping the existing tabs and `data-hc-field="route"` / `"plan-row"` handlers. When the selected route is not one of the seven chips, no chip is checked and CD-3.6 names the current route (CD-3.9 opens the full list).

Why the window side-effect matters: `buildEngineConfig` overrides a DeepSeek route's regime with `state.power.priceWindow` whenever power mode is on (engine lines 1699–1704). Without M2, a power user clicking "DeepSeek V4.1 Flash · peak hours" would keep paying off-peak rates. With M2, chip and window always agree; the two DeepSeek chips price at 114.79 vs 227.53 for Heavy (§0.4).

### 3.4 Control 3 → hosting mapping

| Tile | state | Engine | Total effect (everyday / heavy) |
|---|---|---|---|
| My existing computer | `hosting = {…, id: 'CFG-02', touched: true}` | `hosting_id: CFG-02`; $0 recurring, electricity 15 W × $0.1864/kWh = $2.04 | $6.68 / $114.79 |
| A cloud VPS | `hosting = {…, id: 'CFG-04', touched: true}` | `hosting_id: CFG-04`; $24 monthly, electricity included | $28.64 / $136.75 |
| (derived, no control) | `CFG-01` (occasional, untouched) or any CFG-03…08 from Customize | unchanged | — |

Checked derivation for rendering the tiles: `CFG-01` and `CFG-02` ⇒ "My existing computer" checked; `CFG-04` ⇒ "A cloud VPS" checked; any other host ⇒ neither checked, and a one-line note under the tiles: `Customized host: {hostingLabel} — change it under Customize my setup.` (open the note only when a non-primary host is active). Choosing a tile keeps `ownershipOptIn` unchanged and never clears advanced overrides (`advanced.enabled=false` keeps them inert anyway).

### 3.5 State machine (every transition)

| # | Trigger | State change | Notes / invariants |
|---|---|---|---|
| **U1** | Usage radio change to option `O` | `applyProfile(O.profile)` (resets `intensity:'typical'`, `background:null`, `activities:[]`), then `intensity = O.intensity`, `background = O.background` | `power.explicit`, `power.priceWindow`, `power.autonomousModel`, `power.schedule`, `power.touched`, `subscription`, `hosting`, `supporting`, `advanced`, `route`, `harness` untouched. Leaving `power_user` with `power.explicit=false` turns power mode off and hidden V3 inputs become inert (existing invariant). |
| **U2** | Usage radio re-selected on the already-selected option | Same as U1 (acts as "reset this preset") | Announce via existing live region. |
| **M1** | Model radio change to chip `R` | `route = curatedRoute(R)` | Workload/host/subscription unchanged. |
| **M2** | M1 when `R` starts with `deepseek-` | additionally `power.priceWindow = R === 'deepseek-flash-peak' ? 'peak' : 'off_peak'` | Does not set `power.explicit`. |
| **M3** | Full-list route/plan row chosen in Customize | existing handler; if route is DeepSeek with regime `peak`/`off_peak`, also set `power.priceWindow` to match (same rule as M2) | Keeps URL round-trips stable. |
| **H1** | Hosting tile chosen | `hosting = {…state.hosting, id: 'CFG-02' or 'CFG-04', touched: true}` | |
| **W1** | DeepSeek window changed in Customize to anything ≠ `off_peak` | `power.priceWindow = value; power.explicit = true` | CD-6.96 explains; makes the window apply for non-power profiles (engine only honours it when power is on). Setting it back to `off_peak` does not clear `explicit`. |
| **C1** | Any Customize edit (existing handlers) | existing transitions | Usage control re-derives; if state matches no option, no usage radio is checked and CD-3.4 shows. |
| **A1** | What-if "Apply" | existing `applyWhatIfState` | Re-derive controls. |
| **R1** | "Reset to preset" (`data-hc-reset`) | existing handler | |
| **L1** | Load from URL → localStorage → defaults | `decodeState` / `normalizeState` as today | Derive usage (exact tuple match on `profile` + `intensity`). Host tile derived per §3.4. |
| **X1** | "Copy scenario link" | existing `encodeState` | Must include `p`, `i`, `b`, `m`, `hst`, `pw`, `win` so a shared link restores the same preset; `h` stays for back-compat. |

Derivation function (new, pure, exported): `usageOptionFor(state)` → option id when `profile`, `intensity` match an option and `background` is `null`, the option's own value, or the profile default; otherwise `null`. Supplying `background:'daily'` for everyday is equivalent to `null`; supplying `'frequent'` for everyday is **not** the preset (→ `null`, CD-3.4 shown).

### 3.6 DOM / test hooks and accessibility

| Element | Hook | Notes |
|---|---|---|
| Usage group | `<fieldset data-hc-usage><legend>…</legend>` with `<input type="radio" name="usage" id="hc-usage-occasional" value="occasional" data-hc-field="usage">` + `<label for="hc-usage-occasional" class="hc-tile">` | Radio semantics give arrow-key navigation and single-select for free; `chipGroupHTML` is reused with new choice data. |
| Usage customised help | `[data-hc-usage-help]` | Rendered when `usageOptionFor(state) === null`; element stays in DOM with `hidden` otherwise. |
| Model group | `<fieldset data-hc-model>`; radios `name="model"` `data-hc-field="route"`; two row wrappers `[data-hc-model-group="budget"|"premium"]` | One radio group; visual grouping only. |
| Model summary | `[data-hc-model-current]` | CD-3.6, updates on render. |
| Full-list link | `<a href="#customize" data-hc-open="models">` | Opens the details and the nested `#models` panel, moves focus to the `#models` heading. |
| Hosting group | `<fieldset data-hc-hosting-quick>`; radios `name="hosting"` `data-hc-field="hosting-quick"` values `CFG-02`,`CFG-04`; note `[data-hc-hosting-custom]` | Kept distinct from the 8-card `data-hc-field="hosting"` radios inside Customize to avoid two controls writing the same field with different semantics in the same form; both handlers write `hosting.id`. |
| Result live region | `[data-hc-live]` with `aria-live="polite" aria-atomic="true"` | Contains **only** total, range and context line (short enough to announce). Everything else in the panel updates silently. |
| Total / range hooks | `[data-hc-total]`, `[data-hc-range]` | Keep existing hook names. |
| Included breakdown | `[data-hc-included]` rows `[data-hc-included-row="model"|"subscriptions"|"hosting"|"services"]` | |
| Cost driver | `[data-hc-driver]` | |
| Takeaways / what-ifs | `[data-hc-takeaways]`, `[data-hc-whatifs]` | Existing what-if hooks (`data-hc-whatif`, `data-hc-whatif-card`) kept. |
| Compare | `#compare`, `[data-hc-compare]`, `[data-hc-compare-heading]`, `[data-hc-compare-deck]`, rows `[data-hc-cmp-row]` with `[data-hc-cmp-value]` | Existing heading/deck hooks kept. |
| Focus after change on radios | none needed (radio keeps focus; re-render must not steal it — reuse `captureFocus`/`restoreFocus`) | Existing focus snapshot logic must include `name`+`value` for radios (it already does). |
| Reduced motion | no bar-width transition when `prefers-reduced-motion` | Existing stylesheet rule. |

### 3.7 Analytics

| Control | Event | Field | Value |
|---|---|---|---|
| Usage | `harness_cost_change` | `usage` | option id |
| Model chip | `harness_cost_route_change` | `route` | routeKey |
| Hosting tile | `harness_cost_change` | `hosting` | `CFG-02` / `CFG-04` |
| Customize open | `harness_cost_section_open` | — | `{ section: 'customize' }` (existing pattern) |
| Sub-panels | `harness_cost_section_open` | — | existing `data-hc-section` ids (`activities`, `models`, `autonomous`, `hosting-advanced`, `services`, `advanced`, `assumptions`) |

The dedupe/debounce wrapper and `harness_cost_view` shape stay byte-identical where the test pins them (§11.3).

---

## 4. Live results (`#your-monthly-cost`)

### 4.1 Placement and behaviour

- Desktop ≥ 1100 px: two-column grid inside `#build-your-setup` — controls left (min 0, ~56%), result right (~44%), `align-items: start`. Result column may be `position: sticky; top: 76px`; it must unpin at the end of `#build-your-setup` (natural behaviour of sticky inside a grid container).
- `< 1100 px` (including iPhone 390×844): single column, controls then result. **No sticky.** Result top must be ≤ controls top + 750 px for every usage option (A08 measures).
- Instant update: `render()` runs on every `change`/`input` (existing path). No Calculate button, no scroll, no anchor jump. Changing a control must never move focus or scroll.
- The result panel is the **only** place the selected scenario's monthly total appears. Nothing else on the page repeats it (no "Your typical usage" box, no second breakdown, no compare "current" total in a different format — the compare current row is part of the comparison, not a duplicate: see §5.6). A09 greps the page for the same total rendered twice outside the comparison and the editorial anchors table (which is explicitly different scenarios).

### 4.2 Precision rules

New pure formatter in `harness-cost-ui.js`:

```js
export function formatUsdWhole(value)   // < $1,000 → $ + Math.round with thousands separators; ≥ $1,000 → two significant figures (same as formatUsd)
export function formatUsdRangeWhole(low, high) // both endpoints via formatUsdWhole; if they render equal, low = floor-of-low, high = ceil-of-high
export function wholeDollarParts(parts, total) // allocate the rounded total across parts by largest remainder, ties in fixed order
```

- Primary total, range, included breakdown, takeaways, what-ifs, and comparison rows all use **whole dollars**. No `$6.68`, `$4.64`, `$2.04`, `$7.3 a month`, `$0.1864/kWh` in the primary area.
- Exact figures (`formatUsd`, `formatUsdExact`, `formatUsdRange`) remain inside `See the numbers`, Customize, the assumptions table, the plan "extra if already paid" (`$3.42`), and the editorial (unchanged research text keeps its exact figures).
- `wholeDollarParts` guarantees the four displayed included rows sum to the displayed total. Example (heavy): model 112.75, subs 0, host 2.04, services 0 → total 114.79 → `$113 + $0 + $2 + $0 = $115`. Example (occasional): model 0.31, host 2.04, total 2.35 → floors 0+2, target 2 → `$0 + $0 + $2 + $0 = $2`.
- Evidence labels and the `Prices checked Dec 24, 2026` chip keep their exact date text.

### 4.3 Included breakdown (mapping)

| Row (CD-4.8) | Engine fields | Notes |
|---|---|---|
| Model usage | `cost_usd.llm_api_expected + cost_usd.reliability_added` | reliability only non-zero with advanced on |
| Subscriptions | `cost_usd.fixed_subscription` | caption CD-4.9 |
| Hosting & electricity | `result.hosting_detail.total_monthly_usd` | includes recurring + electricity + hardware amortization when opted in |
| Additional services | `cost_usd.supporting_services` | caption CD-4.9 |

Sum of the four engine values equals `total_monthly_expected` exactly (verified for default, heavy, CFG-03+ownership, CFG-04+plan states). A08 asserts both the exact reconciliation (to the cent) and the whole-dollar reconciliation.

### 4.4 Cost-driver sentence

New pure helper `costDriver(result)` → `{ groupKey, label, share } | null`:
- Groups = existing `V3_GROUPS` (autonomous W09–W11, conversations W01–W02, scheduled W03–W05, research W06–W08). Amount per group = sum of `subtotal_expected_usd`; share = amount / `cost_usd.llm_api_expected`.
- Pick the largest group with amount > 0. If the model bill is 0 or no group has cost → null → CD-4.12.
- Display labels (CD-4.11): `autonomous` → `Autonomous work` (is), `conversations` → `Conversations and everyday questions` (make up), `scheduled` → `Scheduled work and memory` (makes up), `research` → `Research and editorial work` (makes up). Render with `formatPct` (whole percent).
- Expected: occasional 89% conversations, everyday 70% conversations, research 37% conversations, autonomous 89% autonomous, power 56% autonomous, heavy 59% autonomous (matches the addendum's 56% example).

### 4.5 `See the numbers` details

Contents, in order: exact cost lines (`costLinesHTML`, unchanged, still reconciling to the cent), per-activity breakdown from the existing breakdown builders (kept, no decimal frequencies promoted to the primary area — they are allowed here), link to "Detailed workload assumptions" in Customize, the evidence legend (`What does this mean?` CD-4.6). The `what-if` block is **not** duplicated here (it is in the main panel).

### 4.6 States

| State | Rendering |
|---|---|
| Loading (script not yet run) | Server-rendered default (`everyday`, DeepSeek Flash off-peak, existing computer): total `$7`, range `$4 – $11`, included rows, driver, 1 takeaway. Controls ship `disabled` and are enabled by the script (existing pattern). |
| No JS | Same static default + CD-4.21 paragraph + disabled controls; comparison static rows for the default scenario; Customize `<details>` present with its static content readable. |
| Empty (all activity units 0) | Panel still renders with the hosting/electricity total; CD-4.20 line replaces the cost driver; included rows show model `$0`; comparison shows the single-row caption or the plan row only if priced. |
| Invalid input (Customize field) | Existing notice mechanism (`#hc-notice`, `role=alert`, field `aria-invalid`), last valid state kept and rendered; CD-4.22 appended. |
| URL decode with unknown/out-of-range params | Existing `decodeState` notices kept verbatim in `#hc-notice`; estimator renders the normalised state. |
| Engine refuses (unpriced route, validation error) | Keep existing warnings/refusal path: `#hc-notice` shows the engine/validation message, the result panel shows `We can't price this setup yet — see the note above.` and hides total/range (never `$0`). |
| `prefers-reduced-motion` | no transition on bars/numbers |

---

## 5. Provider comparison centerpiece (`#compare`)

### 5.1 Purpose and shape

A single compact horizontal-bar table, recomputed from the visitor's current workload, host and route on every render. Each row: model name (title), optional short sub (CD-5.10/5.11), monthly estimate (whole dollars), delta tag, evidence tag, bar (linear width = exact total / max exact total, min-width 6 px). Rows sorted ascending by exact total. The current selection row is highlighted and tagged `Your selection`. No per-row cost/capability/capacity/infrastructure lines.

### 5.2 Row construction algorithm (new pure export `comparisonRows(state, result)`)

Inputs: normalised state + current result. All candidate totals computed through the engine (`compareModelRoutes` for other routes so tokens stay constant; `computeResults` with the state copy for window/subscription rows).

1. `current`: the selected route, total = `result.cost_usd.total_monthly_expected`, evidence `ESTIMATE` — or `CONDITIONAL` (plan allowance UNVERIFIED) when `state.subscription.enabled`, because the plan is counted as covering conversation work.
2. `deepseek_contrast`: one row, the other DeepSeek window — if the current route is `deepseek-flash` (off-peak) → `deepseek-flash-peak`; otherwise → `deepseek-flash` (off-peak). Title `DeepSeek V4.1 Flash · peak hours` / `· off-peak`; sub CD-5.11. Skipped only if it is the same route as current.
3. `deepseek_mixed`: only when `powerEnabled(state)` **and** current provider is `deepseek` **and** `(state.power.priceWindow ?? 'off_peak') !== 'mixed_uniform'`. Computed with `priceWindow='mixed_uniform'`. Title/sub CD-5.9 / CD-5.10.
4. `gpt-6-luna` (cheapest non-DeepSeek reference). Skipped if current.
5. `gpt-6-2-sol` (premium reference). Skipped if current.
6. `subscription` row:
   - if `state.subscription.enabled`: add `api_only` row = same state with `subscription.enabled=false`, titled `Same setup without your plan`, sub `API-only pricing for the same work.` — included only if its total differs from current by ≥ $1.
   - else: compute `interactive_api_equivalent` with `openai-plus-plan` enabled, `alreadyPaid:true`. If `interactive ≥ 20` (the Plus price) add the row `ChatGPT Plus + {current route label}` with that state's total, sub CD-5.8, evidence `CONDITIONAL` (computes for everyday 23.42, research 25.61, power 64.79, heavy 100.20; not for occasional or autonomous).
7. `glm-5-3-flash` (mid reference) — only if the list has fewer than 6 rows after step 6; else keep it for the all-routes details.
8. If still fewer than 6 rows, add the cheapest remaining curated route not already present (e.g. Gemini on `autonomous`).

Then:
9. **Dedupe:** group rows whose exact total is equal to the cent. Keep the first by the order above; append `Same estimate as {other label}` to the kept row (CD-5.12) and hide the duplicate. (Everyday: GPT-6 Luna hides Claude Haiku 5.5; GPT-6.2 Sol hides Claude Sonnet 5.6.)
10. **Drop no-change rows:** any row whose exact total equals the current row's exact total and is not the current row → drop (near-duplicate fix). Same for any row whose route object equals the current route object.
11. **Delta labels** (computed from exact totals against the current row): ratio = rowTotal / currentTotal. 0.90 ≤ ratio ≤ 1.10 → `about the same`; ratio > 1.10 → `{n}× more` with n = ratio; ratio < 0.90 → `{n}× less` with n = 1 / ratio. Formatting of n: **one decimal for n < 10, nearest integer for n ≥ 10, and a trailing `.0` is stripped** (so 1.98 → `2×`, 3.51 → `3.5×`, 13.64 → `14×`, 20.91 → `21×`). The delta is why whole-dollar rows that round to the same number (e.g. `$2` vs `$2` at Occasional) still read correctly. Worked examples: Heavy peak 227.53/114.79 = 1.982 → `2× more`; Heavy mixed 138.28/114.79 = 1.205 → `1.2× more`; Heavy Sol 2,399.71/114.79 = 20.905 → `21× more`; Heavy Luna 186.40/114.79 = 1.624 → `1.6× more`; Heavy plan 100.20/114.79 = 0.873 → `1.1× less`; Everyday Sol 91.09/6.68 = 13.64 → `14× more`; Power Sol 1,262.83/62.09 = 20.34 → `20× more`.
12. Sort ascending by exact total. Cap visible rows at 6; everything else (plus `claude-haiku-5-5`, `local`, peak/off-peak, all plans) is in the `All routes` details table.

### 5.3 Scenario matrix (exact expectations for A08/A09)

DeepSeek off-peak selected, existing computer, no plan. "Rows (display, delta)" in sorted order.

| Usage option | Exact totals in row order | Visible rows |
|---|---|---|
| Occasional | 2.35 current · 2.44 Luna · 2.65 peak · 2.97 GLM · 5.04 Gemini · 7.71 Sol | `$2` current · `$2` `about the same` · `$3` `1.1× more` · `$3` `1.3× more` · `$5` `2.1× more` · `$8` `3.3× more` |
| Everyday | 6.68 current · 8.47 Luna · 11.32 peak · 17.16 GLM · 23.42 Plus · 91.09 Sol | `$7` current · `$8` `1.3× more` · `$11` `1.7× more` · `$17` `2.6× more` · `$23` `3.5× more` (CONDITIONAL) · `$91` `14× more` |
| Research | 7.72 current · 10.19 Luna · 13.41 peak · 21.23 GLM · 25.61 Plus · 113.93 Sol | `$8`, `$10` 1.3×, `$13` 1.7×, `$21` 2.7×, `$26` 3.3× CONDITIONAL, `$114` 15× |
| Autonomous | 13.67 current · 21.92 Luna · 25.29 peak · 51.54 GLM · 151.16 Gemini · 256.82 Sol | `$14`, `$22` 1.6×, `$25` 1.9×, `$52` 3.8×, `$151` 11×, `$257` 19× |
| Power | 62.09 current · 64.79 Plus · 74.60 mixed · 98.04 Luna · 122.13 peak · 1,262.83 Sol | `$62`, `$65` CONDITIONAL about the same, `$75` 1.2×, `$98` 1.6×, `$122` 2×, `$1,300` 20× |
| Heavy | 100.20 Plus · 114.79 current · 138.28 mixed · 186.40 Luna · 227.53 peak · 2,399.71 Sol | `$100` CONDITIONAL 1.1× less, `$115` current, `$138` 1.2× more, `$186` 1.6× more, `$228` 2× more, `$2,400` 21× more |

More scenarios:

| State | Expected visible rows |
|---|---|
| Heavy, `gpt-6-2-sol` selected (existing computer) | `$100` Plus CONDITIONAL · `$115` DeepSeek off-peak · `$186` GPT-6 Luna · `$457` GLM-5.3 · `$1,400` Gemini · `$2,400` your selection |
| Heavy, cloud VPS (`CFG-04`) | Plus 122.16 (122.16) · current 136.75 · mixed 160.24 · Luna 208.36 · peak 249.49 · Sol 2,421.67 → visible in sorted order: `$122` CONDITIONAL `1.1× less` · `$137` your selection · `$160` `1.2× more` · `$208` `1.5× more` · `$249` `1.8× more` · `$2,400` `18× more` (GLM 478.90 and Gemini 1,406.72 in the all-routes details). |
| Everyday, subscription enabled (`openai-plus-plan`, already paid) | current `$23` (23.42) plus `Same setup without your plan` `$7` (6.68) and the other route rows; no `CONDITIONAL` row |
| Heavy, window changed to mixed | no `mixed` row (it is the current row); `deepseek_contrast` row is off-peak `$115` (`1.2× less`) |
| Current route `claude-haiku-5-5` (full list) | current `$8`; DeepSeek off-peak `$7`; peak `$11`; GLM `$17`; Plus `$23`; Sol `$91` (Luna dedupes to the current route and is dropped) |

### 5.4 Qualification and secondary detail

- CD-5.13 sits directly under the bars, always visible, both modes: `Token use is held constant and no model is marked "best". A price comparison is not a test of how well a model does the work.`
- CD-5.17 callout kept once (below the details, above the caption).
- CD-5.14 details: table CD-5.15 with every curated route (all 9, including `local` with CD-5.21) + any plan/subscription rows + range per route. Ranges per route use `formatUsdRange` (exact, this is the details area).
- CD-5.16 details: the existing four dimension cards (`dimensionCardsHTML`) for the **current selection only** — not per row (addendum §5).
- The comparison must recompute on every change to usage, model, host, subscription, window, workers, activities. A08 checks: after changing usage from Everyday to Heavy, the row set and the numbers match §5.3 (not "typical usage").
- Evidence label per row: `ESTIMATE` when the row's route is DeepSeek (priced route, not repriced) or `local`; `HYPOTHETICAL` when repriced at another model via `compareModelRoutes`; `CONDITIONAL` for plan rows and for the current row when a plan is enabled (§5.2 step 1). One caption line under the details table explains them once: `HYPOTHETICAL = the same tokens priced at another model. CONDITIONAL = assumes a plan covers conversation work (plans don't publish allowances).`

---

## 6. Advanced customization (`#customize`)

### 6.1 Container

`<details class="hc-section hc-customize" id="customize" data-hc-panel="customize">` placed immediately after `#compare`, before `#what-it-costs`. Summary CD-6.1 + status CD-6.2 + sub CD-6.3. Collapsed by default on every load and every URL state (the `<details>` open state is not part of the URL codec). Intro CD-6.4. It is not `display:none` when closed — a closed `<details>` is the standard disclosure and keeps content in the DOM for search/no-JS.

### 6.2 Visible vs collapsed

| Always visible (primary area) | Collapsed inside `#customize` |
|---|---|
| 3 controls, live total + range, included breakdown, cost driver, ≤2 takeaways, ≤2 what-if cards, `See the numbers`, `Copy scenario link` | Every other control and every assumption: activity editor, intensity, background, subscriptions + plan details + fallbacks, all models + plans/local, DeepSeek windows, autonomous queues/projects/sprints/workers/separate model/busy month/capacity, all 8 hosting cards + ownership + electricity overrides, supporting services, advanced assumptions (reliability/cache/token multiplier), detailed assumptions table |
| Immediate answer, comparison bars + qualification + all routes + assessment | Per-row assessments, per-route ranges, provenance |

### 6.3 Mapping every addendum §6 item to a home (no feature loss)

| Addendum §6 item | Where it lives now | Group in `#customize` |
|---|---|---|
| Specific activity frequencies | `#activities` editor (all rows, bands, custom, add/remove, reset) | `What your agent does` |
| Scheduled background work | background select (W03–W05 units) | `What your agent does` |
| Existing subscriptions | switch + plan select + paid switch + plan details + fallback share/model | `Subscriptions you pay for` |
| Separate models for conversations and autonomous work | `power.autonomousModel` control | `Autonomous work` |
| Continuous autonomous worker queues | queue hours/days/fill (`pq-*`) | `Autonomous work` |
| Long-horizon projects and overnight sprints | projects frequency (`pr-*`), sprint kind/size/duration/frequency (`sp-*`) | `Autonomous work` |
| Parallel workers | worker bucket (`wk-*`) | `Autonomous work` |
| Advanced hosting options | all 8 CFG cards, ownership amortization, electricity line, watts/rate overrides | `Where it runs` |
| Additional search and supporting service costs | supporting mode + volumes + allowances | `Search and supporting services` |
| DeepSeek pricing windows | window panel + custom schedule (weekday/time/zone/duration) | `DeepSeek pricing window` |
| Detailed workload assumptions | assumptions table + intensity note + electricity rate + provenance | `Detailed workload assumptions` |
| (preserved) Busy month ×2.2 + capacity/queue runway | busy-month card, capacity panel | `Autonomous work` |
| (preserved) Reliability/retry, cache share/write, token multiplier | advanced panel fields | `Advanced assumptions` |
| (preserved) V3 switch for non-power profiles | `Power-user controls` switch at the top of `Autonomous work` | `Autonomous work` |

### 6.4 Visibility rules inside `#customize`

| Panel | When rendered/active |
|---|---|
| What your agent does | always |
| Subscriptions you pay for | always |
| All models and payment options | always |
| DeepSeek pricing window | always visible; helper CD-6.96 explains it switches power controls on |
| Autonomous work | always visible. When `powerEnabled` is false the group shows the `Power-user controls` switch first, with its existing explanatory help, and the queue/project/sprint/worker/separate-model/busy-month/capacity controls render collapsed under it (as today: they only take effect when the switch is on). |
| Where it runs | always. All 8 hosting cards (primary order + more), ownership checkbox, electricity line. Watts/$/kWh overrides sit inside `Advanced assumptions` as today, but are available with advanced on regardless of power mode (§0.2). |
| Search and supporting services | always visible inside `Advanced assumptions`? **No:** it is its own group, active when the `Use advanced assumptions` switch is on (it is one of the advanced overrides today); the group shows the mode control and, when advanced is off, a one-line note `Turn on "Use advanced assumptions" to change these.` |
| Advanced assumptions | always; master switch CD-6.97/6.98 (existing `data-hc-field="advanced"` switch); fields rendered disabled/inert while off |
| Detailed workload assumptions | always |

Hidden-state rule (tested): with `advanced.enabled=false`, changing any advanced field (watts, rate, electricity override, supporting mode/volumes, cache, reliability, token multiplier) leaves the headline total unchanged to the cent, for every usage option. This is today's D5 invariant; the only change is the removed `powerOn &&` gate.

### 6.5 Power preset auto-population (testable)

After clicking `power` or `heavy` (U1) with `power.touched` all false, no extra questions are asked: the autonomous workload comes from the profile's preset rows. Verified helper behaviour on `6e715a7`:

- `queueAssignment(state)` → `null` (the queue control shows "using the preset"); the preset rows carry W09 ×189/mo (`power`) and ×378/mo (`heavy`, intensity ×2).
- `sprintAssignment(state)` → profile default 1.3/mo (`power_user`), `presetWorkloadUnits('power_user','W10')` → 7.3/mo; the calculated rows are 1.3 and 7.3 for `power` and 2.6 and 14.6 for `heavy` (intensity scales un-edited preset rows).
- `powerWorkers(state)` → `5_9` for both.

A05 must not add a wizard or extra questions, and must not change how the power controls display preset values (they show the profile preset until the visitor edits a field, which sets `touched` and overrides the preset). The spec's requirement is only that selecting `power`/`heavy` produces a substantial autonomous workload with zero further input, which the preset rows already do (§0.4: $62.09 and $114.79).

### 6.6 URL and persistence

`encodeState` must round-trip: usage preset (`p`+`i`+`b`), route (`m`), host (`hst`), window (`win`/`pw`), autonomous model (`am`), queue/projects/sprint (`q`,`pr`,`sp`,`wk`), subscription (`s`,`plan`,`paid`), advanced (`adv`, `fb`, `fbm`), activities (`acc`). No new params are strictly required; if A03 adds a `u` param for usage it must be optional and ignored by old links. `localStorage` key `nfdl.harness.state.v1` unchanged.

---

## 7. Recommendations and breakdown simplification

### 7.1 Breakdown

- One breakdown: the four included rows in the result (CD-4.7 – CD-4.10), plus the cost-driver sentence (§4.4) and the `See the numbers` details (per-activity, exact). No second `#bill-breakdown` section, no repeated monthly total.
- Per-activity detail stays available in `See the numbers` (existing breakdown rows, share bars, frequency phrases) and in the assumptions table. Decimal frequencies (`7.3 a month`) may appear **only** there.

### 7.2 Recommendations (new pure export `recommendations(state, result)`)

Returns 0–2 `{key, text}` items. Rules evaluated in this order, each only when its condition holds; take the first two. All values computed from `result`/engine comparisons; no qualitative model claims.

| Order | Key | Condition | Text (CD-4.30) |
|---:|---|---|---|
| 1 | `premium_route` | current route is `gpt-6-2-sol`, `claude-sonnet-5-6` or `gemini-3-8-flash`, and repriced DeepSeek off-peak total is ≤ 2/3 of the current total | `You picked a premium model: about {n}× what the same work costs on DeepSeek V4.1 Flash off-peak.` |
| 2 | `autonomous_cheapest` | autonomous share ≥ 40% of the model bill, current route is DeepSeek off-peak, GPT-6.2 Sol repricing exists and is ≥ 1.5× the current total | `Autonomous work is {share} of your model bill. DeepSeek V4.1 Flash is the cheapest route here — about {n}× less than GPT-6.2 Sol for the same tokens.` |
| 3 | `autonomous_generic` | autonomous share ≥ 40%, rule 2 did not fire | `Autonomous work is {share} of your model bill — the part where the model choice matters most.` |
| 4 | `deepseek_peak` | current route is DeepSeek priced at peak (`deepseek-flash-peak` or window `peak`), and the off-peak total is ≥ 10% lower | `Peak-hour DeepSeek pricing is double off-peak. The same work off-peak is about {save}% less.` |
| 5 | `subscription_plus_api` | subscription enabled, autonomous share > 0, incremental > 0 | `A plan can cover your conversations; autonomous work stays on the API. This estimate is {total} a month, of which {extra} is on top of the plan.` |
| 6 | `hosting_biggest` | host not `CFG-01`/`CFG-02`, and hosting+electricity share ≥ 25% of the total | `Hosting is {share} of your monthly bill — the line you control most.` |
| 7 | `existing_computer` | host `CFG-01` or `CFG-02` | `Your existing computer is enough for this workload: hosting adds only {electricity} a month of electricity.` |

Expected default outputs: occasional → `existing_computer` only; everyday → `existing_computer` only; research → `existing_computer`; autonomous → `autonomous_cheapest`, `existing_computer`; power → `autonomous_cheapest`, `existing_computer`; heavy → `autonomous_cheapest`, `existing_computer`; heavy + GPT-6.2 Sol → `premium_route`, `autonomous_generic`; everyday + VPS → `hosting_biggest`; everyday + Plus → `subscription_plus_api`, `existing_computer`.

### 7.3 Detailed assessments

The four dimension cards (cost, capacity, capability, infrastructure) stay exactly as they are (same builders) and appear only inside `#compare` → CD-5.16 details for the current selection. No text removed.

### 7.4 What-if cards

`whatIfs()` keeps its candidate generators; add the guards:

- Compute the exact candidate total for each card (already done for most; extend to `cheaper_host` and `double_autonomous`).
- **No-change guard:** drop the card if `|candidateTotal − currentTotal| < 1.00`. (Fixes `$135 → $135` and any penny-level suggestion.)
- **Config-equality guard:** drop `autonomous_offpeak` when `state.power.autonomousModel` already resolves to DeepSeek Flash off-peak (provider/model/regime equal).
- **Dedupe:** if two surviving cards have the same candidate total to the cent, keep the earlier one in the order `double_autonomous`, `autonomous_offpeak`, `all_offpeak`, `cheaper_host`, `all_offpeak_continuous`, `cheaper_model`.
- **Copy:** every card quotes the **total monthly estimate** on both sides (CD-4.17). `double_autonomous` becomes `Double just your autonomous workload: {total} → {newTotal} a month (same prices, twice the autonomous work).`
- **Cap:** render at most 2 cards (was 3).
- Expected after fix (states from A01 §4): `?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash` → one card `cheaper_model` `$135 → $115`; no `autonomous_offpeak`, no `$135 → $135`. Heavy + DeepSeek off-peak → `all_offpeak_continuous` `$115 → $138`. Everyday + GPT-6.2 Sol → `cheaper_model` `$91 → $7`. Default → no cards.

### 7.5 Subscription copy consolidation

One interactive explanation (CD-6.95 in `Subscriptions you pay for`), one row sub (CD-5.8), one details note (plan allowance unverified), one editorial section (`#api-vs-subscription`, unchanged), one FAQ answer (unchanged). Delete the other duplicated strings listed in CD-8.10. Target: ≤ 3 occurrences of "plan" coverage caveats in the interactive area (was 19 text matches on the page).

---

## 8. Addendum §9 fix list with acceptance checks

Each item: what changes, and the exact check A08 (automated) / A09 (manual) runs.

| # | Addendum §9 issue | Fix in this spec | Acceptance check |
|---:|---|---|---|
| 9.1 | Comparisons use the wrong workload ("typical usage") | Compare deck is computed (CD-5.2) with no intensity/usage words; row set recomputed per state (§5.2). String `typical usage` deleted everywhere (CD-8.10). | **AC-9.1** `?p=autonomous_developer&i=heavy` → compare deck equals `Same workload, same computer, same tokens — priced at each model's list rates.`; Heavy-off-peak scenario total in compare equals the headline total ($115 vs $115); no node in `#compare` contains the substring `typical usage`. A09 visual check on the same URL. |
| 9.2 | Near-duplicate comparisons (GPT-6.2 Sol & Claude Sonnet both $91; selecting one duplicates the current row) | Dedupe by exact total (§5.2 step 9) + route equality (§5.2 step 10) + same-estimate footnote CD-5.12. | **AC-9.2a** default everyday compare renders GPT-6.2 Sol with footnote `Same estimate as Claude Sonnet 5.6` and exactly one $91 row. **AC-9.2b** selecting GPT-6.2 Sol removes the extra Sol row; `Your selection` appears once. **AC-9.2c** no two visible rows have equal exact totals. |
| 9.3 | What-if that produces no change ($141 → $141) | §7.4 no-change and config-equality guards, total-based copy, cap 2. | **AC-9.3a** `?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash` → no card whose before and after totals are equal; exactly one card (`cheaper_model`, `$135 → $115`). **AC-9.3b** for every preset × every non-DeepSeek route: no rendered what-if card has equal before/after, and every card's after-total equals the total after clicking Apply (same computation). |
| 9.4 | Repeated subscription explanations | §7.5. | **AC-9.4** count of subscription-coverage explanation strings in the interactive area (`#build-your-setup`, `#compare`, `#customize` closed text, `#your-monthly-cost`) ≤ 3; `#api-vs-subscription` and FAQ still present; removed strings absent. |
| 9.5 | Technical workload descriptions prominent (`7.3 a month`, duplicated "Work through a problem") | Control 1 presets hide all counts; intensity help deleted; decimal frequencies only in `See the numbers`/Customize. | **AC-9.5** the visible text of `#build-your-setup` (controls + result panel, details closed) matches no `/\d+\.\d+ a month/`, no `tokens`, no `sessions`, no `a month` frequency counts. A09 reads the primary area as a first-time visitor. |
| 9.6 | Excessive precision | §4.2 (`formatUsdWhole`, `wholeDollarParts`). | **AC-9.6** primary result text for the six presets equals `$2, $7, $8, $14, $62, $115`; no `$x.yy` or `$x.yyzz` in the visible primary area; exact values still present in `See the numbers`. |
| 9.7 | Ambiguous label "Who runs the model?" | Deleted. Primary legend `Which model?`; full list heading `All models and payment options` (CD-6.30); control 3 remains `Where will it run?`. | **AC-9.7** the string `Who runs the model?` appears nowhere in `src/` or the built HTML. |
| 9.8 | Harness selection has no cost effect | Harness fieldset removed; `harness` stays in state/URL; title and editorial keep both names. | **AC-9.8** the primary estimator has no harness control; `?h=hermes` still decodes and totals are identical ($6.68); the h1 contains `OpenClaw & Hermes`; `#why-bills-differ` still explains they cost the same per token. |
| 9.9 | Controls with no cost effect (CFG-01 vs CFG-02 identical) | Primary host tiles are only CFG-02 and CFG-04, whose totals differ ($6.68 vs $28.64); CFG-01 remains in Customize labeled as a hosting option. | **AC-9.9** two primary host tiles produce different totals for the default scenario; the two quick-tile labels match CD-3.40. |
| 9.10 | Price comparison rows carrying a full four-dimension assessment | Rows have name, total, delta, evidence, bar only; assessments behind CD-5.16. | **AC-9.10** no visible comparison row contains `Capacity`, `Capability`, `Infrastructure` or `Well suited`; `[data-hc-dims]` exists only inside a closed `<details>`; capability/capacity/infrastructure verdicts still reachable and unchanged. |
| 9.11 | Subscription card shown with no subscription chosen | Plan row only fires on the `interactive ≥ plan price` rule (§5.2 step 6) and is labelled CONDITIONAL with its sub; not shown for occasional/autonomous. | **AC-9.11** default everyday shows the CONDITIONAL row; occasional shows none; each CONDITIONAL row carries CD-5.8 and the legend defines CONDITIONAL. |
| 9.12 | Duplicate monthly total in multiple formats | §4.1 single total placement; exact figures only in details. | **AC-9.12** the strings `$6.68`, `$4.64`, `$2.04`, `$3.79 – $11.36` appear in the primary area only inside the closed `See the numbers` details (or not at all before opening); the default total appears once as `$7`. |

---

## 9. Editorial, SEO and unlisted preservation

### 9.1 What moves, what changes

| Section | Action | Heading |
|---|---|---|
| `#what-it-costs` | Moved up to position 6 ("Real-world usage examples"); gains the measured card (CD-7.4–7.6); the measured paragraph is replaced by CD-7.7 (adds the scope qualification) | **KEEP** `What it costs to run a harness` |
| `#why-bills-differ` | Stays below the tool (position 7) | KEEP |
| `#autonomous-work` | KEEP; one sentence edited (CD-8.3) | KEEP |
| `#caching` | KEEP | KEEP |
| `#api-vs-subscription` | KEEP, now the single authoritative plan explanation | KEEP |
| `#forgotten-costs` | KEEP | KEEP |
| `#suitability` | KEEP | KEEP |
| `#limitations` | Moved below `#suitability` | KEEP |
| `#reference` | KEEP (link from CD-6.30 caption as today) | KEEP `Price reference` |
| `#how-built` | KEEP | KEEP |
| `#faq` | KEEP verbatim (FAQPage schema parity is asserted by tests) | KEEP |
| Orbit CTA, newsletter, related reading | KEEP | KEEP |

No research paragraph other than CD-7.7 and the one sentence in CD-8.3 may be reworded. The research tables, prices and sources are unchanged.

### 9.2 Metadata / schema / unlisted checklist

- `pageTitle`, `pageDescription`, canonical `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/`, OG image + alt, `WebApplication` JSON-LD, `FAQPage` JSON-LD (built from `faqEntries()`), `noindex, nofollow` via `<BaseHead noindex={true} />`: **unchanged**.
- `HIDDEN_PATHS` includes the path; sitemap has 0 entries; Tools nav has only DeepSeek Pricing; no link from any other page to the calculator; no link on the page to itself except in-page anchors; no link added from the calculator to blog posts beyond what exists today.
- Heading structure: exactly one `<h1>` (the existing one). Section `<h2>`s as listed. No `<h2>` inside the estimator other than `Estimate your monthly cost` and `Your monthly cost` (the result panel heading), so the outline stays shallow.
- Image budget: no new images; hero unchanged; reuse existing CSS classes; no new fonts.
- `npm run build` must pass the canonical gate and image-budget gate; `npm test` must show only the known pre-existing `tests/popup-route-coverage.test.mjs` failure.

---

## 10. Acceptance plan (addendum §11 → concrete tests for A08/A09)

Personas for A09 (as the addendum requires): **P1 first-time visitor** (never ran OpenClaw/Hermes, doesn't know API pricing), **P2 everyday OpenClaw user** (personal assistant, daily briefings), **P3 experienced Hermes power user** (queues, sprints, parallel workers). Each persona run on iPhone 390×844 and desktop 1440×900, against the built branch page served locally (and the live page for the "before" comparison).

| Addendum §11 criterion | How A08 proves it (automated) | How A09 proves it (manual evidence) | Pass threshold |
|---|---|---|---|
| 1 · Understands the general cost within 10 s | Static test: `#the-answer` contains `$6–$200`, `$49`, `$131`, and the four qualification phrases; `#the-answer` precedes `#build-your-setup` in the HTML; hero CSS `max-height` ≤ 42vh at ≥1024px | First-viewport screenshot (desktop + iPhone) with `#the-answer` fully visible; P1 answers "roughly what does it cost?" after ≤ 10 s without scrolling, answer judged correct if it names a low-to-moderate monthly range and that premium costs more | Answer visible in first viewport on both; P1 correct without interaction |
| 2 · Estimates own monthly cost within 30 s | Pure test: applying each usage option yields the §0.4 totals and ranges; UI test: three controls render, result region updates synchronously on change | P2/P3 screen recordings/time-stamps: click one usage option, optionally one model/host, read the total; ≤ 30 s from page load | ≤ 30 s, correct reading of the total for their described usage |
| 3 · Default experience ≈ 3 meaningful controls | DOM test on built HTML: `#build-your-setup` before `#your-monthly-cost` contains exactly 3 `<fieldset data-hc-*>` (usage/model/hosting), 15 radios, 0 `<select>`, 0 switches, 0 submit buttons, 0 harness inputs | Visual: A09 counts what is visible above the fold and in the estimator | Exactly 3 controls visible; no other decision required |
| 4 · Changing a primary setting updates the result immediately | UI/e2e test: dispatch `change` on usage/model/hosting radios and assert total/range/breakdown/comparison update in the same task, no navigation, no scroll, no button | Interactive test on iPhone: tap each control and observe the total change without scrolling to another section (result within one screen of the last control) | Instant, no button, no scroll; A09 screenshots before/after each tap |
| 5 · Comparing DeepSeek with premium models takes minimal effort | Pure tests for §5.3 matrix (all visible rows, totals, deltas, evidence tags); static HTML contains the default comparison rows | P1/P2/P3 asked "what would the same work cost on a premium model?" — should answer from the comparison without opening details | Answered from the visible comparison, no interaction needed |
| 6 · No tokens or sessions knowledge needed | Text test: visible primary area contains none of `token`, `session`, `context window`, `cache`, `K tokens`, per-million prices; CD-3.20 descriptions and CD-3.40 assumptions contain none | P1 reads the page; A09 notes any jargon question | No jargon in the primary flow; P1 can explain the controls in their own words |
| 7 · Advanced configuration accessible, not overwhelming | Static test: `#customize` exists as one `<details>` (closed) after `#compare`; every §6 control id/field present inside it; closed by default in built HTML; all existing advanced URLs still produce their values | P1 does not open Customize and still gets an answer; P3 opens it and finds activities, queues, sprints, workers, separate autonomous model, windows, hosting options, supporting services, assumptions | P1 unaffected; P3 finds each item without help (A09 checklist of the §6 list) |
| 8 · Power users can still describe substantial autonomous workloads | Pure tests: `occasional/everyday/research/autonomous/power/heavy` produce §0.4 values; power/heavy auto-populate queue/projects/sprints; custom URL `?p=power_user&i=heavy&q=…&win=mixed_uniform` round-trips; hidden V3 inputs inert when power off; busy month ×2.2 preserved | P3 models their real setup (continuous queue, multiple projects, overnight sprint, parallel workers, separate autonomous model) through Customize and reads a total; compared with today's page for the same URL | Same numbers as today for the same URL; P3 can describe their workload fully |
| 9 · Estimates keep mathematical integrity and qualifications | Engine tests untouched (353); new UI tests for `formatUsdWhole`, `wholeDollarParts`, `costDriver`, `comparisonRows`, `recommendations`, `whatIfs` guards; totals vs engine exact; qualification strings present (token-constant, plan UNVERIFIED, reconstructed model spending not complete operating cost, ESTIMATE/HYPOTHETICAL/MEASURED labels) | A09 checks every number on screen against the engine outputs in §0.4/§5.3 and verifies the caveat text is readable, not hidden in a details | Zero arithmetic mismatches; every measured/hypothetical/conditional figure labelled |
| 10 · Works especially well on iPhone (390×844) | Responsive CSS assertions: no `position: sticky` in calculator on `<1100px`; touch targets ≥ 44 px for all primary controls (tiles/chips/radios labels); no horizontal overflow; result top ≤ controls top + 750 px | iPhone screenshots: first viewport, estimator + result, comparison, Customize closed/open, measured examples; tap through all 6 usage options, 7 models, 2 hosts; check the comparison bars render and the page never blocks content | No sticky obstruction, ≥44 px targets, no overflow, result reachable in one short scroll, all controls usable one-handed |

A09 deliverable: a before/after screenshot pack (desktop 1440×900 and iPhone 390×844) for each persona journey plus a criterion-by-criterion pass/fail table citing the A08 test names.

---

## 11. Implementation notes for A03–A08

### 11.1 New pure exports in `src/lib/harness-cost-ui.js` (suggested, names are the contract)

| Export | Purpose | Defined in |
|---|---|---|
| `USAGE_OPTIONS` | frozen six-option table (§0.3, CD-3.20) | §3.2 |
| `usageOptionFor(state)` | option id or null | §3.5 |
| `applyUsageOption(state, optionId)` | pure U1 transition | §3.5 |
| `formatUsdWhole(value)`, `formatUsdRangeWhole(low, high)`, `wholeDollarParts(parts, total)` | precision rules | §4.2 |
| `includedBreakdown(result)` | four rows with exact + whole values | §4.3 |
| `costDriver(result)` | top group + share | §4.4 |
| `recommendations(state, result)` | ≤ 2 takeaways | §7.2 |
| `comparisonRows(state, result)` | visible rows + all-routes rows | §5.2 |
| `comparisonHTML(state, result)` | bar table + details | §5.4 |

Server (`.astro` frontmatter) must render the same static snapshot using these helpers so no-JS output matches the client's first render exactly (existing pattern).

### 11.2 Files expected to change

| File | Change |
|---|---|
| `src/lib/harness-cost-ui.js` | new exports, rewritten primary builders, compare builder, new what-if guards, relocated V3 builders untouched in behaviour, `effectiveState` advanced gate (§0.2), copy tables updated |
| `src/pages/tools/ai-harness-cost-calculator.astro` | section order + markup (§1.3), client `render()` regions, new handlers U1/M1/H1/W1, `data-hc-open` for `customize`/`models`, analytics fields, noscript paragraph, metadata untouched |
| `src/styles/ai-harness-cost-calculator.css` | `.hc-answer`, `.hc-estimator-grid`, `.hc-tile`, `.hc-cmp-bars`, `.hc-included`, `.hc-customize`; hero cap; sticky only inside desktop grid; touch targets ≥ 44 px; reduced motion |
| `tests/harness-cost-*.test.*` | update only the copy/behaviour assertions listed in §11.3; add the new pure tests for §0.4/§5.3/§7.2/§7.4 |
| `research/addendum/REDESIGN-SPEC.md`, `COPY-DECK.md` | this spec, committed for A03–A08 convenience (wiki copy is authoritative) |

Do **not** touch: `harness-cost-engine.js`, `harness-cost-data.js`, `harness-cost-deepseek.js`, `src/consts.ts`, `BaseHead.astro`, site Header, `scripts/check-canonical-build.mjs`, `deepseek-usage-windows.*`.

### 11.3 Existing tests that will legitimately need updating (and how)

These assertions are coupled to the old UI; A03–A07 update them together with the implementation, and A08 confirms no others changed.

| File | Assertion (approx. line) | Why | Update to |
|---|---|---|---|
| `tests/harness-cost-accessibility.test.js` | 57–58: legends `Which harness do you run?`, `What do you use your agent for?` | controls removed | assert new legends (`How do you use your agent?`, `Which model?`, `Where will it run?`) and assert the harness legend is absent |
| `tests/harness-cost-accessibility.test.js` | 333: `'$6.68'`, `'$3.79'`, `'$11.36'` in built body | primary now whole dollars | `$7`, `$4 – $11` in the result; exact strings still present in the built HTML inside the `See the numbers` details / assumptions table |
| `tests/harness-cost-static-content.test.js` | 73: `$6.68`, `$3.79 – $11.36`, `$4.64`, `$2.04`, `Prices checked Dec 24, 2026`, `Personal assistant`, `DeepSeek V4.1 Flash (off-peak)` | primary copy changes | keep the date, `DeepSeek V4.1 Flash (off-peak)`, exact values (now in details/assumptions), add `$7`, `$4 – $11`, `$6–$200`, `$49`, `$131` |
| `tests/harness-cost-static-content.test.js` | 155: `Is this setup a good fit?`, verdict strings, `Compare configurations` | compare section rebuilt | assert new compare heading/deck/qualification + that the verdicts live inside a closed `<details>` |
| `tests/harness-cost-ui.test.js` | 760: `intro.heading === 'Compare configurations'` | new heading | CD-5.1 |
| `tests/harness-cost-remediation.test.js` | 244–253: `resultsLiveHTML` structure | live region now total/range/context only | keep the `<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true">` wrapper assertion; adjust content assertions |
| `tests/harness-cost-acceptance.test.js` | E2E matrix around lines 171–181, 905 (`harness → hermes (no cost change)`) | harness control gone | keep the pure-state invariants (harness never changes cost) via `defaultState({harness})`; the UI step for harness is removed from the acceptance matrix, replace with a usage-option step |
| `tests/harness-cost-analytics.test.mjs` | field enum | new `usage` field | allow `usage`; view event regex unchanged |

All engine tests (`tests/harness-cost-engine.test.js`), the 6.68 pure expectations in `harness-cost-ui.test.js` (lines 246–251, 293–295, 549–560, 595, 616), and all hidden-input inertness tests must pass **unchanged**.

### 11.4 Order of work suggestion

1. A03: pure helpers + §0.4 tests, then markup/handlers for §1–§4 (hero cap, answer, estimator, live result), keep old sections temporarily hidden? No — one branch step: move/delete old primary controls in the same change; update the tests listed above.
2. A04: `comparisonRows`/`comparisonHTML` + §5.3 tests; compare section placement.
3. A05: `#customize` restructure, advanced gate change, window side-effect W1, presets auto-population tests.
4. A06: included breakdown/driver/takeaways/what-if guards in the result; editorial reorder; measured card + CD-7.7; delete duplicate subscription copy; `#limitations` move.
5. A07: §8 AC-9.x checks as tests.
6. A08: full regression, a11y, responsive, build gate, touch targets, screenshots.

---

## 12. Wireframe sketches

### 12.1 Desktop 1440×900, default load (above the fold)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Header (sticky, 59px, Tools ▸ DeepSeek Pricing only)                         │
├──────────────────────────────────────────────────────────────────────────────┤
│  [ winged lobster hero — capped ~42vh, full-bleed ]                          │
├──────────────────────────────────────────────────────────────────────────────┤
│  TOOLS / AI AGENT COSTS                                                      │
│  AI harness cost calculator: OpenClaw & Hermes                               │
│  What does it actually cost to run OpenClaw or Hermes? …                     │
│                                                                              │
│  ┌─ #the-answer ──────────────────────────────────────────────────────────┐  │
│  │ Running OpenClaw or Hermes with DeepSeek costs roughly $6–$200 a month.│  │
│  │ It depends on how much work you hand it. Premium models cost …         │  │
│  │                                                                        │  │
│  │ MY OWN MEASURED SPENDING                                               │  │
│  │ About $49 a month averaged over 90 days — $131 a month at the December │  │
│  │ 2026 run rate (first 23 days).                                         │  │
│  │ Measured model spending, reconstructed from my local Hermes and        │  │
│  │ OpenClaw ledgers at dated list prices. It excludes subscriptions,      │  │
│  │ hosting, hardware and other extras, and it is not a complete operating │  │
│  │ cost.                                                                  │  │
│  │ [Estimate your own setup ↓]     Based on 90 days … prices checked Dec  │  │
│  │                                 24, 2026 · How these numbers were built›│  │
│  └────────────────────────────────────────────────────────────────────────┘  │
```

### 12.2 Estimator + live result (desktop two columns)

```
┌─ Estimate your monthly cost ─────────────────────────────────────────────────┐
│ Three choices. The estimate updates as you change them.                      │
│                                                                              │
│ ┌─ How do you use your agent? ─────────────┐ ┌─ Your monthly cost ─────────┐ │
│ │ ( ) Occasional use                       │ │                             │ │
│ │     A few questions a week. Nothing runs │ │     $7   / month            │ │
│ │     in the background.                   │ │   Estimated range           │ │
│ │ (•) Everyday personal assistant          │ │   $4 – $11 a month          │ │
│ │     Daily briefings, reminders, …        │ │                             │ │
│ │ ( ) Regular research and creative work   │ │ Everyday personal assistant │ │
│ │ …                                        │ │ · DeepSeek V4.1 Flash       │ │
│ │ ( ) Autonomous coding and project work   │ │ (off-peak) · Existing       │ │
│ │ ( ) Power user                           │ │ computer                    │ │
│ │ ( ) Heavy power user                     │ │ [ESTIMATE] prices checked … │ │
│ └──────────────────────────────────────────┘ │                             │ │
│ ┌─ Which model? ───────────────────────────┐ │ WHAT'S INCLUDED             │ │
│ │ Budget                                   │ │ Model usage          $5     │ │
│ │ (•) DeepSeek V4.1 Flash · off-peak       │ │ Subscriptions        none   │ │
│ │ ( ) DeepSeek V4.1 Flash · peak hours     │ │ Hosting & electricity $2    │ │
│ │ ( ) GPT-6 Luna · OpenAI                  │ │ Additional services  free   │ │
│ │ ( ) GLM-5.3 Flash · Z.ai                 │ │ Rounded to whole dollars.   │ │
│ │ Premium                                  │ │                             │ │
│ │ ( ) Gemini 3.8 Flash · Google            │ │ Conversations and everyday  │ │
│ │ ( ) GPT-6.2 Sol · OpenAI                 │ │ questions are 70% of your   │ │
│ │ ( ) Claude Sonnet 5.6 · Anthropic        │ │ estimated model bill.       │ │
│ │ All models and payment options ›         │ │                             │ │
│ └──────────────────────────────────────────┘ │ WHAT THIS MEANS FOR YOU     │ │
│ ┌─ Where will it run? ─────────────────────┐ │ • Your existing computer is │ │
│ │ (•) My existing computer                 │ │   enough … $2 of electricity│ │
│ │     Stays on when work is due. About $2  │ │                             │ │
│ │     /month of electricity.               │ │ WAYS TO LOWER THIS BILL     │ │
│ │ ( ) A cloud VPS                          │ │ (0–2 cards)                 │ │
│ │     2 vCPU / 4 GB, $24/month, electricity│ │                             │ │
│ │     included.                            │ │ See the numbers ›           │ │
│ │ More options … are under Customize.      │ │ Copy scenario link          │ │
│ └──────────────────────────────────────────┘ └─────────────────────────────┘ │
│ Customize my setup ↓                                                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 12.3 Provider comparison centerpiece

```
┌─ What the same work costs on other models ───────────────────────────────────┐
│ Same workload, same computer, same tokens — priced at each model's list rates.│
│                                                                              │
│ Estimated monthly cost                                                       │
│                                                                              │
│   [Your selection] DeepSeek V4.1 Flash · off-peak        $115  ESTIMATE      │
│   ████                                                        1.2× more      │
│   DeepSeek V4.1 Flash · mixed hours                      $138  ESTIMATE      │
│   █████                                                      1.6× more      │
│   GPT-6 Luna · OpenAI                                    $186  HYPOTHETICAL  │
│   ██████                                                     2× more        │
│   DeepSeek V4.1 Flash · peak hours                       $228  ESTIMATE      │
│   ████████                                                  4× more         │
│   GLM-5.3 Flash · Z.ai                                   $457  HYPOTHETICAL  │
│   ███████████████                                           21× more         │
│   GPT-6.2 Sol · OpenAI                                $2,400  HYPOTHETICAL  │
│   ██████████████████████████████████████████████████ (max)                  │
│                                                                              │
│ Token use is held constant and no model is marked "best". A price comparison │
│ is not a test of how well a model does the work.                             │
│  ▸ All routes and the numbers behind them ›                                  │
│  ▸ Capacity, capability and infrastructure for your selection ›              │
│ Price isn't the whole story. …   Estimates use dated list prices; …          │
└──────────────────────────────────────────────────────────────────────────────┘
```

### 12.4 Customize my setup (closed / open)

```
▸ Customize my setup           Everyday personal assistant · DeepSeek V4.1 Flash (off-peak) · Existing computer
  Activities, subscriptions, models, autonomous workers, hosting, services and assumptions.
```

```
▾ Customize my setup           Everyday personal assistant · DeepSeek V4.1 Flash (off-peak) · Existing computer
  Everything here is optional. The estimate above already includes realistic defaults …
  ▸ What your agent does                     7 activities · Typical
  ▸ Subscriptions you pay for                none
  ▸ All models and payment options           DeepSeek V4.1 Flash (off-peak)
  ▸ DeepSeek pricing window                  Off-peak
  ▸ Autonomous work                          off
  ▸ Where it runs                            Existing computer
  ▸ Search and supporting services           Free tiers
  ▸ Advanced assumptions                     off
  ▸ Detailed workload assumptions            —
```

### 12.5 Mobile 390×844 (iPhone)

```
┌──────────────────────────────┐
│ Header 59px                  │
│ [hero ~219px]                │
│ TOOLS / AI AGENT COSTS       │
│ AI harness cost calculator:  │
│ OpenClaw & Hermes            │
│ What does it actually cost…  │
│ ┌ #the-answer ─────────────┐ │
│ │ Running OpenClaw or      │ │   ← fully in first screen
│ │ Hermes with DeepSeek     │ │
│ │ costs roughly $6–$200 a  │ │
│ │ month.                   │ │
│ │ It depends on how much…  │ │
│ │ MY OWN MEASURED SPENDING │ │
│ │ About $49 … $131 …       │ │
│ │ Measured model spending… │ │
│ │ [Estimate your setup ↓]  │ │
│ └──────────────────────────┘ │
│ ┌ Estimate your monthly cost┐│
│ │ How do you use your agent?││
│ │ (•) Everyday personal …   ││  ← 6 tiles, 44px+ targets
│ │ …                         ││
│ │ Which model?              ││
│ │ [chips wrap 2 per row]    ││
│ │ Where will it run?        ││
│ │ (•) My existing computer  ││
│ │ ( ) A cloud VPS           ││
│ └───────────────────────────┘│
│ ┌ Your monthly cost ────────┐│  ← directly below, NOT sticky
│ │   $7 / month              ││
│ │   Estimated range $4–$11  ││
│ │   … included …            ││
│ └───────────────────────────┘│
│ ┌ What the same work costs ┐ │
│ │ on other models           │ │  ← horizontal bars, 1 row per line
│ │ ████ DeepSeek … $115      │ │
│ │ █████ GPT-6 Luna $186     │ │
│ └───────────────────────────┘ │
│ ▸ Customize my setup          │
│ What it costs to run a harness│
│ …                             │
└──────────────────────────────┘
```
