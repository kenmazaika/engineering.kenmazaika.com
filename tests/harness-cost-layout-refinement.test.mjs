/**
 * Hero and editorial refinement — reuse the DeepSeek Usage Windows intro band,
 * put the headline + opening cost paragraph inside the lavender band, and keep
 * the personal lead/actions on white before the calculator.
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

describe('Hero and editorial refinement — shared tool intro band + white editorial lead', () => {
	it('reuses the DeepSeek Usage Windows hero styling through one shared stylesheet', () => {
		assert.match(PAGE_SOURCE, /import '\.\.\/\.\.\/styles\/tool-intro\.css';/);
		assert.match(DEEPSEEK_PAGE, /import '\.\.\/\.\.\/styles\/tool-intro\.css';/);
		assert.match(PAGE_SOURCE, /<div class="tool-intro-band hc-hero-band" id="the-answer"/);
		assert.match(DEEPSEEK_PAGE, /<div class="tool-intro-band dw-intro-band">/);
		assert.match(PAGE_SOURCE, /<figure class="tool-masthead-art">/);
		assert.match(PAGE_SOURCE, /class="tool-masthead-img"/);
		assert.match(PAGE_SOURCE, /<h1 class="tool-intro-title hc-hero-title">/);
		assert.match(PAGE_SOURCE, /<p class="tool-intro-opening hc-hero-opening" id="hc-answer-heading">/);
		assert.match(DEEPSEEK_PAGE, /<h1 class="tool-intro-title">DeepSeek Usage Windows<\/h1>/);
		// The shared sheet carries the lavender band, full-bleed art cap and shell.
		assert.match(SHARED_CSS, /\.tool-intro-band \{\s*\n\s*background: var\(--color-bg-secondary\);\s*\n\s*border-bottom: 1px solid var\(--color-text\);/);
		assert.match(SHARED_CSS, /\.tool-intro-band \.tool-masthead-img \{\s*\n\s*display: block;\s*\n\s*width: 100%;\s*\n\s*height: auto;/);
		assert.match(SHARED_CSS, /@media \(min-width: 761px\) \{\s*\n\s*\.tool-intro-band \.tool-masthead-img \{\s*\n\s*max-height: var\(--tool-intro-art-max, 58vh\);\s*\n\s*object-fit: cover;\s*\n\s*object-position: var\(--tool-intro-art-position, center\);/);
		assert.match(SHARED_CSS, /\.tool-intro-band \.tool-intro-title \{[\s\S]{0,280}?font-family: var\(--font-heading\);[\s\S]{0,120}?line-height: 0\.98;[\s\S]{0,80}?letter-spacing: -0\.045em;/);
		// DeepSeek's stylesheet no longer redeclares the band/art/headline itself.
		assert.doesNotMatch(DEEPSEEK_CSS, /\.dw-intro-band \{/);
		assert.doesNotMatch(DEEPSEEK_CSS, /\.dw-masthead-img \{/);
		assert.doesNotMatch(DEEPSEEK_CSS, /\.dw-header h1 \{/);
	});

	it('keeps the original lobster artwork above the headline inside the lavender band', () => {
		assert.match(PAGE_SOURCE, /alt="[^"]*lobster[^"]*"/i);
		assert.match(PAGE_SOURCE, /<Picture|<picture/);
		assert.ok(PAGE_SOURCE.indexOf('class="tool-masthead-art"') < PAGE_SOURCE.indexOf('hc-hero-title'));
		assert.ok(PAGE_SOURCE.indexOf('hc-hero-title') < PAGE_SOURCE.indexOf('hc-answer-heading'));
		assert.match(CSS_SOURCE, /\.hc-hero-band \{[\s\S]{0,300}?--tool-intro-title-max: 100%;[\s\S]{0,160}?--tool-intro-title-size: clamp\(2\.35rem, 4\.6vw, 4rem\);/);
		assert.match(CSS_SOURCE, /\.hc-hero-band \.hc-hero-opening \{[\s\S]{0,100}?color: var\(--hc-ink\);/);
		assert.match(CSS_SOURCE, /\.hc-hero-band \.hc-hero-opening strong \{[\s\S]{0,80}?color: var\(--hc-ink\);/);
	});

	it('places the headline and opening cost paragraph inside the lavender band', () => {
		for (const needle of [
			'How much does it cost to run OpenClaw or Hermes?',
			'Using DeepSeek, you can run OpenClaw or Hermes for roughly $6–$200 a month, depending on your workload.',
			'Heavy agent workloads on premium APIs can cost thousands.',
		]) {
			assert.ok(bandText.includes(needle), `lavender band states: ${needle}`);
		}
		assert.ok(!bandText.includes('When I started'), 'personal paragraph is on white, not in the band');
		assert.ok(PAGE_SOURCE.indexOf('hc-tool-shell') > PAGE_SOURCE.indexOf('hc-answer-heading'));
	});

	it('puts the personal paragraph, Try my setup and Why I use both models on the white section', () => {
		assert.match(PAGE_SOURCE, /<div class="hc-overview" id="my-setup">/);
		assert.ok(PAGE_SOURCE.indexOf('id="my-setup"') < PAGE_SOURCE.indexOf('id="build-your-setup"'));
		const personal = PAGE_SOURCE.slice(PAGE_SOURCE.indexOf('<p class="hc-personal-lead">'), PAGE_SOURCE.indexOf('<div class="hc-actions">'));
		for (const needle of [
			'When I started, I was worried about runaway API bills.',
			'ChatGPT Plus ($20/month)',
			'through Codex for frontier work',
			'DeepSeek',
			'off-peak for most of my agent work.',
			'My API costs averaged',
			'$49/month',
			'over 90 days, before subscriptions and hosting.',
		]) {
			assert.ok(strip(personal).includes(needle), `personal paragraph states: ${needle}`);
		}
		for (const needle of ['Try my setup', 'Why I use both models']) {
			assert.ok(personalText.includes(needle), `white section actions state: ${needle}`);
		}
		assert.match(personalSource, /<button type="button" class="hc-btn hc-btn-primary" data-hc-my-setup aria-describedby="hc-prefill-note">Try my setup<\/button>/);
		assert.match(personalSource, /<details class="hc-why" id="why-this-setup">/);
		assert.match(personalSource, /<summary>Why I use both models<\/summary>/);
		assert.ok(!/^<details[^>]*\bopen\b/.test(details), 'disclosure starts closed');
	});

	it('removes the old purple pricing type, setup kicker and extra labels', () => {
		for (const dead of ['hc-answer-lead', 'hc-answer-range', 'hc-spend-note', 'hc-recommend', 'hc-kicker', 'hc-intro-band', 'hc-masthead-art', 'hc-masthead-img']) {
			assert.ok(!PAGE_SOURCE.includes(dead), `old lead markup removed: ${dead}`);
		}
		assert.doesNotMatch(CSS_SOURCE, /\.hc-answer-range \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-recommend \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-spend-note \{/);
		assert.doesNotMatch(CSS_SOURCE, /\.hc-kicker \{/);
		// Purple is left to links/buttons; the disclosure summary remains a purple action.
		assert.match(CSS_SOURCE, /\.hc-why summary \{[\s\S]{0,220}?color: var\(--hc-accent\);/);
		assert.equal((personalLeadText.match(/ChatGPT Plus \(\$20\/month\)/g) ?? []).length, 1);
		assert.equal((personalLeadText.match(/DeepSeek/g) ?? []).length, 1);
	});

	it('preserves the longer reasoning and qualifications in the disclosure and method', () => {
		for (const needle of [
			'frontier-model bill from long autonomous runs',
			'DeepSeek changed that.',
			'DeepSeek’s off-peak pricing',
			'costs as much as rent',
			'This calculator won’t predict your exact bill.',
			'Light use costs a few dollars; heavy use and premium models cost considerably more.',
		]) {
			assert.ok(detailsText.includes(needle), `disclosure retains: ${needle}`);
		}
		for (const needle of [
			'The 90-day measured average (about $49 a month) is reconstructed from my local OpenClaw and Hermes ledgers at dated list prices.',
			'It excludes subscriptions, hosting and hardware, and is not a complete operating cost.',
			'At the December 2026 run rate (first 23 days), API model spending was $131 a month.',
		]) {
			assert.ok(methodText.includes(needle), `method section retains: ${needle}`);
		}
	});

	it('transitions directly from the actions into the calculator with a section rule', () => {
		assert.match(PAGE_SOURCE, /<h2 class="hc-h2" id="hc-setup-heading" tabindex="-1">Estimate your monthly cost<\/h2>/);
		assert.match(CSS_SOURCE, /\.hc-tool > \.hc-section\.hc-setup \{\s*\n\s*border-top: 1px solid var\(--color-border\);/);
		assert.match(CSS_SOURCE, /\.hc-page \.hc-tool-shell \{\s*\n\s*padding-top: clamp\(1\.6rem, 3vw, 2\.35rem\);/);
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

describe('Hero and editorial refinement — built HTML mirrors the source', { skip: built ? false : 'dist/ not built' }, () => {
	it('renders the shared lavender band, opening paragraph and white editorial section', () => {
		assert.match(html, /class="tool-intro-band hc-hero-band" id="the-answer"/);
		assert.match(html, /class="tool-masthead-img"/);
		assert.match(html, /<h1 class="tool-intro-title hc-hero-title">How much does it cost to run OpenClaw or Hermes\?<\/h1>/);
		const builtBand = strip(html.slice(html.indexOf('id="the-answer"'), html.indexOf('id="my-setup"')));
		assert.match(builtBand, /Using DeepSeek, you can run OpenClaw or Hermes for roughly \$6–\$200 a month, depending on your workload\./);
		assert.match(builtBand, /Heavy agent workloads on premium APIs can cost thousands\./);
		const builtPersonal = strip(html.slice(html.indexOf('id="my-setup"'), html.indexOf('id="build-your-setup"')));
		assert.match(builtPersonal, /When I started, I was worried about runaway API bills\./);
		assert.match(builtPersonal, /My API costs averaged \$49\/month over 90 days, before subscriptions and hosting\./);
		assert.match(builtPersonal, /Try my setup/);
		assert.match(builtPersonal, /Why I use both models/);
		assert.match(html, /<details class="hc-why" id="why-this-setup">/);
	});
});
