# A10 — Defect remediation notes (for A11)

Full report with before/after measurements and screenshots:
`/home/matthew/wiki/projects/manfruit-addendum/evidence/A10/FIXES.md`

Branch `manfruit/addendum`. No deploy, no push, no links added to the unlisted page.

## What changed

- **M1 (major, A09) — visible result on phones/tablets.** New `.hc-mini` live echo: below 1100 px a
  49 px bar pinned to the bottom of the viewport shows the same whole-dollar total and range
  ("Est. $14 / month · range $9 – $23 · Details ↓") and links to `#your-monthly-cost`. It shows
  only while the visitor is inside the estimator (or an open Customize panel) and the real total
  is not fully on screen; the client hides it on scroll/resize/breakpoint change. No sticky rule
  was added (the desktop aside remains the only `position: sticky`), no math, no desktop layout change.
- **m1** — result-card eyebrow dropped when no plan is selected; the h2 "Your monthly cost" is the
  single label above "$7 / month".
- **m2** — the takeaway no longer repeats the autonomous share the driver sentence just stated
  ("DeepSeek V4.1 Flash is the cheapest route here — about 21× less…"; "Autonomous work is the part
  where the model choice matters most.").
- **m3** — the answer-foot line no longer prints "15.1B tokens"; the count stays in the
  measured-spending card where the $49/$131 figures are explained.
- **m4** — plan eyebrow shortened to "Assuming your plan covers conversations"; the paid-plan
  takeaway now starts "Autonomous work stays on the API." The comparison row's conditional label
  is kept deliberately (it qualifies those rows).

## Verification

- New `tests/harness-cost-a10.test.mjs` (24 tests). Updated 4 copy assertions in
  `tests/harness-cost-a06.test.mjs` and `tests/harness-cost-ui.test.js` that encoded the old copy.
- `node --test tests/harness-cost-*.test.*` → 564/564 pass.
- `npm test` → 709 tests, 708 pass, 1 fail (the known pre-existing `tests/popup-route-coverage.test.mjs`).
- `npm run build` → 58 pages, canonical + image budget gates OK.
- Engine/data/DeepSeek/fixtures/hero/OG sha256 identical to the A01 baseline; unlisted posture
  (noindex/nofollow, HIDDEN_PATHS, no sitemap entry, 0 links back, hero preserved) re-checked.
- Browser re-verification at 390×844 touch, 414, 768, 1024, 1099, 1100, 1280, 1440:
  echo $7 → $14 → $257 on tap, hidden when the result is on screen and in compare; 0 console errors.

## Left as is (see FIXES.md §5)

Comparison-row plan wording; "Total monthly cost of ownership" inside "See the numbers"; the
49 px echo overlapping the bottom of the viewport while in the controls; narrow layout order
unchanged.
