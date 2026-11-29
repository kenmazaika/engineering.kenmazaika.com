// Canonical-host redirects + newsletter signup endpoint.
//
// /api/subscribe replaces the native MailerLite form POST so signups land as
// ACTIVE subscribers immediately (single opt-in) and enter the group's
// automation at once. The MailerLite account-level "double opt-in for API and
// integrations" setting is off, so API-created subscribers are active.
//
// Consent is recorded on the subscriber: opted_in_at, optin_ip, and the
// custom field signup_source. Bot protection: honeypot field + minimum
// time-on-form + a best-effort per-IP rate limit.

const GROUPS = {
	newsletter: '205443179246257205', // Newsletter — all signups
	start: '205439542252012923', // Agent Worth It (5 part)
	loop: '205439513767445964', // Agent Vault Course (7 day)
	pulse: '205443179573412964', // Industry Pulse
};

// Group joins via the API do not fire the "subscriber joins group" automation
// trigger, so course lists are enrolled explicitly after the subscriber exists.
const AUTOMATIONS = {
	start: '205439542563439625', // Is Running Your Own AI Agent Worth It? — five-part
	loop: '205439514072581706', // Notes from the Loop — 7-Day Agent Vault Course
};

const TOKEN_KEY = 'MAILERLITE_TOKEN';

function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
	});
}

function ptStamp() {
	// MailerLite expects yyyy-MM-dd HH:mm:ss
	const d = new Date();
	const p = (n) => String(n).padStart(2, '0');
	return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

function htmlPage(title, body) {
	return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} — Notes from the Loop</title>
<style>
:root{--ink:#17141c;--muted:#5f5a6b;--accent:#6d28d9;--line:#e7e1f0;--wash:#f3eefc}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:var(--ink);
font:16px/1.6 Inter,system-ui,-apple-system,sans-serif;padding:2rem}
.card{max-width:34rem;width:100%;border:1px solid var(--line);border-left:3px solid var(--accent);
border-radius:6px;background:var(--wash);padding:1.6rem 1.7rem}
h1{font-family:Newsreader,Georgia,serif;font-size:1.5rem;margin:0 0 .35rem}
p{margin:0 0 .6rem;color:var(--muted)}
a{color:var(--accent)}
.check{display:inline-grid;place-items:center;width:1.6rem;height:1.6rem;border-radius:50%;
background:var(--accent);color:#fff;font-size:.9rem;margin-bottom:.7rem}
</style></head><body><main class="card"><span class="check" aria-hidden="true">✓</span>
<h1>${title}</h1>${body}<p><a href="/blog/">Read the latest while you wait →</a></p></main></body></html>`;
}

async function rateLimited(ip) {
	// Best-effort: at most 6 submissions per minute per IP. Cache API is
	// per-colo and not transactional, so this is a speed bump, not a quota.
	if (!ip) return false;
	try {
		const key = new Request(`https://rate-limit.internal/subscribe/${encodeURIComponent(ip)}`);
		const hit = await caches.default.match(key);
		let n = 0;
		if (hit) {
			const body = await hit.json().catch(() => ({ n: 0 }));
			n = Number(body.n) || 0;
		}
		if (n >= 6) return true;
		await caches.default.put(
			key,
			new Response(JSON.stringify({ n: n + 1 }), {
				headers: { 'cache-control': 'max-age=60', 'content-type': 'application/json' },
			}),
		);
		return false;
	} catch {
		return false;
	}
}

async function handleSubscribe(request, env) {
	if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);

	const ct = request.headers.get('content-type') || '';
	let body = {};
	try {
		if (ct.includes('application/json')) body = await request.json();
		else {
			const fd = await request.formData();
			for (const [k, v] of fd.entries()) body[k] = typeof v === 'string' ? v : '';
		}
	} catch {
		return json({ ok: false, error: 'bad_body' }, 400);
	}

	const wantsHtml = (request.headers.get('accept') || '').includes('text/html');
	const email = String(body.email || body['fields[email]'] || '')
		.trim()
		.toLowerCase();
	const list = String(body.list || '').trim();
	const honey = String(body.hp || body.company || '').trim();
	const ts = Number(body.ts || 0);

	// Bots: silently accept so they don't learn the field names.
	if (honey) return wantsHtml ? new Response(htmlPage('You’re on the list.', '<p>Check your inbox — the next post lands there.</p>'), { headers: { 'content-type': 'text/html; charset=utf-8' } }) : json({ ok: true, status: 'ignored' });
	if (ts && Date.now() - ts < 1200) return json({ ok: true, status: 'ignored' });

	if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) {

		return wantsHtml
			? new Response(htmlPage('That email doesn’t look right.', '<p>Go back and check it, then try again.</p>'), {
					status: 400,
					headers: { 'content-type': 'text/html; charset=utf-8' },
				})
			: json({ ok: false, error: 'invalid_email' }, 400);
	}

	const group = GROUPS[list];
	if (!group) return json({ ok: false, error: 'unknown_list' }, 400);

	const ip = request.headers.get('CF-Connecting-IP') || '';
	if (await rateLimited(ip)) return json({ ok: false, error: 'rate_limited' }, 429);

	const token = env[TOKEN_KEY];
	if (!token) return json({ ok: false, error: 'not_configured' }, 500);

	const payload = {
		email,
		status: 'active',
		groups: [group],
		opted_in_at: ptStamp(),
		optin_ip: ip,
		fields: { signup_source: list },
	};

	const res = await fetch('https://connect.mailerlite.com/api/subscribers', {
		method: 'POST',
		headers: {
			authorization: `Bearer ${token}`,
			'content-type': 'application/json',
			accept: 'application/json',
		},
		body: JSON.stringify(payload),
	});

	if (!res.ok) {
		let detail = '';
		try {
			detail = (await res.text()).slice(0, 300);
		} catch {}
		return json({ ok: false, error: 'mailerlite', status: res.status, detail }, 502);
	}

	const automation = AUTOMATIONS[list];
	if (automation) {
		try {
			const auto = await fetch(
				`https://connect.mailerlite.com/api/automations/${automation}/add-subscribers`,
				{
					method: 'POST',
					headers: {
						authorization: `Bearer ${token}`,
						'content-type': 'application/json',
						accept: 'application/json',
					},
					body: JSON.stringify({ emails: [email] }),
				},
			);
			// 204 = queued; 422 = already in the automation (fine on repeat signups).
			if (!auto.ok && auto.status !== 422) {
				console.log('automation add failed', automation, auto.status);
			}
		} catch (err) {
			console.log('automation add error', String(err));
		}
	}

	if (wantsHtml) {
		return new Response(
			htmlPage('You’re on the list.', '<p>Check your inbox — the next post lands there.</p>'),
			{ headers: { 'content-type': 'text/html; charset=utf-8' } },
		);
	}
	return json({ ok: true, status: 'active' });
}

export default {
	async fetch(request, env) {
		const url = new URL(request.url);
		const host = url.hostname.toLowerCase();
		const canonicalHost = 'notesfromtheloop.com';

		const redirectHosts = new Set([
			'www.notesfromtheloop.com',
			'engineering.kenmazaika.com',
			'www.engineering.kenmazaika.com',
		]);

		if (redirectHosts.has(host)) {
			const target = `https://${canonicalHost}${url.pathname}${url.search}`;
			return Response.redirect(target, 301);
		}

		if (url.pathname === '/api/subscribe') return handleSubscribe(request, env);

		return env.ASSETS.fetch(request);
	},
};
