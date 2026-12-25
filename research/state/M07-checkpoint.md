# M07 checkpoint — editorial content, SEO, Tools navigation + internal links

**Task:** `t_07a65647` · **Branch:** `manfruit/sprint` · **Commits:** `839793b`, `667b4ba`
**Full report:** `/home/matthew/wiki/projects/manfruit/evidence/M07/M07-report.md`

## What this card changed

1. **Contextual internal links** from six cost-related blog posts to `/tools/ai-harness-cost-calculator/`:
   - `cost-to-run-an-agent` (in "The monthly budget I would use")
   - `my-175-ai-agent-rig` (in "What does it cost to run every month?")
   - `best-ai-model-for-agent-work` (after the DeepSeek pricing rule paragraph)
   - `my-default-model-stack-for-ai-agent-work` (after the DeepSeek clock wrinkle)
   - `a-feature-that-makes-your-agent-show-its-receipts` (after the cache-blend paragraph)
   - `how-do-you-throw-something-at-an-agent-for-nine-hours` (in "What it cost")
2. **DeepSeek calculator cross-link:** one `<li>` added to its related-reading block. Its own four links untouched.
3. **Tools nav active state:** mobile menu tool links now carry `aria-current="page"` and a matching weight rule in `Header.astro` (desktop surfaces already had it via `tools[]`).
4. **New test file `tests/harness-cost-integration.test.mjs`** (13 tests): single `tools[]` array + 3 surfaces + active state, BaseHead/JSON-LD wiring, related links + blog posts exist, scoped blog backlinks, DeepSeek cross-link, built-HTML nav active state, OG/Twitter/meta description, every internal href resolves in `dist/`, blog posts and DeepSeek page render the link.

## What was already in place (verified, not rebuilt)

M05/M06 had already shipped the canonical URL, title/description, OG card (`public/images/og/ai-harness-cost-calculator.jpg`), `WebApplication` + `FAQPage` JSON-LD from `faqEntries()`, the header Tools entry, the ten editorial sections, the five-profile anchor table, FAQ, Orbit block and tool-side related reading. M07 verified all of it against the built output and left it unchanged.

## Verification

- `npm run build` — 58 pages, canonical gate OK, image budget OK (heaviest 0.99 MB).
- `npm test` — 357 tests, 356 pass, 1 fail = the pre-existing `tests/popup-route-coverage.test.mjs` (unchanged baseline).
- Targeted: `harness-cost-integration` 13/13, `harness-cost-static-content` 11/11, `deepseek-static-content` + `analytics-instrumentation` green.
- Built HTML check: canonical, `og:*`, `twitter:*`, meta description (161 chars), 3 `aria-current="page"` nav links for the tool, 0 for DeepSeek, sitemap includes the tool.

## Open for later cards

- Nothing blocking M08/M09. The slim client dataset (602 KB bundle) remains open from M06.
