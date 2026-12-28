/**
 * M10 remediation regression tests.
 *
 * One block per M09 clean-room defect:
 *   M1  power_user preset's two W02 editor rows (unique ids/labels/costs)
 *   M2  Advanced (V3) settings stay inert while power mode is off
 *   M3  headline context names the DeepSeek pricing window in use
 *   M4  persistent polite live region (split headline/detail renders)
 *   M5  add/remove activity controls with the double-count rules
 *   m1  plan labels do not repeat the provider name
 *   m6  custom-schedule caption explains holiday hours
 *   m7  restored-localStorage notice copy exists in the page script
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	addActivityHTML,
	addActivityOptionsHTML,
	computeResults,
	decodeState,
	defaultState,
	editorFootHTML,
	editorRowsHTML,
	encodeState,
	headlineHTML,
	breakdownHTML,
	measuredCardHTML,
	planLabel,
	planRowsHTML,
	planOptionsHTML,
	resultsBodyHTML,
	resultsDetailHTML,
	resultsLiveHTML,
	scheduleCoverageInfo,
	summaryLine,
	windowPanelHTML,
} from '../src/lib/harness-cost-ui.js';
import { assumptionsTableHTML as assumptionsHTML } from '../src/lib/harness-cost-ui.js';
import { profilePreset } from '../src/lib/harness-cost-engine.js';
import { HARNESS_COST_DATASET } from '../src/lib/harness-cost-data.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const UI_SOURCE = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');
const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const CSS_SOURCE = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');

/* -------------------------------------------------------------------------- */
/* M1 · power_user duplicate W02 editor rows                                  */
/* -------------------------------------------------------------------------- */

describe('M10/M1 — power_user W02 rows are distinct in the editor', () => {
	it('preset rows keep distinct labels and unchanged units/costs', () => {
		const rows = profilePreset('power_user', HARNESS_COST_DATASET);
		const w02 = rows.filter((r) => r.workload_id === 'W02');
		assert.equal(w02.length, 2);
		assert.equal(w02[0].label, 'Work through a problem');
		assert.equal(w02[1].label, 'Extended strategic conversations');
		assert.notEqual(w02[0].label, w02[1].label);
		assert.equal(w02[0].units_per_month, 7);
		assert.equal(w02[1].units_per_month, 9);
		assert.equal(w02[0].cost_mean, 1.0725);
		assert.equal(w02[1].cost_mean, 1.0725);
		// Money must not move: the reference power_user total stays $62.09.
		const power = computeResults(decodeState('?p=power_user'));
		assert.equal(Math.round(power.result.cost_usd.total_monthly_expected * 100) / 100, 62.09);
	});

	it('editor renders unique ids/labels and each W02 row shows its own subtotal', () => {
		const state = decodeState('?p=power_user');
		const { result } = computeResults(state);
		const html = editorRowsHTML(state, result);

		assert.match(html, /id="hc-act-W02"/);
		assert.match(html, /id="hc-act-W02-2"/);
		assert.equal((html.match(/id="hc-act-W02"/g) ?? []).length, 1, 'W02 id appears once');

		// Every label for= must resolve to a unique control id.
		const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
		assert.equal(new Set(ids).size, ids.length, 'no duplicate ids in the editor');
		for (const m of html.matchAll(/for="([^"]+)"/g)) {
			assert.ok(ids.includes(m[1]), `label for="${m[1]}" has a matching control`);
		}
		// The two W02 rows show their own subtotals ($7.51 = 7 × 1.0725, $9.65 = 9 × 1.0725).
		const block1 = html.slice(html.indexOf('data-hc-act-key="W02"'), html.indexOf('data-hc-act-key="W02-2"'));
		const block2 = html.slice(html.indexOf('data-hc-act-key="W02-2"'));
		assert.match(block1, /\$7\.51/);
		assert.match(block2, /\$9\.65/);
		assert.match(block1, /Medium|Work through a problem/);
		assert.match(block2, /Extended strategic conversations/);
	});

	it('URL overrides address the second duplicate row (W02~2) without touching the first', () => {
		const state = decodeState('?p=power_user');
		const rows = state.activities.map((r) => ({ ...r }));
		const second = rows.filter((r) => r.workload_id === 'W02')[1];
		second.units_per_month = 10;
		second.edited = true;
		const encoded = encodeState({ ...state, activities: rows });
		const decoded = decodeURIComponent(encoded);
		assert.match(decoded, /(?:^|[?&])w=[^&]*W02~2:10/);
		assert.doesNotMatch(decoded, /(?:^|[?&])w=W02:7/);

		const again = decodeState(encoded);
		const w02 = again.activities.filter((r) => r.workload_id === 'W02');
		assert.equal(w02[0].units_per_month, 7);
		assert.equal(w02[1].units_per_month, 10);

		// Whole-state round trip is stable.
		assert.equal(encodeState(again), encoded);

		// An occurrence that cannot exist is refused with a notice, never a crash.
		const bogus = decodeState('?p=power_user&w=W02~9:5');
		assert.ok(bogus.notices.some((n) => /could not be matched/.test(n)));
		assert.equal(
			Math.round(computeResults(bogus).result.cost_usd.total_monthly_expected * 100) / 100,
			62.09,
		);
	});

	it('other profiles keep the single short editor label', () => {
		const pa = profilePreset('personal_assistant', HARNESS_COST_DATASET);
		const w02 = pa.find((r) => r.workload_id === 'W02');
		assert.equal(w02.label, 'Work through a problem');
	});
});

/* -------------------------------------------------------------------------- */
/* M2 · Advanced settings must not leak into V2                               */
/* -------------------------------------------------------------------------- */

describe('M10/M2 — Advanced assumptions are their own switch; power mode is separate (A05)', () => {
	it('with advanced off (the default) every advanced override stays inert on a V2 profile', () => {
		const plain = computeResults(decodeState('?p=personal_assistant'));
		const polluted = defaultState({ profile: 'personal_assistant' });
		polluted.advanced = {
			...polluted.advanced,
			enabled: false,
			reliability: 'engineering_15',
			cacheShareOverride: 0.95,
			tokenMultiplier: 2,
			touched: { reliability: true, cacheShare: true, supporting: true, electricity: true },
		};
		polluted.hosting = { ...polluted.hosting, electricityOverrideUsd: 50, wattsOverride: 300 };
		polluted.supporting = { mode: 'list_price', volumes: null };
		const leaked = computeResults(polluted);
		assert.equal(leaked.result.cost_usd.supporting_services, 0);
		assert.equal(leaked.result.cost_usd.electricity, 2.04);
		assert.equal(leaked.result.cost_usd.total_monthly_expected, plain.result.cost_usd.total_monthly_expected);
		assert.equal(leaked.result.cost_usd.total_monthly_expected, 6.68);
	});

	it('an explicit adv=on link applies supporting services and electricity without power mode (§0.2)', () => {
		const state = decodeState('?p=personal_assistant&adv=on,sup=list_price');
		const res = computeResults(state);
		assert.equal(res.effective.power.enabled, false, 'power mode stays off');
		assert.ok(res.result.cost_usd.supporting_services > 0, 'advanced applies while its switch is on');
		assert.equal(Math.round(res.result.cost_usd.total_monthly_expected * 100) / 100, 7.67);
		assert.match(decodeURIComponent(encodeState(state)), /adv=on,sup=list_price/);

		const watts = computeResults(decodeState('?p=personal_assistant&adv=on,elec=50'));
		assert.equal(watts.result.cost_usd.electricity, 50);
	});

	it('turning power off keeps the advanced override and its URL parameter (advanced is independent)', () => {
		const onState = decodeState('?p=autonomous_developer&pw=1&adv=on,sup=list_price');
		const on = computeResults(onState);
		assert.ok(on.result.cost_usd.supporting_services > 0, 'advanced applies');

		const offState = { ...onState, power: { ...onState.power, explicit: false } };
		const off = computeResults(offState);
		assert.equal(off.effective.power.enabled, false, 'power mode off');
		assert.ok(off.result.cost_usd.supporting_services > 0, 'supporting still applies');
		assert.match(decodeURIComponent(encodeState(offState)), /adv=on,sup=list_price/);

		// An equivalent state with advanced off returns the plain V2 total.
		const advOff = { ...offState, advanced: { ...offState.advanced, enabled: false } };
		const plain = computeResults(decodeState('?p=autonomous_developer'));
		assert.equal(
			computeResults(advOff).result.cost_usd.total_monthly_expected,
			plain.result.cost_usd.total_monthly_expected,
		);
	});

	it('power_user keeps its advanced settings (power mode is locked on)', () => {
		const state = decodeState('?p=power_user&adv=on,sup=list_price');
		const res = computeResults(state);
		assert.ok(res.result.cost_usd.supporting_services > 0);
		assert.match(decodeURIComponent(encodeState(state)), /adv=on,sup=list_price/);
	});

	it('effectiveState follows advanced.enabled alone, not power mode', () => {
		const off = defaultState();
		assert.equal(computeResults(off).effective.advanced.enabled, false);

		const on = defaultState();
		on.advanced.enabled = true;
		const computed = computeResults(on);
		assert.equal(computed.effective.power.enabled, false, 'power mode off');
		assert.equal(computed.effective.advanced.enabled, true, 'advanced gate follows its own switch');
		assert.equal(computed.result.cost_usd.total_monthly_expected, 6.68, 'advanced on with untouched fields changes nothing');
	});
});

/* -------------------------------------------------------------------------- */
/* M3 · headline context line names the DeepSeek window                       */
/* -------------------------------------------------------------------------- */

describe('M10/M3 — headline context matches the selected DeepSeek window', () => {
	const cases = [
		['?p=power_user&win=off_peak', '(off-peak)'],
		['?p=power_user&win=mixed_uniform', '(mixed peak/off-peak)'],
		['?p=power_user&win=peak', '(peak)'],
		['?p=power_user&sd=4.12:00.America/Los_Angeles.26', '(custom schedule)'],
	];
	for (const [query, expected] of cases) {
		it(`${query} → context says ${expected}`, () => {
			const state = decodeState(query);
			const computed = computeResults(state, { referenceMs: Date.parse('2026-12-26T00:00:00-08:00') });
			const line = summaryLine(computed.state, computed.result);
			assert.ok(line.line2.includes(`DeepSeek V4.1 Flash ${expected}`), line.line2);
			const html = headlineHTML(computed.state, computed.result);
			assert.ok(html.includes(`DeepSeek V4.1 Flash ${expected}`));
		});
	}

	it('mixed and peak do not claim off-peak', () => {
		for (const win of ['mixed_uniform', 'peak']) {
			const state = decodeState(`?p=power_user&win=${win}`);
			const { result } = computeResults(state);
			const line = summaryLine(state, result);
			assert.doesNotMatch(line.line2, /\(off-peak\)/);
		}
	});

	it('a non-DeepSeek route on a power profile gets no window suffix', () => {
		const state = decodeState('?p=power_user&win=mixed_uniform&m=gpt-6-luna');
		const { result } = computeResults(state);
		const line = summaryLine(state, result);
		assert.doesNotMatch(line.line2, /peak|schedule/);
	});

	it('a V2 DeepSeek link keeps (off-peak)', () => {
		const state = decodeState('?p=personal_assistant');
		const { result } = computeResults(state);
		assert.match(summaryLine(state, result).line2, /DeepSeek V4\.1 Flash \(off-peak\)/);
	});
});

/* -------------------------------------------------------------------------- */
/* M4 · persistent polite live region                                         */
/* -------------------------------------------------------------------------- */

describe('M10/M4 — the live region is never replaced on re-render', () => {
	it('results markup splits the persistent live wrapper from the detail block', () => {
		const state = decodeState('?p=power_user');
		const { result } = computeResults(state);
		const live = resultsLiveHTML(state, result);
		const detail = resultsDetailHTML(state, result);
		assert.match(live, /Estimated monthly cost/);
		assert.doesNotMatch(live, /hc-costblock/);
		assert.doesNotMatch(detail, /data-hc-live/);
		const body = resultsBodyHTML(state, result);
		assert.ok(body.startsWith('<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true">'));
		assert.ok(body.includes(detail));
	});

	it('the page renders one live-region node outside the re-rendered detail region', () => {
		assert.match(
			PAGE_SOURCE,
			/<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true" set:html=\{resultsLiveHTML\(state, result\)\}>/,
		);
		assert.match(
			PAGE_SOURCE,
			/<div data-hc-results-detail set:html=\{resultsDetailHTML\(state, result\)\}><\/div>/,
		);
	});

	it('the client updates the live node text in place and only re-renders the detail region', () => {
		assert.match(UI_SOURCE, /export function resultsLiveHTML/);
		assert.match(PAGE_SOURCE, /regions\.resultsLive\.innerHTML = liveHtml/);
		assert.match(PAGE_SOURCE, /regions\.resultsDetail\.innerHTML = result \? resultsDetailHTML\(state, result\)/);
		assert.doesNotMatch(PAGE_SOURCE, /setHTML\(regions\.results,\s*result \? resultsBodyHTML/);
	});
});

/* -------------------------------------------------------------------------- */
/* M5 · add / remove activity controls                                        */
/* -------------------------------------------------------------------------- */

describe('M10/M5 — Add-an-activity and remove controls follow the rules', () => {
	it('offers W01–W11 only (no W12 multiplier, no W13 nested subagents)', () => {
		const html = addActivityOptionsHTML(defaultState({ profile: 'casual_assistant' }));
		for (let i = 1; i <= 11; i += 1) {
			assert.match(html, new RegExp(`value="W${String(i).padStart(2, '0')}"`));
		}
		assert.doesNotMatch(html, /value="W12"/);
		assert.doesNotMatch(html, /value="W13"/);
	});

	it('disables W09 while W10 or W11 is present, enables it otherwise', () => {
		const power = addActivityOptionsHTML(decodeState('?p=power_user'));
		assert.match(power, /<option value="W09" disabled>/);
		const developer = addActivityOptionsHTML(decodeState('?p=autonomous_developer'));
		assert.match(developer, /<option value="W09" disabled>/);

		const casual = addActivityOptionsHTML(defaultState({ profile: 'casual_assistant' }));
		assert.match(casual, /<option value="W09">/);
	});

	it('renders the add control and a remove button on every row', () => {
		const state = decodeState('?p=personal_assistant');
		const { result } = computeResults(state);
		const rows = editorRowsHTML(state, result);
		assert.equal((rows.match(/data-hc-remove-activity/g) ?? []).length, result.breakdown.length);
		const foot = editorFootHTML(state, result);
		assert.match(foot, /data-hc-add-activity/);
		assert.match(foot, /data-hc-add-activity-btn/);
		assert.match(addActivityHTML(state), /Add an activity/);
	});

	it('an added activity flows into the calculation and the URL', () => {
		const state = decodeState('?p=personal_assistant');
		const rows = state.activities.map((r) => ({ ...r }));
		const anchor = HARNESS_COST_DATASET.activities.W07;
		rows.push({
			workload_id: 'W07',
			band: null,
			label: anchor.editorLabel,
			unit: anchor.unit,
			units_per_month: 1,
			cost_mean: anchor.costMean,
			cost_p25: anchor.costP25,
			cost_p90: anchor.costP90,
			tokens_median: anchor.tokensMedian,
			source: 'add',
			edited: true,
		});
		const computed = computeResults({ ...state, activities: rows });
		const row = computed.result.breakdown.find((b) => b.workload_id === 'W07');
		assert.ok(row, 'added W07 is priced');
		assert.equal(row.units_per_month, 1);
		const total = computed.result.cost_usd.total_monthly_expected;
		assert.ok(total > 6.68, 'adding an activity costs money');
		const encoded = encodeState({ ...state, activities: rows });
		assert.match(decodeURIComponent(encoded), /W07:1/);
		const again = decodeState(encoded);
		assert.ok(again.activities.some((r) => r.workload_id === 'W07'));
	});
});

describe('M10/m5 — accessibility fixes from the M09 axe pass', () => {
	it('grouped V3 breakdown keeps only <li> children in its <ol> (no nested <li> or <p>)', () => {
		const state = decodeState('?p=power_user');
		const { result } = computeResults(state);
		const html = breakdownHTML(state, result);
		assert.doesNotMatch(html, /<li class="hc-brow hc-brow-plain">/);
		assert.match(html, /<div class="hc-brow hc-brow-plain">/);
	});

	it('scrollable table wrappers are keyboard-focusable', () => {
		const state = decodeState('?p=personal_assistant');
		const { result } = computeResults(state);
		assert.match(assumptionsHTML(state, result), /<div class="hc-table-wrap" tabindex="0">/);
	});

	it('table page styles darken muted ink and underline external prose links', () => {
		assert.match(CSS_SOURCE, /\.hc-basis \{[^}]*color: var\(--hc-muted\)/);
		assert.match(CSS_SOURCE, /\.hc-page p a\[rel="noopener"\]/);
	});
});

/* -------------------------------------------------------------------------- */
/* Minor fixes: m1 plan labels, m6 holiday caption, m7 restore notice, m2 copy */
/* -------------------------------------------------------------------------- */

describe('M10 minors — plan labels, holiday note, restore notice, copy spacing', () => {
	it('m1: plan labels never repeat the provider name', () => {
		const byId = Object.fromEntries(HARNESS_COST_DATASET.plans.map((p) => [p.planId, p]));
		assert.equal(planLabel(byId['google-google-ai-plus-plan']), 'Google AI Plus');
		assert.equal(planLabel(byId['zai-glm-coding-plan-lite-pro-max-plan']), 'GLM Coding Plan Lite / Pro / Max');
		assert.equal(planLabel(byId['nous-nous-portal-free-plan']), 'Nous Portal Free');
		assert.equal(planLabel(byId['ollama-ollama-cloud-pro-plan']), 'Ollama Cloud Pro');
		assert.equal(planLabel(byId['xai-grok-com-plus-plan']), 'grok.com Plus');
		assert.equal(planLabel(byId['openai-plus-plan']), 'ChatGPT Plus');
		assert.equal(planLabel(byId['anthropic-max-plan']), 'Claude Max');
		assert.equal(planLabel(byId['mistral-vibe-pro-max-team-plan']), 'Mistral Vibe Pro / Max / Team');

		const options = planOptionsHTML(decodeState('?s=1&plan=openai-plus-plan'));
		assert.doesNotMatch(options, /Google AI Google AI|Nous Portal Nous Portal|Ollama Cloud Ollama Cloud|GLM GLM/);
		const rows = planRowsHTML(decodeState('?s=1&plan=openai-plus-plan'));
		assert.doesNotMatch(rows, /Google AI Google AI|Nous Portal Nous Portal|Ollama Cloud Ollama Cloud|GLM GLM/);
	});

	it('m6: a custom schedule crossing a public holiday says so', () => {
		const state = decodeState('?p=power_user&sd=4.12:00.America/Los_Angeles.26');
		const referenceMs = Date.parse('2026-12-26T00:00:00-08:00');
		const computed = computeResults(state, { referenceMs });
		const coverage = scheduleCoverageInfo(state, { referenceMs });
		assert.ok(coverage.coverage.holidayDates.length > 0);
		const html = windowPanelHTML(state, computed.result, { referenceMs });
		assert.match(html, /Includes 2027-01-01, 2027-01-02 \(public holiday\): those hours are priced off-peak\./);
		// The price itself is unchanged (1.00× in this window).
		assert.match(html, /1\.00× price multiplier/);
	});

	it('m6: a holiday-free schedule gets no holiday sentence', () => {
		const state = decodeState('?p=power_user&sd=3.12:00.America/Los_Angeles.26');
		const referenceMs = Date.parse('2027-03-01T00:00:00-08:00');
		const computed = computeResults(state, { referenceMs });
		const html = windowPanelHTML(state, computed.result, { referenceMs });
		assert.doesNotMatch(html, /public holiday/);
		assert.match(html, /1\.27× price multiplier/);
	});

	it('m7: the page restores last setup with an explicit notice', () => {
		assert.match(PAGE_SOURCE, /We restored your last setup from this browser\./);
	});

	it('m2: the measured spending copy keeps its spacing and the compact overview owns the $49 average', () => {
		// Layout refinement keeps the measured average and December run rate in
		// the consolidated overview while the supporting measured card retains
		// the token-count detail.
		const card = measuredCardHTML();
		assert.match(card, /for 15\.1B tokens — about \$49\/month on average, and about \$131\/month at the December 2026 run rate/);
		assert.match(PAGE_SOURCE, /<strong>About \$49 a month<\/strong> average API model spending \(90 days\)\./);
		assert.match(PAGE_SOURCE, /<strong>\$131 a month<\/strong> at the December 2026 run rate \(first 23 days\)\./);
		assert.match(PAGE_SOURCE, /data-hc-my-setup/);
	});
});
