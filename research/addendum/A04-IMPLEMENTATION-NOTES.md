# A04 — Implementation notes: provider comparison centerpiece

**Card:** A04 · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum`
**Code commit:** see `git log` (`A04: provider comparison centerpiece driven by the selected workload`)
**Spec followed:** `research/addendum/REDESIGN-SPEC.md` §5 (5.1–5.4), §1.3 placement, §11.1 exports + `COPY-DECK.md` CD-5.
**Engine/data:** byte-identical to the A01–A03 baseline — `harness-cost-engine.js` `6380dbcd…`, `harness-cost-data.js` `7e3ea5e5…`, `harness-cost-deepseek.js` `023b1cc6…`. `src/consts.ts`, `BaseHead.astro` and the unlisted surface untouched (no sitemap entry, `noindex, nofollow`, `HIDDEN_PATHS` intact, no links added).

Audience: **A05** (Customize), **A06** (breakdown/recommendations/editorial), **A07** (§9 fixes), **A08** (regression), **A09** (acceptance).

---

## 1. What shipped

| Area | Change |
|---|---|
| **Pure helpers** (`harness-cost-ui.js`) | New exports `comparisonRows(state, result)` (SPEC §5.2 steps 1–12, returns `{ rows, all }`) and `comparisonHTML` (alias of `compareHTML`, which remains the page entry point). `compareCards` / `compareRouteCards` / card helpers removed. `compareIntro` now returns CD-5.1/CD-5.2. |
| **Bar table** (`#compare`, inside `data-hc-compare`) | Six-row max horizontal-bar list (`<ol class="hc-cmp-bars">`). Each row: model/route title, tags (`Your selection`, `ESTIMATE` / `HYPOTHETICAL` / `CONDITIONAL`), whole-dollar cost, linear bar (`width = total / max`, 6px minimum), then one short sub line + delta tag (`about the same`, `{n}× more`, `{n}× less`). Rows sorted ascending by exact total; the current selection is highlighted. No per-row cost/capability/capacity/infrastructure lines. |
| **Rows** | Current selection; the other DeepSeek window (peak when off-peak is selected, otherwise off-peak); DeepSeek mixed hours on power workloads; GPT-6 Luna; GPT-6.2 Sol; `ChatGPT Plus + {route}` when the plan pays for itself, or `Same setup without your plan` when a plan is already selected; GLM-5.3 Flash when the list is short; then the cheapest remaining curated routes to fill six. Dedupe by exact cent with `Same estimate as {model}` footnotes; no-change rows dropped; `local` stays a details-table row only. |
| **Qualification** | CD-5.13 directly under the bars, always visible: `Token use is held constant and no model is marked "best". A price comparison is not a test of how well a model does the work.` Callout (CD-5.17) and caption (CD-5.18) kept once each at the bottom. |
| **Secondary detail** | Two closed `<details>`: `All routes and the numbers behind them ›` — 5-column table (Route · Estimated monthly cost · Range · Evidence · Note) covering all 9 curated routes + plan rows, the evidence legend and the local-model note; `Capacity, capability and infrastructure for your selection ›` — the four existing dimension cards, unchanged, behind `Is this setup a good fit?` (moved out of the result panel's `See the numbers`). |
| **Placement** | `#compare` remains the first section after `#build-your-setup` (the estimator + live result) and before the interim `#customize`; nothing sits between. Static heading/deck updated to CD-5.1/CD-5.2 so the no-JS snapshot matches. |
| **Visual design** | Editorial list of thin bars, no dashboard chrome: muted uppercase axis label, purple accent only on the current row's bar/border/tags, serif headings retained, 6px-minimum rounded fill. |
| **Tests** | New `tests/harness-cost-a04.test.mjs` (29 tests): the six-usage §5.3 matrix, the addendum heavy figures, per-row equality with re-running the engine on the same workload, metric/model/host change behaviour, dedupe + footnotes, plan rows, HTML markup/qualifications/closed details, built-page structure + placement, CSS mobile-width rules. Updated the three §11.3 copy-coupled tests (`harness-cost-ui.test.js` M06, `harness-cost-acceptance.test.js` §21 + control matrix, `harness-cost-static-content.test.js` compare block) to the new builder and heading. |

---

## 2. Verification (all run on the code commit)

| Check | Result |
|---|---|
| `npm run build` | exit 0 · 58 pages · canonical OK · image budget OK |
| `node --test --test-concurrency=1 tests/harness-cost-*.test.*` | **428 tests, 428 pass, 0 fail** (399 before + 29 new) |
| `npm test` | 573 tests, 572 pass, **1 fail = known pre-existing `tests/popup-route-coverage.test.mjs`** |
| Engine/data hashes | identical to A01–A03 baseline (§ above) |
| Chrome CDP harness (`a04-browser-check.mjs`) | 14/14 checks pass, desktop 1440×900 + iPhone 390×844 + 375×667 |

### Addendum figures (engine, not typed)

Heavy power user, existing computer, DeepSeek Flash off-peak selected:

| Row | Exact | Display | Δ | Evidence |
|---|---:|---:|---|---|
| ChatGPT Plus + DeepSeek V4.1 Flash | 100.20 | $100 | 1.1× less | CONDITIONAL |
| DeepSeek V4.1 Flash · off-peak (current) | 114.79 | $115 | — | ESTIMATE |
| DeepSeek V4.1 Flash · mixed hours | 138.28 | $138 | 1.2× more | ESTIMATE |
| GPT-6 Luna · OpenAI | 186.40 | $186 | 1.6× more | HYPOTHETICAL |
| DeepSeek V4.1 Flash · peak hours | 227.53 | $228 | 2× more | ESTIMATE |
| GPT-6.2 Sol · OpenAI | 2399.71 | $2,400 | 21× more | HYPOTHETICAL |

Addendum asks for ~$115 off-peak, ~$138 mixed and ~$2,400 GPT-6.2 Sol API — all three reproduce exactly. Heavy cloud VPS: `$122 / $137 (current) / $160 / $208 / $249 / $2,400` matching §5.3. Heavy mixed-window: off-peak contrast `$115` (1.2× less) and no mixed row, matching §5.3.

### Layout (fresh state, fonts loaded)

| Measure | Desktop 1440×900 | Mobile 390×844 |
|---|---|---|
| `#the-answer` | 580 → 979 | 536 → 1048 |
| `#build-your-setup` | 1008 → 2543 | 1075 → 3344 |
| `#your-monthly-cost` | 1113 → 1878 (sticky) | 2634 → 3344 (static) |
| `#compare` | **2571 → 3584** (heading 2600, bar list 576 tall, qualification 3300–3342) | **3371 → 4546** (bar list 621 tall, qualification 4188–4249) |
| Gap from live results | 28 px | 27 px |
| Horizontal overflow | none | none at 390 or 375 |
| Sticky elements | 1 (desktop result column only) | 0 |

---

## 3. Deviations and judgement calls (for A05–A09)

1. **A02's y-target for `#compare` (≤1900 desktop / ≤2400 mobile) is not met: measured 2571 / 3371.** A03 already documented why (A03 notes §8.2): the answer block plus the three-control estimator are 1534 px (desktop) and 2269 px (mobile) tall. The comparison is now the immediate next block after the live result with 27–28 px between them and no intervening section (before this sprint it sat at y 4754 desktop / y 7719 in power mode, after the breakdown and V3 configuration). Shaving a further ~670 px would require cutting or restructuring the A03 estimator, which is out of this card's scope. The bar table itself is 1012 px tall (desktop) / 1175 px (mobile) vs 1593 / 1975 for the old cards.
2. **§5.3 Research row: `$21 2.7×` in the spec table, implemented `2.8×`.** The exact ratio is 21.23 / 7.72 = 2.75. §5.2 step 11's own rule (one decimal under 10×) rounds 2.75 to 2.8; the table's 2.7 appears to round 21.23/7.72 after truncating. Tests assert the rule (2.8×). A08/A09 should not assert 2.7.
3. **§5.3 "Heavy, GPT-6.2 Sol selected" line is inconsistent with §5.2 steps 6 and 8.** The spec lists `$100 Plus` and `$1,400 Gemini`. Literal application gives: the plan row is `ChatGPT Plus + GPT-6.2 Sol` at **$1,706.51** (a plan that covers conversation work leaves autonomous work on the selected API route, priced at Sol's list rate — the $100.20 row is Plus + DeepSeek), and the fill row is **DeepSeek peak $228** (cheapest remaining curated route), not Gemini. The implemented rows are `$115 off-peak · $186 Luna · $228 peak · $457 GLM · $1,700 Plus+Sol · $2,400 Sol (current)`. The other five §5.3 scenarios (Occasional, Everyday, Research, Autonomous, Power, Heavy, Heavy VPS, Heavy mixed window, Everyday + plan, Claude Haiku current) match the table exactly.
4. **`local` is excluded from visible rows and footnotes.** §5.2 step 8's "cheapest remaining curated route" would otherwise always be the local model ($2.04 of electricity, no API fee), which CD-5.21 keeps as a details-table note. Occasional then fills with Gemini $5.04 and Autonomous with Gemini $151.16, as §5.3 expects.
5. **CD-5.2 deck adapts the host word.** Existing computer → `Same workload, same computer, same tokens — priced at each model's list rates.` (AC-9.1 exact string); any other host → `Same workload, same host, …` so the sentence stays true on a cloud VPS.
6. **`api_only` row evidence = `ESTIMATE`** (it reprices the same route with no plan); the current row becomes `CONDITIONAL` when a plan is enabled per §5.2 step 1.
7. **Dimension cards moved** from the result panel's `See the numbers` to `#compare`'s closed `Capacity, capability and infrastructure for your selection ›` details (still the four cards, same builders, same heading `Is this setup a good fit?`). `resultsDetailHTML` no longer renders them.
8. **`compareCards` removed.** `comparisonRows`/`comparisonHTML` replace it; `compareHTML` is kept as the page/test entry point (alias `comparisonHTML` exported for the spec name). `harness-cost-ui.test.js` M06 and `harness-cost-acceptance.test.js` §21 were rewritten against the new rows while keeping the constant-workload invariants.
9. **Not in this card:** `Your typical usage` heading in the usage box (inside `See the numbers`) still contains "typical"; it is not part of `#compare`, and §9 copy clean-up belongs to A06/A07. `#customize` groups (A05), recommendations/what-ifs (A06), §9 fix-list tests (A07).

---

## 4. Evidence

Evidence root `/home/matthew/wiki/projects/manfruit-addendum/evidence/A04/`:

```
IMPLEMENTATION.md            this file (mirror of these notes + verification)
build.txt                    npm run build
harness-tests.txt            node --test tests/harness-cost-*.test.* (428/428)
npm-test.txt                 npm test (572/573, known popup-route-coverage failure)
browser-report.json          CDP run: layout, interaction and overflow assertions
browser-check-stdout.txt     the 14 checks printed
a04-browser-check.mjs        the Chrome CDP script
a04-probe.mjs                comparisonRows dump used to derive/verify the matrix
screenshots/                 11 PNGs (desktop 1440×900, iPhone 390×844; default, heavy,
                             heavy + GPT-6.2 Sol, heavy + VPS, all-routes details open)
```
