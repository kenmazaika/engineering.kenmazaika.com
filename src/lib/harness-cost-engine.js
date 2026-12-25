/**
 * AI Harness Cost Calculator — deterministic calculation engine.
 *
 * Pure ESM: no DOM, no network, no implicit clock, no randomness. Two identical
 * calls return deep-equal results. Every dollar figure is an ESTIMATE at dated
 * list prices unless its label says otherwise; unknown prices never become $0.
 *
 * Behaviour is a faithful port of the Sprint 08 reference implementation
 * (evidence/R14/scripts/calc_reference.py) against the R14-bundle-1.0.0 data in
 * `harness-cost-data.js`, extended with the M03 modelling tables:
 *   - per-(workload, band) activity anchors and profile presets
 *   - intensity ×0.5/×1/×2 (preset rows only, never scheduled rows)
 *   - background work → W03/W04/W05 = 0/30/720
 *   - queue hours → W09 task units (1 task per active hour — labelled assumption)
 *   - sprint options → W09/W10/W11 unit selection (duration never a price)
 *   - DeepSeek peak windows via `harness-cost-deepseek.js` (holiday-aware),
 *     applied per row, `peak_schedule_ignored` only when no DeepSeek off-peak
 *     row exists in the mix
 *   - data-driven supporting-service rules with an explicit-volumes extension
 *   - electricity from watts (`watts / 1000 × 24 × 30.4 × rate`)
 *   - `validateInputs` (GAP-02), `buildEngineConfig` (state → config, with
 *     hidden power/advanced inputs excluded), `powerEnabled`
 *   - structured `warnings`, `compareScenarios`, `compareModelRoutes`
 *
 * Schema and provenance: research/PRODUCT-SPEC.md §3, §6, Appendix A;
 * research/EVIDENCE-INGESTION.md §2.7; research/BLOG-ARCHITECTURE.md §4.2.
 */

import {
  HARNESS_COST_DATASET,
  HARNESS_COST_META,
} from './harness-cost-data.js';
import {
  deepSeekMeta,
  peakShareForConfig,
  scheduleFrom as scheduleFromInput,
} from './harness-cost-deepseek.js';

export const ENGINE_VERSION = '1.0.0';

export const DEFAULT_MODEL = Object.freeze({
  provider: 'deepseek',
  model: 'deepseek-flash',
  regime: 'off_peak',
});

const ENGINEERING_WORKLOADS = new Set(['W09', 'W10', 'W11']);
const INTERACTIVE_WORKLOADS = ['W01', 'W02'];
const NOT_PRICEABLE_WORKLOADS = new Set(['W12', 'W13']);
const REGIME_ALIASES = { short: 'short_context (<200k prompt)', long: 'long_context (>=200k prompt)' };
const PEAK_MODES = new Set(['off_peak', 'uniform_week', 'schedule', 'fraction']);
const SUPPORTING_MODES = new Set(['default_free_tier', 'list_price', 'explicit', 'none']);

const DEFAULT_ASSUMPTIONS = Object.freeze({
  token_shape:
    'Held constant when repricing (R04/R09): same units, same uncached/cached/output split.',
  cache_write_share:
    '0.0 by default: observed telemetry does not split cache-write tokens. Providers with an explicit cache-write fee are therefore a lower bound unless cache_write_share is set.',
  reliability_overhead:
    'Off by default (matches R04 profile totals). engineering_15 adds 15% to engineering workloads W09-W11 (R04/R08 measured 17% failed-attempt + 18.6% retry-extra, overlapping).',
  time_of_day:
    'DeepSeek peak multiplier is 2x off-peak; applied as 1 + peak_share. Default off_peak.',
  supporting_services:
    'Default uses R11 free-tier allowances (1,000 searches, 1,000 extract credits/month) so most profiles cost $0; list_price_mode charges from the first call.',
  hosting:
    'Default total = monthly_recurring + electricity (no hardware amortisation). Amortisation is shown separately and excluded from total_monthly unless show_ownership=true.',
  intensity:
    'Light/Typical/Heavy scale only un-edited preset activity rows, excluding scheduled rows W03/W04/W05 (labelled ASSUMPTION).',
  queue_mapping:
    'Queue hours resolve to small coding tasks (W09) at one task per active hour: round1(hours × daysPerWeek × 4.33 × fill). No $/hour.',
  busy_month:
    'Busy month multiplies every activity unit by 2.2; hosting, electricity, plan and supporting costs are unchanged.',
});

/* -------------------------------------------------------------------------- */
/* Small numeric + formatting helpers                                          */
/* -------------------------------------------------------------------------- */

function round(x, digits = 2) {
  if (!Number.isFinite(x)) return x;
  const value = Number(x.toFixed(digits));
  return Object.is(value, -0) ? 0 : value;
}

const round2 = (x) => round(x, 2);
const round4 = (x) => round(x, 4);
const round1 = (x) => round(x, 1);

const priceKey = (provider, model, regime) => `${provider}||${model}||${regime}`;

/* -------------------------------------------------------------------------- */
/* Dataset index (built once per dataset object)                               */
/* -------------------------------------------------------------------------- */

const INDEX_CACHE = new WeakMap();

function buildShapes(dataset, benchmarks) {
  const shapes = {};
  for (const wid of ['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08', 'W13']) {
    const t = benchmarks.get(wid)?.tokens;
    if (!t) throw new Error(`dataset is missing benchmark ${wid}`);
    const u = t.uncachedInputMedian;
    const c = t.cacheReadMedian;
    const o = t.outputMedian;
    const tot = u + c + o;
    shapes[wid] = {
      uncached_input: u / tot,
      cache_read: c / tot,
      output: o / tot,
      basis: 'R04 median token buckets',
    };
  }
  // Peach Garden worker-session buckets (R04 W11) — read from the dataset.
  const pg = benchmarks.get('W11')?.tokens?.peachGarden ?? {
    input_uncached: 7_440_000,
    cache_read: 769_600_000,
    output: 3_030_000,
  };
  const pgU = Number(pg.input_uncached);
  const pgC = Number(pg.cache_read);
  const pgO = Number(pg.output);
  const pgTot = pgU + pgC + pgO;
  const derivedCacheShare = Number(benchmarks.get('W09')?.tokens?.cacheSharePct ?? 98.28) / 100;
  for (const wid of ['W09', 'W10', 'W12']) {
    shapes[wid] = {
      uncached_input: (1 - derivedCacheShare) * (pgU / (pgU + pgO)),
      cache_read: derivedCacheShare,
      output: (1 - derivedCacheShare) * (pgO / (pgU + pgO)),
      basis: 'DERIVED: R04 measured 98.28% cache share, non-cached split from W11 Peach Garden buckets',
    };
  }
  shapes.W11 = {
    uncached_input: pgU / pgTot,
    cache_read: pgC / pgTot,
    output: pgO / pgTot,
    basis: 'R04 W11 Peach Garden session buckets (57 sessions, 5,661 calls)',
  };
  return shapes;
}

function shapeCostPerMillion(shape, price) {
  const pin = price.inputPer1m;
  const pout = price.outputPer1m;
  const cr = price.cacheReadPer1m;
  const pcr = cr == null ? pin : cr;
  return shape.uncached_input * pin + shape.cache_read * pcr + shape.output * pout;
}

function shapeCostCachedPrice(shape, price, cacheWriteShare = 0) {
  const pin = price.inputPer1m;
  const pout = price.outputPer1m;
  const cr = price.cacheReadPer1m;
  const pcr = cr == null ? pin : cr;
  const cw = price.cacheWrite5mPer1m;
  const writeFrac = cw != null ? shape.uncached_input * cacheWriteShare : 0;
  const uncachedFrac = shape.uncached_input - writeFrac;
  const writePrice = cw == null ? pin : cw;
  return (
    uncachedFrac * pin +
    writeFrac * writePrice +
    shape.cache_read * pcr +
    shape.output * pout
  );
}

function indexFor(dataset) {
  const cached = INDEX_CACHE.get(dataset);
  if (cached) return cached;

  const benchmarks = new Map(dataset.benchmarks.map((b) => [b.workloadId, b]));
  const profiles = new Map(dataset.profiles.map((p) => [p.profileId, p]));
  const plans = new Map(dataset.plans.map((p) => [p.planId, p]));
  const hosting = new Map(dataset.hosting.rows.map((h) => [h.id, h]));
  const accessRoutes = new Map(dataset.accessRoutes.map((r) => [r.routeId, r]));
  const supportingDefaults = new Map(
    dataset.supporting.defaults.map((d) => [d.profile_id, d]),
  );
  const priceByKey = new Map();
  const modelsByProvider = new Map();
  for (const row of dataset.priceRows) {
    priceByKey.set(priceKey(row.provider, row.model, row.regime), row);
    if (!modelsByProvider.has(row.provider)) modelsByProvider.set(row.provider, new Map());
    const models = modelsByProvider.get(row.provider);
    if (!models.has(row.model)) models.set(row.model, new Set());
    models.get(row.model).add(row.regime);
  }
  const shapes = buildShapes(dataset, benchmarks);
  const dsOffPeak = priceByKey.get(priceKey('deepseek', 'deepseek-flash', 'off_peak'));
  if (!dsOffPeak) throw new Error('dataset is missing the DeepSeek off-peak reference price row');

  const unitTokens = new Map();
  for (const [wid, bench] of benchmarks) {
    if (bench.tokens.meanTotal) {
      unitTokens.set(wid, {
        tokensMean: Number(bench.tokens.meanTotal),
        basis: 'R04 mean_total (measured)',
      });
      continue;
    }
    const blended = shapeCostPerMillion(shapes[wid], dsOffPeak);
    const costMean = bench.costUsd.mean;
    if (costMean != null && blended) {
      unitTokens.set(wid, {
        tokensMean: Math.round((costMean / blended) * 1_000_000),
        basis:
          'DERIVED from R04 mean cost / DeepSeek off-peak blended rate (token totals not stored at this grain)',
      });
    } else {
      unitTokens.set(wid, { tokensMean: null, basis: 'not available' });
    }
  }

  const index = {
    dataset,
    activities: dataset.activities,
    benchmarks,
    profiles,
    plans,
    hosting,
    accessRoutes,
    supportingDefaults,
    priceByKey,
    modelsByProvider,
    shapes,
    unitTokens,
    dsOffPeak,
  };
  INDEX_CACHE.set(dataset, index);
  return index;
}

/* -------------------------------------------------------------------------- */
/* Price / model resolution                                                    */
/* -------------------------------------------------------------------------- */

function normalizeModelSpec(spec) {
  if (typeof spec === 'string') {
    const [provider, model] = spec.split('::');
    return { provider, model, regime: provider === 'deepseek' ? 'off_peak' : 'standard' };
  }
  const provider = spec.provider;
  const model = spec.model ?? spec.model_or_plan;
  const regime = spec.regime ?? (provider === 'deepseek' ? 'off_peak' : 'standard');
  return { provider, model, regime };
}

function findPrice(index, provider, model, regime) {
  const direct = index.priceByKey.get(priceKey(provider, model, regime));
  if (direct) return direct;
  const alias = REGIME_ALIASES[regime];
  if (alias) {
    const aliased = index.priceByKey.get(priceKey(provider, model, alias));
    if (aliased) return aliased;
  }
  return null;
}

function resolveModelRow(index, spec) {
  const norm = normalizeModelSpec(spec);
  const row = findPrice(index, norm.provider, norm.model, norm.regime);
  if (!row) {
    const regimes = index.modelsByProvider.get(norm.provider)?.get(norm.model);
    const detail = regimes ? `regimes available: ${[...regimes].sort().join(', ')}` : 'provider/model not in dataset';
    const error = new Error(`no price row for ${norm.provider}/${norm.model}/${norm.regime}; ${detail}`);
    error.code = regimes ? 'missing_price' : 'unknown_id';
    throw error;
  }
  return row;
}

/* -------------------------------------------------------------------------- */
/* Public data helpers: activity frequencies, bands, queue, sprint, power      */
/* -------------------------------------------------------------------------- */

/** Editor label / anchors for a workload (or workload+band) from the dataset. */
export function activityAnchor(workloadId, band = null, dataset = HARNESS_COST_DATASET) {
  const key = band ? `${workloadId}::${band}` : workloadId;
  return dataset.activities[key] ?? dataset.activities[workloadId] ?? null;
}

/** A profile's preset activity rows (cloned, camelCase → config-ready). */
export function profilePreset(profileId, dataset = HARNESS_COST_DATASET) {
  const index = indexFor(dataset);
  const profile = index.profiles.get(profileId);
  if (!profile) return null;
  // When a profile carries two rows for the same workload+band (the power_user
  // preset has two W02 rows), keep the shorter editor label for the first and
  // use the dataset's distinct activity name for the rest so the rows stay
  // distinguishable in the editor and the breakdown.
  const keyCounts = new Map();
  for (const row of profile.activityMix) {
    const key = `${row.workloadId}|${row.band ?? ''}`;
    keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1);
  }
  const seenKeys = new Map();
  return profile.activityMix.map((row) => {
    const key = `${row.workloadId}|${row.band ?? ''}`;
    const occurrence = seenKeys.get(key) ?? 0;
    seenKeys.set(key, occurrence + 1);
    const duplicate = (keyCounts.get(key) ?? 0) > 1 && occurrence > 0;
    return {
    workload_id: row.workloadId,
    band: row.band,
    label: duplicate ? (row.activity ?? row.editorLabel) : row.editorLabel,
    unit: row.unit,
    units_per_month: row.unitsPerMonth,
    cost_mean: row.costMean,
    cost_p25: row.costP25,
    cost_p90: row.costP90,
    tokens_median: row.tokensMedian,
      source: 'preset',
      edited: false,
    };
  });
}

/**
 * Deterministic frequency-band selection (PRODUCT-SPEC §5.5.1 with the U2 truth
 * table): units = 0 → never; otherwise the first band (ascending) where the
 * count is within the documented tolerance below/above the band's canonical
 * frequency (`toleranceBelow` = 0.75, `toleranceAbove` = 1.4); otherwise
 * `custom`. Reproduces the §5.5.1 example resolutions and the U2 truth table
 * (0, 1, 4, 4.3, 9, 10, 12, 15, 20, 25, 30, 42, 60, 63, 84, 120, 156, 189, 456,
 * 7.3) — see ENGINE.md for the one documented edge (1.3 → monthly here, listed
 * as custom in U2).
 */
export function frequencyBandForUnits(units, dataset = HARNESS_COST_DATASET) {
  const u = Number(units);
  if (!Number.isFinite(u) || u < 0) return null;
  if (u === 0) return 'never';
  const { toleranceBelow, toleranceAbove } = dataset.frequencyBandSelection;
  for (const band of dataset.frequencyBands) {
    if (band.unitsPerMonth <= 0) continue;
    if (u >= band.unitsPerMonth * toleranceBelow && u <= band.unitsPerMonth * toleranceAbove) {
      return band.key;
    }
  }
  return 'custom';
}

/** Units per month for a frequency band key (null for unknown/custom). */
export function unitsForFrequencyBand(key, dataset = HARNESS_COST_DATASET) {
  const band = dataset.frequencyBands.find((b) => b.key === key);
  return band ? band.unitsPerMonth : null;
}

/**
 * Queue → W09 units (PRODUCT-SPEC §6.5.1). Assumption: one small task (card)
 * per active hour. `hours` may be given directly or through a bucket key.
 */
export function queueUnitsForW09(
  { hours, hoursBucket, daysPerWeek, fill = 'usually' } = {},
  dataset = HARNESS_COST_DATASET,
) {
  const presets = dataset.queuePresets;
  const bucket = hoursBucket ? presets.buckets.find((b) => b.key === hoursBucket) : null;
  const activeHours = hours != null ? Number(hours) : bucket ? bucket.hours : NaN;
  const days = daysPerWeek != null ? Number(daysPerWeek) : presets.defaultDaysPerWeek;
  const fillMultiplier =
    typeof fill === 'string' ? (presets.fills[fill]?.multiplier ?? 1) : Number(fill);
  if (
    !Number.isFinite(activeHours) ||
    activeHours < 0 ||
    activeHours > 24 ||
    !Number.isFinite(days) ||
    days < 0 ||
    days > 7 ||
    !Number.isFinite(fillMultiplier) ||
    fillMultiplier <= 0
  ) {
    return {
      workloadId: 'W09',
      unitsPerMonth: null,
      activeHours,
      daysPerWeek: days,
      fillMultiplier,
      formula: presets.basis,
      valid: false,
    };
  }
  const raw = activeHours * days * presets.weeksPerMonth * fillMultiplier;
  return {
    workloadId: 'W09',
    unitsPerMonth: round1(raw),
    activeHours,
    daysPerWeek: days,
    fillMultiplier,
    raw,
    formula: 'round1(hours × daysPerWeek × 4.33 × fill)',
    basis: presets.basis,
    valid: true,
  };
}

/** Sprint frequency → unit count for the selected size (W09 / W10 / W11). */
export function sprintUnits(
  { size = 'sprint', frequency, frequencyKey } = {},
  dataset = HARNESS_COST_DATASET,
) {
  const options = dataset.sprintOptions;
  const sizeOption = options.sizes.find((s) => s.key === size) ?? options.sizes.find((s) => s.key === 'sprint');
  const freqOption = frequencyKey ? options.frequencies.find((f) => f.key === frequencyKey) : null;
  const freq = frequency != null ? Number(frequency) : freqOption ? freqOption.unitsPerMonth : NaN;
  if (!Number.isFinite(freq) || freq < 0) {
    return { workloadId: sizeOption.workloadId, unitsPerMonth: null, frequency: freq, valid: false };
  }
  return {
    workloadId: sizeOption.workloadId,
    size: sizeOption.key,
    frequency: freq,
    unitsPerMonth: freq,
    valid: true,
    basis: 'one board (or task) per event; duration never changes the price',
  };
}

/** Electricity from average watts (PRODUCT-SPEC §6.8, GAP-15). */
export function electricityFromWatts(
  { watts, rateUsdPerKwh } = {},
  dataset = HARNESS_COST_DATASET,
) {
  const rate = rateUsdPerKwh ?? dataset.hosting.electricity.rateUsdPerKwh;
  const w = Number(watts);
  if (!Number.isFinite(w) || w < 0 || !Number.isFinite(rate) || rate < 0) return null;
  const formula = dataset.electricityFormula;
  return round2((w / 1000) * formula.hoursPerDay * formula.daysPerMonth * rate);
}

/* -------------------------------------------------------------------------- */
/* Supporting services (data-driven; GAP-03 / GAP-04)                          */
/* -------------------------------------------------------------------------- */

export function supportingCost(config = {}, profileId = null, dataset = HARNESS_COST_DATASET) {
  const index = indexFor(dataset);
  const rules = dataset.supporting.pricing;
  const mode = config.supporting_mode ?? 'default_free_tier';
  if (mode === 'none') {
    return { usd: 0, detail: [], mode, note: 'supporting services disabled', profile_id: profileId };
  }

  const defaults = profileId ? index.supportingDefaults.get(profileId) : null;
  if (!defaults && mode !== 'explicit') {
    return {
      usd: 0,
      detail: [],
      mode,
      note:
        "no profile-level supporting defaults for a custom mix; treated as $0 unless supporting_mode='explicit'",
      profile_id: profileId,
    };
  }

  let volumes;
  let rawAllowances;
  if (mode === 'explicit') {
    const vals = config.supporting_explicit ?? {};
    volumes = {
      search: Number(vals.search_calls ?? 0),
      extract: Number(vals.extract_calls ?? 0),
      images: Number(vals.images ?? 0),
      browser_hours: Number(vals.browser_hours ?? 0),
      embedding_tokens: Number(vals.embedding_tokens ?? 0),
    };
    rawAllowances =
      vals.include_free_allowances ?? config.supporting_include_allowances ?? true;
  } else {
    volumes = {
      search: defaults.web_search_calls_per_month,
      extract: defaults.web_extract_calls_per_month,
      images: defaults.image_generations_per_month,
      browser_hours: defaults.cloud_browser_hours_per_month,
      embedding_tokens: defaults.embedding_tokens_per_month,
    };
    rawAllowances = mode === 'default_free_tier';
  }
  // `include_free_allowances` may be a boolean for every line or an object keyed
  // by detail line (`web_search`, `research_extraction`, ...) — GAP-03 lets a
  // scenario charge search from the first call while leaving extract credits on.
  const allowanceFor = (line) =>
    typeof rawAllowances === 'object' && rawAllowances !== null
      ? rawAllowances[line] !== false
      : Boolean(rawAllowances);

  const searchRule = rules.web_search;
  const extractRule = rules.research_extraction;
  const imageRule = rules.image_generation;
  const browserRule = rules.cloud_browser;
  const embeddingRule = rules.embeddings;

  const detail = [];
  let total = 0;

  const searchAllowance = allowanceFor('web_search');
  const searchFree = searchAllowance ? searchRule.freeCallsPerMonth : 0;
  const searchUsd =
    (Math.max(0, volumes.search - searchFree) / 1000) * searchRule.pricePerThousandCalls;
  total += searchUsd;
  detail.push({
    line: 'web_search',
    calls: volumes.search,
    usd: round2(searchUsd),
    rule: searchAllowance ? searchRule.freeTierNote : 'charged from first call',
    svcId: searchRule.svcId,
  });

  const extractAllowance = allowanceFor('research_extraction');
  const extractFree = extractAllowance ? extractRule.freeCallsPerMonth : 0;
  const extractUsd = Math.max(0, volumes.extract - extractFree) * extractRule.pricePerCall;
  total += extractUsd;
  detail.push({
    line: 'research_extraction',
    calls: volumes.extract,
    usd: round2(extractUsd),
    rule: extractAllowance ? extractRule.freeTierNote : 'charged from first call',
    svcId: extractRule.svcId,
  });

  const imagesUsd = volumes.images * imageRule.pricePerImage;
  total += imagesUsd;
  detail.push({
    line: 'image_generation',
    count: volumes.images,
    usd: round2(imagesUsd),
    rule: 'per image',
    svcId: imageRule.svcId,
  });

  const browserUsd = volumes.browser_hours * browserRule.pricePerHour;
  total += browserUsd;
  detail.push({
    line: 'cloud_browser',
    hours: volumes.browser_hours,
    usd: round2(browserUsd),
    rule: 'per hour',
    svcId: browserRule.svcId,
  });

  const embedUsd = (volumes.embedding_tokens / 1_000_000) * embeddingRule.pricePer1mTokens;
  total += embedUsd;
  detail.push({
    line: 'embeddings',
    tokens: volumes.embedding_tokens,
    usd: round4(embedUsd),
    rule: 'per 1M tokens',
    svcId: embeddingRule.svcId,
  });

  const roundedTotal = round2(total);
  return {
    usd: roundedTotal,
    detail,
    mode,
    apply_free_allowances: rawAllowances,
    volumes,
    note: total
      ? 'ESTIMATE at R11 dated list prices with free-tier allowance logic'
      : '$0 through free-tier allowances (R11)',
    profile_id: profileId,
  };
}

/* -------------------------------------------------------------------------- */
/* Hosting and electricity                                                     */
/* -------------------------------------------------------------------------- */

export function hostingCost(config = {}, dataset = HARNESS_COST_DATASET) {
  const index = indexFor(dataset);
  const {
    hosting_id,
    show_ownership = false,
    hosting_usd,
    electricity_usd,
    watts_override,
    kwh_rate,
  } = config;

  if (!hosting_id && hosting_usd == null && watts_override == null && electricity_usd == null) {
    return {
      configuration: 'none',
      hosting_id: null,
      monthly_recurring_usd: 0,
      electricity_usd: 0,
      hardware_amortization_usd_month: 0,
      ownership_in_total: false,
      hardware_amortization_excluded_usd: 0,
      total_monthly_usd: 0,
      note: 'no hosting cost added',
    };
  }

  let rec;
  let elec;
  let amort;
  let name;
  if (hosting_id) {
    const row = index.hosting.get(hosting_id);
    if (!row) throw new Error(`unknown hosting_id: ${hosting_id}`);
    rec = Number(row.monthlyRecurringUsd?.typical ?? 0);
    elec = Number(row.electricityMonthlyUsd?.typical ?? 0);
    amort = Number(row.amortizedHardwareMonthlyUsd36mo ?? 0);
    name = row.configuration;
  } else {
    rec = Number(hosting_usd ?? 0);
    elec = 0;
    amort = 0;
    name = 'custom';
  }

  if (electricity_usd != null) {
    elec = Number(electricity_usd);
  } else if (watts_override != null) {
    const computed = electricityFromWatts({ watts: watts_override, rateUsdPerKwh: kwh_rate }, dataset);
    if (computed != null) elec = computed;
  }

  const total = rec + elec + (show_ownership ? amort : 0);
  return {
    configuration: name,
    hosting_id: hosting_id ?? null,
    monthly_recurring_usd: round2(rec),
    electricity_usd: round2(elec),
    hardware_amortization_usd_month: round2(amort),
    ownership_in_total: Boolean(show_ownership),
    hardware_amortization_excluded_usd: show_ownership ? 0 : round2(amort),
    total_monthly_usd: round2(total),
    note:
      'monthly total = hosting + electricity' +
      (show_ownership ? ' + amortisation' : '; amortisation shown separately'),
  };
}

/* -------------------------------------------------------------------------- */
/* Validation (GAP-02; PRODUCT-SPEC §6.9)                                      */
/* -------------------------------------------------------------------------- */

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Validate a calculate() config. Returns `{ ok, errors: [{ field, code, message }] }`.
 * Never throws; validate before calling calculate() (which throws on invalid input).
 */
export function validateInputs(input, dataset = HARNESS_COST_DATASET) {
  const index = indexFor(dataset);
  const errors = [];
  const add = (field, code, message) => errors.push({ field, code, message });

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    add('config', 'invalid_input', 'The calculator config must be an object.');
    return { ok: false, errors };
  }

  const fieldError = (field, code, message) => add(field, code, message);

  // ---- model / route
  const modelSpec = input.model_ref ?? input.model ?? DEFAULT_MODEL;
  if (typeof modelSpec === 'string') {
    const [provider, model] = modelSpec.split('::');
    if (!index.modelsByProvider.get(provider)?.has(model)) {
      fieldError('model_ref', 'unknown_id', `We don't have a price for ${provider}/${model}.`);
    } else if (!findPrice(index, provider, model, provider === 'deepseek' ? 'off_peak' : 'standard')) {
      fieldError('model_ref', 'missing_price', `We don't have a price for ${provider}/${model}.`);
    }
  } else if (!modelSpec || typeof modelSpec !== 'object') {
    fieldError('model_ref', 'unknown_id', 'Choose a model route.');
  } else {
    const provider = modelSpec.provider;
    const model = modelSpec.model ?? modelSpec.model_or_plan;
    const regime = modelSpec.regime ?? (provider === 'deepseek' ? 'off_peak' : 'standard');
    const models = index.modelsByProvider.get(provider);
    if (!models || !models.has(model)) {
      fieldError('model_ref', 'unknown_id', `We don't have a price for ${provider}/${model}.`);
    } else if (!models.get(model).has(regime) && !(REGIME_ALIASES[regime] && models.get(model).has(REGIME_ALIASES[regime]))) {
      const available = [...models.get(model)].sort().join(', ');
      fieldError(
        'model_ref.regime',
        'missing_price',
        `No price row for ${provider}/${model}/${regime}; regimes available: ${available}.`,
      );
    }
  }

  // ---- access route policy (prohibited routes are refused, never priced)
  const routeId = modelSpec && typeof modelSpec === 'object' ? modelSpec.route_id ?? modelSpec.routeId ?? input.route_id : input.route_id;
  if (routeId != null) {
    const route = index.accessRoutes.get(routeId);
    if (!route) {
      fieldError('route_id', 'unknown_id', 'We don’t recognise that access route.');
    } else if (route.policyRisk === 'prohibited_do_not_use') {
      fieldError(
        'route_id',
        'route_prohibited',
        "That route isn't supported by the provider and is against its terms, so we don't price it. Use the API key route.",
      );
    } else if (route.supportStatus === 'not_suitable_for_agents' || route.policyRisk === 'not_suitable_for_agents') {
      fieldError('route_id', 'route_prohibited', 'That route is not suitable for agent use, so we don’t price it.');
    }
  }

  // ---- profile / activity mix
  const hasMix = Array.isArray(input.activity_mix);
  if (!hasMix && !input.profile_id) {
    fieldError('profile_id', 'missing_profile_or_mix', 'Pick a usage profile or supply an activity mix.');
  }
  if (input.profile_id != null && !index.profiles.has(input.profile_id)) {
    fieldError('profile_id', 'unknown_id', `Unknown usage profile: ${input.profile_id}`);
  }
  if (hasMix) {
    input.activity_mix.forEach((row, i) => {
      const field = `activity_mix[${i}]`;
      if (!row || typeof row !== 'object') {
        fieldError(field, 'unknown_id', 'Each activity row must be an object.');
        return;
      }
      const wid = row.workload_id;
      if (!wid || (!index.benchmarks.has(wid) && !index.activities[wid])) {
        fieldError(`${field}.workload_id`, 'unknown_id', `Unknown workload: ${wid}`);
        return;
      }
      if (NOT_PRICEABLE_WORKLOADS.has(wid)) {
        fieldError(
          `${field}.workload_id`,
          'workload_not_priceable',
          wid === 'W12'
            ? 'Busy parallel days are a capacity measure, not a priced activity.'
            : 'Subagent sessions are already counted inside the session that starts them.',
        );
      }
      const band = row.band ?? null;
      if (band != null && !index.activities[`${wid}::${band}`]) {
        fieldError(`${field}.band`, 'unknown_id', `Unknown band "${band}" for ${wid}.`);
      }
      const units = row.units_per_month;
      if (!isFiniteNumber(units) || units < 0) {
        fieldError(`${field}.units_per_month`, 'invalid_units', 'Enter a number between 0 and 10,000.');
      } else if (units > 10000) {
        fieldError(`${field}.units_per_month`, 'units_too_large', "That's more than 10,000 a month — check for an extra zero.");
      }
      for (const anchorKey of ['cost_mean', 'cost_p25', 'cost_p90', 'tokens_median']) {
        const v = row[anchorKey];
        if (v != null && (!isFiniteNumber(v) || v < 0)) {
          fieldError(`${field}.${anchorKey}`, 'invalid_units', 'Enter a non-negative number.');
        }
      }
    });
  }

  // ---- hybrid routing
  if (input.hybrid != null) {
    if (!Array.isArray(input.hybrid)) {
      fieldError('hybrid', 'invalid_input', 'hybrid must be an array.');
    } else {
      input.hybrid.forEach((rule, i) => {
        const field = `hybrid[${i}]`;
        const spec = rule?.model_ref ?? rule?.model;
        if (!spec) {
          fieldError(`${field}.model`, 'unknown_id', 'Choose a model for this hybrid rule.');
        } else {
          try {
            resolveModelRow(index, spec);
          } catch (error) {
            fieldError(`${field}.model`, error.code ?? 'unknown_id', error.message);
          }
        }
        if (!Array.isArray(rule?.workloads) || rule.workloads.length === 0) {
          fieldError(`${field}.workloads`, 'unknown_id', 'List at least one workload for this hybrid rule.');
        } else {
          for (const wid of rule.workloads) {
            if (!index.benchmarks.has(wid)) {
              fieldError(`${field}.workloads`, 'unknown_id', `Unknown workload: ${wid}`);
            } else if (NOT_PRICEABLE_WORKLOADS.has(wid)) {
              fieldError(`${field}.workloads`, 'workload_not_priceable', `${wid} is not a priced activity.`);
            }
          }
        }
      });
    }
  }

  // ---- fallback
  if (input.fallback != null) {
    if (typeof input.fallback !== 'object' || Array.isArray(input.fallback)) {
      fieldError('fallback', 'invalid_input', 'fallback must be an object.');
    } else {
      const share = input.fallback.share ?? 0;
      if (!isFiniteNumber(share) || share < 0 || share > 1) {
        fieldError('fallback.share', 'out_of_range', 'Enter a value between 0 and 1.');
      }
      if (input.fallback.model != null) {
        try {
          resolveModelRow(index, input.fallback.model);
        } catch (error) {
          fieldError('fallback.model', error.code ?? 'unknown_id', error.message);
        }
      }
    }
  }

  // ---- subscription
  if (input.subscription != null) {
    if (typeof input.subscription !== 'object' || Array.isArray(input.subscription)) {
      fieldError('subscription', 'invalid_input', 'subscription must be an object.');
    } else {
      const planId = input.subscription.plan_id;
      if (planId != null) {
        const plan = index.plans.get(planId);
        if (!plan) {
          fieldError('subscription.plan_id', 'unknown_id', `Unknown plan: ${planId}`);
        } else if (plan.monthlyPriceUsd == null) {
          fieldError('subscription.plan_id', 'unpriced_plan', 'That plan has no published monthly price, so it cannot be priced.');
        }
      }
      if (input.subscription.premium_model != null) {
        try {
          resolveModelRow(index, input.subscription.premium_model);
        } catch (error) {
          fieldError('subscription.premium_model', error.code ?? 'unknown_id', error.message);
        }
      }
      const planWorkloads = input.subscription.plan_workloads;
      if (planWorkloads != null) {
        if (!Array.isArray(planWorkloads)) {
          fieldError('subscription.plan_workloads', 'unknown_id', 'plan_workloads must be a list of workload ids.');
        } else {
          for (const wid of planWorkloads) {
            if (!index.benchmarks.has(wid)) {
              fieldError('subscription.plan_workloads', 'unknown_id', `Unknown workload: ${wid}`);
            }
          }
        }
      }
    }
  }

  // ---- hosting / amounts
  if (input.hosting_id != null && !index.hosting.has(input.hosting_id)) {
    fieldError('hosting_id', 'unknown_id', `Unknown hosting option: ${input.hosting_id}`);
  }
  for (const key of ['hosting_usd', 'electricity_usd', 'watts_override', 'kwh_rate']) {
    const v = input[key];
    if (v != null && (!isFiniteNumber(v) || v < 0)) {
      fieldError(key, 'invalid_units', 'Enter a non-negative number.');
    }
  }
  if (input.watts_override != null && input.watts_override > 100000) {
    fieldError('watts_override', 'out_of_range', 'Enter a wattage below 100,000 W.');
  }

  // ---- reliability / advanced ranges
  if (input.reliability != null && !['off', 'engineering_15'].includes(input.reliability)) {
    fieldError('reliability', 'out_of_range', "reliability must be 'off' or 'engineering_15'.");
  }
  if (input.cache_share_override != null) {
    const v = input.cache_share_override;
    // 0 is the documented "no cache hits" stress case (M01-F14 / E2); the
    // adjustable slider range is 0.90–0.99 (PRODUCT-SPEC §6.8, §6.9).
    const allowed = isFiniteNumber(v) && (v === 0 || (v >= 0.9 && v <= 0.99));
    if (!allowed) {
      fieldError('cache_share_override', 'out_of_range', 'Enter a cache-hit share between 0.90 and 0.99 (or 0 for no cache hits).');
    }
  }
  for (const [key, min, max] of [
    ['cache_write_share', 0, 1],
    ['token_multiplier', 0.5, 2.0],
  ]) {
    if (input[key] != null) {
      const v = input[key];
      if (!isFiniteNumber(v) || v < min || v > max) {
        fieldError(key, 'out_of_range', `Enter a value between ${min} and ${max}.`);
      }
    }
  }

  // ---- peak / schedule
  if (input.peak != null) {
    if (typeof input.peak !== 'object' || Array.isArray(input.peak)) {
      fieldError('peak', 'invalid_input', 'peak must be an object.');
    } else {
      const mode = input.peak.mode ?? 'off_peak';
      if (!PEAK_MODES.has(mode)) {
        fieldError('peak.mode', 'unknown_id', `Unknown peak mode: ${mode}`);
      } else if (mode === 'schedule') {
        const start = input.peak.start_utc ?? input.peak.start_ms;
        const startOk =
          (typeof start === 'string' && start.length > 0 && Number.isFinite(Date.parse(start))) ||
          isFiniteNumber(start);
        const duration = Number(input.peak.duration_h);
        if (!startOk || !Number.isFinite(duration) || duration <= 0 || duration > 336) {
          fieldError('peak', 'invalid_schedule', 'Choose a start time and a duration between 1 and 336 hours.');
        }
      } else if (mode === 'fraction') {
        const q = Number(input.peak.fraction);
        if (!Number.isFinite(q) || q < 0 || q > 1) {
          fieldError('peak.fraction', 'out_of_range', 'Enter a peak share between 0 and 1.');
        }
      }
    }
  }

  // ---- supporting
  if (input.supporting_mode != null && !SUPPORTING_MODES.has(input.supporting_mode)) {
    fieldError('supporting_mode', 'unknown_id', `Unknown supporting mode: ${input.supporting_mode}`);
  }
  if (input.supporting_explicit != null) {
    if (typeof input.supporting_explicit !== 'object' || Array.isArray(input.supporting_explicit)) {
      fieldError('supporting_explicit', 'invalid_input', 'supporting_explicit must be an object.');
    } else {
      for (const key of ['search_calls', 'extract_calls', 'images', 'browser_hours', 'embedding_tokens']) {
        const v = input.supporting_explicit[key];
        if (v != null && (!isFiniteNumber(v) || v < 0)) {
          fieldError(`supporting_explicit.${key}`, 'invalid_units', 'Enter a non-negative number.');
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/* -------------------------------------------------------------------------- */
/* Activity-mix resolution helpers (used by calculate + buildEngineConfig)     */
/* -------------------------------------------------------------------------- */

function repricingRatio(index, workloadId, priceRow, cacheWriteShare) {
  const shape = index.shapes[workloadId];
  const base = shapeCostCachedPrice(shape, index.dsOffPeak, cacheWriteShare);
  const target = shapeCostCachedPrice(shape, priceRow, cacheWriteShare);
  return base ? target / base : 0;
}

function applyCacheShareOverride(shape, cacheShare) {
  const non = 1 - shape.cache_read;
  if (non <= 0) return { ...shape };
  const uShare = shape.uncached_input / non;
  const oShare = shape.output / non;
  return {
    uncached_input: (1 - cacheShare) * uShare,
    cache_read: cacheShare,
    output: (1 - cacheShare) * oShare,
    basis: `cache_share_override=${cacheShare}`,
  };
}

function mixFromConfig(index, config) {
  const dataset = index.dataset;
  if (Array.isArray(config.activity_mix)) {
    return config.activity_mix.map((row, i) => {
      const wid = row.workload_id;
      const bench = index.benchmarks.get(wid);
      const band = row.band ?? null;
      const anchor = band ? dataset.activities[`${wid}::${band}`] : dataset.activities[wid];
      return {
        workload_id: wid,
        band,
        label: row.label ?? anchor?.editorLabel ?? bench?.name ?? wid,
        units_per_month: Number(row.units_per_month),
        cost_mean: row.cost_mean ?? anchor?.costMean ?? bench.costUsd.mean,
        cost_median: row.cost_mean ?? anchor?.costMedian ?? bench.costUsd.median,
        cost_p25: row.cost_p25 ?? anchor?.costP25 ?? bench.costUsd.p25,
        cost_p90: row.cost_p90 ?? anchor?.costP90 ?? bench.costUsd.p90,
        tokens_median: row.tokens_median ?? null,
      };
    });
  }
  const profile = index.profiles.get(config.profile_id);
  if (!profile) throw new Error('config needs profile_id or activity_mix');
  return profile.activityMix.map((row) => ({
    workload_id: row.workloadId,
    band: row.band,
    label: row.editorLabel ?? row.activity ?? row.workloadId,
    units_per_month: row.unitsPerMonth,
    cost_mean: row.costMean,
    cost_median: row.costMedian,
    cost_p25: row.costP25,
    cost_p90: row.costP90,
    tokens_median: row.tokensMedian,
  }));
}

/* -------------------------------------------------------------------------- */
/* calculate()                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Calculate a monthly cost estimate.
 *
 * `config` (see PRODUCT-SPEC §6.1):
 *   profile_id | activity_mix[{workload_id, band?, label?, units_per_month, cost_mean?, cost_p25?, cost_p90?, tokens_median?}]
 *   model_ref {provider, model, regime, route_id?} (alias: model)
 *   hybrid [{workloads:[ids], model|model_ref}]
 *   fallback {share, model}
 *   subscription {plan_id, plan_already_paid, plan_workloads, premium_model}
 *   peak {mode: off_peak|uniform_week|schedule|fraction, start_utc?, duration_h?, fraction?}
 *   reliability ('off'|'engineering_15'), cache_share_override, cache_write_share, token_multiplier
 *   hosting_id, show_ownership, hosting_usd, electricity_usd, watts_override, kwh_rate
 *   supporting_mode, supporting_explicit
 *   route_id (access-route id; prohibited routes are refused)
 *
 * Throws an Error (with `.code` and `.errors`) on invalid input. Never returns a
 * silent $0 for an unknown price.
 */
export function calculate(config, dataset = HARNESS_COST_DATASET) {
  const validation = validateInputs(config, dataset);
  if (!validation.ok) {
    const error = new Error(
      `invalid calculator input: ${validation.errors.map((e) => `${e.field} ${e.code}`).join('; ')}`,
    );
    error.code = validation.errors[0].code;
    error.errors = validation.errors;
    throw error;
  }

  const index = indexFor(dataset);
  const cfg = config;
  const flags = [];
  const notes = [];
  const warnings = [];

  const profileId = cfg.profile_id ?? null;
  const mix = mixFromConfig(index, cfg);

  const defaultModelSpec =
    cfg.model_ref ?? cfg.model ?? DEFAULT_MODEL;
  const defaultPrice = resolveModelRow(index, defaultModelSpec);
  const reliability = cfg.reliability ?? 'off';
  const cacheOverride = cfg.cache_share_override ?? null;
  const cwShare = Number(cfg.cache_write_share ?? 0);
  const tokenMult = Number(cfg.token_multiplier ?? 1);
  const peakInfo = peakShareForConfig(cfg.peak);
  const pShare = peakInfo.q;
  const pBasis = peakInfo.basis;

  // hybrid routing: workload_id -> model spec
  const routeMap = new Map();
  for (const rule of cfg.hybrid ?? []) {
    const spec = rule.model_ref ?? rule.model;
    for (const wid of rule.workloads) routeMap.set(wid, spec);
  }
  const fallback = cfg.fallback ?? {};
  const fallbackShare = Number(fallback.share ?? 0);
  const fallbackPrice = fallback.model ? resolveModelRow(index, fallback.model) : null;

  // subscription routing
  const subCfg = cfg.subscription ?? {};
  const plan = subCfg.plan_id ? index.plans.get(subCfg.plan_id) : null;
  const planWorkloads = new Set(subCfg.plan_workloads ?? INTERACTIVE_WORKLOADS);
  const planPriceMonth =
    plan && plan.monthlyPriceUsd != null ? Number(plan.monthlyPriceUsd) : 0;
  const planAlreadyPaid = Boolean(subCfg.plan_already_paid ?? false);

  const breakdown = [];
  const exactSubtotals = [];
  const tokensTotal = { uncached_input: 0, cache_read: 0, output: 0, total: 0 };
  let costMean = 0;
  let costLow = 0;
  let costHigh = 0;
  let reliabilityAdd = 0;
  let peakApplicableRows = 0;

  for (const row of mix) {
    const wid = row.workload_id;
    const units = Number(row.units_per_month);
    if (!index.shapes[wid]) throw new Error(`unknown workload ${wid}`);

    let price = defaultPrice;
    let route = 'default';
    let usedPlan = false;

    if (plan && planWorkloads.has(wid)) {
      usedPlan = true;
      route = `subscription:${plan.planId}`;
    } else if (routeMap.has(wid)) {
      price = resolveModelRow(index, routeMap.get(wid));
      route = `hybrid:${price.provider}/${price.model}/${price.regime}`;
    }

    const shape = index.shapes[wid];
    const isDeepSeek = price.provider === 'deepseek';
    const isDsOffPeak = isDeepSeek && price.regime === 'off_peak';
    let scale = 0;

    if (!usedPlan) {
      const ratio = repricingRatio(index, wid, price, cwShare);
      const tod = isDsOffPeak ? 1 + pShare : 1;
      if (isDsOffPeak) peakApplicableRows += 1;
      scale = ratio * tod * tokenMult;
      if (fallbackPrice && fallbackShare > 0) {
        const altRatio = repricingRatio(index, wid, fallbackPrice, cwShare);
        const altTod =
          fallbackPrice.provider === 'deepseek' && fallbackPrice.regime === 'off_peak'
            ? 1 + pShare
            : 1;
        scale = scale * (1 - fallbackShare) + altRatio * altTod * tokenMult * fallbackShare;
      }
      if (cacheOverride != null) {
        const overriddenShape = applyCacheShareOverride(shape, cacheOverride);
        const baseCost = shapeCostCachedPrice(shape, index.dsOffPeak, cwShare);
        const targetCost = shapeCostCachedPrice(overriddenShape, price, cwShare);
        scale = (targetCost / baseCost) * (isDsOffPeak ? 1 + pShare : 1) * tokenMult;
      }
      if (price.cacheReadPer1m == null && shape.cache_read > 0.005) {
        flags.push(
          `cache_price_unknown:${price.provider}/${price.model} has no cache-read rate; cached tokens billed at input rate (conservative)`,
        );
      }
    }

    const rowMean = usedPlan ? 0 : units * row.cost_mean * scale;
    const rowLow = usedPlan ? 0 : units * (row.cost_p25 ?? row.cost_mean) * scale;
    const rowHigh = usedPlan ? 0 : units * (row.cost_p90 ?? row.cost_mean) * scale;
    costMean += rowMean;
    costLow += rowLow;
    costHigh += rowHigh;

    if (!usedPlan && reliability === 'engineering_15' && ENGINEERING_WORKLOADS.has(wid)) {
      reliabilityAdd += 0.15 * rowMean;
    }

    // Token totals (tokens are an output, never an input).
    const effectiveShape =
      cacheOverride != null ? applyCacheShareOverride(shape, cacheOverride) : shape;
    let tok;
    if (row.tokens_median) {
      tok = Number(row.tokens_median) * tokenMult;
    } else if (row.band) {
      const blended = shapeCostCachedPrice(shape, index.dsOffPeak, cwShare);
      tok = blended ? (row.cost_mean / blended) * 1_000_000 * tokenMult : 0;
    } else {
      tok = (index.unitTokens.get(wid)?.tokensMean ?? 0) * tokenMult;
    }
    if (tok) {
      for (const key of ['uncached_input', 'cache_read', 'output']) {
        tokensTotal[key] += tok * effectiveShape[key] * units;
      }
      tokensTotal.total += tok * units;
    }

    exactSubtotals.push(rowMean);
    breakdown.push({
      workload_id: wid,
      band: row.band,
      label: row.label,
      units_per_month: units,
      route,
      model: `${price.provider}/${price.model}/${price.regime}`,
      provider: price.provider,
      price_regime: price.regime,
      is_plan_covered: usedPlan,
      is_hypothetical: !usedPlan && price.provider !== 'deepseek',
      unit_cost_mean_usd: round4(usedPlan ? 0 : row.cost_mean * scale),
      subtotal_expected_usd: round4(rowMean),
      share_of_model_bill: 0,
    });
  }

  // peak schedule flag: only when peak hours were requested but NO row in the
  // mix used a DeepSeek off-peak price (PRODUCT-SPEC §6.10.3).
  if (pShare > 0 && peakApplicableRows === 0) {
    const provider = defaultPrice.provider;
    flags.push(
      `peak_schedule_ignored:${provider} has no published time-of-day multiplier`,
    );
  }

  costMean += reliabilityAdd;
  costLow += reliabilityAdd;
  costHigh += reliabilityAdd;

  breakdown.forEach((row, i) => {
    row.share_of_model_bill = costMean > 0 ? round4(exactSubtotals[i] / costMean) : 0;
  });

  const fixedSubscription = plan ? planPriceMonth : 0;
  const totalBeforePlan = costMean + fixedSubscription;

  // API-equivalent totals when a plan is selected
  let apiEquivalentTotal = null;
  let interactiveApiEquivalent = null;
  if (plan) {
    let allApi = 0;
    for (const row of mix) {
      const wid = row.workload_id;
      let price = defaultPrice;
      if (routeMap.has(wid)) price = resolveModelRow(index, routeMap.get(wid));
      const ratio = repricingRatio(index, wid, price, cwShare);
      const tod =
        price.provider === 'deepseek' && price.regime === 'off_peak' ? 1 + pShare : 1;
      allApi += row.units_per_month * row.cost_mean * ratio * tod * tokenMult;
    }
    if (reliability === 'engineering_15') {
      allApi +=
        0.15 *
        mix
          .filter((row) => ENGINEERING_WORKLOADS.has(row.workload_id))
          .reduce(
            (sum, row) =>
              sum +
              row.units_per_month *
                row.cost_mean *
                repricingRatio(index, row.workload_id, defaultPrice, cwShare),
            0,
          );
    }
    apiEquivalentTotal = allApi;
    if (subCfg.premium_model) {
      const premiumPrice = resolveModelRow(index, subCfg.premium_model);
      let inter = 0;
      for (const row of mix) {
        if (planWorkloads.has(row.workload_id)) {
          inter +=
            row.units_per_month *
            row.cost_mean *
            repricingRatio(index, row.workload_id, premiumPrice, cwShare);
        }
      }
      interactiveApiEquivalent = inter;
    }
    notes.push(
      `Subscription plan '${plan.planName}' (${plan.planId}) priced at $${planPriceMonth.toFixed(2)}/mo; allowance_quantified=${plan.allowanceQuantified}.`,
    );
    if (!plan.allowanceQuantified) {
      flags.push(
        'subscription_allowance_unverified: plan publishes no token allowance; total assumes the plan covers the routed units, which is UNVERIFIED',
      );
    } else {
      flags.push(
        'subscription_allowance_verified_only_as_credit_windows: check credit multipliers and model usage before claiming coverage',
      );
    }
    if (planPriceMonth >= 0 && apiEquivalentTotal != null) {
      notes.push(
        `API equivalent for all units at the configured model: $${apiEquivalentTotal.toFixed(2)}/mo; plan pays for itself vs API: ${apiEquivalentTotal >= planPriceMonth}`,
      );
    }
  }

  const supporting = supportingCost(cfg, profileId, dataset);
  const hosting = hostingCost(cfg, dataset);
  const totalMonthly =
    totalBeforePlan + supporting.usd + hosting.total_monthly_usd;
  const incrementalCredit = planAlreadyPaid ? planPriceMonth : 0;
  const incrementalMonthly = totalMonthly - incrementalCredit;

  if (fallbackShare > 0) {
    flags.push(
      `fallback_blend: ${(fallbackShare * 100).toFixed(1)}% of tokens priced at fallback model (refusal/outage assumption)`,
    );
  }
  if (tokenMult !== 1) {
    flags.push(`token_multiplier_sensitivity: tokens scaled x${tokenMult}`);
  }
  if (cacheOverride != null) {
    flags.push(`cache_share_override: forced to ${cacheOverride}`);
  }
  if (hosting.hardware_amortization_excluded_usd) {
    flags.push(
      `hardware_amortization_excluded: $${hosting.hardware_amortization_excluded_usd}/mo shown separately, not in total`,
    );
  }
  if (defaultPrice.provider === 'local' && !cfg.hosting_id && cfg.hosting_usd == null) {
    flags.push(
      'local_model_api_zero: $0 API cost excludes hardware amortisation, electricity and maintenance (choose hosting_id / hardware_hosting.json)',
    );
  }

  const sortedFlags = [...new Set(flags)].sort();

  const modelHypothetical = defaultPrice.provider !== 'deepseek';
  const confidence = 'medium';

  const result = {
    label: cfg.label ?? null,
    inputs: {
      profile_id: profileId,
      model: normalizeModelSpec(defaultModelSpec),
      regime: defaultPrice.regime,
      reliability,
      peak: cfg.peak ?? null,
      peak_share: round4(pShare),
      peak_basis: pBasis,
      peak_holiday_dates: peakInfo.coverage?.holidayDates ?? null,
      peak_unverified_holiday_period: peakInfo.coverage?.unverifiedHolidayPeriod ?? false,
      cache_share_override: cacheOverride,
      cache_write_share: cwShare,
      token_multiplier: tokenMult,
      hybrid: cfg.hybrid ?? null,
      fallback: cfg.fallback ?? null,
      subscription: Object.keys(subCfg).length ? subCfg : null,
      hosting_id: cfg.hosting_id ?? null,
      supporting_mode: cfg.supporting_mode ?? 'default_free_tier',
    },
    tokens_per_month: {
      uncached_input: Math.round(tokensTotal.uncached_input),
      cache_read: Math.round(tokensTotal.cache_read),
      output: Math.round(tokensTotal.output),
      total: Math.round(tokensTotal.total),
    },
    cost_usd: {
      llm_api_expected: round2(costMean),
      llm_api_low_p25: round2(costLow),
      llm_api_high_p90: round2(costHigh),
      reliability_added: round2(reliabilityAdd),
      fixed_subscription: round2(fixedSubscription),
      supporting_services: supporting.usd,
      hosting: hosting.monthly_recurring_usd,
      electricity: hosting.electricity_usd,
      hardware_amortization_excluded: hosting.hardware_amortization_excluded_usd,
      total_monthly_expected: round2(totalMonthly),
      incremental_monthly_expected: round2(incrementalMonthly),
      api_equivalent_total: apiEquivalentTotal != null ? round2(apiEquivalentTotal) : null,
      interactive_api_equivalent:
        interactiveApiEquivalent != null ? round2(interactiveApiEquivalent) : null,
    },
    range_usd: {
      low: round2(costLow + fixedSubscription + supporting.usd + hosting.total_monthly_usd),
      expected: round2(totalMonthly),
      high: round2(costHigh + fixedSubscription + supporting.usd + hosting.total_monthly_usd),
    },
    total: {
      low: round2(costLow + fixedSubscription + supporting.usd + hosting.total_monthly_usd),
      expected: round2(totalMonthly),
      high: round2(costHigh + fixedSubscription + supporting.usd + hosting.total_monthly_usd),
    },
    breakdown,
    supporting_detail: supporting,
    hosting_detail: hosting,
    confidence,
    evidence_labels: {
      tokens: 'MEASURED (R04 telemetry shapes)',
      cost: modelHypothetical
        ? 'HYPOTHETICAL (same token usage priced at dated list rates)'
        : 'ESTIMATE (dated list prices)',
      label: modelHypothetical ? 'HYPOTHETICAL' : 'ESTIMATE',
    },
    flags: sortedFlags,
    notes,
    assumptions: DEFAULT_ASSUMPTIONS,
    provenance: {
      bundleVersion: HARNESS_COST_META.bundleVersion,
      asOf: HARNESS_COST_META.asOf,
      pricingVerifiedAt: HARNESS_COST_META.pricingVerifiedAt,
      deepseekPricingVersion: deepSeekMeta().pricing.version,
      deepseekHolidaysVerifiedThrough: deepSeekMeta().holidays.verifiedThrough,
      engineVersion: ENGINE_VERSION,
      notAffiliated: 'Not affiliated with Nous Research or OpenClaw.',
    },
    warnings: [],
  };

  result.warnings = deriveWarnings(result, { cfg, plan, defaultPrice, peakInfo, dataset });
  return result;
}

/* -------------------------------------------------------------------------- */
/* Structured warnings (derived only from the result; UI may render any subset) */
/* -------------------------------------------------------------------------- */

const FLAG_SEVERITY = {
  fallback_blend: 'warning',
  token_multiplier_sensitivity: 'note',
  cache_share_override: 'note',
  hardware_amortization_excluded: 'note',
  local_model_api_zero: 'note',
  subscription_allowance_unverified: 'warning',
  subscription_allowance_verified_only_as_credit_windows: 'note',
  peak_schedule_ignored: 'note',
  cache_price_unknown: 'note',
};

function deriveWarnings(result, { cfg, plan, defaultPrice, peakInfo, dataset }) {
  const warnings = [];

  for (const flag of result.flags) {
    const idx = flag.indexOf(':');
    const code = idx === -1 ? flag : flag.slice(0, idx);
    const message = idx === -1 ? flag : flag.slice(idx + 1).trim();
    warnings.push({ code, severity: FLAG_SEVERITY[code] ?? 'note', message });
  }

  const modelProvider = defaultPrice.provider;
  const modelHypothetical = modelProvider !== 'deepseek';
  if (modelHypothetical) {
    warnings.push({
      code: 'hypothetical_model',
      severity: 'note',
      message: `HYPOTHETICAL: same token usage priced at ${defaultPrice.provider}/${defaultPrice.model} list rates — a real model may use 2–3× more or fewer tokens.`,
    });
  }

  // Peak multiplier caption (even-spread assumption)
  if (peakInfo.q > 0 && defaultPrice.provider === 'deepseek' && defaultPrice.regime === 'off_peak') {
    warnings.push({
      code: 'peak_even_spread',
      severity: 'note',
      message:
        'Peak pricing assumes token use is spread evenly across the selected window; the actual bill depends on the model calls that happen during each window.',
    });
  }

  // Subscription coverage caveat
  if (plan) {
    warnings.push({
      code: 'plan_coverage_if_covered',
      severity: 'note',
      message:
        'Plan-covered work is priced at $0 only if the plan covers it; plans do not publish a fixed token allowance.',
    });
  }

  // Hosting warnings
  const hostTotal = result.hosting_detail.monthly_recurring_usd + result.hosting_detail.electricity_usd;
  if (result.cost_usd.llm_api_expected > 0 && hostTotal > result.cost_usd.llm_api_expected) {
    warnings.push({
      code: 'hosting_exceeds_model',
      severity: 'warning',
      message: 'Hosting costs more than your model bill.',
    });
  }
  if (cfg.hosting_id === 'CFG-01') {
    warnings.push({
      code: 'hosting_stops_when_asleep',
      severity: 'note',
      message: 'Your agent stops when this machine sleeps.',
    });
  }
  if (cfg.hosting_id === 'CFG-04') {
    warnings.push({
      code: 'hosting_small_vps_browser',
      severity: 'note',
      message: 'A 2–4 GB server will not run browser automation comfortably.',
    });
  }

  // Supporting-service warnings
  const supportingDetail = result.supporting_detail;
  const searchLine = supportingDetail.detail?.find((d) => d.line === 'web_search');
  if (searchLine && searchLine.calls > 1000) {
    warnings.push({
      code: 'supporting_beyond_free_search',
      severity: 'warning',
      message: "You're beyond the free search tier (1,000 a month) — add a search budget.",
    });
  }
  if (
    supportingDetail.usd > 0 &&
    result.cost_usd.total_monthly_expected > 0 &&
    supportingDetail.usd / result.cost_usd.total_monthly_expected > 0.25
  ) {
    warnings.push({
      code: 'supporting_share_high',
      severity: 'warning',
      message: "At this volume search and tool costs are a large share of your bill — a pricier model won't fix that.",
    });
  }

  void dataset;
  return warnings;
}

/* -------------------------------------------------------------------------- */
/* State → engine config (PRODUCT-SPEC §3, §6.1, §6.4; D3–D5, D11)             */
/* -------------------------------------------------------------------------- */

/**
 * Power mode is derived, never stored as truth (PRODUCT-SPEC §7.1):
 *   true when profile === 'power_user'
 *        or power.explicit === true
 *        or (profile === 'custom' and the mix has W10 > 0 or W11 > 0)
 */
export function powerEnabled(state = {}) {
  const profile = state.profile ?? 'personal_assistant';
  if (profile === 'power_user') return true;
  if (state.power?.explicit === true) return true;
  if (profile === 'custom') {
    const rows = Array.isArray(state.activities) ? state.activities : [];
    const units = (wid) =>
      rows
        .filter((r) => r && r.workload_id === wid)
        .reduce((sum, r) => sum + (Number(r.units_per_month) || 0), 0);
    return units('W10') > 0 || units('W11') > 0;
  }
  return false;
}

function mixRowToConfig(row, dataset, index) {
  const wid = row.workload_id ?? row.workloadId;
  const band = row.band ?? null;
  const anchorKey = band ? `${wid}::${band}` : wid;
  const anchor = dataset.activities[anchorKey] ?? dataset.activities[wid] ?? null;
  const bench = index.benchmarks.get(wid) ?? null;
  return {
    workload_id: wid,
    band,
    label: row.editorLabel ?? row.label ?? anchor?.editorLabel ?? bench?.name ?? wid,
    units_per_month: Number(row.units_per_month ?? row.unitsPerMonth ?? 0),
    cost_mean: row.cost_mean ?? row.costMean ?? anchor?.costMean ?? bench?.costUsd.mean ?? null,
    cost_p25: row.cost_p25 ?? row.costP25 ?? anchor?.costP25 ?? bench?.costUsd.p25 ?? null,
    cost_p90: row.cost_p90 ?? row.costP90 ?? anchor?.costP90 ?? bench?.costUsd.p90 ?? null,
    tokens_median: row.tokens_median ?? row.tokensMedian ?? anchor?.tokensMedian ?? null,
  };
}

function upsertWorkloadRow(rows, workloadId, units, source, dataset) {
  const existing = rows.find((r) => (r.workload_id ?? r.workloadId) === workloadId && !(r.band ?? null));
  if (existing) {
    existing.units_per_month = units;
    existing.source = source;
    existing.edited = false;
    return;
  }
  const anchor = dataset.activities[workloadId];
  rows.push({
    workload_id: workloadId,
    band: null,
    label: anchor?.editorLabel ?? workloadId,
    unit: anchor?.unit ?? null,
    units_per_month: units,
    cost_mean: anchor?.costMean ?? null,
    cost_p25: anchor?.costP25 ?? null,
    cost_p90: anchor?.costP90 ?? null,
    tokens_median: anchor?.tokensMedian ?? null,
    source,
    edited: false,
  });
}

function scalePresetRows(rows, multiplier) {
  if (multiplier === 1) return rows;
  return rows.map((row) => {
    const source = row.source ?? 'preset';
    if (source !== 'preset') return row;
    if (row.edited === true) return row;
    const wid = row.workload_id ?? row.workloadId;
    if (['W03', 'W04', 'W05'].includes(wid)) return row;
    return { ...row, units_per_month: Number(row.units_per_month ?? row.unitsPerMonth ?? 0) * multiplier };
  });
}

/**
 * Build the engine config from a UI state object (PRODUCT-SPEC §3).
 *
 * Hidden-input isolation (D5): `state.power.*` is read only when power mode is
 * enabled; `state.advanced.*` only when `advanced.enabled` and the field is
 * touched; `state.subscription.fallbackShare` only when power mode is on or a
 * plan is selected. Rows that came from power mode are dropped while it is off.
 *
 * When the resolved activity rows are equivalent to the profile preset (no edit,
 * typical intensity, default background, no power/added rows, no busy scenario)
 * the config carries `profile_id` only — matching the reference fixtures.
 */
export function buildEngineConfig(state = {}, options = {}, dataset = HARNESS_COST_DATASET) {
  const index = indexFor(dataset);
  const profileId = state.profile ?? 'personal_assistant';
  const profile = index.profiles.get(profileId) ?? null;
  const intensityKey = state.intensity ?? dataset.intensity.default;
  const intensityMultiplier = dataset.intensity.levels[intensityKey]?.multiplier ?? 1;
  const scenarioBusy = state.view?.scenario === 'busy';
  const power = powerEnabled(state, dataset);
  const advancedEnabled = state.advanced?.enabled === true;
  const advTouched = state.advanced?.touched ?? {};
  const powerTouched = state.power?.touched ?? {};

  // ---- V2 activity rows
  let rows;
  const stateRows = Array.isArray(state.activities)
    ? state.activities.filter((row) => power || (row?.source ?? 'preset') !== 'power')
    : [];
  const stateHasActivities = stateRows.length > 0;
  if (stateHasActivities) {
    rows = stateRows.map((row) => ({ ...row }));
  } else if (profile) {
    rows = profilePreset(profileId, dataset);
  } else {
    rows = [];
  }

  // Background level: explicit only when it differs from the profile's derived
  // label (picking the displayed level is a no-op — D4).
  const defaultBackground = dataset.background.defaultByProfile[profileId] ?? null;
  const backgroundExplicit =
    state.background != null && state.background !== defaultBackground && Boolean(dataset.background.levels[state.background]);
  if (backgroundExplicit) {
    const units = dataset.background.levels[state.background].units;
    for (const wid of ['W03', 'W04', 'W05']) {
      upsertWorkloadRow(rows, wid, units[wid], 'background', dataset);
    }
  }

  // Intensity scales un-edited preset rows (never scheduled rows) — D3.
  rows = scalePresetRows(rows, intensityMultiplier);

  // ---- V3 power row edits (only when power mode is on)
  let powerRowChanges = false;
  if (power && state.power) {
    const queue = state.power.queue ?? {};
    if (powerTouched.queue || queue.hours != null || queue.hoursBucket != null) {
      const resolved = queueUnitsForW09(
        {
          hours: queue.hours ?? undefined,
          hoursBucket: queue.hoursBucket ?? undefined,
          daysPerWeek: queue.daysPerWeek ?? dataset.queuePresets.defaultDaysPerWeek,
          fill: queue.fill ?? 'usually',
        },
        dataset,
      );
      if (resolved.valid) {
        upsertWorkloadRow(rows, 'W09', resolved.unitsPerMonth, 'power', dataset);
      }
      powerRowChanges = true;
    }
    const projects = state.power.projects ?? {};
    if (powerTouched.projects || projects.frequency != null) {
      const freq = Number(projects.frequency ?? 0);
      if (Number.isFinite(freq) && freq >= 0) {
        upsertWorkloadRow(rows, 'W10', freq, 'power', dataset);
      }
      powerRowChanges = true;
    }
    const sprint = state.power.sprint ?? {};
    if (
      powerTouched.sprint ||
      sprint.frequency != null ||
      sprint.frequencyKey != null
    ) {
      const resolved = sprintUnits(
        { size: sprint.size ?? 'sprint', frequency: sprint.frequency, frequencyKey: sprint.frequencyKey },
        dataset,
      );
      if (resolved.valid) {
        upsertWorkloadRow(rows, resolved.workloadId, resolved.unitsPerMonth, 'power', dataset);
      }
      powerRowChanges = true;
    }
  }

  // ---- Busy-month scenario (×2.2 every activity unit; fixed costs unchanged)
  if (power && scenarioBusy) {
    rows = rows.map((row) => ({
      ...row,
      units_per_month: Number(row.units_per_month ?? row.unitsPerMonth ?? 0) * dataset.busyMonth.multiplier,
    }));
  }

  const editedRows = stateHasActivities
    ? rows.some((row) => {
        const source = row.source ?? 'preset';
        return row.edited === true || source === 'edit' || source === 'add' || source === 'power' || source === 'background';
      })
    : false;

  const mixHasScheduled = rows.some((row) => {
    const wid = row.workload_id ?? row.workloadId;
    return ['W03', 'W04', 'W05'].includes(wid) && Number(row.units_per_month ?? row.unitsPerMonth ?? 0) > 0;
  });

  // Profile passthrough: untouched preset state → profile_id only. A state that
  // merely carries the untouched preset rows (e.g. a saved state with hidden
  // V3 edits filtered out) still passes through, so hidden inputs can never
  // change a V2 result through a different code path (E15).
  const presetRows = profile ? profilePreset(profileId, dataset) : [];
  const rowsMatchPreset =
    stateHasActivities &&
    rows.length === presetRows.length &&
    rows.every((row, i) => {
      const a = row;
      const b = presetRows[i];
      return (
        (a.workload_id ?? a.workloadId) === b.workload_id &&
        (a.band ?? null) === (b.band ?? null) &&
        Number(a.units_per_month ?? a.unitsPerMonth) === Number(b.units_per_month)
      );
    });

  const passthrough =
    Boolean(profileId) &&
    profileId !== 'custom' &&
    Boolean(profile) &&
    !editedRows &&
    intensityMultiplier === 1 &&
    !backgroundExplicit &&
    !powerRowChanges &&
    !(power && scenarioBusy) &&
    (!stateHasActivities || rowsMatchPreset);

  const config = {};

  if (passthrough) {
    config.profile_id = profileId;
  } else {
    config.activity_mix = rows.map((row) => mixRowToConfig(row, dataset, index));
  }

  // ---- Route / model
  const route = state.route ?? DEFAULT_MODEL;
  const routeProvider = route.provider ?? DEFAULT_MODEL.provider;
  const routeModel = route.model ?? DEFAULT_MODEL.model;
  let routeRegime = route.regime ?? (routeProvider === 'deepseek' ? 'off_peak' : 'standard');
  const priceWindow = state.power?.priceWindow ?? 'off_peak';

  if (power && routeProvider === 'deepseek') {
    if (priceWindow === 'peak') routeRegime = 'peak';
    else if (['off_peak', 'mixed_uniform', 'schedule'].includes(priceWindow)) routeRegime = 'off_peak';
  }

  const modelRef = { provider: routeProvider, model: routeModel, regime: routeRegime };
  if (route.route_id) modelRef.route_id = route.route_id;
  if (route.routeId) modelRef.route_id = route.routeId;
  config.model_ref = modelRef;

  // ---- V3 autonomous model → hybrid routing for W09–W11
  const autonomousModel = power ? state.power?.autonomousModel ?? null : null;
  if (autonomousModel) {
    const differs =
      autonomousModel.provider !== routeProvider ||
      (autonomousModel.model ?? autonomousModel.model_or_plan) !== routeModel ||
      (autonomousModel.regime ?? 'standard') !== routeRegime;
    if (differs) {
      config.hybrid = [
        {
          workloads: ['W09', 'W10', 'W11'],
          model: {
            provider: autonomousModel.provider,
            model: autonomousModel.model ?? autonomousModel.model_or_plan,
            regime: autonomousModel.regime ?? (autonomousModel.provider === 'deepseek' ? 'off_peak' : 'standard'),
          },
        },
      ];
    }
  }

  // ---- Subscription (H1)
  const sub = state.subscription ?? {};
  if (sub.enabled && sub.planId) {
    const plan = index.plans.get(sub.planId) ?? null;
    const subscription = {
      plan_id: sub.planId,
      plan_already_paid: sub.alreadyPaid !== false,
      plan_workloads: sub.planWorkloads ?? INTERACTIVE_WORKLOADS,
    };
    const premium =
      sub.premiumModel ?? (plan ? dataset.fallbackModels[plan.provider] ?? null : null);
    if (premium) subscription.premium_model = premium;
    config.subscription = subscription;
  }

  // ---- Fallback share (power mode on, or plan active)
  const fallbackShare = Number(sub.fallbackShare ?? 0);
  if ((power || config.subscription) && fallbackShare > 0) {
    const planProvider = config.subscription
      ? index.plans.get(config.subscription.plan_id)?.provider
      : null;
    const fallbackModel =
      sub.fallbackModel ?? dataset.fallbackModels[planProvider ?? routeProvider] ?? null;
    if (fallbackModel) {
      config.fallback = { share: fallbackShare, model: fallbackModel };
    }
  }

  // ---- DeepSeek pricing window (V3, DeepSeek routes only)
  if (power && routeProvider === 'deepseek') {
    if (priceWindow === 'mixed_uniform') {
      config.peak = { mode: 'uniform_week' };
    } else if (priceWindow === 'schedule') {
      const schedule = state.power?.schedule ?? {};
      const durationH = Number(schedule.durationHours ?? 24);
      let startUtc = schedule.startUtc ?? null;
      if (!startUtc) {
        if (schedule.start_utc) {
          startUtc = schedule.start_utc;
        } else if (Number.isFinite(options.referenceMs)) {
          const resolved = scheduleFromInput(
            {
              weekday: schedule.weekday,
              time: schedule.time,
              timeZone: schedule.timeZone ?? 'UTC',
              referenceMs: options.referenceMs,
              durationHours: durationH,
            },
          );
          startUtc = resolved.startUtc;
        }
      }
      if (startUtc) {
        config.peak = { mode: 'schedule', start_utc: startUtc, duration_h: durationH };
      }
    }
    // off_peak / peak: the regime already expresses the choice.
  }

  // ---- Advanced assumptions (only when enabled AND the field is touched)
  if (advancedEnabled) {
    if (advTouched.reliability && state.advanced.reliability) {
      config.reliability = state.advanced.reliability;
    }
    if (advTouched.cacheShare && state.advanced.cacheShareOverride != null) {
      config.cache_share_override = state.advanced.cacheShareOverride;
    }
    if (advTouched.cacheWrite && state.advanced.cacheWriteShare != null) {
      config.cache_write_share = state.advanced.cacheWriteShare;
    }
    if (advTouched.tokenMultiplier && state.advanced.tokenMultiplier != null) {
      config.token_multiplier = state.advanced.tokenMultiplier;
    }
  }

  // ---- Hosting (auto default: CFG-02 when scheduled work or power mode, else CFG-01)
  const hosting = state.hosting ?? {};
  const hostingId = hosting.touched && hosting.id
    ? hosting.id
    : mixHasScheduled || power
      ? 'CFG-02'
      : 'CFG-01';
  config.hosting_id = hostingId;
  if (hosting.ownershipOptIn === true) config.show_ownership = true;

  const electricityTouched = hosting.electricityOverrideUsd != null || hosting.wattsOverride != null;
  if (electricityTouched) {
    if (hosting.electricityOverrideUsd != null) {
      config.electricity_usd = Number(hosting.electricityOverrideUsd);
    } else if (hosting.wattsOverride != null) {
      const computed = electricityFromWatts(
        { watts: hosting.wattsOverride, rateUsdPerKwh: hosting.kwhRate },
        dataset,
      );
      if (computed != null) config.electricity_usd = computed;
    }
  }

  // ---- Supporting services
  const supporting = state.supporting ?? {};
  const supportingMode = supporting.mode ?? 'default_free_tier';
  config.supporting_mode = supportingMode;
  if (supportingMode === 'explicit') {
    config.supporting_explicit = {
      ...(supporting.volumes ?? {}),
      include_free_allowances: supporting.includeFreeAllowances !== false,
    };
  }

  // ---- Harness is never a priced input (D2): deliberately not passed.
  return config;
}

/* -------------------------------------------------------------------------- */
/* Scenario and model comparisons                                              */
/* -------------------------------------------------------------------------- */

/**
 * Compare named scenarios (each `{label, config}`) with the same calculation.
 * Every scenario is calculated independently; nothing is shared or mutated.
 */
export function compareScenarios(scenarios = [], dataset = HARNESS_COST_DATASET) {
  return scenarios.map(({ label, config }) => {
    const result = calculate(config, dataset);
    return {
      label: label ?? result.label ?? null,
      total: result.range_usd,
      model: {
        low: result.cost_usd.llm_api_low_p25,
        expected: result.cost_usd.llm_api_expected,
        high: result.cost_usd.llm_api_high_p90,
      },
      cost_usd: result.cost_usd,
      flags: result.flags,
      evidence_label: result.evidence_labels.label,
      result,
    };
  });
}

/**
 * Reprice the same workload across model routes (PRODUCT-SPEC §8.5 / E18).
 * The activity mix, hosting, supporting services and advanced assumptions are
 * held constant; hybrid routing, fallback and a subscription are dropped so
 * every row is priced on the candidate route. Non-DeepSeek routes are tagged
 * HYPOTHETICAL — this is a pricing comparison, not a benchmark.
 */
export function compareModelRoutes(baseConfig, routes = [], dataset = HARNESS_COST_DATASET) {
  const base = { ...baseConfig };
  delete base.hybrid;
  delete base.fallback;
  delete base.subscription;
  delete base.label;

  const baseResult = calculate(baseConfig, dataset);
  const mixUnits = baseResult.breakdown.map((row) => ({
    workload_id: row.workload_id,
    band: row.band,
    units_per_month: row.units_per_month,
  }));

  const rows = routes.map((route) => {
    const config = { ...base, model_ref: route };
    const result = calculate(config, dataset);
    const hypothetical = route.provider !== 'deepseek';
    const units = result.breakdown.map((row) => ({
      workload_id: row.workload_id,
      band: row.band,
      units_per_month: row.units_per_month,
    }));
    return {
      route,
      result,
      hypothetical,
      evidence_label: hypothetical ? 'HYPOTHETICAL' : 'ESTIMATE',
      same_workload: JSON.stringify(units) === JSON.stringify(mixUnits),
      total: result.range_usd,
      model_cost: {
        low: result.cost_usd.llm_api_low_p25,
        expected: result.cost_usd.llm_api_expected,
        high: result.cost_usd.llm_api_high_p90,
      },
    };
  });

  return { base: { route: baseConfig.model_ref ?? DEFAULT_MODEL, result: baseResult }, rows };
}

export { DEFAULT_ASSUMPTIONS, HARNESS_COST_META };
