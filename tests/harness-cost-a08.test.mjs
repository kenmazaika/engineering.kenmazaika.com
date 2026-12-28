/**
 * A08 — regression, preservation and accessibility gates for the redesigned
 * calculator.
 *
 * Pins what the addendum says must not move:
 *   - engine / data / DeepSeek adapter / hero art / engine fixtures are
 *     byte-identical to the A01 baseline hashes;
 *   - the built page keeps its unlisted release posture (noindex, canonical,
 *     no nav/internal links, sitemap exclusion) and its immediate answer;
 *   - the phone-sized tap targets added in A08 stay 44px.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const read = (relative) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)));

const sha256 = (relative) => createHash('sha256').update(read(relative)).digest('hex');

const CSS = read('../src/styles/ai-harness-cost-calculator.css').toString('utf8');
const CONSTS = read('../src/consts.ts').toString('utf8');

const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';
const sitemapPath = fileURLToPath(new URL('../dist/sitemap-0.xml', import.meta.url));
const sitemap = existsSync(sitemapPath) ? readFileSync(sitemapPath, 'utf8') : '';

const TOOL_PATH = '/tools/ai-harness-cost-calculator/';

/* ========================================================================== */
/* 1 · Preservation: engine, data and assets are byte-identical to A01        */
/* ========================================================================== */

describe('preservation — engine, data and art pinned to the A01 baseline', () => {
	it('engine, pricing data and DeepSeek adapter hashes are unchanged', () => {
		assert.equal(
			sha256('../src/lib/harness-cost-engine.js'),
			'6380dbcd42d6737b0452883e35f7f52268249cc33183e55882735db7d791afd2',
			'harness-cost-engine.js must stay byte-identical (no math changes)',
		);
		assert.equal(
			sha256('../src/lib/harness-cost-data.js'),
			'7e3ea5e561c3322d8c9413133866b192935e13d60f9e8861b83c00363554a670',
			'harness-cost-data.js must stay byte-identical (no pricing changes)',
		);
		assert.equal(
			sha256('../src/lib/harness-cost-deepseek.js'),
			'023b1cc6a9d2ea060538d8b8ebbde4fc131ed770daeba03611837de26586a56d',
			'harness-cost-deepseek.js must stay byte-identical (peak windows untouched)',
		);
	});

	it('engine fixtures from A01 are unchanged', () => {
		assert.equal(
			sha256('./fixtures/harness-cost-fixtures.json'),
			'fe028ef7c971117e3326c56397ba349a0e03490b1a19ff2275847bb358e6791d',
			'expected-output fixtures must not be edited to fit new UI',
		);
	});

	it('the winged-lobster hero and OG card are unchanged', () => {
		assert.equal(
			sha256('../src/assets/headers/ai-harness-cost-calculator.jpg'),
			'535aff81b4025082266e7e9cde255ee97a488316e14cfa627690f6d0550f9b9a',
		);
		assert.equal(
			sha256('../public/images/og/ai-harness-cost-calculator.jpg'),
			'c96425efa1185117b90094c2427c10a0c08c908f623960f6ba80df36c4d2fedc',
		);
	});
});

/* ========================================================================== */
/* 2 · A08 touch-target fixes (phone widths)                                  */
/* ========================================================================== */

describe('accessibility — phone tap targets fixed in A08', () => {
	it('Copy scenario link is a 44px target', () => {
		const block = /\.hc-linkbtn \{[\s\S]*?\n\}/.exec(CSS)?.[0] ?? '';
		assert.match(block, /min-height:\s*44px/, '.hc-linkbtn must be 44px tall');
		assert.match(block, /display:\s*inline-flex/, '.hc-linkbtn must centre its label');
	});

	it('the "What does this mean?" evidence toggle is a 44px target', () => {
		const block = /\.hc-what summary \{[\s\S]*?\n\}/.exec(CSS)?.[0] ?? '';
		assert.match(block, /min-height:\s*44px/, '.hc-what summary must be 44px tall');
	});

	it('standalone setup links get a 44px row on phones', () => {
		const mobile = /@media \(max-width: 760px\) \{\s*\.hc-setup-more a,[\s\S]*?\n\}/.exec(CSS)?.[0] ?? '';
		assert.ok(mobile, 'mobile media block for standalone setup links exists');
		for (const selector of ['.hc-setup-more a', '.hc-setup-models-link a', '.hc-detail-assump a']) {
			assert.ok(mobile.includes(selector), `${selector} is covered by the mobile touch rule`);
		}
		assert.match(mobile, /min-height:\s*44px/);
	});

	it('primary controls keep their 44px targets', () => {
		for (const selector of ['.hc-tile', '.hc-model-chip', '.hc-customize-summary', '.hc-group-summary']) {
			const block = new RegExp(`${selector.replace('.', '\\.')} \\{[\\s\\S]*?\\n\\}`).exec(CSS)?.[0] ?? '';
			const height = Number(/min-height:\s*(\d+)px/.exec(block)?.[1] ?? 0);
			assert.ok(height >= 44, `${selector} min-height ${height}px must be >= 44px`);
		}
	});
});

/* ========================================================================== */
/* 3 · Built page: unlisted posture and preserved SEO                         */
/* ========================================================================== */

describe('built page — published release and SEO preserved', () => {
	it('page is built, indexable, canonical and self-canonical only', { skip: !built }, () => {
		assert.doesNotMatch(html, /<meta name="robots" content="noindex/);
		assert.match(html, new RegExp(`<link rel="canonical" href="https://notesfromtheloop\\.com${TOOL_PATH}"`));
		assert.match(html, /<title>AI Harness Cost Calculator: OpenClaw &amp; Hermes<\/title>/);
	});

	it('WebApplication and FAQPage structured data are present', { skip: !built }, () => {
		const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
		const joined = blocks.join('\n');
		assert.match(joined, /"@type":"WebApplication"/);
		assert.match(joined, /"@type":"FAQPage"/);
	});

	it('is published: absent from HIDDEN_PATHS, listed in the sitemap, linked from the nav', { skip: !built }, () => {
		assert.doesNotMatch(CONSTS, /HIDDEN_PATHS[\s\S]{0,400}?'\/tools\/ai-harness-cost-calculator\/'/, 'HIDDEN_PATHS no longer hides the tool');
		assert.ok(sitemap.includes(TOOL_PATH), 'sitemap lists the tool');
		const anchors = [...html.matchAll(/<a[^>]+href="([^"]*)"/g)].map((m) => m[1]);
		const back = anchors.filter((href) => href.includes('ai-harness-cost-calculator'));
		assert.ok(back.length >= 1, 'site nav links to the tool');
	});

	it('hero picture is still rendered with fetchpriority and a lobster description', { skip: !built }, () => {
		const figure = /<figure class="tool-masthead-art">[\s\S]*?<\/figure>/.exec(html)?.[0] ?? '';
		assert.ok(figure, 'hero figure exists');
		assert.match(figure, /<picture/);
		assert.match(figure, /fetchpriority="high"/);
		assert.match(figure, /srcset="[^"]+\.avif/);
		assert.match(figure, /alt="[^"]*(?:lobster|winged)[^"]*"/i);
	});
});

/* ========================================================================== */
/* 4 · Built page: redesigned primary experience structure                    */
/* ========================================================================== */

describe('built page — redesigned structure preserved', () => {
	it('immediate answer states the $6–$200 framing, $49 average and premium-API contrast', { skip: !built }, () => {
		const answer = html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="build-your-setup"'));
		assert.ok(answer, 'the-answer band exists');
		assert.match(answer, /\$6\s*[–-]\s*\$200/);
		assert.match(answer, /\$49/);
		assert.match(answer, /can cost thousands/);
		assert.ok(!/methodology/i.test(answer), 'answer does not lead with methodology');
		const intro = html.slice(html.indexOf('id="my-setup"'), html.indexOf('id="build-your-setup"'));
		assert.match(intro, /Try my setup/);
		assert.match(intro, /Why I use both models/);
		const method = html.slice(html.indexOf('id="how-built"'), html.indexOf('id="faq"'));
		assert.match(method, /\$131 a month/);
		assert.match(method, /reconstructed from my local OpenClaw and Hermes ledgers/);
	});

	it('primary estimator has exactly three control groups and no harness question', { skip: !built }, () => {
		const setup = /<section[^>]*id="build-your-setup"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
		assert.ok(setup, 'build-your-setup section exists');
		const legends = [...setup.matchAll(/<legend class="hc-legend">([^<]+)<\/legend>/g)].map((m) => m[1]);
		assert.deepEqual(legends, ['How do you use your agent?', 'Which model?', 'Where will it run?']);
		assert.ok(!/Which harness do you run\?/.test(setup), 'harness decision removed from the primary estimator');
		assert.ok(!/name="hc-harness"/.test(setup), 'no harness control rendered in the primary estimator');
		assert.match(setup, /id="your-monthly-cost"/, 'live result sits inside the estimator section'); 
	});

	it('Customize my setup is a closed disclosure holding the nine groups', { skip: !built }, () => {
		assert.match(html, /<details class="hc-section hc-customize" id="customize" data-hc-panel="customize">/);
		const groups = [...html.matchAll(/<details class="hc-panel hc-customize-group[^"]*" id="[^"]+" data-hc-panel="([^"]+)"/g)].map((m) => m[1]);
		assert.deepEqual(groups, [
			'activities',
			'subscriptions',
			'models',
			'windows',
			'autonomous',
			'hosting',
			'services',
			'advanced',
			'assumptions',
		]);
	});

	it('comparison centerpiece follows the estimator and carries the constant-token qualification', { skip: !built }, () => {
		const compareIdx = html.indexOf('id="compare"');
		const customizeIdx = html.indexOf('id="customize"');
		assert.ok(compareIdx > 0 && customizeIdx > compareIdx, 'compare sits before Customize');
		const compare = /<section[^>]*id="compare"[\s\S]*?<\/section>/.exec(html)?.[0] ?? '';
		assert.match(compare, /Same workload, same computer, same tokens/);
		assert.ok((compare.match(/data-hc-cmp-row/g) ?? []).length >= 6, 'six comparison rows rendered');
	});
});
