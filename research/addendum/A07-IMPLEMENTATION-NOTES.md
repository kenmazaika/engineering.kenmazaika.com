# A07 — Implementation notes: functional consistency + addendum §9 fixes

**Card:** A07 · **Date:** 2026-12-25
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum` (main untouched, nothing pushed or deployed, page still unlisted)
**Spec:** addendum §9; `research/addendum/REDESIGN-SPEC.md` §8 (AC-9.1–9.12); `COPY-DECK.md` CD-8.10, CD-5, CD-6.

## Outcome

All ten required §9 fixes were already landed by A03–A06 on this branch; A07 re-verified every one against the built page, found no residual defect, and added the missing dedicated regression suite. No production code changed in A07 — the deliverable is the verification + tests.

| Fix | Landed by | A07 test block (`tests/harness-cost-a07.test.mjs`) |
|---|---|---|
| 1 · comparisons use the selected workload (AC-9.1) | A04 (`a163803`) + A03 (`6b94d6a`) | `1 · comparisons use the selected workload` |
| 2 · no near-duplicate comparisons (AC-9.2a/b/c) | A04 | `2 · no near-duplicate comparison rows` |
| 3 · no no-op what-ifs (AC-9.3a/b) | A06 (`4d2f058`) | `3 · no what-if card produces no meaningful cost change` |
| 4 · subscription coverage explained once (AC-9.4) | A06 + A04 | `4 · subscription coverage is explained once, not repeatedly` |
| 5 · no technical workload descriptions in the primary UI (AC-9.5) | A03 + A05 (`c736030`) + A06 | `5 · no technical workload descriptions in the primary UI` |
| 6 · sensible rounding (AC-9.6) | A03 | `6 · user-facing costs round sensibly` |
| 7 · no "Who runs the model?" (AC-9.7) | A03 | `7 · no ambiguous "Who runs the model?" label` |
| 8 · harness selection removed from primary, cost-neutral (AC-9.8) | A03 | `8 · harness selection is gone from the primary estimator ...` |
| 9 · visible controls have a purpose and update state (AC-9.9 / item 9) | A03 (host tiles), A04, A05 | `9 · visible controls have a purpose and update state` |
| 10 · URL/share/restore consistency (item 10) | existing URL code + A03/A04/A06 render loop | `10 · URL, share and restored state render the same result` |
| AC-9.10–9.12 (rows free of assessments, conditional plan row, single primary total) | A04 / A06 | `11 · comparison rows, conditional plan row and one primary total` |

## Test coverage decisions

- Expected dollars are computed by the engine (`computeResults`) in every test; the handful of literal figures the spec names ($115, $135 → $115, $6.68/$28.64, $2/$7/$8/$14/$62/$115) are asserted against engine output first and then against rendered strings.
- Visible-text checks mirror what a visitor sees: closed `<details>` content is stripped (including `See the numbers` and `Customize my setup`) before asserting no cents, no decimal frequencies, no `tokens`/`sessions`, and the single `$7` total.
- AC-9.3a deviation (carried over from A06): `?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash` legitimately renders two cards under the §7.4 rule table (`double_autonomous` and `cheaper_model`); AC-9.3a is asserted as "no card with equal before/after, `autonomous_offpeak` dropped, `cheaper_model` quotes $135 → $115", not "exactly one card".
- AC-9.12: the exact range `$3.79 – $11.36` is deliberately not in `See the numbers`; it appears in the closed compare details, the closed route panel and the editorial research anchors table. The test asserts it is absent from the visible primary area and still present in the page markup.
- Item 9's model-chip test allows one documented price tie (GPT-6.2 Sol / Claude Sonnet 5.6) and asserts the compare row labels the tie with `Same estimate as Claude Sonnet 5.6` instead of duplicating a row; every chip still updates `state.route`.

## Files

- `tests/harness-cost-a07.test.mjs` — new, 36 tests across 11 blocks (AC-9.1–9.12 + URL/share/restore).
- `research/addendum/A07-IMPLEMENTATION-NOTES.md` — this file.
- Evidence (wiki): `/home/matthew/wiki/projects/manfruit-addendum/evidence/A07/` — `FIXES.md`, `a07-browser-check.mjs`, `browser-report.json`, `browser-check-stdout.txt`, `harness-tests.txt`, `npm-test.txt`, `build.txt`, `screenshots/`.

## Verification

- `node --test --test-concurrency=1 tests/harness-cost-*.test.*` — 525/525 (489 prior + 36 new)
- `npm run build` — exit 0 (58 pages, canonical gate OK, image budget OK)
- `npm test` — 670 tests, 669 pass, 1 known pre-existing failure (`tests/popup-route-coverage.test.mjs`)
- Chrome CDP check (`evidence/A07/a07-browser-check.mjs`, built page on 127.0.0.1:4397): 19/19 checks — default state, AC-9.1 heavy URL, AC-9.3 what-if block, AC-9.8 `?h=hermes`, primary-control click → URL → reload → localStorage restore, what-if Apply → reload, mobile 390×844
- Engine/data/deepseek hashes identical to the A01–A06 baseline
