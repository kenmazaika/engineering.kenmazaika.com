/**
 * Editorial and visual refinement — illustrated masthead on mobile and desktop,
 * visible personal argument, plain editorial lead, closed "Why this combination?"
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

const strip = (value) => value.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\{' '\}/g, ' ').replace(/\s+/g, ' ').trim();
const overviewSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('id="build-your-setup"'));
const overviewText = strip(overviewSource);
const leadVisibleSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('<details class="hc-why"'));
const leadVisibleText = strip(leadVisibleSource);
const details = /<details class="hc-why" id="why-this-setup">([\s\S]*?)<\/details>/.exec(PAGE_SOURCE)?.[0] ?? '';
const detailsText = strip(details);
const methodSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="how-built"'), PAGE_SOURCE.indexOf('id="faq"'));
const methodText = strip(methodSource);
const builtOverview = built
	? strip(html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="build-your-setup"')))
	: '';

describe('Editorial and visual refinement — illustrated masthead + visible story', () => {
	it('restores the original lobster artwork on mobile as a compact banner and keeps it as a desktop plate', () => {
		assert.match(PAGE_SOURCE, /class="hc-masthead-img"/);
		assert.match(PAGE_SOURCE, /alt="[^"]*lobster[^"]*"/i);
		const heroCss = CSS_SOURCE.slice(CSS_SOURCE.indexOf('.hc-masthead-art {'), CSS_SOURCE.indexOf('.hc-page .hc-intro-shell {'));
		assert.match(heroCss, /\.hc-masthead-img \{\s*\n\s*display: block;\s*\n\s*width: 100%;\s*\n\s*height: clamp\(134px, 34vw, 156px\);\s*\n\s*object-fit: cover;\s*\n\s*object-position: center 46%;/);
		assert.match(heroCss, /@media \(min-width: 761px\) \{\s*\n\s*\.hc-masthead-art \{\s*\n\s*width: min\(100% - 2\.5rem, 840px\);\s*\n\s*margin: 0\.55rem auto 0\.4rem;/);
		assert.match(heroCss, /\.hc-masthead-img \{\s*\n\s*height: clamp\(230px, 22vw, 280px\);\s*\n\s*object-position: center 44%;/);
		assert.ok(!/display: none/.test(heroCss), 'the artwork is never hidden');
		// Artwork sits above the title inside the intro band.
		assert.ok(PAGE_SOURCE.indexOf('class="hc-masthead-art"') < PAGE_SOURCE.indexOf('<h1>'));
	});

	it('keeps one plain editorial lead with the visible story, recommended setup and qualification', () => {
		assert.match(PAGE_SOURCE, /<section class="hc-overview" id="the-answer" aria-label="Cost summary and my setup">/);
		assert.match(PAGE_SOURCE, /<div id="my-setup">/);
		assert.match(PAGE_SOURCE, /<p class="hc-answer-lead" id="hc-answer-heading">/);
		assert.ok(PAGE_SOURCE.indexOf('id="my-setup"') < PAGE_SOURCE.indexOf('id="build-your-setup"'));
		for (const needle of [
			'$6–$200 a month',
			'with DeepSeek, depending on your workload',
			'When I started using AI agents, I was worried about enormous API bills.',
			'I’d heard horror stories',
			'the cheaper models I tried weren’t capable enough for my work',
			'After months running OpenClaw and Hermes',
			'averages about $49 a month in API model costs',
			'Running comparable workloads on premium APIs could cost thousands.',
			'That average is API model spending only; it excludes the ChatGPT Plus subscription, hosting and hardware.',
			'My setup',
			'ChatGPT Plus ($20/month) through Codex',
			'DeepSeek V4.1 Flash off-peak for everyday and autonomous work',
			'a combination I see other serious agent users gravitating toward',
			'Why this combination?',
		]) {
			assert.ok(overviewText.includes(needle), `editorial lead contains: ${needle}`);
		}
		// The story is visible by default, not buried only in the disclosure.
		assert.ok(leadVisibleText.includes('worried about enormous API bills'));
		assert.ok(leadVisibleText.includes('could cost thousands'));
		assert.ok(leadVisibleText.includes('averages about $49 a month'));
		assert.ok(!leadVisibleText.includes('$131'), 'dated run-rate detail is not in the visible lead');
	});

	it('removes cards, nested cards, redundant headings and dated fine print from the lead', () => {
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-grid/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-setup/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-answer-sub/);
		assert.doesNotMatch(PAGE_SOURCE, /hc-overview-head/);
		assert.doesNotMatch(PAGE_SOURCE, /Tools \/ AI agent costs/);
		assert.doesNotMatch(PAGE_SOURCE, /Three choices\. The estimate updates as you change them\./);
		assert.doesNotMatch(PAGE_SOURCE, /hc-answer-foot/);
		assert.doesNotMatch(leadVisibleSource, /pricingVerifiedAt|prices checked|90 days of my usage/);
		const overviewCss = /\.hc-overview \{[\s\S]*?\n\}/.exec(CSS_SOURCE)?.[0] ?? '';
		assert.match(overviewCss, /padding: 0;/);
		assert.match(overviewCss, /border: 0;/);
		assert.match(overviewCss, /background: transparent;/);
		assert.match(overviewCss, /border-radius: 0;/);
		assert.match(CSS_SOURCE, /\.hc-actions \{[\s\S]*?display: flex;[\s\S]*?flex-wrap: wrap;/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-overview-setup \{/);
		// The recommended combination is stated once.
		assert.equal((leadVisibleText.match(/ChatGPT Plus \(\$20\/month\)/g) ?? []).length, 1);
		assert.equal((leadVisibleText.match(/DeepSeek V4\.1 Flash/g) ?? []).length, 1);
	});

	it('keeps the prefill note screen-reader-only and the longer reasoning in a closed disclosure', () => {
		assert.match(PAGE_SOURCE, /data-hc-my-setup aria-describedby="hc-prefill-note"/);
		const note = /<span class="hc-sr-only" id="hc-prefill-note">([\s\S]*?)<\/span>/.exec(PAGE_SOURCE)?.[1] ?? '';
		assert.ok(strip(note).includes('total operating cost at list prices'));
		assert.ok(details, 'why-this-setup disclosure exists');
		assert.match(details, /<summary>Why this combination\?<\/summary>/);
		assert.ok(!/^<details[^>]*\bopen\b/.test(details), 'disclosure starts closed');
		for (const needle of [
			'frontier-model bill from long autonomous runs',
			'DeepSeek is capable enough for the vast majority of my agent’s work',
			'Autonomous work is where the economics matter most',
			'could easily push my average into four figures',
			'costs as much as rent',
			'This calculator won’t predict your exact bill.',
			'Light use costs a few dollars; heavy use and premium models cost considerably more.',
		]) {
			assert.ok(detailsText.includes(needle), `disclosure retains: ${needle}`);
		}
	});

	it('moves dated methodology and run-rate detail below the calculator into the method section', () => {
		for (const needle of [
			'The 90-day measured average (about $49 a month) is reconstructed from my local OpenClaw and Hermes ledgers at dated list prices.',
			'It excludes subscriptions, hosting and hardware, and is not a complete operating cost.',
			'At the December 2026 run rate (first 23 days), API model spending was $131 a month.',
		]) {
			assert.ok(methodText.includes(needle), `method section states: ${needle}`);
		}
		assert.match(methodSource, /prices were last verified/i);
		assert.ok(PAGE_SOURCE.indexOf('id="build-your-setup"') < PAGE_SOURCE.indexOf('id="how-built"'));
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

describe('Editorial and visual refinement — built HTML mirrors the source', { skip: built ? false : 'dist/ not built' }, () => {
	it('renders the restored hero, visible story and closed disclosure', () => {
		assert.match(html, /hc-masthead-img/);
		assert.match(builtOverview, /\$6–\$200 a month with DeepSeek, depending on your workload\./);
		assert.match(builtOverview, /When I started using AI agents, I was worried about enormous API bills\./);
		assert.match(builtOverview, /averages about \$49 a month in API model costs\./);
		assert.match(builtOverview, /Running comparable workloads on premium APIs could cost thousands\./);
		assert.match(builtOverview, /ChatGPT Plus \(\$20\/month\) through Codex/);
		assert.match(builtOverview, /Try my setup/);
		assert.match(builtOverview, /Why this combination\?/);
		assert.match(html, /<details class="hc-why" id="why-this-setup">/);
	});
});
