// Shared client-side analytics helpers.
//
// Every custom event is emitted through the gtag shim defined in BaseHead.astro
// (window.ntflTrack -> window.gtag('event', name, params)). A plain dataLayer
// event object does not reach GA4 on this site: the GTM container only forwards
// gtag-shaped commands. See docs/newsletter-measurement.md and the W11 audit.

/** Page-type bucket shared by the newsletter and CTA events. */
export function pageTypeFor(path) {
	const p = path || '/';
	return p === '/'
		? 'home'
		: p.startsWith('/start')
			? 'start'
			: p.startsWith('/subscribe')
				? 'subscribe'
				: p.startsWith('/blog/')
					? 'article'
					: p.startsWith('/blog')
						? 'archive'
						: 'other';
}

/** Topic bucket derived from the path. Controlled vocabulary only. */
export function categoryFor(path) {
	const p = path || '';
	if (/openclaw|harness|agent-rig|cron|skill/.test(p)) return 'openclaw';
	if (/hermes/.test(p)) return 'hermes';
	if (/obsidian|vault/.test(p)) return 'obsidian';
	if (/model|cost|token|price/.test(p)) return 'models-cost';
	if (/cold-email|lead|outreach/.test(p)) return 'outbound';
	return 'other';
}

/** Send one GA4 event through the site-wide gtag shim. No-op if unavailable. */
export function track(event, params) {
	if (typeof window === 'undefined') return;
	const w = window;
	if (typeof w.ntflTrack === 'function') {
		w.ntflTrack(event, params || {});
	} else if (typeof w.gtag === 'function') {
		w.gtag('event', event, params || {});
	}
}
