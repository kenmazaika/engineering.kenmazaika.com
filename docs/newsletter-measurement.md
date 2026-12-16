# Newsletter measurement — what the numbers mean

Last updated: 2026-12-16 (W19 analytics implementation).

The site is static; forms post to the first-party Cloudflare Worker endpoint
`/api/subscribe` (implemented in `worker/index.js`, deployed from the
`notesfromtheloop` worker). The worker creates a MailerLite subscriber with
`status: 'active'` (single opt-in) and returns `{ ok: true, status: 'active' }`.
Because the subscription is active the moment the worker answers, the browser
can observe the confirmation and GA4 can count it directly.

## Events (all sent through `window.ntflTrack` → `window.gtag('event', …)`)

Only gtag-shaped commands reach GA4 through the GTM container
(`GTM-MF3D6HNN` → measurement ID `G-2RQWBZ09NF`). Plain
`dataLayer.push({event: …})` objects are never recorded.

### Funnel: attempts and confirmation

| Event | Fires when | Key event? | Emitter |
| --- | --- | --- | --- |
| `newsletter_form_view` | A `form[data-nl-form]` is ≥50% visible for 1 second, once per placement per page load | no | `NewsletterAnalytics.astro` |
| `newsletter_form_submit` | The browser accepts the form as valid and the native `submit` event fires, once per placement per page load | no | `NewsletterAnalytics.astro` (capture phase) |
| `newsletter_subscribe_confirmed` | `POST /api/subscribe` answers `ok:true` and `status !== 'ignored'`, for any list other than `loop` (`newsletter`, `start`, `pulse`) | **yes** | `NewsletterCapture.astro` (inside the fetch success path only) |
| `course_registration_confirmed` | Same success path when the form's hidden `list` is `loop` (Obsidian 7-day course: `/loop-breakdown/` and the `popup_obsidian` campaign) | **yes** | `NewsletterCapture.astro` (mounted on `/loop-breakdown/` too) |

Confirmed = *accepted and active subscriber* (single opt-in). Bot/honeypot/too-fast
responses (`{ok:true,status:'ignored'}`) show the success panel but do **not** fire a
confirmed event. The two confirmed events are mutually exclusive: one list check
picks exactly one name. A failed request never fires a confirmed event.

Parameters on these events: `placement`, `list`, `page_path`, `page_type`,
`content_category` (course = `obsidian_course`). No email address, name, IP or
other personal data is ever sent to GA4.

### Popup and copy

| Event | Fires when | Params |
| --- | --- | --- |
| `newsletter_popup_shown` | The popup becomes visible (once per session via existing session guard; skipped on `data-force-open` test pages) | `campaign`, `page_path` |
| `newsletter_popup_dismissed` | Close button or Escape on a non-force-open popup (one-shot guard so button+Escape cannot double-fire) | `campaign`, `page_path` |
| `snippet_copy_click` | Inside `navigator.clipboard.writeText(...).then()` in `CodeCopyScript.astro` — only a resolved copy counts | `label`, `page_path` |

### Outbound and CTA clicks (one delegated classifier in `Header.astro`)

One click produces **at most one** custom event:

| Event | Trigger | Params |
| --- | --- | --- |
| `resource_click` | Anchor carries `data-resource` (YouTube walkthrough, DeepSeek API pricing source) | `resource`, `link_host`, `placement`, `page_path` |
| `orbit_outbound_click` | Anchor host is `orbit.notesfromtheloop.com` (nav, tool CTA, article CTA) | `placement`, `page_path`, `link_url` |
| `github_repo_click` | Anchor host is `github.com/kenmazaika/*` or `gist.github.com/kenmazaika/*` | `repo`, `placement`, `page_path`, `link_url` |
| `signup_cta_click` | Non-header/footer link to `/subscribe/`, `/start/`, `/loop-breakdown/` | `placement`, `target`, `page_path` |

Retired (never recorded in 90 days because they were plain dataLayer objects, and
removed in W19): `orbit_link_clicked`, `orbit_cta_clicked`, `deepseek_link_clicked`.
No manual PDF/download event exists — enhanced measurement already covers PDFs.

### DeepSeek calculator

| Event | Fires when | Params |
| --- | --- | --- |
| `deepseek_tool_plan_change` | User changes start preset or duration; once per unique `(start, duration_hours)` per page load, after initial render | `start`, `duration_hours`, `control`, `page_path` |
| `deepseek_timezone_changed` | User selects a different valid IANA zone; once per distinct zone per page load | `timezone`, `previous_timezone`, `page_path` |
| `bookmark_prompt_dismissed` | First-visit bookmark notice close button clicked | `page_path`, `action: 'dismiss'` |

### Intentional overlap with GA4 enhanced measurement

Enhanced measurement is ON for scroll, outbound clicks (`click`), form
interactions (`form_start`, `form_submit`) and file downloads (`file_download`).
It still fires alongside the events above:

- `click` fires for every outbound link; `orbit_outbound_click`,
  `github_repo_click` and `resource_click` are the named, parameterised subsets
  (needed because GA4 key events are per-name).
- `form_submit` fires for the same forms as `newsletter_form_submit`; they
  measure slightly different things (enhanced = browser submit; manual =
  capture-phase valid submit, deduped per placement). Neither is a key event.
- Per PDF: `file_download` only. Do not add a manual PDF event.

## Confirmed subscriptions — what is the truth?

- **GA4**: `newsletter_subscribe_confirmed` / `course_registration_confirmed`
  counts accepted/active signups by list and placement (key events).
- **MailerLite**: the authoritative subscriber record (groups + `signup_source`
  field = list). GA4 placement is client-side only; the worker does not yet
  store placement in MailerLite (needs a MailerLite custom field — deferred).

## GA4 admin settings (human, Admin-only)

1. **Key events** (Admin → Key events → New key event): `newsletter_subscribe_confirmed`,
   `course_registration_confirmed`. Never mark attempt/outbound/calculator events.
2. **Custom definitions** (Admin → Custom definitions → Create custom dimensions,
   event-scoped): `placement`, `list`, `page_type`, `content_category`, `resource`, `repo`.
3. **Old-domain referral fix** (Admin → Data streams → Notes from the Loop →
   Configure tag settings → Configure your domains): add
   `engineering.kenmazaika.com`, `www.engineering.kenmazaika.com`,
   `notesfromtheloop.com`. The old domain 301s to the canonical host; the
   cross-origin redirect replaces the Referer, so GA4 otherwise records a false
   `engineering.kenmazaika.com / referral` session. Historical attribution is
   unrecoverable.
4. **Internal Traffic** filter is in `Testing` — activate only with Ken's IP list.

## Report definition

Weekly, per placement/list: `newsletter_form_view` → `newsletter_form_submit` →
`newsletter_subscribe_confirmed` (or `course_registration_confirmed`), and
cross-check confirmed counts against active MailerLite subscribers for the window.
