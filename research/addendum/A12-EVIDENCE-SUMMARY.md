# AI Harness Cost Calculator — Addendum Requirements Reconciliation & Evidence Summary

**Sprint:** Manfruit Addendum — Make the AI Harness Cost Calculator Intuitive
**Date:** 2026-12-25 (PT)
**Branch:** `manfruit/addendum` (cut from `main` at `6e715a7`; `main` unchanged)
**Release candidate commit:** `86e88a1` — code commits `6b94d6a` (answer + 3-control estimator + live result), `a163803` (comparison centrepiece), `c736030` (Customize disclosure), `4d2f058` (breakdown, takeaways, editorial order), `680df4b` (phone tap targets), `6ce8a3d` (A09 defect fixes), plus tests and notes commits. 16 commits versus `main`. A docs-only closeout commit adds this summary and the readout to the branch; no code, test or build input changed after the release-candidate verification.
**Production:** not deployed, not merged. The unlisted live page still serves the pre-addendum build.
**Evidence root (agent-side durable copies):** `wiki/projects/manfruit-addendum/evidence/A01…A12/` and `deliverables/`

This document is the detailed traceability layer behind the readout. It reconciles every addendum section against what was actually built and verified, states the evidence grade, and lists what remains open.

---

## 1 · Reconciliation of addendum §§1–14

| § | Requirement (short) | Outcome | How we know | Caveats / deviations |
|---|---|---|---|---|
| 1 | Review the live experience on mobile and desktop as a first-time visitor; identify effort, decisions, control effects, repetition, buried findings | **Met** | A01 audit on the live page: 7 primary decisions / 15 rendered controls before an answer; 2,363 px (desktop) and 2,129 px (mobile) down to the first total; compare at 33% down the page; harness control had zero effect; §9 issues reproduced with screenshots; baseline build/tests recorded | Read-only audit; no code changed |
| 2 | Immediate answer after the hero/intro: roughly $6–$200/month with DeepSeek; light less, extreme more; measured ~$49/mo over 90 days and ~$131/mo December run rate, labelled measured/reconstructed model spending not complete operating cost; learn something in 10 s without interacting | **Met** | First-fold headline and measured-spending card at 390×844 (y=536 of 844) and 1440×900 (y=580); "not a complete operating cost" qualifier present; figures reproduce from the dataset ($146.16 / 90 × 30 = $48.72; $100.83 over first 23 December days = $131.52/mo) | The $6–$200 headline is a rounded framing: true floor is ~$2 (occasional light), heavy peak ~$228. The "roughly" wording plus the light/extreme qualification cover this and are on the page |
| 3 | ~3 controls: usage (6 named options with concrete descriptions, no internal counts/tokens/sessions/decimals); model (DeepSeek Flash default, easy provider switching, representative budget + premium models, full list secondary); hosting (existing computer / cloud VPS, advanced under customization) | **Met** | Exactly 3 control groups built and browser-verified; 6 usage tiles with one-sentence descriptions; 7 model chips (4 budget, 3 premium); full route list under Customize → "All models and payment options"; 2 hosting tiles; harness question removed | Model chips include one documented price tie (GPT-6.2 Sol and Claude Sonnet 5.6 both $91 at the default workload), disclosed in the comparison footnote rather than removed |
| 4 | Results alongside or immediately beneath controls: one large total, one useful range, what's included, what drives cost; instant update; no Calculate button or scroll; careful on mobile; no large sticky interface | **Met** | Desktop ≥1100 px: sticky result aside updates in 2–4 ms. Below 1100 px: 49 px fixed live echo shows the same total and range while in the controls and hides when the real total is on screen. Verified at 390/414/768/1024/1099/1100/1280/1440 px | A09 found the original narrow-layout result was off screen while changing controls (major M1); fixed in A10. The 49 px echo bar is a deliberate trade-off: it overlaps the bottom ~6% of a 390×844 viewport only while in the controls |
| 5 | Provider comparison as centrepiece on the selected workload: compact table or bars; representative cheaper and premium routes plus a subscription-plus-API configuration; constant-token qualification, not equivalent task performance; no full assessment per row; verify heavy examples ~$115 / ~$138 / ~$2,400 | **Met** | Comparison sits directly after the results; six bar rows including a subscription-plus-API row; "YOUR SELECTION" row; constant-token and "not a test of performance" copy; four-dimension assessments behind an expansion. Numbers verified from engine and reproduced in Chrome: $114.79 → $115; $138.28 → $138; $2,399.71 → $2,400 | None |
| 6 | Preserve V3 behind a visible "Customize my setup" disclosure: activity frequencies, scheduled work, subscriptions, separate conversation/autonomous models, continuous worker queues, long-horizon/overnight sprints, parallel workers, advanced hosting, supporting services, DeepSeek windows, detailed assumptions; power preset auto-populates; no ten extra questions | **Met** | One closed disclosure with nine groups, all features present and interactive (A08 56-check browser pass, A09 persona 3 walkthrough, A11 re-run); power preset populates 12 activities and 5–9 workers automatically; URLs round-trip the full configuration | One UI-layer behaviour change: advanced/supporting overrides now gate on the advanced switch alone instead of also requiring power mode. Engine untouched; default totals identical; hidden-input isolation (off = no effect) tested |
| 7 | Simplified breakdown: model usage, subscriptions, hosting/electricity, additional services; optional activity share sentence; per-activity detail behind expansion; no duplicate monthly totals in multiple formats | **Met** | Default card shows one whole-dollar total, one range, four included categories, one driver sentence ("Autonomous work is 59% of your estimated model bill." on heavy); exact cents and per-activity shares live behind "See the numbers" | "Total monthly cost of ownership" kept inside the closed exact-cents ledger; not a repeat of the headline |
| 8 | One or two contextual, supported takeaways; detailed assessments expandable; no unsupported quality/subscription/reliability claims | **Met** | 1–2 takeaways generated from the computed result (e.g. a computed multiple of the DeepSeek cost); detailed assessments in expansions; guarded by tests that reject quality/performance claims | A09 found the takeaway repeated the driver share (minor m2); fixed in A10 |
| 9 | Remove redundant decisions and fix the listed defects: wrong-workload comparisons, near-duplicate comparisons, no-change what-ifs, repeated subscription explanations, technical workload strings, excessive precision, ambiguous labels, harness selection | **Met** | A07 verified ten fixes against the A01 baseline with 36 new regression tests and a 19/19 browser run; A08 re-ran 19/19; all ten regression blocks pass in the final 564/564 harness suite | The addendum's exact "$141 → $141" instance could not be reconstructed from the audit; the same code path was reproduced at $135 → $135 and fixed (plus $550 → $550 for GPT-6.2 Sol + DeepSeek autonomous). Plan-coverage wording was reduced to one statement in the result and one on the conditional comparison rows (deliberate qualifier) |
| 10 | Keep the interactive blog aesthetic, hero and design system, not a settings dashboard; use the DeepSeek Usage Windows calculator as reference; follow the proposed structure | **Met** | Winged-lobster hero asset byte-identical and rendered with AVIF/WebP srcset + JPEG fallback, `fetchpriority="high"`; order: answer → estimator → comparison → customize → editorial → methodology/pricing references/FAQs; page height 11,212 px desktop vs 14,388 px before | Editorial/methodology content preserved; some older reference tables still scroll horizontally inside wrappers on mobile (by design) |
| 11 | Ten concrete UX acceptance criteria as product requirements | **Met after remediation** | Independent acceptance (A09): all ten passed on desktop; one major mobile finding (M1) plus four minor copy nits, all fixed in A10 and re-verified in A11. See the acceptance report for the criterion-by-criterion scorecard | Real iOS Safari was not exercised (headless Chrome mobile emulation); no deploy, so acceptance is on the locally built branch |
| 12 | Execute with the established long-horizon Kanban workflow; independent evaluation as first-time visitor, everyday OpenClaw user, experienced Hermes power user; compare against existing live implementation | **Met** | 12-card board A01–A12, implementation and testing by separate workers; independent three-persona acceptance with before/after measured against the live page | None |
| 13 | Regression and release requirements: preserve engine, pricing data, full advanced feature set, subscription/hosting calculations, shareable links, SEO metadata and URL, hero, blog design; moving controls must not change calculations or add hidden costs; comparisons use the selected workload; follow release conventions | **Met** | SHA-256 of engine, pricing data, DeepSeek module, fixtures, hero and OG card identical to the pre-addendum baseline (and pinned by tests); `git diff main..HEAD` contains none of those files; 564/564 harness tests (95 suites); full `npm test` 708/709 with only the known pre-existing failure; `npm run build` exit 0, 58 pages, canonical gate OK, image gate OK; 0 console errors; 0 horizontal overflow at 390 px; unlisted posture intact | Not deployed and not merged — requires Ken's authorization. No public preview URL (local build only). The single `npm test` failure is the pre-existing `tests/popup-route-coverage.test.mjs` (also fails on `main`) |
| 14 | Deliver via Orbit: tool link or verified preview, before/after mobile screenshots, concise change explanation, acceptance results, caveats, confirmation engine and advanced features preserved | **Met** | This delivery: readout, acceptance report, evidence summary, release candidate and 19 before/after screenshots in the Orbit sprint folder; one completion Inbox item linking the readout | No public preview exists; the verified preview is the release-candidate branch build (instructions in the release candidate) |

---

## 2 · Verification actually run (final state)

Re-run at closeout on the release-candidate code (`86e88a1`), command output kept in the evidence root (`evidence/A11/`, `evidence/A12/`):

| Check | Command | Result |
|---|---|---|
| Calculator/harness suite | `node --test --test-concurrency=1 tests/harness-cost-*.test.*` | **564 / 564 pass**, 95 suites, 0 fail |
| Full site suite | `npm test` | **709 tests, 708 pass, 1 fail** — only the documented pre-existing `tests/popup-route-coverage.test.mjs` |
| Build + gates | `npm run build` | **exit 0** — 58 pages; `canonical: OK`; `images: OK — 58 pages, heaviest 0.99 MB` |
| Working tree / branch | `git status -sb`, `git ls-remote` | clean; `origin/manfruit/addendum` = verified commit; `origin/main` = `6e715a7` unchanged |
| Preservation (SHA-256) | `sha256sum` on engine, data, DeepSeek module, fixtures, hero, OG | identical to A01 baseline; none appear in `git diff main..HEAD` |
| Unlisted posture | grep on built `dist/` and `src/consts.ts` | `noindex, nofollow`; canonical correct; 0 other built pages reference the calculator; 0 sitemap entries; `HIDDEN_PATHS` entry present |
| Browser behaviour | Chrome via CDP on the built page, desktop 1440×900 and phone 390×844 | 0 console errors / 0 uncaught exceptions; no horizontal overflow; echo bar states and all reference numbers reproduce (A09, A10, A11 runs) |

### Preservation hashes (identical before and after)

| File | SHA-256 |
|---|---|
| `src/lib/harness-cost-engine.js` | `6380dbcd42d6737b0452883e35f7f52268249cc33183e55882735db7d791afd2` |
| `src/lib/harness-cost-data.js` | `7e3ea5e561c3322d8c9413133866b192935e13d60f9e8861b83c00363554a670` |
| `src/lib/harness-cost-deepseek.js` | `023b1cc6a9d2ea060538d8b8ebbde4fc131ed770daeba03611837de26586a56d` |
| `tests/fixtures/harness-cost-fixtures.json` | `fe028ef7c971117e3326c56397ba349a0e03490b1a19ff2275847bb358e6791d` |
| `src/assets/headers/ai-harness-cost-calculator.jpg` (hero) | `535aff81b4025082266e7e9cde255ee97a488316e14cfa627690f6d0550f9b9a` |
| `public/images/og/ai-harness-cost-calculator.jpg` (OG card) | `c96425efa1185117b90094c2427c10a0c08c908f623960f6ba80df36c4d2fedc` |

Files changed on the branch, relative to `main`: three source files — the UI module (`src/lib/harness-cost-ui.js`), the page (`src/pages/tools/ai-harness-cost-calculator.astro`) and its stylesheet (`src/styles/ai-harness-cost-calculator.css`) — plus calculator tests (seven new suites, five existing suites updated) and eleven docs under `research/addendum/`. `src/consts.ts`, `src/components/Header.astro`, the DeepSeek pricing module, the engine, dataset and fixtures are not in the diff.

---

## 3 · Evidence grades

- **Directly observed, reproducible:** test counts, build output, preservation hashes, unlisted grep results, git state — all re-run in this closeout and logged.
- **Directly observed, browser-measured:** reference numbers, update latency (2–4 ms), layout positions, echo-bar visibility across widths, tap-target sizes, contrast (zero AA failures), keyboard access, console cleanliness.
- **Independently verified:** three-persona acceptance testing by a worker who did not write the code (A09), with before/after captures of the live page and the new build; defect remediation measured by yet another worker (A10); release-candidate re-run by another (A11).
- **Calculated/estimated:** all dollar amounts shown by the tool are estimates from the research-backed engine, with ranges; the measured $49/$131 figures are the author's reconstructed model spending at list prices, not invoices and not complete operating cost — labelled that way on the page.
- **Not measured / untested:** real iOS Safari rendering and real-device performance; behaviour under real search or social traffic (page is unlisted); future price changes; whether subscription plan allowances hold in practice (providers do not publish them).

---

## 4 · Evidence layer (agent-side durable copies)

| Folder | Contains |
|---|---|
| `evidence/A01/` | Live UX audit, code/data inventory, simplification map, baseline builds and tests, §9 issue reproductions, screenshots |
| `evidence/A02/` | Redesign spec, copy deck, engine-derived figure probes |
| `evidence/A03/`–`A06/` | Implementation notes per stage: immediate answer + 3-control estimator + live result; provider comparison centrepiece; Customize disclosure; simplified breakdown, takeaways and editorial hierarchy. Browser reports and screenshots |
| `evidence/A07/` | Addendum §9 fix-by-fix before/after, 36-test regression suite output, 19/19 browser checks |
| `evidence/A08/` | Regression, accessibility/responsive and build gate: 56 browser checks, contrast, keyboard, widths, test counts |
| `evidence/A09/` | Independent acceptance: three personas, 38 before/after screenshots, six probe scripts, edge-case matrix, §11 scorecard |
| `evidence/A10/` | Defect remediation: reproduction, fix, seven-width echo-bar measurements, copy checks, 24 new tests |
| `evidence/A11/` | Release candidate: full test/build logs, preservation and unlisted checks, Chrome number re-verification, final screenshots |
| `evidence/A12/` | This closeout: delivery record, re-run logs, readout linter output |
| `deliverables/screenshots-addendum/` | 19 curated before/after screenshots with `INDEX.md` |
| `deliverables/RELEASE-CANDIDATE-ADDENDUM.md` | Change summary, verification tables, preview instructions, deployment handoff and rollback |
| `deliverables/MAINTENANCE.md` | Updated maintenance guide for the addendum state (supersedes the older Manfruit guide for this branch) |

Screenshots in Orbit are binary transfers: the bridge normally attests a durable local copy at upload; they still carry the binary transfer expiry and can be rehydrated from the agent-side originals, which are the durable copies.

---

## 5 · Open items / honest limits

1. **Not deployed, not merged.** Release requires Ken's approval (`npm run deploy` after merging `manfruit/addendum`; never a bare Wrangler deploy).
2. **No public preview URL.** Preview is the locally built branch (`npm run build` + local static server); the only live URL is the old unlisted build.
3. **Real iOS Safari not exercised.** Headless Chrome 149 with phone emulation, width sweep 320–1440 px, plus WCAG AA contrast.
4. **Echo bar trade-off.** 49 px fixed bar at the bottom of narrow viewports, visible only inside the controls / open Customize and only while the real total is off screen.
5. **Pre-existing test failure** in `tests/popup-route-coverage.test.mjs`, identical on `main`, untouched.
6. **Exact addendum "$141 → $141" repro** not reconstructible; equivalent no-change what-if reproduced ($135 → $135) and fixed; guard verified across every preset × eight routes (72 cards).
7. **Plan-coverage copy** reduced but not eliminated: one statement in the result, one on the conditional comparison rows.
8. **Old Manfruit maintenance guide** says the page should not be in `HIDDEN_PATHS`; that is stale. The addendum guide in this folder supersedes it for this branch.
