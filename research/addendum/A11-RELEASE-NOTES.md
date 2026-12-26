# A11 — Release candidate: verification results and handoff

**Card:** A11 · **Date:** 2026-12-25 (PT)
**Repo / branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/addendum` (cut from `main` at `6e715a7`)
**Evidence root:** `/home/matthew/wiki/projects/manfruit-addendum/evidence/A11/`
**Deliverables:** `/home/matthew/wiki/projects/manfruit-addendum/deliverables/`
**No production deploy, no merge to main/master.** The unlisted live page was not touched.

---

## 1 · What this card did

- Re-ran the full harness suite, `npm test` and `npm run build` on the final branch tip.
- Re-verified preserved assets/SEO/unlisted posture statically and in a browser.
- Re-captured the final desktop + mobile states from the built page (`dist/`).
- Pushed `manfruit/addendum` to `origin` (branch only).
- Wrote the release-candidate doc, screenshot set and maintenance notes in the addendum deliverables folder.

---

## 2 · Verification results

| Check | Result |
|---|---|
| `node --test --test-concurrency=1 tests/harness-cost-*.test.*` | **564 / 564 pass** (95 suites) |
| `npm test` | **709 tests, 708 pass, 1 fail** — only the known pre-existing `tests/popup-route-coverage.test.mjs` |
| `npm run build` | **OK** — 58 pages; `canonical: OK`; `images: OK — 58 pages, heaviest 0.99 MB` |
| Page size (built HTML) | 136,042 bytes |
| Console during browser run | 0 errors / 0 exceptions (analytics hosts blocked) |
| Mobile overflow (390×844) | none (`scrollWidth 390 = innerWidth 390`) |
| Sticky elements at 390×844 | only the 59 px site header (the 49 px total echo is `position: fixed`, shown only while in the controls) |

### Preservation (re-verified this card, byte-identical to A10/A09/A08/A01)

| File | sha256 |
|---|---|
| `src/lib/harness-cost-engine.js` | `6380dbcd42d6737b0452883e35f7f52268249cc33183e55882735db7d791afd2` |
| `src/lib/harness-cost-data.js` | `7e3ea5e561c3322d8c9413133866b192935e13d60f9e8861b83c00363554a670` |
| `src/lib/harness-cost-deepseek.js` | `023b1cc6a9d2ea060538d8b8ebbde4fc131ed770daeba03611837de26586a56d` |
| `tests/fixtures/harness-cost-fixtures.json` | `fe028ef7c971117e3326c56397ba349a0e03490b1a19ff2275847bb358e6791d` |
| `src/assets/headers/ai-harness-cost-calculator.jpg` (hero) | `535aff81b4025082266e7e9cde255ee97a488316e14cfa627690f6d0550f9b9a` |
| `public/images/og/ai-harness-cost-calculator.jpg` (OG) | `c96425efa1185117b90094c2427c10a0c08c908f623960f6ba80df36c4d2fedc` |

`git diff --name-only main..HEAD` does not touch the engine, dataset, DeepSeek module, fixtures, hero, OG card, `src/lib/deepseek-pricing*.js`, `src/consts.ts` or `src/components/Header.astro`.

### Unlisted posture (checked in `dist/`)

- `<meta name="robots" content="noindex, nofollow">` present.
- Canonical `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/` present.
- Only self-referencing links inside the page (the canonical tag and the stylesheet); no anchor to the calculator.
- `dist/sitemap-0.xml` contains **0** entries for the path.
- `HIDDEN_PATHS` in `src/consts.ts` still lists `/tools/ai-harness-cost-calculator/`.
- Site header Tools menu still lists only `/tools/deepseek-usage-windows/`.
- Hero `<picture>` preserved (AVIF + WebP srcsets + JPEG fallback).

### Numbers reproduced on the final build

| State | Total | Range |
|---|---|---|
| Default (Everyday personal assistant, DeepSeek V4.1 Flash off-peak, existing computer) | **$7** | $4 – $11 |
| Autonomous coding and project work | **$14** | $9 – $23 |
| Heavy power user, DeepSeek off-peak | **$115** | $67 – $203 |
| Heavy power user, DeepSeek mixed hours | **$138** | $81 – $245 |
| Default usage on GPT-6.2 Sol API | **$91** | $37 – $179 |
| Heavy power user on GPT-6.2 Sol API (`?p=power_user&i=heavy&m=gpt-6-2-sol`; compare row in `after-desktop-1440-compare-heavy.png`) | **$2,400** | $1,400 – $4,200 |
| Everyday personal assistant + ChatGPT Plus plan | **$23** | $22 – $25 |
| Default on a cloud VPS | **$29** | $26 – $33 |

### Mobile live echo (A10 fix) re-verified at 390×844 touch

| Step | Echo | Real total |
|---|---|---|
| First screen | hidden (`display: none`) | $7, off screen |
| Scrolled to usage tiles | visible, 49 px, `position: fixed`, "Estimated $7 / month range $4 – $11" | off screen |
| Tap "Autonomous coding and project work" | **$14 / month range $9 – $23** | $14, off screen |
| Tap "GPT-6.2 Sol" | **$257 / month range $151 – $463** | $257, off screen |
| Scrolled to the result card | hidden | $257 on screen |
| Scrolled into compare | hidden | — |

---

## 3 · Files changed on the branch (vs `main`)

Code: `src/lib/harness-cost-ui.js`, `src/pages/tools/ai-harness-cost-calculator.astro`, `src/styles/ai-harness-cost-calculator.css`.
Tests: `tests/harness-cost-a03/a04/a05/a06/a07/a08/a10.test.mjs` (new), plus updated `harness-cost-acceptance`, `-accessibility`, `-remediation`, `-static-content`, `-ui` tests.
Docs: `research/addendum/*` (REDESIGN-SPEC, COPY-DECK, A03–A11 implementation/acceptance/remediation/release notes).

---

## 4 · Handoff — deploying later (requires authorization)

```bash
cd /home/matthew/kenmazaika-blog
git fetch origin && git checkout manfruit/addendum && git pull --ff-only
git log --oneline main..manfruit/addendum        # review the 15+ commits
npm run build && npm test                        # expect 564/564 harness, 708/709 npm
# then: open a PR from manfruit/addendum into main, or (with approval) fast-forward main
git checkout main && git merge --ff-only manfruit/addendum
npm run deploy                                   # build + canonical gate + image gate + wrangler deploy
```

Never run a bare `wrangler deploy` (it skips the two build gates). After deploy, the page URL stays `/tools/ai-harness-cost-calculator/`, unlisted, `noindex, nofollow`.
