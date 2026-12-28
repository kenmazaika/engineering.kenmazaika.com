/**
 * AI Harness Cost Calculator — accessibility + responsive acceptance tests (M08).
 *
 * Two halves:
 *   1. Source checks that run everywhere (no build needed): the ARIA tab
 *      pattern, labels/fieldsets, error announcements, live regions, focus
 *      rings, touch targets, responsive breakpoints and reduced-motion rules.
 *   2. Built-HTML checks (skipped when dist/ is absent — run `npm run build`):
 *      landmarks, one h1, heading order, unique ids, every aria-* reference
 *      resolving, every form control labelled, and the main explanation being
 *      present without JavaScript.
 *
 * These are static checks; the browser keyboard pass belongs to M09.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const read = (relative) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

const pageSource = read('../src/pages/tools/ai-harness-cost-calculator.astro');
const uiSource = read('../src/lib/harness-cost-ui.js');
const css = read('../src/styles/ai-harness-cost-calculator.css');

const builtPath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(builtPath);
const html = built ? readFileSync(builtPath, 'utf8') : '';
const noScript = built ? html.replace(/<script[\s\S]*?<\/script>/gi, '') : '';
const textOnly = built
  ? noScript
      .replace(/<(style|noscript)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z]+;/g, ' ')
      .replace(/\s+/g, ' ')
  : '';

const idsIn = (source) => {
  const ids = [...source.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  return new Set(ids);
};

/* ========================================================================== */
/* 1 · Source: labels, fieldsets, ARIA, errors, focus                           */
/* ========================================================================== */

describe('accessibility source review — controls and ARIA', () => {
  it('radio groups are fieldsets with a legend (usage, model, hosting, plus the Customize controls)', () => {
    const fieldsets = pageSource.match(/<fieldset\b/g) ?? [];
    const legends = pageSource.match(/<legend\b/g) ?? [];
    const uiLegends = uiSource.match(/<legend\b/g) ?? [];
    const uiFieldsets = uiSource.match(/<fieldset\b/g) ?? [];
    assert.ok(fieldsets.length >= 5, `page fieldsets: ${fieldsets.length}`);
    assert.equal(fieldsets.length, legends.length, 'every page fieldset carries a legend');
    assert.ok(uiFieldsets.length >= 1 && uiLegends.length >= 1, 'UI-built panels keep fieldset/legend pairs');
    // Primary estimator (A03): three controls, each a fieldset with its legend.
    assert.match(pageSource, /<legend class="hc-legend">How do you use your agent\?<\/legend>/);
    assert.match(pageSource, /<legend class="hc-legend">Which model\?<\/legend>/);
    assert.match(pageSource, /<legend class="hc-legend">Where will it run\?<\/legend>/);
    // The Customize panel keeps the detailed controls and their labels.
    // A05: the harness question is removed; the Customize groups carry their own legends.
    assert.ok(!pageSource.includes('Which harness do you run?'), 'harness legend removed');
    assert.match(pageSource, /<legend class="hc-label">Preset<\/legend>/);
    assert.match(pageSource, /<legend class="hc-label">How often\?<\/legend>/);
    assert.match(pageSource, /<fieldset class="hc-plain-fieldset">\s*\n\s*<legend class="hc-sr">Hosting options<\/legend>/);
  });

  it('every control has a visible label or an accessible name (source)', () => {
    // Page-level ids and label targets.
    const pageIds = idsIn(pageSource);
    for (const match of pageSource.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) {
      assert.ok(pageIds.has(match[1]), `label target #${match[1]} must exist on the page`);
    }
    assert.match(pageSource, /<label class="hc-label" for="hc-background">/);
    assert.match(pageSource, /<label for="hc-ownership">/);
    assert.match(pageSource, /<label class="hc-label" for="hc-plan">/);
    assert.match(pageSource, /<label class="hc-switch-label" for="hc-subscription">/);
    assert.match(pageSource, /<label class="hc-switch-label" for="hc-paid">/);

    // Editor rows: each row select and custom number input gets its own label.
    assert.match(uiSource, /<label class="hc-act-label" for="hc-act-\$\{esc\(key\)\}">/);
    assert.match(uiSource, /<label for="hc-act-custom-\$\{esc\(key\)\}">Times a month<\/label>/);
    assert.match(uiSource, /<input class="hc-input" id="hc-act-custom-/);
    // Number inputs declare bounds and a decimal keypad for phones.
    assert.match(uiSource, /type="number" inputmode="decimal" min="0" max="10000" step="0\.1"/);
    // Chip rows are real radios wrapped in labels.
    assert.match(uiSource, /<input type="radio" name="\$\{esc\(name\)\}" value="\$\{esc\(choice\.value\)\}"/);
  });

  it('tabs follow the ARIA tab pattern: ids, aria-controls, tabpanels, roving tabindex', () => {
    assert.match(pageSource, /<div class="hc-tabs" role="tablist" aria-label="Access type">/);
    assert.match(pageSource, /role="tab" id="hc-tab-api" aria-selected="true" aria-controls="hc-tabpanel-api" tabindex="0" data-hc-tab="api"/);
    assert.match(pageSource, /role="tab" id="hc-tab-plans" aria-selected="false" aria-controls="hc-tabpanel-plans" tabindex="-1" data-hc-tab="plans"/);
    assert.match(pageSource, /class="hc-tabpanel" id="hc-tabpanel-api" role="tabpanel" aria-labelledby="hc-tab-api" tabindex="0" data-hc-tabpanel="api"/);
    assert.match(pageSource, /class="hc-tabpanel" id="hc-tabpanel-plans" role="tabpanel" aria-labelledby="hc-tab-plans" tabindex="0" data-hc-tabpanel="plans" hidden/);
    // The click handler keeps tabindex in sync; arrow keys move between tabs.
    assert.match(pageSource, /el\.setAttribute\('tabindex', on \? '0' : '-1'\)/);
    assert.match(pageSource, /\['ArrowLeft', 'ArrowRight', 'Home', 'End'\]\.includes\(event\.key\)/);
    assert.match(pageSource, /target\.focus\(\);\s*\n\s*target\.click\(\);/);
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      assert.ok(pageSource.includes(`'${key}'`), `${key} handled for tabs`);
    }
  });

  it('panels open with Enter/Space (native details), close with Esc and return focus to the summary', () => {
    assert.match(pageSource, /<details class="hc-panel hc-customize-group hc-pick" id="models" data-hc-panel="models">/);
    assert.match(pageSource, /<details class="hc-panel hc-customize-group hc-pick" id="hosting" data-hc-panel="hosting">/);
    assert.match(pageSource, /if \(event\.key !== 'Escape'\) return;/);
    assert.match(pageSource, /panel\.open = false;/);
    assert.match(pageSource, /panel\.querySelector\('summary'\)\?\.focus\(\)/);
    // Editor and picker headings are programmatically focusable (focus moves to them).
    assert.match(pageSource, /<h3 class="hc-sr" id="hc-activities-heading" tabindex="-1">/);
    assert.match(pageSource, /<h3 class="hc-sr" id="hc-route-heading" tabindex="-1">/);
    assert.match(pageSource, /<h3 class="hc-sr" id="hc-hosting-heading" tabindex="-1">/);
  });

  it('validation errors set aria-invalid + aria-describedby and announce via role="alert"', () => {
    assert.match(pageSource, /<p class="hc-notice" id="hc-notice" data-hc-notice hidden role="status"><\/p>/);
    assert.match(pageSource, /target\.setAttribute\('aria-invalid', 'true'\)/);
    assert.match(pageSource, /target\.setAttribute\('aria-describedby', 'hc-notice'\)/);
    assert.match(pageSource, /regions\.notice\.setAttribute\('role', 'alert'\)/);
    assert.match(pageSource, /Enter a number between 0 and 10,000\./);
    // The invalid input never triggers a render, so the last valid results stay on screen.
    assert.match(pageSource, /return false;\s*\n\s*\}\s*\n\s*if \(input\) \{\s*\n\s*input\.removeAttribute\('aria-invalid'\)/);
    // Calculation errors render as an alert callout.
    assert.match(pageSource, /class="hc-callout hc-callout-amber" role="alert"/);
    assert.match(pageSource, /aria-invalid/);
  });

  it('results are announced once per change in a polite live region, and copy status separately', () => {
    assert.match(uiSource, /data-hc-live aria-live="polite" aria-atomic="true"/);
    assert.match(pageSource, /class="hc-copy-status" data-hc-copy-status role="status" aria-live="polite"/);
    // The live region wraps the headline total + range (results body opens with it).
    const body = uiSource.slice(uiSource.indexOf('export function resultsBodyHTML'));
    assert.match(body, /hc-live[\s\S]*aria-live="polite"[\s\S]*aria-atomic="true"/);
    // The first client render is silent: the static HTML is not replaced when identical.
    assert.match(pageSource, /if \(!firstRender \|\| regions\.results\.innerHTML\.trim\(\) !== html\.trim\(\)\) setHTML\(regions\.results, html\)/);
    assert.match(uiSource, /hc-headline" role="group" aria-label="Estimated monthly cost"/);
    // The 26-hour strip is a labelled graphic with the same numbers as text.
    assert.match(uiSource, /class="hc-window-strip" role="img" aria-label=/);
  });

  it('focus rings exist for every interactive harness control, and nothing removes the outline', () => {
    const selectors = [
      '.hc-h2:focus-visible',
      '.hc-select:focus-visible',
      '.hc-input:focus-visible',
      '.hc-seg:has(input:focus-visible)',
      '.hc-chip:has(input:focus-visible)',
      '.hc-summary-link:focus-visible',
      '.hc-pick-summary:focus-visible',
      '.hc-tab:focus-visible',
      '.hc-tabpanel:focus-visible',
      '.hc-switch:focus-visible',
      '.hc-btn-primary:focus-visible',
      '.hc-linkbtn:focus-visible',
      '.hc-notmodelled summary:focus-visible',
      '.hc-sub-details summary:focus-visible',
    ];
    for (const selector of selectors) {
      assert.ok(css.includes(selector), `missing focus rule for ${selector}`);
    }
    assert.ok(css.includes('outline: 2px solid var(--color-accent)'), 'focus ring uses the accent token at 2px');
    assert.ok(
      !/outline\s*:\s*(none|0)\s*[;}]/.test(css),
      'no rule in the harness stylesheet removes focus outlines',
    );
  });

  it('touch targets are at least 44 px tall and reduced motion is honoured', () => {
    const minHeights = css.match(/min-height:\s*44px/g) ?? [];
    assert.ok(minHeights.length >= 10, `expected ≥10 44px touch targets, found ${minHeights.length}`);
    for (const selector of ['.hc-chip', '.hc-seg', '.hc-tab', '.hc-btn', '.hc-pick-summary']) {
      const rule = css.slice(css.indexOf(`${selector} {`));
      const block = rule.slice(0, rule.indexOf('}'));
      assert.match(block, /min-height:\s*44px/, `${selector} must be a 44px target`);
    }
    assert.match(css, /\.hc-select,\s*\n\.hc-input \{[\s\S]{0,160}?min-height:\s*44px/, 'selects and inputs are 44px targets');
    // The small visual switch and checkbox sit inside full-height rows whose
    // label text is part of the click target (clicking the label toggles).
    for (const row of ['.hc-switch-row', '.hc-check-row']) {
      const rule = css.slice(css.indexOf(`${row} {`));
      const block = rule.slice(0, rule.indexOf('}'));
      assert.match(block, /min-height:\s*44px/, `${row} keeps a 44px touch row`);
    }
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(css, /transition: none !important/);
    assert.match(pageSource, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
  });
});

/* ========================================================================== */
/* 2 · Source: responsive CSS                                                  */
/* ========================================================================== */

describe('responsive static CSS review — mobile, tablet, desktop', () => {
  it('defines breakpoints for small phone, phone, large phone-tablet and tablet/laptop', () => {
    for (const width of [760, 680, 520, 380]) {
      assert.ok(css.includes(`@media (max-width: ${width}px)`), `missing ${width}px breakpoint`);
    }
    // 760–1080 (tablet/laptop) keeps the desktop layout: the global shell caps at 840px.
    assert.match(css, /\.hc-page \.article-shell \{[\s\S]{0,120}?width: min\(100% - 2\.5rem, 840px\)/);
    assert.match(css, /\.hc-tool \{\s*\n\s*max-width: 840px/);
    assert.match(css, /\.hc-personal-lead \{[\s\S]{0,140}?max-width: 760px/);
  });

  it('no fixed element widths that would overflow a 360 px viewport', () => {
    const fixedWidths = [...css.matchAll(/(?:^|[;\s{])(?:min-width|width):\s*(\d+(?:\.\d+)?)px/g)]
      .map((match) => Number(match[1]))
      .filter((value) => value > 360);
    assert.deepEqual(fixedWidths, [], `fixed widths >360px found: ${fixedWidths.join(', ')}`);
    // Layout columns use minmax(0, 1fr) so long content shrinks instead of overflowing.
    assert.ok(css.includes('minmax(0, 1fr)'));
    assert.match(css, /@media \(max-width: 520px\)/);
    assert.match(css, /\.hc-chip-grid \{\s*\n\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(css, /@media \(max-width: 380px\) \{\s*\n\s*\.hc-chip-grid \{\s*\n\s*grid-template-columns: minmax\(0, 1fr\)/);
  });

  it('the wide reference table scrolls horizontally instead of stretching the page', () => {
    assert.match(css, /\.hc-table-wrap \{[\s\S]{0,200}?overflow-x: auto/);
    assert.match(css, /\.hc-table-wrap \{[\s\S]{0,200}?-webkit-overflow-scrolling: touch/);
    assert.match(uiSource, /<div class="hc-table-wrap" tabindex="0">/);
    assert.match(uiSource, /<caption class="hc-sr">/);
  });

  it('mobile layouts stack results cards and editor actions into one column', () => {
    const mobile = css.slice(css.indexOf('@media (max-width: 520px)'));
    assert.match(mobile, /\.hc-headline-grid\.is-pair \{\s*\n\s*grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(mobile, /\.hc-editor-foot \{\s*\n\s*flex-direction: column/);
    assert.match(mobile, /\.hc-total \{\s*\n\s*font-size: 2\.7rem/);
    assert.match(mobile, /\.hc-pick-summary \{\s*\n\s*grid-template-columns: minmax\(0, 1fr\) auto/);
  });
});

/* ========================================================================== */
/* 3 · Built HTML: landmarks, headings, ids, labels, no-JS content             */
/* ========================================================================== */

describe('built page accessibility structure', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
  it('landmarks: lang, skip link, header, main#main, footer, one h1', () => {
    assert.match(html, /<html lang="en">/);
    assert.match(html, /class="skip-link" href="#main"/);
    assert.match(html, /<header\b/);
    assert.match(html, /<main id="main" class="hc-page">/);
    assert.match(html, /<footer\b/);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, 'exactly one h1');
  });

  it('heading order never skips a level', () => {
    const levels = [...noScript.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.ok(levels.length > 20);
    assert.equal(levels[0], 1, 'first heading is the h1');
    for (let i = 1; i < levels.length; i += 1) {
      assert.ok(
        levels[i] <= levels[i - 1] + 1,
        `heading level jumps from h${levels[i - 1]} to h${levels[i]} at #${i}`,
      );
    }
  });

  it('every section that labels itself points at a heading that exists, and ids are unique', () => {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    const duplicates = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    assert.deepEqual(duplicates, [], `duplicate ids: ${duplicates.join(', ')}`);
    const idSet = new Set(ids);
    for (const match of html.matchAll(/aria-labelledby="([^"]+)"/g)) {
      for (const id of match[1].split(/\s+/)) assert.ok(idSet.has(id), `aria-labelledby="${id}" has no target`);
    }
    for (const match of html.matchAll(/aria-controls="([^"]+)"/g)) {
      assert.ok(idSet.has(match[1]), `aria-controls="${match[1]}" has no target`);
    }
    for (const match of html.matchAll(/aria-describedby="([^"]+)"/g)) {
      for (const id of match[1].split(/\s+/)) assert.ok(idSet.has(id), `aria-describedby="${id}" has no target`);
    }
    for (const match of html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) {
      assert.ok(idSet.has(match[1]), `label for="${match[1]}" has no target`);
    }
  });

  it('every radio, checkbox, select, number input and button in the static HTML is labelled', () => {
    const labelFor = new Set([...noScript.matchAll(/<label[^>]*\sfor="([^"]+)"/g)].map((m) => m[1]));
    const wrapped = new Set();
    for (const match of noScript.matchAll(/<label\b[\s\S]*?<\/label>/g)) {
      const block = match[0];
      for (const control of block.matchAll(/<(?:input|select|textarea)\b[^>]*>/g)) {
        const id = /id="([^"]+)"/.exec(control[0]);
        wrapped.add(id ? id[1] : control[0]);
      }
    }
    const unlabelled = [];
    for (const match of noScript.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const tag = match[0];
      if (/type="hidden"/.test(tag)) continue;
      const id = /id="([^"]+)"/.exec(tag)?.[1];
      const ok =
        (id && labelFor.has(id)) ||
        (id && wrapped.has(id)) ||
        wrapped.has(tag) ||
        /aria-label=/.test(tag) ||
        /aria-labelledby=/.test(tag);
      if (!ok) unlabelled.push(tag.slice(0, 120));
    }
    assert.deepEqual(unlabelled, [], `unlabelled controls: ${unlabelled.join(' | ')}`);
    // The tabs render with the full ARIA pattern in the static HTML.
    assert.match(html, /role="tablist"/);
    assert.match(html, /role="tabpanel"/);
    // No positive tabindex anywhere (keyboard order follows the DOM).
    assert.deepEqual([...html.matchAll(/tabindex="([1-9]\d*)"/g)].map((m) => m[1]), []);
  });

  it('fieldset/legend pairs are balanced in the built page', () => {
    const fieldsets = (noScript.match(/<fieldset\b/g) ?? []).length;
    const legends = (noScript.match(/<legend\b/g) ?? []).length;
    assert.ok(fieldsets >= 5);
    assert.equal(fieldsets, legends, 'every fieldset has exactly one legend');
  });

  it('the main explanation and results are readable without JavaScript', () => {
    // Editorial sections and their body copy are in the HTML with scripts stripped.
    const sections = [
      ['what-it-costs', /What it costs to run a harness/],
      ['why-bills-differ', /Why two people/],
      ['autonomous-work', /autonomous work/i],
      ['caching', /cache/i],
      ['api-vs-subscription', /subscription/i],
      ['forgotten-costs', /forgotten|hosting.*electricity/i],
      ['suitability', /model/i],
      ['reference', /price reference/i],
      ['how-built', /How these estimates were built/],
      ['faq', /Questions people ask/],
    ];
    for (const [id, pattern] of sections) {
      assert.ok(noScript.includes(`id="${id}"`), `section #${id} present without JS`);
      const start = noScript.indexOf(`id="${id}"`);
      const slice = noScript.slice(start, start + 4000);
      assert.match(slice, pattern, `#${id} has its heading`);
    }
    // The default scenario numbers, the FAQ answers and the range explanation are static.
    for (const required of ['$6.68', '$3.79', '$11.36', 'prices checked Dec 24, 2026']) {
      assert.ok(textOnly.includes(required), `static text contains "${required}"`);
    }
    assert.match(textOnly, /25th.90th percentile of real runs/);
    assert.match(textOnly, /not\s+a confidence interval/);
    // FAQ answers are visible text, not injected.
    assert.ok(textOnly.includes('How much does it cost to run OpenClaw?'));
    // Interactive controls are disabled in the static HTML and a fallback note is shown.
    assert.ok((noScript.match(/disabled/g) ?? []).length >= 40, 'controls disabled before JS runs');
    assert.match(noScript, /class="hc-fallback"/);
  });
});
