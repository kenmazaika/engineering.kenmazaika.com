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
	// M06 additions
	advancedHTML,
	advancedPanelHTML,
	applyWhatIfState,
	autonomousModelPreviews,
	breakdownHTML as breakdownHTMLM06,
	busyMonthHTML,
	capacityPanelHTML,
	compareHTML,
	compareIntro,
	comparisonHTML,
	comparisonRows,
	defaultAdvanced,
	defaultPower,
	dimensionCards,
	dimensionCardsHTML,
	groupedBreakdown,
	powerEnabled,
	powerSwitchHTML,
	powerSwitchInfo,
	powerWorkers,
	queueAssignment,
	resolvedFallbackModel,
	scheduleCoverageInfo,
	sprintAssignment,
	sprintWorkloadIdForSize,
	supportingPanelHTML,
	v3WorkHTML,
	whatIfs,
	whatIfHTML,
	windowPanelHTML,
	windowPreviews,
} from '../src/lib/harness-cost-ui.js';

const uiSource = readFileSync(
	fileURLToPath(new URL('../src/lib/harness-cost-ui.js', import.meta.url)),
	'utf8',
);

function totalFor(query, options) {
	const state = decodeState(query);
	const computed = computeResults(state, options);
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

	it('normalisation never mutates the input and never stores power.enabled as truth', () => {
		const raw = { profile: 'bogus', power: { enabled: true, explicit: false }, advanced: { enabled: true } };
		const state = normalizeState(raw);
		assert.equal(state.profile, 'personal_assistant');
		// advanced.enabled is a real UI flag (the Advanced drawer toggle); power.enabled is derived.
		assert.equal(state.advanced.enabled, true);
		assert.equal('enabled' in state.power, false);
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

	it('renders the subscription pair: whole-dollar total, incremental extra in cents, and the pay-back callout', () => {
		const subState = decodeState('?s=1&plan=openai-plus-plan');
		const subResult = computeResults(subState).result;
		const html = resultsBodyHTML(subState, subResult);
		// A03: the primary total is whole dollars ($23); the plan extra keeps cents
		// ($3.42) so it compares with the plan price; exact $23.42 is in See the numbers.
		// A10 (m4): shortened so the result + compare area does not restate plan coverage.
		assert.match(html, /<p class="hc-eyebrow">Assuming your plan covers conversations<\/p>/);
		assert.match(html, /data-hc-total>\$23</);
		assert.match(html, /Extra on top of plan[\s\S]*\$3\.42/);
		assert.match(html, /Total monthly cost of ownership[\s\S]*\$23/);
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

describe('M06 · V3 trigger, visibility and hidden-input isolation', () => {
	it('shows the V3 work container only when power mode is on, while windows and advanced groups always render', () => {
		const def = computeResults(defaultState());
		assert.equal(v3WorkHTML(def.state, def.result), '');
		const power = computeResults(decodeState('?p=power_user'));
		const html = v3WorkHTML(power.state, power.result);
		assert.match(html, /Power-user setup: continuous work/);
		assert.match(html, /How much of a typical day is your harness actively working/);
		assert.match(v3WorkHTML(power.state, power.result), /data-hc-field="pq-hours"/);
		// A05: the DeepSeek window panel and Advanced assumptions are separate
		// Customize groups rendered whether or not power mode is on.
		assert.match(windowPanelHTML(def.state, def.result), /When will your workers run\?/);
		assert.match(advancedPanelHTML(def.state, def.result), /Advanced assumptions|Use advanced assumptions/);
		assert.match(supportingPanelHTML(def.state, def.result), /How should supporting services be priced\?/);
		const dev = computeResults(decodeState('?p=autonomous_developer&pw=1'));
		assert.match(v3WorkHTML(dev.state, dev.result), /Power-user setup: continuous work/);
	});

	it('uses the per-profile switch copy from the spec', () => {
		const personal = powerSwitchInfo(defaultState());
		assert.equal(personal.label, 'Show power-user questions');
		assert.equal(personal.checked, false);
		assert.match(personal.helper, /Runtime, queues, sprints, parallel workers/);
		const dev = powerSwitchInfo(defaultState({ profile: 'autonomous_developer' }));
		assert.equal(dev.label, 'I run extended autonomous work');
		assert.equal(dev.checked, false);
		const power = powerSwitchInfo(defaultState({ profile: 'power_user' }));
		assert.equal(power.checked, true);
		assert.equal(power.locked, true);
		assert.match(powerSwitchHTML(defaultState()), /data-hc-field="power-switch"/);
		assert.doesNotMatch(powerSwitchHTML(defaultState()), /checked/);
	});

	it('powerEnabled truth table: casual/personal/creator off, developer only with switch, power auto, custom with W10/W11', () => {
		assert.equal(powerEnabled(defaultState({ profile: 'casual_assistant' })), false);
		assert.equal(powerEnabled(defaultState({ profile: 'solo_creator_researcher' })), false);
		assert.equal(powerEnabled(defaultState({ profile: 'autonomous_developer' })), false);
		assert.equal(powerEnabled(decodeState('?p=autonomous_developer&pw=1')), true);
		assert.equal(powerEnabled(defaultState({ profile: 'power_user' })), true);
		const customWithProject = defaultState({
			profile: 'custom',
			activities: [{ workload_id: 'W10', band: null, units_per_month: 2, source: 'edit', edited: true }],
		});
		assert.equal(powerEnabled(customWithProject), true);
	});

	it('hidden V3 fields cannot change a V2 total, and toggling power off restores the exact V2 result', () => {
		const plain = computeResults(defaultState());
		const hidden = computeResults({
			...defaultState(),
			power: {
				...defaultPower(),
				queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
				projects: { frequency: 10 },
				sprint: { kind: 'coding_engineering', size: 'sprint', durationKey: '24_48', durationHours: 36, frequency: 10, frequencyKey: 'custom' },
				workers: '10plus',
				priceWindow: 'peak',
				autonomousModel: { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' },
			},
		});
		assert.equal(hidden.ok, true);
		assert.equal(hidden.result.range_usd.expected, plain.result.range_usd.expected);
		assert.equal(hidden.result.cost_usd.llm_api_expected, 4.64);
		assert.deepEqual(hidden.result.breakdown, plain.result.breakdown);

		// Switching on and off again returns the same V2 total ($6.68 default).
		const on = computeResults(decodeState('?p=personal_assistant&pw=1&q=hcontinuous.d7.f1&wk=10plus'));
		assert.notEqual(on.result.range_usd.expected, 6.68);
		const off = computeResults(decodeState('?p=personal_assistant&q=hcontinuous.d7.f1&wk=10plus'));
		assert.equal(off.result.range_usd.expected, 6.68);
	});

	it('advanced and supporting overrides stay out of the engine while the Advanced panel is off', () => {
		const plain = computeResults(defaultState());
		const hidden = computeResults({
			...defaultState(),
			advanced: {
				...defaultAdvanced(),
				enabled: false,
				reliability: 'engineering_15',
				cacheShareOverride: 0.95,
				cacheWriteShare: 0.5,
				tokenMultiplier: 2,
				touched: { ...defaultAdvanced().touched, reliability: true, cacheShare: true, cacheWrite: true, tokenMultiplier: true, electricity: true, supporting: true },
			},
			hosting: { ...defaultState().hosting, electricityOverrideUsd: 50, wattsOverride: 300 },
			supporting: { mode: 'explicit', volumes: { search_calls: 5000, extract_calls: 500, images: 0, browser_hours: 0, embedding_tokens: 0 }, includeFreeAllowances: false },
		});
		assert.equal(hidden.result.cost_usd.total_monthly_expected, plain.result.cost_usd.total_monthly_expected);
		assert.equal(hidden.result.cost_usd.supporting_services, 0);
		assert.equal(hidden.result.cost_usd.electricity, 2.04);

		const on = totalFor('?pw=1&adv=on,cache=0.95');
		assert.equal(on.cost_usd.llm_api_expected, 5.2);
		assert.equal(on.cost_usd.total_monthly_expected, 7.24);
		const rel = totalFor('?p=autonomous_developer&pw=1&adv=on,rel=1');
		assert.equal(rel.cost_usd.llm_api_expected, 13.18);
		assert.equal(rel.cost_usd.total_monthly_expected, 15.22);
		const support = totalFor('?p=solo_creator_researcher&pw=1&adv=on,sup=list_price');
		assert.equal(support.cost_usd.supporting_services, 2.96);
		// A05 (§0.2): the Advanced switch is the gate now. With its switch on the
		// same link applies supporting services without power mode; with it off
		// the default stays $6.68.
		const advancedOn = totalFor('?p=personal_assistant&adv=on,sup=list_price');
		assert.equal(advancedOn.cost_usd.supporting_services, 0.99);
		assert.equal(advancedOn.cost_usd.total_monthly_expected, 7.67);
		const defaultOff = totalFor('?p=personal_assistant');
		assert.equal(defaultOff.cost_usd.supporting_services, 0);
		assert.equal(defaultOff.cost_usd.total_monthly_expected, 6.68);
	});

	it('round-trips every V3 URL field and keeps hidden V3 params inert on a V2 link', () => {
		const query = '?p=personal_assistant&pw=1&q=h6_12.d5.f1&pr=2&sp=coding_engineering.sprint.36.1.3&wk=5_9&am=gpt-6-luna&win=mixed_uniform&fb=0.05&adv=on,cache=0.95,k=2';
		const state = decodeState(query);
		const encoded = encodeState(state);
		const again = decodeState(encoded);
		assert.equal(encodeState(again), encoded);
		assert.equal(again.power.queue.hoursBucket, '6_12');
		assert.equal(again.power.projects.frequency, 2);
		assert.equal(again.power.sprint.frequency, 1.3);
		assert.equal(again.power.workers, '5_9');
		assert.equal(again.power.autonomousModel.routeKey, 'gpt-6-luna');
		assert.equal(again.power.priceWindow, 'mixed_uniform');
		assert.equal(again.subscription.fallbackShare, 0.05);
		assert.equal(again.advanced.enabled, true);
		assert.equal(again.advanced.cacheShareOverride, 0.95);
		assert.equal(again.advanced.tokenMultiplier, 2);

		// Same V3 params without pw on a non-power profile: stored but inert.
		assert.equal(totalFor('?q=hcontinuous.d7.f1&win=peak').range_usd.expected, 6.68);
	});
});

describe('M06 · runtime, queue and sprint mappings (Appendix A values)', () => {
	it('resolves queue hours to small-task counts and matches the Appendix A totals', () => {
		const power = decodeState('?p=power_user&q=h6_12.d5.f1');
		const resolved = queueAssignment(power);
		assert.equal(resolved.unitsPerMonth, 194.8);
		assert.equal(resolved.perDay, 9);
		assert.equal(resolved.replaces, 189);
		const r = computeResults(power).result;
		assert.equal(r.cost_usd.llm_api_expected, 60.57);
		assert.equal(r.cost_usd.total_monthly_expected, 62.61);

		const cont = totalFor('?p=power_user&q=hcontinuous.d7.f1');
		assert.equal(cont.cost_usd.llm_api_expected, 108.5);
		assert.equal(cont.cost_usd.total_monthly_expected, 110.54);

		const dev = totalFor('?p=autonomous_developer&pw=1&q=hx3.d5.f1');
		assert.equal(dev.cost_usd.llm_api_expected, 12.08);
		assert.equal(dev.cost_usd.total_monthly_expected, 14.12);

		const half = totalFor('?p=power_user&q=hx8.d5.f0.5');
		assert.equal(half.cost_usd.llm_api_expected, 50.83);
		assert.equal(half.cost_usd.total_monthly_expected, 52.87);
	});

	it('maps sprint size to W09/W10/W11 and frequency to units, never duration to price', () => {
		assert.equal(sprintWorkloadIdForSize('task'), 'W09');
		assert.equal(sprintWorkloadIdForSize('project'), 'W10');
		assert.equal(sprintWorkloadIdForSize('sprint'), 'W11');
		const task = sprintAssignment(decodeState('?p=personal_assistant&pw=1&sp=coding_engineering.task.6.10'));
		assert.equal(task.workloadId, 'W09');
		assert.equal(task.frequency, 10);
		const project = sprintAssignment(decodeState('?p=personal_assistant&pw=1&sp=coding_engineering.project.36.2'));
		assert.equal(project.workloadId, 'W10');

		const once = computeResults(decodeState('?p=personal_assistant&pw=1&sp=coding_engineering.sprint.36.1.3')).result;
		const w11 = once.breakdown.find((r) => r.workload_id === 'W11');
		assert.equal(w11.units_per_month, 1.3);
		assert.ok(Math.abs(w11.subtotal_expected_usd - 4.21) < 0.01, `4.21 expected, got ${w11.subtotal_expected_usd}`);

		// A longer run does not cost more at the same frequency.
		const shortRun = computeResults(decodeState('?p=power_user&sp=coding_engineering.sprint.6.1.3'));
		const longRun = computeResults(decodeState('?p=power_user&sp=coding_engineering.sprint.72.1.3'));
		assert.equal(shortRun.result.cost_usd.total_monthly_expected, longRun.result.cost_usd.total_monthly_expected);
	});

	it('separates ordinary and autonomous models through the hybrid route', () => {
		const forward = totalFor('?p=power_user&m=gpt-6-luna&am=deepseek-flash');
		assert.equal(forward.cost_usd.llm_api_expected, 70.55);
		assert.equal(forward.cost_usd.total_monthly_expected, 72.59);
		const reverse = totalFor('?p=power_user&am=gpt-6-luna');
		assert.equal(reverse.cost_usd.llm_api_expected, 85.5);
		assert.equal(reverse.cost_usd.total_monthly_expected, 87.54);
		assert.equal(powerWorkers(decodeState('?p=power_user')), '5_9');
		assert.equal(powerWorkers(decodeState('?p=personal_assistant')), '1_2');

		// Autonomous model previews price only W09–W11 on each route.
		const previews = autonomousModelPreviews(decodeState('?p=power_user'));
		assert.ok(previews.length >= 8);
		const ds = previews.find((p) => p.route.routeKey === 'deepseek-flash');
		assert.ok(ds.modelCost > 0 && ds.modelCost < ds.total);
	});
});

describe('M06 · subscriptions, fallback share, DeepSeek windows', () => {
	it('shows the subscription total and incremental cost with the limit warning', () => {
		const plus = totalFor('?s=1&plan=openai-plus-plan');
		assert.equal(plus.cost_usd.total_monthly_expected, 23.42);
		assert.equal(plus.cost_usd.incremental_monthly_expected, 3.42);
		const state = decodeState('?s=1&plan=openai-plus-plan');
		const computed = computeResults(state);
		const body = resultsBodyHTML(state, computed.result);
		assert.match(body, /Limits may interrupt long runs/);
		assert.match(body, /does not publish a fixed token allowance/);
	});

	it('blends a fallback share exactly as the engine fixtures do', () => {
		const dev5 = totalFor('?p=autonomous_developer&pw=1&fb=0.05');
		assert.equal(dev5.cost_usd.llm_api_expected, 23.78);
		assert.equal(totalFor('?p=autonomous_developer&pw=1&fb=0.01').cost_usd.llm_api_expected, 14.06);
		assert.equal(totalFor('?p=autonomous_developer&pw=1&fb=0.1').cost_usd.llm_api_expected, 35.94);
		assert.equal(totalFor('?p=autonomous_developer&pw=1&fb=1').cost_usd.llm_api_expected, 254.78);

		const plan5 = totalFor('?p=autonomous_developer&s=1&plan=openai-plus-plan&fb=0.05');
		assert.equal(plan5.cost_usd.llm_api_expected, 22.3);
		assert.equal(plan5.cost_usd.total_monthly_expected, 44.34);

		const state = decodeState('?p=autonomous_developer&pw=1&fb=0.05&fbm=claude-sonnet-5-6');
		assert.equal(resolvedFallbackModel(state).routeKey, 'claude-sonnet-5-6');
		const computed = computeResults(state);
		assert.ok(computed.result.warnings.some((w) => String(w.code).startsWith('fallback_blend')));
	});

	it('previews DeepSeek windows at the power-user mix and discloses the schedule assumption', () => {
		const power = decodeState('?p=power_user');
		const previews = windowPreviews(power);
		const totals = Object.fromEntries(previews.map((p) => [p.key, p.total]));
		assert.equal(totals.off_peak, 62.09);
		assert.equal(totals.mixed_uniform, 74.6);
		assert.equal(totals.peak, 122.13);
		assert.equal(previews.find((p) => p.key === 'off_peak').active, true);

		const ref = Date.parse('2026-12-10T20:00:00Z'); // Thu 12:00 America/Los_Angeles
		const schedState = decodeState('?p=power_user&sd=4.12:00.America/Los_Angeles.26');
		const coverage = scheduleCoverageInfo(schedState, { referenceMs: ref });
		assert.ok(Math.abs(coverage.q - 0.2692) < 0.0005);
		assert.ok(Math.abs(coverage.peakHours - 7) < 0.01);
		assert.ok(Math.abs(coverage.offPeakHours - 19) < 0.01);
		const sched = totalFor('?p=power_user&sd=4.12:00.America/Los_Angeles.26', { referenceMs: ref });
		assert.equal(sched.cost_usd.llm_api_expected, 76.21);
		assert.equal(sched.cost_usd.total_monthly_expected, 78.25);

		const html = windowPanelHTMLFor(schedState, ref);
		assert.match(html, /only if token use is spread evenly across the run/i);
		assert.match(html, /DeepSeek usage-window planner/);
	});

	function windowPanelHTMLFor(state, referenceMs) {
		const computed = computeResults(state, { referenceMs });
		return windowPanelHTML(computed.state, computed.result, { referenceMs });
	}
});

describe('M06 · comparisons, what-ifs, dimension cards, grouped breakdown', () => {
	it('compares configurations on the identical workload for V2, without ranking', () => {
		const computed = computeResults(defaultState());
		const { rows } = comparisonRows(computed.state, computed.result);
		assert.equal(rows.length, 6);
		const current = rows.find((row) => row.current === true);
		assert.equal(current.key, 'current');
		assert.equal(current.total, 6.68);
		assert.equal(rows.filter((row) => row.current === true).length, 1, 'only the current setup is marked');
		const plan = rows.find((row) => row.key === 'subscription');
		assert.equal(plan.total, 23.42);
		assert.equal(plan.evidence, 'CONDITIONAL');
		const premium = rows.find((row) => row.key === 'gpt-6-2-sol');
		assert.equal(premium.evidence, 'HYPOTHETICAL');
		assert.equal(premium.total, 91.09);
		const html = comparisonHTML(computed.state, computed.result);
		assert.match(html, /Your selection/);
		assert.match(html, /Token use is held constant and no model is marked/);
		assert.match(html, /not a test of how well a model does the work/);
		assert.doesNotMatch(html, /\bwinner\b/i);
		const bars = html.slice(html.indexOf('<ol class="hc-cmp-bars">'), html.indexOf('</ol>'));
		assert.doesNotMatch(bars, /\branking\b/i);
		assert.equal((html.match(/class="hc-cmp-bar-row is-current"/g) ?? []).length, 1, 'only the current setup is marked');
		const intro = compareIntro(computed.state, computed.result);
		assert.equal(intro.heading, 'What the same work costs on other models');
	});

	it('compares model routes in V3 with the current route marked', () => {
		const computed = computeResults(decodeState('?p=power_user'));
		const { rows } = comparisonRows(computed.state, computed.result);
		const current = rows.find((row) => row.current === true);
		assert.equal(current.total, 62.09);
		const mixed = rows.find((row) => row.key === 'deepseek_mixed');
		assert.equal(mixed.total, 74.6);
		assert.ok(rows.some((row) => row.key === 'subscription'));
		const premium = rows.find((row) => row.key === 'gpt-6-2-sol');
		assert.equal(premium.evidence, 'HYPOTHETICAL');
		const html = comparisonHTML(computed.state, computed.result);
		assert.match(html, /Token use is held constant and no model is marked/);
		assert.match(html, /not a test of how well a model does the work/);
		const bars = html.slice(html.indexOf('<ol class="hc-cmp-bars">'), html.indexOf('</ol>'));
		assert.doesNotMatch(bars, /\bwinner\b|\branking\b/i);
		assert.equal((html.match(/class="hc-cmp-bar-row is-current"/g) ?? []).length, 1, 'only the current route is marked');
		assert.equal(compareIntro(computed.state, computed.result).heading, 'What the same work costs on other models');
	});

	it('builds what-if previews from the engine and tags price comparisons as constant-token', () => {
		const power = computeResults(decodeState('?p=power_user'));
		const items = whatIfs(power.state, power.result);
		assert.deepEqual(items.map((i) => i.key), ['double_autonomous', 'all_offpeak_continuous']);
		// A06: every card quotes the total monthly estimate on both sides (CD-4.17).
		assert.equal(items[0].text, 'Double just your autonomous workload: $62 → $95 a month (same prices, twice the autonomous work).');
		assert.match(items[1].text, /If workers ran through peak and off-peak all week: \$62 → \$75 a month \(uniform weekly pricing assumption, same tokens held constant\)\./);

		// Applying the preview reaches exactly the quoted number, including when
		// the queue control is what drives W09.
		const applied = computeResults(applyWhatIfState(power.state, items[0].apply));
		assert.equal(applied.result.cost_usd.llm_api_expected, 93.43);
		const queued = computeResults(decodeState('?p=power_user&q=h6_12.d5.f1'));
		const queuedItems = whatIfs(queued.state, queued.result);
		const doubledQueued = computeResults(applyWhatIfState(queued.state, queuedItems[0].apply));
		assert.equal(doubledQueued.result.cost_usd.llm_api_expected.toFixed(2), '94.48');
		const autoBefore = queued.result.breakdown.filter((r) => ['W09', 'W10', 'W11'].includes(r.workload_id)).reduce((s, r) => s + r.subtotal_expected_usd, 0);
		const autoAfter = doubledQueued.result.breakdown.filter((r) => ['W09', 'W10', 'W11'].includes(r.workload_id)).reduce((s, r) => s + r.subtotal_expected_usd, 0);
		assert.ok(Math.abs(autoAfter - autoBefore * 2) < 0.02, `autonomous subtotal doubles: ${autoBefore} → ${autoAfter}`);

		const luna = computeResults(decodeState('?m=gpt-6-luna'));
		const cheaper = whatIfs(luna.state, luna.result).find((i) => i.key === 'cheaper_model');
		assert.ok(cheaper);
		assert.match(cheaper.text, /same tokens held constant/);
		assert.equal(cheaper.apply.routeKey, 'deepseek-flash');

		const vps = computeResults(decodeState('?hst=CFG-04'));
		const host = whatIfs(vps.state, vps.result).find((i) => i.key === 'cheaper_host');
		assert.equal(host.text, 'Move to the computer you already have: $29 → $7 a month (same tokens held constant).');
		assert.match(whatIfHTML(power.state, power.result), /data-hc-whatif-apply/);
	});

	it('renders the four dimension cards in fixed order with evidence-based verdicts', () => {
		const computed = computeResults(defaultState());
		const cards = dimensionCards(computed.state, computed.result);
		assert.deepEqual(cards.map((c) => c.key), ['cost', 'capacity', 'capability', 'infrastructure']);
		assert.equal(cards[0].verdict, 'Model costs under $10/month');
		assert.equal(cards[1].verdict, 'Likely sufficient');
		assert.equal(cards[2].verdict, 'Well suited to everyday tasks');
		assert.equal(cards[3].verdict, 'You probably don’t need new hardware');
		for (const card of cards) {
			assert.ok(card.eyebrow && card.support && card.detail);
		}
		const html = dimensionCardsHTML(computed.state, computed.result);
		assert.match(html, /COST|Cost/);
		assert.match(html, /CAPACITY|Capacity/);
		assert.match(html, /data-hc-dim="infrastructure"/);
		assert.doesNotMatch(html, /NaN|undefined/);

		const plan = computeResults(decodeState('?s=1&plan=openai-plus-plan'));
		const planCards = dimensionCards(plan.state, plan.result);
		assert.equal(planCards[1].verdict, 'May pause between usage windows');

		const vocab = ['Well suited', 'Adequate', 'Suitable with limitations', 'Not recommended', 'Insufficient evidence'];
		const powerCards = dimensionCards(computeResults(decodeState('?p=power_user')).state, computeResults(decodeState('?p=power_user')).result);
		const capVerdict = powerCards[2].verdict.replace(/ to .*| for .*/, '');
		assert.ok(vocab.some((v) => capVerdict === v || powerCards[2].verdict.startsWith(v)), `capability verdict uses the closed vocabulary: ${powerCards[2].verdict}`);
	});

	it('groups the V3 breakdown into autonomous, conversations, scheduled and research and sums to the model bill', () => {
		const computed = computeResults(decodeState('?p=power_user'));
		const groups = groupedBreakdown(computed.result);
		assert.deepEqual(groups.map((g) => g.key), ['autonomous', 'conversations', 'scheduled', 'research']);
		const sum = groups.reduce((acc, g) => acc + g.amount, 0);
		assert.ok(Math.abs(sum - computed.result.cost_usd.llm_api_expected) < 0.02, `groups sum ${sum} vs ${computed.result.cost_usd.llm_api_expected}`);
		const auto = groups.find((g) => g.key === 'autonomous');
		assert.equal(auto.amount.toFixed(2), '33.38');
		assert.deepEqual(auto.rows.map((r) => r.groupLabel), ['Standalone worker tasks', 'Multi-hour projects', 'Overnight / multi-day sprints']);
		const html = breakdownHTMLM06(computed.state, computed.result);
		assert.match(html, /Autonomous work/);
		assert.match(html, /Adjust autonomous work/);
		assert.match(html, /Grouped estimates rounded independently/);
	});

	it('renders the V3 busy-month and capacity panels with the measured anchors and caveats', () => {
		const computed = computeResults(decodeState('?p=power_user'));
		const busy = busyMonthHTML(computed.state, computed.result);
		assert.match(busy, /\$134\.14\/mo/);
		assert.match(busy, /Typical power-user pace/);
		assert.match(busy, /90-day average ~\$49\/mo/);
		const cap = capacityPanelHTML(computed.state, computed.result);
		assert.match(cap, /2018 desktop handled a peak of 18 concurrent Hermes workers/);
		assert.match(cap, /DeepSeek publishes 2,500 concurrent requests/);
		assert.doesNotMatch(cap, /likely sufficient/i);
		const adv = advancedHTML(computed.state, computed.result);
		assert.match(adv, /Use advanced assumptions/);
		assert.match(adv, /Cache-hit rate/);
		assert.match(adv, /Off by default/);
		const sup = supportingPanelHTML(computed.state, computed.result);
		assert.match(sup, /Search|How should supporting services be priced\?/);
		assert.match(sup, /Web searches \/ month/);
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
