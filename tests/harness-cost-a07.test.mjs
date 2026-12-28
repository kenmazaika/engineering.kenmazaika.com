/**
 * A07 — functional consistency and addendum §9 regression tests.
 *
 * One block per required fix in the A07 card (addendum §9 → REDESIGN-SPEC §8
 * AC-9.1..9.12), plus URL/share/restore consistency. Every expected cost comes
 * from the engine (computeResults), not typed by hand; the exact figures the
 * spec names are asserted against the engine output before being compared to
 * the rendered strings.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	USAGE_OPTIONS,
	applyUsageOption,
	applyWhatIfState,
	compareHTML,
	compareIntro,
	comparisonRows,
	computeResults,
	decodeState,
	defaultState,
	encodeState,
	formatUsdWhole,
	hostingCardsHTML,
	hostingTilesHTML,
	modelChipsHTML,
	normalizeState,
	routeByKey,
	takeawaysHTML,
	usageTilesHTML,
	whatIfBlockHTML,
	whatIfs,
} from '../src/lib/harness-cost-ui.js';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const UI_SOURCE = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');

const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';

const ROUTE = (key) => {
	const r = routeByKey(key);
	return { provider: r.provider, model: r.model, regime: r.regime, routeKey: r.routeKey };
};

const computedFor = (query, overrides = {}) => {
	const state = { ...decodeState(query), ...overrides };
	const computed = computeResults(state);
	assert.equal(computed.ok, true, `${query} computes`);
	return { state: computed.state, result: computed.result };
};

const whole = (result) => formatUsdWhole(result.cost_usd.total_monthly_expected);

/* --- Visible-text helpers (mirror what a visitor sees with details closed) - */

const decodeEntities = (value) =>
	value
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');

const stripClosedDetails = (source) => {
	let out = source;
	for (let pass = 0; pass < 25; pass += 1) {
		const next = out.replace(/<details(?![^>]*\bopen\b)[^>]*>(?:(?!<details)[\s\S])*?<\/details>/g, ' ');
		if (next === out) break;
		out = next;
	}
	return out;
};

const stripHiddenElements = (source) =>
	source.replace(/<(p|div|span|section|aside|li)\b[^>]*\bhidden\b[^>]*>(?:(?!<\1[\s>])[\s\S])*?<\/\1>/g, ' ');

const stripMarkup = (source) =>
	stripHiddenElements(stripClosedDetails(source))
		.replace(/<script[\s\S]*?<\/script>/gi, ' ')
		.replace(/<(style|noscript)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ');

const toText = (source) =>
	decodeEntities(stripMarkup(source))
		.replace(/\s+/g, ' ')
		.trim();

const sectionBetween = (source, startMarker, endMarker) => {
	const start = source.indexOf(startMarker);
	assert.ok(start >= 0, `found ${startMarker}`);
	const end = source.indexOf(endMarker, start);
	assert.ok(end > start, `found ${endMarker} after ${startMarker}`);
	return source.slice(start, end);
};

/* ========================================================================== */
/* 1 · AC-9.1 Comparisons use the selected workload                            */
/* ========================================================================== */

describe('A07 · 1 · comparisons use the selected workload (AC-9.1)', () => {
	const DECK = "Same workload, same computer, same tokens — priced at each model's list rates.";

	it('the heavy scenario URL renders the computed deck with no "typical usage" anywhere in #compare', () => {
		const { state, result } = computedFor('?p=autonomous_developer&i=heavy');
		const intro = compareIntro(state, result);
		assert.equal(intro.deck, DECK);
		assert.equal(intro.heading, 'What the same work costs on other models');
		const compare = compareHTML(state, result);
		assert.ok(!/typical usage/i.test(compare));
		assert.ok(!/typical usage/i.test(PAGE_SOURCE));
		const { rows } = comparisonRows(state, result);
		const current = rows.find((r) => r.current);
		assert.ok(current, 'compare has one current row');
		assert.ok(
			Math.abs(current.total - result.cost_usd.total_monthly_expected) < 1e-9,
			'compare current row total equals the headline total',
		);
	});

	it('every usage option renders the computed deck and a current row equal to its headline total', () => {
		for (const option of USAGE_OPTIONS) {
			const state = applyUsageOption(defaultState(), option.id);
			const computed = computeResults(state);
			assert.equal(compareIntro(computed.state, computed.result).deck, DECK, `${option.id} deck`);
			const { rows } = comparisonRows(computed.state, computed.result);
			const current = rows.find((r) => r.current);
			assert.ok(current, `${option.id} current row`);
			assert.ok(
				Math.abs(current.total - computed.result.cost_usd.total_monthly_expected) < 1e-9,
				`${option.id}: compare total matches the headline total`,
			);
			assert.ok(!/typical usage/i.test(compareHTML(computed.state, computed.result)), `${option.id} copy`);
		}
	});

	it('the heavy comparison headline is $115 and its current row matches the heavy result (spec figures)', () => {
		const heavyPreset = computedFor('?p=power_user&i=heavy&pw=1');
		assert.equal(whole(heavyPreset.result), '$115');
		const { rows } = comparisonRows(heavyPreset.state, heavyPreset.result);
		const heavyCurrent = rows.find((r) => r.current);
		assert.equal(heavyCurrent.display, '$115');
		assert.ok(Math.abs(heavyCurrent.total - 114.79) < 0.05, 'heavy off-peak detail total');
		assert.ok(Math.abs(heavyCurrent.total - heavyPreset.result.cost_usd.total_monthly_expected) < 1e-9);
		// AC-9.1's own URL: heavy under the autonomous developer profile is priced on that workload.
		const heavyUrl = computedFor('?p=autonomous_developer&i=heavy');
		const urlRows = comparisonRows(heavyUrl.state, heavyUrl.result).rows;
		const urlCurrent = urlRows.find((r) => r.current);
		assert.ok(Math.abs(urlCurrent.total - heavyUrl.result.cost_usd.total_monthly_expected) < 1e-9);
		assert.notEqual(Math.round(urlCurrent.total * 100), Math.round(heavyCurrent.total * 100), 'not the everyday or other preset figure');
	});
});

/* ========================================================================== */
/* 2 · AC-9.2 Near-duplicate configuration comparisons                         */
/* ========================================================================== */

describe('A07 · 2 · no near-duplicate comparison rows (AC-9.2)', () => {
	const totalCents = (rows) => rows.map((r) => Math.round(r.total * 100));

	it('AC-9.2a: default everyday shows GPT-6.2 Sol once with the same-estimate footnote and one $91 row', () => {
		const { state, result } = computedFor('');
		const { rows } = comparisonRows(state, result);
		const sol = rows.find((r) => r.key === 'gpt-6-2-sol');
		assert.ok(sol, 'Sol row present');
		assert.equal(sol.footnote, 'Same estimate as Claude Sonnet 5.6');
		assert.equal(sol.display, '$91');
		assert.equal(rows.filter((r) => r.display === '$91').length, 1, 'exactly one $91 row');
		assert.ok(!rows.some((r) => /Claude Sonnet/.test(r.title)), 'Claude Sonnet is folded into the Sol row');
		assert.equal(rows.find((r) => r.key === 'gpt-6-luna').footnote, 'Same estimate as Claude Haiku 5.5');
		const compare = compareHTML(state, result);
		const bars = compare.slice(compare.indexOf('<ol class="hc-cmp-bars">'), compare.indexOf('</ol>'));
		assert.equal((bars.match(/data-hc-cmp-key="gpt-6-2-sol"/g) ?? []).length, 1);
		assert.equal((bars.match(/data-hc-cmp-row/g) ?? []).length, 6);
		assert.ok(!bars.includes('Claude Sonnet 5.6 ·'), 'no Claude Sonnet bar row');
	});

	it('AC-9.2b: selecting GPT-6.2 Sol removes the extra Sol row and marks the selection once', () => {
		const offpeak = computedFor('');
		const solState = { ...offpeak.state, route: ROUTE('gpt-6-2-sol') };
		const computed = computeResults(solState);
		const { rows } = comparisonRows(computed.state, computed.result);
		assert.equal(rows.filter((r) => r.current).length, 1);
		assert.equal(rows.find((r) => r.current).title, 'GPT-6.2 Sol · OpenAI');
		assert.ok(!rows.some((r) => r.key === 'gpt-6-2-sol'), 'no duplicate Sol row');
		assert.ok(!rows.some((r) => /Claude Sonnet/.test(r.title)), 'Claude Sonnet shares the Sol estimate and is hidden');
		assert.ok(rows.some((r) => r.key === 'deepseek_contrast' && r.display === '$7'), 'DeepSeek off-peak remains comparable');
		const compare = compareHTML(computed.state, computed.result);
		assert.equal((compare.match(/Your selection/g) ?? []).length, 1, 'Your selection appears once');
	});

	it('AC-9.2c: no two visible rows share an exact total, for any usage option or any selected route', () => {
		for (const option of USAGE_OPTIONS) {
			const state = applyUsageOption(defaultState(), option.id);
			const computed = computeResults(state);
			const { rows } = comparisonRows(computed.state, computed.result);
			const cents = totalCents(rows);
			assert.equal(new Set(cents).size, cents.length, `${option.id}: unique exact totals`);
		}
		for (const rk of ['deepseek-flash-peak', 'gpt-6-luna', 'gpt-6-2-sol', 'claude-haiku-5-5', 'claude-sonnet-5-6', 'glm-5-3-flash']) {
			const computed = computeResults({ ...defaultState(), route: ROUTE(rk) });
			const { rows } = comparisonRows(computed.state, computed.result);
			const cents = totalCents(rows);
			assert.equal(new Set(cents).size, cents.length, `${rk}: unique exact totals`);
		}
	});

	it('the comparison has no row whose total equals the current row unless it is the current row', () => {
		for (const option of USAGE_OPTIONS) {
			const computed = computeResults(applyUsageOption(defaultState(), option.id));
			const { rows } = comparisonRows(computed.state, computed.result);
			const current = rows.find((r) => r.current);
			const others = rows.filter((r) => !r.current);
			for (const row of others) {
				assert.notEqual(Math.round(row.total * 100), Math.round(current.total * 100), `${option.id}: ${row.key}`);
			}
		}
	});
});

/* ========================================================================== */
/* 3 · AC-9.3 What-if suggestions that change nothing                          */
/* ========================================================================== */

describe('A07 · 3 · no what-if card produces no meaningful cost change (AC-9.3)', () => {
	const beforeAfter = (state, item) => {
		const before = computeResults(state).result.cost_usd.total_monthly_expected;
		const applied = computeResults(applyWhatIfState(state, item.apply));
		assert.equal(applied.ok, true, `${item.key} applies cleanly`);
		const after = applied.result.cost_usd.total_monthly_expected;
		return { before, after };
	};

	it('AC-9.3a: power+heavy+Luna+DeepSeek-autonomous shows no $x → $x card and quotes cheaper_model $135 → $115', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash');
		assert.equal(whole(result), '$135');
		const items = whatIfs(state, result);
		assert.ok(items.length >= 1 && items.length <= 2, 'one or two cards');
		for (const item of items) {
			const { before, after } = beforeAfter(state, item);
			assert.notEqual(Math.round(before * 100), Math.round(after * 100), `${item.key} changes the exact total`);
			assert.notEqual(formatUsdWhole(before), formatUsdWhole(after), `${item.key} changes the displayed total`);
			assert.ok(Math.abs(after - before) >= 1, `${item.key} moves the total by at least $1`);
		}
		assert.ok(!items.some((i) => i.key === 'autonomous_offpeak'), 'already-satisfied autonomous off-peak card is dropped');
		const cheaper = items.find((i) => i.key === 'cheaper_model');
		assert.ok(cheaper, 'cheaper_model card is shown');
		assert.equal(cheaper.text, 'Run the same work on DeepSeek V4.1 Flash off-peak: $135 → $115 a month (same tokens held constant).');
		const block = whatIfBlockHTML(state, result);
		assert.ok(!/\$135 → \$135/.test(block), 'no equal before/after in the rendered block');
		assert.ok(block.includes('$135 → $115'), 'rendered card carries the real delta');
	});

	it('AC-9.3b: every preset × every route yields only cards that change the total and quote the applied result', () => {
		const routes = [
			'deepseek-flash', 'deepseek-flash-peak', 'gpt-6-luna', 'gpt-6-2-sol',
			'glm-5-3-flash', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'gemini-3-8-flash',
		];
		let seen = 0;
		for (const option of USAGE_OPTIONS) {
			for (const rk of routes) {
				const state = { ...applyUsageOption(defaultState(), option.id), route: ROUTE(rk) };
				const computed = computeResults(state);
				if (!computed.ok) continue;
				const before = computed.result.cost_usd.total_monthly_expected;
				const items = whatIfs(computed.state, computed.result);
				assert.ok(items.length <= 2, `${option.id}/${rk}: at most two cards`);
				const totals = [];
				for (const item of items) {
					seen += 1;
					const applied = computeResults(applyWhatIfState(computed.state, item.apply));
					const after = applied.result.cost_usd.total_monthly_expected;
					assert.notEqual(Math.round(before * 100), Math.round(after * 100), `${option.id}/${rk}/${item.key}: total changes`);
					assert.notEqual(formatUsdWhole(before), formatUsdWhole(after), `${option.id}/${rk}/${item.key}: displayed total changes`);
					assert.ok(Math.abs(after - before) >= 1, `${option.id}/${rk}/${item.key}: at least $1`);
					assert.ok(item.text.includes(`${formatUsdWhole(before)} → ${formatUsdWhole(after)} a month`), `${option.id}/${rk}/${item.key}: copy quotes the applied total: ${item.text}`);
					assert.ok(!item.text.includes(`${formatUsdWhole(before)} → ${formatUsdWhole(before)}`), `${option.id}/${rk}/${item.key}: no equal pair`);
					totals.push(Math.round(after * 100));
				}
				assert.equal(new Set(totals).size, totals.length, `${option.id}/${rk}: cards do not duplicate an outcome`);
			}
		}
		assert.ok(seen > 0, 'the matrix exercises what-if cards');
	});

	it('the default everyday state offers no what-if card at all', () => {
		const { state, result } = computedFor('');
		assert.deepEqual(whatIfs(state, result), []);
		assert.equal(whatIfBlockHTML(state, result), '');
	});
});

/* ========================================================================== */
/* 4 · AC-9.4 Repeated subscription-coverage explanations                      */
/* ========================================================================== */

describe('A07 · 4 · subscription coverage is explained once, not repeatedly (AC-9.4)', () => {
	const explanationPatterns = [
		/(?:if|when) (?:your )?plan covers/i,
		/plan (?:doesn’t|doesn't|does not) cover/i,
		/plans? (?:don’t|don't|do not) publish/i,
		/allowance not published/i,
		/included if covered/i,
		/plan allowance unverified/i,
	];

	it('interpreted source copy: the deleted duplicate strings are gone and #api-vs-subscription / FAQ remain', () => {
		const removed = [
			'Plans cover what you ask for interactively. Autonomous and background work usually stays on the API.',
			'Plans are an access route, not a discount. Plans don’t publish token allowances',
			'Estimated monthly model costs for your typical usage.',
		];
		for (const s of removed) {
			assert.ok(!PAGE_SOURCE.includes(s), `removed from page: ${s}`);
			assert.ok(!UI_SOURCE.includes(s), `removed from UI module: ${s}`);
		}
		assert.ok(PAGE_SOURCE.includes('id="api-vs-subscription"'), 'the single authoritative plan section remains');
		assert.ok(UI_SOURCE.includes('APIs vs subscriptions') || PAGE_SOURCE.includes('APIs vs subscriptions'));
	});

	it('the interactive area (controls + compare + customize + result) carries at most three coverage explanations', () => {
		if (!built) return;
		const start = html.indexOf('id="build-your-setup"');
		const end = html.indexOf('id="what-it-costs"');
		const interactive = html.slice(start, end);
		const visible = toText(interactive);
		// Count sentences that explain plan coverage (split on . ! ? and also where
		// a new clause starts after a tag/price, since the row sub follows a tag).
		const sentences = visible.split(/(?<=[.!?])\s+|\s{2,}|\s(?=\$\d)/);
		const coverage = sentences.filter((s) => explanationPatterns.some((re) => re.test(s)));
		assert.ok(coverage.length <= 3, `found ${coverage.length} coverage explanations: ${JSON.stringify(coverage)}`);
		// The remaining one in the visible interactive area is the compare CONDITIONAL row sub.
		assert.equal(coverage.length, 1);
		assert.match(coverage[0], /If your plan covers conversation work; autonomous work stays on the API\./);
		// Tag-only labels are not explanations; the legend explains CONDITIONAL once.
		const compare = toText(sectionBetween(interactive, 'id="compare"', 'id="customize"'));
		assert.ok(compare.includes('CONDITIONAL'));
	});

	it('the full-page editorial section and FAQ still carry the plan explanation', () => {
		if (!built) return;
		const apiVs = sectionBetween(html, 'id="api-vs-subscription"', 'id="forgotten-costs"');
		assert.match(toText(apiVs), /subscription is an access route, not a discount/i);
		const faq = sectionBetween(html, 'id="faq"', 'id="hc-closing-heading"');
		assert.match(toText(faq), /plan doesn’t cover unattended work/i);
	});
});

/* ========================================================================== */
/* 5 · AC-9.5 Technical workload descriptions stay out of the primary UI       */
/* ========================================================================== */

describe('A07 · 5 · no technical workload descriptions in the primary UI (AC-9.5)', () => {
	it('the visible primary area (details closed, hidden notes removed) has no decimal frequencies, tokens or sessions', () => {
		if (!built) return;
		const primary = sectionBetween(html, 'id="build-your-setup"', 'id="compare"');
		const visible = toText(primary);
		assert.doesNotMatch(visible, /\d+\.\d+ a month/);
		assert.doesNotMatch(visible, /\btokens?\b/i);
		assert.doesNotMatch(visible, /\bsessions?\b/i);
		assert.doesNotMatch(visible, /\bprojects? per month\b/i);
		assert.doesNotMatch(visible, /\d+\s*\/\s*month\s+of\s+workload/i);
		// Any "N a month" left must be a dollar figure (range or cost), not a frequency.
		const withoutMoney = visible
			.replace(/\$[\d,]+(?:\s*–\s*\$[\d,]+)?\s*\/?\s*a month/g, ' ')
			.replace(/\$[\d,]+\s*\/\s*month/g, ' ');
		const leftovers = withoutMoney.match(/\d+(?:\.\d+)?\s*a month/);
		assert.equal(leftovers, null, `unexpected frequency phrase: ${leftovers}`);
	});

	it('the assumption details remain reachable under See the numbers and Customize', () => {
		if (!built) return;
		const primary = sectionBetween(html, 'id="build-your-setup"', 'id="compare"');
		assert.ok(primary.includes('See the numbers'), 'breakdown details exist');
		const details = primary.slice(primary.indexOf('id="bill-breakdown"'));
		assert.match(details, /Detailed workload assumptions ›|hc-costblock|Price reference/, 'details carry the assumptions link or exact breakdown');
		assert.ok(html.includes('id="assumptions"'), 'assumptions live in Customize');
	});

	it('the six usage presets describe workloads without counts, tokens or sessions', () => {
		const state = defaultState();
		const tiles = usageTilesHTML(state);
		const text = decodeEntities(tiles.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
		assert.doesNotMatch(text, /\d/);
		assert.doesNotMatch(text, /token|session|per month|a month/i);
	});
});

/* ========================================================================== */
/* 6 · AC-9.6 Sensible rounding                                                */
/* ========================================================================== */

describe('A07 · 6 · user-facing costs round sensibly (AC-9.6)', () => {
	it('the six preset totals are whole dollars ($2, $7, $8, $14, $62, $115)', () => {
		const expected = { occasional: '$2', everyday: '$7', research: '$8', autonomous: '$14', power: '$62', heavy: '$115' };
		for (const [id, want] of Object.entries(expected)) {
			const computed = computeResults(applyUsageOption(defaultState(), id));
			assert.equal(formatUsdWhole(computed.result.cost_usd.total_monthly_expected), want, `${id} total`);
		}
	});

	it('the visible primary result shows whole dollars only; exact cents live in the closed details', () => {
		if (!built) return;
		const primary = sectionBetween(html, 'id="build-your-setup"', 'id="compare"');
		const visible = toText(primary);
		assert.match(visible, /\$7 \/ month/);
		assert.doesNotMatch(visible, /\$\d[\d,]*\.\d/, 'no cents in the visible primary area');
		// Range and included rows are whole dollars too.
		assert.match(visible, /Estimated range \$4 – \$11 a month/);
		// The exact figures are present in the shipped markup but inside the closed details.
		const detailsStart = primary.indexOf('id="bill-breakdown"');
		assert.ok(detailsStart > 0, 'See the numbers details exists');
		const details = primary.slice(detailsStart);
		assert.match(details, /\$6\.68/);
		assert.match(details, /\$2\.04/);
		// Nothing above the details repeats the exact total.
		assert.doesNotMatch(primary.slice(0, detailsStart), /\$6\.68|\$3\.79 – \$11\.36|\$4\.64/);
	});

	it('comparison rows, takeaways and what-if cards use whole dollars (or exact cents only when labelling a delta)', () => {
		const routes = ['deepseek-flash', 'gpt-6-2-sol', 'gpt-6-luna'];
		for (const option of USAGE_OPTIONS) {
			for (const rk of routes) {
				const computed = computeResults({ ...applyUsageOption(defaultState(), option.id), route: ROUTE(rk) });
				if (!computed.ok) continue;
				assert.doesNotMatch(takeawaysHTML(computed.state, computed.result), /\$\d[\d,]*\.\d/, `${option.id}/${rk} takeaway cents`);
				assert.doesNotMatch(whatIfBlockHTML(computed.state, computed.result), /\$\d[\d,]*\.\d/, `${option.id}/${rk} what-if cents`);
				const compare = compareHTML(computed.state, computed.result);
				const bars = compare.slice(compare.indexOf('<ol class="hc-cmp-bars">'), compare.indexOf('</ol>'));
				assert.doesNotMatch(bars, /\$\d[\d,]*\.\d/, `${option.id}/${rk} bar-row cents`);
			}
		}
	});
});

/* ========================================================================== */
/* 7 · AC-9.7 Ambiguous label "Who runs the model?"                            */
/* ========================================================================== */

describe('A07 · 7 · no ambiguous "Who runs the model?" label (AC-9.7)', () => {
	it('the string appears nowhere in src/ or the built page', () => {
		const srcDir = fileURLToPath(new URL('../src', import.meta.url));
		const files = [];
		const walk = (dir) => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				const full = `${dir}/${entry.name}`;
				if (entry.isDirectory()) walk(full);
				else if (/\.(astro|js|mjs|ts|css|md)$/.test(entry.name)) files.push(full);
			}
		};
		walk(srcDir);
		for (const file of files) {
			const text = readFileSync(file, 'utf8');
			assert.ok(!text.includes('Who runs the model?'), `${file} still says "Who runs the model?"`);
		}
		if (built) assert.ok(!html.includes('Who runs the model?'), 'built HTML carries the ambiguous label');
	});

	it('the three primary legends are the plain questions', () => {
		assert.ok(PAGE_SOURCE.includes('<legend class="hc-legend">How do you use your agent?</legend>'));
		assert.ok(PAGE_SOURCE.includes('<legend class="hc-legend">Which model?</legend>'));
		assert.ok(PAGE_SOURCE.includes('<legend class="hc-legend">Where will it run?</legend>'));
		if (built) assert.ok(html.includes('All models and payment options'), 'full list heading is the plain one');
	});
});

/* ========================================================================== */
/* 8 · AC-9.8 Harness selection no longer required, no cost effect             */
/* ========================================================================== */

describe('A07 · 8 · harness selection is gone from the primary estimator and cost-neutral (AC-9.8)', () => {
	it('the primary estimator has no harness control; the fieldset and help text are gone', () => {
		const primary = sectionBetween(PAGE_SOURCE, 'id="build-your-setup"', 'id="compare"');
		assert.ok(!/data-hc-field="harness"/.test(primary));
		assert.ok(!/name="hc-harness"/.test(primary));
		assert.ok(!primary.includes('Which harness do you run?'));
		assert.ok(!PAGE_SOURCE.includes('harnessHTML('));
		assert.ok(!PAGE_SOURCE.includes('harnessNote('));
		assert.ok(UI_SOURCE.includes('export function harnessHTML'), 'the helper stays exported for compatibility');
	});

	it('?h=hermes still decodes and every harness choice prices identically', () => {
		const base = computedFor('');
		const hermes = computedFor('?h=hermes');
		assert.equal(hermes.state.harness, 'hermes');
		assert.equal(hermes.result.cost_usd.total_monthly_expected, base.result.cost_usd.total_monthly_expected);
		assert.equal(formatUsdWhole(hermes.result.cost_usd.total_monthly_expected), '$7');
		const a = comparisonRows(base.state, base.result).rows.map((r) => [r.key, r.display, r.delta]);
		for (const h of ['openclaw', 'hermes', 'both']) {
			const computed = computedFor('', { harness: h });
			assert.equal(computed.result.cost_usd.total_monthly_expected, base.result.cost_usd.total_monthly_expected, `${h} total`);
			const rows = comparisonRows(computed.state, computed.result).rows.map((r) => [r.key, r.display, r.delta]);
			assert.deepEqual(rows, a, `${h} compare rows are unchanged`);
		}
	});

	it('both names stay in the title and #why-bills-differ still explains they cost the same per token', () => {
		if (built) assert.match(html, /<h1[^>]*>How much does it cost to run OpenClaw or Hermes\?<\/h1>/);
		const why = sectionBetween(PAGE_SOURCE, 'id="why-bills-differ"', 'id="autonomous-work"');
		assert.match(why, /OpenClaw and Hermes cost the same\s+per token\s+through the same routes/);
	});
});

/* ========================================================================== */
/* 9 · AC-9.9 / item 9 Every visible control has a purpose and updates state   */
/* ========================================================================== */

describe('A07 · 9 · visible controls have a purpose and update state (AC-9.9 / item 9)', () => {
	it('the two primary host tiles are CFG-02 and CFG-04 and price differently for the default workload', () => {
		const computed = computedFor('');
		const tiles = hostingTilesHTML(computed.state, computed.result);
		assert.match(tiles, /data-hc-field="hosting-quick"/);
		const values = [...tiles.matchAll(/value="([^"]+)" data-hc-field="hosting-quick"/g)].map((m) => m[1]);
		assert.deepEqual(values, ['CFG-02', 'CFG-04']);
		assert.ok(tiles.includes('My existing computer'));
		assert.ok(tiles.includes('A cloud VPS'));
		const existing = computed.result.cost_usd.total_monthly_expected;
		const vps = computeResults({
			...computed.state,
			hosting: { ...computed.state.hosting, id: 'CFG-04', touched: true },
		}).result.cost_usd.total_monthly_expected;
		assert.notEqual(Math.round(existing * 100), Math.round(vps * 100), 'the two host tiles change the total');
		assert.ok(Math.abs(existing - 6.68) < 0.01 && Math.abs(vps - 28.64) < 0.01);
		// CFG-01 (identical cost to CFG-02) stays available under Customize, not in the quick tiles.
		const cards = hostingCardsHTML(computed.state, ['CFG-01', 'CFG-02', 'CFG-03', 'CFG-04', 'CFG-05', 'CFG-07']);
		assert.ok(cards.includes('CFG-01'), 'CFG-01 remains a hosting option in Customize');
	});

	it('every usage preset, model chip and host tile updates the state and changes the computed result', () => {
		const baseState = defaultState();
		// Usage tiles: each option has a distinct total.
		const usageTotals = new Set();
		const tiles = usageTilesHTML(baseState);
		for (const option of USAGE_OPTIONS) {
			assert.ok(tiles.includes(`value="${option.id}"`), `usage tile for ${option.id}`);
			const next = applyUsageOption(baseState, option.id);
			assert.equal(next.profile, option.profile);
			const computed = computeResults(next);
			usageTotals.add(Math.round(computed.result.cost_usd.total_monthly_expected * 100));
		}
		assert.equal(usageTotals.size, USAGE_OPTIONS.length, 'every usage tile produces a different total');
		// Model chips: each chip is a curated route key and changes the route + total.
		const chips = modelChipsHTML(baseState);
		const chipValues = [...chips.matchAll(/value="([^"]+)" data-hc-field="route"/g)].map((m) => m[1]);
		assert.ok(chipValues.length >= 4, 'budget and premium chips are present');
		const chipTotals = new Set();
		const tieGroups = new Map();
		for (const value of chipValues) {
			const curated = routeByKey(value);
			assert.ok(curated, `chip ${value} resolves to a curated route`);
			const computed = computeResults({ ...baseState, route: ROUTE(value) });
			assert.equal(computed.state.route.routeKey, curated.routeKey, `chip ${value} updates the route`);
			const cents = Math.round(computed.result.cost_usd.total_monthly_expected * 100);
			chipTotals.add(cents);
			tieGroups.set(cents, [...(tieGroups.get(cents) ?? []), value]);
		}
		// Every chip updates state; chips that tie in price are the documented
		// same-estimate pairs (GPT-6.2 Sol / Claude Sonnet 5.6) and the compare
		// rows label the tie with a footnote instead of duplicating a row.
		assert.ok(chipTotals.size >= chipValues.length - 1, 'at most the one documented tie');
		for (const [cents, group] of tieGroups) {
			if (group.length < 2) continue;
			assert.deepEqual([...group].sort(), ['claude-sonnet-5-6', 'gpt-6-2-sol'], `tie group ${cents}`);
			const computed = computeResults({ ...baseState, route: ROUTE(group[0]) });
			const { rows } = comparisonRows(computed.state, computed.result);
			const footnotes = rows.map((r) => r.footnote ?? '').join(' ');
			assert.match(footnotes, /Same estimate as Claude Sonnet 5\.6/, 'the tie is labelled, not duplicated');
		}
		// Host tiles.
		const hostValues = [...hostingTilesHTML(baseState, computeResults(baseState).result).matchAll(/value="([^"]+)" data-hc-field="hosting-quick"/g)].map((m) => m[1]);
		const hostTotals = new Set(hostValues.map((id) => Math.round(computeResults({ ...baseState, hosting: { ...baseState.hosting, id, touched: true } }).result.cost_usd.total_monthly_expected * 100)));
		assert.equal(hostTotals.size, hostValues.length, 'every host tile produces a different total');
	});

	it('the client script handles every state field the primary controls emit', () => {
		const primary = sectionBetween(PAGE_SOURCE, 'id="build-your-setup"', 'id="compare"');
		const fields = new Set([...primary.matchAll(/data-hc-field="([^"]+)"/g)].map((m) => m[1]));
		// Server-rendered tiles are injected via helpers; add their fields from the generated markup.
		for (const m of usageTilesHTML(defaultState()).matchAll(/data-hc-field="([^"]+)"/g)) fields.add(m[1]);
		for (const m of modelChipsHTML(defaultState()).matchAll(/data-hc-field="([^"]+)"/g)) fields.add(m[1]);
		for (const m of hostingTilesHTML(defaultState(), null).matchAll(/data-hc-field="([^"]+)"/g)) fields.add(m[1]);
		assert.ok(fields.size >= 3, 'primary controls emit state fields');
		for (const field of fields) {
			assert.ok(PAGE_SOURCE.includes(`field === '${field}'`) || PAGE_SOURCE.includes(`field.startsWith('${field}`), `onFieldChange handles ${field}`);
		}
		// And the render loop recomputes everything the primary controls drive.
		assert.match(PAGE_SOURCE, /if \(regions\.usageTiles\) setHTML\(regions\.usageTiles, usageTilesHTML\(state\)\);/);
		assert.match(PAGE_SOURCE, /if \(regions\.hostingTiles\) setHTML\(regions\.hostingTiles, hostingTilesHTML\(state, result\)\);/);
		assert.match(PAGE_SOURCE, /if \(regions\.compare\) setHTML\(regions\.compare, result \? compareHTML\(state, result\) : ''\);/);
	});
});

/* ========================================================================== */
/* 11 · AC-9.10–9.12 — comparison rows, conditional plan row, single total    */
/* ========================================================================== */

describe('A07 · 11 · comparison rows, conditional plan row and one primary total (AC-9.10–9.12)', () => {
	it('AC-9.10: no visible comparison row carries the four-dimension assessment; the verdicts live in closed details', () => {
		for (const option of USAGE_OPTIONS) {
			const computed = computeResults(applyUsageOption(defaultState(), option.id));
			const compare = compareHTML(computed.state, computed.result);
			const bars = compare.slice(compare.indexOf('<ol class="hc-cmp-bars">'), compare.indexOf('</ol>'));
			for (const word of ['Capacity', 'Capability', 'Infrastructure', 'Well suited', 'Likely sufficient']) {
				assert.ok(!bars.includes(word), `${option.id}: bar rows carry no ${word}`);
			}
			const dimsTag = compare.match(/<details[^>]*data-hc-cmp-dims[^>]*>/)?.[0] ?? '';
			assert.ok(dimsTag.length > 0, `${option.id}: dims details exist`);
			assert.ok(!/\bopen\b/.test(dimsTag), `${option.id}: dims details ship closed`);
			const dims = compare.slice(compare.indexOf('data-hc-cmp-dims'));
			assert.ok(dims.includes('Is this setup a good fit?'), `${option.id}: verdicts stay reachable behind the disclosure`);
		}
	});

	it('AC-9.11: the plan row appears only when interactive use is at least the plan price and is labelled CONDITIONAL', () => {
		const rowsFor = (usageId) => {
			const computed = computeResults(applyUsageOption(defaultState(), usageId));
			return comparisonRows(computed.state, computed.result).rows;
		};
		const everyday = rowsFor('everyday');
		const plan = everyday.find((r) => r.key === 'subscription');
		assert.ok(plan, 'everyday shows the plan row');
		assert.equal(plan.evidence, 'CONDITIONAL');
		assert.equal(plan.sub, 'If your plan covers conversation work; autonomous work stays on the API.');
		assert.ok(Math.abs(plan.total - 23.42) < 0.01);
		for (const usageId of ['occasional', 'autonomous']) {
			const rows = rowsFor(usageId);
			assert.ok(!rows.some((r) => r.key === 'subscription'), `${usageId}: no plan row`);
			assert.ok(!rows.some((r) => r.evidence === 'CONDITIONAL'), `${usageId}: no CONDITIONAL row`);
		}
		const compare = compareHTML(computeResults(applyUsageOption(defaultState(), 'everyday')).state, computeResults(applyUsageOption(defaultState(), 'everyday')).result);
		const details = compare.slice(compare.indexOf('data-hc-cmp-details'));
		assert.match(details, /CONDITIONAL = assumes a plan covers conversation work/, 'legend defines CONDITIONAL once');
	});

	it('AC-9.12: the default total appears once as $7; exact figures only inside the closed See the numbers details', () => {
		if (!built) return;
		const primary = sectionBetween(html, 'id="build-your-setup"', 'id="compare"');
		const detailsStart = primary.indexOf('id="bill-breakdown"');
		const visibleAbove = toText(primary.slice(0, detailsStart));
		const visibleAll = toText(primary);
		assert.equal((visibleAll.match(/\$7\b/g) ?? []).length, 1, 'default total appears once in the primary area');
		assert.match(visibleAbove, /\$7 \/ month/);
		for (const exact of ['$6.68', '$4.64', '$2.04', '$3.79 – $11.36']) {
			assert.ok(!visibleAll.includes(exact), `exact figure ${exact} is not visible with details closed`);
		}
		// The exact total, model cost and electricity sit inside See the numbers;
		// the exact range is in the closed compare / route details (or not in the
		// primary area at all, per AC-9.12's "or not at all before opening").
		for (const exact of ['$6.68', '$4.64', '$2.04']) {
			assert.ok(primary.slice(detailsStart).includes(exact), `exact figure ${exact} is present inside See the numbers`);
		}
		const range = '$3.79 – $11.36';
		if (visibleAll.includes(range)) {
			assert.ok(primary.slice(detailsStart).includes(range), 'the exact range is inside See the numbers when shown at all');
		} else {
			assert.ok(html.includes(range), 'the exact range is still available in the page markup (research table / compare details)');
		}
	});
});

/* ========================================================================== */
/* 10 · URL / share / restored state renders consistent results                */
/* ========================================================================== */

describe('A07 · 10 · URL, share and restored state render the same result (item 10)', () => {
	const snapshot = (state) => {
		const computed = computeResults(state);
		assert.equal(computed.ok, true, 'state computes');
		const { rows } = comparisonRows(computed.state, computed.result);
		const intro = compareIntro(computed.state, computed.result);
		return {
			total: Math.round(computed.result.cost_usd.total_monthly_expected * 100),
			takeaways: takeawaysHTML(computed.state, computed.result),
			whatifs: whatIfs(computed.state, computed.result).map((i) => [i.key, i.text]),
			comparison: rows.map((r) => [r.key, Math.round(r.total * 100), r.delta, r.current, r.footnote, r.title]),
			deck: intro.deck,
			heading: intro.heading,
		};
	};

	const roundtrip = (state) => {
		const qs = encodeState(state);
		const decoded = decodeState(qs);
		return { qs, decoded };
	};

	it('encode → decode round-trips every usage preset with identical totals, comparisons, takeaways and what-ifs', () => {
		for (const option of USAGE_OPTIONS) {
			const state = applyUsageOption(defaultState(), option.id);
			const { qs, decoded } = roundtrip(state);
			assert.equal(encodeState(decoded), qs, `${option.id}: encoding is stable`);
			assert.deepEqual(snapshot(decoded), snapshot(state), `${option.id}: restored state renders the same result`);
		}
	});

	it('a deep scenario URL (split models, power mode, heavy) round-trips and re-renders the same comparison', () => {
		const state = decodeState('?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash');
		const { qs, decoded } = roundtrip(state);
		assert.equal(qs, '?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash');
		assert.deepEqual(snapshot(decoded), snapshot(state));
		assert.equal(snapshot(decoded).total, Math.round(135.49 * 100));
		// Changing the usage option then sharing keeps the new workload everywhere.
		const changed = applyUsageOption(decoded, 'everyday');
		const shared = decodeState(encodeState(changed));
		assert.equal(snapshot(shared).total, snapshot(changed).total);
		assert.notDeepEqual(snapshot(shared).comparison, snapshot(state).comparison, 'the comparison follows the new workload');
	});

	it('applying a what-if changes the shared URL and reloading restores the applied total and comparison', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash');
		const card = whatIfs(state, result).find((i) => i.key === 'cheaper_model');
		const applied = applyWhatIfState(state, card.apply);
		const afterTotal = computeResults(applied).result.cost_usd.total_monthly_expected;
		const decoded = decodeState(encodeState(applied));
		assert.equal(Math.round(computeResults(decoded).result.cost_usd.total_monthly_expected * 100), Math.round(afterTotal * 100));
		assert.equal(formatUsdWhole(afterTotal), '$115');
		assert.deepEqual(snapshot(decoded), snapshot(applied));
		// No stale comparison: the restored comparison's current row quotes the applied total.
		const rows = comparisonRows(computeResults(decoded).state, computeResults(decoded).result).rows;
		const current = rows.find((r) => r.current);
		assert.equal(Math.round(current.total * 100), Math.round(afterTotal * 100));
	});

	it('a state restored from local storage (normalized sans notices) renders the same result as the live state', () => {
		const state = decodeState('?p=research&m=deepseek-flash-peak&hst=CFG-04');
		const stored = JSON.parse(JSON.stringify({ ...state, notices: undefined }));
		const restored = normalizeState(stored);
		restored.notices = ['We restored your last setup from this browser.'];
		assert.deepEqual(snapshot(restored), snapshot(state));
	});

	it('a malformed or unknown link falls back safely and still renders a consistent comparison', () => {
		for (const q of ['?p=nonsense&m=unknown-model', '?oops=1', '?p=power_user&i=heavy&m=gpt-2-old', '']) {
			const state = decodeState(q);
			const computed = computeResults(state);
			assert.equal(computed.ok, true, `${q || '(empty)'} still computes`);
			const { rows } = comparisonRows(computed.state, computed.result);
			const current = rows.find((r) => r.current);
			assert.ok(current, `${q || '(empty)'}: comparison has a current row`);
			assert.equal(Math.round(current.total * 100), Math.round(computed.result.cost_usd.total_monthly_expected * 100));
			const cents = rows.map((r) => Math.round(r.total * 100));
			assert.equal(new Set(cents).size, cents.length, `${q || '(empty)'}: no duplicate rows`);
		}
	});

	it('the built page ships the same default state the URL decoder produces', () => {
		if (!built) return;
		const primary = sectionBetween(html, 'id="build-your-setup"', 'id="compare"');
		const decoded = computedFor('');
		assert.ok(primary.includes(`<span data-hc-total>${whole(decoded.result)}</span>`), 'SSR total matches decoded default');
		assert.ok(primary.includes(`data-hc-cmp-total="${Math.round(decoded.result.cost_usd.total_monthly_expected * 100)}"`) || primary.includes('Estimated monthly cost'));
	});
});
