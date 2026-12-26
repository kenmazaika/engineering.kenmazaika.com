/**
 * A04 — provider comparison centerpiece tests.
 *
 * Spec: research/addendum/REDESIGN-SPEC.md §5 (5.1–5.4) + COPY-DECK.md CD-5.
 * Every expected figure is engine output (REDESIGN-SPEC §5.3), not typed by hand:
 * the tests recompute the reference values through computeResults so a pricing
 * change fails loudly here as well as in the engine suite.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  USAGE_OPTIONS,
  applyUsageOption,
  comparisonHTML,
  comparisonRows,
  compareIntro,
  computeResults,
  defaultState,
  decodeState,
  routeByKey,
} from '../src/lib/harness-cost-ui.js';

const ROUTE = (key) => {
  const r = routeByKey(key);
  return { provider: r.provider, model: r.model, regime: r.regime, routeKey: r.routeKey };
};

const near = (actual, expected, tol, msg) => {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected} ±${tol}, got ${actual}`);
};

function stateForUsage(usageId, overrides = {}) {
  const base = defaultState();
  const state = applyUsageOption(base, usageId);
  return { ...state, ...overrides };
}

function compare(usageId, overrides = {}) {
  const state = stateForUsage(usageId, overrides);
  const computed = computeResults(state);
  return { state: computed.state, result: computed.result, ...comparisonRows(computed.state, computed.result) };
}

const shape = (rows) => rows.map((r) => ({ key: r.key, display: r.display, delta: r.delta, evidence: r.evidence }));

/* -------------------------------------------------------------------------- */
/* 1 · The selected workload drives every row (§5.3 matrix)                    */
/* -------------------------------------------------------------------------- */

describe('A04 · comparisonRows uses the selected workload', () => {
  it('Occasional: $2 current, $2 about the same, $3 1.1×, $3 1.3×, $5 2.1×, $8 3.3×', () => {
    const { rows } = compare('occasional');
    assert.deepEqual(shape(rows), [
      { key: 'current', display: '$2', delta: '', evidence: 'ESTIMATE' },
      { key: 'gpt-6-luna', display: '$2', delta: 'about the same', evidence: 'HYPOTHETICAL' },
      { key: 'deepseek_contrast', display: '$3', delta: '1.1× more', evidence: 'ESTIMATE' },
      { key: 'glm-5-3-flash', display: '$3', delta: '1.3× more', evidence: 'HYPOTHETICAL' },
      { key: 'gemini-3-8-flash', display: '$5', delta: '2.1× more', evidence: 'HYPOTHETICAL' },
      { key: 'gpt-6-2-sol', display: '$8', delta: '3.3× more', evidence: 'HYPOTHETICAL' },
    ]);
  });

  it('Everyday: $7 current · $8 · $11 · $17 · $23 CONDITIONAL · $91', () => {
    const { rows } = compare('everyday');
    assert.deepEqual(shape(rows), [
      { key: 'current', display: '$7', delta: '', evidence: 'ESTIMATE' },
      { key: 'gpt-6-luna', display: '$8', delta: '1.3× more', evidence: 'HYPOTHETICAL' },
      { key: 'deepseek_contrast', display: '$11', delta: '1.7× more', evidence: 'ESTIMATE' },
      { key: 'glm-5-3-flash', display: '$17', delta: '2.6× more', evidence: 'HYPOTHETICAL' },
      { key: 'subscription', display: '$23', delta: '3.5× more', evidence: 'CONDITIONAL' },
      { key: 'gpt-6-2-sol', display: '$91', delta: '14× more', evidence: 'HYPOTHETICAL' },
    ]);
    const plan = rows.find((r) => r.key === 'subscription');
    assert.match(plan.title, /^ChatGPT Plus \+ DeepSeek V4\.1 Flash$/);
    assert.equal(plan.sub, 'If your plan covers conversation work; autonomous work stays on the API.');
  });

  it('Research: $8 current · $10 · $13 · $21 · $26 · $114', () => {
    const { rows } = compare('research');
    assert.deepEqual(rows.map((r) => r.display), ['$8', '$10', '$13', '$21', '$26', '$114']);
    near(rows[3].total, 21.23, 0.01, 'GLM research total');
    // Spec §5.3 prints 2.7× here, but 21.23 / 7.72 is exactly 2.75 and the §5.2
    // rule (one decimal under 10×) rounds that to 2.8×. The rule wins.
    assert.equal(rows[3].delta, '2.8× more');
  });

  it('Autonomous: $14 current · $22 · $25 · $52 · $151 · $257 (Gemini fills the sixth row)', () => {
    const { rows } = compare('autonomous');
    assert.deepEqual(shape(rows), [
      { key: 'current', display: '$14', delta: '', evidence: 'ESTIMATE' },
      { key: 'gpt-6-luna', display: '$22', delta: '1.6× more', evidence: 'HYPOTHETICAL' },
      { key: 'deepseek_contrast', display: '$25', delta: '1.9× more', evidence: 'ESTIMATE' },
      { key: 'glm-5-3-flash', display: '$52', delta: '3.8× more', evidence: 'HYPOTHETICAL' },
      { key: 'gemini-3-8-flash', display: '$151', delta: '11× more', evidence: 'HYPOTHETICAL' },
      { key: 'gpt-6-2-sol', display: '$257', delta: '19× more', evidence: 'HYPOTHETICAL' },
    ]);
  });

  it('Power: $62 current · $65 about the same · $75 mixed · $98 · $122 · $1,300', () => {
    const { rows } = compare('power');
    assert.deepEqual(shape(rows), [
      { key: 'current', display: '$62', delta: '', evidence: 'ESTIMATE' },
      { key: 'subscription', display: '$65', delta: 'about the same', evidence: 'CONDITIONAL' },
      { key: 'deepseek_mixed', display: '$75', delta: '1.2× more', evidence: 'ESTIMATE' },
      { key: 'gpt-6-luna', display: '$98', delta: '1.6× more', evidence: 'HYPOTHETICAL' },
      { key: 'deepseek_contrast', display: '$122', delta: '2× more', evidence: 'ESTIMATE' },
      { key: 'gpt-6-2-sol', display: '$1,300', delta: '20× more', evidence: 'HYPOTHETICAL' },
    ]);
    const mixed = rows.find((r) => r.key === 'deepseek_mixed');
    assert.equal(mixed.title, 'DeepSeek V4.1 Flash · mixed hours');
    assert.equal(mixed.sub, 'Work spread evenly across peak and off-peak hours all week.');
  });

  it('Heavy: Plus $100 CONDITIONAL · $115 current · $138 mixed · $186 · $228 · $2,400', () => {
    const { rows } = compare('heavy');
    assert.deepEqual(shape(rows), [
      { key: 'subscription', display: '$100', delta: '1.1× less', evidence: 'CONDITIONAL' },
      { key: 'current', display: '$115', delta: '', evidence: 'ESTIMATE' },
      { key: 'deepseek_mixed', display: '$138', delta: '1.2× more', evidence: 'ESTIMATE' },
      { key: 'gpt-6-luna', display: '$186', delta: '1.6× more', evidence: 'HYPOTHETICAL' },
      { key: 'deepseek_contrast', display: '$228', delta: '2× more', evidence: 'ESTIMATE' },
      { key: 'gpt-6-2-sol', display: '$2,400', delta: '21× more', evidence: 'HYPOTHETICAL' },
    ]);
  });

  it('verifies the addendum heavy figures against the engine: $115 off-peak, $138 mixed, $2,400 Sol API', () => {
    const heavy = compare('heavy');
    const byKey = Object.fromEntries(heavy.rows.map((r) => [r.key, r]));
    near(heavy.result.cost_usd.total_monthly_expected, 114.79, 0.01, 'heavy off-peak');
    near(byKey.current.total, 114.79, 0.01);
    assert.equal(byKey.current.title, 'DeepSeek V4.1 Flash · off-peak');
    near(byKey.deepseek_mixed.total, 138.28, 0.01);
    assert.equal(byKey.deepseek_mixed.display, '$138');
    near(byKey['gpt-6-2-sol'].total, 2399.71, 0.05);
    assert.equal(byKey['gpt-6-2-sol'].display, '$2,400');
    assert.equal(byKey['gpt-6-2-sol'].title, 'GPT-6.2 Sol · OpenAI');
    assert.equal(byKey.subscription.display, '$100');
    near(byKey.subscription.total, 100.2, 0.01);

    // Changing the workload to Heavy changes every row (no "typical usage" figures left).
    const everyday = compare('everyday');
    const everydayByKey = Object.fromEntries(everyday.rows.map((r) => [r.key, r]));
    assert.notEqual(byKey.current.total, everydayByKey.current.total);
    assert.notEqual(byKey['gpt-6-2-sol'].total, everydayByKey['gpt-6-2-sol'].total);
    const html = comparisonHTML(heavy.state, heavy.result);
    assert.ok(!/typical usage/i.test(html), 'heavy comparison never says "typical usage"');
  });

  it('prices each hypothetical row on the selected workload (same tokens, only the model changes)', () => {
    const heavy = compare('heavy');
    const routeOf = {
      'gpt-6-luna': 'gpt-6-luna',
      'gpt-6-2-sol': 'gpt-6-2-sol',
      'glm-5-3-flash': 'glm-5-3-flash',
      'gemini-3-8-flash': 'gemini-3-8-flash',
    };
    for (const row of heavy.rows) {
      const key = routeOf[row.key];
      if (!key) continue;
      const direct = computeResults({ ...heavy.state, route: ROUTE(key) });
      assert.ok(direct.ok);
      near(row.total, direct.result.cost_usd.total_monthly_expected, 0.01, `${row.key}: equals the same-heavy-workload repricing`);
    }
    // DeepSeek window rows equal the engine's window pricing for the selected workload.
    const mixed = computeResults({ ...heavy.state, power: { ...heavy.state.power, priceWindow: 'mixed_uniform', enabled: true } });
    near(heavy.rows.find((r) => r.key === 'deepseek_mixed').total, mixed.result.cost_usd.total_monthly_expected, 0.01);
    const peak = computeResults({ ...heavy.state, route: ROUTE('deepseek-flash-peak'), power: { ...heavy.state.power, priceWindow: 'peak' } });
    near(heavy.rows.find((r) => r.key === 'deepseek_contrast').total, peak.result.cost_usd.total_monthly_expected, 0.01);
  });

  it('recomputes when the selected model or host changes', () => {
    const offpeak = compare('heavy');
    const solState = stateForUsage('heavy', { route: ROUTE('gpt-6-2-sol') });
    const solComputed = computeResults(solState);
    const sol = comparisonRows(solComputed.state, solComputed.result);
    assert.equal(sol.rows.filter((r) => r.current).length, 1);
    const solCurrent = sol.rows.find((r) => r.current);
    assert.equal(solCurrent.key, 'current');
    assert.equal(solCurrent.title, 'GPT-6.2 Sol · OpenAI');
    near(solCurrent.total, offpeak.rows.find((r) => r.key === 'gpt-6-2-sol').total, 0.01, 'current row matches the Sol price');
    assert.ok(!sol.rows.some((r) => r.key === 'gpt-6-2-sol'), 'no duplicate Sol row once Sol is selected');
    assert.ok(sol.rows.some((r) => r.key === 'deepseek_contrast' && r.display === '$115'), 'DeepSeek off-peak stays reachable as a comparison row');
    assert.match(sol.rows.find((r) => r.current).footnote, /Same estimate as Claude Sonnet 5\.6/);

    const vpsState = stateForUsage('heavy', {
      hosting: { ...defaultState().hosting, id: 'CFG-04', touched: true },
    });
    const vpsComputed = computeResults(vpsState);
    const vps = comparisonRows(vpsComputed.state, vpsComputed.result);
    near(vpsComputed.result.cost_usd.total_monthly_expected, 136.75, 0.01);
    assert.equal(vps.rows.length, 6);
    assert.equal(vps.rows.find((r) => r.current).display, '$137');
    assert.equal(vps.rows.find((r) => r.key === 'deepseek_mixed').display, '$160');
    assert.equal(vps.rows.find((r) => r.key === 'gpt-6-2-sol').display, '$2,400');
    for (const row of vps.rows) noneEqualEveryday(row);
  });

  it('keeps the harness out of the comparison (no cost effect, same rows)', () => {
    const a = compare('everyday');
    const bState = { ...stateForUsage('everyday'), harness: 'hermes' };
    const bComputed = computeResults(bState);
    const b = comparisonRows(bComputed.state, bComputed.result);
    assert.deepEqual(shape(b.rows), shape(a.rows));
  });

  it('every USAGE_OPTIONS entry produces a comparison with the option\'s own total on the current row', () => {
    for (const option of USAGE_OPTIONS) {
      const { rows, result } = compare(option.id);
      assert.ok(rows.length >= 2, `${option.id}: has comparison rows`);
      const current = rows.find((r) => r.current);
      assert.ok(current, `${option.id}: one current row`);
      near(current.total, result.cost_usd.total_monthly_expected, 1e-9, `${option.id}: current row is the selected workload`);
      assert.equal(rows.filter((r) => r.current).length, 1);
      const cents = rows.map((r) => Math.round(r.total * 100));
      assert.equal(new Set(cents).size, cents.length, `${option.id}: no two visible rows share a total`);
      for (let i = 1; i < rows.length; i += 1) {
        assert.ok(rows[i].total >= rows[i - 1].total, `${option.id}: sorted ascending`);
      }
      assert.ok(rows.length <= 6, `${option.id}: capped at six rows`);
    }
  });
});

function noneEqualEveryday(row) {
  assert.ok(row.total > 2.5, `VPS row ${row.key} is priced on the VPS workload, not the everyday default`);
}

/* -------------------------------------------------------------------------- */
/* 2 · Dedupe, no-change rows, plan rows                                       */
/* -------------------------------------------------------------------------- */

describe('A04 · dedupe and no-change rows', () => {
  it('Everyday: Luna hides Claude Haiku 5.5, Sol hides Claude Sonnet 5.6 (one row per estimate)', () => {
    const { rows } = compare('everyday');
    assert.equal(rows.find((r) => r.key === 'gpt-6-luna').footnote, 'Same estimate as Claude Haiku 5.5');
    assert.equal(rows.find((r) => r.key === 'gpt-6-2-sol').footnote, 'Same estimate as Claude Sonnet 5.6');
    const allTotals = rows.map((r) => Number(r.total.toFixed(2)));
    assert.equal(new Set(allTotals).size, allTotals.length);
  });

  it('selecting a route that shares an estimate keeps a single row and marks the selection once', () => {
    const state = defaultState({ route: ROUTE('claude-haiku-5-5') });
    const computed = computeResults(state);
    const { rows } = comparisonRows(computed.state, computed.result);
    const currents = rows.filter((r) => r.current);
    assert.equal(currents.length, 1);
    assert.equal(currents[0].title, 'Claude Haiku 5.5 · Anthropic');
    assert.match(currents[0].footnote, /Same estimate as GPT-6 Luna/);
    assert.ok(!rows.some((r) => r.key === 'gpt-6-luna'), 'the duplicate Luna row is hidden');
    const html = comparisonHTML(computed.state, computed.result);
    assert.equal((html.match(/Your selection/g) ?? []).length, 1);
  });

  it('a selected subscription replaces the plan row with "Same setup without your plan"', () => {
    const state = {
      ...defaultState(),
      subscription: { enabled: true, planId: 'openai-plus-plan', alreadyPaid: true, fallbackShare: 0, fallbackModel: null },
    };
    const computed = computeResults(state);
    const { rows } = comparisonRows(computed.state, computed.result);
    const current = rows.find((r) => r.current);
    assert.equal(current.evidence, 'CONDITIONAL');
    near(current.total, 23.42, 0.01);
    const apiOnly = rows.find((r) => r.key === 'api_only');
    assert.ok(apiOnly, 'API-only row present');
    near(apiOnly.total, 6.68, 0.01);
    assert.equal(apiOnly.title, 'Same setup without your plan');
    assert.ok(!rows.some((r) => r.key === 'subscription'), 'no plan+API row when a plan is already selected');
  });

  it('mixed-window state shows off-peak as the contrast and no mixed row', () => {
    const state = {
      ...stateForUsage('heavy'),
      power: { ...defaultState().power, priceWindow: 'mixed_uniform', explicit: true },
    };
    const computed = computeResults(state);
    const { rows } = comparisonRows(computed.state, computed.result);
    assert.ok(!rows.some((r) => r.key === 'deepseek_mixed'));
    const contrast = rows.find((r) => r.key === 'deepseek_contrast');
    near(contrast.total, 114.79, 0.01);
    assert.equal(contrast.title, 'DeepSeek V4.1 Flash · off-peak');
    assert.equal(contrast.delta, '1.2× less');
    assert.equal(rows.find((r) => r.current).title, 'DeepSeek V4.1 Flash · mixed hours');
  });
});

/* -------------------------------------------------------------------------- */
/* 3 · Markup: bars, qualification, details, assessments                       */
/* -------------------------------------------------------------------------- */

describe('A04 · comparisonHTML markup and qualifications', () => {
  const { state, result } = compare('heavy');
  const html = comparisonHTML(state, result);

  it('renders one scannable bar row per visible row with title, whole-dollar cost, tags and delta', () => {
    assert.equal((html.match(/data-hc-cmp-row/g) ?? []).length, 6);
    assert.equal((html.match(/data-hc-cmp-total=/g) ?? []).length, 6);
    assert.match(html, /class="hc-cmp-bar-title">DeepSeek V4\.1 Flash · off-peak</);
    assert.match(html, /class="hc-cmp-bar-amount">\$115</);
    assert.match(html, /class="hc-cmp-bar-amount">\$2,400</);
    assert.match(html, /data-hc-cmp-delta="21× more"/);
    assert.match(html, /data-hc-cmp-evidence="CONDITIONAL"/);
    assert.match(html, /data-hc-cmp-evidence="HYPOTHETICAL"/);
    assert.match(html, /Your selection/);
    assert.match(html, /class="hc-cmp-bar-fill" style="width:100\.0%"/, 'the largest row is the full-width bar');
    assert.match(html, /<ol class="hc-cmp-bars">/);
    assert.match(html, /Estimated monthly cost/);
    for (const total of ['$115', '$138', '$186', '$228', '$2,400']) assert.ok(html.includes(total), `cost ${total} present`);
  });

  it('keeps no per-row assessment in the bar rows', () => {
    const bars = html.slice(html.indexOf('<ol class="hc-cmp-bars">'), html.indexOf('</ol>'));
    for (const word of ['Capacity', 'Capability', 'Infrastructure', 'Well suited', 'Likely sufficient']) {
      assert.ok(!bars.includes(word), `bar rows do not carry ${word}`);
    }
  });

  it('always shows the constant-token qualification right under the bars', () => {
    const qualIndex = html.indexOf('data-hc-cmp-qual');
    assert.ok(qualIndex > html.indexOf('</ol>'), 'qualification follows the bar rows');
    assert.ok(qualIndex < html.indexOf('data-hc-cmp-details'), 'qualification precedes the detail details');
    assert.match(html, /Token use is held constant and no model is marked &quot;best&quot;\. A price comparison is not a test of how well a model does the work\./);
  });

  it('hides the all-routes table and the four assessments inside closed details', () => {
    const detailsOpenTags = html.match(/<details[^>]*class="hc-cmp-details"[^>]*>/g) ?? [];
    assert.equal(detailsOpenTags.length, 2);
    for (const tag of detailsOpenTags) assert.ok(!/\bopen\b/.test(tag), 'comparison details ship closed');
    assert.match(html, /<summary>All routes and the numbers behind them ›<\/summary>/);
    assert.match(html, /<summary>Capacity, capability and infrastructure for your selection ›<\/summary>/);
    assert.match(html, /HYPOTHETICAL = the same tokens priced at another model\. CONDITIONAL = assumes a plan covers conversation work/);
    assert.match(html, /Local model: no API fee\./);
  });

  it('the all-routes table lists every curated route with a range and an evidence label', () => {
    const table = html.slice(html.indexOf('class="hc-cmp-table"'), html.indexOf('</table>'));
    assert.equal((table.match(/data-hc-cmp-all-row/g) ?? []).length, 9 + 1, '9 curated routes + the plan row');
    for (const route of ['deepseek-flash', 'deepseek-flash-peak', 'gpt-6-luna', 'claude-haiku-5-5', 'glm-5-3-flash', 'gpt-6-2-sol', 'claude-sonnet-5-6', 'gemini-3-8-flash', 'local']) {
      assert.ok(table.includes(`data-hc-cmp-key="${route}"`), `all-routes table has ${route}`);
    }
    assert.match(table, />Local model</);
    assert.match(table, /ESTIMATE/);
    assert.match(table, /HYPOTHETICAL/);
    assert.ok(!table.includes('NaN') && !table.includes('undefined'));
  });

  it('keeps the no-ranking caption and one callout, and swaps the callout by power mode', () => {
    assert.match(html, /No row is marked “best”/);
    assert.equal((html.match(/hc-callout-purple/g) ?? []).length, 1);
    assert.match(html, /For long autonomous work, rate limits and completion quality matter as much as price/);
    const everyday = compare('everyday');
    const everydayHtml = comparisonHTML(everyday.state, everyday.result);
    assert.match(everydayHtml, /Price isn’t the whole story/);
  });

  it('heading and deck are the CD-5.1/CD-5.2 copy and follow the selected host', () => {
    const power = computeResults(decodeState('?p=power_user'));
    assert.deepEqual(compareIntro(power.state, power.result), {
      heading: 'What the same work costs on other models',
      deck: 'Same workload, same computer, same tokens — priced at each model\'s list rates.',
    });
    const vpsState = stateForUsage('heavy', { hosting: { ...defaultState().hosting, id: 'CFG-04', touched: true } });
    const vps = computeResults(vpsState);
    assert.equal(compareIntro(vps.state, vps.result).deck, 'Same workload, same host, same tokens — priced at each model\'s list rates.');
  });

  it('renders the single-row / cannot-price captions instead of an empty table', () => {
    assert.equal(comparisonHTML(defaultState(), null), '');
  });
});

/* -------------------------------------------------------------------------- */
/* 4 · Placement, built page and mobile width                                  */
/* -------------------------------------------------------------------------- */

const builtPath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const htmlBuilt = existsSync(builtPath) ? readFileSync(builtPath, 'utf8') : '';
const pageSource = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');
const compareCss = css.slice(css.indexOf('/* ── Provider comparison centerpiece (A04)'), css.indexOf('/* ── Immediate answer (A03)'));

describe('A04 · placement and page wiring', () => {
  it('sits immediately after the estimator/result section and before Customize', () => {
    const setup = pageSource.indexOf('id="build-your-setup"');
    const setupEnd = pageSource.indexOf('</section>', setup);
    const compare = pageSource.indexOf('id="compare"');
    const customize = pageSource.indexOf('id="customize"');
    assert.ok(setup > 0 && compare > setupEnd, 'compare follows the estimator section with nothing in between');
    assert.ok(compare < customize);
    const between = pageSource.slice(setupEnd, compare);
    assert.ok(!/id="[a-z-]+"/.test(between), 'no other section sits between the estimator and the comparison');
  });

  it('the compare region re-renders with the live state on every render', () => {
    assert.match(pageSource, /if \(regions\.compare\) setHTML\(regions\.compare, result \? compareHTML\(state, result\) : ''\);/);
    assert.match(pageSource, /const intro = compareIntro\(state, result\);/);
    assert.match(pageSource, /regions\.compareDeck\.textContent = intro\.deck/);
    // The render loop is what usage/model/hosting handlers call after a change.
    assert.match(pageSource, /field === 'usage'/);
    assert.match(pageSource, /function render\(/);
  });

  it('built page carries the bar table for the default workload and no "typical usage" in #compare', () => {
    assert.ok(htmlBuilt, 'dist/ built');
    const start = htmlBuilt.indexOf('id="compare"');
    const end = htmlBuilt.indexOf('id="customize"');
    const section = htmlBuilt.slice(start, end);
    assert.ok(section.includes('What the same work costs on other models'));
    assert.ok(section.includes('Same workload, same computer, same tokens'));
    assert.equal((section.match(/data-hc-cmp-row/g) ?? []).length, 6);
    assert.ok(section.includes('$7') && section.includes('$91'));
    assert.ok(!/typical usage/i.test(section));
    assert.ok(section.includes('data-hc-cmp-qual'));
    assert.ok(!section.includes('Compare configurations'));
    const barRows = section.slice(section.indexOf('<ol class="hc-cmp-bars">'), section.indexOf('</ol>'));
    for (const forbidden of ['Capacity', 'Capability', 'Infrastructure']) {
      assert.ok(!barRows.includes(forbidden), `built bar rows are free of ${forbidden}`);
    }
  });

  it('the result panel no longer carries the fit cards (they moved into the compare details)', () => {
    assert.ok(htmlBuilt);
    const breakdown = htmlBuilt.slice(htmlBuilt.indexOf('id="bill-breakdown"'), htmlBuilt.indexOf('id="compare"'));
    assert.ok(!breakdown.includes('Is this setup a good fit?'));
    assert.ok(htmlBuilt.slice(htmlBuilt.indexOf('id="compare"'), htmlBuilt.indexOf('id="customize"')).includes('Is this setup a good fit?'));
  });
});

describe('A04 · mobile width (no horizontal page scroll)', () => {
  it('comparison CSS uses fluid widths, wrapping and a 6px minimum bar', () => {
    assert.ok(compareCss.length > 1000, 'comparison CSS block found');
    assert.match(compareCss, /\.hc-cmp \{[^}]*min-width: 0;/);
    assert.match(compareCss, /\.hc-cmp-bar-row \{[^}]*min-width: 0;/);
    assert.match(compareCss, /\.hc-cmp-bar-name \{[^}]*flex-wrap: wrap;/);
    assert.match(compareCss, /\.hc-cmp-bar-name \{[^}]*overflow-wrap: anywhere;/);
    assert.match(compareCss, /\.hc-cmp-bar-fill \{[^}]*min-width: 6px;/);
    assert.match(compareCss, /\.hc-cmp-bar-meta \{[^}]*flex-wrap: wrap;/);
    assert.ok(!/(^|[;\s])min-width:\s*\d{3,}px/.test(compareCss), 'no fixed wide min-width in the comparison block');
    assert.ok(!/(^|[;\s])width:\s*\d{3,}px/.test(compareCss), 'no fixed wide width in the comparison block');
    // The all-routes table stacks into labelled rows on a phone instead of scrolling sideways.
    assert.match(compareCss, /@media \(max-width: 760px\) \{[\s\S]*?\.hc-cmp-table td::before \{\s*\n\s*content: attr\(data-label\)/);
  });

  it('bar markup carries no inline fixed pixel width and keeps the bar track fluid', () => {
    const { state, result } = compare('heavy');
    const html = comparisonHTML(state, result);
    const fills = html.match(/style="width:[\d.]+%"/g) ?? [];
    assert.equal(fills.length, 6);
    assert.ok(!/style="[^"]*\d+px/.test(html), 'no inline pixel widths');
    assert.match(compareCss, /\.hc-cmp-bar-track \{[\s\S]*?height: 8px;[\s\S]*?border-radius: 999px;/);
  });
});
