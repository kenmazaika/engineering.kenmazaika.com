// W15 / W12-03: the related-articles block is driven by the checked-in content
// graph (src/data/related-graph.json), rendered through the existing
// <nav class="related-posts"> markup. This test guards the acceptance
// properties of W06 §4.4 on the built HTML in dist/.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const graph = JSON.parse(readFileSync(join(root, 'src/data/related-graph.json'), 'utf8'));
const posts = graph.posts;
const slugs = Object.keys(posts);

// --- data file properties -------------------------------------------------
assert.equal(slugs.length, 41, 'graph should cover all 41 published posts');
assert.ok(!('hermes-kit' in posts), 'hidden hermes-kit must never appear in the graph');

const titleFromFrontmatter = (slug) => {
	const ext = existsSync(join(root, `src/content/blog/${slug}.md`)) ? '.md' : '.mdx';
	const source = readFileSync(join(root, `src/content/blog/${slug}${ext}`), 'utf8');
	const match = source.match(/^title:\s*(.+)$/m);
	assert.ok(match, `${slug} should have a frontmatter title`);
	const raw = match[1].trim();
	if (raw.startsWith('"')) return JSON.parse(raw);
	if (raw.startsWith("'")) {
		if (raw.endsWith("'") && raw.length > 1) return raw.slice(1, -1).replace(/''/g, "'");
	}
	return raw;
};

let edgeCount = 0;
let reciprocalCount = 0;
for (const slug of slugs) {
	const entry = posts[slug];
	assert.ok(entry.title, `${slug} has a title`);
	assert.ok(
		entry.related.length >= 3 && entry.related.length <= 4,
		`${slug} should have 3-4 related items (got ${entry.related.length})`,
	);
	assert.ok(!entry.related.includes(slug), `${slug} must not list itself`);
	assert.ok(!entry.related.includes('hermes-kit'), `${slug} must not list hermes-kit`);
	for (const target of entry.related) {
		assert.ok(target in posts, `${slug} related target ${target} must exist in the graph`);
		assert.ok(posts[target].value_rating > 2, `${slug} -> ${target} must have value_rating > 2`);
		edgeCount += 1;
		if (posts[target].related.includes(slug)) reciprocalCount += 1;
	}
	const fmTitle = titleFromFrontmatter(slug);
	assert.equal(
		entry.title,
		fmTitle,
		`graph title for ${slug} must match the post title (no title drift)`,
	);
}
assert.ok(
	reciprocalCount / edgeCount >= 0.6,
	`related pairs must be >=60% reciprocal (got ${reciprocalCount}/${edgeCount})`,
);

// --- built HTML properties ------------------------------------------------
const relatedBlock = (html) => {
	const m = html.match(/<nav class="related-posts"[^>]*>([\s\S]*?)<\/nav>/);
	return m ? m[1] : null;
};

let measuringInline = 0;
for (const slug of slugs) {
	const file = join(root, `dist/blog/${slug}/index.html`);
	assert.ok(existsSync(file), `dist page missing for ${slug}`);
	const html = readFileSync(file, 'utf8');
	const block = relatedBlock(html);
	assert.ok(block, `${slug} should render the related-posts block`);
	const anchors = [...block.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => ({
		href: m[1],
		title: m[2],
	}));
	assert.ok(
		anchors.length >= 3 && anchors.length <= 4,
		`${slug} related block should have 3-4 items (got ${anchors.length})`,
	);
	assert.ok(!/hermes-kit/.test(block), `${slug} related block must not mention hermes-kit`);
	for (const anchor of anchors) {
		const targetSlug = anchor.href.replace(/^\/blog\//, '').replace(/\/$/, '');
		assert.ok(targetSlug in posts, `${slug} related link ${anchor.href} must be a graph post`);
		// Titles may be HTML-escaped in the built page (e.g. &amp;), so compare
		// the decoded title against the graph title.
		const decoded = anchor.title
			.replace(/&amp;/g, '&')
			.replace(/&#39;/g, "'")
			.replace(/&quot;/g, '"')
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>');
		assert.equal(
			decoded,
			posts[targetSlug].title,
			`${slug} related title for ${targetSlug} must match the post title`,
		);
		assert.ok(posts[slug].related.includes(targetSlug), `${slug} rendered list should match the data file`);
		if (targetSlug === 'measuring-ai-impact-on-developer-teams') measuringInline += 1;
	}
}
assert.ok(
	measuringInline >= 1,
	'measuring-ai-impact-on-developer-teams must appear in >= 1 related block',
);

// The hidden placeholder page should not render the block (no graph entry,
// no frontmatter list).
const kitFile = join(root, 'dist/blog/hermes-kit/index.html');
if (existsSync(kitFile)) {
	assert.equal(relatedBlock(readFileSync(kitFile, 'utf8')), null, 'hermes-kit renders no related block');
}

console.log(
	`Related graph verified: ${slugs.length} posts, ${edgeCount} edges, ${Math.round(
		(reciprocalCount / edgeCount) * 100,
	)}% reciprocal, measuring-ai-impact in ${measuringInline} related blocks.`,
);
