# A06 — Implementation notes: simplified breakdown, recommendations and editorial hierarchy

**Card:** A06 · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum` (main untouched, nothing deployed, page still unlisted)
**Spec:** `research/addendum/REDESIGN-SPEC.md` §4.5, §7.1–7.5, §9.1–9.2; `COPY-DECK.md` CD-4.16–4.19, CD-4.30, CD-7, CD-8.

## What changed

1. **One breakdown, four recognizable categories.** The result panel shows the whole-dollar total, the range, the four included rows (Model usage · Subscriptions · Hosting & electricity · Additional services), one cost-driver sentence, one or two takeaways and at most two what-if cards. Per-activity detail and exact cents stay inside the collapsed `See the numbers` details (`#bill-breakdown`), which now also links to "Detailed workload assumptions ›" in Customize. The redundant "Your typical usage" box (`usageBoxHTML`) is deleted (CD-8.10); the result no longer repeats the monthly total outside `See the numbers`.
2. **Recommendations (`recommendations(state, result)`, `takeawaysHTML`).** New pure export returning 0–2 `{key, text}` items in the §7.2 rule order: `premium_route`, `autonomous_cheapest`, `autonomous_generic`, `deepseek_peak`, `subscription_plus_api`, `hosting_biggest`, `existing_computer`. All ratios/shares come from the engine (`compareModelRoutes` repricing on the same tokens, the breakdown group sums, `hosting_detail`). Rendered in the result panel under `What this means for you` (`[data-hc-takeaways]`, `data-hc-takeaway="<key>"`), rebuilt on every render. No claims about model quality, plan coverage or reliability; primary area uses whole dollars only.
3. **What-if guards (§7.4).** `whatIfs()` now computes the exact candidate total for every card and: drops any card that moves the total by less than $1; drops `autonomous_offpeak` when `power.autonomousModel` already resolves to DeepSeek V4.1 Flash off-peak; dedupes cards by candidate total to the cent (keeping the earlier key in the documented order); returns at most two. Every card quotes the **total monthly estimate** on both sides (`$115 → $138 a month (same tokens held constant)`; `Double just your autonomous workload: $115 → $220 a month (same prices, twice the autonomous work).`). The block moved out of `breakdownHTML` into the result panel under `Ways to lower this bill` (`whatIfBlockHTML`, `[data-hc-whatif-block]`, `data-hc-whatifs`). The default everyday state renders no card.
4. **Editorial hierarchy (§9.1).** `#what-it-costs` (real-world usage examples) moved up to directly after `#customize`; it gains the measured card (`measuredCardHTML()`, CD-7.4–7.6, computed from `measuredSpending()`) and the CD-7.7 measured paragraph (replacing the unscoped one). `#limitations` moved below `#suitability` (before `#reference`). `#autonomous-work` first paragraph edited to CD-8.3 (`asks what your agent does with it, not how long it is switched on`). Section order is now: answer → estimator → compare → customize → `#what-it-costs` → `#why-bills-differ` → `#autonomous-work` → `#caching` → `#api-vs-subscription` → `#forgotten-costs` → `#suitability` → `#limitations` → `#reference` → `#how-built` → `#faq` → Orbit → related.
5. **Duplicate subscription copy removed (§7.5).** Deleted the subscription-block paragraph ("Plans cover what you ask for interactively. Autonomous and background work usually stays on the API. We only treat a plan as covering your conversations — "included if covered", not guaranteed.") from `subscriptionDetailsHTML`. Remaining plan-coverage strings are the spec-designated ones: CD-6.95 (one inline explanation in `#subscriptions`), CD-5.8 (compare plan row sub), the CONDITIONAL legend line (CD-4.6) and the compare details note (CD-5.15), plus the untouched `#api-vs-subscription` editorial section and FAQ.
6. **No research, SEO or unlisted change.** All research sections, figures, tables, FAQ text (and FAQPage JSON-LD parity), `WebApplication` JSON-LD, title, canonical, `noindex, nofollow`, hero and `HIDDEN_PATHS` are untouched. Engine/data/deepseek hashes unchanged.

## Files

- `src/lib/harness-cost-ui.js` — `recommendations`, `takeawaysHTML`, `whatIfBlockHTML`, `measuredCardHTML`; `whatIfs` guards + total-based copy; `breakdownHTML` no longer appends what-ifs; `resultsDetailHTML` swaps the usage box for the assumptions link; `usageBoxHTML` removed; subscription duplicate caption removed.
- `src/pages/tools/ai-harness-cost-calculator.astro` — takeaway and what-if regions in the result panel (+ client render), measured card and CD-7.7 paragraph in `#what-it-costs`, section reorder, CD-8.3 sentence.
- `src/styles/ai-harness-cost-calculator.css` — `.hc-sub-heading`, `.hc-takeaways*`, `.hc-detail-assump`, `.hc-measured-card`.
- `tests/harness-cost-a06.test.mjs` — new, 31 tests.
- `tests/harness-cost-ui.test.js` — what-if copy assertions updated to the total-monthly format.
- `tests/harness-cost-remediation.test.js` — m2 spacing test now guards the measured card + CD-7.7 paragraph.

## For next cards

- **A07 (§9 fix-list / AC-9.x):** AC-9.3a as written ("exactly one card: cheaper_model") does not hold under the §7.4 rule table: for `?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash` the guards yield `double_autonomous` (`$135 → $261`) and `cheaper_model` (`$135 → $115`) — two cards, both with differing before/after totals, no `autonomous_offpeak`, no `$135 → $135`. Assert "no equal before/after and `cheaper_model` quotes $135 → $115", not a single-card count. AC-9.4: plan-coverage explanation strings in the interactive area are now CD-6.95, CD-5.8 (bar + details table), CD-4.6 CONDITIONAL legend and CD-5.15 note; the deleted CD-8.10 strings are absent.
- **A08/A09:** default everyday renders 4 included rows, driver "Conversations and everyday questions make up 70%…", one takeaway (`existing_computer`), zero what-if cards. Power user: `$62`, driver 56% autonomous, takeaways `autonomous_cheapest` + `existing_computer`, cards `$62 → $95` and `$62 → $75`. Heavy: `$115`, cards `$115 → $220` and `$115 → $138`. Heavy + GPT-6.2 Sol: `$2,400`, takeaways `premium_route` (21×) + `autonomous_generic`. Cloud VPS everyday: `$29`, one takeaway `hosting_biggest`. `#limitations` now sits between `#suitability` and `#reference`.

## Verification

- `npm run build` exit 0 (58 pages, canonical OK, image budget OK)
- `node --test --test-concurrency=1 tests/harness-cost-*.test.*` 489/489
- `npm test` 634 tests, 633 pass, 1 known pre-existing failure (`tests/popup-route-coverage.test.mjs`)
- Chrome CDP check (`evidence/A06/a06-browser-check.mjs`): 23/23 across 1440×900, 390×844, 375×667
- Engine/data hashes identical to the A01–A05 baseline
