/**
 * Final shipping pass — editorial promotion, Try my setup, and shared-scenario
 * consistency regression tests.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	computeResults,
	decodeState,
	defaultState,
	encodeState,
	modelChipsHTML,
	mySetupState,
	resultsLiveHTML,
	routeSummaryText,
} from '../src/lib/harness-cost-ui.js';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const UI_SOURCE = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');
const CSS_SOURCE = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');
const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';

describe('Shipping pass — shared DeepSeek scenario keeps model and results aligned', () => {
	const reported = '?p=power_user&m=deepseek-flash-peak&s=1&plan=openai-plus-plan';

	it('reported URL selects peak and the result actually prices peak', () => {
		const state = decodeState(reported);
		assert.equal(state.route.routeKey, 'deepseek-flash-peak');
		assert.equal(state.power.priceWindow, 'peak');
		const { result } = computeResults(state);
		const peak = computeResults({ ...state, route: { provider: 'deepseek', model: 'deepseek-flash', regime: 'peak', routeKey: 'deepseek-flash-peak' } }).result;
		const off = computeResults({ ...state, route: { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', routeKey: 'deepseek-flash' }, power: { ...state.power, priceWindow: 'off_peak' } }).result;
		assert.equal(result.cost_usd.total_monthly_expected, peak.cost_usd.total_monthly_expected);
		assert.ok(result.cost_usd.total_monthly_expected > off.cost_usd.total_monthly_expected, 'peak prices higher than off-peak');
	});

	it('model chip, result context and route summary all say peak', () => {
		const state = decodeState(reported);
		const { result } = computeResults(state);
		assert.match(modelChipsHTML(state), /DeepSeek V4\.1 Flash · peak hours/);
		const live = resultsLiveHTML(state, result).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
		assert.match(live, /DeepSeek V4\.1 Flash \(peak\)/);
		assert.doesNotMatch(live, /DeepSeek V4\.1 Flash \(off-peak\)/);
		assert.match(routeSummaryText(state, result).subLine, /peak/);
	});

	it('encode → decode round-trips the scenario and preserves its settings', () => {
		const state = decodeState(reported);
		const encoded = encodeState(state);
		const again = decodeState(encoded);
		assert.equal(again.route.routeKey, 'deepseek-flash-peak');
		assert.equal(again.power.priceWindow, 'peak');
		assert.equal(again.profile, 'power_user');
		assert.equal(again.subscription.enabled, true);
		assert.equal(again.subscription.planId, 'openai-plus-plan');
		assert.equal(computeResults(again).result.cost_usd.total_monthly_expected, computeResults(state).result.cost_usd.total_monthly_expected);
	});

	it('explicit win=off_peak overrides a peak model chip consistently', () => {
		const state = decodeState('?p=power_user&m=deepseek-flash-peak&win=off_peak');
		assert.equal(state.route.routeKey, 'deepseek-flash');
		assert.equal(state.power.priceWindow, 'off_peak');
		const { result } = computeResults(state);
		const live = resultsLiveHTML(state, result).replace(/<[^>]+>/g, ' ');
		assert.match(live, /DeepSeek V4\.1 Flash \(off-peak\)/);
	});

	it('win=peak with power on syncs the chip; without power it remains inert on a non-power profile', () => {
		const on = decodeState('?p=personal_assistant&pw=1&win=peak');
		assert.equal(on.route.routeKey, 'deepseek-flash-peak');
		assert.equal(on.power.priceWindow, 'peak');
		const off = decodeState('?p=personal_assistant&win=peak');
		assert.equal(off.power.explicit, false);
		const base = computeResults(defaultState()).result.cost_usd.total_monthly_expected;
		assert.equal(computeResults(off).result.cost_usd.total_monthly_expected, base, 'hidden power input stays inert without pw');
	});

	it('shared URLs keep backwards compatibility for existing route/window combinations', () => {
		for (const query of [
			'?m=deepseek-flash-peak',
			'?m=deepseek-flash&win=peak',
			'?p=power_user&i=heavy&win=mixed_uniform',
			'?p=personal_assistant&m=gpt-6-luna',
			'?p=personal_assistant&s=1&plan=openai-plus-plan',
		]) {
			const state = decodeState(query);
			const again = decodeState(encodeState(state));
			assert.equal(computeResults(again).result.cost_usd.total_monthly_expected, computeResults(state).result.cost_usd.total_monthly_expected, query);
		}
	});
});

describe('Shipping pass — Try my setup action', () => {
	it('builds Ken’s real setup from the dataset: power user, DeepSeek off-peak, ChatGPT Plus, existing computer', () => {
		const state = mySetupState();
		assert.equal(state.profile, 'power_user');
		assert.equal(state.route.routeKey, 'deepseek-flash');
		assert.equal(state.route.regime, 'off_peak');
		assert.equal(state.power.priceWindow, 'off_peak');
		assert.equal(state.subscription.enabled, true);
		assert.equal(state.subscription.planId, 'openai-plus-plan');
		assert.equal(state.hosting.id, 'CFG-02');
		const { result } = computeResults(state);
		assert.ok(result.cost_usd.total_monthly_expected > 0);
		assert.equal(result.cost_usd.fixed_subscription, 20);
	});

	it('round-trips through the shareable URL and preserves the setup', () => {
		const state = mySetupState();
		const url = encodeState(state);
		const again = decodeState(url);
		assert.equal(again.profile, 'power_user');
		assert.equal(again.subscription.enabled, true);
		assert.equal(again.subscription.planId, 'openai-plus-plan');
		assert.equal(again.hosting.id, 'CFG-02');
		assert.equal(again.route.routeKey, 'deepseek-flash');
		assert.equal(again.power.priceWindow, 'off_peak');
		assert.equal(computeResults(again).result.cost_usd.total_monthly_expected, computeResults(state).result.cost_usd.total_monthly_expected);
	});

	it('the page places the action in the editorial lead and distinguishes total cost from measured spend', () => {
		const intro = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('id="build-your-setup"'));
		assert.match(intro, /data-hc-my-setup/);
		assert.match(intro, /Try my setup/);
		assert.match(intro, /total\s+operating cost/);
		assert.match(intro, /plan \+ electricity included/);
		assert.match(intro, /My API costs averaged <strong>\$49\/month<\/strong> over 90\s*\n\s*days, excluding subscriptions and hosting\./);
		assert.match(intro, /\$20\/month ChatGPT Plus subscription/);
		assert.match(intro, /DeepSeek/);
		assert.match(intro, /<details class="hc-why" id="why-this-setup">/);
		assert.match(intro, /<summary>Why this setup works<\/summary>/);
		assert.match(PAGE_SOURCE, /harness_cost_my_setup/);
		assert.match(PAGE_SOURCE, /id="hc-setup-heading" tabindex="-1"/);
	});
});

describe('Shipping pass — editorial and mobile summary contracts', () => {
	it('rename and closing CTA are present in source', () => {
		assert.match(UI_SOURCE, /Explore other scenarios/);
		assert.match(PAGE_SOURCE, /Want to build an AI agent setup like mine\?/);
		assert.match(PAGE_SOURCE, /href="\/start\/"/);
		assert.match(PAGE_SOURCE, /href="\/blog\/best-ai-model-for-agent-work\/"/);
	});

	it('mobile summary bar carries cost, range and a breakdown action, hidden on desktop', () => {
		const mini = (CSS_SOURCE.match(/\.hc-mini \{[\s\S]*?\.hc-mini-cta \{[\s\S]*?\}/) ?? [''])[0];
		assert.match(mini, /display: none;/);
		assert.match(CSS_SOURCE, /@media \(max-width: 1099px\)[\s\S]*?position: fixed;/);
		assert.match(CSS_SOURCE, /\.hc-mini-cta/);
		assert.match(PAGE_SOURCE, /data-hc-mini/);
		assert.match(UI_SOURCE, /View full cost breakdown/i);
	});

	it('page ships the published page without noindex and includes the calculator in the sitemap', { skip: !built }, () => {
		assert.doesNotMatch(html, /<meta name="robots" content="noindex/);
		assert.match(html, /href="\/tools\/ai-harness-cost-calculator\/"/);
	});
});
