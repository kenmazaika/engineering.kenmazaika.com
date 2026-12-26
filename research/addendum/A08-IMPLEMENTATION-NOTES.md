# A08 — Implementation notes: regression, accessibility/responsive and build gate

**Card:** A08 · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum` (main untouched, nothing pushed or deployed, page still unlisted)
**Evidence:** `/home/matthew/wiki/projects/manfruit-addendum/evidence/A08/` (`VERIFICATION.md`, `browser-report.json`, `after/`, `harness-tests.txt`, `npm-test.txt`, `build.txt`, `a07-recheck/`)

## Outcome

The redesigned calculator is green on every gate the addendum asked for:

- `node --test tests/harness-cost-*.test.*` — **540 pass / 0 fail** (525 prior + 15 new in `tests/harness-cost-a08.test.mjs`).
- `npm test` — **685 tests, 684 pass**, only the documented pre-existing `tests/popup-route-coverage.test.mjs` failure.
- `npm run build` — exit 0, 58 pages, canonical gate + image budget gate OK.
- Engine/data/DeepSeek/hero/OG/fixture hashes identical to the A01 baseline (no math, pricing or art moved).
- Real-Chrome CDP suite — **56/56** checks: three-control estimator, live results, comparison current row, Customize disclosure and all nine advanced groups, URL/share/restore, SEO/schema, hero, unlisted posture, analytics (`harness_cost_view`, `harness_cost_change`), console cleanliness, widths 320–1440 with zero horizontal overflow, keyboard Tab/Enter focus ring + disclosure toggle, WCAG AA contrast probe, reduced motion, mobile sticky/tap-target audit.
- A07 browser regression suite re-run from A08 — **19/19**, confirming the §9 fixes still hold on the current build (output kept under `evidence/A08/a07-recheck/`, A07 evidence untouched).

## What changed on this card

Production code touched: **CSS only**, for three phone tap-target gaps the browser probe found (all pinned by tests):

1. `.hc-linkbtn` (Copy scenario link) — `min-height: 44px; display: inline-flex; align-items: center;` (was 33px).
2. `.hc-what summary` ("What does this mean?" evidence toggle) — `min-height: 44px` (was 32px).
3. New `@media (max-width: 760px)` rule giving standalone links `.hc-setup-more a`, `.hc-setup-models-link a`, `.hc-detail-assump a` a 44px `inline-flex` row (were 15–20px text rows). Desktop layout unchanged.

New tests: `tests/harness-cost-a08.test.mjs` (15 tests) — pins preservation hashes (engine, data, DeepSeek adapter, hero, OG, engine fixtures), the three tap-target fixes, and the built page's unlisted/SEO/redesign structure (noindex, canonical, JSON-LD, `HIDDEN_PATHS`, sitemap exclusion, no links back, hero picture, immediate answer, three primary legends, no harness control, nine Customize groups in order, comparison placement + qualification).

## Notes for A09 / A10 / A11

- Engine and pricing data are untouched; the A01 fixtures and all engine tests are green. A03–A07 suites still cover the §9 fixes (A07's 36 tests included in the 540).
- The browser harness (`evidence/A08/a08-browser-check.mjs`) is reusable for acceptance runs: serve `dist/` on any port, set `A08_URL`, run with node. It writes screenshots into `evidence/A08/after/`.
- Push is not done here (A11 handles pushing `manfruit/addendum`); nothing was deployed.
- Known pre-existing failure `tests/popup-route-coverage.test.mjs` is untouched, as required by the brief.
