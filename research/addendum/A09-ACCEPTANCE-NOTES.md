# A09 — Independent acceptance testing notes (for A10–A12)

Full report with scores, evidence and reproduction steps:
`/home/matthew/wiki/projects/manfruit-addendum/evidence/A09/ACCEPTANCE.md`

**No production code was changed by A09.** Branch `manfruit/addendum`, HEAD before this commit `9c35168`.

## Verdict

Pass with one major UX finding. All addendum §11 criteria are met on desktop; on iPhone-width
screens §11 items 4 and 10 carry a major caveat. No blockers. Heavy power-user numbers reproduce:
DeepSeek Flash off-peak $115, mixed $138, GPT-6.2 Sol $2,400. Engine/data/hero/OG/fixture hashes
unchanged from A01. Unlisted posture intact (noindex/nofollow, HIDDEN_PATHS, no sitemap entry,
no links back, hero preserved).

## Defects handed to A10

### Major

- **M1 — On phone/tablet widths (< 1100 px) changing usage or model gives no visible result
  change.** The estimate updates in 2–4 ms and the URL changes, but the result panel sits
  1.0–1.7 viewport heights below the tapped control and off-screen (iPhone 390×844: tapping a
  usage tile leaves the total 1629 px below the viewport top; tapping a model chip leaves it
  1025 px below; 768 and 1024 widths: 1491 px below the estimator start). At ≥1100 px the sticky
  side panel already shows the update. Addendum §4 asks the visitor to see the result change
  without scrolling to another part of the page, and §11 item 10 makes the iPhone case the one
  that must work particularly well. Repro and evidence: `evidence/A09/after/p1-mobile-390-after-usage-tap.png`,
  `p1-mobile-390-after-model-tap.png`, `raw/a09-probe2.json`, `raw/a09-probe6.json`.
  Suggested direction: a compact live total echo on narrow viewports (or reorder the narrow
  layout so the result follows the usage control); keep the no-large-sticky rule and do not
  change desktop layout or math.

### Minors

- **m1** — Result card repeats "monthly cost" three times: h2 "Your monthly cost", eyebrow
  "Estimated monthly cost", "$7 / month".
- **m2** — When autonomous work drives the bill, the driver sentence and first takeaway repeat
  the same share (heavy: "Autonomous work is 59% of your estimated model bill." twice; GPT-6.2
  Sol: 62% twice). Trim the share from the takeaway when it is already the driver.
- **m3** — First-screen basis line includes "15.1B tokens"; tokens are otherwise unnecessary in
  the primary flow. Consider moving the token count into "How these numbers were built".
- **m4** — With a subscription on, plan coverage is restated three times in result + compare
  (eyebrow, takeaway, comparison row). Low priority; each adds context.

## Verified not defects

- "guaranteed" appears only in "not a guaranteed bill".
- Bare URL restoring the last setup from localStorage with a notice is preserved behaviour
  (same as the old live page); a fresh visitor gets the $7 default.
- The comparison's current row repeating the total anchors the comparison.
- Heavy range $67–$203 / $81–$245 / $1,400–$4,200 = engine model range + $2.04 electricity
  (A01: $65.03–$200.98 + $2.04 = $67.07–$203.02).
- Edge/invalid URLs and empty/negative activity inputs are sanitised with no NaN and no errors.

## Evidence

`/home/matthew/wiki/projects/manfruit-addendum/evidence/A09/` — `ACCEPTANCE.md`,
`before/` (live old first screens), `after/` (36 screenshots), `raw/` (5 JSON reports),
and the 6 CDP scripts used.
