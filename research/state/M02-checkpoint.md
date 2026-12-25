# M02 Checkpoint — Blog + DeepSeek Calculator Architecture Review

**Card:** M02 · **Task:** `t_91b8cc01` · **Assignee:** felix
**Date:** 2026-12-25 (PST) · **Status:** complete
**Scope delivered:** read-only architecture review (no production code edited). Blueprint for M04/M05/M07 written.

## Artifacts

| File | What it is |
|---|---|
| `research/BLOG-ARCHITECTURE.md` | Full review: blog platform, design tokens, header/nav Tools surfaces, SEO/JSON-LD, analytics, build/test/deploy gates, DeepSeek page structure + styling vocabulary, DeepSeek engine/data/UI architecture, explicit reuse matrix, recommended file layout + module APIs + DeepSeek schedule adapter + test plan + integration table, 16-item pitfall checklist, per-card handoff |
| `research/state/M02-checkpoint.md` | This checkpoint |
| `evidence/M02/` (wiki) | Copy of both files under `/home/matthew/wiki/projects/manfruit/evidence/M02/` |

**Branch/commit:** `manfruit/sprint` — commits recorded in the completion summary. No other branch touched; nothing pushed; nothing deployed; no production file changed.

## Baseline verification (2026-12-25, repo at `6e4daf9`)

- `npm test` → **145 tests, 144 pass, 1 fail**. The single failure is pre-existing and unrelated to tools: `tests/popup-route-coverage.test.mjs` (4 public posts have no popup campaign and no `showPopup: false`: `how-i-fix-paper-cuts-in-my-agent`, `how-to-upgrade-openclaw-without-getting-locked-out`, `orbit-a-workspace-for-you-and-your-agent`, `vnc-from-my-phone`). Flagged for M12; do not fix in this sprint.
- `node --test tests/deepseek-pricing.test.js tests/deepseek-usage-windows-ui.test.js tests/deepseek-static-content.test.js tests/analytics-instrumentation.test.mjs` → **135/135 pass, 0 skip** (dist was built, so the 9 dist-level assertions ran).
- `node scripts/check-image-budget.mjs` → OK, 57 pages, heaviest 0.99 MB.
- `node scripts/check-canonical-build.mjs` → OK.
- Live `https://notesfromtheloop.com/tools/deepseek-usage-windows/` fetched read-only; live build lags the repo (static snapshot dated Dec 18) but matches section order/copy of `dist/`.
- Built asset sizes: page HTML 40.3 KB, page CSS 12.3 KB, page client JS 28.9 KB; masthead source JPEG 393.6 KB; OG JPEG 155.4 KB.

## Key findings for M04/M05/M07

1. **One static+client contract.** DeepSeek renders a build-time UTC snapshot from pure helpers and re-renders in the browser with the *same* pure string-builder module (`deepseek-usage-windows-ui.js`), controls shipping `disabled`, build-time stamps removed on init. The new tool copies that architecture: data → pure engine → pure UI string builders → page; no framework, no new deps.
2. **Page-local CSS is mandatory.** Astro scoped styles cannot reach client-rebuilt markup, so the tool CSS is page-global and namespaced (`.dw-*`). The new page uses `.hc-*` and only `global.css` tokens; it never imports or edits `deepseek-usage-windows.css`.
3. **DeepSeek schedule/holidays are imported, not copied.** `harness-cost-deepseek.js` imports `deepseek-pricing.js` (`getCoverage`, `getCalendar`, `getRules`, `PRICING_META`) to turn a schedule into a peak share (`byCategory` uniform check, holiday/unverified flags). Bundle `timeRule.q` vs computed share is asserted equal in tests (W11 → $3.24, 26h noon PST q=0.2692 → $4.11, 8h 06:00Z q=0.5 → $4.86). Do **not** import `deepseek-usage-windows-ui.js` (it drags the whole DeepSeek page copy into the bundle); write local formatters and test the rounding convention.
4. **Recommended layout** (exact paths in the report §4.1): `src/pages/tools/ai-harness-cost-calculator.astro`, `src/styles/ai-harness-cost-calculator.css`, `src/lib/harness-cost-{data,engine,deepseek,ui}.js`, `src/assets/headers/ai-harness-cost-calculator.jpg`, `public/images/og/ai-harness-cost-calculator.jpg`, four new test files. Only edits outside: one entry in `Header.astro` `tools[]` (feeds all 3 nav surfaces), blog contextual links, optional DeepSeek related-link.
5. **Hard gates that bite:** image budget (600 KB/file, 2.5 MB/page, fails build), canonical build check, OG card must exist at 1200×630 JPEG, dist-based tests skip silently without a build, `dataLayer.push({event:…})` never reaches GA4 (use `ntflTrack`/`track()`), Header classifier only knows `.dw-orbit` → use explicit `data-track-placement`, mobile header at ≤680px and inline Tools only ≥1080px, no `/tools/` index page exists, DeepSeek tests are literal-source assertions (leave that file alone).

## Next cards per M01 handoff (map)

- **M04:** engine/data wiring per report §4.1–§4.2, §4.4, §4.5 items 1–5.
- **M05:** static reference sections, provenance/labels from dataset metadata + `PRICING_META` (report §4.3 item 4).
- **M06/M07:** UI + integration per report §2.2, §2.3, §4.3, §4.5 items 6–7, §4.6, §5.
- **M09:** §5 is the regression checklist; baseline 144/145 with the known popup-route-coverage failure.
- **M12:** full `npm run build` + `npm test`, note the known failure, no deploy.
