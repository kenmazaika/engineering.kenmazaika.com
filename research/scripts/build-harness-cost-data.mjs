#!/usr/bin/env node
/**
 * Build `src/lib/harness-cost-data.js` from the Sprint 08 research bundle.
 *
 * Source of truth: the R14 bundle at
 *   /home/matthew/wiki/projects/agent-cost-research/deliverables/datasets/bundle
 * (bundle version R14-bundle-1.0.0, as_of 2026-12-24).
 *
 * Usage:
 *   node research/scripts/build-harness-cost-data.mjs [bundleDir] [outFile]
 *
 * The generated file is committed: the calculator must not read the research
 * folder at build or run time. Re-run this script when the bundle changes, and
 * review the diff (prices, plans, hosting, supporting services, suitability).
 *
 * DeepSeek peak/off-peak windows and the Chinese public-holiday calendar are NOT
 * copied here. They live in `src/lib/deepseek-pricing-data.js`, which is the
 * single source for those rules and is reused by `harness-cost-deepseek.js`.
 * The DeepSeek price rows copied into `priceRows` below must stay in parity
 * with `PRICING_DATASET` (asserted by tests/harness-cost-engine.test.js).
 *
 * The M03 modelling tables (frequency bands, intensity, background work, queue
 * mapping, sprint options, worker buckets, peak modes, curated routes, fallback
 * models, warning rules) are hand-transcribed from research/PRODUCT-SPEC.md and
 * live in the `M03_TABLES` literal below.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');
const bundleDir =
  process.argv[2] ??
  '/home/matthew/wiki/projects/agent-cost-research/deliverables/datasets/bundle';
const outFile = process.argv[3] ?? resolve(REPO, 'src/lib/harness-cost-data.js');

const load = (name) => JSON.parse(readFileSync(resolve(bundleDir, `${name}.json`), 'utf8'));

const bundle = load('bundle');
const pricing = load('pricing');
const otherPricing = load('other_pricing_rules');
const models = load('models');
const accessMethods = load('access_methods');
const frameworkCompat = load('framework_compatibility');
const plans = load('subscription_plans');
const profilesRaw = load('usage_profiles');
const benchmarksRaw = load('workload_benchmarks');
const hosting = load('hardware_hosting');
const supporting = load('supporting_service_costs');
const timeRules = load('time_dependent_pricing');
const rateLimits = load('rate_limits_quotas');
const suitability = load('capability_suitability');
const observed = load('observed_actuals');
const sources = load('source_references');

const num = (v) => (typeof v === 'number' ? v : v === null || v === undefined ? null : Number(v));

/* -------------------------------------------------------------------------- */
/* M03 modelling tables (hand-transcribed; every value is an ASSUMPTION)       */
/* -------------------------------------------------------------------------- */

const M03_TABLES = {
  frequencyBands: [
    { key: 'never', label: 'Never', unitsPerMonth: 0, subLine: "I don't use my agent this way." },
    { key: 'monthly', label: 'About once a month', unitsPerMonth: 1, subLine: 'An occasional one-off.' },
    { key: 'weekly', label: 'About once a week', unitsPerMonth: 4.3, subLine: 'A quick question now and then.' },
    { key: 'few_week', label: 'A few times a week', unitsPerMonth: 10, subLine: 'A few requests spread across the week.' },
    { key: 'most_days', label: 'Most days', unitsPerMonth: 20, subLine: 'Usually on a day I use it.' },
    { key: 'daily', label: 'Daily', unitsPerMonth: 30, subLine: 'Once a day.' },
    { key: 'several_day', label: 'Several times a day', unitsPerMonth: 60, subLine: 'A regular part of my day.' },
    { key: 'throughout', label: 'Throughout the day', unitsPerMonth: 120, subLine: 'My agent is always part of my workflow.' },
  ],
  frequencyBandSelection: {
    basis: 'ASSUMPTION: a band matches when the count is within 25% below or 40% above the band frequency (bands checked ascending); otherwise custom. Matches the PRODUCT-SPEC §5.5.1 example resolutions and the U2 truth table except 1.3 (see ENGINE.md).',
    toleranceBelow: 0.75,
    toleranceAbove: 1.4,
  },
  intensity: {
    basis: 'ASSUMPTION: Light/Typical/Heavy scale only un-edited preset activity rows, excluding scheduled rows W03/W04/W05 (PRODUCT-SPEC D3)',
    levels: {
      light: { label: 'Light', multiplier: 0.5 },
      typical: { label: 'Typical', multiplier: 1 },
      heavy: { label: 'Heavy', multiplier: 2 },
    },
    default: 'typical',
    scalableWorkloads: ['W01', 'W02', 'W06', 'W07', 'W08', 'W09', 'W10', 'W11'],
    excludedWorkloads: ['W03', 'W04', 'W05'],
    copy: 'Light assumes about half your activity frequency and Heavy about double. Scheduled jobs, hosting, subscriptions and electricity are not scaled. Rows you edit or add are left as you set them.',
  },
  background: {
    basis: 'ASSUMPTION: background level writes W03/W04/W05 only (PRODUCT-SPEC D4); picking the level already displayed is a no-op',
    levels: {
      ask: {
        label: 'Only when I ask',
        subLine: 'No recurring work in the background.',
        units: { W03: 0, W04: 0, W05: 0 },
      },
      daily: {
        label: 'Daily scheduled tasks',
        subLine: 'Daily briefings, monitoring and memory upkeep.',
        units: { W03: 30, W04: 30, W05: 30 },
      },
      frequent: {
        label: 'Frequent background work',
        subLine: 'Checks and maintenance throughout the day (24 runs a day each — the 24/7 setting).',
        units: { W03: 720, W04: 720, W05: 720 },
      },
    },
    defaultByProfile: {
      casual_assistant: 'ask',
      personal_assistant: 'daily',
      solo_creator_researcher: 'daily',
      autonomous_developer: 'daily',
      power_user: 'frequent',
    },
  },
  queuePresets: {
    basis: 'ASSUMPTION: one small coding task (card) per active hour; W09 units = round1(hours × daysPerWeek × 4.33 × fill). No $/hour.',
    tasksPerActiveHour: 1,
    weeksPerMonth: 4.33,
    defaultDaysPerWeek: 5,
    fills: {
      usually: { label: 'Usually — a backlog waits most of the time', multiplier: 1.0 },
      sometimes: { label: 'Sometimes — it waits for me', multiplier: 0.5 },
    },
    buckets: [
      { key: 'lt1', label: 'Less than an hour', hours: 0.5 },
      { key: '1_3', label: 'One to three hours', hours: 2 },
      { key: '3_6', label: 'Three to six hours', hours: 4.5 },
      { key: '6_12', label: 'Six to twelve hours', hours: 9 },
      { key: 'most', label: 'Most of the day', hours: 16 },
      { key: 'continuous', label: 'Essentially continuously', hours: 24 },
    ],
  },
  sprintOptions: {
    basis: 'ASSUMPTION: "How long it runs" feeds scheduling and capacity only; never a price multiplier. Frequency multiplies a single board unit.',
    kinds: [
      { key: 'coding_engineering', label: 'Coding and engineering', evidence: 'measured', note: 'Measured engineering board anchor (W11).' },
      { key: 'deep_research', label: 'Deep research', evidence: 'proxy', note: 'Same board price as engineering, lower confidence.' },
      { key: 'multi_step_implementation', label: 'Multi-step implementation', evidence: 'measured', note: 'Measured engineering board anchor (W11).' },
      { key: 'testing_validation', label: 'Testing and validation', evidence: 'measured', note: 'Measured engineering board anchor (W11).' },
      { key: 'documentation', label: 'Documentation', evidence: 'proxy', note: 'Same board price as engineering, lower confidence.' },
      { key: 'mixed_workloads', label: 'Mixed workloads', evidence: 'proxy', note: 'Same board price as engineering, lower confidence.' },
    ],
    sizes: [
      { key: 'task', label: 'A single task or small job', workloadId: 'W09' },
      { key: 'project', label: 'A multi-hour project', workloadId: 'W10' },
      { key: 'sprint', label: 'Major project / large sprint', workloadId: 'W11' },
    ],
    durationsHours: [
      { key: 'lt1', label: 'Under 1 hour', hours: 0.5 },
      { key: '1_3', label: '1–3 hours', hours: 3 },
      { key: '3_6', label: '3–6 hours', hours: 6 },
      { key: '6_12', label: '6–12 hours', hours: 12 },
      { key: '12_24', label: '12–24 hours', hours: 24 },
      { key: '24_48', label: '24–48 hours', hours: 36 },
      { key: '2_3d', label: '2–3 days', hours: 72 },
      { key: 'custom', label: 'Custom…', hours: null, min: 1, max: 336 },
    ],
    frequencies: [
      { key: 'never', label: 'Never', unitsPerMonth: 0 },
      { key: 'rarely', label: 'Rarely', unitsPerMonth: 0.5 },
      { key: 'once_or_twice', label: 'Once or twice a month', unitsPerMonth: 1.3 },
      { key: 'weekly', label: 'About once a week', unitsPerMonth: 4.3 },
      { key: 'several_week', label: 'Several times a week', unitsPerMonth: 10 },
    ],
    projectFrequencies: [
      { key: 'never', label: 'Never', unitsPerMonth: 0 },
      { key: 'monthly', label: 'About once a month', unitsPerMonth: 1 },
      { key: 'couple', label: 'A couple of times a month', unitsPerMonth: 2 },
      { key: 'weekly', label: 'About once a week', unitsPerMonth: 4.3 },
      { key: 'several', label: 'Several times a week', unitsPerMonth: 10 },
    ],
  },
  workerBuckets: [
    { key: '1_2', label: '1–2', min: 1, max: 2, rateLimitPressure: 'low', hostingNote: 'CFG-01 / CFG-02 comfortable; CFG-04 × 1–3 sessions' },
    { key: '3_4', label: '3–4', min: 3, max: 4, rateLimitPressure: 'moderate', hostingNote: 'CFG-02 measured p90 6; small VPS marginal' },
    { key: '5_9', label: '5–9', min: 5, max: 9, rateLimitPressure: 'elevated', hostingNote: 'CFG-02 measured p95 9; CFG-05 6–12 sessions' },
    { key: '10plus', label: '10+', min: 10, max: null, rateLimitPressure: 'high', hostingNote: 'CFG-02 measured peak 18; CFG-05 or better' },
  ],
  peakModes: [
    { key: 'off_peak', label: 'Off-peak reference', subLine: 'Useful for comparing prices; only attainable if all work fits cheap hours.', regime: 'off_peak', peakMode: 'off_peak' },
    { key: 'mixed_uniform', label: 'Mixed schedule', subLine: 'Jobs run throughout the week, including some surge hours.', regime: 'off_peak', peakMode: 'uniform_week' },
    { key: 'peak', label: 'Peak reference', subLine: 'Upper reference if all work lands in expensive windows.', regime: 'peak', peakMode: 'off_peak' },
    { key: 'schedule', label: 'Custom schedule', subLine: 'Pick when a long run starts and how long it lasts.', regime: 'off_peak', peakMode: 'schedule' },
  ],
  busyMonth: { multiplier: 2.2, basis: 'ASSUMPTION: illustrative ×2.2 activity-mix scaling; hosting and electricity unchanged (PRODUCT-SPEC D11)' },
  electricityFormula: {
    basis: 'ESTIMATE: watts / 1000 × 24 × 30.4 × rate_usd_per_kwh (R10 anchors: 15 W → $2.04, 8 W → $1.09, 133 W → $18.10)',
    hoursPerDay: 24,
    daysPerMonth: 30.4,
  },
  curatedRoutes: [
    { routeKey: 'deepseek-flash', provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', label: 'DeepSeek V4.1 Flash', subLine: 'API · off-peak', tab: 'api', premium: false },
    { routeKey: 'deepseek-flash-peak', provider: 'deepseek', model: 'deepseek-flash', regime: 'peak', label: 'DeepSeek V4.1 Flash', subLine: 'API · peak', tab: 'api', premium: false },
    { routeKey: 'gpt-6-luna', provider: 'openai', model: 'gpt-6-luna', regime: 'standard', label: 'GPT-6 Luna', subLine: 'OpenAI API', tab: 'api', premium: false, suitabilityNote: 'Suitable for routine work' },
    { routeKey: 'claude-haiku-5-5', provider: 'anthropic', model: 'claude-haiku-5-5', regime: 'standard', label: 'Claude Haiku 5.5', subLine: 'Anthropic API', tab: 'api', premium: false, note: '5× over 100k prompt' },
    { routeKey: 'glm-5-3-flash', provider: 'zai', model: 'GLM-5.3-Flash', regime: 'standard', label: 'GLM-5.3 Flash', subLine: 'Z.ai API', tab: 'api', premium: false },
    { routeKey: 'gpt-6-2-sol', provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard', label: 'GPT-6.2 Sol', subLine: 'OpenAI API', tab: 'api', premium: true, suitabilityNote: 'Well suited' },
    { routeKey: 'claude-sonnet-5-6', provider: 'anthropic', model: 'claude-sonnet-5-6', regime: 'standard', label: 'Claude Sonnet 5.6', subLine: 'Anthropic API', tab: 'api', premium: true, suitabilityNote: 'Well suited' },
    { routeKey: 'gemini-3-8-flash', provider: 'google', model: 'gemini-3.8-flash', regime: 'standard', label: 'Gemini 3.8 Flash', subLine: 'Google API · price doubles 1 Jan 2027', tab: 'api', premium: false, freshness: 'Price doubles 1 Jan 2027 (changes_on 2027-01-01).' },
    { routeKey: 'local', provider: 'local', model: 'self-hosted open weights', regime: 'standard', label: 'Local model', subLine: 'No API fee · your own GPU', tab: 'local', premium: false, note: '$0 API; hardware + electricity apply.' },
  ],
  fallbackModels: {
    openai: { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' },
    anthropic: { provider: 'anthropic', model: 'claude-sonnet-5-6', regime: 'standard' },
    google: { provider: 'google', model: 'gemini-4-argon', regime: 'standard' },
    zai: { provider: 'zai', model: 'GLM-5.4', regime: 'standard' },
    ollama: { provider: 'ollama', model: 'deepseek-v4.1-flash (cloud)', regime: 'off_peak' },
    nous: null,
  },
  // W-01 … W-15 transcribed from PRODUCT-SPEC §8.6 (GAP-10); copy is a template.
  warningRules: [
    { id: 'W-01', area: 'capacity', trigger: 'plan_without_published_allowance', copy: "This plan doesn't publish how many tokens or requests it includes. The fixed price is real; capacity isn't comparable to an API rate card." },
    { id: 'W-02', area: 'capacity', trigger: 'plan_with_usage_windows', copy: 'May hit limits during long sessions: usage comes in 5-hour and weekly windows; work pauses until the window resets.' },
    { id: 'W-03', area: 'capacity', trigger: 'background_work_on_plan', copy: 'Background work may need to pause between usage windows, or fall back to an API key.' },
    { id: 'W-04', area: 'capacity', trigger: 'parallel_workers_on_concurrency_route', copy: 'Parallel workers may hit rate or concurrency limits: DeepSeek publishes 2,500 concurrent requests for Flash.' },
    { id: 'W-05', area: 'cost', trigger: 'api_spend_cap_route', copy: 'Spend stops at HTTP 429 once the API tier cap is reached; raise the cap or wait for the month to reset.' },
    { id: 'W-06', area: 'capacity', trigger: 'cache_accounting_note', copy: "Cache accounting differs by provider: Anthropic cache reads don't count toward the input rate limit; OpenAI and xAI cached tokens still do; DeepSeek has no per-minute token limit." },
    { id: 'W-07', area: 'cost_capacity', trigger: 'plan_exhaustion_with_usage_credits', copy: 'If the plan runs out: usage credits are billed at standard API rates — about $X/month for this workload on a premium model, $Y on DeepSeek.' },
    { id: 'W-08', area: 'cost', trigger: 'openai_long_context_cliff', copy: 'Above 272k input tokens OpenAI re-prices the whole request (2×). A long coding context can cross that.' },
    { id: 'W-09', area: 'cost', trigger: 'deepseek_peak_exposure', copy: 'DeepSeek peak hours are Mon–Fri 01:00–04:00 and 06:00–10:00 UTC (2×). Moving flexible jobs off-peak saves up to half of that job\'s bill.' },
    { id: 'W-10', area: 'capacity', trigger: 'at_risk_or_pilot_route', copy: 'Not a durable contract: third-party use of this plan may be restricted. Keep an API key configured as a fallback.' },
    { id: 'W-11', area: 'blocked', trigger: 'prohibited_route', copy: 'Blocked before rendering; a hand-edited URL shows the plain-language refusal and falls back to the default route.' },
    { id: 'W-12', area: 'capacity', trigger: 'provider_limits_unpublished', copy: 'Per-model rate limits are not published by <provider>; check the console. Limits may vary with capacity.' },
    { id: 'W-13', area: 'capacity', trigger: 'published_limits_sufficient', copy: 'Likely sufficient for your selected workload based on published limits. Estimate, not a guarantee.' },
    { id: 'W-14', area: 'cost', trigger: 'plan_includes_api_credits', copy: 'Includes $<credits> of monthly API credits — separate from plan usage.' },
    { id: 'W-15', area: 'capacity', trigger: 'openai_pro_plan', copy: 'OpenAI Pro has no 5-hour limit on eligible tiers; weekly limits still apply.' },
  ],
};

/* -------------------------------------------------------------------------- */
/* Transcribe bundle datasets                                                 */
/* -------------------------------------------------------------------------- */

// Editor labels + descriptions from PRODUCT-SPEC §5.5 (UI copy, attached to
// activity anchors so the UI never keeps a second lookup table).
const ACTIVITY_COPY = {
  W01: ['Quick questions', 'Short answers, small requests and quick help.'],
  W02: ['Work through a problem', 'Brainstorm, plan or think through a decision.'],
  'W02::medium': ['Work through a problem', 'Brainstorm, plan or think through a decision.'],
  'W02::extended': ['In-depth thinking and planning', 'Explore a complex topic or develop a detailed strategy.'],
  W03: ['Morning briefings', 'Summarize your day, inbox or priorities.'],
  W04: ['Monitoring and checks', 'Watch feeds, jobs, alerts or changes.'],
  W05: ['Memory and upkeep', 'Organize notes and keep its memory useful.'],
  W06: ['Web research', 'Ask it to look through a few web sources.'],
  W07: ['Deep research', 'A research task that runs for dozens of steps.'],
  W08: ['Editorial runs', 'Idea, references, draft and revision passes.'],
  W09: ['Small coding tasks', 'One task or card for one worker session.'],
  W10: ['Multi-hour projects', 'A board of 10–24 tasks, retries included.'],
  W11: ['Overnight or multi-day sprints', 'A board of 25+ tasks that runs for hours or days.'],
  W12: ['A day when several workers run at once.', 'A day when several workers run at once.'],
  W13: ['Delegated subagent', 'A subagent session (already counted inside its parent session).'],
};

const benchmarks = benchmarksRaw.rows.map((r) => ({
  workloadId: r.workload_id,
  name: r.name,
  unit: r.unit,
  plainLanguageExample: r.plain_language_example,
  definitionBasis: r.definition_basis ?? null,
  tokens: {
    meanTotal: num(r.tokens?.mean_total),
    medianTotal: num(r.tokens?.total?.median ?? null),
    uncachedInputMedian: num(r.tokens?.input_uncached?.median ?? null),
    cacheReadMedian: num(r.tokens?.cache_read?.median ?? null),
    outputMedian: num(r.tokens?.output?.median ?? null),
    cacheSharePct: num(r.tokens?.cache_share_pct ?? null),
    peachGarden: r.tokens?.peach_garden ?? null,
    note: r.tokens?.note ?? null,
  },
  costUsd: {
    median: num(r.cost_usd.median),
    mean: num(r.cost_usd.mean),
    p25: num(r.cost_usd.p25 ?? null),
    p90: num(r.cost_usd.p90 ?? null),
    min: num(r.cost_usd.min ?? null),
    max: num(r.cost_usd.max ?? null),
  },
  requests: {
    median: num(r.requests?.median ?? null),
    p90: num(r.requests?.p90 ?? null),
    max: num(r.requests?.max ?? null),
  },
  frequencyDefault: {
    typicalPerMonth: num(r.frequency_default?.typical_per_month ?? null),
    rangePerMonth: r.frequency_default?.range_per_month ?? null,
    basis: r.frequency_default?.basis ?? null,
    observedKenPerMonth: r.frequency_default?.observed_ken_per_month ?? null,
  },
  sampleSize: r.sample_size ?? null,
  confidence: r.confidence ?? null,
  evidenceLabel: r.evidence_label ?? null,
  primary: r.primary ? { harness: r.primary.harness ?? null, sampleSize: r.primary.sample_size ?? null, window: r.primary.window_utc ?? null, costBasis: r.primary.cost_basis ?? null } : null,
  secondary: (r.secondary ?? []).map((s) => ({ harness: s.harness ?? null, sampleSize: s.sample_size ?? null, window: s.window_utc ?? null })),
  notes: r.notes ?? null,
}));

// Per-(workload, band) anchors used by the activity editor.
const activities = {};
const W = (id) => benchmarks.find((b) => b.workloadId === id);
for (const b of benchmarks) {
  const [editorLabel, description] = ACTIVITY_COPY[b.workloadId] ?? [b.name, b.name];
  activities[b.workloadId] = {
    workloadId: b.workloadId,
    band: null,
    editorLabel,
    description,
    unit: b.unit,
    costMean: b.costUsd.mean,
    costMedian: b.costUsd.median,
    costP25: b.costUsd.p25,
    costP90: b.costUsd.p90,
    tokensMedian: b.tokens.medianTotal,
    cacheSharePct: b.tokens.cacheSharePct,
    requestsMedian: b.requests.median,
    confidence: b.confidence,
    evidenceLabel: b.evidenceLabel,
    basis: 'R04 workload benchmark (mean cost per unit at DeepSeek off-peak dated rates)',
  };
}
// W02 band anchors come from the per-row anchors in usage_profiles.json (R04 band split).
for (const band of ['medium', 'extended']) {
  const rows = profilesRaw.profiles.flatMap((p) => p.activity_mix.filter((a) => a.workload_id === 'W02' && a.band === band));
  if (!rows.length) throw new Error(`missing W02 ${band} anchors in usage_profiles.json`);
  const r0 = rows[0];
  const [editorLabel, description] = ACTIVITY_COPY[`W02::${band}`];
  activities[`W02::${band}`] = {
    workloadId: 'W02',
    band,
    editorLabel,
    description,
    unit: r0.unit,
    costMean: num(r0.cost_per_unit_mean_usd),
    costMedian: num(r0.cost_per_unit_median_usd),
    costP25: num(r0.cost_per_unit_p25_usd),
    costP90: num(r0.cost_per_unit_p90_usd),
    tokensMedian: num(r0.tokens_per_unit_median ?? null),
    cacheSharePct: W('W02').tokens.cacheSharePct,
    requestsMedian: band === 'medium' ? 110 : W('W02').requests.median,
    confidence: r0.confidence ?? 'medium',
    evidenceLabel: 'ESTIMATE (banded R04 activity anchors)',
    basis: `R04 band split (${band}${band === 'medium' ? ' = 21–200 calls' : ' = >200 calls'})`,
  };
}

const profiles = profilesRaw.profiles.map((p) => ({
  profileId: p.profile_id,
  name: p.name,
  tagline: p.tagline ?? null,
  typicalDay: p.typical_day ?? null,
  typicalMonth: p.typical_month ?? null,
  measuredOrEstimated: p.measured_or_estimated ?? null,
  anchor: p.anchor ?? null,
  notes: p.notes ?? null,
  monthlySummary: p.monthly_summary
    ? {
        unitsPerMonthTotal: num(p.monthly_summary.units_per_month_total),
        lowP25: num(p.monthly_summary.monthly_cost_usd_low_p25_units),
        typicalExpected: num(p.monthly_summary.monthly_cost_usd_typical_expected),
        medianUnitBased: num(p.monthly_summary.monthly_cost_usd_median_unit_based),
        highP90: num(p.monthly_summary.monthly_cost_usd_high_p90_units),
        costBasis: p.monthly_summary.cost_basis ?? null,
      }
    : null,
  activityMix: p.activity_mix.map((a) => {
    const key = a.workload_id === 'W02' && a.band ? `W02::${a.band}` : a.workload_id;
    const copy = ACTIVITY_COPY[key] ?? [a.activity, a.activity];
    return {
      workloadId: a.workload_id,
      band: a.band ?? null,
      activity: a.activity ?? null,
      editorLabel: copy[0],
      description: copy[1],
      unit: a.unit ?? null,
      unitsPerMonth: num(a.units_per_month),
      editable: a.editable !== false,
      basis: a.basis ?? null,
      costMedian: num(a.cost_per_unit_median_usd),
      costMean: num(a.cost_per_unit_mean_usd),
      costP25: num(a.cost_per_unit_p25_usd ?? null),
      costP90: num(a.cost_per_unit_p90_usd ?? null),
      tokensMedian: num(a.tokens_per_unit_median ?? null),
      confidence: a.confidence ?? null,
      notes: a.notes ?? null,
    };
  }),
}));

// Price rows: 59 API rows + the local-inference row (reference engine keys the
// local row under regime "standard").
const priceRows = [
  ...pricing.rows.map((r) => ({
    priceId: r.price_id,
    provider: r.provider,
    model: r.model_or_plan,
    accessMethod: r.access_method,
    authMethod: r.auth_method ?? null,
    regime: r.price_regime,
    sourceRegime: r.price_regime,
    rowType: r.row_type ?? 'api_price',
    inputPer1m: num(r.price_input_per_1m),
    outputPer1m: num(r.price_output_per_1m),
    cacheReadPer1m: num(r.price_cache_read_per_1m),
    cacheWrite5mPer1m: num(r.price_cache_write_5m_per_1m),
    cacheWrite30mPer1m: num(r.price_cache_write_30m_per_1m),
    cacheWrite1hPer1m: num(r.price_cache_write_1h_per_1m),
    cacheStoragePer1mHour: num(r.price_cache_storage_per_1m_hour),
    contextWindowTokens: num(r.context_window_tokens),
    maxOutputTokens: num(r.max_output_tokens),
    concurrencyLimit: num(r.concurrency_limit),
    changesOn: r.changes_on ?? null,
    effectiveFrom: r.effective_from ?? null,
    timeDependent: Boolean(r.time_dependent),
    label: r.label ?? null,
    confidence: r.confidence ?? null,
    verifiedDate: r.verified_date ?? null,
    sourceIds: r.source_ids ?? [],
    notes: r.notes ?? null,
  })),
  ...otherPricing.rows
    .filter((r) => r.row_type === 'local_inference')
    .map((r) => ({
      priceId: r.price_id,
      provider: r.provider,
      model: r.model_or_plan,
      accessMethod: r.access_method,
      authMethod: r.auth_method ?? null,
      regime: 'standard',
      sourceRegime: r.price_regime,
      rowType: r.row_type,
      inputPer1m: num(r.price_input_per_1m),
      outputPer1m: num(r.price_output_per_1m),
      cacheReadPer1m: num(r.price_cache_read_per_1m),
      cacheWrite5mPer1m: num(r.price_cache_write_5m_per_1m),
      cacheWrite30mPer1m: num(r.price_cache_write_30m_per_1m),
      cacheWrite1hPer1m: num(r.price_cache_write_1h_per_1m),
      cacheStoragePer1mHour: num(r.price_cache_storage_per_1m_hour),
      contextWindowTokens: num(r.context_window_tokens),
      maxOutputTokens: num(r.max_output_tokens),
      concurrencyLimit: num(r.concurrency_limit),
      changesOn: r.changes_on ?? null,
      effectiveFrom: r.effective_from ?? null,
      timeDependent: Boolean(r.time_dependent),
      label: r.label ?? null,
      confidence: r.confidence ?? null,
      verifiedDate: r.verified_date ?? null,
      sourceIds: r.source_ids ?? [],
      notes: r.notes ?? null,
    })),
];

const plansOut = plans.rows.map((p) => ({
  planId: p.plan_id,
  provider: p.provider,
  planName: p.plan_name,
  planType: p.plan_type ?? null,
  monthlyPriceUsd: num(p.monthly_price_usd),
  includedApiCreditsUsdMonth: num(p.included_api_credits_usd_month),
  priceRegime: p.price_regime ?? null,
  allowanceQuantified: Boolean(p.allowance_quantified),
  allowanceNote: p.allowance_note ?? null,
  agentUseNote: p.agent_use_note ?? null,
  verifiedDate: p.verified_date ?? null,
  confidence: p.confidence ?? null,
  // Full quoted terms live in the Sprint 08 bundle (subscription_plans.json);
  // not duplicated here to keep this module shippable.
}));

const hostingOut = {
  rows: hosting.rows.map((r) => ({
    id: r.id,
    configuration: r.configuration,
    category: r.category ?? null,
    upfrontCostUsd: r.upfront_cost_usd ?? null,
    monthlyRecurringUsd: r.monthly_recurring_usd ?? null,
    electricityMonthlyUsd: r.electricity_monthly_usd ?? null,
    amortizedHardwareMonthlyUsd36mo: num(r.amortized_hardware_monthly_usd_36mo),
    totalMonthlyOwnershipUsdTypical: num(r.total_monthly_ownership_usd_typical),
    specs: r.specs ?? null,
    browserAutomation: r.browser_automation ?? null,
    parallelWorkerCapacity: r.parallel_worker_capacity ?? null,
    bestFor: r.best_for ?? null,
    osFrameworkCompat: r.os_framework_compat ?? null,
    confidence: r.confidence ?? null,
    notes: r.notes ?? null,
  })),
  electricity: {
    rateUsdPerKwh: num(hosting.electricity_assumptions.rate_usd_per_kwh),
    anchorsUsdPerMonth: hosting.electricity_anchors_usd_per_month,
    source: hosting.electricity_assumptions.source ?? null,
    formula: M03_TABLES.electricityFormula,
  },
  economics: hosting.economics ?? [],
  profileRecommendations: hosting.profile_recommendations ?? [],
  calculatorTreatment: hosting.calculator_treatment ?? null,
};

const supportingPricing = {
  basis: 'R11 calculator rules (GAP-04): unit prices keyed to supporting_service_costs rows; free allowances applied in default_free_tier and explicit mode unless include_free_allowances=false',
  web_search: { svcId: 'SVC-WS-02', pricePerThousandCalls: 5.0, freeCallsPerMonth: 1000, freeTierNote: 'first 1,000 calls free (R11 free-tier logic)' },
  research_extraction: { svcId: 'SVC-RE-02', pricePerCall: 0.008, freeCallsPerMonth: 1000, freeTierNote: 'first 1,000 credits free' },
  image_generation: { svcId: 'SVC-IM-02', pricePerImage: 0.053, freeCount: 0 },
  cloud_browser: { svcId: 'SVC-BR-03', pricePerHour: 0.12, freeHours: 0, note: 'R11 1 free browser hour (SVC-BR-02) is deliberately not applied so T30 stays at $4.76' },
  embeddings: { svcId: 'SVC-EM-01', pricePer1mTokens: 0.02, freeTokens: 0 },
};

const supportingOut = {
  rows: supporting.rows.map((r) => ({
    id: r.id,
    category: r.category,
    service: r.service,
    planOrTier: r.plan_or_tier,
    billingModel: r.billing_model,
    metric: r.metric,
    unitPriceUsd: num(r.unit_price_usd),
    unit: r.unit,
    freeTier: r.free_tier ?? null,
    calculatorRole: r.calculator_role ?? null,
    essentiality: r.essentiality ?? null,
    confidence: r.confidence ?? null,
    sourceId: r.source_id ?? null,
    retrievedUtc: r.retrieved_utc ?? null,
  })),
  defaults: supporting.defaults,
  scenarios: supporting.scenarios,
  pricing: supportingPricing,
};

const timeRulesOut = timeRules.rows.map((r) => ({
  ruleId: r.rule_id,
  provider: r.provider,
  modelScope: r.model_scope ?? null,
  ruleType: r.rule_type,
  schedule: r.schedule ?? null,
  multiplier: num(r.multiplier),
  baseline: r.baseline ?? null,
  effectiveFrom: r.effective_from ?? null,
  effectiveTo: r.effective_to ?? null,
  verifiedDate: r.verified_date ?? null,
  confidence: r.confidence ?? null,
  notes: r.notes ?? null,
}));

const rateLimitsOut = rateLimits.rows.map((r) => ({
  recordId: r.record_id,
  recordType: r.record_type,
  provider: r.provider,
  metric: r.metric ?? null,
  value: r.value ?? null,
  unit: r.unit ?? null,
  window: r.window ?? null,
  documentedStatus: r.documented_status ?? null,
  behaviorAtLimit: r.behavior_at_limit ?? null,
  confidence: r.confidence ?? null,
  verifiedDate: r.verified_date ?? null,
  // notes/productScope/usageVisibility stay in the Sprint 08 bundle.
}));

// Suitability: 20 options x 11 workloads. Stored as a nested map so the UI can
// read `suitability.matrix[optionId][workloadId]` without scanning 220 rows.
const suitabilityMatrix = {};
for (const c of suitability.matrix) {
  if (!suitabilityMatrix[c.option_id]) suitabilityMatrix[c.option_id] = {};
  suitabilityMatrix[c.option_id][c.workload_id] = {
    suitability: c.suitability,
    confidence: c.confidence,
    constraintLayer: c.constraint_layer ?? 'none',
    rationale: c.rationale ?? null,
  };
}

const suitabilityOut = {
  options: suitability.options.map((o) => ({
    optionId: o.option_id,
    provider: o.provider,
    model: o.model,
    family: o.family ?? null,
    priceInput: num(o.price_input),
    priceOutput: num(o.price_output),
    priceCacheRead: num(o.price_cache_read),
    priceCacheWrite: num(o.price_cache_write),
    priceRegime: o.price_regime ?? null,
    contextWindowTokens: num(o.context_window_tokens),
    accessRoutes: o.access_routes ?? [],
    hermesSupport: o.hermes_support ?? null,
    openclawSupport: o.openclaw_support ?? null,
    knownWeaknesses: o.known_weaknesses ?? [],
    bestFit: o.best_fit ?? [],
    evidenceIds: o.evidence_ids ?? [],
  })),
  workloads: suitability.workloads.map((w) => ({
    workloadId: w.workload_id,
    name: w.name,
    r04Ids: w.r04_ids ?? [],
    r04Shape: w.r04_shape ?? null,
    whatGoodLooksLike: w.what_good_looks_like ?? null,
    keyFactors: w.key_factors ?? [],
  })),
  matrix: suitabilityMatrix,
  layerSeparation: suitability.layer_separation ?? null,
  accessAndFrameworkNotes: suitability.access_and_framework_notes ?? null,
  calculatorRequirements: suitability.calculator_requirements ?? [],
  summaryByWorkload: suitability.summary_by_workload ?? null,
};

const observedOut = {
  anchors: observed.rows,
  xaiInvoices: observed.xai_invoices ?? null,
  monthlyLedgerEstimates: observed.monthly_ledger_estimates ?? [],
  profileAnchors: observed.profile_anchors ?? null,
  sprintAnchor26h: observed.sprint_anchor_26h ?? null,
  modelVersionNotes: observed.model_version_notes ?? null,
};

const modelsOut = models.rows.map((m) => ({
  modelId: m.model_id,
  displayName: m.display_name,
  provider: m.provider,
  providerName: m.provider_name ?? null,
  model: m.model_or_plan,
  priceRegimes: m.price_regimes ?? [],
  priceRowIds: m.price_row_ids ?? [],
  contextWindowTokens: num(m.context_window_tokens),
  maxOutputTokens: num(m.max_output_tokens),
  suitabilityOptionId: m.suitability_option_id ?? null,
  familyClass: m.family_class ?? null,
  accessRouteIds: m.access_route_ids ?? [],
  frameworkSupport: m.framework_support ?? null,
  knownWeaknesses: m.known_weaknesses ?? [],
  bestFit: m.best_fit ?? [],
  verifiedDate: m.verified_date ?? null,
  confidence: m.confidence ?? null,
}));

const accessRoutesOut = accessMethods.rows.map((r) => ({
  routeId: r.route_id,
  provider: r.provider,
  routeName: r.route_name,
  accessCategory: r.access_category ?? null,
  auth: r.auth ?? null,
  hermesSupport: r.hermes_support ?? null,
  openclawSupport: r.openclaw_support ?? null,
  supportStatus: r.support_status ?? null,
  policyRisk: r.policy_risk ?? null,
  quotaQuantified: Boolean(r.quota_quantified),
  policyNotes: r.policy_notes ?? null,
  confidence: r.confidence ?? null,
  verifiedDate: r.verified_date ?? null,
  notes: r.notes ?? null,
}));

const frameworkOut = frameworkCompat.rows.map((r) => ({
  routeId: r.route_id,
  provider: r.provider,
  routeName: r.route_name,
  accessCategory: r.access_category ?? null,
  hermes: r.hermes ?? null,
  openclaw: r.openclaw ?? null,
  supportStatus: r.support_status ?? null,
  policyRisk: r.policy_risk ?? null,
  agentUsable: Boolean(r.agent_usable),
  verificationNote: r.verification_note ?? null,
  confidence: r.confidence ?? null,
  verifiedDate: r.verified_date ?? null,
}));

const sourcesOut = sources.rows.map((s) => ({
  sourceId: s.source_id,
  title: s.title,
  class: s.class ?? null,
  urlOrPath: s.url_or_path ?? null,
  retrieved: s.retrieved ?? null,
}));

const dataset = {
  meta: {
    schemaVersion: 1,
    dataset: 'harness-cost-calculator',
    bundle: bundle.bundle,
    bundleVersion: bundle.bundle_version,
    bundleSchemaVersion: bundle.schema_version,
    bundleGeneratedAt: bundle.generated_utc,
    asOf: bundle.as_of,
    generatedBy: 'research/scripts/build-harness-cost-data.mjs',
    pricingVerifiedAt: pricing.meta.as_of ?? bundle.as_of,
    deepSeekPricingModule: {
      pricingDatasetVersion: '2026.12.16',
      holidaysDatasetVersion: '2026.12.16',
      holidaysVerifiedThrough: '2027-12-31',
      note: 'DeepSeek peak windows and Chinese public holidays are NOT duplicated here; they come from src/lib/deepseek-pricing-data.js via harness-cost-deepseek.js. DeepSeek price rows in this file are asserted equal to PRICING_DATASET by tests.',
    },
    sourceCount: sourcesOut.length,
    counts: bundle.counts,
  },
  labels: {
    MEASURED: 'Measured from real usage, invoices or ledgers.',
    ESTIMATE: 'Estimated from measured activity and dated list prices; not a bill.',
    HYPOTHETICAL: 'Same token usage priced at another model; not a benchmark.',
    ASSUMPTION: 'A modelling assumption you can edit.',
    INFERENCE: 'A conclusion drawn from indirect evidence.',
    UNKNOWN: 'Not published or not available; never shown as zero.',
  },
  sources: sourcesOut,
  profiles,
  activities,
  benchmarks,
  priceRows,
  models: modelsOut,
  accessRoutes: accessRoutesOut,
  frameworkCompatibility: frameworkOut,
  plans: plansOut,
  hosting: hostingOut,
  supporting: supportingOut,
  timeRules: timeRulesOut,
  rateLimits: rateLimitsOut,
  suitability: suitabilityOut,
  observedActuals: observedOut,
  ...M03_TABLES,
};

const header = `/**
 * AI Harness Cost Calculator — data module (DATA ONLY).
 *
 * GENERATED FILE — edit the generator (research/scripts/build-harness-cost-data.mjs)
 * or the Sprint 08 R14 research bundle, then re-run:
 *   node research/scripts/build-harness-cost-data.mjs
 *
 * Provenance
 *   bundle        ${dataset.meta.bundle} ${dataset.meta.bundleVersion} (schema ${dataset.meta.bundleSchemaVersion})
 *   as_of         ${dataset.meta.asOf} (prices retrieved 2026-12-23/24)
 *   generated_at  ${dataset.meta.bundleGeneratedAt}
 *   sources       ${dataset.meta.sourceCount} source references (see dataset.sources)
 *   M03 tables    hand-transcribed from research/PRODUCT-SPEC.md §5.5, §6.4–§6.7 (labelled ASSUMPTION)
 *
 * Source-of-truth relationships
 *   - Every provider price, plan, hosting configuration, supporting-service price,
 *     benchmark and profile here is a verbatim transcription of the R14 bundle.
 *     Missing values stay null with a reason; nothing unknown is stored as 0.
 *   - DeepSeek peak/off-peak windows and Chinese public holidays are NOT in this
 *     file. They live in src/lib/deepseek-pricing-data.js (verified 2026-12-16,
 *     holidays through 2027-12-31) and are consumed through
 *     src/lib/harness-cost-deepseek.js. The DeepSeek rate rows copied here
 *     (deepseek-flash / deepseek-v4-pro off-peak & peak) are asserted equal to
 *     PRICING_DATASET in tests/harness-cost-engine.test.js, so the two cannot
 *     drift silently.
 *   - Capability/suitability, rate limits and access-route policy are included
 *     so the UI layer never keeps its own copy.
 *
 * This file contains data only — no functions, no DOM, no clock, no I/O.
 */

`;

// One top-level section per line: diffable at section granularity, compact inside.
const literal = Object.entries(dataset)
  .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
  .join(',\n');

const body =
  `export const HARNESS_COST_DATASET = {\n${literal},\n};\n\n` +
  `export const HARNESS_COST_META = HARNESS_COST_DATASET.meta;\n\n` +
  `// Named exports for the M03 modelling tables (same objects as in the dataset).\n` +
  `export const HARNESS_FREQUENCY_BANDS = HARNESS_COST_DATASET.frequencyBands;\n` +
  `export const HARNESS_FREQUENCY_BAND_SELECTION = HARNESS_COST_DATASET.frequencyBandSelection;\n` +
  `export const HARNESS_INTENSITY = HARNESS_COST_DATASET.intensity;\n` +
  `export const HARNESS_BACKGROUND = HARNESS_COST_DATASET.background;\n` +
  `export const HARNESS_QUEUE_PRESETS = HARNESS_COST_DATASET.queuePresets;\n` +
  `export const HARNESS_SPRINT_OPTIONS = HARNESS_COST_DATASET.sprintOptions;\n` +
  `export const HARNESS_WORKER_BUCKETS = HARNESS_COST_DATASET.workerBuckets;\n` +
  `export const HARNESS_PEAK_MODES = HARNESS_COST_DATASET.peakModes;\n` +
  `export const HARNESS_BUSY_MONTH = HARNESS_COST_DATASET.busyMonth;\n` +
  `export const HARNESS_CURATED_ROUTES = HARNESS_COST_DATASET.curatedRoutes;\n` +
  `export const HARNESS_FALLBACK_MODELS = HARNESS_COST_DATASET.fallbackModels;\n` +
  `export const HARNESS_WARNING_RULES = HARNESS_COST_DATASET.warningRules;\n` +
  `export const HARNESS_ELECTRICITY_FORMULA = HARNESS_COST_DATASET.electricityFormula;\n`;

writeFileSync(outFile, header + body);
console.log(`wrote ${outFile} (${(header + body).length} bytes)`);
console.log(
  `sections: ${Object.keys(dataset).length}; priceRows=${dataset.priceRows.length}; plans=${dataset.plans.length}; models=${dataset.models.length}; supportingRows=${dataset.supporting.rows.length}; rateLimits=${dataset.rateLimits.length}; suitabilityCells=${dataset.suitability.matrix.length}; sources=${dataset.sources.length}`,
);
