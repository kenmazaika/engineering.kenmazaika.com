/**
 * Final editorial and spacing pass — shared DeepSeek lavender band, compact
 * mobile hero rhythm, aligned gutters, personal observation intro, shortened
 * "Why this setup works" disclosure, and direct transition into the calculator.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const PAGE_SOURCE = readFileSync(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url), 'utf8');
const CSS_SOURCE = readFileSync(new URL('../src/styles/ai-harness-cost-calculator.css', import.meta.url), 'utf8');
const SHARED_CSS = readFileSync(new URL('../src/styles/tool-intro.css', import.meta.url), 'utf8');
const DEEPSEEK_PAGE = readFileSync(new URL('../src/pages/tools/deepseek-usage-windows.astro', import.meta.url), 'utf8');
const DEEPSEEK_CSS = readFileSync(new URL('../src/styles/deepseek-usage-windows.css', import.meta.url), 'utf8');
const pagePath = fileURLToPath(new URL('../dist/tools/ai-harness-cost-calculator/index.html', import.meta.url));
const built = existsSync(pagePath);
const html = built ? readFileSync(pagePath, 'utf8') : '';

const strip = (value) => value.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').replace(/\{' '\}/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
const bandSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="the-answer"'), PAGE_SOURCE.indexOf('<div class="article-shell hc-tool-shell">'));
const bandText = strip(bandSource);
const personalSource = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="my-setup"'), PAGE_SOURCE.indexOf('id="build-your-setup"'));
const personalText = strip(personalSource);
const personalLeadText = strip(PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('<p class="hc-personal-lead">'), PAGE_SOURCE.indexOf('<div class="hc-actions">')));
const details = /<details class="hc-why" id="why-this-setup">([\s\S]*?)<\/details>/.exec(PAGE_SOURCE)?.[0] ?? '';
const detailsText = strip(details);
const methodText = strip(PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('id="how-built"'), PAGE_SOURCE.indexOf('id="faq"')));

describe('Final editorial and spacing pass — shared hero, mobile rhythm and shortened explanation', () => {
	it('keeps the shared DeepSeek hero styling and the original lobster artwork', () => {
		assert.match(PAGE_SOURCE, /import '\.\.\/\.\.\/styles\/tool-intro\.css';/);
		assert.match(DEEPSEEK_PAGE, /import '\.\.\/\.\.\/styles\/tool-intro\.css';/);
		assert.match(PAGE_SOURCE, /<div class="tool-intro-band hc-hero-band" id="the-answer"/);
		assert.match(PAGE_SOURCE, /<figure class="tool-masthead-art">/);
		assert.match(PAGE_SOURCE, /class="tool-masthead-img"/);
		assert.match(PAGE_SOURCE, /<h1 class="tool-intro-title hc-hero-title">/);
		assert.match(PAGE_SOURCE, /<p class="tool-intro-opening hc-hero-opening" id="hc-answer-heading">/);
		assert.match(PAGE_SOURCE, /alt="[^"]*lobster[^"]*"/i);
		assert.ok(PAGE_SOURCE.indexOf('class="tool-masthead-art"') < PAGE_SOURCE.indexOf('hc-hero-title'));
		// Shared sheet still carries the lavender band and desktop cap; DeepSeek is untouched.
		assert.match(SHARED_CSS, /\.tool-intro-band \{\s*\n\s*background: var\(--color-bg-secondary\);\s*\n\s*border-bottom: 1px solid var\(--color-text\);/);
		assert.match(SHARED_CSS, /max-height: var\(--tool-intro-art-max, 58vh\);/);
		assert.doesNotMatch(DEEPSEEK_CSS, /\.dw-intro-band \{/);
		assert.doesNotMatch(DEEPSEEK_CSS, /\.dw-masthead-img \{/);
		// Mobile artwork height is slightly reduced only on the calculator, preserving composition.
		assert.match(CSS_SOURCE, /--tool-intro-mobile-pad: 1\.35rem 1\.25rem 1\.5rem;/);
		assert.match(CSS_SOURCE, /@media \(max-width: 760px\) \{\s*\n\s*\.hc-hero-band \.tool-masthead-img \{\s*\n\s*height: clamp\(188px, 51vw, 206px\);\s*\n\s*object-fit: cover;\s*\n\s*object-position: center 45%;/);
	});

	it('tightens the mobile hero rhythm, adds white top padding and aligns hero/body gutters', () => {
		// Hero shell: 1.25rem mobile gutters = the 2.5rem total gutter of the 840px article shell.
		assert.match(CSS_SOURCE, /--tool-intro-mobile-pad: 1\.35rem 1\.25rem 1\.5rem;/);
		assert.match(CSS_SOURCE, /@media \(max-width: 760px\) \{\s*\n\s*\.hc-page \.hc-tool-shell \{\s*\n\s*padding-top: 1\.85rem;/);
		// The old late .85rem and .1rem overrides are gone.
		assert.doesNotMatch(CSS_SOURCE, /padding-top: 0\.85rem;\s*\n\s*\}\s*\n\s*\n\s*\.hc-page \.hc-intro-shell/);
		assert.doesNotMatch(CSS_SOURCE, /padding-top: 0\.1rem;/);
		// Divider and heading get real breathing room at both sizes.
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-section\.hc-setup \{\s*\n\s*margin-top: 1\.5rem;\s*\n\s*padding-top: 1\.3rem;\s*\n\s*border-top: 1px solid var\(--color-border\);/);
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-setup \.hc-h2 \{\s*\n\s*margin-bottom: 0\.55rem;/);
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-section\.hc-setup \{\s*\n\s*margin-top: 1\.45rem;\s*\n\s*padding-top: 1\.15rem;/);
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-setup \.hc-h2 \{\s*\n\s*margin-bottom: 0\.55rem;\s*\n\s*font-size: 1\.35rem;/);
	});

	it('keeps the headline and opening cost paragraph inside the lavender band', () => {
		for (const needle of [
			'How much does it cost to run OpenClaw or Hermes?',
			'Using DeepSeek, you can run OpenClaw or Hermes for roughly $6–$200 a month, depending on your workload.',
			'Heavy agent workloads on premium APIs can cost thousands.',
		]) {
			assert.ok(bandText.includes(needle), `lavender band states: ${needle}`);
		}
		assert.ok(!bandText.includes('When I started'), 'personal paragraph is on white, not in the band');
	});

	it('uses the new experience-based personal introduction on white', () => {
		assert.match(PAGE_SOURCE, /<div class="hc-overview" id="my-setup">/);
		const paragraphs = PAGE_SOURCE.match(/<p class="hc-personal-lead">/g) ?? [];
		assert.equal(paragraphs.length, 2, 'personal intro is two paragraphs');
		const expected = [
			'When I started using AI agents, I was worried about runaway API bills.',
			'From what I’ve seen, many OpenClaw and Hermes power users have converged on a similar setup',
			'DeepSeek for high-volume agent work',
			'a $20/month ChatGPT Plus subscription for frontier models through Codex',
			'and other models when specific tasks warrant them.',
			'That’s roughly how I run my agents today.',
			'My API costs averaged $49/month over 90 days, excluding subscriptions and hosting.',
		];
		for (const needle of expected) {
			assert.ok(personalLeadText.includes(needle), `personal intro states: ${needle}`);
		}
		// Observation framing stays personal, not a measured statistic.
		assert.ok(personalLeadText.includes('From what I’ve seen'));
		assert.ok(personalLeadText.includes('That’s roughly how I run my agents today.'));
		assert.doesNotMatch(personalLeadText, /study|survey|percent|%|most users/i);
		for (const needle of ['Try my setup', 'Why this setup works']) {
			assert.ok(personalText.includes(needle), `white section actions state: ${needle}`);
		}
		assert.match(personalSource, /<button type="button" class="hc-btn hc-btn-primary" data-hc-my-setup aria-describedby="hc-prefill-note">Try my setup<\/button>/);
		assert.match(personalSource, /<details class="hc-why" id="why-this-setup">/);
		assert.match(personalSource, /<summary>Why this setup works<\/summary>/);
		assert.ok(!/^<details[^>]*\bopen\b/.test(details), 'disclosure starts closed');
	});

	it('shortens Why this setup works to the three replacement paragraphs', () => {
		for (const needle of [
			'A long autonomous agent sprint can make thousands of model calls. At premium API prices, that adds up quickly.',
			'DeepSeek is capable enough for most of my agent’s work, particularly when I take advantage of off-peak pricing.',
			'I still use frontier models when their additional capabilities are worth it.',
			'Running everything on premium APIs could turn an affordable hobby into something that costs as much as rent.',
			'Use the calculator to explore what different configurations might cost for your own workload.',
		]) {
			assert.ok(detailsText.includes(needle), `short explanation states: ${needle}`);
		}
		const paragraphsInBody = (details.match(/<p>/g) ?? []).length;
		assert.equal(paragraphsInBody, 3, 'disclosure contains three short paragraphs');
		for (const removed of [
			'The expensive part is rarely an ordinary conversation',
			'DeepSeek changed that.',
			'Autonomous work is where the economics matter most.',
			'This calculator won’t predict your exact bill.',
		]) {
			assert.ok(!detailsText.includes(removed), `removed repetitive explanation: ${removed}`);
		}
	});

	it('keeps detailed qualifications and provenance in the method section', () => {
		for (const needle of [
			'The 90-day measured average (about $49 a month) is reconstructed from my local OpenClaw and Hermes ledgers at dated list prices.',
			'It excludes subscriptions, hosting and hardware, and is not a complete operating cost.',
			'At the December 2026 run rate (first 23 days), API model spending was $131 a month.',
		]) {
			assert.ok(methodText.includes(needle), `method section retains: ${needle}`);
		}
	});

	it('removes the old purple pricing type, setup kicker and extra labels', () => {
		for (const dead of ['hc-answer-lead', 'hc-answer-range', 'hc-spend-note', 'hc-recommend', 'hc-kicker', 'hc-intro-band', 'hc-masthead-art', 'hc-masthead-img']) {
			assert.ok(!PAGE_SOURCE.includes(dead), `old lead markup removed: ${dead}`);
		}
		assert.doesNotMatch(CSS_SOURCE, /\.hc-answer-range \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-recommend \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-spend-note \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-kicker \{/);
		assert.match(CSS_SOURCE, /\.hc-why summary \{[\s\S]{0,220}?color: var\(--hc-accent\);/);
		assert.equal((personalLeadText.match(/ChatGPT Plus/g) ?? []).length, 1);
		assert.equal((personalLeadText.match(/DeepSeek/g) ?? []).length, 1);
	});

	it('transitions directly from the actions into the calculator with a section rule', () => {
		assert.match(PAGE_SOURCE, /<h2 class="hc-h2" id="hc-setup-heading" tabindex="-1">Estimate your monthly cost<\/h2>/);
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-section\.hc-setup \{\s*\n\s*margin-top: 1\.5rem;\s*\n\s*padding-top: 1\.3rem;\s*\n\s*border-top: 1px solid var\(--color-border\);/);
		assert.match(CSS_SOURCE, /\.hc-actions \{\s*\n\s*display: flex;[\s\S]{0,140}?margin: 1\.35rem 0 1\.45rem;/);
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

describe('Final editorial and spacing pass — built HTML mirrors the source', { skip: built ? false : 'dist/ not built' }, () => {
	it('renders the lavender band, two-paragraph personal intro and shortened disclosure', () => {
		assert.match(html, /class="tool-intro-band hc-hero-band" id="the-answer"/);
		assert.match(html, /class="tool-masthead-img"/);
		assert.match(html, /<h1 class="tool-intro-title hc-hero-title">How much does it cost to run OpenClaw or Hermes\?<\/h1>/);
		const builtBand = strip(html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="my-setup"')));
		assert.match(builtBand, /Using DeepSeek, you can run OpenClaw or Hermes for roughly \$6–\$200 a month, depending on your workload\./);
		assert.match(builtBand, /Heavy agent workloads on premium APIs can cost thousands\./);
		const builtPersonal = strip(html.slice(html.indexOf('id="my-setup"'), html.indexOf('id="build-your-setup"')));
		assert.match(builtPersonal, /When I started using AI agents, I was worried about runaway API bills\./);
		assert.match(builtPersonal, /From what I’ve seen, many OpenClaw and Hermes power users have converged on a similar setup: DeepSeek for high-volume agent work/);
		assert.match(builtPersonal, /That’s roughly how I run my agents today\. My API costs averaged \$49\/month over 90 days, excluding subscriptions and hosting\./);
		assert.match(builtPersonal, /Try my setup/);
		assert.match(builtPersonal, /Why this setup works/);
		assert.doesNotMatch(builtPersonal, /DeepSeekfor/);
		assert.match(html, /<details class="hc-why" id="why-this-setup">/);
		assert.match(strip(html.slice(html.indexOf('id="why-this-setup"'), html.indexOf('id="build-your-setup"'))), /Use the calculator to explore what different configurations might cost for your own workload\./);
	});
});
