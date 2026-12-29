/**
 * A03 — primary estimator redesign tests (addendum §2–§4).
 *
 * Pins the six usage options to exact engine totals, the whole-dollar
 * presentation rules, the included breakdown, the cost driver, the measured
 * spending figures, and the built page's three-control structure.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	USAGE_OPTIONS,
	MODEL_CHIPS,
	applyUsageOption,
	computeResults,
	costDriver,
	costDriverSentence,
	decodeState,
	defaultState,
	formatUsdRangeWhole,
	formatUsdWhole,
	hostingTilesHTML,
	includedBreakdown,
	includedHTML,
	measuredSpending,
	modelChipsHTML,
	powerEnabled,
	resultLiveHTML,
	usageOptionFor,
	usageTilesHTML,
	wholeDollarParts,
} from '../src/lib/harness-cost-ui.js';

const computedFor = (optionId) => {
	const state = applyUsageOption(defaultState(), optionId);
	const computed = computeResults(state);
	assert.equal(computed.ok, true, `${optionId} computes`);
	return { state, result: computed.result };
};

/* -------------------------------------------------------------------------- */
/* 1 · Six options → the engine's own presets (A02 §0.4)                       */
/* -------------------------------------------------------------------------- */

describe('A03 · usage options map onto existing presets', () => {
	const EXPECTED = [
		['occasional', 2.35, '$2', '$2 – $3'],
		['everyday', 6.68, '$7', '$4 – $11'],
		['research', 7.72, '$8', '$4 – $14'],
		['autonomous', 13.67, '$14', '$9 – $23'],
		['power', 62.09, '$62', '$36 – $110'],
		['heavy', 114.79, '$115', '$67 – $203'],
	];

	it('exposes exactly six options in the addendum order', () => {
		assert.deepEqual(
			USAGE_OPTIONS.map((o) => o.id),
			['occasional', 'everyday', 'research', 'autonomous', 'power', 'heavy'],
		);
	});

	for (const [id, total, whole, range] of EXPECTED) {
		it(`${id} → $${total.toFixed(2)} (${whole}, ${range})`, () => {
			const { result } = computedFor(id);
			assert.equal(result.cost_usd.total_monthly_expected, total);
			assert.equal(formatUsdWhole(result.cost_usd.total_monthly_expected), whole);
			assert.equal(formatUsdRangeWhole(result.range_usd.low, result.range_usd.high), range);
		});
	}

	it('option labels and descriptions carry no counts, decimals, tokens or sessions', () => {
		for (const option of USAGE_OPTIONS) {
			const text = `${option.label} ${option.description}`;
			assert.doesNotMatch(text, /\d/, `${option.id} has a digit`);
			assert.doesNotMatch(text, /token|session|per month|a month/i, `${option.id} has jargon`);
		}
	});

	it('applyUsageOption resets activities, sets intensity/background, and touches nothing else', () => {
		const before = {
			...defaultState(),
			hosting: { ...defaultState().hosting, id: 'CFG-04', touched: true },
			harness: 'hermes',
			activities: [{ workload_id: 'W01', band: null, units_per_month: 3, source: 'edit', edited: true }],
		};
		const after = applyUsageOption(before, 'heavy');
		assert.equal(after.profile, 'power_user');
		assert.equal(after.intensity, 'heavy');
		assert.equal(after.background, null);
		assert.deepEqual(after.activities, []);
		assert.equal(after.harness, 'hermes');
		assert.deepEqual(after.hosting, before.hosting);
		assert.deepEqual(after.route, before.route);
		assert.deepEqual(after.subscription, before.subscription);
		assert.deepEqual(after.advanced, before.advanced);
		assert.deepEqual(after.supporting, before.supporting);
		assert.deepEqual(after.power, before.power, 'power.explicit / window / touched are left alone');
		assert.equal(powerEnabled(after), true);
	});

	it('leaving a power preset with power.explicit false turns power mode off', () => {
		const heavy = applyUsageOption(defaultState(), 'heavy');
		assert.equal(powerEnabled(heavy), true);
		const back = applyUsageOption(heavy, 'everyday');
		assert.equal(powerEnabled(back), false);
	});
});

describe('A03 · usageOptionFor derives the selected option from state', () => {
	it('matches the default state and every preset', () => {
		assert.equal(usageOptionFor(defaultState()), 'everyday');
		for (const option of USAGE_OPTIONS) {
			const state = applyUsageOption(defaultState(), option.id);
			assert.equal(usageOptionFor(state), option.id);
		}
	});

	it('decodes the same option from shared URLs (p, i, b)', () => {
		assert.equal(usageOptionFor(decodeState('')), 'everyday');
		assert.equal(usageOptionFor(decodeState('?p=casual_assistant&i=light&b=ask')), 'occasional');
		assert.equal(usageOptionFor(decodeState('?p=power_user')), 'power');
		assert.equal(usageOptionFor(decodeState('?p=power_user&i=heavy')), 'heavy');
		assert.equal(usageOptionFor(decodeState('?p=autonomous_developer')), 'autonomous');
	});

	it('returns null once the setup has been customised', () => {
		const edited = {
			...defaultState(),
			activities: [{ workload_id: 'W01', band: null, units_per_month: 99, source: 'edit', edited: true }],
		};
		assert.equal(usageOptionFor(edited), null);
		// everyday with frequent background work is no longer the everyday preset
		assert.equal(usageOptionFor({ ...defaultState(), background: 'frequent' }), null);
		// custom profile is never an option
		assert.equal(usageOptionFor({ ...defaultState(), profile: 'custom' }), null);
	});
});

/* -------------------------------------------------------------------------- */
/* 2 · Precision rules                                                        */
/* -------------------------------------------------------------------------- */

describe('A03 · whole-dollar formatting', () => {
	it('formatUsdWhole rounds to whole dollars with separators and keeps two significant figures over $1,000', () => {
		assert.equal(formatUsdWhole(2.35), '$2');
		assert.equal(formatUsdWhole(6.68), '$7');
		assert.equal(formatUsdWhole(62.09), '$62');
		assert.equal(formatUsdWhole(114.79), '$115');
		assert.equal(formatUsdWhole(999.4), '$999');
		assert.equal(formatUsdWhole(1262.83), '$1,300');
		assert.equal(formatUsdWhole(2399.71), '$2,400');
		assert.equal(formatUsdWhole(0), '$0');
	});

	it('formatUsdRangeWhole widens to floor/ceil when both endpoints render equal', () => {
		assert.equal(formatUsdRangeWhole(3.79, 11.36), '$4 – $11');
		assert.equal(formatUsdRangeWhole(1403.36, 4239.06), '$1,400 – $4,200');
		assert.equal(formatUsdRangeWhole(2.1, 2.77), '$2 – $3');
		assert.equal(formatUsdRangeWhole(4.3, 4.4), '$4 – $5');
	});

	it('wholeDollarParts allocates the rounded total across rows by largest remainder', () => {
		assert.deepEqual(wholeDollarParts([112.75, 0, 2.04, 0], 114.79), [113, 0, 2, 0]);
		assert.deepEqual(wholeDollarParts([0.31, 0, 2.04, 0], 2.35), [0, 0, 2, 0]);
		assert.deepEqual(wholeDollarParts([4.64, 0, 2.04, 0], 6.68), [5, 0, 2, 0]);
		assert.deepEqual(wholeDollarParts([11.63, 0, 2.04, 0], 13.67), [12, 0, 2, 0]);
		assert.deepEqual(wholeDollarParts([60.05, 0, 2.04, 0], 62.09), [60, 0, 2, 0]);
		// ties resolve in fixed order and the sum still equals the target
		const tied = wholeDollarParts([1.5, 1.5, 1.5], 5);
		assert.equal(tied.reduce((s, v) => s + v, 0), 5);
		assert.deepEqual(tied, [2, 2, 1]);
	});
});

/* -------------------------------------------------------------------------- */
/* 3 · Included breakdown and cost driver                                     */
/* -------------------------------------------------------------------------- */

describe('A03 · included breakdown reconciles with the engine', () => {
	it('the four exact rows sum to the total to the cent for every preset', () => {
		for (const option of USAGE_OPTIONS) {
			const { state, result } = computedFor(option.id);
			const rows = includedBreakdown(state, result);
			const sum = rows.reduce((a, row) => a + row.exact, 0);
			assert.ok(
				Math.abs(sum - result.cost_usd.total_monthly_expected) < 0.005,
				`${option.id}: ${sum} vs ${result.cost_usd.total_monthly_expected}`,
			);
		}
	});

	it('the four displayed rows sum to the displayed total', () => {
		for (const option of USAGE_OPTIONS) {
			const { state, result } = computedFor(option.id);
			const rows = includedBreakdown(state, result);
			const shown = rows.reduce((a, row) => a + row.whole, 0);
			assert.equal(shown, Math.round(result.cost_usd.total_monthly_expected), option.id);
		}
	});

	it('exposes the four default categories in order with their captions', () => {
		const { state, result } = computedFor('everyday');
		const rows = includedBreakdown(state, result);
		assert.deepEqual(
			rows.map((r) => r.label),
			['Model usage', 'Subscriptions', 'Hosting & electricity', 'Additional services'],
		);
		assert.deepEqual(
			rows.map((r) => r.whole),
			[5, 0, 2, 0],
		);
		assert.equal(rows[1].caption, 'none');
		assert.equal(rows[2].caption, 'electricity only');
		assert.equal(rows[3].caption, 'free tiers');
		const html = includedHTML(state, result);
		assert.match(html, /What’s included/);
		assert.match(html, /data-hc-included-row="model"[\s\S]*\$5/);
		assert.match(html, /data-hc-included-row="subscriptions"[\s\S]*none/);
		assert.match(html, /data-hc-included-row="hosting"[\s\S]*\$2/);
		assert.match(html, /data-hc-included-row="services"[\s\S]*free tiers/);
		assert.match(html, /Rounded to whole dollars\. Exact figures are under “See the numbers”\./);
	});

	it('a cloud VPS shows electricity included and $24 of hosting', () => {
		const state = decodeState('?hst=CFG-04');
		const { result } = computeResults(state);
		const rows = includedBreakdown(state, result);
		assert.equal(rows[2].whole, 24);
		assert.equal(rows[2].caption, 'electricity included');
	});

	it('a plan shows its name and the plan price as a subscriptions row', () => {
		const state = { ...defaultState(), subscription: { enabled: true, planId: 'openai-plus-plan', alreadyPaid: true, fallbackShare: 0, fallbackModel: null } };
		const { result } = computeResults(state);
		const rows = includedBreakdown(state, result);
		assert.equal(rows[1].whole, 20);
		assert.equal(rows[1].caption, 'ChatGPT Plus');
	});
});

describe('A03 · cost driver names the biggest part of the model bill', () => {
	const EXPECTED = {
		occasional: ['conversations', 89],
		everyday: ['conversations', 70],
		research: ['conversations', 37],
		autonomous: ['autonomous', 89],
		power: ['autonomous', 56],
		heavy: ['autonomous', 59],
	};

	for (const [id, [groupKey, share]] of Object.entries(EXPECTED)) {
		it(`${id} → ${groupKey} ${share}%`, () => {
			const { result } = computedFor(id);
			const driver = costDriver(result);
			assert.equal(driver.groupKey, groupKey);
			assert.equal(Math.round(driver.share * 100), share);
			assert.ok(costDriverSentence(result).includes(`${share}% of your estimated model bill.`));
		});
	}

	it('renders the grammar of the group', () => {
		assert.equal(
			costDriverSentence(computedFor('heavy').result),
			'Autonomous work is 59% of your estimated model bill.',
		);
		assert.equal(
			costDriverSentence(computedFor('everyday').result),
			'Conversations and everyday questions make up 70% of your estimated model bill.',
		);
	});

	it('returns null and the empty-state sentence when nothing is selected', () => {
		const state = {
			...defaultState(),
			profile: 'custom',
			activities: [{ workload_id: 'W01', band: null, units_per_month: 0, source: 'edit', edited: true }],
		};
		const { result } = computeResults(state);
		assert.equal(costDriver(result), null);
		assert.equal(costDriverSentence(result), 'No work selected yet. Add an activity under Customize my setup.');
	});
});

/* -------------------------------------------------------------------------- */
/* 4 · Live result: whole dollars, no cents in the primary surface            */
/* -------------------------------------------------------------------------- */

describe('A03 · the live result shows one whole-dollar total and a useful range', () => {
	it('default state renders $7 / month, $4 – $11 and the scenario context', () => {
		const { state, result } = computedFor('everyday');
		const html = resultLiveHTML(state, result);
		assert.match(html, /<span data-hc-total>\$7<\/span> <span class="hc-total-unit">\/ month<\/span>/);
		assert.match(html, /Estimated range <span data-hc-range>\$4 – \$11<\/span> a month/);
		assert.match(html, /Everyday personal assistant · DeepSeek V4\.1 Flash \(off-peak\) · Existing computer/);
		assert.match(html, /ESTIMATE/);
		assert.match(html, /Prices checked Dec 24, 2026/);
		assert.match(html, /<strong>CONDITIONAL<\/strong> — assumes a plan covers conversation work/);
	});

	it('no cents appear in the primary result for any preset', () => {
		for (const option of USAGE_OPTIONS) {
			const { state, result } = computedFor(option.id);
			const html = resultLiveHTML(state, result);
			const text = html.replace(/<[^>]+>/g, ' ');
			assert.doesNotMatch(text, /\$\d+\.\d/, `${option.id} shows cents: ${text.slice(0, 200)}`);
		}
	});

	it('a premium model keeps its scale ($2,400)', () => {
		const state = { ...applyUsageOption(defaultState(), 'heavy'), route: { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard', routeKey: 'gpt-6-2-sol' } };
		const computed = computeResults(state);
		const html = resultLiveHTML(state, computed.result);
		assert.match(html, /data-hc-total>\$2,400</);
		assert.match(html, /data-hc-range>\$1,400 – \$4,200</);
	});

	it('one of the six chips is checked for a chip route and none for a full-list route', () => {
		const chips = modelChipsHTML(defaultState());
		assert.equal((chips.match(/data-hc-field="route" checked/g) ?? []).length, 1);
		assert.match(chips, /data-hc-model-group="budget"/);
		assert.match(chips, /data-hc-model-group="premium"/);
		assert.match(chips, /Currently: DeepSeek V4\.1 Flash \(off-peak\)/);
		const custom = modelChipsHTML({ ...defaultState(), route: { provider: 'anthropic', model: 'claude-haiku-5-5', regime: 'standard', routeKey: 'claude-haiku-5-5' } });
		assert.equal((custom.match(/data-hc-field="route" checked/g) ?? []).length, 0);
		assert.match(custom, /Currently: Claude Haiku 5\.5/);
		assert.equal(MODEL_CHIPS.length, 7);
	});

	it('usage tiles render six radios with one checked', () => {
		const html = usageTilesHTML(defaultState());
		assert.equal((html.match(/data-hc-field="usage"/g) ?? []).length, 6);
		assert.equal((html.match(/data-hc-field="usage" checked/g) ?? []).length, 1);
		assert.match(html, /id="hc-usage-everyday"[^>]*checked/);
	});

	it('hosting tiles are two radios whose assumption lines come from the data', () => {
		const { state, result } = computedFor('everyday');
		const html = hostingTilesHTML(state, result);
		assert.equal((html.match(/data-hc-field="hosting-quick"/g) ?? []).length, 2);
		assert.match(html, /About \$2\/month of electricity\./);
		assert.match(html, /2 vCPU \/ 4 GB, \$24\/month, electricity included\./);
		assert.match(html, /value="CFG-02" data-hc-field="hosting-quick" checked/);
	});
});

/* -------------------------------------------------------------------------- */
/* 5 · Measured spending                                                      */
/* -------------------------------------------------------------------------- */

describe('A03 · measured spending comes from the dataset ledgers', () => {
	const spending = measuredSpending();

	it('reproduces the addendum figures: about $49 (90 days) and $131 (December run rate)', () => {
		assert.equal(spending.ninetyDay, 49);
		assert.equal(spending.decemberRunRate, 131);
		assert.equal(spending.ninetyDayDisplay, 'About $49');
		assert.equal(spending.decemberDisplay, '$131');
	});

	it('carries the raw ledger totals and token count', () => {
		assert.ok(Math.abs(spending.ninetyDayTotal - 146.16) < 0.01);
		assert.ok(Math.abs(spending.decemberTotal - 100.83) < 0.01);
		assert.equal(spending.ninetyDayTotalDisplay, '$146.16');
		assert.equal(spending.tokensLabel, '15.1B');
	});
});

/* -------------------------------------------------------------------------- */
/* 6 · Built page structure                                                   */
/* -------------------------------------------------------------------------- */

const builtPath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(builtPath);
const html = built ? readFileSync(builtPath, 'utf8') : '';
const pageSource = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');

describe('A03 · source structure', () => {
	it('`Who runs the model?` is gone and the primary section order is answer → estimator → compare → customize', () => {
		assert.ok(!pageSource.includes('Who runs the model?'), 'ambiguous label removed');
		const answer = pageSource.indexOf('id="the-answer"');
		const setup = pageSource.indexOf('id="build-your-setup"');
		const compare = pageSource.indexOf('id="compare"');
		const customize = pageSource.indexOf('id="customize"');
		assert.ok(answer > 0 && answer < setup && setup < compare && compare < customize);
	});

	it('the result panel keeps the persistent live node and detail region', () => {
		assert.match(pageSource, /<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true" set:html=\{resultsLiveHTML\(state, result\)\}>/);
		assert.match(pageSource, /<div data-hc-results-detail set:html=\{resultsDetailHTML\(state, result\)\}><\/div>/);
	});

	it('mobile has no sticky interface; sticky is only inside the desktop estimator grid', () => {
		assert.match(css, /@media \(min-width: 1100px\) \{[\s\S]{0,300}?position: sticky;[\s\S]{0,80}?top: 76px/);
		const stickyCount = (css.match(/position:\s*sticky/g) ?? []).length;
		assert.equal(stickyCount, 1, 'exactly one sticky rule, inside the desktop grid');
	});

	it('the hero reuses the shared tool intro band and the primary controls are 44px targets', () => {
		// Hero refinement: the calculator imports and uses the same shared
		// tool-intro band as DeepSeek Usage Windows, with the original lobster art.
		const sharedCss = readFileSync(new URL('../src/styles/tool-intro.css', import.meta.url), 'utf8');
		assert.match(pageSource, /import '\.\.\/\.\.\/styles\/tool-intro\.css';/);
		assert.match(pageSource, /<div class="tool-intro-band hc-hero-band" id="the-answer"/);
		assert.match(pageSource, /class="tool-masthead-img"/);
		assert.match(sharedCss, /\.tool-intro-band \{[\s\S]{0,120}?background: var\(--color-bg-secondary\);[\s\S]{0,80}?border-bottom: 1px solid var\(--color-text\);/);
		assert.match(sharedCss, /\.tool-intro-band \.tool-masthead-img \{\s*\n\s*display: block;\s*\n\s*width: 100%;\s*\n\s*height: auto;/);
		assert.match(sharedCss, /@media \(min-width: 761px\) \{[\s\S]{0,180}?\.tool-intro-band \.tool-masthead-img \{[\s\S]{0,120}?max-height: var\(--tool-intro-art-max, 58vh\);/);
		assert.match(css, /\.hc-hero-band \{[\s\S]{0,260}?--tool-intro-title-size: clamp\(2\.35rem, 4\.6vw, 4rem\);/);
		for (const selector of ['.hc-tile {', '.hc-model-chip {']) {
			const block = css.slice(css.indexOf(selector));
			assert.match(block.slice(0, block.indexOf('}')), /min-height:\s*(44|52)px/, `${selector} needs a 44px target`);
		}
		assert.ok(css.includes('.hc-tile:has(input:focus-visible)'));
		assert.ok(css.includes('.hc-model-chip:has(input:focus-visible)'));
	});
});

describe('A03 · built page: answer in the first screen, three controls, live default result', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
	const noScript = html.replace(/<script[\s\S]*?<\/script>/gi, '');
	const text = noScript
		.replace(/<(style|noscript)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/g, ' ')
		.replace(/\s+/g, ' ');
	const estimator = noScript.slice(noScript.indexOf('id="build-your-setup"'), noScript.indexOf('id="compare"'));
	const estimatorControls = estimator.slice(0, estimator.indexOf('id="your-monthly-cost"'));

	it('the editorial lead carries the visible story, setup, measured average and qualification', () => {
		assert.ok(noScript.includes('id="the-answer"'));
		const start = noScript.indexOf('id="the-answer"');
		const end = noScript.indexOf('id="build-your-setup"');
		const answerText = noScript.slice(start, end).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
		for (const phrase of [
			'How much does it cost to run OpenClaw or Hermes?',
			'Using DeepSeek, you can run OpenClaw or Hermes for roughly',
			'$6–$200 a month',
			'depending on your workload. Heavy agent workloads on premium APIs can cost thousands.',
			'When I started using AI agents, I was worried about runaway API bills.',
			'From what I’ve seen, many OpenClaw and Hermes power users have converged on a similar setup',
			'for high-volume agent work, a $20/month ChatGPT Plus subscription',
			'models through Codex, and other models when specific tasks warrant them.',
			'That’s roughly how I run my agents today.',
			'My API costs averaged $49/month over 90 days, excluding subscriptions and hosting.',
			'Try my setup',
			'Why this setup works',
			'A long autonomous agent sprint can make thousands of model calls.',
			'DeepSeek is capable enough for most of my agent’s work',
			'could turn an affordable hobby into something that costs as much as rent.',
			'Use the calculator to explore what different configurations might cost for your own workload.',
			'total operating cost at list prices, plan + electricity included',
		]) {
			assert.ok(answerText.includes(phrase), `lead/details state: ${phrase}`);
		}
		assert.ok(start < noScript.indexOf('id="build-your-setup"'), 'answer precedes the estimator');
		assert.ok(!answerText.includes('$131'), 'run-rate detail lives below the calculator');
	});

	it('the primary estimator has exactly three fieldsets, 15 radios, and no select, switch or submit button', () => {
		assert.equal((estimatorControls.match(/<fieldset\b/g) ?? []).length, 3);
		assert.equal((estimatorControls.match(/<legend\b/g) ?? []).length, 3);
		assert.equal((estimatorControls.match(/type="radio"/g) ?? []).length, 15);
		assert.equal((estimatorControls.match(/<select\b/g) ?? []).length, 0);
		assert.equal((estimatorControls.match(/role="switch"/g) ?? []).length, 0);
		assert.equal((estimatorControls.match(/type="submit"/g) ?? []).length, 0);
		assert.match(estimatorControls, /data-hc-usage/);
		assert.match(estimatorControls, /data-hc-model/);
		assert.match(estimatorControls, /data-hc-hosting-quick/);
	});

	it('the harness decision is no longer a required configuration step', () => {
		for (const needle of ['Which harness do you run?', 'data-hc-harness']) {
			assert.ok(!estimatorControls.includes(needle), `primary estimator has no harness control (${needle})`);
		}
		assert.ok(noScript.includes('id="customize"'), 'the harness question survives under Customize');
		assert.match(noScript, /<h1[^>]*>How much does it cost to run OpenClaw or Hermes\?<\/h1>/, 'headline names both harnesses');
	});

	it('the default state ships a whole-dollar result, the included rows and the cost driver without JS', () => {
		const resultBlock = estimator.slice(estimator.indexOf('id="your-monthly-cost"'));
		assert.match(resultBlock, /<span data-hc-total>\$7<\/span>/);
		assert.match(resultBlock, /data-hc-range>\$4 – \$11</);
		assert.equal((resultBlock.match(/data-hc-included-row=/g) ?? []).length, 4);
		assert.ok(resultBlock.includes('Conversations and everyday questions make up 70% of your estimated model bill.'));
		assert.ok(!/data-hc-total>\$\d+\.\d/.test(resultBlock), 'no cents in the primary total');
	});

	it('the primary area contains no token, session or decimal-frequency language', () => {
		assert.ok(!estimatorControls.includes('tokens'));
		assert.ok(!estimatorControls.includes('sessions'));
		assert.doesNotMatch(estimatorControls, /\d+\.\d+ a month/);
	});
});
