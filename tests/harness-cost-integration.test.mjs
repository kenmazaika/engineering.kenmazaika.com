/**
 * M07 — integration checks for the AI Harness Cost Calculator:
 * Tools navigation (all three surfaces, active state), metadata/structured
 * data, contextual links between the tool, the DeepSeek calculator and the
 * blog posts that discuss agent costs, and resolution of every internal link.
 *
 * Source-level checks always run. Dist-level checks read `dist/` after a
 * build and are skipped when it is absent (run `npm run build` first).
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const TOOL_PATH = '/tools/ai-harness-cost-calculator/';
const DEEPSEEK_PATH = '/tools/deepseek-usage-windows/';

// The six posts that already discuss agent cost or model pricing and now link
// to the calculator in context. Scoped on purpose — not every post gets one.
const LINKED_POSTS = [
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

const postSource = (slug) => {
	const md = `src/content/blog/${slug}.md`;
	const mdx = `src/content/blog/${slug}.mdx`;
	return existsSync(join(root, md)) ? read(md) : read(mdx);
};

describe('Tools navigation and active state (source)', () => {
	it('keeps one tools array that contains both tools and feeds all three surfaces', () => {
		const arrays = header.match(/const tools = \[/g) ?? [];
		assert.equal(arrays.length, 1, 'single tools array');
		assert.match(header, /href: '\/tools\/deepseek-usage-windows\/'[\s\S]*?active: pathname\.startsWith\('\/tools\/deepseek-usage-windows'\)/);
		assert.match(header, /href: '\/tools\/ai-harness-cost-calculator\/'[\s\S]*?active: pathname\.startsWith\('\/tools\/ai-harness-cost-calculator'\)/);
		const surfaces = header.match(/tools\.map\(/g) ?? [];
		assert.equal(surfaces.length, 3, 'inline, disclosure and mobile surfaces all map the array');
		const current = header.match(/aria-current=\{tool\.active \? 'page' : undefined\}/g) ?? [];
		assert.equal(current.length, 3, 'every surface renders the active state');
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

	it('links the tool to the DeepSeek calculator and cost-related posts', () => {
		const related = toolPage.match(/<nav class="related-posts"[\s\S]*?<\/nav>/)?.[0] ?? '';
		assert.ok(related.includes(`href="${DEEPSEEK_PATH}"`), 'DeepSeek calculator in related reading');
		for (const slug of ['cost-to-run-an-agent', 'best-ai-model-for-agent-work', 'my-175-ai-agent-rig', 'how-do-you-throw-something-at-an-agent-for-nine-hours']) {
			assert.ok(toolPage.includes(`href="/blog/${slug}/"`), `tool page links /blog/${slug}/`);
		}
	});
});

describe('Contextual internal links (source)', () => {
	it('adds a contextual link from the six cost-related posts', () => {
		for (const slug of LINKED_POSTS) {
			const source = postSource(slug);
			assert.ok(source.includes(`](${TOOL_PATH})`), `${slug} links the calculator inline`);
		}
	});

	it('keeps the linking scoped — not every post links the tool', () => {
		const dir = join(root, 'src/content/blog');
		const posts = readdirSync(dir).filter((f) => /\.mdx?$/.test(f));
		const linking = posts.filter((f) => readFileSync(join(dir, f), 'utf8').includes(TOOL_PATH));
		assert.ok(linking.length >= LINKED_POSTS.length, `expected >= ${LINKED_POSTS.length} linking posts, got ${linking.length}`);
		assert.ok(linking.length <= 10, `link should stay contextual, got ${linking.length} of ${posts.length} posts`);
	});

	it('every blog post linked from the tool page exists', () => {
		const hrefs = [...toolPage.matchAll(/href="\/blog\/([a-z0-9-]+)\/"/g)].map((m) => m[1]);
		assert.ok(hrefs.length >= 4);
		for (const slug of hrefs) {
			assert.ok(existsSync(join(root, `src/content/blog/${slug}.md`)) || existsSync(join(root, `src/content/blog/${slug}.mdx`)), `missing post ${slug}`);
		}
	});

	it('the DeepSeek calculator cross-links back and keeps its own related posts', () => {
		const related = deepseekPage.match(/<nav class="related-posts"[\s\S]*?<\/nav>/)?.[0] ?? '';
		for (const slug of ['cost-to-run-an-agent', 'best-ai-model-for-agent-work', 'designing-blind', 'how-do-you-throw-something-at-an-agent-for-nine-hours']) {
			assert.ok(related.includes(`href="/blog/${slug}/"`), `DeepSeek related reading keeps ${slug}`);
		}
		assert.ok(related.includes(`href="${TOOL_PATH}"`), 'DeepSeek related reading links the new tool');
	});
});

const distToolPath = join(root, 'dist/tools/ai-harness-cost-calculator/index.html');
const distBuilt = existsSync(distToolPath);
const distToolHtml = distBuilt ? readFileSync(distToolPath, 'utf8') : '';

function resolvesInDist(href) {
	const clean = href.split('#')[0].split('?')[0];
	if (!clean) return true;
	if (clean.endsWith('/')) return existsSync(join(root, 'dist', clean, 'index.html')) || existsSync(join(root, 'dist', clean));
	return existsSync(join(root, 'dist', clean)) || existsSync(join(root, 'dist', clean, 'index.html'));
}

describe('Built HTML: nav, metadata and internal links', { skip: distBuilt ? false : 'dist/ not built — run npm run build first' }, () => {
	it('marked the active Tools link in all three surfaces', () => {
		const active = distToolHtml.match(new RegExp(`href="${TOOL_PATH}" aria-current="page"`, 'g')) ?? [];
		assert.ok(active.length >= 3, `expected >= 3 active nav links, got ${active.length}`);
		const deepseekActive = distToolHtml.match(new RegExp(`href="${DEEPSEEK_PATH}" aria-current="page"`, 'g')) ?? [];
		assert.equal(deepseekActive.length, 0, 'DeepSeek link is not marked current on the calculator page');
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

	it('the six blog posts render the calculator link in the built HTML', () => {
		const missing = [];
		for (const slug of LINKED_POSTS) {
			const built = join(root, `dist/blog/${slug}/index.html`);
			if (!existsSync(built)) {
				missing.push(`${slug} (not built)`);
				continue;
			}
			if (!readFileSync(built, 'utf8').includes(`href="${TOOL_PATH}"`)) missing.push(slug);
		}
		assert.deepEqual(missing, [], `posts missing the link: ${missing.join(', ')}`);
	});

	it('the built DeepSeek page links the calculator in its related reading', () => {
		const built = join(root, 'dist/tools/deepseek-usage-windows/index.html');
		if (!existsSync(built)) return;
		const html = readFileSync(built, 'utf8');
		const related = html.match(/<nav class="related-posts"[\s\S]*?<\/nav>/)?.[0] ?? '';
		assert.ok(related.includes(`href="${TOOL_PATH}"`), 'DeepSeek related reading links the calculator');
	});
});
