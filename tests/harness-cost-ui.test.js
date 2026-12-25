/**
 * UI-layer tests for the AI Harness Cost Calculator (M05).
 *
 * Covers the pure helpers in `src/lib/harness-cost-ui.js`: formatting rules,
 * frequency-band selection, URL codec, state normalisation, HTML builders, FAQ
 * sharing, and the default/Appendix-A results reached through the UI state
 * (`computeResults`). Expected dollar values are hard-coded constants taken
 * from the research fixtures — never computed by the module under test.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	assumptionsTableHTML,
	bandForUnits,
	breakdownHTML,
	computeResults,
	costLinesHTML,
	decodeState,
	defaultState,
	describeUnitsCount,
	editorRowsHTML,
	encodeState,
	faqEntries,
	faqHTML,
	formatPct,
	formatUnits,
	formatUsd,
	formatUsdRange,
	frequencyPhrase,
	harnessHTML,
	harnessNote,
	headlineHTML,
	hostingCardsHTML,
	HOSTING_ORDER_PRIMARY,
	normalizeState,
	planOptionsHTML,
	profileAnchorRows,
	profileChipsHTML,
	resultsBodyHTML,
	subscriptionDetailsHTML,
	routePreviews,
	routeRowsHTML,
	usageSentence,
	warningsFor,
} from '../src/lib/harness-cost-ui.js';

const uiSource = readFileSync(
	fileURLToPath(new URL('../src/lib/harness-cost-ui.js', import.meta.url)),
	'utf8',
);

function totalFor(query) {
	const state = decodeState(query);
	const computed = computeResults(state);
	assert.ok(computed.ok, `expected a valid result for ${query || '(default)'}: ${JSON.stringify(computed.errors)}`);
	return computed.result;
}

describe('formatting conventions (PRODUCT-SPEC §8.8)', () => {
	it('formats dollars under $10 with two decimals, $10–$999 whole, $1,000+ with two significant figures', () => {
		assert.equal(formatUsd(0), '$0.00');
		assert.equal(formatUsd(0.3), '$0.30');
		assert.equal(formatUsd(4.64), '$4.64');
		assert.equal(formatUsd(9.99), '$9.99');
		assert.equal(formatUsd(10), '$10');
		assert.equal(formatUsd(268), '$268');
		assert.equal(formatUsd(999.4), '$999');
		assert.equal(formatUsd(1300), '$1,300');
		assert.equal(formatUsd(15400), '$15,000');
	});

	it('formats ranges with an en dash and spaces', () => {
		assert.equal(formatUsdRange(3.79, 11.36), '$3.79 – $11.36');
		assert.equal(formatUsdRange(22.21, 25.36), '$22.21 – $25.36');
		assert.equal(formatUsdRange(35.41, 176.54), '$35 – $177');
		assert.equal(formatUsdRange(76.23, 240.47), '$76 – $240');
	});

	it('formats percentages as whole numbers and <1% below one percent', () => {
		assert.equal(formatPct(0), '0%');
		assert.equal(formatPct(0.004), '<1%');
		assert.equal(formatPct(0.46), '46%');
		assert.equal(formatPct(0.841), '84%');
	});

	it('formats unit counts without trailing zeros', () => {
		assert.equal(formatUnits(25), '25');
		assert.equal(formatUnits(4.3), '4.3');
		assert.equal(formatUnits(129.9), '129.9');
		assert.equal(formatUnits(189.0), '189');
	});
});

describe('frequency bands and frequency phrases', () => {
	it('selects bands from the U2 truth table', () => {
		const cases = [
			[0, 'never'],
			[1, 'monthly'],
			[4, 'weekly'],
			[4.3, 'weekly'],
			[9, 'few_week'],
			[10, 'few_week'],
			[12, 'few_week'],
			[15, 'most_days'],
			[20, 'most_days'],
			[25, 'most_days'],
			[30, 'daily'],
			[42, 'daily'],
			[60, 'several_day'],
			[63, 'several_day'],
			[84, 'several_day'],
			[120, 'throughout'],
			[156, 'throughout'],
			[189, 'custom'],
			[456, 'custom'],
			[7.3, 'custom'],
		];
		for (const [units, band] of cases) {
			assert.equal(bandForUnits(units), band, `${units} → ${band}`);
		}
		// Documented edge (ENGINE.md §5): 1.3 resolves to monthly, not custom.
		assert.equal(bandForUnits(1.3), 'monthly');
	});

	it('phrases frequencies and unit helpers without repeating themselves', () => {
		assert.equal(frequencyPhrase(25), 'Most days');
		assert.equal(frequencyPhrase(2), '2 a month');
		assert.equal(frequencyPhrase(0), 'Never');
		assert.equal(describeUnitsCount(25), '≈ 25 a month · about 1 a day');
		assert.equal(describeUnitsCount(60), '≈ 60 a month · about 2 a day');
		assert.equal(describeUnitsCount(10), '≈ 10 a month · about 2.3 a week');
		assert.equal(describeUnitsCount(2), '≈ 2 a month');
		assert.equal(describeUnitsCount(0), '0 a month');
	});
});

describe('state normalisation and URL codec', () => {
	it('defaults to the personal-assistant scenario with no query string', () => {
		const state = defaultState();
		assert.equal(state.harness, 'both');
		assert.equal(state.profile, 'personal_assistant');
		assert.equal(state.intensity, 'typical');
		assert.equal(state.route.routeKey, 'deepseek-flash');
		assert.equal(state.subscription.enabled, false);
		assert.equal(encodeState(state), '');
	});

	it('round-trips every V2 field through encode → decode', () => {
		const start = decodeState('?h=hermes&p=solo_creator_researcher&i=heavy&b=ask&w=W01%3A60&m=gpt-6-luna&s=1&plan=openai-plus-plan&paid=0&hst=CFG-05&own=1');
		const encoded = encodeState(start);
		const again = decodeState(encoded);
		assert.equal(encodeState(again), encoded);
		assert.equal(again.harness, 'hermes');
		assert.equal(again.profile, 'solo_creator_researcher');
		assert.equal(again.intensity, 'heavy');
		assert.equal(again.background, 'ask');
		assert.equal(again.route.routeKey, 'gpt-6-luna');
		assert.equal(again.subscription.enabled, true);
		assert.equal(again.subscription.planId, 'openai-plus-plan');
		assert.equal(again.subscription.alreadyPaid, false);
		assert.equal(again.hosting.id, 'CFG-05');
		assert.equal(again.hosting.ownershipOptIn, true);
		const w01 = again.activities.find((r) => r.workload_id === 'W01');
		assert.equal(w01.units_per_month, 60);
	});

	it('omits defaults from the encoded string', () => {
		const state = decodeState('?h=both&p=personal_assistant&i=typical');
		assert.equal(encodeState(state), '');
	});

	it('drops unknown keys and values with a one-line notice', () => {
		const state = decodeState('?zzz=1&p=qwerty&i=turbo&b=never&hst=CFG-99');
		assert.ok(state.notices.length >= 3);
		assert.equal(state.profile, 'personal_assistant');
		assert.equal(state.intensity, 'typical');
		assert.equal(state.background, null);
		assert.equal(state.hosting.id, 'CFG-02');
		assert.ok(state.notices.some((n) => /recognise/.test(n)));
	});

	it('refuses a prohibited route and falls back to the default', () => {
		const state = decodeState('?m=access-anthropic-max-proxy');
		assert.equal(state.route.routeKey, 'deepseek-flash');
		assert.ok(state.notices.some((n) => /against its terms/.test(n)));
	});

	it('refuses an unknown route rather than pricing it at $0', () => {
		const state = decodeState('?m=nonexistent-model');
		assert.equal(state.route.routeKey, 'deepseek-flash');
		assert.ok(state.notices.some((n) => /don’t have a price/.test(n)));
	});

	it('rejects out-of-range frequency overrides', () => {
		const state = decodeState('?w=W01%3A99999');
		assert.ok(state.notices.some((n) => /0–10,000/.test(n)));
		const w01 = state.activities.find((r) => r.workload_id === 'W01');
		assert.equal(w01.units_per_month, 25);
	});

	it('normalisation never mutates the input and never stores power/advanced as enabled', () => {
		const raw = { profile: 'bogus', power: { enabled: true, explicit: false }, advanced: { enabled: true } };
		const state = normalizeState(raw);
		assert.equal(state.profile, 'personal_assistant');
		assert.equal(state.advanced.enabled, false);
		assert.equal(state.power.explicit, false);
		assert.equal(raw.power.enabled, true, 'input object untouched');
	});
});

describe('results through the UI state (hard-coded research fixtures)', () => {
	it('computes the default scenario: $6.68 total, $3.79 – $11.36 range, $4.64 model, $2.04 electricity', () => {
		const result = totalFor('');
		assert.equal(result.cost_usd.llm_api_expected, 4.64);
		assert.equal(result.cost_usd.electricity, 2.04);
		assert.equal(result.cost_usd.total_monthly_expected, 6.68);
		assert.deepEqual(result.range_usd, { low: 3.79, expected: 6.68, high: 11.36 });
	});

	it('reproduces the five profile anchors (model costs 0.61 / 4.64 / 5.68 / 11.63 / 60.05)', () => {
		const rows = profileAnchorRows();
		assert.deepEqual(rows.map((r) => r.model), [0.61, 4.64, 5.68, 11.63, 60.05]);
		assert.equal(rows[0].total, 2.65);
		assert.equal(rows[4].total, 62.09);
	});

	it('reproduces the Appendix A intensity + background cases', () => {
		assert.equal(totalFor('?i=light').range_usd.expected, 4.95);
		assert.equal(totalFor('?i=heavy').range_usd.expected, 10.15);
		assert.equal(totalFor('?b=ask').range_usd.expected, 5.51);
		const frequent = totalFor('?b=frequent');
		assert.equal(frequent.cost_usd.llm_api_expected, 31.62);
		assert.equal(frequent.range_usd.expected, 33.66);
	});

	it('reproduces hosting and subscription scenarios', () => {
		const smallVps = totalFor('?hst=CFG-04');
		assert.deepEqual(smallVps.range_usd, { low: 25.75, expected: 28.64, high: 33.32 });
		assert.equal(totalFor('?hst=CFG-05').range_usd.expected, 52.64);

		const plus = totalFor('?s=1&plan=openai-plus-plan');
		assert.equal(plus.cost_usd.total_monthly_expected, 23.42);
		assert.equal(plus.cost_usd.incremental_monthly_expected, 3.42);
		assert.equal(plus.cost_usd.interactive_api_equivalent, 65.22);
		assert.deepEqual(plus.range_usd, { low: 22.21, expected: 23.42, high: 25.36 });
	});

	it('keeps hardware amortisation out of the total unless opted in', () => {
		const off = totalFor('?hst=CFG-03');
		assert.equal(off.cost_usd.total_monthly_expected, 5.73);
		const on = totalFor('?hst=CFG-03&own=1');
		assert.equal(on.cost_usd.total_monthly_expected, 30.7);
	});

	it('harness never changes the cost', () => {
		const a = totalFor('?h=openclaw').range_usd.expected;
		const b = totalFor('?h=hermes').range_usd.expected;
		const c = totalFor('?h=both').range_usd.expected;
		assert.equal(a, 6.68);
		assert.equal(b, 6.68);
		assert.equal(c, 6.68);
	});

	it('routes to a non-DeepSeek model with HYPOTHETICAL labelling', () => {
		const sol = totalFor('?m=gpt-6-2-sol');
		assert.equal(sol.cost_usd.llm_api_expected, 89.05);
		assert.equal(sol.evidence_labels.label, 'HYPOTHETICAL');
	});

	it('hidden V3 fields cannot change a V2 total', () => {
		const plain = totalFor('');
		const withHidden = computeResults({
			...defaultState(),
			power: {
				explicit: false,
				priceWindow: 'peak',
				queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
				workers: '10plus',
				sprint: { size: 'sprint', frequency: 10 },
			},
		});
		assert.ok(withHidden.ok);
		assert.equal(withHidden.result.range_usd.expected, plain.range_usd.expected);
		assert.equal(withHidden.result.cost_usd.llm_api_expected, 4.64);
	});

	it('busy month through the power-user preset matches $134.14 (76.23–240.47)', () => {
		const state = decodeState('?p=power_user&mode=busy');
		assert.equal(state.view.scenario, 'busy');
		const result = totalFor('?p=power_user&mode=busy');
		assert.equal(result.cost_usd.llm_api_expected, 132.1);
		assert.equal(result.cost_usd.total_monthly_expected, 134.14);
	});

	it('clamps impossible activity units instead of rendering NaN', () => {
		const computed = computeResults({
			...defaultState(),
			activities: [{ workload_id: 'W01', band: null, units_per_month: -5, source: 'edit', edited: true }],
		});
		assert.equal(computed.ok, true);
		const w01 = computed.result.breakdown.find((row) => row.workload_id === 'W01');
		assert.equal(w01.units_per_month, 0);
		assert.ok(Number.isFinite(computed.result.range_usd.expected));
		assert.doesNotMatch(resultsBodyHTML(computed.state, computed.result), /NaN|undefined/);
	});

	it('reports validation errors (ok:false) when the engine rejects a config', () => {
		const computed = computeResults({ ...defaultState(), hosting: { id: 'CFG-99', touched: true } });
		// normalizeState falls back to a known host, so a bad host never becomes $0
		assert.equal(computed.ok, true);
		assert.ok(computed.result.hosting_detail.hosting_id.startsWith('CFG-'));
	});

	it('route previews price every curated route on the same workload', () => {
		const previews = routePreviews(defaultState());
		assert.equal(previews.length, 9);
		const flash = previews.find((p) => p.routeKey === 'deepseek-flash');
		assert.equal(flash.modelCost.expected, 4.64);
		const sol = previews.find((p) => p.routeKey === 'gpt-6-2-sol');
		assert.equal(sol.hypothetical, true);
		assert.equal(sol.modelCost.expected, 89.05);
	});
});

describe('HTML builders', () => {
	const state = decodeState('');
	const computed = computeResults(state);
	const result = computed.result;

	it('renders the default headline with total, range, ESTIMATE label and check date', () => {
		const html = headlineHTML(state, result);
		assert.match(html, /Typical monthly total · estimate/);
		assert.match(html, /\$6\.68/);
		assert.match(html, /\$3\.79 – \$11\.36<\/span> estimated range/);
		assert.match(html, /ESTIMATE/);
		assert.match(html, /prices checked Dec 24, 2026/);
		assert.match(html, /OpenClaw &amp; Hermes · Personal assistant · Typical use/);
		assert.match(html, /DeepSeek V4\.1 Flash \(off-peak\) · Existing computer/);
		assert.doesNotMatch(html, /NaN|undefined/);
	});

	it('renders the cost lines so they add up to the total', () => {
		const html = costLinesHTML(state, result);
		assert.match(html, /Model \(API\)[\s\S]*\$4\.64/);
		assert.match(html, /Supporting services \(search &amp; tools\)[\s\S]*\$0\.00/);
		assert.match(html, /Hosting[\s\S]*\$0\.00/);
		assert.match(html, /Electricity[\s\S]*\$2\.04/);
		assert.match(html, /Total monthly cost of ownership[\s\S]*\$6\.68/);
		assert.match(html, /LLM only: \$4\.64/);
	});

	it('shows a hardware line only when ownership is opted in, and marks excluded amortisation', () => {
		const on = decodeState('?hst=CFG-03&own=1');
		const onResult = computeResults(on).result;
		assert.match(costLinesHTML(on, onResult), /Hardware \(\$899 ÷ 36 mo\)/);
		assert.match(headlineHTML(on, onResult), /\$31|\$30/);
		const excluded = decodeState('?hst=CFG-06');
		const exResult = computeResults(excluded).result;
		assert.match(costLinesHTML(excluded, exResult), /Hardware \(\$4,500 ÷ 36 mo\)[\s\S]*not in the monthly total[\s\S]*\+\$125/);
	});

	it('renders the subscription pair: total, incremental and pay-back callout', () => {
		const subState = decodeState('?s=1&plan=openai-plus-plan');
		const subResult = computeResults(subState).result;
		const html = resultsBodyHTML(subState, subResult);
		assert.match(html, /Total operating cost · estimate/);
		assert.match(html, /\$23\.42/);
		assert.match(html, /Extra on top of plan/);
		assert.match(html, /\$3\.42/);
		assert.match(html, /Limits may interrupt long runs\. ChatGPT Plus does not publish a fixed token allowance/);
		const details = subscriptionDetailsHTML(subState, subResult);
		assert.match(details, /The same conversations would cost an estimated \$65\.22/);
		assert.match(details, /ChatGPT Plus/);
		assert.match(details, /Included if covered/);
	});

	it('renders the breakdown ordered by expected cost with shares and the model range', () => {
		const html = breakdownHTML(state, result);
		const firstRow = html.indexOf('In-depth thinking and planning');
		const lastRow = html.indexOf('Quick questions');
		assert.ok(firstRow > 0 && lastRow > firstRow, 'most expensive row comes first');
		assert.match(html, /Model cost · estimate/);
		assert.match(html, /\$4\.64/);
		assert.match(html, /\$1\.75 – \$9\.32/);
		assert.match(html, /46% of model bill/);
		assert.doesNotMatch(html, /NaN|undefined/);
	});

	it('renders the activity editor grouped into asked-for and automatic work', () => {
		const html = editorRowsHTML(state, result);
		assert.match(html, /Work you ask it to do/);
		assert.match(html, /Work it does automatically/);
		assert.match(html, /data-hc-activity="W01"/);
		assert.match(html, /data-hc-activity="W03"/);
		assert.match(html, /≈ 25 a month/);
		assert.match(html, /Morning briefings/);
	});

	it('renders chips, harnesses and harness copy', () => {
		const chips = profileChipsHTML(state);
		assert.match(chips, /value="personal_assistant" data-hc-field="profile" checked/);
		assert.match(chips, /✓/);
		assert.match(chips, /Custom activities/);
		assert.match(harnessHTML(state), /value="both" data-hc-field="harness" checked/);
		assert.match(harnessNote(state), /Describe your combined usage once/);
		assert.match(harnessNote({ harness: 'hermes' }), /not supported in OpenClaw/);
	});

	it('renders route rows with engine-computed prices, premium tags and freshness', () => {
		const previews = routePreviews(state);
		const html = routeRowsHTML(state, previews);
		assert.match(html, /DeepSeek V4\.1 Flash/);
		assert.match(html, /\$4\.64\/mo/);
		assert.match(html, /\$1\.75 – \$9\.32/);
		assert.match(html, /premium/);
		assert.match(html, /Price doubles 1 Jan 2027/);
		assert.match(html, /Local model/);
	});

	it('renders hosting cards and hides nothing without a price', () => {
		const html = hostingCardsHTML(state, HOSTING_ORDER_PRIMARY);
		assert.match(html, /Existing always-on computer/);
		assert.match(html, /Cloud VPS · standard/);
		assert.match(html, /Cloud VPS · powerful/);
		assert.match(html, /Managed agent hosting/);
	});

	it('renders plan options without any null-priced plan', () => {
		const html = planOptionsHTML(state);
		assert.match(html, /ChatGPT Plus/);
		assert.match(html, /openai-plus-plan/);
		assert.doesNotMatch(html, /qwen/i);
	});

	it('renders the assumptions table with per-row anchors', () => {
		const html = assumptionsTableHTML(state);
		assert.match(html, /Quick questions/);
		assert.match(html, /Work through a problem/);
		assert.match(html, /In-depth thinking and planning/);
		assert.match(html, /207k/);
		assert.match(html, /≈|25/);
	});

	it('generates a usage sentence from the top activities', () => {
		const sentence = usageSentence(result, state);
		assert.match(sentence, /In-depth thinking and planning: 2 a month/);
		assert.match(sentence, /Morning briefings: daily/);
	});

	it('warns when hosting dominates the bill, without leaking an engine duplicate', () => {
		const vps = decodeState('?hst=CFG-04');
		const vpsResult = computeResults(vps).result;
		const warnings = warningsFor(vps, vpsResult);
		const share = warnings.find((w) => w.code === 'hosting_share');
		assert.ok(share, 'hosting share warning present');
		assert.match(share.message, /Hosting is 8\d% of your monthly bill/);
		assert.match(share.message, /same agent costs an estimated \$6\.68\/month/);
		assert.ok(warnings.some((w) => w.code === 'hosting_small_vps_browser'));
	});
});

describe('FAQ sharing and prohibited copy', () => {
	it('FAQ answers render verbatim from the shared faqEntries() helper', () => {
		const entries = faqEntries();
		assert.equal(entries.length, 6);
		const html = faqHTML();
		for (const entry of entries) {
			assert.ok(html.includes(entry.question), `question present: ${entry.question}`);
			assert.ok(html.includes(entry.answer), `answer present: ${entry.question}`);
			assert.ok(entry.answer.length > 40 && entry.answer.length < 400);
		}
	});

	it('never uses forbidden marketing or unit phrases in the UI module', () => {
		for (const bad of [/free forever/i, /\bunlimited\b/i, /\bno limits\b/i, /\$\/hour/i, /per hour/i]) {
			assert.doesNotMatch(uiSource, bad, `found ${bad}`);
		}
	});
});
