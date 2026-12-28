/**
 * Final layout refinement — compact overview, progressive editorial disclosure,
 * shorter hero and in-calculator restore notice.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const CSS_SOURCE = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');
const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';

const strip = (value) => value.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ');
const overviewSlice = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('id="build-your-setup"'));
const overviewText = strip(overviewSlice);
const builtOverview = built ? html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="build-your-setup"')) : '';

describe('Layout refinement — compact above-the-fold overview', () => {
	it('combines quick answer, personal perspective, recommended setup and Try my setup in one section', () => {
		assert.match(PAGE_SOURCE, /<section class="hc-overview" id="the-answer" aria-labelledby="hc-answer-heading">/);
		assert.match(PAGE_SOURCE, /<div id="my-setup">/);
		assert.ok(PAGE_SOURCE.indexOf('id="my-setup"') < PAGE_SOURCE.indexOf('id="build-your-setup"'));
		// The old separate answer and personal sections are gone.
		assert.doesNotMatch(PAGE_SOURCE, /<section class="hc-section hc-answer"/);
		assert.doesNotMatch(PAGE_SOURCE, /<section class="hc-section hc-personal"/);
		for (const needle of [
			'Running OpenClaw or Hermes with DeepSeek costs roughly',
			'$6–$200 a month',
			'When I started with AI agents, cost was my biggest concern.',
			'My recommended setup',
			'ChatGPT Plus + DeepSeek',
			'About $49 a month average API model spending (90 days).',
			'Try my setup',
		]) {
			assert.ok(overviewText.includes(needle), `compact overview contains: ${needle}`);
		}
	});

	it('keeps the title above the overview and the supporting qualifiers intact', () => {
		assert.ok(PAGE_SOURCE.indexOf('<h1>AI harness cost calculator: OpenClaw &amp; Hermes</h1>') > 0);
		assert.ok(PAGE_SOURCE.indexOf('<h1>') < PAGE_SOURCE.indexOf('class="hc-overview"'));
		assert.ok(overviewText.includes('heavy use and premium models cost considerably more'));
		assert.ok(overviewText.includes('excludes subscriptions, hosting, hardware and other extras'));
		assert.ok(overviewText.includes('not a complete operating cost'));
		assert.match(overviewSlice, /plan \+ electricity included/);
	});

	it('hero artwork remains but is a short banner, not a 16:9 hero', () => {
		assert.match(PAGE_SOURCE, /class="hc-masthead-art"/);
		assert.match(PAGE_SOURCE, /alt="[^"]*lobster[^"]*"/i);
		assert.match(CSS_SOURCE, /\.hc-masthead-img \{\s*\n\s*display: block;\s*\n\s*width: 100%;\s*\n\s*height: clamp\(88px, 22vw, 104px\);\s*\n\s*object-fit: cover;\s*\n\s*object-position: center 52%;/);
		assert.match(CSS_SOURCE, /@media \(min-width: 1024px\) \{\s*\n\s*\.hc-masthead-img \{\s*\n\s*height: clamp\(82px, 6\.4vw, 92px\);/);
		assert.doesNotMatch(CSS_SOURCE, /max-height: min\(26vh, 288px\)/);
		assert.doesNotMatch(PAGE_SOURCE, /article-deck hc-intro/);
	});

	it('keeps the full personal observations in a closed-by-default Why I settled on this setup disclosure', () => {
		const details = /<details class="hc-why" id="why-this-setup">([\s\S]*?)<\/details>/.exec(PAGE_SOURCE)?.[0] ?? '';
		assert.ok(details, 'why-this-setup details exists');
		assert.match(details, /<summary>Why I settled on this setup<\/summary>/);
		assert.ok(!/^<details[^>]*\bopen\b/.test(details), 'editorial disclosure starts closed');
		assert.ok(!/\bopen\b/.test(details.slice(0, details.indexOf('>'))), 'details element has no open attribute');
		const text = strip(details);
		for (const needle of [
			'frontier-model bill from long autonomous runs',
			'DeepSeek is capable enough for the vast majority of my agent’s work',
			'Autonomous work is where the economics matter most',
			'comparable workloads entirely on premium APIs could easily push $49/month into four figures',
			'costs as much as rent',
		]) {
			assert.ok(text.includes(needle), `expanded editorial retains: ${needle}`);
		}
		// The visible short intro is not repeated verbatim inside the expanded section.
		assert.ok(!text.includes('When I started with AI agents, cost was my biggest concern.'));
	});

	it('moves the restored-setup notice into the calculator itself and keeps it compact', () => {
		const calcAt = PAGE_SOURCE.indexOf('id="build-your-setup"');
		const noticeAt = PAGE_SOURCE.indexOf('id="hc-notice"');
		const headingAt = PAGE_SOURCE.indexOf('id="hc-setup-heading"');
		assert.ok(calcAt > 0 && headingAt > calcAt && noticeAt > headingAt, 'notice sits inside #build-your-setup after its heading');
		assert.match(PAGE_SOURCE, /<p class="hc-notice" id="hc-notice" data-hc-notice hidden role="status"><\/p>/);
		assert.match(PAGE_SOURCE, /We restored your last setup from this browser\./);
		assert.match(CSS_SOURCE, /\.hc-notice \{[\s\S]*?padding: 0\.45rem 0\.65rem;[\s\S]*?font-size: 0\.8rem;/);
	});

	it('preserves calculator, sharing, settings, supporting content, nav and closing CTA contracts', () => {
		for (const id of ['build-your-setup', 'your-monthly-cost', 'compare', 'customize', 'what-it-costs', 'reference', 'how-built', 'limitations', 'faq']) {
			assert.ok(PAGE_SOURCE.includes(`id="${id}"`), `preserved #${id}`);
		}
		assert.match(PAGE_SOURCE, /data-hc-my-setup/);
		assert.match(PAGE_SOURCE, /data-hc-copy/);
		assert.match(PAGE_SOURCE, /data-hc-open="customize"/);
		assert.match(PAGE_SOURCE, /Want to build an AI agent setup like mine\?/);
		assert.match(PAGE_SOURCE, /href="\/start\/"/);
	});
});

describe('Layout refinement — built HTML mirrors the compact source', { skip: built ? false : 'dist/ not built' }, () => {
	it('renders the compact overview, closed disclosure and new hero in the built page', () => {
		const text = strip(builtOverview);
		assert.match(text, /\$6–\$200 a month/);
		assert.match(text, /About \$\d+ a month average API model spending \(90 days\)/);
		assert.match(text, /ChatGPT Plus \+ DeepSeek/);
		assert.match(text, /Try my setup/);
		assert.match(html, /<details class="hc-why" id="why-this-setup">/);
		assert.match(html, /<summary>Why I settled on this setup<\/summary>/);
		assert.match(html, /hc-masthead-img/);
	});
});
