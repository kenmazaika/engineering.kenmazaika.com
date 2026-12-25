/**
 * AI Harness Cost Calculator — analytics + integration checks (M08, PRODUCT-SPEC §9.5 / §10.1 A1–A3).
 *
 * Static checks on the shipped page and UI module: the event vocabulary, the
 * `ntflTrack` wrapper (no `dataLayer.push({event…`), dedupe + debounce, the
 * outbound resource links and the header Tools entries. The DeepSeek
 * calculator's own tests stay untouched and cover its regression surface.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const read = (relative) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

const page = read('../src/pages/tools/ai-harness-cost-calculator.astro');
const ui = read('../src/lib/harness-cost-ui.js');
const header = read('../src/components/Header.astro');

/** §9.5 event vocabulary — the closed set the page may emit. */
const ALLOWED_EVENTS = new Set([
  'harness_cost_view',
  'harness_cost_change',
  'harness_cost_power_toggle',
  'harness_cost_route_change',
  'harness_cost_section_open',
  'harness_cost_whatif_apply',
  'harness_cost_compare_open',
  'harness_cost_copy_link',
  'harness_cost_advanced_change',
]);

describe('A1 · analytics events use ntflTrack with the tool tag and a closed vocabulary', () => {
  it('wraps window.ntflTrack with tool + page_path and never pushes to dataLayer', () => {
    assert.match(page, /window\.ntflTrack\(event, \{ tool: 'ai-harness-cost-calculator', page_path: window\.location\.pathname, \.\.\.params \}\)/);
    assert.doesNotMatch(page, /dataLayer\.push\s*\(\s*\{\s*event/);
    assert.doesNotMatch(ui, /dataLayer/);
    // Analytics failures must never break the calculator.
    assert.match(page, /\/\* analytics must never break the calculator \*\//);
  });

  it('only emits the documented event names', () => {
    const emitted = new Set([
      ...[...page.matchAll(/analytics\('([a-z_]+)'/g)].map((m) => m[1]),
      ...[...page.matchAll(/track\('([a-z_]+)'/g)].map((m) => m[1]),
    ]);
    assert.ok(emitted.size >= 7, `expected at least 7 distinct events, got ${emitted.size}`);
    for (const name of emitted) {
      assert.ok(ALLOWED_EVENTS.has(name), `${name} is not in the §9.5 event list`);
    }
    // The events the V3 + result flows rely on are all wired.
    for (const required of [
      'harness_cost_view',
      'harness_cost_change',
      'harness_cost_power_toggle',
      'harness_cost_route_change',
      'harness_cost_section_open',
      'harness_cost_whatif_apply',
      'harness_cost_compare_open',
      'harness_cost_copy_link',
      'harness_cost_advanced_change',
    ]) {
      assert.ok(emitted.has(required), `missing event ${required}`);
    }
  });

  it('dedupes per field+value and debounces ordinary changes (no per-keystroke spam)', () => {
    assert.match(page, /const seenEvents = new Set\(\)/);
    assert.match(page, /if \(seenEvents\.has\(key\)\) return;/);
    assert.match(page, /seenEvents\.add\(key\)/);
    assert.match(page, /window\.setTimeout\(\(\) => \{\s*\n\s*track\('harness_cost_change', \{ field, value: String\(value\) \}\);\s*\n\s*\}, 600\)/);
  });

  it('sends enumerated values only — no free text, no dollar amounts, no PII', () => {
    // Every analytics() call passes a fixed field name and a value that comes from
    // an enum/derived key, never an input's text.
    const calls = [...page.matchAll(/analytics\('([a-z_]+)',\s*'([a-z0-9-]+)',\s*([^)]+)\)/g)];
    assert.ok(calls.length >= 30, `expected many instrumented controls, got ${calls.length}`);
    for (const [, event, field] of calls) {
      assert.ok(ALLOWED_EVENTS.has(event), `${event} not allowed`);
      assert.ok(/^[a-z0-9-]+$/.test(field), `field ${field} must be an enum key`);
    }
    // No call passes an e-mail, a dollar amount or an input's raw text: values are
    // state keys, enum literals or number strings.
    assert.doesNotMatch(page, /analytics\([^)]*\$\{/, 'no template-interpolated free text in analytics values');
    assert.doesNotMatch(page, /analytics\([^)]*@/, 'no e-mail-looking value in analytics');
    // Copy-link event carries only ok/fail.
    assert.match(page, /analytics\('harness_cost_copy_link', 'result', ok \? 'ok' : 'fail'\)/);
    // View event sends profile / harness / power_mode.
    assert.match(page, /track\('harness_cost_view', \{\s*\n\s*profile: state\.profile,\s*\n\s*harness: state\.harness,\s*\n\s*power_mode: computed\.effective\?\.power\?\.enabled \? 'on' : 'off'/);
    assert.match(page, /track\('harness_cost_compare_open', \{ variant \}\)/);
  });
});

describe('A2 · outbound resource links carry data-resource + data-track-placement', () => {
  it('Orbit CTA and the DeepSeek planner are tracked from the cost calculator placement', () => {
    assert.match(page, /href="https:\/\/orbit\.notesfromtheloop\.com\/"[\s\S]{0,120}?data-resource="orbit"[\s\S]{0,80}?data-track-placement="cost_calculator"/);
    assert.match(page, /href="\/tools\/deepseek-usage-windows\/"[\s\S]{0,160}?data-resource="deepseek_windows_planner"[\s\S]{0,80}?data-track-placement="cost_calculator"/);
    assert.match(ui, /data-resource="deepseek_windows_planner"[\s\S]{0,80}?data-track-placement="cost_calculator"/);
  });

  it('the DeepSeek pricing source link is attributed and points at the shared pricing metadata', () => {
    assert.match(page, /data-resource="deepseek_pricing_source"[\s\S]{0,60}?data-track-placement="cost_calculator"/);
    assert.match(page, /href=\{prov\.deepseekSourceUrl\}/);
    assert.match(ui, /deepseekSourceUrl: deepSeekMeta\(\)\.pricing\.sourceUrl/);
  });

  it('related posts are internal links and stay inside the tool placement rule', () => {
    const related = page.slice(page.indexOf('related-posts'));
    for (const href of ['/tools/deepseek-usage-windows/', '/blog/cost-to-run-an-agent/', '/blog/best-ai-model-for-agent-work/']) {
      assert.ok(related.includes(`href="${href}"`), `related reading keeps ${href}`);
    }
    assert.doesNotMatch(page, /href="\/tools\/"/, 'no link to a /tools/ index');
  });
});

describe('A3 · header Tools entry lists both tools and nothing regressed', () => {
  it('tools[] has the DeepSeek planner and the AI harness calculator with active predicates', () => {
    const toolsBlock = header.slice(header.indexOf('const tools = ['), header.indexOf('const tools = [') + 800);
    assert.match(toolsBlock, /label: 'DeepSeek Pricing'/);
    assert.match(toolsBlock, /label: 'AI Harness Cost'/);
    assert.match(toolsBlock, /href: '\/tools\/ai-harness-cost-calculator\/'/);
    assert.match(toolsBlock, /href: '\/tools\/deepseek-usage-windows\/'/);
    assert.match(toolsBlock, /active: pathname\.startsWith\('\/tools\/ai-harness-cost-calculator'\)/);
    assert.match(toolsBlock, /active: pathname\.startsWith\('\/tools\/deepseek-usage-windows'\)/);
    assert.ok(header.includes('aria-current'), 'active state still marked with aria-current');
  });

  it('the DeepSeek calculator stylesheet is never imported by the harness bundle', () => {
    assert.doesNotMatch(ui, /deepseek-usage-windows\.css/);
    assert.doesNotMatch(page, /deepseek-usage-windows\.css/);
    // The harness stylesheet keeps its own `.hc-` namespace.
    const css = read('../src/styles/ai-harness-cost-calculator.css');
    assert.doesNotMatch(css, /^\.dw-/m);
  });
});
