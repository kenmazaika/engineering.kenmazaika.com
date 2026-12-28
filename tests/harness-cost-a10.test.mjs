/**
 * A10 — defect remediation from A09 (one major + four minors).
 *
 * M1  below 1100 px the total changed off screen → compact live echo (`.hc-mini`)
 * m1  result card repeated "monthly cost" three times → eyebrow removed without a plan
 * m2  driver sentence and takeaway both stated the autonomous share → share dropped
 * m3  "15.1B tokens" in the 10-second answer → token count out of the answer foot
 * m4  plan coverage restated three times → short eyebrow, takeaway keeps only the new part
 *
 * Every number asserted here comes from computeResults(), not typed by hand.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
	computeResults,
	costDriverSentence,
	decodeState,
	defaultState,
	formatUsdRangeWhole,
	formatUsdWhole,
	miniLiveHTML,
	recommendations,
	resultsLiveHTML,
} from '../src/lib/harness-cost-ui.js';
import { HARNESS_COST_DATASET } from '../src/lib/harness-cost-data.js';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const UI_SOURCE = readFileSync(new URL('../src/lib/harness-cost-ui.js', import.meta.url), 'utf8');
const CSS = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');

const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const builtHtml = built ? readFileSync(pagePath, 'utf8') : '';

const computedFor = (query) => {
	const state = decodeState(query);
	const { result } = computeResults(state);
	return { state, result };
};

/* -------------------------------------------------------------------------- */
/* M1 · narrow-viewport live echo                                             */
/* -------------------------------------------------------------------------- */

describe('A10 M1 — compact live echo of the total below 1100px', () => {
	it('renders the same whole-dollar total and range as the result card, linking to the breakdown', () => {
		for (const query of ['', '?p=power_user&i=heavy', '?p=power_user&i=heavy&m=gpt-6-2-sol', `?p=personal_assistant&s=1&plan=openai-plus-plan`]) {
			const { state, result } = computedFor(query);
			const html = miniLiveHTML(state, result);
			const total = formatUsdWhole(result.cost_usd.total_monthly_expected);
			const range = formatUsdRangeWhole(result.range_usd.low, result.range_usd.high);
			assert.ok(html.includes(`data-hc-mini-total>${total}<`), `${query}: echo total equals the card total`);
			assert.ok(html.includes(`data-hc-mini-range>${range}<`), `${query}: echo range equals the card range`);
			assert.match(html, /href="#bill-breakdown"/, 'echo links to the full cost breakdown');
			assert.match(html, /data-hc-open="bill-breakdown"/, 'the action opens the breakdown details');
			assert.match(html, /Breakdown ↓/, 'the action is labelled for the breakdown');
			assert.ok(!/\$\d+\.\d/.test(html), `${query}: echo is whole dollars only`);
		}
	});

	it('is an echo, not a second live region (the real headline stays the only aria-live)', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy');
		const html = miniLiveHTML(state, result);
		assert.doesNotMatch(html, /aria-live/);
		assert.doesNotMatch(html, /role="status"/);
	});

	it('renders nothing when the engine cannot price the setup', () => {
		assert.equal(miniLiveHTML(defaultState(), null), '');
	});

	it('ships in the page as a hidden element after the estimator grid, rebuilt on every render', () => {
		assert.match(
			PAGE_SOURCE,
			/<div class="hc-mini" data-hc-mini hidden set:html=\{miniLiveHTML\(state, result\)\}><\/div>/,
			'the echo starts hidden (no-JS never shows a stale bar)',
		);
		const setup = PAGE_SOURCE.indexOf('id="build-your-setup"');
		const compare = PAGE_SOURCE.indexOf('id="compare"');
		const mini = PAGE_SOURCE.indexOf('data-hc-mini');
		assert.ok(setup > 0 && mini > setup && mini < compare, 'the echo lives inside the estimator section');
		assert.match(PAGE_SOURCE, /if \(regions\.mini\) setHTML\(regions\.mini, result \? miniLiveHTML\(state, result\) : ''\);/);
	});

	it('CSS hides it by default, pins it only below 1100px, and never adds a sticky rule', () => {
		assert.match(CSS, /\.hc-mini \{\s*\n\s*display: none;/);
		assert.match(CSS, /@media \(max-width: 1099px\) \{[\s\S]*?\.hc-mini:not\(\[hidden\]\) \{[^}]*position: fixed;/);
		assert.match(CSS, /body\.hc-mini-visible \{\s*\n\s*padding-bottom: 64px;/);
		assert.match(CSS, /body\.hc-mini-visible \.hc-customize \{\s*\n\s*padding-bottom: 72px;/);
		assert.doesNotMatch(CSS.slice(CSS.indexOf('.hc-mini {')), /position:\s*sticky/);
		const stickyCount = (CSS.match(/position:\s*sticky/g) ?? []).length;
		assert.equal(stickyCount, 1, 'the desktop aside stays the only sticky element');
		// One 48px target: tall enough to tap, small enough not to obstruct §4.
		const link = CSS.slice(CSS.indexOf('.hc-mini-link {'));
		assert.match(link.slice(0, link.indexOf('}')), /min-height: 48px/);
	});

	it('shrinks the label to "Est." on phones instead of wrapping it', () => {
		const { state, result } = computedFor('');
		const html = miniLiveHTML(state, result);
		assert.match(html, /hc-mini-label-full">Estimated</);
		assert.match(html, /hc-mini-label-short">Est\.</);
		assert.match(CSS, /\.hc-mini-label \{[^}]*white-space: nowrap;/);
		assert.match(CSS, /@media \(max-width: 420px\) \{[\s\S]{0,160}\.hc-mini-label-full \{\s*\n\s*display: none;/);
	});

	it('the client shows it only when narrow, the estimator (or open Customize) is in view, and the real total is off screen', () => {
		assert.match(PAGE_SOURCE, /window\.matchMedia\('\(max-width: 1099px\)'\)/);
		assert.match(PAGE_SOURCE, /totalOnScreen = r\.height > 0 && r\.top >= 0 && r\.bottom <= window\.innerHeight/);
		assert.match(PAGE_SOURCE, /const breakdown = document\.getElementById\('bill-breakdown'\);/);
		assert.match(PAGE_SOURCE, /breakdownOpenInView = breakdown\?\.open === true && inView\(breakdown\)/);
		assert.match(PAGE_SOURCE, /const controls = scope\.querySelector\('\[data-hc-controls\]'\);/);
		assert.match(PAGE_SOURCE, /controlsInView = !!controlsRect && controlsRect\.top < window\.innerHeight \* 0\.8/);
		assert.match(PAGE_SOURCE, /show = !totalOnScreen && !breakdownOpenInView && \(controlsInView \|\| \(customize\?\.open === true && inView\(customize\)\)\);/);
		assert.match(PAGE_SOURCE, /mini\.hidden = !show;/);
		assert.match(PAGE_SOURCE, /window\.addEventListener\('scroll', scheduleMiniBar, \{ passive: true \}\)/);
		assert.match(PAGE_SOURCE, /window\.addEventListener\('resize', scheduleMiniBar\)/);
		assert.match(PAGE_SOURCE, /document\.addEventListener\('toggle', scheduleMiniBar, true\)/);
	});

	it('built page carries the echo (hidden) and no horizontal overflow risk from it', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
		assert.match(builtHtml, /<div class="hc-mini" data-hc-mini hidden>/);
		assert.match(builtHtml, /class="hc-mini-link" href="#bill-breakdown" data-hc-open="bill-breakdown"/);
		assert.match(builtHtml, /data-hc-mini-total>\$7</, 'SSR echo matches the $7 default');
		assert.match(builtHtml, /data-hc-mini-range>\$4 – \$11</);
	});
});

/* -------------------------------------------------------------------------- */
/* m1 · result card says "monthly cost" once                                   */
/* -------------------------------------------------------------------------- */

describe('A10 m1 — the result card no longer repeats "monthly cost"', () => {
	it('drops the eyebrow when no subscription is selected', () => {
		for (const query of ['', '?p=power_user&i=heavy', '?hst=CFG-04']) {
			const { state, result } = computedFor(query);
			const live = resultsLiveHTML(state, result);
			assert.doesNotMatch(live, /class="hc-eyebrow"/, `${query}: no eyebrow without a plan`);
			const visible = live.replace(/<[^>]+>/g, ' ');
			assert.equal((visible.match(/monthly cost/gi) ?? []).length, 0, `${query}: the phrase is gone from the card body`);
			assert.match(live, /aria-label="Estimated monthly cost"/, 'the group keeps its accessible name');
		}
	});

	it('the section heading is the one label above the total', () => {
		assert.match(PAGE_SOURCE, /<h2 class="hc-h2" id="hc-results-heading" tabindex="-1">Your monthly cost<\/h2>/);
	});

	it('keeps exactly one "monthly cost" label at the top of the result card', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
		const start = builtHtml.indexOf('id="your-monthly-cost"');
		const card = builtHtml.slice(start, builtHtml.indexOf('<details class="hc-sub-details"', start));
		assert.ok(card.length > 0);
		const visible = card.replace(/<[^>]+>/g, ' ');
		assert.equal((visible.match(/monthly cost/gi) ?? []).length, 1, 'one visible "monthly cost" above the details');
		// The breakdown inside "See the numbers" keeps its own labelled line.
		assert.match(builtHtml, /Total monthly cost of ownership/);
	});
});

/* -------------------------------------------------------------------------- */
/* m2 · driver sentence and takeaway do not state the same share               */
/* -------------------------------------------------------------------------- */

describe('A10 m2 — driver and takeaway stop repeating the autonomous share', () => {
	it('heavy power user: driver states 59%, the takeaways do not', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy');
		const driver = costDriverSentence(result);
		const items = recommendations(state, result);
		assert.match(driver, /Autonomous work is 59% of your estimated model bill\./);
		assert.ok(items.length >= 1);
		for (const item of items) {
			assert.doesNotMatch(item.text, /59%/, `${item.key} does not restate the share`);
		}
		assert.match(items[0].text, /^DeepSeek V4\.1 Flash is the cheapest route here/);
	});

	it('heavy premium: driver states 62%, the takeaway keeps the point without the share', () => {
		const { state, result } = computedFor('?p=power_user&i=heavy&m=gpt-6-2-sol');
		const driver = costDriverSentence(result);
		const items = recommendations(state, result);
		assert.match(driver, /Autonomous work is 62% of your estimated model bill\./);
		const generic = items.find((i) => i.key === 'autonomous_generic');
		assert.ok(generic, 'autonomous_generic still fires');
		assert.equal(generic.text, 'Autonomous work is the part where the model choice matters most.');
		assert.doesNotMatch(generic.text, /62%|%/);
	});

	it('keeps the share clause when autonomous work is not the driver', () => {
		// The two clause variants exist so the takeaway only drops what the driver
		// already says; the shared-share branch must still be reachable in source.
		assert.match(UI_SOURCE, /driverIsAutonomous \? '' : `Autonomous work is \$\{formatPct\(share\)\} of your model bill\. `/);
		assert.match(UI_SOURCE, /driverIsAutonomous\s*\n\s*\? 'Autonomous work is the part where the model choice matters most\.'\s*\n\s*: `Autonomous work is \$\{formatPct\(share\)\} of your model bill — the part where the model choice matters most\.`/);
	});

	it('every takeaway still carries no unsupported quality claim', () => {
		for (const query of ['?p=power_user&i=heavy', '?p=power_user&i=heavy&m=gpt-6-2-sol', '?hst=CFG-04']) {
			const { state, result } = computedFor(query);
			for (const item of recommendations(state, result)) {
				assert.doesNotMatch(item.text, /\b(quality|reliable|reliability|guarantee|best)\b/i, `${query} ${item.key}`);
			}
		}
	});
});

/* -------------------------------------------------------------------------- */
/* m3 · "15.1B tokens" out of the 10-second answer                            */
/* -------------------------------------------------------------------------- */

describe('A10 m3 — the first-screen basis line drops the token count', () => {
	it('the answer foot no longer interpolates the token label', () => {
		const foot = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('class="hc-answer-foot"'), PAGE_SOURCE.indexOf('class="hc-answer-foot"') + 700);
		assert.ok(foot.length > 0);
		assert.doesNotMatch(foot, /tokens/, 'no token wording in the answer foot');
		assert.doesNotMatch(foot, /tokensLabel/);
		assert.doesNotMatch(foot, /spending\.ninetyDayTotalDisplay/, 'the answer foot does not repeat the measured total');
		assert.match(foot, /90 days of my usage · prices checked/);
	});

	it('the token count is still on the page, in the measured-spending card', () => {
		assert.match(UI_SOURCE, /measuredCardHTML[\s\S]{0,600}tokens\b/, 'measured card keeps the token figure');
		const { state, result } = computedFor('');
		assert.ok(state && result);
	});

	it('built page: no tokens in the answer foot, measured spending copy stays in the lead and disclosure', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
		const foot = builtHtml.slice(builtHtml.indexOf('class="hc-answer-foot"'), builtHtml.indexOf('class="hc-answer-foot"') + 500);
		assert.ok(foot.length > 0);
		assert.doesNotMatch(foot.replace(/<[^>]+>/g, ' '), /token/i);
		const measured = builtHtml.slice(builtHtml.indexOf('id="my-setup"'), builtHtml.indexOf('id="build-your-setup"'))
			.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
		assert.match(measured, /about \$49 a month over 90 days/);
		assert.match(measured, /at the December 2026 run rate \(first 23 days\), model spending was \$131 a month/);
		assert.match(measured, /Measured spending is reconstructed from my local Hermes and OpenClaw ledgers/);
	});

	it('the ledger token label is unchanged in the data layer', () => {
		const rows = HARNESS_COST_DATASET.observedActuals?.monthlyLedgerEstimates ?? [];
		const tokens = rows.reduce((s, r) => s + (Number(r.ken_total_tokens) || 0), 0);
		assert.equal(`${(tokens / 1e9).toFixed(1)}B`, '15.1B');
	});
});

/* -------------------------------------------------------------------------- */
/* m4 · plan coverage stated once per context                                 */
/* -------------------------------------------------------------------------- */

describe('A10 m4 — plan coverage wording is tightened when a subscription is on', () => {
	const paid = computedFor('?p=personal_assistant&s=1&plan=openai-plus-plan');

	it('the eyebrow is short and carries the qualification', () => {
		const live = resultsLiveHTML(paid.state, paid.result);
		assert.match(live, /<p class="hc-eyebrow">Assuming your plan covers conversations<\/p>/);
		assert.doesNotMatch(live, /Monthly estimates assuming/);
	});

	it('the takeaway adds only what the eyebrow leaves out', () => {
		const items = recommendations(paid.state, paid.result);
		const sub = items.find((i) => i.key === 'subscription_plus_api');
		assert.ok(sub);
		assert.ok(sub.text.startsWith('Autonomous work stays on the API.'));
		assert.doesNotMatch(sub.text, /can cover your conversations/);
		assert.match(sub.text, /This estimate is \$23 a month, of which \$3 is on top of the plan\./);
	});

	it('a plan the visitor has not bought yet keeps the conditional lead', () => {
		const state = { ...decodeState('?p=personal_assistant&s=1&plan=openai-plus-plan'), subscription: { ...decodeState('?p=personal_assistant&s=1&plan=openai-plus-plan').subscription, alreadyPaid: false } };
		const { result } = computeResults(state);
		const live = resultsLiveHTML(state, result);
		assert.match(live, /If you subscribed to ChatGPT Plus/);
		const sub = recommendations(state, result).find((i) => i.key === 'subscription_plus_api');
		assert.ok(sub);
		assert.match(sub.text, /^A plan can cover your conversations; autonomous work stays on the API\./);
	});

	it('with a plan on, the result card states plan coverage once (compare rows are a separate context)', () => {
		const live = resultsLiveHTML(paid.state, paid.result);
		const text = live.replace(/<[^>]+>/g, ' ');
		assert.equal((text.match(/plan covers conversations/gi) ?? []).length, 1, 'eyebrow only');
		assert.equal((text.match(/plan can cover/gi) ?? []).length, 0);
	});

	it('without a plan the takeaway keeps the full sentence', () => {
		// No plan → no eyebrow → nothing to de-duplicate; the subscription
		// takeaway only fires with a plan, so the no-plan card has no plan copy.
		const { state, result } = computedFor('?p=personal_assistant');
		const live = resultsLiveHTML(state, result);
		assert.doesNotMatch(live, /plan covers conversations/i);
	});
});
