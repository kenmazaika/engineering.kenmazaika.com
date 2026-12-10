import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
	// Load Markdown and MDX files in the `src/content/blog/` directory.
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	// Type-check frontmatter using a schema
	schema: ({ image }) =>
		z.object({
			title: z.string(),
			description: z.string(),
			// Optional search-engine title (defaults to title). Lets the visible
			// H1 stay narrative while the <title> targets a search query.
			seoTitle: z.string().optional(),
			// Optional search-result description. The visible deck above the post
			// keeps `description`; this only changes the meta description when the
			// editorial deck is too long (or too thin) for a search snippet.
			seoDescription: z.string().optional(),
			// Suppress indexing entirely (used for hidden test pages).
			noindex: z.boolean().optional(),
			// Related posts shown in the article footer (title + path).
			related: z
				.array(
					z.object({
						title: z.string(),
						url: z.string(),
					}),
				)
				.optional(),
			socialTitle: z.string().optional(),
			ogCategory: z.string().optional(),
			// Optional FAQ (question/answer pairs). When present, rendered as
			// FAQPage JSON-LD structured data for rich results + AEO.
			faq: z
				.array(
					z.object({
						question: z.string(),
						answer: z.string(),
					}),
				)
				.optional(),
			// Transform string to Date object
			pubDate: z.coerce.date(),
			updatedDate: z.coerce.date().optional(),
			heroImage: z.optional(image()),
			// Optional per-post visual treatment. Scoped by body class `variant-<name>`
			// so a single post can carry its own styling without touching other pages.
			layoutVariant: z.enum(['harness']).optional(),
			hideDefaultNewsletter: z.boolean().optional(),
			// Hidden posts exist at their direct URL but are excluded from the
			// index, RSS feed, and sitemap (used for tests and staged launches).
			hidden: z.boolean().optional(),
			// Slide-up / exit-intent newsletter popup. Shown on ALL posts by
			// default; set `showPopup: false` to opt a single post out.
			showPopup: z.boolean().optional(),
			// Popup mode: 'email' (Buttondown capture) or 'link' (CTA to a post).
			popupMode: z.enum(['email', 'link']).optional(),
			popupHref: z.string().optional(),
			popupTitle: z.string().optional(),
			popupCopy: z.string().optional(),
			popupCta: z.string().optional(),
		}),
});

// Newsletter archive: backup copies of sent emails, rendered on one unindexed page.
const newsletter = defineCollection({
	loader: glob({ base: './src/content/newsletter', pattern: '**/*.md' }),
	schema: z.object({
		title: z.string(),
		subject: z.string().optional(),
		date: z.coerce.date(),
		issue: z.number().int().optional(),
	}),
});

export const collections = { blog, newsletter };
