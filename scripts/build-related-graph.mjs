// W15 (W12-03): generate src/data/related-graph.json from the W06 content graph.
// One-off generator: reads the wiki-vault research file at generation time only.
// The build imports the committed JSON (src/data/related-graph.json) and never
// reads ~/wiki.
//
// Scoring / selection follows research/w06-content-graph.md section 4.4:
//   score = 3.0*same_primary_cluster + 1.5*shared_secondary_cluster
//         + 2.0*body_edge_either_direction + 0.75*|concepts∩| + 0.4*|tools∩|
//         + 0.5*gravity(candidate) + role_bias
//         - 2.0*already_linked_from_body - 5.0*hidden
// Top 4, at most 2 from any one non-primary cluster, tie-break by slug, never
// self, drop value_rating <= 2 and hidden/noindex, enforce reciprocity.
//
// Usage: node scripts/build-related-graph.mjs [path-to-w06-content-graph.jsonl]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const src =
  process.argv[2] ??
  '/home/matthew/wiki/projects/nftl-evergreen/research/w06-content-graph.jsonl';
const outPath = path.join(repo, 'src', 'data', 'related-graph.json');

const lines = fs.readFileSync(src, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const clusters = lines.filter((r) => r.type === 'cluster');
const posts = lines.filter((r) => r.type === 'post');

const roleOf = (rec) => {
  for (const c of clusters) {
    if ((c.hub ?? '') === rec.slug) return 'hub';
  }
  return rec.is_entry_point ? 'entry' : 'advanced';
};

const bySlug = new Map();
for (const p of posts) {
  bySlug.set(p.slug, {
    slug: p.slug,
    title: p.title,
    url: p.url,
    hidden: Boolean(p.hidden),
    value_rating: p.value?.rating ?? 0,
    clusters: p.clusters ?? [],
    concepts: p.concepts ?? [],
    tools: p.tools ?? [],
    inbound: (p.inbound_links ?? []).map((l) => l.from),
    outbound: (p.outbound_links ?? []).map((l) => l.to ?? l.slug ?? l.target ?? l.from),
    is_entry_point: Boolean(p.is_entry_point),
    role: roleOf(p),
  });
}

// outbound_links shape varies; normalise from whatever keys are present.
for (const p of posts) {
  const rec = bySlug.get(p.slug);
  const raw = p.outbound_links ?? [];
  rec.outbound = raw
    .map((l) => (typeof l === 'string' ? l : l.to ?? l.to_slug ?? l.dst_slug ?? l.slug ?? l.target ?? l.href ?? l.url ?? ''))
    .map((s) => String(s).replace(/^https?:\/\/notesfromtheloop\.com\/blog\//, '').replace(/\/$/, '').replace(/^\/blog\//, ''))
    .filter((s) => bySlug.has(s));
}

const published = [...bySlug.values()].filter((p) => !p.hidden);
const eligibleFor = (a, c) =>
  c.slug !== a.slug && !c.hidden && c.value_rating > 2;

const primary = (p) => p.clusters[0] ?? null;
const sharedSecondary = (a, b) => {
  const aSet = new Set(a.clusters);
  const bSet = new Set(b.clusters);
  const shared = [...aSet].filter((c) => bSet.has(c));
  const samePrimary = primary(a) !== null && primary(a) === primary(b);
  return shared.filter((c) => !(samePrimary && c === primary(a))).length;
};
const alreadyLinked = (a, b) => a.outbound.includes(b.slug);
const bodyEdge = (a, b) => a.outbound.includes(b.slug) || b.outbound.includes(a.slug);
const overlap = (x, y) => {
  const ys = new Set(y);
  return x.filter((v) => ys.has(v)).length;
};

export function score(a, b) {
  const samePrimary = primary(a) !== null && primary(a) === primary(b) ? 1 : 0;
  const sec = sharedSecondary(a, b);
  const edge = bodyEdge(a, b) ? 1 : 0;
  const concepts = overlap(a.concepts, b.concepts);
  const tools = overlap(a.tools, b.tools);
  const gravity = b.role === 'entry' || b.role === 'hub' ? 1 : 0;
  let bias = 0;
  if (a.role === 'entry' && (b.role === 'advanced' || b.role === 'hub')) bias = 0.5;
  if (a.role === 'advanced' && (b.role === 'entry' || b.role === 'hub')) bias = 0.5;
  if (a.role === 'hub' && b.role !== 'hub') bias = 0.5;
  const linked = alreadyLinked(a, b) ? 1 : 0;
  const hidden = b.hidden ? 1 : 0;
  return (
    3.0 * samePrimary +
    1.5 * sec +
    2.0 * edge +
    0.75 * concepts +
    0.4 * tools +
    0.5 * gravity +
    bias -
    2.0 * linked -
    5.0 * hidden
  );
}

// Selection: top 4, at most 2 from any one non-primary cluster, tie-break slug.
const MAX = 4;
const MIN = 3;
const related = new Map();
for (const a of published) {
  const ranked = published
    .filter((b) => eligibleFor(a, b))
    .map((b) => ({ b, s: score(a, b) }))
    .sort((x, y) => y.s - x.s || x.b.slug.localeCompare(y.b.slug));
  const picked = [];
  const nonPrimary = new Map();
  for (const { b } of ranked) {
    if (picked.length >= MAX) break;
    const p = primary(b);
    const isNonPrimary = !(primary(a) !== null && p === primary(a));
    if (isNonPrimary) {
      const n = nonPrimary.get(p) ?? 0;
      if (n >= 2) continue;
      nonPrimary.set(p, n + 1);
    }
    picked.push(b.slug);
  }
  related.set(a.slug, picked);
}

// Enforce reciprocity and 3-4 items per post. Repeat passes until stable.
const maxNonPrimary = (a, list, cand) => {
  const p = primary(bySlug.get(cand));
  if (primary(a) !== null && p === primary(a)) return true;
  return list.filter((s) => s !== cand && primary(bySlug.get(s)) === p).length < 2;
};
for (let pass = 0; pass < 20; pass++) {
  let changed = false;
  for (const a of published) {
    const la = related.get(a.slug);
    for (const bs of [...la]) {
      if (!related.get(bs).includes(a.slug)) {
        const lb = related.get(bs);
        if (lb.length < MAX && eligibleFor(bySlug.get(bs), a) && maxNonPrimary(bySlug.get(bs), lb, a.slug)) {
          lb.push(a.slug);
          changed = true;
        } else if (la.length > MIN) {
          la.splice(la.indexOf(bs), 1);
          changed = true;
        } else {
          // B's list is full; replace one of B's items with A if A is eligible
          // and scores higher.
          const candScore = (x) => score(bySlug.get(bs), bySlug.get(x));
          const worst = [...lb].sort((x, y) => candScore(x) - candScore(y) || y.localeCompare(x))[0];
          if (
            eligibleFor(bySlug.get(bs), a) &&
            worst &&
            candScore(a.slug) > candScore(worst) &&
            maxNonPrimary(bySlug.get(bs), lb, a.slug)
          ) {
            lb[lb.indexOf(worst)] = a.slug;
            changed = true;
          }
        }
      }
    }
    // Top up to MIN from the best remaining candidates.
    while (related.get(a.slug).length < MIN) {
      const ranked = published
        .filter((b) => eligibleFor(a, b) && !related.get(a.slug).includes(b.slug))
        .map((b) => ({ b, s: score(a, b) }))
        .sort((x, y) => y.s - x.s || x.b.slug.localeCompare(y.b.slug));
      const next = ranked.find(({ b }) => maxNonPrimary(a, related.get(a.slug), b.slug));
      if (!next) break;
      related.get(a.slug).push(next.b.slug);
      changed = true;
    }
  }
  if (!changed) break;
}

// Stable ordering in the output: keep selection order (score order), but sort
// each list by score then slug so reruns are byte-identical.
for (const a of published) {
  related.get(a.slug).sort(
    (x, y) => score(a, bySlug.get(y)) - score(a, bySlug.get(x)) || x.localeCompare(y),
  );
}

const out = {
  generated: {
    source: 'research/w06-content-graph.jsonl (W06 content graph)',
    generated_by: 'scripts/build-related-graph.mjs',
    rules:
      'W06 §4.4 scoring: 3.0*same_primary_cluster + 1.5*shared_secondary_cluster + 2.0*body_edge_either_direction + 0.75*|concepts∩| + 0.4*|tools∩| + 0.5*gravity + role_bias - 2.0*already_linked_from_body - 5.0*hidden; top 4, max 2 per non-primary cluster, reciprocity enforced, value_rating<=2 and hidden excluded',
  },
  posts: {},
};

for (const p of [...published].sort((x, y) => x.slug.localeCompare(y.slug))) {
  out.posts[p.slug] = {
    title: p.title,
    clusters: p.clusters,
    concepts: p.concepts,
    tools: p.tools,
    body_inbound: p.inbound,
    body_outbound: p.outbound,
    is_entry_point: p.is_entry_point,
    value_rating: p.value_rating,
    related: related.get(p.slug),
  };
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${outPath}: ${Object.keys(out.posts).length} posts`);

// Stats for the receipt / log
const edges = [];
for (const [a, list] of related) for (const b of list) edges.push([a, b]);
const mutual = edges.filter(([a, b]) => related.get(b).includes(a)).length;
const counts = [...related.values()].map((l) => l.length);
console.log(
  JSON.stringify({
    edges: edges.length,
    reciprocal_edges: mutual,
    reciprocity_pct: Math.round((mutual / edges.length) * 1000) / 10,
    min: Math.min(...counts),
    max: Math.max(...counts),
    hermes_kit: edges.some(([a, b]) => a === 'hermes-kit' || b === 'hermes-kit'),
  }),
);
