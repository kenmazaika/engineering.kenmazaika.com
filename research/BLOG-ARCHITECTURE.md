# M02 — Blog + DeepSeek Calculator Architecture Review

**Sprint:** Manfruit — AI Harness Cost Calculator (OpenClaw & Hermes)
**Card:** M02 · **Board task:** `t_91b8cc01` · **Author:** felix
**Date:** 2026-12-25 (PST)
**Repo/branch:** `/home/matthew/kenmazaika-blog` @ `manfruit/sprint` (base `6e4daf9`)
**Companion:** `research/state/M02-checkpoint.md`
**Evidence copy:** `/home/matthew/wiki/projects/manfruit/evidence/M02/`

**Read this if you are M04 / M05 / M07:** §4 is the blueprint (file layout, helper APIs, tests, integration points); §5 is the pitfall list (build gates, nav surfaces, analytics, mobile header, pre-existing test failure). §1–§3 are the evidence behind those recommendations and are read-only observations of the current codebase.

**Scope:** read-only review. No production file was edited in this card. Everything below was read from the repo at `6e4daf9`, the local `dist/` build, and the live URL on 2026-12-25.

---

## 0. Verification performed in this card

| Check | Command | Result |
|---|---|---|
| Working tree / branch | `git status --short`, `git branch --show-current` | clean at start; `manfruit/sprint` |
| Full test suite (baseline) | `npm test` | **145 tests, 144 pass, 1 fail** — the only failure is pre-existing and unrelated: `tests/popup-route-coverage.test.mjs` (4 blog posts lack a popup campaign or `showPopup: false`: `how-i-fix-paper-cuts-in-my-agent`, `how-to-upgrade-openclaw-without-getting-locked-out`, `orbit-a-workspace-for-you-and-your-agent`, `vnc-from-my-phone`). Not caused by tools work; do **not** fix inside this sprint. |
| DeepSeek + analytics tests | `node --test tests/deepseek-pricing.test.js tests/deepseek-usage-windows-ui.test.js tests/deepseek-static-content.test.js tests/analytics-instrumentation.test.mjs` | **135 tests, 135 pass, 0 skip** (dist is built, so the dist-level static test ran: 9/9) |
| Image budget gate | `node scripts/check-image-budget.mjs` | OK — 57 pages, heaviest page 0.99 MB (`blog/orbit-a-workspace-for-you-and-your-agent/`); limits 600 KB/file, 2.5 MB/page |
| Canonical gate | `node scripts/check-canonical-build.mjs` | OK — every canonical, sitemap loc and robots entry uses `notesfromtheloop.com` |
| Live page | `web_extract` of `https://notesfromtheloop.com/tools/deepseek-usage-windows/` | Live build is an older deploy (static snapshot dated Dec 18) but the section order, copy, tables and status block match the repo's `dist/tools/deepseek-usage-windows/index.html` |
| Build artifacts | `wc -c dist/tools/deepseek-usage-windows/index.html dist/_astro/deepseek-usage-windows.*` | page HTML 40.3 KB · page CSS 12.3 KB · page client JS 28.9 KB |
| Image assets | `ls -la` | masthead source `src/assets/headers/deepseek-usage-windows.jpg` 393,602 B; OG card `public/images/og/deepseek-usage-windows.jpg` 155,383 B |

---

## 1. The blog platform (what the new page inherits for free)

### 1.1 Stack

- Astro `^7.0.7`, static output, `site: 'https://notesfromtheloop.com'` (`astro.config.mjs`). Node `>=22.12.0` (running v22.22.3). No React/Vue/Svelte, no Tailwind, no CSS-in-JS.
- Integrations: `@astrojs/mdx` (with `remarkStripDuplicateTitle`, `rehypeResponsiveImages`), `@astrojs/sitemap` (filters out `HIDDEN_SLUGS` / `HIDDEN_PATHS` from `src/consts.ts`; adds per-post `lastmod`).
- Dependencies: `@astrojs/rss`, `@fontsource/inter`, `@fontsource/newsreader`, `satori`, `sharp`, `shiki`. **No new dependency is needed for the calculator.**
- Styling: one global stylesheet `src/styles/global.css` (1467 lines) + one page-scoped stylesheet per tool, imported in the page frontmatter.
- Cloudflare Worker `worker/index.js` serves `/api/subscribe` and canonical-host redirects; `wrangler.json` publishes `./dist` as static assets. `public/_redirects` holds legacy 301s.

### 1.2 npm scripts and the build gates

```
dev            astro dev
generate:og    node scripts/generate-og.mjs      # blog-post OG cards -> public/og/*.jpg (satori+sharp)
prebuild       node scripts/optimize-images.mjs  # public/_img responsive variants for markdown images
build          npm run generate:og && astro build && node scripts/check-canonical-build.mjs && node scripts/check-image-budget.mjs
images:budget  node scripts/check-image-budget.mjs
deploy         npm run build && wrangler deploy
test           node --test --test-concurrency=1
```

Constraints the new tool must satisfy:

- **`generate-og.mjs` only covers blog posts and the site default.** A tool page's OG card is a hand-made static JPEG under `public/images/og/` (DeepSeek's is 1200×630, 155 KB). BaseHead hardcodes `og:image:width 1200` / `height 630`, so the new card must be 1200×630 JPEG and under 600 KB.
- **`optimize-images.mjs` + `rehype-responsive-images.mjs` only touch markdown images** referenced from `src/content/blog`. They do not touch `.astro` pages, so the tool's hero must go through `astro:assets` `<Picture>` (as DeepSeek does) and any `.astro`-level `<img>` must point at an already-small file.
- **`check-image-budget.mjs`** parses every built HTML page, sums the fallback `<img src>` per page (≤ 2.5 MB) and checks every `src`/`srcset` candidate (≤ 600 KB). A 5 MB PNG hero fails the build.
- **`check-canonical-build.mjs`** fails if any `canonical` or `og:url` does not start with `https://notesfromtheloop.com`. That comes from `Astro.url.pathname` + `Astro.site` in BaseHead, so a normal Astro page passes automatically — but never hardcode a URL that disagrees.
- **Sitemap** automatically includes any page under `src/pages/tools/` (verified: `/tools/deepseek-usage-windows/` is in `dist/sitemap-0.xml`). Do **not** add the new tool to `HIDDEN_PATHS`.
- `npm test` runs `node --test` over `tests/` with `--test-concurrency=1`. Tests are plain ESM + `node:test` + `node:assert/strict`. `tests/deepseek-static-content.test.js` reads `dist/...` and **silently skips when `dist/` has not been built** — run `npm run build` before `npm test` for the dist-level checks to actually run.

### 1.3 Design tokens (`src/styles/global.css` `:root`)

| Token | Value | Use |
|---|---|---|
| `--font-body` | `'Inter', system-ui, …` | body |
| `--font-heading` | `'Newsreader', Georgia, serif` | h1–h6, big numbers |
| `--font-mono` | `'JetBrains Mono', monospace` | code |
| `--color-bg` / `--color-bg-card` | `#ffffff` | page / cards |
| `--color-bg-secondary` | `#f7f4fc` | intro band, stat grid, fallback callout |
| `--color-text` | `#17141c` | ink |
| `--color-text-secondary` | `#5f5a6b` | labels, notes |
| `--color-text-muted` | `#8d8798` | tiny notes |
| `--color-border` | `#e7e1f0` | rules, table lines, inputs |
| `--color-border-light` | `#f0ebf8` | subtle rules |
| `--color-accent` / `-hover` / `-light` | `#6d28d9` / `#5b21b6` / `#f3eefc` | links, focus ring, recommendation callout |
| `--max-width` | `740px` | `.content` |
| `--border-radius` | `6px` | controls, cards |
| `--font-size-base` / `--line-height-base` | `1.0625rem` / `1.8` | body |

Pages also load Google Fonts directly (`Inter:wght@400;500;600`, `Newsreader:opsz,wght@6..72,500;6..72,600`, `JetBrains Mono:wght@400;500`) plus preconnects — the DeepSeek page does this in `<head>` and the new page should match.

Typography rules from global.css: `h1` 2.4rem/1.15 `-0.02em`; `h2` 1.6rem with `padding-bottom .35em` + light bottom border; `h3` 1.25rem — but the DeepSeek page **overrides** these inside `.dw-page` (h1 clamp `2.65rem → 5rem`, `-0.045em`, max-width 13ch; `.dw-h2` 1.5rem/1.2 no border; `.dw-h3` 1.12rem) because the page is a tool, not an article.

### 1.4 Header, nav and the Tools surfaces (`src/components/Header.astro`)

- One `tools` array at the top of the component feeds **three** rendered surfaces: `.site-nav-tools-inline` (visible `@media (min-width: 1080px)`), `.site-nav-tools` (a `<details>` disclosure for desktop widths below 1080), and `.site-nav-mobile` → `<details><summary>Menu</summary>` with a `Tools` section (mobile header appears `@media (max-width: 680px)`).
- Adding a tool is a **one-line entry** in that array with `label`, `href`, and `active: pathname.startsWith('/tools/<slug>')`.
- Every tool link carries `data-track-placement="nav"` and gets classified by the single delegated click listener in Header.astro.
- There is **no `/tools/` index page** — `src/pages/tools/` holds only `deepseek-usage-windows.astro`. Tool discovery surfaces are: the header Tools list (3 renders), the hand-written `related-posts` block on each tool page, and contextual links in blog posts (7 blog posts currently link to `/tools/deepseek-usage-windows/`).
- Header order in `<body>`: `<noscript>` GTM iframe → `<Header />` → `<main id="main">` → `<Footer />`. The sticky header is `position: sticky; top: 0; z-index: 100;`.

### 1.5 BaseHead, SEO and structured data (`src/components/BaseHead.astro`)

- Canonical: `new URL(Astro.url.pathname, Astro.site)`; OG/Twitter tags; GTM container `GTM-MF3D6HNN`; site-wide `Person` + `WebSite` JSON-LD.
- `window.ntflTrack = function (name, params)` is the **only** transport that reaches GA4 (`gtag('event', …)`); a plain `dataLayer.push({event: …})` is dropped by the container. `tests/analytics-instrumentation.test.mjs` enforces this for the DeepSeek page.
- `withPublication()` in `src/consts.ts` is a blog-layout helper (~68-char title budget). Tool pages set their `<title>` directly; the existing dist test asserts DeepSeek's title is ≤ 68 chars and carries the query words. The new page should follow the same style: descriptive, ≤ 68 chars, no `— Notes from the Loop` suffix.
- Page-level JSON-LD is added by the page itself: DeepSeek emits `WebApplication` (free offer, `applicationCategory: 'UtilitiesApplication'`, `url` = canonical) and `FAQPage` whose answers are generated by the **same helper** that renders the visible FAQ (`faqEntries()`), so schema and copy cannot drift. The dist test asserts the FAQ answer text appears verbatim in visible HTML.

### 1.6 Analytics patterns in use on the DeepSeek tool

- Event helper inside the page script: `track(event, detail)` wraps `window.ntflTrack` and always adds `tool: 'deepseek-usage-windows'` and `page_path`.
- Events emitted: `deepseek_tool_plan_change` (deduped per page load with a `Set` keyed `start:duration`), `deepseek_timezone_changed` (deduped per zone; IANA names only, no PII), `bookmark_prompt_dismissed` (dismiss of the hidden yellow notice; dismissal stored in `localStorage` under `nfdl.deepseek.notice.bookmark.v1`).
- Curated links use `data-resource="…"` + `data-track-placement="…"` and are emitted by Header's classifier as `resource_click` (e.g. `deepseek_pricing_source`, `youtube_walkthrough`).
- `src/lib/analytics.js` provides `track()`, `pageTypeFor()` and `categoryFor()`; both path classifiers return `'other'` for `/tools/...` — acceptable (DeepSeek doesn't use them), but don't assume a `tools` page type exists.

---

## 2. The DeepSeek Usage Windows tool (structure + styling)

**Files:** `src/pages/tools/deepseek-usage-windows.astro` (802 lines, ~1/3 frontmatter, 1/2 HTML, ~400-line client script), `src/styles/deepseek-usage-windows.css` (982 lines), `src/lib/deepseek-pricing.js` (engine), `src/lib/deepseek-pricing-data.js` (data), `src/lib/deepseek-usage-windows-ui.js` (pure HTML-string builders).

### 2.1 Section order and boundaries

| # | Section | Wrapper / notes |
|---|---|---|
| 1 | **Intro band** — full-bleed `--color-bg-secondary`, 1px bottom border, `<Picture>` masthead art (eager, `fetchpriority="high"`, widths 640/960/1280, desktop `max-height: 58vh; object-fit: cover`), then `.article-shell.dw-intro-shell` with `<h1>`, `.article-deck.dw-intro`, `.dw-lead`, `.dw-intro-note` | `.dw-intro-band` |
| 2 | **Bookmark notice** — pale-yellow `#fbf3d5` flex bar, ships `hidden`, JS un-hides unless dismissed | `.dw-notice` (in `.dw-tool-shell`, outside `.dw-tool`) |
| 3 | **Tool root** — `max-width: 720px`, centred | `.dw-tool[data-dw-root]` |
| 3a | Local time — icon label + `<select>` (disabled until JS) + `.dw-fallback` "static UTC preview" note | `.dw-section`, visually hidden `h2.dw-sr` |
| 3b | Current status — clock, big regime line (`.dw-regime`, heading font 1.62rem), countdown, next transition, `.dw-buildtime` | `.dw-section` |
| 3c | The week ahead — legend, axis labels, 7 rows of CSS bar segments (`role="img"` + `aria-label` per row), caption, holiday note, `<details>` day-by-day list | `.dw-section` |
| 3d | Planner — two `<select>`s in `.dw-controls` grid (2-col → 1-col ≤ 520px), results injected into `.dw-results[aria-live="off"]`: `.dw-stats` 2-cell grid (bg-secondary, 1px border, heading-font 1.6rem values), breakdown line, finish line, notes, `.dw-recommendation` (accent-light, 2px accent left border) | `.dw-section` |
| 3e | Pricing reference — prose + tables + timezone table + workload table + FAQ, all rendered at build time from the dataset helpers | `.dw-section.dw-pricing` with `.dw-h3`, `.dw-table-wrap`, `.dw-table`, `.dw-faq` |
| 4 | Methodology and sources — prose, verified/through dates, version, estimate caveat | `.dw-method` |
| 5 | Orbit CTA block — eyebrow, h2, copy, primary/secondary buttons (44px min-height) with `data-track-placement` / `data-resource` | `.dw-orbit` |
| 6 | Related reading — 4 hand-picked blog links | `nav.related-posts` (global component styling) |
| 7 | Newsletter — `<NewsletterSignup placement="deepseek_usage_windows" variant="endnote" …/>` | `.dw-newsletter` wrapper (`width: min(100% - 2.5rem, 720px)`) |

Section rhythm: `.dw-section { margin-top: 1.7rem; padding-top: 1.6rem; border-top: 1px solid var(--color-border); }`; first two sections are deliberately tighter (no rule, 24px rhythm) so the tool opens right under the notice (`.dw-tool > .dw-section:first-of-type`, `:nth-of-type(2)`).

### 2.2 Visual vocabulary the new tool should reuse (not reinvent)

- **Page namespacing.** All DeepSeek classes are `.dw-*` under `.dw-page`, and the page defines its own local variables (`--dw-off/--dw-peak/--dw-plan`). Comment in the CSS explains why: *client-rebuilt markup cannot receive Astro's scoped-style attribute*, so styles must be page-global and namespaced. The new page must use its own prefix (recommend `.hc-` / `.hc-page`) and never reuse `.dw-*`.
- **Form controls.** `select.dw-select` / `.dw-zone-select`: `min-height: 44px`, `font: inherit`, `font-size: .84–.88rem`, `background: var(--color-bg-card)`, `border: 1px solid var(--color-border)`, `border-radius: var(--border-radius)`, `:disabled` → muted text + default cursor, `:focus-visible` → `outline: 2px solid var(--color-accent); outline-offset: 2px`. Labels are `.dw-field label` (0.79rem, secondary).
- **Cards / stat grid.** `.dw-stats` = 2-column grid, `--color-bg-secondary`, 1px border, 6px radius, divider via `.dw-stat + .dw-stat { border-left }`. Values in heading font, tabular numerals. On ≤ 520px padding tightens and value drops to 1.42rem.
- **Tables.** `.dw-table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }` + `.dw-table` (0.86rem, `padding: .42rem .65rem`, 1px bottom rules, header bottom rule in `--color-text`, `caption.dw-sr`), numeric columns `nth-child(n+3)` get `font-variant-numeric: tabular-nums`.
- **Charts.** No chart library: pure CSS-positioned `<span>` segments inside a 15px-tall rail, percentages computed in JS. Each row is `role="img"` with a full sentence `aria-label`; a `<details>` list provides the same data as text. Legend swatches are 10px squares (off-peak mint `#dcecdc`, surge peach `#f4c6ba`, plan outline `#2f6b4d`, now = 2px ink line). Colors are decoration only — the aria-label carries the data.
- **Callouts.** (a) yellow dismissible notice; (b) `.dw-fallback` note with 2px left border in `--color-border`; (c) `.dw-recommendation` with `--color-accent-light` background and 2px accent left border; (d) `.dw-buildtime` italic-free small note that the client removes on init (the page ships honest build-time numbers and then replaces them, rather than shipping blank numbers).
- **Responsive behaviour.** Breakpoints: 1080px (header inline tools), 761/760px (masthead height cap ↔ full-bleed mobile band, h1 clamp), 680px (mobile header appears; `.article-shell` width `min(100% - 2.5rem, 840px)`, padding-top 1.35rem), 520px (planner controls collapse to one column, zone select full-width), 380px (chart label column 2.6rem → 2.35rem). `@media (prefers-reduced-motion: reduce)` disables chart transitions.
- **Accessibility.** `#main` landmark, visually hidden `h2.dw-sr` per tool section, real `<label for>`, `aria-live="off"` for the planner results (silent while ticking) — for a calculator driven only by user input an `aria-live="polite"` results region with a debounce is preferable; `aria-current="page"` in nav; skip link from Header.

### 2.3 How the static render and the client bundle fit together

1. **Frontmatter** computes a build-time snapshot: `now = Date.now()`, `fallbackTimeZone = 'UTC'`, then runs the *same pure helpers* the browser will run (`getStatus`, `getCalendar`, `getCoverage`, `chartHTML`, `resultsHTML`, `pricingTableHTML`, …). Everything visible is in the HTML; no JS is needed for the pricing reference, tables, FAQ, or even a labelled snapshot of the planner.
2. **HTML** ships controls `disabled`, the fallback note visible, and two `.dw-buildtime` stamps.
3. **Client `<script>`** (bundled by Astro into `_astro/deepseek-usage-windows.astro_*.js`, 28.9 KB) imports the engine and UI modules again, runs `initDeepSeekWindows(root)`: picks up stored preferences from `localStorage` (`nfdl.deepseek.zone`, `.start`, `.duration`), detects the browser zone via `Intl.DateTimeFormat().resolvedOptions().timeZone`, enables the controls, hides the fallback note, removes the build-time stamps, renders, and starts a 1-second `tick` guarded by `document.hidden` plus `visibilitychange`/`focus` resync. Day rollover triggers a calendar rebuild; minute rollover re-renders the start presets.
4. **Dedupe & PII.** Events fire on user action, not on ticks; zone/plan dedupe sets; only IANA zone names are sent.

The key architectural rule worth copying: **the UI module is pure string builders** (`no DOM, no clock, no storage`) shared by the Astro render and the browser bundle, so the static HTML and the live re-render are byte-identical for the same inputs, and it can be unit-tested in Node without a DOM.

---

## 3. DeepSeek pricing architecture (and what is reusable)

### 3.1 Data (`src/lib/deepseek-pricing-data.js`)

- `PRICING_DATASET` — data only: `version: '2026.12.16'`, `verifiedAt: '2026-12-16T17:57:36Z'`, `sourceUrl`, `sourceSnapshot`, `sourceSha256`, verbatim `quote`, `schedule` (`timeReference: 'UTC'`, `peakWeekdays: [1..5]`, `peakWindows: 01:00–04:00 & 06:00–10:00`, `boundaryConvention`), `models` (`deepseek-flash`, `deepseek-v4-pro`) with `ratesUsdPer1mTokens[category][regime]`, `defaultModel`, `multiplierPresentation`.
- `HOLIDAY_DATASET` — State Council 2026 + 2027 schedules in `Asia/Shanghai`, `verifiedThrough: '2027-12-31'`, `unverifiedFrom`, 62 dates; expanded to `HOLIDAY_DATES`, `HOLIDAY_BY_DATE`, `MAKEUP_WORKING_DATES`.

### 3.2 Engine (`src/lib/deepseek-pricing.js`)

Pure, dependency-free, **no DOM, no network, no implicit clock** — every entry point takes explicit UTC epoch milliseconds. No hard-coded offsets; all local time via `Intl.DateTimeFormat` with IANA zones; local day boundaries are found by searching, so 23/25-hour DST days fall out naturally.

Exports worth importing for our tool:

| Export | What it gives the calculator |
|---|---|
| `createPricingRules(options)` | rules object; also lets a test pass alternative windows/model without mutating shipped data |
| `getCoverage(startMs, endMs, { rules, timeZone })` | `peakMs`, `offPeakMs`, `multiplier` + `byCategory` (per-token-category peak ratio), `uniform`, `offPeakShare`, `holidayDates`, `holidayPeakSavedMs`, `unverifiedHolidayPeriod`, `localDays`, pricing version/verified metadata |
| `getCalendar(instantMs, { timeZone, days })` | consecutive local days split into peak/off-peak segments (chart, holiday dots) |
| `getStatus(instantMs)` / `getNextTransition` | current regime + next boundary |
| `getSegments`, `getPeakIntervals`, `classifyInstant` | lower-level interval logic |
| `getRules()`, `PRICING_META` | frozen rules; pricing + holiday versions, source URL, verified/through dates, 62 holiday date count |
| `MS_HOUR`, `MS_MINUTE`, `dateKeyInZone`, `zonedFields`, `zoneOffsetMs`, `formatInstant` | time helpers with the same conventions |

Important properties: `getCoverage`'s `multiplier` is **null** when token categories disagree (UI must then print a range, as `formatMultiplier` does); holiday dates are `Asia/Shanghai` calendar dates; windows past `verifiedThrough` are flagged `unverifiedHolidayPeriod` rather than silently treated as normal.

### 3.3 UI helpers (`src/lib/deepseek-usage-windows-ui.js`)

Pure string builders used by both renders: `zoneSelectOptionsHTML`, `chartHTML`, `detailsHTML`, `holidayNoteHTML`, `resultsHTML`, `pricingTableHTML`, `workloadsTableHTML`, `timezoneTableHTML`, `faqHTML`, plus formatters (`formatUsdRate` — 3 decimals below $0.10, else 2; `formatUsdAmount` — cents; `formatRatioShort`, `formatDuration`, `formatHoursWords`, `formatClock`, `zoneLabel`, `describeOffset`). Static reference content (`WORKLOAD_EXAMPLES`, `TIMEZONE_TABLE_ROWS`, FAQ entries) lives here and is computed from `PRICING_DATASET`. Also on disk: `tests/deepseek-pricing.test.js` (900 lines, 17 suites: boundaries, holidays, makeup weekends, missing future data, leap/date arithmetic, DST, zones, calendar, data integrity, purity), `tests/deepseek-usage-windows-ui.test.js` (471 lines, hand-derived expected strings), `tests/deepseek-static-content.test.js` (dist assertions), `tests/analytics-instrumentation.test.mjs`.

### 3.4 Reuse decisions for the calculator

| Need | Decision |
|---|---|
| DeepSeek peak/off-peak classification, holidays, DST, timezone conversion | **Import `deepseek-pricing.js`** (`getCoverage`, `getCalendar`, `getRules`, `PRICING_META`, `MS_HOUR`). Do not copy windows/holidays into a second dataset. |
| DeepSeek list prices for the calculator's DeepSeek route | Prefer **one source**: read the DeepSeek route price from `PRICING_DATASET` through the engine's adapter and have a test assert it equals the bundle's DeepSeek row; if they ever differ, the test fails loudly instead of two pages quoting different prices. (M01: DeepSeek data shared by import, not copy.) |
| `deepseek-usage-windows-ui.js` formatting helpers | **Do not import** — it carries the whole DeepSeek page copy and tables (27 KB) into the calculator's client bundle. Write a small local formatter in `harness-cost-ui.js` with the same rounding convention, and assert that convention in a test. |
| `deepseek-usage-windows.css` | **Do not import or edit.** It is page-scoped `.dw-*`. The new page gets its own `.hc-*` stylesheet that reuses only `global.css` tokens. |
| `deepseek-usage-windows.astro` | Read-only reference. Any change to it (e.g. a cross-link) must keep its 4 test files green. |
| Adding exports to `deepseek-pricing.js` | Avoid. If truly needed, additive + covered by a new test in the DeepSeek suite (not by editing the calculator). |

---

## 4. Blueprint for the new tool (M04 / M05 / M07)

### 4.1 Exact file layout

```
src/pages/tools/ai-harness-cost-calculator.astro   # page shell: frontmatter snapshot, markup, client <script>
src/styles/ai-harness-cost-calculator.css          # page-scoped, namespaced .hc- / .hc-page
src/lib/harness-cost-data.js                       # HARNESS_COST_DATASET (R14-bundle-1.0.0, as_of, sources, verifiedAt)
src/lib/harness-cost-engine.js                     # pure calculation engine + validation
src/lib/harness-cost-deepseek.js                   # DeepSeek window -> peak-share adapter (imports deepseek-pricing.js)
src/lib/harness-cost-ui.js                         # pure string builders (build + browser), formatters, FAQ entries
src/assets/headers/ai-harness-cost-calculator.jpg  # masthead art source, << 393 KB, JPEG/WebP
public/images/og/ai-harness-cost-calculator.jpg    # 1200x630 JPEG, < 600 KB
tests/harness-cost-engine.test.js                  # fixtures: 37 R14 + 15 M01 + 5 anchors, validation, no-silent-zero
tests/harness-cost-ui.test.js                      # hand-derived formatting + HTML fragment tests
tests/harness-cost-static-content.test.js          # dist-level (skips if dist/ absent, like the DeepSeek one)
tests/harness-cost-analytics.test.mjs              # transport, event names, dedupe, nav surfaces, no PII
```

Files **edited** (only these, and each is one small deliberate change):

- `src/components/Header.astro` — one entry in `tools`: `{ label: 'AI Harness Cost', href: '/tools/ai-harness-cost-calculator/', active: pathname.startsWith('/tools/ai-harness-cost-calculator') }`. That automatically lights up all three Tools surfaces (inline, disclosure, mobile menu).
- `src/content/blog/<post>.md` — contextual links from the 6 posts that already discuss agent cost/models (`cost-to-run-an-agent`, `best-ai-model-for-agent-work`, `my-175-ai-agent-rig`, `my-default-model-stack-for-ai-agent-work`, `a-feature-that-makes-your-agent-show-its-receipts`, `how-do-you-throw-something-at-an-agent-for-nine-hours`), as a separate commit so it can be reverted independently.
- Optional separate commit: a related-reading link from the DeepSeek page to the new tool, run after the DeepSeek tests.

No changes to `astro.config.mjs`, `src/consts.ts`, `package.json`, `src/styles/global.css`, `src/lib/deepseek-*`, or the Worker.

### 4.2 Module contracts

**`harness-cost-data.js`** — data only, no logic. One frozen export:

```js
export const HARNESS_COST_DATASET = { schemaVersion, bundleVersion: 'R14-bundle-1.0.0', asOf, verifiedAt,
  sources, profiles, activities, routes, plans, hosting, electricity, supporting, timeRules,
  benchmarks, frameworkMatrix, suitability, suitabilityCells, capacityRules, labels }
export const HARNESS_COST_META = { bundleVersion, asOf, verifiedAt, staleAfterDays }
```

Transcribed from `research/BUILD-DATA-MAP.json → data{}` by a one-off script (kept under `research/scripts/` or inline in the card, not shipped). Every entry keeps its provenance keys (`source`, `confidence`, `asOf`) so the UI can render evidence labels without a second lookup table. Never `0` for unknown — missing values are `null` with a reason.

**`harness-cost-engine.js`** — pure, deterministic, browser/Node identical, no DOM, no clock, no `Date.now()` inside:

```js
export const ENGINE_VERSION
export function validateInputs(input, dataset = HARNESS_COST_DATASET)
  // -> { ok, errors: [{ field, code, message }] }
  // rejects negative/NaN units, unknown profile/route/hosting/plan/regime keys,
  // out-of-range shares, unknown time-rule ids — the M01 gap where calc_reference
  // returns negative cost for negative units.
export function calculate(input, dataset = HARNESS_COST_DATASET)
  // -> { modelCost: { low, expected, high, label }, hosting: {...}, electricity: {...},
  //      supporting: { items, total, cliffWarnings }, subscription: { totalCost, incremental, exhaustionNote },
  //      total: { low, expected, high }, breakdown: [{ key, label, amount, confidence }],
  //      assumptions: [...], warnings: [...], provenance: { bundleVersion, asOf } }
  // throws on invalid input (callers validate first and render the error list)
export function deepSeekPeakShare({ scheduleKey, timeRule, window, timeZone }, ...) // see 4.4
```

Rule: **no number in the UI**. The page calls `calculate()`; the engine's expected values must reproduce the M01 fixtures to the cent.

**`harness-cost-ui.js`** — same contract as `deepseek-usage-windows-ui.js`: pure string builders + formatters, no DOM/clock/storage, shared by the Astro render and the client bundle. Suggested exports (name them after the mockup's blocks once M03 has section names):

```js
export function profileChipsHTML(presets, selectedId)
export function routeRowsHTML(routes, selectedId, { includeAll = false })
export function hostingOptionsHTML(hostingConfigs, selectedId)
export function resultsCardHTML(result)        // headline total + range + labels, incremental line
export function breakdownTableHTML(result)     // the 6–8 line breakdown, tabular-nums
export function assumptionsHTML(result)        // epistemic labels + warnings
export function referenceTablesHTML(dataset)   // routes, hosting, supporting, plans — build-time
export function faqEntries(dataset) / faqHTML(dataset)   // shared with FAQPage JSON-LD
export function formatUsdAmount / formatUsdRate / formatPct / formatRange
```

**`harness-cost-deepseek.js`** — the only new module that imports `deepseek-pricing.js`:

```js
import { getCoverage, getCalendar, getStatus, getRules, PRICING_META, MS_HOUR } from './deepseek-pricing.js';
export function scheduleCoverage({ startMs, endMs, timeZone }) // thin wrapper returning getCoverage(...)
export function weeklyPeakShare({ hoursOfDay, weekdays, timeZone, referenceWeekStartMs })
  // builds [startMs,endMs) windows for the schedule and returns
  // { peakShare, byCategory, uniform, holidayDates, unverifiedHolidayPeriod, verifiedThrough }
export function scheduleSummary(instantMs, timeZone) // status + next transition for the "current window" line
```

### 4.3 Page structure proposal (mirrors DeepSeek so the two read as one product)

1. `BaseHead` (title ≤ 68 chars, description, `type="website"`, `image="/images/og/ai-harness-cost-calculator.jpg"`, `imageAlt`) + `WebApplication` + `FAQPage` JSON-LD (FAQ text from `faqEntries()`), Google Fonts links.
2. `.hc-intro-band` (full-bleed `--color-bg-secondary`) → `<Picture>` masthead → `.article-shell` with `h1`, deck, lead, one-line model note.
3. `.article-shell.hc-tool-shell` → `<aside class="hc-notice" hidden>` (only if a dismissible notice is warranted; keep the same localStorage + event pattern) → `.hc-tool[data-hc-root]` with `.hc-section` blocks, each with a visually hidden `h2` or a visible `.hc-h2`: workload/profile → route/"who runs the model" → hosting → subscription → optional 24/7 → results card → breakdown → comparisons.
4. Static reference sections rendered at build time (route table, hosting table, supporting services, suitability, capacity rules, provenance/method) — all crawlable without JS.
5. Methodology & sources (bundle version, `as_of`, verification dates, estimate caveats, not-affiliated notice).
6. Orbit block (same markup pattern, `.hc-orbit` classes, `data-track-placement="cost_calculator"`).
7. Related reading (`nav.related-posts`) linking the DeepSeek tool + the cost/model posts.
8. `NewsletterSignup placement="ai_harness_cost_calculator" variant="endnote"` in `.hc-newsletter`.

Client script: init once on `[data-hc-root]`; controls ship `disabled`; state object in one place; `localStorage` keys under `nfdl.harness.*`; render on `change`/`input` (delegated) — **no per-second tick** (nothing here is clock-driven unless a "current window" line is added; if it is, reuse DeepSeek's minute-key tick instead of a 1s loop).

### 4.4 DeepSeek windows inside the calculator (the one real integration question)

The calculator's DeepSeek exposure must come from the shared engine, not a re-typed schedule:

- For **continuous / 24-7** usage, the peak share over a representative week is `weeklyPeakShare()` → `getCoverage(startMs, endMs, { timeZone })` over one or more full weeks (a week window makes the result weekday- and holiday-stable; note the M01 anchors: 24/7 mapping gives model $15.96 / total $18.00 for the PA profile). Method: call `getCoverage` on `[t, t + 7*MS_DAY)` where `t` is the start of a Monday 00:00 in the DeepSeek reference zone (UTC), then use `byCategory` (uniform 1.xx× today).
- For **a fixed daily window** (e.g. 8h from 06:00Z), `getCoverage` over the calendar week that contains the window, same `byCategory` result — this reproduces the M01 derived fixtures: W11 off-peak → $3.24; 26h window from noon PST → q = 0.2692 → $4.11; 8h from 06:00Z → q = 0.5 → $4.86.
- Where a bundle `timeRule` already carries a fixed `q` (the 10 rules in `data{}`), **use the bundle's `q` for the output and assert in the test that `weeklyPeakShare()` agrees within tolerance** for every rule it can express. Where a user picks a schedule the bundle cannot express (v1.1 advanced drawer), compute from `getCoverage`.
- Always surface `PRICING_META.pricing.version` / `verifiedAt` and `holidayCoverage` (`verifiedThrough`, `holidayDateCount`, `unverifiedHolidayPeriod`) on the method section and stamp any window past `verifiedThrough` as unverified, exactly as the DeepSeek page does.
- Surface the multiplier the way DeepSeek does: a single blended number only when `coverage.uniform`, otherwise a range from `byCategory`.

### 4.5 Test approach

1. **Engine fixtures** (`tests/harness-cost-engine.test.js`): read expected values from a committed `fixtures` array (copied from `research/BUILD-DATA-MAP.json` — 37 R14 cases, 15 M01 cases, 5 profile anchors: 0.61 / 4.64 / 5.68 / 11.63 / 60.05). Expected dollar values are hard-coded constants, never computed by the module under test. Include: busy month ×2.2 → model $132.10 / total $134.14 / range $76.23–$240.47; 100% fallback $254.78; PA + Plus incremental $3.42; PA + Plus + CFG-04 $45.38 / $25.38; power-user + CFG-02 $74.60; hosting CFG-02 total $6.68; CFG-05 $52.64; supporting cliff ($8 model + 1,500 searches = $15.98); W01×10,000 = $149.00; W09×100 cache-0 = $324.66.
2. **Validation** (same file): negative/NaN units rejected; unknown regime/workload/route throws (not `$0.00`); missing price renders `null` + warning, never `0`; every returned headline carries `low`/`expected`/`high` and a label.
3. **Purity** (mirroring the DeepSeek suite's "engine purity" test): source of `harness-cost-engine.js` contains no `Date.now(`, `new Date(`, `Math.random(`; two identical calls are deep-equal.
4. **UI helpers** (`tests/harness-cost-ui.test.js`): formatter conventions (`$0.30`, `$0.003`, `$44.70`), range formatting, one snapshot-style assertion per HTML builder with hand-derived expected strings, FAQ entries non-empty and answer strings used identically by `faqHTML` and the JSON-LD builder, results HTML contains no `NaN`/`undefined`/`—` for valid inputs.
5. **DeepSeek adapter** (`tests/harness-cost-deepseek.test.js` or inside the engine test): W11 / 26h / 8h fixtures; a holiday date reclassifies peak; `unverifiedHolidayPeriod` set past 2027-12-31; price parity between the bundle's DeepSeek row and `PRICING_DATASET`; `PRICING_META` version surfaced.
6. **Dist-level** (`tests/harness-cost-static-content.test.js`, skip if `dist/` absent): exactly one `h1`; title ≤ 68 chars containing the target query words; canonical `https://notesfromtheloop.com/tools/ai-harness-cost-calculator/`; `og:image` exists on disk; reference tables and FAQ visible in static HTML with JS stripped; `WebApplication` + `FAQPage` JSON-LD valid and FAQ answers verbatim in visible text; `Person`/`WebSite` still present; related-reading block; **≥ 3 static nav links to the new tool** (inline, disclosure, mobile) and DeepSeek's own 3 nav links intact; interactive hooks (`data-hc-root`, control ids) present.
7. **Analytics / integration** (`tests/harness-cost-analytics.test.mjs`): page uses `ntflTrack` (no `dataLayer.push({event`), declares `tool: 'ai-harness-cost-calculator'`, dedupes state-change events with a `Set`, emits no retired event names, puts `data-resource` + `data-track-placement` on outbound links, and `Header.astro` contains both tools in the single `tools` array.
8. **Regression gate** (every code card): `npm run build` (checks canonical + image budget) then `npm test`; expect the one known `popup-route-coverage` failure and nothing else. DeepSeek's 135 tests must stay green — do not touch `tests/deepseek-*` or `tests/analytics-instrumentation.test.mjs`.

### 4.6 Integration points (M07)

| Surface | Change | Risk |
|---|---|---|
| Header Tools (3 renders) | one entry in `Header.astro` `tools[]` | low; verify deepseek nav-link count stays ≥ 3 |
| Sitemap | automatic via `src/pages/tools/…` | none; don't touch `HIDDEN_PATHS` |
| OG card | new `public/images/og/ai-harness-cost-calculator.jpg` (1200×630 JPEG < 600 KB) | medium if missing — BaseHead points at it and the budget/dist tests check it |
| Masthead | new `src/assets/headers/…jpg`, `<Picture>` AVIF/WebP 640/960/1280 | medium; source over ~400 KB grows build time and variant sizes |
| Blog contextual links | 6 posts, one-sentence links | low; separate commit |
| DeepSeek page cross-link | optional, inside `related-posts` | low but re-run DeepSeek tests (dist test looks for its 4 slugs and the nav count) |
| Newsletter placement | `placement="ai_harness_cost_calculator"` | low; placement is the GA4/tag dimension |

---

## 5. Pitfalls checklist (hard-won, do not skip)

1. **Pre-existing test failure.** `tests/popup-route-coverage.test.mjs` fails on `manfruit/sprint` before any tools work (4 posts missing popup campaign/opt-out). Baseline is 144/145. Report it, don't "fix" it in this sprint, and don't let it mask a new failure.
2. **Dist-level tests skip silently** when `dist/` is missing. Always `npm run build` before `npm test`; the DeepSeek static test reports `skipped` otherwise.
3. **Image budget is a build gate**, 600 KB per file and 2.5 MB of fallback images per page; the heaviest page in the whole site is 0.99 MB (an orbit post with several screenshots). Use `<Picture>` from `src/assets/headers/`, not `/public` bitmaps, and no screenshots of mockups on the page.
4. **Canonical gate** scans `canonical`, `og:url`, sitemap locs, robots. Keep `Astro.site` usage; never hardcode another origin.
5. **Astro scoped styles cannot reach client-rebuilt HTML.** All tool CSS must be page-global and namespaced (`.hc-`). Prefix every class; do not reuse `.dw-*`, and don't edit `deepseek-usage-windows.css`.
6. **Header `placementFor()` in Header.astro knows `.dw-orbit` → `'pricing_tool'`.** Any other class falls through to `'other'`. Prefer explicit `data-track-placement` on every outbound/CTA link rather than editing the classifier; if you add a class branch, keep the four event names the analytics test asserts.
7. **Analytics transport.** Only `window.ntflTrack` / `track()` from `src/lib/analytics.js`. A bare `dataLayer.push({event:…})` never reaches GA4. No PII in params — IANA zone names only, never free text or emails. Dedupe per page load.
8. **Mobile header** appears at ≤ 680px; the desktop inline Tools group only appears at ≥ 1080px, with the `<details>` disclosure between 680 and 1080. Both come from the same `tools[]`, so a single entry covers all three — verify in the built HTML.
9. **No `/tools/` index page exists.** Don't link to one; tool discovery is the header list, in-page related links and blog posts.
10. **DeepSeek page tests are literal-source assertions** (`tests/analytics-instrumentation.test.mjs` greps `deepseek-usage-windows.astro` for event names, `data-resource`, absence of `data-dw-orbit`). Leaving that file untouched keeps them green; any edit must re-run them.
11. **`npm test` is the whole `tests/` dir.** A new test that depends on `dist/` must follow the skip pattern or it breaks on a clean checkout.
12. **Client bundle size.** Copying DeepSeek's UI module into the calculator would add its tables/FAQ copy for the sake of two formatters; keep `harness-cost-ui.js` self-contained. Conversely, importing `deepseek-pricing.js` in the calculator bundle is ~fine (pure, small, already ships in the DeepSeek bundle at 28.9 KB total) — just don't import it into UI helpers if only the engine needs it.
13. **Static snapshot honesty.** If any output depends on the clock (DeepSeek peak regime), render a labelled build-time snapshot and replace it on init (`At build time (UTC) — live status updates in your browser.` pattern). Don't ship blank output to no-JS readers.
14. **Reduced motion, 44px targets, tabular numerals, `role="img"` + sentence aria-labels for CSS charts** — the DeepSeek page's conventions; reuse them rather than inventing new idioms.
15. **`localStorage` namespace.** `nfdl.harness.*`; read/write behind try/catch (private mode); never store anything sensitive.
16. **No new deps, no framework integration, no changes to `package.json` build chain.** The deploy path is `npm run deploy` (build + gates + wrangler); nothing in this card deploys.

---

## 6. Handoff — what each downstream card should take from here

- **M04 (engine/data wiring):** §4.1 module layout, §4.2 contracts, §4.4 DeepSeek adapter (import `deepseek-pricing.js`; `getCoverage` → `byCategory`; bundle `q` vs computed `q` parity test), §4.5 items 1–5.
- **M05 (data/provenance copy):** §4.3 item 4 (static reference sections); provenance/labels come from `HARNESS_COST_DATASET` metadata and `PRICING_META`; never re-type DeepSeek windows/holidays.
- **M06/M07 (UI + integration):** §2.2 visual vocabulary, §2.3 static+client pattern, §4.3 page skeleton, §4.5 items 6–7, §4.6 integration table, §5 pitfalls.
- **M09 (clean room):** §5 is the regression checklist; baseline test state is 144/145 with the single known `popup-route-coverage` failure.
- **M12 (closeout):** full build (`npm run build`, gates included) + `npm test` with the known failure noted; confirm live deploy is out of scope for this sprint.
