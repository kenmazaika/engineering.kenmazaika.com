/**
 * A05 — Advanced customization behind progressive disclosure ('Customize my setup').
 *
 * Spec: research/addendum/REDESIGN-SPEC.md §0.2, §6 (6.1–6.6), §3.5 W1 and
 * COPY-DECK.md CD-6. Verifies:
 *   - #customize is one closed <details> after #compare, before #what-it-costs,
 *     with nine labelled groups covering every addendum §6 item;
 *   - hidden / collapsed advanced inputs never change default totals;
 *   - the advanced gate is `advanced.enabled` alone (non-power mode included);
 *   - power-user usage presets populate realistic autonomous workloads;
 *   - continuous queues, multiple projects, overnight sprints, parallel workers,
 *     separate autonomous model, subscriptions, hosting, supporting services and
 *     DeepSeek pricing windows are all preserved;
 *   - URL/deep-link state still round-trips.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	CUSTOMIZE_GROUP_ORDER,
	USAGE_OPTIONS,
	advancedPanelHTML,
	applyUsageOption,
	busyMonthHTML,
	capacityPanelHTML,
	computeResults,
	customizeGroupValues,
	customizeStatus,
	decodeState,
	defaultState,
	effectiveActivities,
	encodeState,
	hostingCardsHTML,
	HOSTING_ORDER_MORE,
	HOSTING_ORDER_PRIMARY,
	powerEnabled,
	powerSetupHTML,
	powerWorkers,
	queueAssignment,
	sprintAssignment,
	supportingPanelHTML,
	v3WorkHTML,
	windowPanelHTML,
	windowPreviews,
} from '../src/lib/harness-cost-ui.js';

const pageSource = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const uiSource = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');
const cssSource = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');
const builtPath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(builtPath);
const html = built ? readFileSync(builtPath, 'utf8') : '';
const stripScripts = (value) => value.replace(/<script[\s\S]*?<\/script>/gi, '');
const visibleHtml = built ? stripScripts(html) : '';
const textOf = (segment) => segment.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const round2 = (n) => Math.round(n * 100) / 100;

function totalFor(state) {
	const computed = computeResults(state);
	assert.equal(computed.ok, true, 'state computes');
	return computed;
}

const customizeSegment = () => {
	const start = visibleHtml.indexOf('id="customize"');
	assert.ok(start > 0, 'built page has #customize');
	const end = visibleHtml.indexOf('id="what-it-costs"');
	assert.ok(end > start, '#what-it-costs follows #customize');
	return visibleHtml.slice(start, end);
};

/* ========================================================================== */
/* 1 · Progressive disclosure structure (built HTML + source)                   */
/* ========================================================================== */

describe('A05 · Customize my setup disclosure structure', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
	it('is one <details> labelled Customize my setup, closed, after #compare and before #what-it-costs', () => {
		const compare = visibleHtml.indexOf('id="compare"');
		const customize = visibleHtml.indexOf('id="customize"');
		const costs = visibleHtml.indexOf('id="what-it-costs"');
		assert.ok(compare > 0 && customize > compare && costs > customize, 'order: compare → customize → what-it-costs');
		const openTag = visibleHtml.slice(customize, visibleHtml.indexOf('>', customize) + 1);
		assert.match(openTag, /^id="customize"/);
		const tagStart = visibleHtml.lastIndexOf('<details', customize);
		const detailsTag = visibleHtml.slice(tagStart, visibleHtml.indexOf('>', customize) + 1);
		assert.match(detailsTag, /<details\b/);
		assert.doesNotMatch(detailsTag, /\sopen\b/, 'collapsed by default on every load');
		assert.ok(visibleHtml.includes('Customize my setup</span>'), 'summary label present');
		assert.ok(visibleHtml.includes('data-hc-customize-status'), 'summary status line present');
		assert.ok(
			visibleHtml.includes('Activities, subscriptions, models, autonomous workers, hosting, services and assumptions.'),
			'CD-6.3 summary sub-line present',
		);
		assert.ok(
			visibleHtml.includes('Everything here is optional. The estimate above already includes realistic defaults'),
			'CD-6.4 intro present',
		);
	});

	it('contains nine labelled groups in spec order, all closed by default', () => {
		const segment = customizeSegment();
		const groupIds = ['activities', 'subscriptions', 'models', 'windows', 'autonomous', 'hosting', 'services', 'advanced-assumptions', 'assumptions'];
		assert.deepEqual([...CUSTOMIZE_GROUP_ORDER], ['activities', 'subscriptions', 'models', 'windows', 'autonomous', 'hosting', 'services', 'advanced', 'assumptions']);
		let cursor = 0;
		for (const id of groupIds) {
			const at = segment.indexOf(`id="${id}"`, cursor);
			assert.ok(at > cursor, `group #${id} present and in order`);
			const tagStart = segment.lastIndexOf('<details', at);
			const tag = segment.slice(tagStart, segment.indexOf('>', at) + 1);
			assert.match(tag, /hc-customize-group/, `${id} is a grouped disclosure`);
			assert.doesNotMatch(tag, /\sopen\b/, `${id} is closed by default`);
			assert.match(segment.slice(at), /data-hc-group-value=/, `${id} group has a status value slot`);
			cursor = at;
		}
		for (const title of [
			'What your agent does',
			'Subscriptions you pay for',
			'All models and payment options',
			'DeepSeek pricing window',
			'Autonomous work',
			'Where it runs',
			'Search and supporting services',
			'Advanced assumptions',
			'Detailed workload assumptions',
		]) {
			assert.ok(segment.includes(title), `group title present: ${title}`);
		}
	});

	it('the harness configuration decision is gone (state and URL keep it)', () => {
		assert.ok(!pageSource.includes('Which harness do you run?'), 'harness legend deleted from source');
		assert.ok(!visibleHtml.includes('Which harness do you run?'), 'harness legend not in built page');
		assert.ok(!visibleHtml.includes('data-hc-harness'), 'no harness control in the built page');
		for (const harness of ['both', 'hermes', 'openclaw']) {
			const res = totalFor(defaultState({ harness })).result;
			assert.equal(res.cost_usd.total_monthly_expected, 6.68, `harness ${harness} costs the same`);
		}
		const link = decodeState('?h=hermes');
		assert.equal(link.harness, 'hermes');
		assert.match(decodeState('?h=hermes') && encodeState(link), /h=hermes/);
	});

	it('every addendum §6 feature has a control reachable inside #customize', () => {
		const segment = customizeSegment();
		const needles = [
			// activity frequencies + scheduled background work
			'data-hc-editor-rows',
			'data-hc-add-activity-btn',
			'data-hc-reset',
			'id="hc-background"',
			'data-hc-intensity',
			// existing subscriptions
			'id="hc-subscription"',
			'id="hc-plan"',
			'id="hc-paid"',
			// models, plans and local (all models and payment options)
			'data-hc-route-rows',
			'data-hc-plan-rows',
			'data-hc-tab="plans"',
			// DeepSeek pricing window
			'data-hc-windows',
			'data-hc-field="window"',
			'data-hc-field="sd-weekday"',
			// autonomous work trigger + containers (continuous work rendered when on)
			'data-hc-field="power-switch"',
			'data-hc-v3="work"',
			'data-hc-v3="busy"',
			'data-hc-v3="capacity"',
			// advanced hosting options
			'data-hc-hosting-cards',
			'data-hc-hosting-more',
			'id="hc-ownership"',
			// supporting services
			'data-hc-supporting',
			'id="hc-adv-sup"',
			'data-hc-sup-volumes',
			// advanced assumptions
			'data-hc-advanced',
			'id="hc-adv-on"',
			'id="hc-adv-cache"',
			'id="hc-adv-rel"',
			'id="hc-adv-mult"',
			'id="hc-adv-watts"',
			'id="hc-adv-elec"',
			'id="hc-adv-fb"',
			// detailed workload assumptions
			'data-hc-assumptions',
		];
		for (const needle of needles) assert.ok(segment.includes(needle), `inside #customize: ${needle}`);
	});

	it('power-gated autonomous controls (queue, projects, sprints, workers, separate model) render when power is on', () => {
		const power = totalFor(decodeState('?p=power_user'));
		const htmlOut = v3WorkHTML(power.state, power.result);
		for (const needle of [
			'id="hc-pq-hours"',
			'id="hc-pq-days"',
			'id="hc-pq-fill"',
			'id="hc-pr-freq"',
			'id="hc-sp-size"',
			'id="hc-sp-duration"',
			'id="hc-sp-freq"',
			'data-hc-field="workers"',
			'data-hc-field="auto-on"',
			'data-hc-field="auto-model"',
		]) {
			assert.ok(htmlOut.includes(needle), `autonomous control present when power on: ${needle}`);
		}
		// Preserved V3 panels: busy month ×2.2 and capacity/runway.
		const busy = busyMonthHTML(power.state, power.result);
		assert.match(busy, /\$134\.14\/mo/);
		const cap = capacityPanelHTML(power.state, power.result);
		assert.match(cap, /2018 desktop handled a peak of 18 concurrent Hermes workers/);
		// Power off: the container renders nothing; the switch itself stays visible.
		const def = totalFor(defaultState());
		assert.equal(v3WorkHTML(def.state, def.result), '');
	});

	it('detailed assessments stay expandable and untouched in #compare', () => {
		const compare = visibleHtml.slice(visibleHtml.indexOf('id="compare"'), visibleHtml.indexOf('id="customize"'));
		const dims = compare.match(/<details[^>]*data-hc-cmp-dims[^>]*>/);
		assert.ok(dims && !/\bopen\b/.test(dims[0]), 'assessment details still ship closed');
		assert.ok(compare.includes('Is this setup a good fit?'));
	});
});

/* ========================================================================== */
/* 2 · Group status values and summary line                                    */
/* ========================================================================== */

describe('A05 · customizeStatus and customizeGroupValues (CD-6.2, CD-6.10–6.90)', () => {
	it('default everyday state fills every summary slot', () => {
		const state = defaultState();
		const result = totalFor(state).result;
		assert.equal(
			customizeStatus(state, result).line,
			'Everyday personal assistant · DeepSeek V4.1 Flash (off-peak) · Existing computer',
		);
		assert.deepEqual(customizeGroupValues(state, result), {
			activities: '7 activities · Typical',
			subscriptions: 'none',
			models: 'DeepSeek V4.1 Flash (off-peak)',
			windows: 'Off-peak reference',
			autonomous: 'off',
			hosting: 'Existing computer',
			services: 'Free tiers',
			advanced: 'off',
			assumptions: '—',
		});
	});

	it('reflects edits: plan, window, autonomous workers, host, services and advanced switch', () => {
		const power = totalFor(decodeState('?p=power_user&win=peak&hst=CFG-04&adv=on,sup=list_price'));
		const vals = customizeGroupValues(power.state, power.result);
		assert.equal(vals.windows, 'Peak reference');
		assert.equal(vals.autonomous, '5–9');
		assert.equal(vals.hosting, 'Cloud VPS');
		assert.equal(vals.services, 'List price');
		assert.equal(vals.advanced, 'on');

		const withPlan = {
			...defaultState(),
			subscription: { enabled: true, planId: 'openai-plus-plan', alreadyPaid: true, fallbackShare: 0, fallbackModel: null },
		};
		assert.equal(customizeGroupValues(withPlan, totalFor(withPlan).result).subscriptions, 'ChatGPT Plus');

		const edited = { ...defaultState(), activities: [{ workload_id: 'W01', band: null, units_per_month: 5, source: 'edit', edited: true }] };
		assert.equal(customizeGroupValues(edited, totalFor(edited).result).activities, '1 activity · Typical');
		assert.equal(customizeStatus(edited, totalFor(edited).result).usageLabel, 'Customized · open to review');
	});
});

/* ========================================================================== */
/* 3 · Hidden-input isolation (default totals unchanged)                       */
/* ========================================================================== */

describe('A05 · hidden and collapsed advanced inputs never change default totals', () => {
	const EXPECTED = {
		occasional: 2.35,
		everyday: 6.68,
		research: 7.72,
		autonomous: 13.67,
		power: 62.09,
		heavy: 114.79,
	};

	it('all six usage presets keep their §0.4 totals after the Customize restructure', () => {
		for (const option of USAGE_OPTIONS) {
			const { result } = totalFor(applyUsageOption(defaultState(), option.id));
			assert.equal(round2(result.cost_usd.total_monthly_expected), EXPECTED[option.id], option.id);
		}
	});

	it('with advanced off, polluting every advanced/supporting/hosting override changes nothing (to the cent)', () => {
		for (const option of USAGE_OPTIONS) {
			const baseState = applyUsageOption(defaultState(), option.id);
			const base = totalFor(baseState).result;
			const polluted = structuredClone(baseState);
			polluted.advanced = {
				...polluted.advanced,
				enabled: false,
				reliability: 'engineering_15',
				cacheShareOverride: 0.95,
				cacheWriteShare: 0.5,
				tokenMultiplier: 2,
				touched: { reliability: true, cacheShare: true, cacheWrite: true, tokenMultiplier: true, electricity: true, supporting: true },
			};
			polluted.hosting = { ...polluted.hosting, electricityOverrideUsd: 60, wattsOverride: 350, ownershipOptIn: true };
			polluted.supporting = { mode: 'explicit', volumes: { search_calls: 5000, extract_calls: 500, images: 5, browser_hours: 2, embedding_tokens: 1000000 }, includeFreeAllowances: false };
			const leaked = totalFor(polluted).result;
			assert.equal(leaked.cost_usd.total_monthly_expected, base.cost_usd.total_monthly_expected, `${option.id} total`);
			assert.equal(leaked.cost_usd.llm_api_expected, base.cost_usd.llm_api_expected, `${option.id} model`);
			assert.equal(leaked.cost_usd.electricity, base.cost_usd.electricity, `${option.id} electricity`);
			assert.equal(leaked.cost_usd.supporting_services, base.cost_usd.supporting_services, `${option.id} supporting`);
			assert.deepEqual(leaked.breakdown, base.breakdown, `${option.id} breakdown`);
		}
	});

	it('with power mode off, continuous queues, projects, sprints and workers stay inert', () => {
		for (const option of USAGE_OPTIONS.filter((o) => o.id !== 'power' && o.id !== 'heavy')) {
			const baseState = applyUsageOption(defaultState(), option.id);
			const base = totalFor(baseState).result;
			const polluted = structuredClone(baseState);
			polluted.power = {
				...polluted.power,
				queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
				projects: { frequency: 12 },
				sprint: { kind: 'coding_engineering', size: 'sprint', durationKey: '24_48', durationHours: 48, frequency: 12, frequencyKey: 'custom' },
				workers: '10plus',
				autonomousModel: { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' },
				explicit: false,
			};
			const leaked = totalFor(polluted).result;
			assert.equal(leaked.cost_usd.total_monthly_expected, base.cost_usd.total_monthly_expected, `${option.id} total`);
			assert.deepEqual(leaked.breakdown, base.breakdown, `${option.id} breakdown`);
		}
	});

	it('advanced on applies advanced overrides in non-power mode, and only when touched (§0.2)', () => {
		const on = totalFor(decodeState('?p=personal_assistant&adv=on,sup=list_price')).result;
		assert.equal(on.cost_usd.supporting_services, 0.99);
		assert.equal(on.cost_usd.total_monthly_expected, 7.67);
		// Advanced switch on but nothing edited: default total is untouched.
		const switchedOnly = totalFor(decodeState('?p=personal_assistant&adv=on')).result;
		assert.equal(switchedOnly.cost_usd.total_monthly_expected, 6.68);
		// Advanced off: inert.
		const off = totalFor(defaultState()).result;
		assert.equal(off.cost_usd.total_monthly_expected, 6.68);
	});

	it('moving controls did not change calculations: engine outputs match equivalent inputs before/after', () => {
		// A usage option is exactly the profile/intensity/background tuple; both
		// spellings must give identical engine output.
		for (const option of USAGE_OPTIONS) {
			const viaOption = applyUsageOption(defaultState(), option.id);
			const viaFields = defaultState({ profile: option.profile, intensity: option.intensity, background: option.background });
			const a = totalFor(viaOption).result;
			const b = totalFor(viaFields).result;
			assert.equal(a.cost_usd.total_monthly_expected, b.cost_usd.total_monthly_expected, option.id);
			assert.deepEqual(a.breakdown, b.breakdown, option.id);
			assert.deepEqual(a.range_usd, b.range_usd, option.id);
		}
		// Empty URL == default state == defaultState().
		const emptyUrl = totalFor(decodeState('')).result;
		const def = totalFor(defaultState()).result;
		assert.equal(emptyUrl.cost_usd.total_monthly_expected, def.cost_usd.total_monthly_expected);
		assert.deepEqual(emptyUrl.breakdown, def.breakdown);
	});

	it('encoded state drops advanced params when the advanced switch is off and keeps them when on', () => {
		const base = defaultState();
		const withTouched = {
			...base,
			advanced: { ...base.advanced, enabled: false, cacheShareOverride: 0.95, touched: { ...base.advanced.touched, cacheShare: true } },
		};
		assert.doesNotMatch(encodeState(withTouched), /adv=/);
		const on = decodeState('?p=personal_assistant&adv=on,cache=0.95');
		assert.match(decodeURIComponent(encodeState(on)), /adv=on,cache=0.95/);
	});
});

/* ========================================================================== */
/* 4 · Power-user presets populate realistic autonomous workloads             */
/* ========================================================================== */

describe('A05 · power and heavy presets auto-populate autonomous work (no extra questions)', () => {
	for (const [usageId, total, w09, w10, w11] of [
		['power', 62.09, 189, 7.3, 1.3],
		['heavy', 114.79, 378, 14.6, 2.6],
	]) {
		it(`${usageId}: queue/projects/sprints resolve from the preset with every touched flag false`, () => {
			const state = applyUsageOption(defaultState(), usageId);
			assert.equal(powerEnabled(state), true);
			assert.deepEqual(
				{ queue: state.power.touched.queue, projects: state.power.touched.projects, sprint: state.power.touched.sprint, workers: state.power.touched.workers },
				{ queue: false, projects: false, sprint: false, workers: false },
				'no touched flags set by the preset',
			);
			assert.equal(queueAssignment(state), null, 'queue shows "same as your profile" (preset units used)');
			const sprint = sprintAssignment(state);
			assert.equal(sprint.profileDefault, 1.3, 'power_user profile default sprints per month');
			assert.equal(sprint.workloadId, 'W11');
			assert.equal(powerWorkers(state), '5_9');

			const rows = Object.fromEntries(
				effectiveActivities(state)
					.filter((r) => ['W09', 'W10', 'W11'].includes(r.workload_id))
					.map((r) => [r.workload_id, r.units_per_month]),
			);
			assert.equal(rows.W09, w09, 'continuous worker tasks');
			assert.equal(rows.W10, w10, 'multi-hour projects');
			assert.equal(rows.W11, w11, 'overnight / multi-day sprints');

			const { result } = totalFor(state);
			assert.equal(round2(result.cost_usd.total_monthly_expected), total);
			assert.equal(customizeGroupValues(state, result).autonomous, '5–9');
		});
	}

	it('autonomous coding preset keeps its autonomous rows and 3–4 workers', () => {
		const state = applyUsageOption(defaultState(), 'autonomous');
		const rows = Object.fromEntries(
			effectiveActivities(state)
				.filter((r) => ['W09', 'W10', 'W11'].includes(r.workload_id))
				.map((r) => [r.workload_id, r.units_per_month]),
		);
		assert.deepEqual(rows, { W09: 60, W10: 2, W11: 0.5 });
		assert.equal(powerWorkers(state), '3_4');
		assert.equal(powerEnabled(state), false, 'plain autonomous preset stays out of power mode');
		assert.equal(round2(totalFor(state).result.cost_usd.total_monthly_expected), 13.67);
	});
});

/* ========================================================================== */
/* 5 · Continuous work, multiple projects, overnight sprints, parallel workers */
/* ========================================================================== */

describe('A05 · Hermes-style autonomous workloads are preserved', () => {
	it('models continuous queue + multiple projects + overnight sprint + parallel workers + separate autonomous model', () => {
		const url = '?p=power_user&i=heavy&q=hcontinuous.d7.f1&pr=8&sp=coding_engineering.sprint.36.12&wk=5_9&am=deepseek-flash&win=mixed_uniform';
		const state = decodeState(url);
		assert.equal(encodeState(state), url, 'deep link round-trips exactly');
		const queue = queueAssignment(state);
		assert.ok(queue, 'continuous queue resolved');
		assert.equal(queue.activeHours, 24);
		assert.equal(queue.daysPerWeek, 7);
		assert.equal(queue.unitsPerMonth, 727.4, 'continuous queue resolves to the W09 task count');
		assert.equal(queue.replaces, 189, 'replaces the power_user preset W09 count (intensity is applied on top)');
		assert.equal(state.power.projects.frequency, 8, 'multiple projects a month');
		assert.equal(state.power.sprint.frequency, 12, 'twelve overnight-ish sprints a month');
		assert.equal(state.power.sprint.durationHours, 36, 'extended sprint duration');
		assert.equal(powerWorkers(state), '5_9', 'parallel worker bucket');
		assert.equal(state.power.autonomousModel.routeKey, 'deepseek-flash', 'separate model for autonomous work');

		const { result } = totalFor(state);
		assert.equal(round2(result.cost_usd.total_monthly_expected), 199.81);
		// The heavy mixed-pricing reference figures still reproduce.
		assert.equal(round2(totalFor(decodeState('?p=power_user&i=heavy')).result.cost_usd.total_monthly_expected), 114.79);
		assert.equal(round2(totalFor(decodeState('?p=power_user&i=heavy&win=mixed_uniform')).result.cost_usd.total_monthly_expected), 138.28);
		assert.equal(round2(totalFor(decodeState('?p=power_user&i=heavy&win=peak')).result.cost_usd.total_monthly_expected), 227.53);

		// The rendered autonomous panel shows the overnight sprint duration and queue line.
		const panel = v3WorkHTML(totalFor(state).state, result);
		assert.match(panel, /id="hc-pq-hours"/);
		assert.match(panel, /data-hc-queue-line/);
		assert.match(panel, /727\.4 small tasks a month|727\.4/);
		assert.match(panel, /id="hc-sp-duration"/);
	});

	it('a continuous queue changes the total and toggling it back restores the preset total', () => {
		const base = totalFor(decodeState('?p=power_user'));
		const queued = totalFor(decodeState('?p=power_user&q=hcontinuous.d7.f1'));
		assert.equal(round2(base.result.cost_usd.total_monthly_expected), 62.09);
		assert.ok(queued.result.cost_usd.total_monthly_expected > base.result.cost_usd.total_monthly_expected);
		const back = totalFor(decodeState('?p=power_user'));
		assert.equal(round2(back.result.cost_usd.total_monthly_expected), 62.09);
	});

	it('separate autonomous model overrides only autonomous rows', () => {
		const state = decodeState('?p=power_user&am=deepseek-flash');
		const base = totalFor(decodeState('?p=power_user')).result;
		const swapped = totalFor(state).result;
		assert.equal(swapped.cost_usd.total_monthly_expected, base.cost_usd.total_monthly_expected, 'same model = same total');
		const expensive = totalFor(decodeState('?p=power_user&am=gpt-6-2-sol')).result;
		assert.ok(expensive.cost_usd.total_monthly_expected > base.cost_usd.total_monthly_expected);
		// Non-autonomous activities are unchanged by the swap (compare in order;
		// the power preset carries two W02 rows).
		const autoIds = ['W09', 'W10', 'W11'];
		const otherRows = (res) =>
			res.breakdown
				.filter((r) => !autoIds.includes(r.workload_id))
				.map((r) => [r.workload_id, r.units_per_month, Math.round(r.subtotal_expected_usd * 100)]);
		assert.deepEqual(otherRows(expensive), otherRows(base));
	});
});

/* ========================================================================== */
/* 6 · Subscriptions, hosting, supporting services and DeepSeek windows       */
/* ========================================================================== */

describe('A05 · subscription, hosting, supporting-service and window controls preserved', () => {
	it('subscriptions: heavy + ChatGPT Plus keeps the $100.20 reference and plan controls render', () => {
		const heavy = applyUsageOption(defaultState(), 'heavy');
		const withPlan = { ...heavy, subscription: { ...heavy.subscription, enabled: true, planId: 'openai-plus-plan', alreadyPaid: true } };
		const { result } = totalFor(withPlan);
		assert.equal(result.cost_usd.fixed_subscription, 20);
		assert.equal(round2(result.cost_usd.total_monthly_expected), 100.2);
		assert.match(pageSource, /id="hc-subscription"[^>]*role="switch"/);
		assert.match(pageSource, /id="hc-plan"[^>]*data-hc-field="plan"/);
	});

	it('hosting: all eight CFG cards remain, plus ownership amortization and electricity', () => {
		const state = defaultState();
		const ids = [...HOSTING_ORDER_PRIMARY, ...HOSTING_ORDER_MORE];
		assert.equal(ids.length, 8);
		for (const order of [HOSTING_ORDER_PRIMARY, HOSTING_ORDER_MORE]) {
			const cards = hostingCardsHTML(state, order);
			for (const id of order) assert.ok(cards.includes(`value="${id}"`) || cards.includes(`data-hc-hosting="${id}"`) || cards.includes(`id="${id}"`) || cards.includes(id), `hosting card ${id} rendered`);
		}
		for (const id of ['CFG-01', 'CFG-02', 'CFG-03', 'CFG-04', 'CFG-05', 'CFG-06', 'CFG-07', 'CFG-08']) {
			assert.ok(hostingCardsHTML(state, [id]).includes(id), `CFG ${id} present`);
		}
		assert.equal(round2(totalFor(decodeState('?hst=CFG-04')).result.cost_usd.total_monthly_expected), 28.64);
		const own = totalFor(decodeState('?hst=CFG-03&own=1')).result;
		const noOwn = totalFor(decodeState('?hst=CFG-03')).result;
		assert.equal(own.hosting_detail.hardware_amortization_usd_month, 24.97, 'ownership amortization applies');
		assert.ok(own.cost_usd.total_monthly_expected > noOwn.cost_usd.total_monthly_expected, 'purchase price included in the total');
	});

	it('supporting services: all four modes preserved and gated by the advanced switch', () => {
		const free = totalFor(decodeState('?p=personal_assistant')).result;
		assert.equal(free.cost_usd.supporting_services, 0);
		const list = totalFor(decodeState('?p=personal_assistant&adv=on,sup=list_price')).result;
		assert.equal(list.cost_usd.supporting_services, 0.99);
		const explicit = totalFor(decodeState('?p=personal_assistant&adv=on,sup=explicit,search_calls=1500,extract_calls=300')).result;
		assert.equal(explicit.cost_usd.supporting_services, 2.5, 'explicit volumes priced');
		const none = totalFor(decodeState('?p=personal_assistant&adv=on,sup=none')).result;
		assert.equal(none.cost_usd.supporting_services, 0);

		const panel = supportingPanelHTML(defaultState(), free);
		assert.match(panel, /Turn on “Use advanced assumptions” to change these\./);
		assert.match(panel, /value="default_free_tier"/);
		assert.match(panel, /value="list_price"/);
		assert.match(panel, /value="explicit"/);
		assert.match(panel, /value="none"/);
		assert.match(panel, /hc-adv-vol-search_calls/);
		assert.match(panel, /hc-adv-allow/);
	});

	it('DeepSeek pricing windows: previews, custom schedule and panel controls preserved', () => {
		const power = decodeState('?p=power_user');
		const totals = Object.fromEntries(windowPreviews(power).map((p) => [p.key, round2(p.total)]));
		assert.equal(totals.off_peak, 62.09);
		assert.equal(totals.mixed_uniform, 74.6);
		assert.equal(totals.peak, 122.13);

		const ref = Date.parse('2026-12-10T20:00:00Z');
		const sched = decodeState('?p=power_user&sd=4.12:00.America/Los_Angeles.26');
		const schedComputed = computeResults(sched, { referenceMs: ref });
		assert.equal(round2(schedComputed.result.cost_usd.total_monthly_expected), 78.25);

		const panel = windowPanelHTML(schedComputed.state, schedComputed.result, { referenceMs: ref });
		for (const needle of ['data-hc-field="window"', 'data-hc-field="sd-weekday"', 'data-hc-field="sd-time"', 'data-hc-field="sd-tz"', 'data-hc-field="sd-dur"', 'Custom schedule', 'only if token use is spread evenly across the run']) {
			assert.ok(panel.includes(needle), `window panel keeps ${needle}`);
		}
		// Non-DeepSeek routes show the explanatory panel instead of DeepSeek modes.
		const other = windowPanelHTML(defaultState({ route: decodeState('?m=gpt-6-luna').route }), null);
		assert.match(other, /Time-of-day pricing applies to DeepSeek routes only/);
	});

	it('advanced assumptions panel keeps every V3 override and stays off by default', () => {
		const state = defaultState();
		const panel = advancedPanelHTML(state, totalFor(state).result);
		for (const needle of [
			'id="hc-adv-on"',
			'Use advanced assumptions',
			'Off by default',
			'id="hc-adv-rel"',
			'id="hc-adv-cache"',
			'id="hc-adv-cachewrite"',
			'id="hc-adv-mult"',
			'id="hc-adv-watts"',
			'id="hc-adv-elec"',
			'id="hc-adv-own"',
			'id="hc-adv-fb"',
			'id="hc-adv-fbm"',
		]) {
			assert.ok(panel.includes(needle), `advanced panel keeps ${needle}`);
		}
		assert.match(panel, /Use advanced assumptions" >|data-hc-field="adv-cache" disabled/);
		assert.doesNotMatch(panel, /id="hc-adv-on" checked/);
	});
});

/* ========================================================================== */
/* 7 · Accessibility, mobile and deep links                                    */
/* ========================================================================== */

describe('A05 · Customize is accessible, mobile-friendly and deep-linkable', () => {
	it('groups are native <details>/<summary> disclosures with focus-visible styles', () => {
		assert.match(cssSource, /\.hc-group-summary:focus-visible\s*\{[^}]*outline:/);
		assert.match(cssSource, /\.hc-customize-summary:focus-visible\s*\{[^}]*outline:/);
		assert.match(cssSource, /\.hc-group-summary\s*\{[^}]*min-height:\s*48px/);
		assert.match(cssSource, /@media \(max-width: 560px\)\s*\{[\s\S]{0,400}?\.hc-customize-summary\s*\{[\s\S]{0,120}?flex-wrap:\s*wrap/);
		assert.match(cssSource, /\.hc-group-summary::-webkit-details-marker\s*\{[\s\S]{0,40}?display:\s*none/);
	});

	it('deep links open the outer disclosure and the target group', () => {
		// The primary estimator's "All models and payment options" link targets the models group.
		assert.match(pageSource, /<a href="#models" data-hc-open="models">All models and payment options ›<\/a>/);
		assert.match(pageSource, /<a href="#customize" data-hc-open="customize">Customize my setup ↓<\/a>/);
		// The click handler walks up and opens every ancestor <details>.
		assert.match(pageSource, /while \(node\) \{\s*\n\s*if \(node\.tagName === 'DETAILS'\) node\.open = true;/);
		assert.match(pageSource, /targetEl\.querySelector\('h2, h3'\)/);
	});

	it('URL state round-trips every Customize control group', () => {
		const url = '?p=solo_creator_researcher&i=heavy&b=frequent&m=gpt-6-luna&hst=CFG-05&s=1&plan=anthropic-max-plan&paid=1&adv=on,rel=1,cache=0.95,k=1.5,sup=list_price&win=peak';
		const state = decodeState(url);
		assert.equal(state.profile, 'solo_creator_researcher');
		assert.equal(state.intensity, 'heavy');
		assert.equal(state.background, 'frequent');
		assert.equal(state.route.routeKey, 'gpt-6-luna');
		assert.equal(state.hosting.id, 'CFG-05');
		assert.equal(state.subscription.enabled, true);
		assert.equal(state.subscription.planId, 'anthropic-max-plan');
		assert.equal(state.advanced.enabled, true);
		assert.equal(state.advanced.reliability, 'engineering_15');
		assert.equal(state.advanced.cacheShareOverride, 0.95);
		assert.equal(state.advanced.tokenMultiplier, 1.5);
		assert.equal(state.supporting.mode, 'list_price');
		assert.equal(state.power.priceWindow, 'peak');
		const roundTripped = decodeState(encodeState(state));
		assert.equal(encodeState(roundTripped), encodeState(state), 'encode/decode is stable');
		const a = totalFor(state).result;
		const b = totalFor(roundTripped).result;
		assert.equal(a.cost_usd.total_monthly_expected, b.cost_usd.total_monthly_expected);
	});

	it('the page source wires the Customize render regions (status, group values, windows, supporting, advanced)', () => {
		for (const needle of [
			'data-hc-customize-status',
			"q('[data-hc-customize-status]')",
			"scope.querySelectorAll('[data-hc-group-value]')",
			"q('[data-hc-windows]')",
			"q('[data-hc-supporting]')",
			"q('[data-hc-advanced]')",
			'customizeGroupValues(state, result)',
			'customizeStatus(state, result)',
			'windowPanelHTML(state, result, renderOptions)',
			'supportingPanelHTML(state, result, renderOptions)',
			'advancedPanelHTML(state, result, renderOptions)',
		]) {
			assert.ok(pageSource.includes(needle), `client script wires ${needle}`);
		}
		// Window changes set power.explicit (W1) so the window applies outside power presets.
		assert.match(pageSource, /priceWindow: value,\s*\n\s*explicit: value !== 'off_peak' \? true : state\.power\.explicit/);
		assert.ok(uiSource.includes('export function customizeStatus('));
		assert.ok(uiSource.includes('export function customizeGroupValues('));
	});
});
