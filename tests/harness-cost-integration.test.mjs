/**
 * Published-release integration checks for the AI Harness Cost Calculator.
 *
 * The final shipping pass promotes the tool: Tools nav entry, contextual links
 * from the four relevant articles, sitemap inclusion and indexability. The page
 * still keeps metadata, structured data and outbound related reading, and every
 * internal link on the page must resolve.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const TOOL_PATH = '/tools/ai-harness-cost-calculator/';
const DEEPSEEK_PATH = '/tools/deepseek-usage-windows/';

const CONTEXTUAL_POSTS = [
	'cost-to-run-an-agent',
	'best-ai-model-for-agent-work',
	'my-175-ai-agent-rig',
	'how-do-you-throw-something-at-an-agent-for-nine-hours',
];

const header = read('src/components/Header.astro');
const toolPage = read('src/pages/tools/ai-harness-cost-calculator.astro');
const consts = read('src/consts.ts');

describe('Published release: discovery links (source)', () => {
	it('keeps the shared tools array and lists the Cost Calculator', () => {
		const arrays = header.match(/const tools = \[/g) ?? [];
		assert.equal(arrays.length, 1, 'single tools array');
		assert.match(header, /href: '\/tools\/deepseek-usage-windows\/'/);
		assert.ok(header.includes(TOOL_PATH), 'Header links the calculator');
		assert.match(header, /label: 'Cost Calculator'/);
	});

	it('links the calculator contextually from the four relevant articles', () => {
		for (const slug of CONTEXTUAL_POSTS) {
			const post = read(`src/content/blog/${slug}.md`);
			assert.ok(post.includes(`(${TOOL_PATH})`), `${slug} links the calculator`);
		}
	});

	it('is published: no noindex and not in HIDDEN_PATHS', () => {
		assert.doesNotMatch(toolPage, /<BaseHead[\s\S]*?noindex=\{true\}/);
		assert.ok(!consts.includes(TOOL_PATH), 'HIDDEN_PATHS no longer includes the tool path');
	});

	it('the tool page still links out to the DeepSeek calculator and cost posts', () => {
		assert.ok(toolPage.includes(`href="${DEEPSEEK_PATH}"`), 'related reading keeps DeepSeek');
		for (const slug of ['cost-to-run-an-agent', 'best-ai-model-for-agent-work', 'my-175-ai-agent-rig']) {
			assert.ok(toolPage.includes(`href="/blog/${slug}/"`), `tool links /blog/${slug}/`);
		}
	});
});

describe('Tool page metadata and structured data (source)', () => {
	it('passes a descriptive title, description and OG card to BaseHead', () => {
		assert.match(toolPage, /<BaseHead[\s\S]*?type="website"[\s\S]*?image="\/images\/og\/ai-harness-cost-calculator\.jpg"/);
		const desc = toolPage.match(/const pageDescription =\s*'([^']+)'/)?.[1] ?? '';
		assert.ok(desc.length >= 110 && desc.length <= 170, `meta description length ${desc.length}`);
		assert.match(desc, /OpenClaw/);
		assert.match(desc, /Hermes/);
		assert.match(toolPage, /const canonicalToolUrl = new URL\('\/tools\/ai-harness-cost-calculator\/', Astro\.site\)\.href;/);
	});

	it('derives WebApplication and FAQPage schema from the visible FAQ helper', () => {
		assert.match(toolPage, /'@type': 'WebApplication'/);
		assert.match(toolPage, /'@type': 'FAQPage'/);
		assert.match(toolPage, /mainEntity: faqEntries\(\)\.map/);
		assert.match(toolPage, /<script type="application\/ld\+json" set:html=\{JSON\.stringify\(faqSchema\)\} \/>/);
	});
});

const distToolPath = join(root, 'dist/tools/ai-harness-cost-calculator/index.html');
const distBuilt = existsSync(distToolPath);

function resolvesInDist(href) {
	const clean = href.split('#')[0].split('?')[0];
	if (!clean) return true;
	if (clean.endsWith('/')) return existsSync(join(root, 'dist', clean, 'index.html')) || existsSync(join(root, 'dist', clean));
	return existsSync(join(root, 'dist', clean)) || existsSync(join(root, 'dist', clean, 'index.html'));
}

describe('Built HTML: published page', { skip: distBuilt ? false : 'dist/ not built — run npm run build first' }, () => {
	const distToolHtml = readFileSync(distToolPath, 'utf8');

	it('is indexable and listed in the sitemap', () => {
		assert.doesNotMatch(distToolHtml, /<meta name="robots" content="noindex/);
		const sitemap = existsSync(join(root, 'dist/sitemap-0.xml')) ? readFileSync(join(root, 'dist/sitemap-0.xml'), 'utf8') : '';
		if (sitemap) assert.ok(sitemap.includes(TOOL_PATH), 'sitemap includes the calculator');
		assert.match(distToolHtml, /href="\/tools\/ai-harness-cost-calculator\/"/, 'site navigation links the calculator');
	});

	it('ships OG/Twitter tags and a meta description', () => {
		assert.match(distToolHtml, /property="og:title" content="AI Harness Cost Calculator: OpenClaw &amp; Hermes"/);
		assert.match(distToolHtml, /property="og:description" content="[^"]{80,}"/);
		assert.match(distToolHtml, /name="twitter:card" content="summary_large_image"/);
		assert.match(distToolHtml, /name="description" content="[^"]{110,170}"/);
	});

	it('resolves every internal href on the calculator page', () => {
		const hrefs = [...distToolHtml.matchAll(/href="(\/[^"#][^"]*)"/g)].map((m) => m[1]);
		assert.ok(hrefs.length > 5, 'page has internal links');
		const unresolved = [...new Set(hrefs)].filter((href) => !resolvesInDist(href) && !href.startsWith('/_astro/'));
		assert.deepEqual(unresolved, [], `unresolved internal links: ${unresolved.join(', ')}`);
	});

	it('the four contextual articles link the calculator in the built HTML', () => {
		for (const slug of CONTEXTUAL_POSTS) {
			const built = join(root, `dist/blog/${slug}/index.html`);
			assert.ok(existsSync(built), `${slug} built`);
			assert.ok(readFileSync(built, 'utf8').includes(`href="${TOOL_PATH}"`), `${slug} links the calculator`);
		}
	});
});
