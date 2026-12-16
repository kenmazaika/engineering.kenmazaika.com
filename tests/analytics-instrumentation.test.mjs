import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

const baseHead = read('src/components/BaseHead.astro');
const header = read('src/components/Header.astro');
const capture = read('src/components/NewsletterCapture.astro');
const analytics = read('src/components/NewsletterAnalytics.astro');
const loop = read('src/pages/loop-breakdown.astro');
const tool = read('src/pages/tools/deepseek-usage-windows.astro');
const copy = read('src/components/CodeCopyScript.astro');
const popup = read('src/components/NewsletterPopup.astro');
const docs = read('docs/newsletter-measurement.md');

// Transport rule: every custom event goes through the gtag shim helper.
assert.match(baseHead, /window\.ntflTrack = function/, 'BaseHead defines the ntflTrack helper');
assert.match(baseHead, /window\.gtag\('event', name, params/, 'ntflTrack calls gtag(event, ...)');
assert.doesNotMatch(header, /dataLayer\.push\(\s*\{\s*event:/, 'Header must not push plain dataLayer objects');
assert.doesNotMatch(tool, /dataLayer\.push\(\s*\{\s*event/, 'calculator must not push plain dataLayer objects');

// Newsletter confirmed conversions: success path only, one name chosen by list.
assert.match(capture, /newsletter_subscribe_confirmed/, 'confirmed newsletter event exists');
assert.match(capture, /course_registration_confirmed/, 'confirmed course event exists');
assert.match(capture, /payload\?\.ok === true && payload\?\.status !== 'ignored'/, 'confirmed fires only for accepted, non-ignored responses');
assert.match(capture, /const isCourse = list === 'loop'/, 'course vs newsletter is mutually exclusive');
assert.match(analytics, /newsletter_form_view/, 'attempt view kept');
assert.match(analytics, /newsletter_form_submit/, 'attempt submit kept');
assert.match(loop, /import NewsletterCapture/, '/loop-breakdown/ imports NewsletterCapture');
assert.match(loop, /<NewsletterCapture \/>/, '/loop-breakdown/ mounts NewsletterCapture');

// One delegated click classifier; retired event names are gone.
for (const name of ['resource_click', 'orbit_outbound_click', 'github_repo_click', 'signup_cta_click']) {
	assert.match(header, new RegExp(name), `Header classifier emits ${name}`);
}
for (const retired of ['orbit_link_clicked', 'orbit_cta_clicked', 'deepseek_link_clicked']) {
	assert.doesNotMatch(header, new RegExp(retired), `Header does not emit retired ${retired}`);
	assert.doesNotMatch(tool, new RegExp(retired), `calculator does not emit retired ${retired}`);
}

// Calculator: gtag transport, dedupe sets, resource links, notice dismiss.
assert.match(tool, /deepseek_tool_plan_change/);
assert.match(tool, /deepseek_timezone_changed/);
assert.match(tool, /bookmark_prompt_dismissed/);
assert.match(tool, /trackedPlans/, 'plan change is deduped per page load');
assert.match(tool, /trackedZones/, 'timezone change is deduped per page load');
assert.match(tool, /data-resource="youtube_walkthrough"/, 'YouTube link is a resource click');
assert.match(tool, /data-resource="deepseek_pricing_source"/, 'pricing source link is a resource click');
assert.doesNotMatch(tool, /data-dw-orbit/, 'old data-dw-orbit hook removed');

// Popup + snippet copy.
assert.match(popup, /data-campaign=\{campaign\}/, 'popup exposes campaign');
assert.match(popup, /newsletter_popup_shown/);
assert.match(popup, /newsletter_popup_dismissed/);
assert.match(popup, /dataset\.forceOpen !== 'true'/, 'force-open test pages never emit popup funnel events');
assert.match(popup, /const wasOpen = popup\.classList\.contains\('is-open'\)/, 'dismissed only fires for a popup that was shown');
assert.match(copy, /snippet_copy_click/);
assert.match(copy, /navigator\.clipboard\.writeText\(text\)\.then/, 'copy event fires only on resolved clipboard write');

// PII: no event params carry the email value.
for (const [name, src] of [['NewsletterCapture', capture], ['NewsletterAnalytics', analytics], ['Header', header]]) {
	assert.doesNotMatch(src, /fields\[email\]\)\.value|\.value\s*[,)]\s*\{[^}]*track\(/, `${name} must not pass form field values to analytics`);
}

// Docs reflect the current backend and event names.
assert.match(docs, /MailerLite/);
assert.match(docs, /newsletter_subscribe_confirmed/);
assert.match(docs, /course_registration_confirmed/);
assert.doesNotMatch(docs, /The site is static and the newsletter is Buttondown/);

console.log('Analytics instrumentation matches the W11 event spec (transport, conversions, dedupe, no PII).');
