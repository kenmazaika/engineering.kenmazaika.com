/**
 * Unlisted-release integration checks for the AI Harness Cost Calculator.
 *
 * Ken approved shipping the tool as a direct-URL-only page: no Tools nav entry,
 * no blog/DeepSeek links to it, excluded from the sitemap, and noindex.
 * The page still keeps metadata, structured data and outbound related reading,
 * and every internal link on the page must resolve.
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const TOOL_PATH = '/tools/ai-harness-cost-calculator/';
const DEEPSEEK_PATH = '/tools/deepseek-usage-windows/';

const FORMERLY_LINKED_POSTS = [
	'cost-to-run-an-agent',
	'best-ai-model-for-agent-work',
	'my-175-ai-agent-rig',
	'my-default-model-stack-for-ai-agent-work',
	'a-feature-that-makes-your-agent-show-its-receipts',
	'how-do-you-throw-something-at-an-agent-for-nine-hours',
];

const header = read('src/components/Header.astro');
const toolPage = read('src/pages/tools/ai-harness-cost-calculator.astro');
const deepseekPage = read('src/pages/tools/deepseek-usage-windows.astro');
const consts = read('src/consts.ts');

describe('Unlisted release: no discovery links (source)', () => {
	it('keeps the shared tools array but does not list the calculator', () => {
		const arrays = header.match(/const tools = \[/g) ?? [];
		assert.equal(arrays.length, 1, 'single tools array');
		assert.match(header, /href: '\/tools\/deepseek-usage-windows\/'/);
		assert.ok(!header.includes(TOOL_PATH), 'Header must not link the unlisted calculator');
	});

	it('does not link the calculator from the DeepSeek tool or blog posts', () => {
		assert.ok(!deepseekPage.includes(TOOL_PATH), 'DeepSeek page must not link it');
		const dir = join(root, 'src/content/blog');
		const posts = readdirSync(dir).filter((f) => /\.mdx?$/.test(f));
		const linking = posts.filter((f) => readFileSync(join(dir, f), 'utf8').includes(TOOL_PATH));
		assert.deepEqual(linking, [], `blog posts linking the unlisted tool: ${linking.join(', ')}`);
	});

	it('keeps noindex and the sitemap exclusion in place', () => {
		assert.match(toolPage, /<BaseHead[\s\S]*?noindex=\{true\}/);
		assert.ok(consts.includes(TOOL_PATH), 'HIDDEN_PATHS includes the tool path');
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

describe('Built HTML: unlisted, direct-URL page', { skip: distBuilt ? false : 'dist/ not built — run npm run build first' }, () => {
	const distToolHtml = readFileSync(distToolPath, 'utf8');

	it('is noindex and is not linked by any other built page or the sitemap', () => {
		assert.match(distToolHtml, /<meta name="robots" content="noindex, nofollow"/);
		const sitemap = existsSync(join(root, 'dist/sitemap-0.xml')) ? readFileSync(join(root, 'dist/sitemap-0.xml'), 'utf8') : '';
		if (sitemap) assert.ok(!sitemap.includes(TOOL_PATH), 'sitemap excludes the unlisted calculator');
		const pages = [];
		const walk = (dir) => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				const p = join(dir, entry.name);
				if (entry.isDirectory()) walk(p);
				else if (entry.name === 'index.html') pages.push(p);
			}
		};
		walk(join(root, 'dist'));
		const linked = pages.filter((p) => p !== distToolPath && readFileSync(p, 'utf8').includes(`href="${TOOL_PATH}"`));
		assert.deepEqual(linked, [], `built pages linking the unlisted tool: ${linked.join(', ')}`);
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

	it('the formerly linked posts and DeepSeek page no longer link the calculator', () => {
		for (const slug of FORMERLY_LINKED_POSTS) {
			const built = join(root, `dist/blog/${slug}/index.html`);
			if (existsSync(built)) assert.ok(!readFileSync(built, 'utf8').includes(`href="${TOOL_PATH}"`), `${slug} still links the tool`);
		}
		const ds = join(root, 'dist/tools/deepseek-usage-windows/index.html');
		if (existsSync(ds)) assert.ok(!readFileSync(ds, 'utf8').includes(`href="${TOOL_PATH}"`), 'DeepSeek page still links the tool');
	});
});
