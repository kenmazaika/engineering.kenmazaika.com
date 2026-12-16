/**
 * Dist-level assertions for the built DeepSeek calculator page (W08-12).
 *
 * Reads `dist/tools/deepseek-usage-windows/index.html` after `npm run build`
 * and checks that the static HTML (no JavaScript) carries the pricing table,
 * workload examples, time-zone table, FAQ + matching JSON-LD, related links
 * and the build-time snapshot label. No network access.
 *
 * Run `npm run build` first; the whole suite is skipped with a message when
 * dist/ has not been built.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { PRICING_DATASET } from '../src/lib/deepseek-pricing-data.js';

const pagePath = fileURLToPath(
	new URL('../dist/tools/deepseek-usage-windows/index.html', import.meta.url),
);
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
const visibleHtml = stripScripts(html);
const visibleText = decodeEntities(
	visibleHtml
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' '),
);

function jsonLdBlocks(source) {
	const blocks = [];
	const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
	let match;
	while ((match = re.exec(source)) !== null) {
		blocks.push(JSON.parse(match[1]));
	}
	return blocks.flat();
}

function rateStrings() {
	const out = [];
	for (const modelKey of ['deepseek-flash', 'deepseek-v4-pro']) {
		const rates = PRICING_DATASET.models[modelKey].ratesUsdPer1mTokens;
		for (const category of ['cache_hit_input', 'cache_miss_input', 'output']) {
			for (const regime of ['offPeak', 'peak']) {
				const rate = rates[category][regime];
				out.push(`$${rate.toFixed(rate < 0.1 ? 3 : 2)}`);
			}
		}
	}
	return out;
}

describe('built DeepSeek calculator page (static HTML, no JS)', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
	it('has exactly one H1 and keeps the display name unchanged', () => {
		const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
			decodeEntities(m[1].replace(/<[^>]+>/g, '').trim()),
		);
		assert.deepEqual(h1s, ['DeepSeek Usage Windows']);
	});

	it('search metadata names pricing, peak/off-peak hours and a calculator', () => {
		const title = decodeEntities(/<title>([\s\S]*?)<\/title>/.exec(html)[1]);
		assert.ok(title.includes('DeepSeek'));
		assert.ok(/pricing/i.test(title));
		assert.ok(/peak|off-peak/i.test(title));
		assert.ok(/calculator|planner/i.test(title));
		assert.ok(title.length <= 68, `title is ${title.length} chars`);

		const description = decodeEntities(/<meta name="description" content="([^"]*)"/.exec(html)[1]);
		assert.ok(description.includes('off-peak'));
		assert.ok(description.includes('pricing'));

		const ogTitle = decodeEntities(/<meta property="og:title" content="([^"]*)"/.exec(html)[1]);
		const ogDescription = decodeEntities(/<meta property="og:description" content="([^"]*)"/.exec(html)[1]);
		assert.equal(ogTitle, title);
		assert.equal(ogDescription, description);
	});

	it('links canonical and OG image correctly', () => {
		assert.ok(
			html.includes('<link rel="canonical" href="https://notesfromtheloop.com/tools/deepseek-usage-windows/">'),
		);
		assert.ok(html.includes('property="og:image" content="https://notesfromtheloop.com/images/og/deepseek-usage-windows.jpg"'));
		assert.equal(existsSync(new URL('../dist/images/og/deepseek-usage-windows.jpg', import.meta.url)), true);
	});

	it('exposes the "DeepSeek API pricing" heading and all 12 published rates without JavaScript', () => {
		assert.ok(visibleText.includes('DeepSeek API pricing'));
		for (const rate of rateStrings()) {
			assert.ok(visibleHtml.includes(`<td>${rate}</td>`), `rate ${rate} missing from static table`);
		}
		assert.ok(visibleText.includes('Input — cache hit'));
		assert.ok(visibleText.includes('Input — cache miss'));
		assert.ok(visibleText.includes('deepseek-v4-pro'));
		assert.ok(visibleText.includes(`Rates verified on`));
	});

	it('includes the time-zone table and workload cost examples', () => {
		for (const zone of [
			'Los Angeles (PST / PDT)',
			'New York (EST / EDT)',
			'London (GMT / BST)',
			'Berlin (CET / CEST)',
			'Kolkata (IST)',
			'Shanghai (CST)',
			'Sydney (AEDT / AEST)',
		]) {
			assert.ok(visibleText.includes(zone), `missing zone ${zone}`);
		}
		assert.ok(visibleText.includes('5 PM–8 PM and 10 PM–2 AM'));
		for (const amount of ['$0.95', '$1.91', '$2.24', '$4.47', '$44.70', '$89.40', '$177.00']) {
			assert.ok(visibleText.includes(amount), `missing workload figure ${amount}`);
		}
	});

	it('labels the server-rendered status and results as a build-time snapshot', () => {
		assert.ok(visibleText.includes('At build time (UTC) — live status updates in your browser.'));
		assert.equal((visibleHtml.match(/data-dw-buildtime/g) ?? []).length, 2);
		// The static day-by-day breakdown is still in the HTML.
		assert.ok(visibleHtml.includes('data-dw-days'));
		assert.ok(visibleText.includes('Off-peak'));
	});

	it('emits valid WebApplication and FAQPage JSON-LD whose answers match visible copy', () => {
		const blocks = jsonLdBlocks(html);
		const types = blocks.map((block) => block['@type']);
		assert.ok(types.includes('WebApplication'), 'missing WebApplication schema');
		assert.ok(types.includes('FAQPage'), 'missing FAQPage schema');
		// Site-wide Person + WebSite schema is still present, untoched.
		assert.ok(types.includes('Person'));
		assert.ok(types.includes('WebSite'));

		const app = blocks.find((block) => block['@type'] === 'WebApplication');
		assert.equal(app.applicationCategory, 'UtilitiesApplication');
		assert.equal(app.offers.price, '0');
		assert.equal(app.url, 'https://notesfromtheloop.com/tools/deepseek-usage-windows/');

		const faq = blocks.find((block) => block['@type'] === 'FAQPage');
		assert.equal(faq.mainEntity.length, 4);
		for (const question of faq.mainEntity) {
			assert.equal(question['@type'], 'Question');
			assert.ok(question.name.length > 0);
			assert.equal(question.acceptedAnswer['@type'], 'Answer');
			assert.ok(question.acceptedAnswer.text.length > 0);
			assert.ok(visibleText.includes(question.name), `question not visible: ${question.name}`);
			assert.ok(
				visibleText.includes(question.acceptedAnswer.text),
				`answer not visible verbatim: ${question.acceptedAnswer.text}`,
			);
		}
	});

	it('has a related-reading block and a crawlable entry point from the site navigation', () => {
		for (const slug of [
			'cost-to-run-an-agent',
			'best-ai-model-for-agent-work',
			'designing-blind',
			'how-do-you-throw-something-at-an-agent-for-nine-hours',
		]) {
			assert.ok(visibleHtml.includes(`<a href="/blog/${slug}/">`), `missing related link ${slug}`);
		}
		assert.ok(visibleHtml.includes('<nav class="related-posts" aria-label="Related reading">'));
		// Header Tools surfaces (inline, disclosure, mobile) link the tool in static HTML.
		const navLinks = visibleHtml.split('href="/tools/deepseek-usage-windows/"').length - 1;
		assert.ok(navLinks >= 3, `expected 3+ static nav links to the tool, found ${navLinks}`);
	});

	it('interactive markup and calculators are unchanged in structure', () => {
		assert.ok(visibleHtml.includes('data-dw-root'));
		assert.ok(visibleHtml.includes('id="dw-zone"'));
		assert.ok(visibleHtml.includes('id="dw-start"'));
		assert.ok(visibleHtml.includes('id="dw-duration"'));
		assert.ok(visibleHtml.includes('data-dw-results'));
		assert.ok(visibleHtml.includes('Plan a usage window'));
		assert.ok(visibleHtml.includes('Methodology and sources'));
	});
});
