/**
 * Editorial lead design pass — lightweight intro above the calculator,
 * mobile hero removed, no intro cards, closed reasoning disclosure.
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

const strip = (value) => value.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const overviewSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('id="build-your-setup"'));
const overviewText = strip(overviewSource);
const details = /<details class="hc-why" id="why-this-setup">([\s\S]*?)<\/details>/.exec(PAGE_SOURCE)?.[0] ?? '';
const detailsText = strip(details);
const builtOverview = built
	? strip(html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="build-your-setup"')))
	: '';

describe('Editorial lead — lightweight intro above the calculator', () => {
	it('keeps one plain editorial lead with the answer, personal note, setup and $49 average', () => {
		assert.match(PAGE_SOURCE, /<section class="hc-overview" id="the-answer" aria-label="Cost summary and my setup">/);
		assert.match(PAGE_SOURCE, /<div id="my-setup">/);
		assert.match(PAGE_SOURCE, /<p class="hc-answer-lead" id="hc-answer-heading">/);
		assert.ok(PAGE_SOURCE.indexOf('id="my-setup"') < PAGE_SOURCE.indexOf('id="build-your-setup"'));
		for (const needle of [
			'$6–$200 a month',
			'with DeepSeek, depending on your workload',
			'When I started with AI agents, cost was my biggest concern.',
			'After months with OpenClaw and Hermes, I do most of my agent work with DeepSeek and use ChatGPT Plus when I need a frontier model.',
			'My setup',
			'ChatGPT Plus ($20/month)',
			'DeepSeek V4.1 Flash',
			'My average API model spending: about $49 a month over 90 days.',
			'Model spending only; excludes subscriptions, hosting and hardware.',
			'Why I settled on this setup',
		]) {
			assert.ok(overviewText.includes(needle), `editorial lead contains: ${needle}`);
		}
	});

	it('removes the oversized intro card, nested cards and redundant heading/copy', () => {
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-grid/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-setup/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-answer-sub/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-head/);
		assert.doesNotMatch(PAGE_SOURCE, /Tools \/ AI agent costs/);
		assert.doesNotMatch(PAGE_SOURCE, /Three choices\. The estimate updates as you change them\./);
		const overviewCss = /\.hc-overview \{[\s\S]*?\n\}/.exec(CSS_SOURCE)?.[0] ?? '';
		assert.match(overviewCss, /padding: 0;/);
		assert.match(overviewCss, /border: 0;/);
		assert.match(overviewCss, /background: transparent;/);
		assert.match(overviewCss, /border-radius: 0;/);
		// Actions are an editorial row, not a nested card.
		assert.match(CSS_SOURCE, /\.hc-actions \{[\s\S]*?display: flex;[\s\S]*?flex-wrap: wrap;/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-overview-setup \{/);
	});

	it('shows the lobster hero on desktop but removes it on mobile', () => {
		assert.match(PAGE_SOURCE, /class="hc-masthead-img"/);
		assert.match(PAGE_SOURCE, /alt="[^"]*lobster[^"]*"/i);
		assert.match(CSS_SOURCE, /\.hc-masthead-img \{\s*\n\s*display: block;\s*\n\s*width: 100%;\s*\n\s*height: clamp\(88px, 22vw, 104px\);/);
		assert.match(CSS_SOURCE, /@media \(min-width: 1024px\) \{\s*\n\s*\.hc-masthead-img \{\s*\n\s*height: clamp\(82px, 6\.4vw, 92px\);/);
		assert.match(CSS_SOURCE, /@media \(max-width: 760px\) \{\s*\n\s*\.hc-masthead-art \{\s*\n\s*display: none;/);
	});

	it('keeps the prefill qualification accessible without adding visual weight', () => {
		assert.match(PAGE_SOURCE, /data-hc-my-setup aria-describedby="hc-prefill-note"/);
		assert.match(PAGE_SOURCE, /<span class="hc-sr-only" id="hc-prefill-note">/);
		const note = /<span class="hc-sr-only" id="hc-prefill-note">([\s\S]*?)<\/span>/.exec(PAGE_SOURCE)?.[1] ?? '';
		const noteText = strip(note);
		assert.ok(noteText.includes('total operating cost at list prices'));
		assert.ok(noteText.includes('plan + electricity included'));
		assert.match(CSS_SOURCE, /\.hc-sr-only \{/);
	});

	it('keeps the longer reasoning and qualifications in a closed-by-default disclosure', () => {
		assert.ok(details, 'why-this-setup details exists');
		assert.match(details, /<summary>Why I settled on this setup<\/summary>/);
		assert.ok(!/^<details[^>]*\bopen\b/.test(details), 'editorial disclosure starts closed');
		for (const needle of [
			'horror stories about enormous API bills',
			'frontier-model bill from long autonomous runs',
			'DeepSeek is capable enough for the vast majority of my agent’s work',
			'Autonomous work is where the economics matter most',
			'comparable workloads entirely on premium APIs could easily push $49/month into four figures',
			'costs as much as rent',
			'at the December 2026 run rate (first 23 days), model spending was $131 a month',
			'Light use costs a few dollars; heavy use and premium models cost considerably more.',
			'Measured spending is reconstructed from my local Hermes and OpenClaw ledgers at dated list prices, not a complete operating cost.',
			'This calculator won’t predict your exact bill.',
		]) {
			assert.ok(detailsText.includes(needle), `disclosure retains: ${needle}`);
		}
		// Personal observations live in the disclosure, not repeated in the visible lead.
		const leadText = strip(PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('<details class="hc-why"')));
		assert.ok(!leadText.includes('costs as much as rent'));
		assert.ok(!leadText.includes('horror stories'));
	});

	it('puts the calculator heading and first usage control directly after the lead', () => {
		const calc = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="build-your-setup"'), PAGE_SOURCE.indexOf('id="compare"'));
		assert.match(calc, /<h2 class="hc-h2" id="hc-setup-heading" tabindex="-1">Estimate your monthly cost<\/h2>/);
		assert.ok(calc.indexOf('id="hc-setup-heading"') < calc.indexOf('data-hc-usage'));
		assert.match(calc, /<legend class="hc-legend">How do you use your agent\?<\/legend>/);
		assert.match(calc, /<p class="hc-notice" id="hc-notice" data-hc-notice hidden role="status"><\/p>/);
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
		assert.match(PAGE_SOURCE, /harness_cost_my_setup/);
	});
});

describe('Editorial lead — built HTML mirrors the source', { skip: built ? false : 'dist/ not built' }, () => {
	it('renders the plain lead, closed disclosure and desktop hero in the built page', () => {
		assert.match(builtOverview, /\$6–\$200 a month with DeepSeek, depending on your workload\./);
		assert.match(builtOverview, /When I started with AI agents, cost was my biggest concern\./);
		assert.match(builtOverview, /ChatGPT Plus \(\$20\/month\) through Codex for frontier work, plus DeepSeek V4\.1 Flash/);
		assert.match(builtOverview, /My average API model spending: about \$49 a month over 90 days\./);
		assert.match(builtOverview, /Try my setup/);
		assert.match(builtOverview, /Why I settled on this setup/);
		assert.match(html, /<details class="hc-why" id="why-this-setup">/);
		assert.match(html, /hc-masthead-img/);
	});
});
