# Manfruit Addendum — Making the AI Harness Cost Calculator Intuitive

*A UX redesign of the AI Harness Cost Calculator: answer first, three plain controls, a live whole-dollar estimate, and a provider comparison promoted to the centre of the page. The calculation engine, prices, advanced controls, winged-lobster hero and unlisted status are unchanged.*

**Status:** completed with caveats — verified release candidate on branch `manfruit/addendum`; not merged and not deployed
**Completed:** 2026-12-25
**Live page (still the old build):** https://notesfromtheloop.com/tools/ai-harness-cost-calculator/
**Where the new build is:** branch `manfruit/addendum`, verified at `86e88a1` (16 commits ahead of `main`), plus one final docs-only closeout commit that adds this readout and the evidence summary to the branch with no code change. `main` is untouched at `6e715a7`. No public preview URL exists; preview is the locally built branch, instructions in the release candidate.

## The short version

The calculator was accurate and well researched but felt like configuring agent infrastructure. A visitor met seven required-looking decisions before seeing a dollar figure, and the first monthly total sat two and a half screens down. The most compelling content, the comparison between DeepSeek and premium models, started a third of the way down a 14,000-pixel page.

This addendum rebuilt the experience on top of the same engine. The page now opens with the answer ("roughly $6–$200 a month with DeepSeek", plus the measured ~$49/month 90-day average and ~$131 December run rate), asks three plain questions (how you use it, which model, where it runs), updates one large whole-dollar total instantly, and puts the provider comparison directly after the result. Everything sophisticated still exists behind one closed "Customize my setup" panel. Not a line of calculation logic, pricing data, the hero image or the unlisted release posture changed.

The outcome is a tested release candidate on a sprint branch. Nothing is live yet: production still serves the old page, and shipping needs your go-ahead.

## What we accomplished

- **The answer is in the first screen.** Headline "$6–$200 a month", the measured spending card (~$49/mo averaged over 90 days, ~$131/mo at the December run rate) and the label that this is measured model spending, not a complete operating cost. On a 390×844 phone the answer starts around y=536 of 844; the old page had no money figure above the fold.
- **Three controls replace seven decisions.** Usage (6 named options with concrete one-line descriptions), model (4 budget + 3 premium chips, DeepSeek V4.1 Flash off-peak default, full route list under Customize), hosting (existing computer or cloud VPS). The harness question is gone; OpenClaw and Hermes stay in the title and editorial.
- **A live, whole-dollar result.** One big total, one range, what's included, what drives it, one or two engine-derived takeaways, updates in 2–4 ms with no Calculate button. On desktop ≥1100 px the result sits sticky beside the controls. Below that width, a 49 px live echo bar shows the same total and range while you are in the controls and disappears the moment the real result is on screen.
- **Provider comparison is now the centrepiece.** Directly after the result: six scannable bar rows priced on the selected workload, including a subscription-plus-API configuration, with the constant-token qualification and detailed assessments behind an expansion. The addendum's heavy power-user figures reproduce exactly: $115 (DeepSeek off-peak), $138 (mixed hours), $2,400 (GPT-6.2 Sol API).
- **All advanced functionality preserved under one disclosure.** "Customize my setup" holds nine grouped sections: activities, subscriptions, models, DeepSeek pricing windows, autonomous work (queues, long-horizon and overnight sprints, parallel workers, separate autonomous model), hosting, supporting services, advanced assumptions and detailed workload assumptions. Picking "Heavy power user" populates a realistic autonomous workload automatically; shareable URLs round-trip the whole state.
- **The §9 defects are fixed.** Wrong-workload comparisons, near-duplicate comparison rows, no-change what-ifs ($135 → $135), repeated subscription explanations, technical workload strings in the primary form, cents everywhere, "Who runs the model?" and the cost-neutral harness control. Each has a before/after record and a regression test.
- **Before/after screenshots and a full evidence trail.** 19 curated screenshots, three-persona acceptance testing, and reproducible probe scripts, all reachable from the sprint folder.

## The most interesting or important findings

- **Removing decisions did more than rewriting copy.** The old form had 15 rendered controls and seven decisions before an answer; two of those decisions (harness, and a power switch in the primary view) never changed the total. Cutting them, and merging profile + intensity into six described usage tiles, is what makes the page feel simple without hiding anything.
- **An instant update is not instant feedback if the result is off screen.** The first acceptance pass found that on a phone, tapping a usage tile changed the state and URL in 4 ms while the total sat 1.6 viewport heights below your thumb: functionally correct, experientially invisible. The fix was a 49 px live echo bar, not a large sticky panel or a layout reorder. It was the one real defect in the redesign and it is fixed and measured across seven widths.
- **The best finding was buried, not missing.** The $115 vs $2,400 comparison existed and was correct all along, at 33% down the page. Moving it directly under the result, priced on whatever workload is selected, changes the page more than any new feature would.
- **The addendum's "what-if produces no change" defect was real but its exact example was not reconstructible.** The audit could not recover the $141 → $141 state from the description; the same code path (`autonomous_offpeak` card with no delta guard) reproduced at $135 → $135 and $550 → $550. The fix is a delta guard, verified across every preset × eight routes (72 cards) so no card can show an equal before/after.
- **Whole dollars did most of the readability work.** Rounding the primary display ($6.68 → $7, $3.79–$11.36 → $4–$11) and moving exact cents into "See the numbers" removed the "too much precision" complaint without changing a single calculation.

## Important decisions and rationale

- **Rewrite the interface, never the engine.** Only three source files changed: the UI module, the page and its stylesheet. The engine, pricing data, DeepSeek pricing module, fixtures, hero and OG card are byte-identical to the pre-addendum baseline and pinned by tests. Trade-off: some legacy state paths and copy remain, but every number is provably unchanged.
- **Drop the harness control, keep harnesses in the story.** OpenClaw and Hermes cost the same per token; asking the question added a decision with zero effect on the answer. Reversible in one commit if you ever want it back.
- **Phone feedback via a small echo bar rather than a sticky panel.** §4 asks for immediate visible change and forbids a large sticky interface. The echo is 49 px, appears only below 1100 px while you are inside the controls, and retires when the real total is visible. Reordering the narrow layout was the alternative; it would not have helped someone on the model or hosting control.
- **Advanced overrides now depend only on the advanced switch.** Previously they also required power mode; gating them on the switch alone is simpler and still isolates hidden inputs (switch off means no effect, tested). Engine untouched, default totals identical.
- **Do not deploy or open a public preview.** Preview deployment would mean pushing build artifacts to production infrastructure. The verified preview is the locally built branch; the deployment and rollback steps are written up for the moment you approve.
- **Keep the unlisted posture exactly as it was.** No nav entry, no internal links, no sitemap entry, `noindex, nofollow`, hidden-path entry present. The redesign added nothing that points at the page.

## What we know and how we know it

- **Directly observed, re-run at closeout on the release-candidate code:** 564 of 564 calculator/harness tests pass (95 suites); full site suite 708 of 709, the single failure being the known pre-existing popup-route-coverage test that also fails on `main`; the production build exits 0 with 58 pages, the canonical gate OK and the image-budget gate OK (heaviest page 0.99 MB); engine/data/DeepSeek/fixture/hero/OG SHA-256 hashes identical to the baseline; `noindex, nofollow`, zero internal links, zero sitemap entries and the hidden-path entry all confirmed in the built output.
- **Independently verified:** a separate worker ran acceptance as three personas (first-time phone visitor, everyday OpenClaw desktop user, Hermes power user) on the built page, compared against the live old page, with 38 screenshots and six probe scripts. All ten §11 criteria passed on desktop; one major mobile finding and four minor copy nits were raised, fixed by another worker, and re-measured by a third pass (the echo-bar behaviour at 390/414/768/1024/1099/1100/1280/1440 px; zero console errors; zero horizontal overflow; zero WCAG AA contrast failures; keyboard access; ≥44 px tap targets).
- **Calculated/estimated:** every dollar the tool shows is an estimate from the research-backed engine with a range. The $49/$131 figures are your reconstructed model spending at list prices over 90 days and the first 23 December days; the page labels them that way and excludes subscriptions, hosting and other extras.
- **Not measured or unknown:** real iOS Safari rendering and real-device performance (testing was headless Chrome with phone emulation); behaviour under real traffic (the page is unlisted); whether subscription plan allowances hold in practice (providers do not publish them); future price changes.

## Caveats, limitations and unfinished business

- **Not deployed and not merged.** Nothing has changed on notesfromtheloop.com. This is deliberate: production changes need your approval.
- **No public preview URL.** The verified preview is the locally built branch (`npm run build` then a static server; full commands in the release candidate).
- **Real iOS Safari was not exercised.** Phone testing was Chrome emulation at 390×844 plus width sweeps from 320 to 1440 px and a contrast audit. Worth one real-phone look before promoting the page publicly.
- **The echo bar's trade-off.** It covers the bottom 49 px (about 6%) of a 390×844 screen while you are in the estimator or an open Customize panel. It hides as soon as the real total is visible. Deliberate, and the alternative was a larger sticky panel.
- **Pre-existing test failure.** `tests/popup-route-coverage.test.mjs` fails on `main` for three older blog posts, unrelated to the calculator, left untouched.
- **Two deliberate copy keeps.** The comparison row "If your plan covers conversation work…" stays because it qualifies conditional numbers; "Total monthly cost of ownership" stays as the label inside the closed exact-cents ledger.
- **One disclosed price tie.** At the default workload GPT-6.2 Sol and Claude Sonnet 5.6 both price at $91; the comparison keeps one row and a footnote rather than hiding it.
- **$141 → $141 could not be reproduced exactly** from the addendum text; the equivalent $135 → $135 defect was reproduced and fixed (see findings).
- **Closeout corrections.** A11's "Detailed workload assumptions" screenshot was a duplicate of the first-screen shot (its scroll call did not move the page); it was recaptured from the same build for this delivery and the index notes it. The "before" mobile screenshot shows the old page's "We restored your last setup from this browser" banner because the capture browser had used the tool before; that does not affect the comparison.
- **Older maintenance advice is stale.** The previous Manfruit maintenance guide said the page should not be in `HIDDEN_PATHS`. That was written before you chose the unlisted release; the addendum maintenance guide supersedes it for this branch.
- **Analytics unchanged.** Existing calculator events were preserved; the addendum added no new events.

## What I need to do

**Needs my attention**
- Decide whether to ship. That means merging `manfruit/addendum` and deploying, which only you can authorize. Optionally glance at the phone screenshots (echo bar before/after a tap) to confirm the 49 px bar is to your taste.

**Hermes can handle**
- If you approve: merge the branch, run the project's deploy command (build + gates + deploy), then verify the live page returns 200, keeps its canonical URL and `noindex, nofollow`, stays out of the sitemap and nav, and shows $7 default and $115 for the heavy preset.
- Open the GitHub pull request from the branch instead of a direct merge, if you prefer review first.

**Waiting on something**
- Nothing external. No approvals or replies are pending.

**Optional improvements**
- One pass on a real iPhone in Safari before the page is ever linked publicly.
- Re-verify provider prices when they next change (dataset checked 2026-12-24; DeepSeek holiday calendar covered through 2027-12-31).
- Fix the pre-existing popup-route-coverage test as its own small task.
- Split the calculator's client data module at some point; it was already over 600 KB raw before this sprint and unchanged here.

## Your recommendation

Ship it. The branch is verified, the numbers are provably unchanged, the three acceptance personas all get a useful answer quickly, and the one real mobile defect was found and fixed before delivery. The remaining caveats are small or deliberate, and rollback is trivial because `main` is untouched. Give the phone screenshots a quick look, then let Hermes merge and deploy and spot-check the live page.

## Supporting documents

- **[Release candidate](https://orbit.notesfromtheloop.com/files/file_54484183c47f8854/view)** — what changed, the 16 commits, verification tables, reference numbers, preview commands, deployment handoff and rollback steps.
- **[Acceptance report](https://orbit.notesfromtheloop.com/files/file_e36b06723c1cdfe9/view)** — the §11 criterion-by-criterion scorecard, three persona walkthroughs, defect findings and dispositions, and what was not tested.
- **[Requirements reconciliation and evidence summary](https://orbit.notesfromtheloop.com/files/file_3fe0e0ff619e75b2/view)** — every addendum section (§§1–14) reconciled against outcomes, preservation hashes, test results and a map of the evidence layer.
- **[Screenshots — before and after](https://orbit.notesfromtheloop.com/files/fld_2dce751ef1c1f881/view)** — 19 images with an index. Key ones: [phone first screen before](https://orbit.notesfromtheloop.com/files/file_44c2002d12103712/view) and [after](https://orbit.notesfromtheloop.com/files/file_a5034110bd16d9cf/view); [phone echo bar $14 after a usage tap](https://orbit.notesfromtheloop.com/files/file_2a4038d87bd3c7b4/view) and [$257 after a premium model tap](https://orbit.notesfromtheloop.com/files/file_f2c83bc1018535fe/view); [desktop first screen after](https://orbit.notesfromtheloop.com/files/file_e0738008fb19ad39/view); [comparison on the heavy workload](https://orbit.notesfromtheloop.com/files/file_28bc91c525379d20/view); [Customize open](https://orbit.notesfromtheloop.com/files/file_d6fc10d9bb27bf7d/view).
- **[Orbit sprint folder](https://orbit.notesfromtheloop.com/files/fld_9ec617b5fa9b6a97/view)** — everything above plus the original Manfruit readout, which now carries a dated pointer to this addendum, and the original prompt and research package.
- **Agent-side evidence layer** — detailed audit, implementation, remediation, acceptance and release records (per stage, with reproducible browser probes and command logs) live in the project's evidence folders and are summarised in the requirements reconciliation document.
