# Manfruit — AI Harness Cost Calculator for Notes from the Loop (OpenClaw & Hermes)

**Status:** completed with caveats — release candidate verified, **not deployed** (deployment is your call)
**Completed:** 2026-12-25
**Where it lives:** branch `manfruit/sprint` in the blog repo, ~20 commits off `main`; `main` untouched; nothing pushed to production
**Target URL after deploy:** https://notesfromtheloop.com/tools/ai-harness-cost-calculator/

## The short version

We set out to build a Notes from the Loop tool that answers a question the blog keeps circling: what does it actually cost to run OpenClaw or Hermes? Not a generic token calculator — a single scrollable page where a beginner picks a few plain-English things (who they are, how much they use it, which model, what runs it) and gets a monthly number with a sensible range, while a power user who keeps agents working for hours can describe continuous queues, overnight sprints and DeepSeek pricing windows and get a defensible estimate.

That tool is built, tested and sitting on the sprint branch. It uses the Sprint 08 agent-cost research as its data source, reuses the DeepSeek calculator's pricing calendar rather than copying it, and matches the blog's existing design system. An independent clean-room reviewer drove the real page in a browser at phone, tablet and desktop sizes, used it as four different personas, and reconciled ten cost scenarios against a separate reference implementation: every one matched to the cent. That review found five major defects and nine minors, no blockers. The five majors were fixed and re-verified; five of the nine minors were fixed (one of those only partly) and the other four were deliberately deferred with reasons.

The only thing standing between this and being live is a decision from you: the build is green and the existing DeepSeek calculator is untouched, so it is ready to merge and deploy whenever you say.

## What we accomplished

- **A working new tool page**, built and gated: the site builds to 58 pages with the canonical-URL check and the image-budget check both passing, and the page ships with its own social card, structured data (WebApplication + FAQ), and a sitemap entry. Readers with JavaScript off still get the default answer ($6.68) and all the editorial content; the page works as static text first and becomes interactive on top.
- **The default experience stays simple.** A short set of ordinary controls: harness (OpenClaw / Hermes / both), usage profile (casual, personal assistant, creator/researcher, autonomous developer, power user, custom), intensity, background work, an editable activity mix in plain frequencies, a model route picker, a hosting picker, and a subscription switch. No token counts or session counts appear anywhere in the simple form.
- **A conditional power-user experience** that only appears when someone picks Power user, runs a custom mix with project/sprint work, or flips the "I run extended autonomous work" switch: continuous worker queues, multi-hour projects, overnight sprints, a separate autonomous model, DeepSeek off-peak/mixed/peak/custom windows, a "busy month" scenario, route and setup comparisons, capacity and queue-runway checks, and an Advanced drawer for retries, cache hit rate, electricity and supporting services. Turning it off restores the simple total exactly; hidden answers cannot inflate it (tested and browser-verified).
- **A real calculation engine, separate from the page.** Pure deterministic functions cover 15 providers, 53 models, 59 API price rows, 32 subscription plans, 8 hosting configurations, 65 supporting-service rows and 282 cited sources. Unknown or unpublished prices are reported as unknown, never as $0. Every headline carries a low/expected/high range and an evidence label (measured, estimate, hypothetical, assumption, inference), and the breakdown always sums to the total.
- **DeepSeek peak/off-peak integrated rather than duplicated.** Window and holiday rules come straight from the existing DeepSeek calculator's pricing module, so there is one source of truth. Long runs can be scheduled across windows with the distribution assumption stated on the page.
- **Editorial and findability work**: ten crawlable sections answering what a harness costs, why two people's bills differ, why autonomous work changes the economics, caching, subscriptions vs APIs, the costs people forget, and what the research can and cannot establish. The tool is in the header's Tools menu (all three nav surfaces), cross-linked from the DeepSeek page and from six cost-related blog posts.
- **Testing you can rerun**: 356 calculator-specific automated tests on top of the site's existing suite, a clean-room browser acceptance pass, a remediation pass with its own 30 tests, and a maintenance guide that documents how to update prices, providers, workload tables and sources.

## The most interesting or important findings

- **There is no honest dollars-per-hour for an agent, and the tool says so.** The power-user questions don't price runtime; they translate "6 to 12 hours a day, 5 days a week, with a queue usually ready" into a volume of small tasks (about 195 a month, roughly 9 a working day) and price those. Same runtime, different queue depth, different bill. This is the design point that makes the estimate defensible instead of marketing.
- **Hosting often outweighs the model bill.** For an autonomous developer on a standard VPS the estimate is around $36 a month and the page tells them hosting is roughly 80% of it, with the payback callout pointing at the computer they already own ($14 instead of $36). People thinking about a harness usually worry about token prices and then spend the money on a server.
- **Subscriptions are access routes, not discounts.** A $20 ChatGPT Plus plan does not make autonomous work free; the tool shows total operating cost ($23.42) and the extra beyond the plan ($3.42) side by side, warns that quotas are unpublished and that long runs may pause, and prices an optional API fallback (5% fallback pushes it to about $44).
- **DeepSeek's pricing window roughly doubles the same workload.** Off-peak $62, mixed $75, peak $122 for the reference power-user setup. That is a bigger lever than most model-swapping advice, and it is why the window selector sits in the power-user section.
- **The clean-room pass caught a subtle class of bug worth remembering: invisible state that still moves money.** Turning power mode off left an Advanced setting (supporting services at list price) quietly inflating the simple total by a dollar, and the panel that controlled it had been removed from the page. Fixed by gating the whole advanced block on effective power state, tested both via the UI and via a hand-edited URL. Any conditional interface needs a test that hidden inputs are inert, not just hidden.
- **Our own measured usage is the credibility anchor.** The tool quotes the real 26-hour autonomous sprint (42 cards, 67 worker sessions, $7.59 reported dashboard cost) next to its scope caveat, and shows the measured averages beside the estimates: roughly $49 a month over 90 days, roughly $131 in the December run rate. It never implies that every long sprint costs $7.59.

## Important decisions and rationale

- **Ship the full conditional power-user mode rather than a smaller v1.** The Sprint 08 backlog suggested deferring it; the prompt requires it, the engine already supported every input, and a separate product for power users was explicitly out. Reversible: simpler, but it would have left the hardest requirement half-answered.
- **The harness selector changes copy, never price.** Choosing OpenClaw, Hermes or both produces the same total for the same workload. "Both" explains that combined usage is described once. Deliberate honesty choice: neither harness is claimed to be cheaper.
- **Headline totals show whole dollars between $10 and $999, while the breakdown shows cents.** This follows the approved product spec and the mockups ($62 headline, $62.09 in the breakdown) and is noted as a known display asymmetry, not an error. Deferred rather than churned at the end of the sprint because changing it would move a dozen pinned expectations.
- **One source of truth for DeepSeek windows.** The new page imports the existing DeepSeek calculator's calendar and holiday module instead of copying data. Slightly more coupling, but price drifts between two pages would be worse.
- **Panels are native `<details>` and there is no framework.** Keyboard access, Escape-to-close and no-JS content come for free, and the page fits the existing Astro setup with page-scoped CSS only.
- **The client bundle was kept at 144 KB gzipped rather than split now.** It passes the transfer budget and measured well on throttled 4G (LCP 572 ms), and a split is a refactor that shouldn't ride on the last card.
- **Left the pre-existing failing test alone.** One blog-post popup-coverage test fails on `main` today; it has nothing to do with the calculator and fixing unrelated content mid-sprint would have blurred the branch.

## What we know and how we know it

- **Directly observed (this sprint, re-runnable):** the production build passes both site gates (58 pages, canonical OK, image budget OK, heaviest page 0.99 MB). The full test suite is 501 tests, 500 pass, one failure that also fails on `main` before any of this work. The calculator's own 356 tests all pass; the existing DeepSeek calculator and site analytics tests are 135/135. A browser smoke run on the fresh build shows $6.68 on desktop and at 390 px mobile, $62 in power mode, no horizontal overflow on mobile, and zero console errors.
- **Independently verified:** a separate reviewer built the branch, served it locally and used it in a real browser at 390×844, 360×640, 768×1024, 1280 and 1440 px with real clicks and key presses, tested keyboard-only use, refresh and deep-link behaviour, and wrote their own configs for the Sprint 08 Python reference implementation. Ten scenarios matched the page to the cent; the differences are display rounding only. Accessibility scan after remediation reports zero violations on desktop default and desktop power-user; the only remaining mobile finding is in the shared site header, not this page.
- **Calculated estimates (labeled as such in the tool):** every dollar figure the tool shows is an estimate with a range built from the research's per-activity distributions (25th to 90th percentile, not a confidence interval). Representative monthly totals: casual $2.65, personal assistant $6.68, creator/researcher $7.72, autonomous developer $14, power user $62, developer on a standard VPS $36, deep-research power user at peak DeepSeek pricing $122.
- **Interpretation:** model suitability guidance says what the research supports for each kind of work (ordinary chat, routine autonomous tasks, research, coding, long-horizon runs) and deliberately avoids a numeric quality ranking. Comparisons across models hold the workload constant and are labeled as price comparisons, not benchmarks.
- **Unknown / not measured:** how the page performs with real search traffic and readers (it is not live); whether subscription allowances hold up in practice (unpublished by providers); the announced Gemini price change on 2027-01-01 is encoded, but future price moves are not predicted. No production deploy, so no live verification.

## Caveats, limitations and unfinished business

- **Not deployed (deliberate scope).** The tool exists on the sprint branch only. Preview instructions are in the release candidate document; nothing was pushed to `main` and no production deploy ran.
- **Prices are a snapshot.** Provider prices were checked 2026-12-23/24 (dataset dated 2026-12-24, 282 sources; DeepSeek holiday calendar covered through 2027-12-31). The page states its check date, but the open release gate is to re-verify prices within 7 days of launch. This is the one thing I would not skip before shipping.
- **Pre-existing, unrelated failure:** the blog's popup-route-coverage test fails on `main` today for three older posts. Not introduced here, left untouched, recorded for whoever wants to fix it.
- **Client JavaScript is 622 KB raw / 144 KB gzipped.** Inside budget and fast in measurement, but the raw size is large; splitting the data module is a follow-up refactor.
- **Small polish gaps, deliberately deferred:** some switch rows and buttons are under 44 px tall on mobile; the $10–$999 headline rounding noted above; advanced number inputs rely on labels and adjacent help text rather than per-field descriptions; a mobile header link-name finding belongs to the shared site header and would touch every page.
- **Research follow-ups that predate the build:** a Hermes-for-Google-subscription pilot and a Hermes-for-OpenAI-subscription support check were flagged in the source research, and an OpenClaw post still carries a $30.93 attribution nuance to tidy. None block the tool, which shows those routes only where the research supports them.
- **No `/tools/` index page exists on the blog**, so discovery is the header menu, the DeepSeek cross-link and the six blog links.
- **Screenshot retention.** The thirteen PNG screenshots uploaded to Orbit are binary transfers: the bridge has attested durable local copies of all of them, but as binary files their Orbit copy carries an expiry of 2027-01-01 and would need restoring from that local copy after it. The Markdown documents are authored files and do not expire. Canonical copies of everything stay with the sprint's working files, not in Orbit.

## What I need to do

**Needs my attention**
- **Approve shipping.** Say go and I merge `manfruit/sprint` into `main`, run the site's build + gate + deploy command, and verify the live URL. I would do a fresh price re-check first (below), which takes minutes.
- If you would rather have the polish pass first (touch targets, bundle split), say so; otherwise I will ship and treat those as follow-ups.

**Hermes can handle**
- Re-verify the provider prices against official sources and update the dataset if anything moved, then rebuild.
- Fix the pre-existing popup-route test failure on its own branch, separate from this work.
- Split the client data module to shrink the download, and do the sub-44px touch-target sweep.
- Fix the site-wide mobile header link-name accessibility finding across pages.

**Waiting on something**
- Nothing external is blocking launch. The two subscription-support research checks (Google and OpenAI plans through Hermes) would only refine how those routes are described.

**Optional improvements**
- A `/tools/` index page so tools are discoverable from one URL.
- Per-field descriptions on the advanced inputs.
- A small "what changed since launch" note on the page when prices are re-verified.

## Your recommendation

Ship it after a fresh price check. The tool is release-quality: the build gates pass, the numbers reconcile to an independent reference to the cent, an independent reviewer used it in a real browser as a beginner and as a power user and found no blockers, and all five major defects they found are fixed and re-verified. The remaining gaps are small polish items and a bundle refactor that do not change what the tool tells a reader. The one thing I would not skip is the price re-verification, because the page's credibility rests on its check date being recent.

## Supporting documents

- **Screenshots folder (Orbit)** — thirteen captures of the built page: desktop and mobile, default and power-user, top-of-page and full-length segments. Quick opens: [Mobile — Default — Top](https://orbit.notesfromtheloop.com/files/file_db407116cb3bdd76/view), [Desktop — Default — Top](https://orbit.notesfromtheloop.com/files/file_f2fa637edf0397bd/view), [Mobile — Power User — Top](https://orbit.notesfromtheloop.com/files/file_78f8406c1f3f5895/view), [Desktop — Power User — Top](https://orbit.notesfromtheloop.com/files/file_f4c8ecc0e56c8671/view).
- **[Release candidate](https://orbit.notesfromtheloop.com/files/file_8f1b521e70844510/view)** — what changed file by file, local preview steps, the full verification table, the screenshot index and the known-limits list. Open this to hand off or to review the diff scope.
- **[Maintenance guide](https://orbit.notesfromtheloop.com/files/file_f9ddb0b766b88f99/view)** — where prices, providers, workload tables and profiles live, how to update them, how to run the gates and tests, and how to deploy. Open this next time a provider changes a price.
- **[Evidence, testing and verification summary](https://orbit.notesfromtheloop.com/files/file_f3b5086c085ca4ff/view)** — the test inventory, the clean-room findings and how each was disposed of, the ten reconciliation comparisons, the browser smoke results and the build gate output.
- **Sprint folder** — the original brief and the sixteen mobile mockups that drove the design sit alongside these files in the Orbit sprint folder for this work (`/Sprints/10 - Manfruit`, folder id `fld_9ec617b5fa9b6a97`).
- **Deeper raw evidence (agent-side):** full reports, raw test logs, browser verification JSON, accessibility scans and roughly fifty acceptance screenshots live in the sprint's local evidence folders, one per stage; they are internal working material, not part of the curated Orbit package.
