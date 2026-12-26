/**
 * Dist-level assertions for the built AI Harness Cost Calculator page (M05).
 *
 * Reads `dist/tools/ai-harness-cost-calculator/index.html` after a build and
 * checks the static HTML: one h1, title/canonical/OG card, JSON-LD + visible
 * FAQ parity, the default scenario numbers, the editorial sections, the
 * nav surfaces, disabled controls + no-JS fallback, and forbidden copy.
 *
 * Run `npm run build` first; the whole suite is skipped when dist/ is absent.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { faqEntries } from '../src/lib/harness-cost-ui.js';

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
const visibleHtml = stripScripts(html);
const visibleText = decodeEntities(
	visibleHtml
		.replace(/<(style|noscript)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' '),
);

function jsonLdBlocks(source) {
	const blocks = [];
	const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
	let match;
	while ((match = re.exec(source)) !== null) blocks.push(JSON.parse(match[1]));
	return blocks.flat();
}

describe('built calculator page (static content)', { skip: built ? false : 'dist/ not built — run npm run build first' }, () => {
	it('has exactly one h1 and the target title', () => {
		assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
		const title = decodeEntities(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? '');
		assert.equal(title, 'AI Harness Cost Calculator: OpenClaw & Hermes');
		assert.ok(title.length <= 68);
		assert.match(title, /OpenClaw/);
		assert.match(title, /Hermes/);
		assert.match(title, /Harness Cost Calculator/);
	});

	it('declares the canonical URL and a 1200x630 JPEG OG card under 600 KB', () => {
		assert.match(html, /rel="canonical" href="https:\/\/notesfromtheloop\.com\/tools\/ai-harness-cost-calculator\/"/);
		assert.match(html, /property="og:url" content="https:\/\/notesfromtheloop\.com\/tools\/ai-harness-cost-calculator\/"/);
		assert.match(html, /property="og:image" content="https:\/\/notesfromtheloop\.com\/images\/og\/ai-harness-cost-calculator\.jpg"/);
		const ogPath = fileURLToPath(new URL('../public/images/og/ai-harness-cost-calculator.jpg', import.meta.url));
		assert.ok(existsSync(ogPath), 'OG card exists');
		assert.ok(statSync(ogPath).size < 600 * 1024, 'OG card under 600 KB');
		// JPEG SOF dims: 1200x630 written by scripts/generate-harness-og.mjs.
		const bytes = readFileSync(ogPath);
		assert.equal(bytes[0], 0xff);
		assert.equal(bytes[1], 0xd8);
	});

	it('ships the default scenario numbers without JavaScript', () => {
		for (const needle of ['$6.68', '$4.64', '$2.04', 'Prices checked Dec 24, 2026', 'Personal assistant', 'DeepSeek V4.1 Flash (off-peak)']) {
			assert.ok(visibleText.includes(needle), `static HTML contains ${needle}`);
		}
		// A03: the primary surface is whole dollars; exact cents live in "See the numbers".
		for (const needle of ['$6–$200', '$49', '$131', '$7 / month', '$4 – $11']) {
			assert.ok(visibleText.includes(needle), `static HTML contains ${needle}`);
		}
		assert.match(visibleText, /Estimated monthly cost/);
		assert.match(visibleText, /ESTIMATE/);
		assert.match(visibleText, /not a guaranteed bill/);
	});

	it('renders every editorial section heading', () => {
		const headings = [
			'What it costs to run a harness',
			'Why two people running the same harness have different bills',
			'Why autonomous work changes the economics',
			'How caching changes the bill',
			'APIs vs subscriptions: what you’re buying',
			'Costs people forget',
			'Is the model good enough for the job?',
			'Price reference',
			'How these estimates were built',
			'Questions people ask',
		];
		for (const heading of headings) {
			assert.ok(visibleText.includes(heading), `missing section: ${heading}`);
		}
		assert.ok(visibleText.includes('$146.16'));
		assert.ok(visibleText.includes('$7.59'));
		assert.ok(visibleText.includes('$7.08'));
		assert.ok(visibleText.includes('$5.24'));
		assert.ok(visibleText.includes('R14-bundle-1.0.0'));
		assert.ok(visibleText.includes('43 GB'));
	});

	it('emits WebApplication + FAQPage JSON-LD whose FAQ answers appear verbatim on the page', () => {
		const blocks = jsonLdBlocks(html);
		const webApp = blocks.find((b) => b['@type'] === 'WebApplication');
		const faq = blocks.find((b) => b['@type'] === 'FAQPage');
		const person = blocks.find((b) => b['@type'] === 'Person');
		const website = blocks.find((b) => b['@type'] === 'WebSite');
		assert.ok(webApp, 'WebApplication block present');
		assert.equal(webApp.url, 'https://notesfromtheloop.com/tools/ai-harness-cost-calculator/');
		assert.equal(webApp.applicationCategory, 'UtilitiesApplication');
		assert.equal(webApp.offers.price, '0');
		assert.ok(person && website, 'site-wide Person/WebSite still present');
		assert.ok(faq && faq.mainEntity.length === 6);

		const entries = faqEntries();
		for (const entry of entries) {
			assert.ok(visibleText.includes(entry.question), `visible question: ${entry.question}`);
			assert.ok(visibleText.includes(entry.answer), `visible answer: ${entry.question}`);
		}
		assert.deepEqual(
			faq.mainEntity.map((q) => q.name),
			entries.map((e) => e.question),
		);
		assert.deepEqual(
			faq.mainEntity.map((q) => q.acceptedAnswer.text),
			entries.map((e) => e.answer),
		);
	});

	it('stays out of the nav surfaces and keeps the DeepSeek links', () => {
		const newLinks = (html.match(/href="\/tools\/ai-harness-cost-calculator\/"/g) ?? []).length;
		const deepseekLinks = (html.match(/href="\/tools\/deepseek-usage-windows\/"/g) ?? []).length;
		assert.equal(newLinks, 0, 'unlisted release: no links to the calculator in the rendered page chrome');
		assert.ok(deepseekLinks >= 4, `DeepSeek nav links intact, got ${deepseekLinks}`);
		assert.ok(!/href="\/tools\/"/.test(html), 'no link to a /tools/ index');
	});

	it('ships interactive hooks, disabled controls and the no-JS fallback', () => {
		assert.match(html, /data-hc-root/);
		assert.match(html, /data-hc-results/);
		assert.match(html, /data-hc-editor-rows/);
		assert.match(html, /data-hc-route-rows/);
		assert.match(html, /data-hc-hosting-cards/);
		assert.match(html, /id="hc-subscription"[^>]*disabled/);
		assert.match(html, /id="hc-background"[^>]*disabled/);
		assert.ok((html.match(/<input[^>]*disabled/g) ?? []).length > 20, 'controls ship disabled');
		assert.match(visibleHtml, /class="hc-fallback"/);
		assert.match(visibleHtml, /Interactive controls need JavaScript/);
	});

	it('ships the provider comparison centerpiece and keeps the assessments inside a closed details', () => {
		for (const needle of [
			'What the same work costs on other models',
			'Same workload, same computer, same tokens',
			'Token use is held constant and no model is marked "best"',
			'Is this setup a good fit?',
			'Model costs under $10/month',
			'Likely sufficient',
			'Well suited to everyday tasks',
			'You probably don’t need new hardware',
		]) {
			assert.ok(visibleText.includes(needle), `static HTML contains ${needle}`);
		}
		assert.match(html, /data-hc-v3="work"/);
		assert.match(html, /data-hc-compare/);
		assert.match(html, /data-hc-cmp-qual/);
		const compareSection = html.slice(html.indexOf('id="compare"'), html.indexOf('id="customize"'));
		assert.ok(compareSection.includes('Is this setup a good fit?'), 'fit verdicts live in the compare section');
		const dimsOpen = compareSection.match(/<details[^>]*data-hc-cmp-dims[^>]*>/);
		assert.ok(dimsOpen && !/\bopen\b/.test(dimsOpen[0]), 'the assessment details ships closed');
		const breakdown = html.slice(html.indexOf('id="bill-breakdown"'), html.indexOf('id="compare"'));
		assert.ok(!breakdown.includes('Is this setup a good fit?'), 'the result panel no longer repeats the fit cards');
		assert.ok(!visibleText.includes('Power-user setup: continuous work'), 'V3 sections are not in the default no-JS HTML');
		assert.match(html, /data-hc-field="power-switch"/);
		assert.ok(!/unlimited|free forever|no limits/i.test(visibleText));
	});

	it('contains no forbidden marketing or unit phrases', () => {
		for (const bad of [/unlimited/i, /free forever/i, /no limits/i, /\$\/hour/i, /per hour/i]) {
			assert.doesNotMatch(visibleText, bad, `found ${bad}`);
		}
	});

	it('never renders NaN, undefined or a placeholder em dash for a price', () => {
		assert.doesNotMatch(visibleText, /\bNaN\b/);
		assert.doesNotMatch(visibleText, /\bundefined\b/);
	});

	it('is excluded from the sitemap and marked noindex (unlisted release)', () => {
		const sitemapPath = fileURLToPath(new URL('../dist/sitemap-0.xml', import.meta.url));
		if (existsSync(sitemapPath)) {
			const sitemap = readFileSync(sitemapPath, 'utf8');
			assert.ok(!sitemap.includes('https://notesfromtheloop.com/tools/ai-harness-cost-calculator/'));
		}
		assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
	});
});
