/**
 * A06 — simplified breakdown, recommendations and editorial hierarchy tests.
 *
 * Pins the addendum §7–§8/§10 outcomes:
 *   - the default result shows four recognizable categories, one cost-driver
 *     sentence, one or two takeaways and at most two what-if cards; per-activity
 *     detail and exact cents stay inside "See the numbers";
 *   - recommendations() follows REDESIGN-SPEC §7.2 with engine-derived numbers
 *     and no quality/coverage/reliability claims;
 *   - whatIfs() guards (no-change, already-satisfied, dedupe, cap 2, total-based
 *     copy) follow §7.4;
 *   - the editorial order, measured card, research content, SEO metadata and
 *     unlisted state survive in the built page.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	applyUsageOption,
	applyWhatIfState,
	breakdownHTML,
	computeResults,
	decodeState,
	defaultState,
	formatUsdWhole,
	includedHTML,
	measuredCardHTML,
	recommendations,
	resultsBodyHTML,
	resultsDetailHTML,
	takeawaysHTML,
	whatIfBlockHTML,
	whatIfHTML,
	whatIfs,
} from '../src/lib/harness-cost-ui.js';
import { faqEntries } from '../src/lib/harness-cost-ui.js';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const UI_SOURCE = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');

const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';

const decodeEntities = (value) =>
	value
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
const stripScripts = (value) => value.replace(/<script[\s\S]*?<\/script>/gi, '');
const toText = (source) =>
	decodeEntities(
		stripScripts(source)
			.replace(/<(style|noscript)[\s\S]*?<\/\1>/gi, ' ')
			.replace(/<[^>]+>/g, ' ')
			.replace(/\s+/g, ' '),
	);
const visibleText = built ? toText(html) : '';

const computedFor = (query) => {
	const state = decodeState(query);
	const computed = computeResults(state);
	assert.equal(computed.ok, true, `${query} computes`);
	return { state, result: computed.result };
};

/* -------------------------------------------------------------------------- */
/* 1 · Default breakdown: four categories, driver, detail inside the details   */
/* -------------------------------------------------------------------------- */

describe('A06 · simplified breakdown in the result panel', () => {
	it('the result panel surface carries the only monthly total, in whole dollars', () => {
		const { state, result } = computedFor('');
		const body = resultsBodyHTML(state, result);
		const live = body.slice(0, body.indexOf('<div class="hc-costblock">'));
		assert.match(live, /\$7<\/span> <span class="hc-total-unit">\/ month</);
		assert.doesNotMatch(live, /\$\d+\.\d/, 'no cents in the primary live block');
		// The four recognizable categories (CD-4.8) are in the included block.
		const included = includedHTML(state, result);
		for (const label of ['Model usage', 'Subscriptions', 'Hosting &amp; electricity', 'Additional services']) {
			assert.ok(included.includes(label), `included block has ${label}`);
		}
		assert.match(included, /What’s included/);
		// ...and the categories are not repeated inside the details table.
		assert.doesNotMatch(body.slice(body.indexOf('<div class="hc-costblock">')), /Hosting &amp; electricity/);
	});

	it('per-activity detail and exact cents live inside See the numbers, not the default view', () => {
		const { state, result } = computedFor('');
		const detail = resultsDetailHTML(state, result);
		assert.match(detail, /Total monthly cost of ownership/);
		assert.match(detail, /\$6\.68/);
		assert.match(detail, /Detailed workload assumptions ›/);
		// The "Your typical usage" box with decimal counts is deleted (CD-8.10).
		assert.doesNotMatch(detail, /Your typical usage/);
		assert.match(PAGE_SOURCE, /<div data-hc-results-detail set:html=\{resultsDetailHTML\(state, result\)\}><\/div>/);
	});

	it('a 7.3-projects-per-month style frequency never appears in the default result panel', () => {
		const { state, result } = computedFor('?p=power_user');
		const live = resultsBodyHTML(state, result);
		const panel = live.slice(0, live.indexOf('data-hc-results-detail'));
		assert.doesNotMatch(panel, /\d+\.\d+ a month/);
		assert.doesNotMatch(panel, /tokens|sessions/i);
	});

	it('the what-if cards are no longer duplicated inside the breakdown', () => {
		const { state, result } = computedFor('?p=power_user');
		const breakdown = breakdownHTML(state, result);
		assert.doesNotMatch(breakdown, /data-hc-whatifs|data-hc-whatif-card/);
		assert.match(breakdown, /Autonomous work/);
	});

	it('the result panel renders takeaways and what-if regions, rebuilt on every render', () => {
		assert.match(PAGE_SOURCE, /data-hc-takeaways set:html=\{takeawaysHTML\(state, result\)\}/);
		assert.match(PAGE_SOURCE, /data-hc-whatif-block set:html=\{whatIfBlockHTML\(state, result\)\}/);
		assert.match(PAGE_SOURCE, /regions\.takeaways\) setHTML\(regions\.takeaways, result \? takeawaysHTML/);
		assert.match(PAGE_SOURCE, /regions\.whatifBlock\) setHTML\(regions\.whatifBlock, result \? whatIfBlockHTML/);
	});
});

/* -------------------------------------------------------------------------- */
/* 2 · Recommendations (CD-4.30, REDESIGN-SPEC §7.2)                           */
/* -------------------------------------------------------------------------- */

describe('A06 · recommendations', () => {
	const keysFor = (query) => {
		const { state, result } = computedFor(query);
		return recommendations(state, result).map((r) => r.key);
	};

	for (const [id, expected] of [
		['occasional', ['existing_computer']],
		['everyday', ['existing_computer']],
		['research', ['existing_computer']],
		['autonomous', ['autonomous_cheapest', 'existing_computer']],
		['power', ['autonomous_cheapest', 'existing_computer']],
		['heavy', ['autonomous_cheapest', 'existing_computer']],
	]) {
		it(`${id} → ${expected.join(' + ')}`, () => {
			const state = applyUsageOption(defaultState(), id);
			const { result } = computeResults(state);
			assert.deepEqual(
				recommendations(state, result).map((r) => r.key),
				expected,
			);
		});
	}

	it('never returns more than two takeaways', () => {
		for (const id of ['occasional', 'everyday', 'research', 'autonomous', 'power', 'heavy']) {
			const state = applyUsageOption(defaultState(), id);
			const { result } = computeResults(state);
			assert.ok(recommendations(state, result).length <= 2);
		}
		for (const query of ['?hst=CFG-04', '?m=gpt-6-2-sol', '?p=power_user&i=heavy&win=peak', '?p=personal_assistant&s=1&plan=openai-plus-plan']) {
			const { state, result } = computedFor(query);
			assert.ok(recommendations(state, result).length <= 2, query);
		}
	});

	it('autonomous-heavy DeepSeek off-peak work gets the cheapest-route takeaway with the engine ratio', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy');
		const items = recommendations(state, result);
		assert.equal(items[0].key, 'autonomous_cheapest');
		// 2399.71 / 114.79 = 20.9 → "21×" (same tokens on GPT-6.2 Sol off this state).
		// A10 (m2): the driver sentence above the takeaways already says "Autonomous
		// work is 59% of your estimated model bill.", so the takeaway no longer
		// repeats the share.
		assert.doesNotMatch(items[0].text, /59% of your model bill/, 'share is not stated twice');
		assert.match(items[0].text, /^DeepSeek V4\.1 Flash is the cheapest route here — about 21× less than GPT-6\.2 Sol for the same tokens\.$/);
		assert.match(items[1].text, /Your existing computer is enough for this workload: hosting adds only \$2 a month of electricity\./);
	});

	it('a premium model gets the price-difference takeaway and no quality claim', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&m=gpt-6-2-sol');
		const items = recommendations(state, result);
		assert.deepEqual(items.map((i) => i.key), ['premium_route', 'autonomous_generic']);
		assert.match(items[0].text, /You picked a premium model: about 21× what the same work costs on DeepSeek V4\.1 Flash off-peak\./);
		// A10 (m2): the share is already in the driver sentence; the takeaway keeps the point.
		assert.equal(items[1].text, 'Autonomous work is the part where the model choice matters most.');
		assert.doesNotMatch(items[1].text, /62%/);
		for (const item of items) {
			assert.doesNotMatch(item.text, /\b(quality|reliable|reliability|guarantee|best)\b/i, 'no unsupported quality/coverage/reliability claim');
		}
	});

	it('a cloud VPS gets the hosting takeaway; an existing computer removes it', () => {
		const vps = computedFor('?hst=CFG-04');
		const items = recommendations(vps.state, vps.result);
		assert.deepEqual(items.map((i) => i.key), ['hosting_biggest']);
		assert.match(items[0].text, /Hosting is 84% of your monthly bill — the line you control most\./);
	});

	it('a plan adds the subscription-plus-API takeaway with whole dollars', () => {
		const { state, result } = computedFor('?p=personal_assistant&s=1&plan=openai-plus-plan');
		const items = recommendations(state, result);
		assert.deepEqual(items.map((i) => i.key), ['subscription_plus_api', 'existing_computer']);
		// A10 (m4): the headline eyebrow says "Assuming your plan covers
		// conversations", so the takeaway only adds the part it leaves out.
		assert.equal(
			items[0].text,
			'Autonomous work stays on the API. This estimate is $23 a month, of which $3 is on top of the plan.',
		);
		assert.doesNotMatch(items[0].text, /can cover your conversations/);
	});

	it('peak-hour DeepSeek pricing gets the off-peak saving takeaway', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&win=peak');
		const items = recommendations(state, result);
		const peak = items.find((i) => i.key === 'deepseek_peak');
		assert.ok(peak, 'deepseek_peak fires');
		assert.match(peak.text, /Peak-hour DeepSeek pricing is double off-peak\. The same work off-peak is about 50% less\./);
	});

	it('every takeaway is whole dollars and renders in the What this means for you block', () => {
		for (const query of ['', '?p=power_user', '?p=power_user&i=heavy&m=gpt-6-2-sol', '?hst=CFG-04', '?s=1&plan=openai-plus-plan']) {
			const { state, result } = computedFor(query);
			for (const item of recommendations(state, result)) {
				assert.doesNotMatch(item.text, /\$\d+\.\d/, `${query} has cents: ${item.text}`);
			}
		}
		const { state, result } = computedFor('?p=power_user');
		const block = takeawaysHTML(state, result);
		assert.match(block, /<h3 class="hc-sub-heading">What this means for you<\/h3>/);
		assert.match(block, /data-hc-takeaway="autonomous_cheapest"/);
		assert.match(block, /data-hc-takeaway="existing_computer"/);
	});
});

/* -------------------------------------------------------------------------- */
/* 3 · What-if guards (REDESIGN-SPEC §7.4)                                     */
/* -------------------------------------------------------------------------- */

describe('A06 · what-if guards', () => {
	it('the default everyday state renders no what-if card at all', () => {
		const { state, result } = computedFor('');
		assert.deepEqual(whatIfs(state, result), []);
		assert.equal(whatIfHTML(state, result), '');
		assert.equal(whatIfBlockHTML(state, result), '');
	});

	it('no card changes the total by less than $1, for every preset × other route', () => {
		const routes = ['deepseek-flash', 'deepseek-flash-peak', 'gpt-6-luna', 'glm-5-3-flash', 'gemini-3-8-flash', 'gpt-6-2-sol', 'claude-sonnet-5-6'];
		for (const id of ['occasional', 'everyday', 'research', 'autonomous', 'power', 'heavy']) {
			for (const route of routes) {
				const state = applyUsageOption(defaultState({ route: null }), id);
				const withRoute = { ...state, route: decodeState(`?m=${route}`).route };
				const computed = computeResults(withRoute);
				if (!computed.ok) continue;
				const total = computed.result.cost_usd.total_monthly_expected;
				for (const item of whatIfs(withRoute, computed.result)) {
					assert.ok(Math.abs(item.total - total) >= 1, `${id}/${route}/${item.key} moves ${total} → ${item.total}`);
					// the quoted whole-dollar after value is the applied total
					const applied = computeResults(applyWhatIfState(withRoute, item.apply));
					assert.equal(applied.ok, true);
					const afterWhole = formatUsdWhole(applied.result.cost_usd.total_monthly_expected);
					assert.ok(item.text.includes(`→ ${afterWhole} a month`), `${item.key} quotes ${afterWhole}: ${item.text}`);
					assert.ok(item.text.includes(`${formatUsdWhole(total)} →`), `${item.key} quotes the current total: ${item.text}`);
				}
			}
		}
	});

	it('drops the deeper autonomous-model card when autonomous work already runs on DeepSeek off-peak', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&m=gpt-6-luna&pw=1&am=deepseek-flash');
		const items = whatIfs(state, result);
		assert.ok(!items.some((i) => i.key === 'autonomous_offpeak'), 'no already-satisfied card');
		const cheaper = items.find((i) => i.key === 'cheaper_model');
		assert.ok(cheaper, 'cheaper_model survives');
		assert.equal(cheaper.text, 'Run the same work on DeepSeek V4.1 Flash off-peak: $135 → $115 a month (same tokens held constant).');
		// No card shows the same number on both sides.
		for (const item of items) {
			const m = item.text.match(/\$([\d,]+) → \$([\d,]+)/);
			assert.ok(m, `total pair present: ${item.text}`);
			assert.notEqual(m[1], m[2], `no no-change card: ${item.text}`);
		}
	});

	it('at most two cards, deduped by candidate total, in the documented order', () => {
		const heavy = computedFor('?p=power_user&i=heavy');
		const items = whatIfs(heavy.state, heavy.result);
		assert.ok(items.length <= 2);
		assert.deepEqual(items.map((i) => i.key), ['double_autonomous', 'all_offpeak_continuous']);
		assert.equal(items[0].text, 'Double just your autonomous workload: $115 → $220 a month (same prices, twice the autonomous work).');
		assert.equal(
			items[1].text,
			'If workers ran through peak and off-peak all week: $115 → $138 a month (uniform weekly pricing assumption, same tokens held constant).',
		);
		const seen = new Set(items.map((i) => i.total.toFixed(2)));
		assert.equal(seen.size, items.length, 'candidate totals differ');
		// Cap is also applied when three or more candidates exist (heavy + premium route).
		const sol = computedFor('?p=power_user&i=heavy&m=gpt-6-2-sol');
		assert.equal(whatIfs(sol.state, sol.result).length, 2);
	});

	it('the block heading appears only when a card is rendered', () => {
		const heavy = computedFor('?p=power_user&i=heavy');
		const block = whatIfBlockHTML(heavy.state, heavy.result);
		assert.match(block, /<h3 class="hc-sub-heading">Explore other scenarios<\/h3>/);
		assert.match(block, /data-hc-whatifs/);
		assert.equal((block.match(/data-hc-whatif-card=/g) ?? []).length, 2);
	});

	it('a card that would repeat the same scenario the state already has is dropped', () => {
		// Every deal on DeepSeek off-peak already: no cheaper_model, no all_offpeak.
		const { state, result } = computedFor('?p=power_user');
		const keys = whatIfs(state, result).map((i) => i.key);
		assert.ok(!keys.includes('cheaper_model'));
		assert.ok(!keys.includes('all_offpeak'));
		assert.ok(!keys.includes('autonomous_offpeak'));
	});
});

/* -------------------------------------------------------------------------- */
/* 4 · Editorial hierarchy, research and unlisted preservation (built page)     */
/* -------------------------------------------------------------------------- */

describe('A06 · editorial hierarchy (built page)', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
	const ORDER = [
		'the-answer',
		'my-setup',
		'build-your-setup',
		'compare',
		'customize',
		'what-it-costs',
		'why-bills-differ',
		'autonomous-work',
		'caching',
		'api-vs-subscription',
		'forgotten-costs',
		'suitability',
		'reference',
		'how-built',
		'limitations',
		'faq',
	];

	it('sections appear in the redesigned order: intro → tool → usage examples → research → reference/method → FAQ', () => {
		const positions = ORDER.map((id) => [id, html.indexOf(`id="${id}"`)]);
		for (const [id, at] of positions) assert.ok(at > 0, `#${id} present`);
		for (let i = 1; i < positions.length; i += 1) {
			assert.ok(positions[i][1] > positions[i - 1][1], `#${positions[i][0]} follows #${positions[i - 1][0]}`);
		}
	});

	it('the editorial lead carries the visible story, measured average, setup and Try my setup action', () => {
		const intro = visibleText;
		for (const needle of [
			'Using DeepSeek, you can run OpenClaw or Hermes for roughly $6–$200 a month',
			'depending on your workload. Heavy agent workloads on premium APIs can cost thousands.',
			'When I started using AI agents, I was worried about runaway API bills.',
			'From what I’ve seen, many OpenClaw and Hermes power users have converged on a similar setup',
			'$20/month ChatGPT Plus subscription',
			'That’s roughly how I run my agents today.',
			'My API costs averaged $49/month over 90 days, excluding subscriptions and hosting.',
			'Try my setup',
			'Why this setup works',
			'Use the calculator to explore what different configurations might cost for your own workload.',
		]) {
			assert.ok(intro.includes(needle), `editorial lead contains ${needle}`);
		}
		assert.ok(visibleText.includes('At the December 2026 run rate (first 23 days), API model spending was $131 a month.'));
		assert.ok(visibleText.includes('reconstructed from my local OpenClaw and Hermes ledgers at dated list prices'));
	});

	it('preserves the substantive research content and the CD-8.3 sentence', () => {
		for (const needle of [
			'What it costs to run a harness',
			'Why two people running the same harness have different bills',
			'Why autonomous work changes the economics',
			'How caching changes the bill',
			'APIs vs subscriptions: what you’re buying',
			'Costs people forget',
			'Is the model good enough for the job?',
			'Limits and what this estimate leaves out',
			'Price reference',
			'How these estimates were built',
			'Questions people ask',
			'$7.59',
			'$7.08',
			'$5.24',
			'43 GB',
			'$1.51',
			'$2.95',
			'$3.81',
			'0.56×',
			'2.19×',
			'1,994 searches',
			'asks what your agent does with it, not how long it is switched on',
		]) {
			assert.ok(visibleText.includes(needle), `research content preserved: ${needle}`);
		}
		assert.match(visibleText, /25th.90th percentile of real runs/);
		assert.match(visibleText, /Not modelled/);
	});

	it('keeps SEO metadata and JSON-LD and publishes the calculator', () => {
		assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
		assert.equal(decodeEntities(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? ''), 'AI Harness Cost Calculator: OpenClaw & Hermes');
		assert.match(html, /rel="canonical" href="https:\/\/notesfromtheloop\.com\/tools\/ai-harness-cost-calculator\/"/);
		assert.doesNotMatch(html, /<meta name="robots" content="noindex/);
		assert.match(html, /"@type":"WebApplication"/);
		assert.match(html, /"@type":"FAQPage"/);
		assert.equal(faqEntries().length, 6);
		const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).flat();
		const faq = blocks.find((b) => b['@type'] === 'FAQPage');
		assert.deepEqual(
			faq.mainEntity.map((q) => q.name),
			faqEntries().map((e) => e.question),
		);
		// Published: the page is linked by the site navigation and listed in the sitemap.
		assert.ok((html.match(/href="\/tools\/ai-harness-cost-calculator\/"/g) ?? []).length >= 1);
		const sitemapPath = fileURLToPath(new URL('../dist/sitemap-0.xml', import.meta.url));
		if (existsSync(sitemapPath)) {
			assert.ok(readFileSync(sitemapPath, 'utf8').includes('https://notesfromtheloop.com/tools/ai-harness-cost-calculator/'));
		}
	});

	it('the carried-over hero and default result blocks are in the built page', () => {
		assert.match(html, /tool-masthead-img/);
		assert.ok(visibleText.includes('What’s included'));
		assert.ok(visibleText.includes('What this means for you'));
		assert.ok(!visibleText.includes('Your typical usage'), 'the redundant usage box is deleted');
	});
});

/* -------------------------------------------------------------------------- */
/* 5 · Duplicate subscription and explanatory copy removed                     */
/* -------------------------------------------------------------------------- */

describe('A06 · duplicate subscription copy removed', () => {
	it('the deleted subscription and usage explanations are gone from the UI module', () => {
		for (const deleted of [
			'Autonomous and background work usually stays on the API',
			'We only treat a plan as covering your conversations',
			'Your typical usage',
			'Plans are an access route, not a discount. Plans don’t publish token allowances',
			'Conditional estimate · if the plan covers conversations',
		]) {
			assert.ok(!UI_SOURCE.includes(deleted), `deleted from UI module: ${deleted}`);
		}
		assert.ok(!PAGE_SOURCE.includes('Plans cover what you ask for interactively. Autonomous'), 'old subscription help deleted from the page');
	});

	it('keeps one inline plan explanation, the row sub and the editorial section', () => {
		// CD-6.95 (in the page) is the single inline explanation inside Customize.
		const inline = PAGE_SOURCE.match(/Plans cover what you ask for interactively/g) ?? [];
		assert.equal(inline.length, 1, 'one inline subscription explanation');
		assert.match(PAGE_SOURCE, /We count a plan as covering conversations only — never/);
		assert.match(PAGE_SOURCE, /id="api-vs-subscription"/);
		assert.match(PAGE_SOURCE, /A subscription is an access route, not a discount/);
		if (built) {
			assert.ok(visibleText.includes('APIs vs subscriptions: what you’re buying'));
			// The compare row sub still explains the conditional plan row once.
			const subs = visibleText.match(/If your plan covers conversation work; autonomous work stays on the API\./g) ?? [];
			assert.ok(subs.length <= 2, `plan row sub appears at most twice (bar + table), got ${subs.length}`);
		}
	});
});
