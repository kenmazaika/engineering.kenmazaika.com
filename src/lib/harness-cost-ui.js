/**
 * AI Harness Cost Calculator — pure UI helpers (state, formatting, HTML strings).
 *
 * Shared by the Astro build (static HTML + noscript state) and the client bundle
 * (live re-render). No DOM, no clock, no storage, no randomness: every number is
 * produced by `harness-cost-engine.js`; this module only formats, labels and
 * assembles markup, so the static render and the live render are byte-identical
 * for the same state.
 *
 * Spec: research/PRODUCT-SPEC.md §3 (state), §5 (V2 copy), §8 (results),
 * §9.1 (FAQ/metadata), §9.4 (a11y). UI prefix is `.hc-`; nothing here touches
 * the DeepSeek tool's `.dw-` classes.
 */

import { HARNESS_COST_DATASET } from './harness-cost-data.js';
import {
  buildEngineConfig,
  calculate,
  compareModelRoutes,
  compareScenarios,
  electricityFromWatts,
  frequencyBandForUnits,
  profilePreset,
  powerEnabled,
  queueUnitsForW09,
  sprintUnits,
  unitsForFrequencyBand as unitsForFrequencyBandRaw,
  validateInputs,
} from './harness-cost-engine.js';
import { deepSeekMeta, scheduleFrom } from './harness-cost-deepseek.js';

export const UI_VERSION = '1.0.0';
export { powerEnabled };

const DATASET = HARNESS_COST_DATASET;
const PROFILE_IDS = ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer', 'power_user', 'custom'];

/* -------------------------------------------------------------------------- */
/* Copy tables (PRODUCT-SPEC §5)                                               */
/* -------------------------------------------------------------------------- */

export const HARNESS_CHOICES = Object.freeze([
  { value: 'openclaw', label: 'OpenClaw' },
  { value: 'hermes', label: 'Hermes' },
  { value: 'both', label: 'Both' },
]);

export const PROFILE_CHOICES = Object.freeze([
  {
    value: 'casual_assistant',
    label: 'Casual assistant',
    subtitle: 'A few quick questions and some light research. Mostly chat.',
  },
  {
    value: 'personal_assistant',
    label: 'Personal assistant',
    subtitle: 'Daily briefings, monitoring and memory, plus conversations and a little research.',
  },
  {
    value: 'solo_creator_researcher',
    label: 'Creator / researcher',
    subtitle: 'Research, drafting and an editorial pipeline, with a finished piece most months.',
  },
  {
    value: 'autonomous_developer',
    label: 'Autonomous developer',
    subtitle: 'Coding tasks on a board, a project or two, and an occasional long sprint.',
  },
  {
    value: 'power_user',
    label: 'Power user',
    subtitle:
      "Observed heavy use: parallel workers, multi-hour projects and long autonomous sprints. Not a recommendation — it's what I actually ran.",
  },
  {
    value: 'custom',
    label: 'Custom activities',
    subtitle: 'Start from what you have and edit every row yourself.',
  },
]);

export const INTENSITY_CHOICES = Object.freeze([
  { value: 'light', label: 'Light' },
  { value: 'typical', label: 'Typical' },
  { value: 'heavy', label: 'Heavy' },
]);

export const INTENSITY_ASSUMPTION_COPY =
  'Light assumes about half your activity frequency and Heavy about double. Scheduled jobs, hosting, subscriptions and electricity are not scaled. Rows you edit or add are left as you set them.';

/** Short phrase for the hosting deck: "Your agent runs <this>." */
export const BACKGROUND_DISPLAY = Object.freeze({
  ask: 'mostly when you ask it to',
  daily: 'daily scheduled tasks',
  frequent: 'frequent background work throughout the day',
});

/** Hosting card copy (PRODUCT-SPEC §5.8). Numbers are read from the dataset. */
export const HOSTING_COPY = Object.freeze({
  'CFG-01': {
    label: 'Existing laptop or desktop',
    subLine: 'Not always on. Stops when it sleeps.',
    group: 'primary',
  },
  'CFG-02': {
    label: 'Existing always-on computer',
    subLine: 'The measured box: 6-core desktop, 16 GB. Comfortable to 6–9 parallel workers.',
    group: 'primary',
  },
  'CFG-03': {
    label: 'New Mac mini / home server',
    subLine: 'Upfront $899, shown as ~$24.97/mo if you include hardware (36-month share).',
    group: 'primary',
  },
  'CFG-04': {
    label: 'Cloud VPS · standard',
    subLine: '2 vCPU / 4 GB RAM · electricity included.',
    group: 'primary',
  },
  'CFG-05': {
    label: 'Cloud VPS · powerful',
    subLine: '4–8 vCPU / 8–16 GB · band $36–$96 (8 vCPU/16 GB is the $96 tier) · browser comfortable.',
    group: 'primary',
  },
  'CFG-07': {
    label: 'Managed agent hosting',
    subLine: 'Vendors are unvetted; no SLA read. Low confidence.',
    group: 'primary',
  },
  'CFG-06': {
    label: 'Local GPU rig',
    subLine: '133 W · needed only for local models; doesn’t pay back at single-user spend.',
    group: 'more',
  },
  'CFG-08': {
    label: 'Rented cloud GPU',
    subLine: 'For local-model workloads; advanced.',
    group: 'more',
  },
});

export const HOSTING_ORDER_PRIMARY = Object.freeze(['CFG-01', 'CFG-02', 'CFG-03', 'CFG-04', 'CFG-05', 'CFG-07']);
export const HOSTING_ORDER_MORE = Object.freeze(['CFG-06', 'CFG-08']);

/** Footer dates and provenance shown next to the results. */
export function provenanceInfo() {
  const meta = DATASET.meta;
  return {
    bundleVersion: meta.bundleVersion,
    asOf: meta.asOf,
    asOfLabel: formatDateLabel(meta.asOf),
    pricingVerifiedAt: meta.pricingVerifiedAt,
    deepseekPricingVersion: meta.deepSeekPricingModule.pricingDatasetVersion,
    deepseekHolidaysVerifiedThrough: meta.deepSeekPricingModule.holidaysVerifiedThrough,
    deepseekSourceUrl: deepSeekMeta().pricing.sourceUrl,
    sourceCount: meta.sourceCount,
    notAffiliated: 'Not affiliated with Nous Research or OpenClaw.',
  };
}

export function formatDateLabel(isoDate) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  if (!y || !m || !d) return String(isoDate);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[m - 1]} ${d}, ${y}`;
}

/* -------------------------------------------------------------------------- */
/* Formatting (PRODUCT-SPEC §8.8)                                              */
/* -------------------------------------------------------------------------- */

/**
 * Dollar formatting, fixed by spec:
 *   < $10 → two decimals ($4.64) · $10–$999 → whole dollars ($268)
 *   ≥ $1,000 → two significant figures ($1,300) · never more than 2 decimals
 */
export function formatUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '$0.00';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1000) {
    const magnitude = Math.pow(10, Math.floor(Math.log10(a)) - 1);
    const rounded = Math.round(a / magnitude) * magnitude;
    return `${sign}$${rounded.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  if (a >= 10) return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
  return `${sign}$${a.toFixed(2)}`;
}

/** Cents always shown — used for the plan total/extra pair so it compares with the plan price. */
export function formatUsdExact(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '$0.00';
  return `$${n.toFixed(2)}`;
}

/** Ranges use an en dash with spaces: `$3.79 – $11.36`. Both sides under $100
 *  keep cents so the low end is meaningful; above that the spec's dollar rule
 *  applies (`$35 – $177`). */
export function formatUsdRange(low, high) {
  const a = Number(low);
  const b = Number(high);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return `${formatUsd(a)} – ${formatUsd(b)}`;
  if (Math.abs(a) < 100 && Math.abs(b) < 100) return `$${a.toFixed(2)} – $${b.toFixed(2)}`;
  return `${formatUsd(a)} – ${formatUsd(b)}`;
}

/**
 * Whole-dollar formatting for the primary experience (addendum redesign, A03).
 * Everywhere a visitor meets a headline, range, included row or comparison the
 * figure is a whole dollar: < $1,000 rounds to the nearest dollar with
 * thousands separators, ≥ $1,000 keeps two significant figures (the same rule
 * `formatUsd` uses). Exact cents stay inside `See the numbers`.
 */
export function formatUsdWhole(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '$0';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1000) {
    const magnitude = Math.pow(10, Math.floor(Math.log10(a)) - 1);
    const rounded = Math.round(a / magnitude) * magnitude;
    return `${sign}$${rounded.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
}

/** Both endpoints whole dollars; if they render equal, widen to floor/ceil. */
export function formatUsdRangeWhole(low, high) {
  const a = Number(low);
  const b = Number(high);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return `${formatUsdWhole(a)} – ${formatUsdWhole(b)}`;
  let lowText = formatUsdWhole(a);
  let highText = formatUsdWhole(b);
  if (lowText === highText) {
    lowText = formatUsdWhole(Math.floor(a));
    highText = formatUsdWhole(Math.ceil(b));
  }
  return `${lowText} – ${highText}`;
}

/**
 * Allocate a rounded total across parts by largest remainder (ties in fixed
 * order) so the displayed whole-dollar rows always sum to the displayed total.
 * Returns integers in the same order as `parts`.
 */
export function wholeDollarParts(parts, total) {
  const values = (Array.isArray(parts) ? parts : []).map((p) => {
    const n = Number(p);
    return Number.isFinite(n) && n > 0 ? n : 0;
  });
  const target = Number.isFinite(Number(total)) ? Math.max(0, Math.round(Number(total))) : Math.round(values.reduce((s, v) => s + v, 0));
  const floors = values.map((v) => Math.floor(v));
  let remainder = target - floors.reduce((s, v) => s + v, 0);
  const order = values
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => (b.frac - a.frac) || (a.i - b.i));
  let cursor = 0;
  let guard = 0;
  while (remainder > 0 && order.length > 0 && guard < 1000) {
    floors[order[cursor % order.length].i] += 1;
    remainder -= 1;
    cursor += 1;
    guard += 1;
  }
  while (remainder < 0) {
    // Never go below zero: take one back from the largest positive row.
    let largest = -1;
    for (let i = 0; i < floors.length; i += 1) {
      if (floors[i] > 0 && (largest === -1 || floors[i] > floors[largest])) largest = i;
    }
    if (largest === -1) break;
    floors[largest] -= 1;
    remainder += 1;
  }
  return floors;
}

/** Percentages are whole numbers; below 1% (but above 0) print `<1%`. */
export function formatPct(fraction) {
  const n = Number(fraction);
  if (!Number.isFinite(n) || n <= 0) return '0%';
  if (n < 0.01) return '<1%';
  return `${Math.round(n * 100)}%`;
}

/** Plain unit counts: 25 → "25", 4.3 → "4.3", 129.9 → "129.9". */
export function formatUnits(units) {
  const n = Number(units);
  if (!Number.isFinite(n)) return '0';
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 10) / 10);
}

/* -------------------------------------------------------------------------- */
/* Frequency + activity helpers                                                */
/* -------------------------------------------------------------------------- */

export function frequencyBandLabel(key) {
  if (key === 'custom') return 'Custom…';
  const band = DATASET.frequencyBands.find((b) => b.key === key);
  return band ? band.label : 'Custom…';
}

export function bandForUnits(units) {
  return frequencyBandForUnits(units, DATASET);
}

/** Units per month for a frequency band key (null for unknown). */
export function unitsForFrequencyBand(key) {
  return unitsForFrequencyBandRaw(key, DATASET);
}

/**
 * Frequency phrase used in the breakdown sub-line and the usage summary.
 * `units: 2` → "2 a month" (custom), 25 → "Most days", 4.3 → "About once a week".
 */
export function frequencyPhrase(units) {
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return 'Never';
  const key = bandForUnits(n);
  if (key === 'custom' || key == null) return `${formatUnits(n)} a month`;
  return frequencyBandLabel(key);
}

/** Helper line under a frequency select: `≈ 25 a month · about 1 a day`. */
export function describeUnitsCount(units) {
  const n = Number(units);
  if (!Number.isFinite(n) || n <= 0) return '0 a month';
  const perDay = n / 30;
  if (perDay >= 0.5) {
    return `≈ ${formatUnits(n)} a month · about ${Math.max(1, Math.round(perDay))} a day`;
  }
  const perWeek = n / 4.33;
  if (perWeek >= 1) {
    return `≈ ${formatUnits(n)} a month · about ${formatUnits(Math.round(perWeek * 10) / 10)} a week`;
  }
  return `≈ ${formatUnits(n)} a month`;
}

/** Short activity name for the usage sentence ("Quick questions", "Morning briefings"). */
export function activityLabel(row) {
  if (row?.label) return row.label;
  const anchor = activityAnchorFor(row?.workload_id, row?.band);
  return anchor?.editorLabel ?? row?.workload_id ?? 'Activity';
}

export function activityDescription(row) {
  const anchor = activityAnchorFor(row?.workload_id, row?.band);
  return anchor?.description ?? '';
}

export function activityAnchorFor(workloadId, band = null) {
  const key = band ? `${workloadId}::${band}` : workloadId;
  return DATASET.activities[key] ?? DATASET.activities[workloadId] ?? null;
}

/* -------------------------------------------------------------------------- */
/* State: defaults, normalisation, URL codec                                   */
/* -------------------------------------------------------------------------- */

export function defaultRoute() {
  const route = DATASET.curatedRoutes.find((r) => r.routeKey === 'deepseek-flash') ?? DATASET.curatedRoutes[0];
  return {
    provider: route.provider,
    model: route.model,
    regime: route.regime,
    routeKey: route.routeKey,
  };
}

export const POWER_WINDOWS = Object.freeze(['off_peak', 'mixed_uniform', 'peak', 'schedule']);
export const SUPPORTING_MODES = Object.freeze(['default_free_tier', 'list_price', 'explicit', 'none']);
export const SUPPORTING_VOLUME_KEYS = Object.freeze([
  'search_calls',
  'extract_calls',
  'images',
  'browser_hours',
  'embedding_tokens',
]);

/** Worker bucket the profile presets imply (PRODUCT-SPEC §6.4.3). */
export function profileDefaultWorkers(profileId) {
  if (profileId === 'power_user') return '5_9';
  if (profileId === 'autonomous_developer') return '3_4';
  return '1_2';
}

/** Fully-shaped power block with every V3 field present and typed. */
export function defaultPower() {
  return {
    explicit: false,
    priceWindow: 'off_peak',
    touched: { queue: false, projects: false, sprint: false, workers: false, model: false, window: false },
    queue: { hoursBucket: null, hours: null, daysPerWeek: 5, fill: 'usually' },
    projects: { frequency: null },
    sprint: {
      kind: 'coding_engineering',
      size: 'sprint',
      durationKey: '24_48',
      durationHours: 36,
      frequency: null,
      frequencyKey: null,
    },
    workers: null,
    autonomousModel: null,
    schedule: { weekday: 4, time: '12:00', timeZone: 'America/Los_Angeles', durationHours: 26 },
  };
}

export function defaultAdvanced() {
  return {
    enabled: false,
    touched: {
      reliability: false,
      cacheShare: false,
      cacheWrite: false,
      tokenMultiplier: false,
      electricity: false,
      ownership: false,
      supporting: false,
    },
    reliability: 'off',
    cacheShareOverride: null,
    cacheWriteShare: 0,
    tokenMultiplier: 1,
  };
}

export function defaultState(overrides = {}) {
  const base = {
    v: 1,
    harness: 'both',
    profile: 'personal_assistant',
    intensity: 'typical',
    background: null,
    activities: [],
    route: defaultRoute(),
    subscription: { enabled: false, planId: null, alreadyPaid: true, fallbackShare: 0, fallbackModel: null },
    hosting: {
      id: 'CFG-02',
      touched: false,
      ownershipOptIn: false,
      electricityOverrideUsd: null,
      wattsOverride: null,
      kwhRate: DATASET.hosting.electricity.rateUsdPerKwh,
    },
    supporting: {
      mode: 'default_free_tier',
      volumes: null,
      includeFreeAllowances: true,
    },
    power: defaultPower(),
    advanced: defaultAdvanced(),
    view: { scenario: 'typical' },
    notices: [],
  };
  return normalizeState({ ...base, ...overrides });
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}


export function routeByKey(routeKey) {
  return DATASET.curatedRoutes.find((r) => r.routeKey === routeKey) ?? null;
}

/**
 * Ken's real-world setup for the "Try my setup" action: the observed
 * power-user workload, DeepSeek V4.1 Flash at off-peak assumptions, ChatGPT
 * Plus, and the existing always-on computer. Built from the same dataset and
 * defaults as every other scenario, never hard-coded estimates.
 */
export function mySetupState() {
  const route = routeByKey('deepseek-flash');
  let state = defaultState({
    profile: 'power_user',
    route: route
      ? { provider: route.provider, model: route.model, regime: route.regime, routeKey: route.routeKey }
      : undefined,
  });
  state.hosting = { ...state.hosting, id: 'CFG-02', touched: true };
  state.subscription = {
    ...state.subscription,
    enabled: true,
    planId: 'openai-plus-plan',
    alreadyPaid: true,
    fallbackShare: 0,
    fallbackModel: null,
  };
  state.power = {
    ...state.power,
    priceWindow: 'off_peak',
    touched: { ...state.power.touched, window: true },
  };
  return normalizeState(state);
}

/** Keep the DeepSeek model chip and the pricing window describing one answer. */
function syncDeepSeekWindowAndRoute(state) {
  if (state.route?.provider !== 'deepseek' || state.route?.model !== 'deepseek-flash') return state;
  // The window only prices when power is on; otherwise hidden V3 parameters
  // stay inert (matching the ordinary-mode contract).
  if (!powerEnabled(state)) return state;
  const win = state.power?.priceWindow ?? 'off_peak';
  const key = win === 'peak' ? 'deepseek-flash-peak' : 'deepseek-flash';
  const curated = routeByKey(key);
  if (!curated) return state;
  state.route = { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
  return state;
}

export function profileById(profileId) {
  return DATASET.profiles.find((p) => p.profileId === profileId) ?? null;
}

export function planById(planId) {
  return DATASET.plans.find((p) => p.planId === planId) ?? null;
}

export function hostingRow(cfgId) {
  return DATASET.hosting.rows.find((h) => h.id === cfgId) ?? null;
}

export function defaultBackgroundFor(profileId) {
  return DATASET.background.defaultByProfile[profileId] ?? 'ask';
}

/** Preset rows for a profile (cloned), or [] for custom. */
export function presetRows(profileId) {
  if (profileId === 'custom') return [];
  const rows = profilePreset(profileId, DATASET);
  return rows ? rows.map((r) => ({ ...r })) : [];
}

/**
 * Coerce an arbitrary object into a valid state: unknown keys dropped, invalid
 * enum values reset to defaults. `notices` collects one-line explanations.
 */
export function normalizeState(raw = {}) {
  const notices = Array.isArray(raw.notices) ? [...raw.notices] : [];
  const state = {
    v: 1,
    harness: HARNESS_CHOICES.some((h) => h.value === raw.harness) ? raw.harness : 'both',
    profile: PROFILE_IDS.includes(raw.profile) ? raw.profile : 'personal_assistant',
    intensity: INTENSITY_CHOICES.some((i) => i.value === raw.intensity) ? raw.intensity : 'typical',
    background: raw.background && DATASET.background.levels[raw.background] ? raw.background : null,
    activities: Array.isArray(raw.activities) ? raw.activities.filter(isValidRowShape).map(cleanRow) : [],
    route: normalizeRoute(raw.route),
    subscription: normalizeSubscription(raw.subscription),
    hosting: normalizeHosting(raw.hosting),
    supporting: normalizeSupporting(raw.supporting),
    power: normalizePower(raw.power),
    advanced: normalizeAdvanced(raw.advanced),
    view: { scenario: raw.view?.scenario === 'busy' ? 'busy' : 'typical' },
    notices,
  };
  return state;
}

function isValidRowShape(row) {
  return row && typeof row === 'object' && typeof row.workload_id === 'string';
}

function cleanRow(row) {
  const band = row.band ?? null;
  const anchor = activityAnchorFor(row.workload_id, band);
  const units = Number(row.units_per_month);
  return {
    workload_id: row.workload_id,
    band,
    label: row.label ?? anchor?.editorLabel ?? row.workload_id,
    unit: row.unit ?? anchor?.unit ?? null,
    units_per_month: Number.isFinite(units) && units >= 0 ? units : 0,
    cost_mean: row.cost_mean ?? anchor?.costMean ?? null,
    cost_p25: row.cost_p25 ?? anchor?.costP25 ?? null,
    cost_p90: row.cost_p90 ?? anchor?.costP90 ?? null,
    tokens_median: row.tokens_median ?? anchor?.tokensMedian ?? null,
    source: row.source ?? 'preset',
    edited: row.edited === true,
  };
}

function normalizeRoute(route) {
  const key = typeof route?.routeKey === 'string' ? route.routeKey : null;
  const curated = key ? routeByKey(key) : null;
  if (curated) {
    return { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
  }
  // Accept a raw {provider, model, regime} that exists in the price rows.
  const provider = typeof route?.provider === 'string' ? route.provider : null;
  const model = typeof route?.model === 'string' ? route.model : null;
  const regime = typeof route?.regime === 'string' ? route.regime : null;
  if (provider && model && regime) {
    const exists = DATASET.priceRows.some((r) => r.provider === provider && r.model === model && r.regime === regime);
    if (exists) {
      const match = DATASET.curatedRoutes.find((r) => r.provider === provider && r.model === model && r.regime === regime);
      return { provider, model, regime, routeKey: match?.routeKey ?? null };
    }
  }
  return defaultRoute();
}

function normalizeSubscription(sub) {
  const planId = typeof sub?.planId === 'string' && planById(sub.planId) ? sub.planId : null;
  const fallbackShare = Number(sub?.fallbackShare);
  return {
    enabled: sub?.enabled === true && planId != null,
    planId,
    alreadyPaid: sub?.alreadyPaid !== false,
    fallbackShare: Number.isFinite(fallbackShare) && fallbackShare >= 0 && fallbackShare <= 1 ? fallbackShare : 0,
    fallbackModel: normalizeRouteObject(sub?.fallbackModel),
  };
}

/** Accept a curated route key or a priced {provider, model, regime}; null otherwise. */
function normalizeRouteObject(route) {
  if (!route || typeof route !== 'object') return null;
  if (typeof route.routeKey === 'string') {
    const curated = routeByKey(route.routeKey);
    if (curated) {
      return { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
    }
  }
  const provider = typeof route.provider === 'string' ? route.provider : null;
  const model = typeof route.model === 'string' ? route.model : null;
  const regime = typeof route.regime === 'string' ? route.regime : null;
  if (provider && model && regime) {
    const exists = DATASET.priceRows.some((r) => r.provider === provider && r.model === model && r.regime === regime);
    if (exists) {
      const match = DATASET.curatedRoutes.find((r) => r.provider === provider && r.model === model && r.regime === regime);
      return { provider, model, regime, routeKey: match?.routeKey ?? null };
    }
  }
  return null;
}

function normalizeSupporting(supporting) {
  const mode = SUPPORTING_MODES.includes(supporting?.mode) ? supporting.mode : 'default_free_tier';
  let volumes = null;
  if (supporting?.volumes && typeof supporting.volumes === 'object') {
    volumes = {};
    for (const key of SUPPORTING_VOLUME_KEYS) {
      const value = Number(supporting.volumes[key]);
      volumes[key] = Number.isFinite(value) && value >= 0 ? value : 0;
    }
  }
  return {
    mode,
    volumes,
    includeFreeAllowances: supporting?.includeFreeAllowances !== false,
  };
}

function normalizeHosting(hosting) {
  const id = hostingRow(hosting?.id) ? hosting.id : 'CFG-02';
  const kwhRate = Number(hosting?.kwhRate);
  const elec = hosting?.electricityOverrideUsd;
  const watts = hosting?.wattsOverride;
  return {
    id,
    touched: hosting?.touched === true,
    ownershipOptIn: hosting?.ownershipOptIn === true,
    electricityOverrideUsd:
      elec != null && Number.isFinite(Number(elec)) && Number(elec) >= 0 ? Number(elec) : null,
    wattsOverride: watts != null && Number.isFinite(Number(watts)) && Number(watts) >= 0 ? Number(watts) : null,
    kwhRate: Number.isFinite(kwhRate) && kwhRate > 0 ? kwhRate : DATASET.hosting.electricity.rateUsdPerKwh,
  };
}

function normalizePower(power) {
  const base = defaultPower();
  const src = power && typeof power === 'object' ? power : {};
  const bucketKeys = new Set(DATASET.queuePresets.buckets.map((b) => b.key));
  const sprintKinds = new Set(DATASET.sprintOptions.kinds.map((k) => k.key));
  const sprintSizes = new Set(DATASET.sprintOptions.sizes.map((s) => s.key));
  const durationKeys = new Set(DATASET.sprintOptions.durationsHours.map((d) => d.key));
  const workerKeys = new Set(DATASET.workerBuckets.map((w) => w.key));

  const q = src.queue && typeof src.queue === 'object' ? src.queue : {};
  const days = Number(q.daysPerWeek);
  const hours = q.hours == null ? null : Number(q.hours);
  const queue = {
    hoursBucket: bucketKeys.has(q.hoursBucket) ? q.hoursBucket : null,
    hours: hours != null && Number.isFinite(hours) && hours > 0 && hours <= 24 ? hours : null,
    daysPerWeek: Number.isFinite(days) && days >= 1 && days <= 7 ? Math.round(days) : base.queue.daysPerWeek,
    fill: DATASET.queuePresets.fills[q.fill] ? q.fill : base.queue.fill,
  };

  const proj = src.projects && typeof src.projects === 'object' ? src.projects : {};
  const projFreq = proj.frequency == null || proj.frequency === '' ? null : Number(proj.frequency);
  const projects = {
    frequency: projFreq != null && Number.isFinite(projFreq) && projFreq >= 0 && projFreq <= 200 ? projFreq : null,
  };

  const sp = src.sprint && typeof src.sprint === 'object' ? src.sprint : {};
  const durKey = durationKeys.has(sp.durationKey) ? sp.durationKey : base.sprint.durationKey;
  const durRow = DATASET.sprintOptions.durationsHours.find((d) => d.key === durKey);
  const durHoursRaw = Number(sp.durationHours);
  const durationHours =
    durKey === 'custom'
      ? Number.isFinite(durHoursRaw) && durHoursRaw >= 1 && durHoursRaw <= 336
        ? Math.round(durHoursRaw * 10) / 10
        : base.sprint.durationHours
      : durRow?.hours ?? base.sprint.durationHours;
  const freq = sp.frequency == null || sp.frequency === '' ? null : Number(sp.frequency);
  const freqKeyRow = DATASET.sprintOptions.frequencies.find((f) => f.key === sp.frequencyKey);
  const sprint = {
    kind: sprintKinds.has(sp.kind) ? sp.kind : base.sprint.kind,
    size: sprintSizes.has(sp.size) ? sp.size : base.sprint.size,
    durationKey: durKey,
    durationHours,
    frequencyKey: freqKeyRow ? freqKeyRow.key : sp.frequencyKey === 'custom' ? 'custom' : null,
    frequency:
      freq != null && Number.isFinite(freq) && freq >= 0 && freq <= 100
        ? freq
        : freqKeyRow
          ? freqKeyRow.unitsPerMonth
          : null,
  };

  const sch = src.schedule && typeof src.schedule === 'object' ? src.schedule : {};
  const weekday = Number(sch.weekday);
  const schDur = Number(sch.durationHours);
  const schedule = {
    weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : base.schedule.weekday,
    time: /^\d{1,2}:\d{2}$/.test(String(sch.time ?? '')) ? String(sch.time) : base.schedule.time,
    timeZone: typeof sch.timeZone === 'string' && sch.timeZone.length > 0 ? sch.timeZone : base.schedule.timeZone,
    durationHours: Number.isFinite(schDur) && schDur >= 1 && schDur <= 336 ? schDur : base.schedule.durationHours,
  };

  const touched = { ...base.touched };
  for (const key of Object.keys(base.touched)) {
    touched[key] = src.touched?.[key] === true;
  }

  return {
    explicit: src.explicit === true,
    priceWindow: POWER_WINDOWS.includes(src.priceWindow) ? src.priceWindow : 'off_peak',
    touched,
    queue,
    projects,
    sprint,
    workers: workerKeys.has(src.workers) ? src.workers : null,
    autonomousModel: normalizeRouteObject(src.autonomousModel),
    schedule,
  };
}

function normalizeAdvanced(advanced) {
  const base = defaultAdvanced();
  const src = advanced && typeof advanced === 'object' ? advanced : {};
  const touched = { ...base.touched };
  for (const key of Object.keys(base.touched)) {
    touched[key] = src.touched?.[key] === true;
  }
  const cache = Number(src.cacheShareOverride);
  const cacheWrite = Number(src.cacheWriteShare);
  const mult = Number(src.tokenMultiplier);
  return {
    enabled: src.enabled === true,
    touched,
    reliability: ['off', 'engineering_15'].includes(src.reliability) ? src.reliability : 'off',
    cacheShareOverride:
      src.cacheShareOverride != null && Number.isFinite(cache) && cache >= 0.9 && cache <= 0.99
        ? Math.round(cache * 1000) / 1000
        : null,
    cacheWriteShare: Number.isFinite(cacheWrite) && cacheWrite >= 0 && cacheWrite <= 1 ? cacheWrite : 0,
    tokenMultiplier: Number.isFinite(mult) && mult >= 0.5 && mult <= 2 ? Math.round(mult * 100) / 100 : 1,
  };
}

/* ---- URL codec (PRODUCT-SPEC §3 rule 7; V2 subset + pw placeholder) -------- */

/**
 * Build the readable query string for a state. Defaults are omitted; order is
 * fixed so two equal states encode identically.
 */
export function encodeState(input) {
  const state = normalizeState(input);
  const params = new URLSearchParams();
  const defaults = defaultState();
  if (state.harness !== defaults.harness) params.set('h', state.harness);
  if (state.profile !== defaults.profile) params.set('p', state.profile);
  if (state.intensity !== defaults.intensity) params.set('i', state.intensity);
  const bg = effectiveBackground(state);
  if (bg !== defaultBackgroundFor(state.profile) || state.background) params.set('b', bg);
  const effective = effectiveActivities(state);
  const baseline = effectiveActivities({ ...state, activities: [] });
  const sameShape = effective.length === baseline.length;
  // Occurrence-aware tokens: a profile such as power_user has two W02 rows
  // (medium and extended conversations) with the same workload_id + band, so
  // the second one encodes as `W02~2:<units>` to keep edits addressable.
  const occSeen = new Map();
  const overrides = [];
  effective.forEach((row, i) => {
    const ocKey = `${row.workload_id}|${row.band ?? ''}`;
    const occ = occSeen.get(ocKey) ?? 0;
    occSeen.set(ocKey, occ + 1);
    const base = sameShape ? baseline[i] : baseline.find((p) => p.workload_id === row.workload_id && (p.band ?? null) === (row.band ?? null));
    const changed = !base || base.workload_id !== row.workload_id || (base.band ?? null) !== (row.band ?? null) || Number(base.units_per_month) !== Number(row.units_per_month);
    if (!changed) return;
    const suffix = row.band === 'extended' ? 'e' : row.band === 'medium' ? 'm' : '';
    const occPart = occ > 0 ? `~${occ + 1}` : '';
    overrides.push(`${row.workload_id}${suffix}${occPart}:${Number(row.units_per_month)}`);
  });
  if (overrides.length) params.set('w', overrides.join(','));
  if (state.route.routeKey && state.route.routeKey !== defaults.route.routeKey) {
    params.set('m', state.route.routeKey);
  } else if (!state.route.routeKey) {
    params.set('m', `${state.route.provider}/${state.route.model}/${state.route.regime}`);
  }
  if (state.subscription.enabled && state.subscription.planId) {
    params.set('s', '1');
    params.set('plan', state.subscription.planId);
    if (!state.subscription.alreadyPaid) params.set('paid', '0');
  }
  const hostingId = resolvedHostingId(state);
  if (hostingId !== resolvedHostingId(defaults)) params.set('hst', hostingId);
  if (state.hosting.ownershipOptIn) params.set('own', '1');
  if (state.power?.explicit === true) params.set('pw', '1');
  if (state.power?.explicit === true || powerEnabled(state) || state.power?.priceWindow !== 'off_peak') {
    const p = state.power;
    const queue = p.queue ?? {};
    if (queue.hoursBucket != null || queue.hours != null || queue.daysPerWeek !== 5 || queue.fill !== 'usually') {
      const h = queue.hoursBucket != null ? queue.hoursBucket : queue.hours != null ? `x${queue.hours}` : '0';
      const f = queue.fill === 'sometimes' ? '0.5' : '1';
      params.set('q', `h${h}.d${queue.daysPerWeek ?? 5}.f${f}`);
    }
    if (p.projects?.frequency != null) params.set('pr', String(p.projects.frequency));
    const sp = p.sprint ?? {};
    if (sp.frequency != null || sp.frequencyKey != null) {
      params.set('sp', `${sp.kind}.${sp.size}.${sp.durationHours}.${sp.frequency ?? 0}`);
    }
    if (p.workers) params.set('wk', p.workers);
    if (p.autonomousModel?.routeKey) params.set('am', p.autonomousModel.routeKey);
  }
  if (state.power?.priceWindow === 'schedule') {
    const s = state.power.schedule ?? {};
    params.set('sd', `${s.weekday}.${s.time}.${s.timeZone}.${s.durationHours}`);
  } else if (state.power?.priceWindow && state.power.priceWindow !== 'off_peak') {
    params.set('win', state.power.priceWindow);
  }
  if (state.advanced?.enabled === true) {
    const adv = state.advanced;
    const parts = ['on'];
    if (adv.touched?.reliability && adv.reliability !== 'off') parts.push(`rel=${adv.reliability === 'engineering_15' ? '1' : '0'}`);
    if (adv.touched?.cacheShare && adv.cacheShareOverride != null) parts.push(`cache=${adv.cacheShareOverride}`);
    if (adv.touched?.cacheWrite && Number(adv.cacheWriteShare) > 0) parts.push(`cw=${adv.cacheWriteShare}`);
    if (adv.touched?.tokenMultiplier && Number(adv.tokenMultiplier) !== 1) parts.push(`k=${adv.tokenMultiplier}`);
    if (adv.touched?.electricity) {
      if (state.hosting.wattsOverride != null) parts.push(`w=${state.hosting.wattsOverride}`);
      if (state.hosting.electricityOverrideUsd != null) parts.push(`elec=${state.hosting.electricityOverrideUsd}`);
    }
    if (adv.touched?.supporting) {
      parts.push(`sup=${state.supporting.mode}`);
      if (state.supporting.mode === 'explicit' && state.supporting.volumes) {
        for (const key of SUPPORTING_VOLUME_KEYS) {
          if (Number(state.supporting.volumes[key]) > 0) parts.push(`${key}=${state.supporting.volumes[key]}`);
        }
        if (state.supporting.includeFreeAllowances === false) parts.push('allow=0');
      }
    }
    params.set('adv', parts.join(','));
  }
  if (Number(state.subscription?.fallbackShare) > 0) params.set('fb', String(state.subscription.fallbackShare));
  if (state.subscription?.fallbackModel?.routeKey) params.set('fbm', state.subscription.fallbackModel.routeKey);
  if (state.view.scenario === 'busy') params.set('mode', 'busy');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Parse a query string into a state. Unknown keys and out-of-range values are
 * dropped with a one-line notice; a prohibited or unknown route falls back to
 * the default route with a refusal notice — never an error page.
 */
export function decodeState(search) {
  const params = new URLSearchParams(search || '');
  const state = defaultState();
  const notices = [];
  const known = new Set([
    'v', 'h', 'p', 'i', 'b', 'w', 'm', 's', 'plan', 'paid', 'hst', 'own', 'pw', 'win', 'mode', 'acc',
    'q', 'pr', 'sp', 'wk', 'am', 'sd', 'adv', 'fb', 'fbm',
  ]);
  for (const key of params.keys()) {
    if (!known.has(key)) notices.push('We ignored a link setting we don’t recognise.');
  }

  const harness = params.get('h');
  if (harness) {
    if (HARNESS_CHOICES.some((h) => h.value === harness)) state.harness = harness;
    else notices.push('Unknown harness in the link — showing Both.');
  }

  const profile = params.get('p');
  if (profile) {
    if (PROFILE_IDS.includes(profile)) state.profile = profile;
    else notices.push('Unknown usage profile in the link — showing Personal assistant.');
  }

  const intensity = params.get('i');
  if (intensity) {
    if (INTENSITY_CHOICES.some((i) => i.value === intensity)) state.intensity = intensity;
    else notices.push('Unknown usage intensity in the link — showing Typical.');
  }

  const bg = params.get('b');
  if (bg) {
    if (DATASET.background.levels[bg]) state.background = bg;
    else notices.push('Unknown background-work setting in the link.');
  }

  // Profile changes replace preset rows, so build them before applying `w`.
  state.activities = presetRows(state.profile).map((row) => ({ ...row }));

  const w = params.get('w');
  if (w) {
    const rows = state.activities;
    for (const token of w.split(',')) {
      const [idPart, unitsPart] = token.split(':');
      if (!idPart || unitsPart == null) continue;
      let band = null;
      let id = idPart;
      // Optional occurrence suffix (`W02~2:10`) addresses the second row for a
      // workload+band a profile repeats (power_user has two W02 rows).
      let occurrence = 1;
      const occMatch = /^(.*)~(\d+)$/.exec(id);
      if (occMatch) {
        id = occMatch[1];
        occurrence = Number(occMatch[2]);
      }
      const last = id.slice(-1);
      if (id.startsWith('W') && ['e', 'm'].includes(last) && /^W\d+$/.test(id.slice(0, -1))) {
        id = id.slice(0, -1);
        band = last === 'e' ? 'extended' : 'medium';
      }
      const anchor = activityAnchorFor(id, band);
      if (!anchor || id === 'W12' || id === 'W13') {
        notices.push('A link activity we don’t price was ignored.');
        continue;
      }
      const units = Number(unitsPart);
      if (!Number.isFinite(units) || units < 0 || units > 10000) {
        notices.push('A link frequency outside 0–10,000 was ignored.');
        continue;
      }
      const matches = rows.filter((r) => r.workload_id === id && (r.band ?? null) === band);
      const existing = occurrence >= 1 && occurrence <= matches.length ? matches[occurrence - 1] : null;
      if (existing) {
        existing.units_per_month = units;
        existing.source = 'edit';
        existing.edited = true;
      } else if (occurrence === matches.length + 1) {
        rows.push({
          workload_id: id,
          band,
          label: anchor.editorLabel,
          unit: anchor.unit ?? null,
          units_per_month: units,
          cost_mean: anchor.costMean ?? null,
          cost_p25: anchor.costP25 ?? null,
          cost_p90: anchor.costP90 ?? null,
          tokens_median: anchor.tokensMedian ?? null,
          source: 'edit',
          edited: true,
        });
      } else {
        notices.push('A link activity row could not be matched to your list and was ignored.');
      }
    }
  }

  const m = params.get('m');
  if (m) {
    const curated = routeByKey(m);
    if (curated) {
      state.route = { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
      // A DeepSeek chip implies its pricing window. An explicit `win=` below
      // wins over the implied one; the final sync keeps the chip and result aligned.
      if (curated.provider === 'deepseek' && curated.model === 'deepseek-flash' && (curated.regime === 'peak' || curated.regime === 'off_peak')) {
        state.power.priceWindow = curated.regime === 'peak' ? 'peak' : 'off_peak';
      }
    } else if (m.includes('/')) {
      const [provider, ...rest] = m.split('/');
      const regime = rest.pop();
      const model = rest.join('/');
      const exists = DATASET.priceRows.some((r) => r.provider === provider && r.model === model && r.regime === regime);
      if (exists) {
        state.route = normalizeRoute({ provider, model, regime });
      } else {
        notices.push('That route isn’t priced here — showing DeepSeek V4.1 Flash (off-peak).');
      }
    } else if (/prohibited|proxy/i.test(m)) {
      notices.push('That route isn’t supported by the provider and is against its terms, so we don’t price it. Use the API key route.');
    } else {
      notices.push('We don’t have a price for that route, so we didn’t estimate it.');
    }
  }

  if (params.get('s') === '1') {
    const planId = params.get('plan');
    const plan = planId ? planById(planId) : null;
    if (plan && plan.monthlyPriceUsd != null) {
      state.subscription.enabled = true;
      state.subscription.planId = plan.planId;
      state.subscription.alreadyPaid = params.get('paid') !== '0';
    } else if (planId || planId === '') {
      notices.push('That subscription plan isn’t priced here — showing no subscription.');
    }
  } else if (params.get('plan')) {
    notices.push('A plan was in the link without the subscription switch; it was ignored.');
  }

  const hst = params.get('hst');
  if (hst) {
    if (hostingRow(hst)) {
      state.hosting.id = hst;
      state.hosting.touched = true;
    } else {
      notices.push('Unknown hosting option in the link — using the default for this setup.');
    }
  }
  if (params.get('own') === '1') state.hosting.ownershipOptIn = true;

  if (params.get('pw') === '1') state.power.explicit = true;
  const win = params.get('win');
  if (win) {
    if (['off_peak', 'mixed_uniform', 'peak'].includes(win)) {
      state.power.priceWindow = win;
      state.power.touched.window = true;
    } else if (win === 'schedule') {
      state.power.priceWindow = 'schedule';
      state.power.touched.window = true;
    } else {
      notices.push('Unknown pricing window in the link — showing off-peak.');
    }
  }

  // ---- V3 power-user fields (stored even when power mode is off; the engine
  // config ignores them until power mode is on — D5).
  const qParam = params.get('q');
  if (qParam) {
    const m = /^h([^.]+)\.d(\d+)\.f([\d.]+)$/.exec(qParam);
    if (m) {
      const hToken = m[1];
      if (/^x[\d.]+$/.test(hToken)) {
        state.power.queue.hours = Number(hToken.slice(1));
        state.power.queue.hoursBucket = null;
      } else if (hToken !== '0') {
        state.power.queue.hoursBucket = hToken;
        state.power.queue.hours = null;
      }
      state.power.queue.daysPerWeek = Number(m[2]);
      state.power.queue.fill = Number(m[3]) < 1 ? 'sometimes' : 'usually';
      state.power.touched.queue = true;
    } else {
      notices.push('A queue setting in the link could not be read and was ignored.');
    }
  }
  const prParam = params.get('pr');
  if (prParam != null && prParam !== '') {
    const n = Number(prParam);
    if (Number.isFinite(n) && n >= 0 && n <= 200) {
      state.power.projects.frequency = n;
      state.power.touched.projects = true;
    } else {
      notices.push('A project-frequency setting in the link was out of range and was ignored.');
    }
  }
  const spParam = params.get('sp');
  if (spParam) {
    const parts = spParam.split('.');
    if (parts.length >= 4) {
      const [kind, size, durRaw] = parts;
      // Frequency is the remainder so a decimal like 1.3 survives the split.
      const freq = Number(parts.slice(3).join('.'));
      const dur = Number(durRaw);
      if (DATASET.sprintOptions.kinds.some((k) => k.key === kind) && DATASET.sprintOptions.sizes.some((s) => s.key === size) && Number.isFinite(dur) && dur >= 1 && dur <= 336 && Number.isFinite(freq) && freq >= 0 && freq <= 100) {
        state.power.sprint.kind = kind;
        state.power.sprint.size = size;
        state.power.sprint.durationHours = dur;
        state.power.sprint.durationKey = 'custom';
        state.power.sprint.frequency = freq;
        state.power.sprint.frequencyKey = 'custom';
        state.power.touched.sprint = true;
      } else {
        notices.push('A sprint setting in the link was out of range and was ignored.');
      }
    } else {
      notices.push('A sprint setting in the link could not be read and was ignored.');
    }
  }
  const wk = params.get('wk');
  if (wk) {
    if (DATASET.workerBuckets.some((w) => w.key === wk)) {
      state.power.workers = wk;
      state.power.touched.workers = true;
    } else {
      notices.push('Unknown worker count in the link — using the profile default.');
    }
  }
  const am = params.get('am');
  if (am) {
    const curated = routeByKey(am);
    if (curated) {
      state.power.autonomousModel = { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
      state.power.touched.model = true;
    } else {
      notices.push('Unknown autonomous-work model in the link — using your main route.');
    }
  }
  const sd = params.get('sd');
  if (sd) {
    const parts = sd.split('.');
    // `${weekday}.${time}.${timeZone}.${durationHours}` — a time zone may contain dots in theory, never in practice.
    if (parts.length >= 4) {
      const weekday = Number(parts[0]);
      const time = parts[1];
      const durationHours = Number(parts[parts.length - 1]);
      const timeZone = parts.slice(2, -1).join('.');
      if (Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 && /^\d{1,2}:\d{2}$/.test(time) && timeZone && Number.isFinite(durationHours) && durationHours >= 1 && durationHours <= 336) {
        state.power.schedule = { weekday, time, timeZone, durationHours };
        state.power.priceWindow = 'schedule';
        state.power.touched.window = true;
      } else {
        notices.push('A custom schedule in the link was invalid and was ignored.');
      }
    } else {
      notices.push('A custom schedule in the link could not be read and was ignored.');
    }
  }
  const fb = params.get('fb');
  if (fb != null && fb !== '') {
    const n = Number(fb);
    if (Number.isFinite(n) && n >= 0 && n <= 1) {
      state.subscription.fallbackShare = n;
    } else {
      notices.push('A fallback share in the link was out of range and was ignored.');
    }
  }
  const fbm = params.get('fbm');
  if (fbm) {
    const curated = routeByKey(fbm);
    if (curated) {
      state.subscription.fallbackModel = { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
    } else {
      notices.push('Unknown fallback model in the link — using the plan provider’s default.');
    }
  }
  const advParam = params.get('adv');
  if (advParam) {
    const parts = advParam.split(',');
    if (parts.includes('on')) {
      state.advanced.enabled = true;
      for (const token of parts) {
        const [k, v] = token.split('=');
        if (k === 'rel') {
          state.advanced.reliability = v === '1' || v === 'engineering_15' ? 'engineering_15' : 'off';
          state.advanced.touched.reliability = true;
        } else if (k === 'cache') {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0.9 && n <= 0.99) {
            state.advanced.cacheShareOverride = n;
            state.advanced.touched.cacheShare = true;
          } else notices.push('A cache-hit rate in the link was out of range and was ignored.');
        } else if (k === 'cw') {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0 && n <= 1) {
            state.advanced.cacheWriteShare = n;
            state.advanced.touched.cacheWrite = true;
          } else notices.push('A cache-write share in the link was out of range and was ignored.');
        } else if (k === 'k') {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0.5 && n <= 2) {
            state.advanced.tokenMultiplier = n;
            state.advanced.touched.tokenMultiplier = true;
          } else notices.push('A token multiplier in the link was out of range and was ignored.');
        } else if (k === 'w') {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0) {
            state.hosting.wattsOverride = n;
            state.advanced.touched.electricity = true;
          }
        } else if (k === 'elec') {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0) {
            state.hosting.electricityOverrideUsd = n;
            state.advanced.touched.electricity = true;
          }
        } else if (k === 'sup') {
          if (SUPPORTING_MODES.includes(v)) {
            state.supporting.mode = v;
            state.advanced.touched.supporting = true;
          }
        } else if (SUPPORTING_VOLUME_KEYS.includes(k)) {
          const n = Number(v);
          if (Number.isFinite(n) && n >= 0) {
            state.supporting.volumes = state.supporting.volumes ?? {};
            state.supporting.volumes[k] = n;
            state.supporting.mode = 'explicit';
            state.advanced.touched.supporting = true;
          }
        } else if (k === 'allow') {
          state.supporting.includeFreeAllowances = v !== '0';
        }
      }
    }
  }
  if (params.get('mode') === 'busy' && powerEnabled(state)) state.view.scenario = 'busy';

  // If a shared link mixed an older model parameter with a pricing-window
  // parameter, make the model selector describe the window actually priced.
  syncDeepSeekWindowAndRoute(state);

  state.notices = [...new Set(notices)];
  return normalizeState(state);
}

/* -------------------------------------------------------------------------- */
/* Effective state (what the UI shows and what the engine receives)            */
/* -------------------------------------------------------------------------- */

export function effectiveBackground(state) {
  if (state.background && DATASET.background.levels[state.background]) return state.background;
  return defaultBackgroundFor(state.profile);
}

function intensityMultiplier(intensityKey) {
  return DATASET.intensity.levels[intensityKey]?.multiplier ?? 1;
}

/** Preset rows for a profile with a background level applied (no intensity). */
function effectiveRowsForProfile(profileId, intensityKey, backgroundKey) {
  let rows = presetRows(profileId);
  const defaultBg = DATASET.background.defaultByProfile[profileId] ?? null;
  if (backgroundKey && backgroundKey !== defaultBg && DATASET.background.levels[backgroundKey]) {
    const units = DATASET.background.levels[backgroundKey].units;
    for (const wid of ['W03', 'W04', 'W05']) {
      const existing = rows.find((r) => r.workload_id === wid && !r.band);
      if (existing) {
        existing.units_per_month = units[wid];
        existing.source = 'background';
      } else {
        const anchor = activityAnchorFor(wid, null);
        rows.push({
          workload_id: wid,
          band: null,
          label: anchor?.editorLabel ?? wid,
          unit: anchor?.unit ?? null,
          units_per_month: units[wid],
          cost_mean: anchor?.costMean ?? null,
          cost_p25: anchor?.costP25 ?? null,
          cost_p90: anchor?.costP90 ?? null,
          tokens_median: anchor?.tokensMedian ?? null,
          source: 'background',
          edited: false,
        });
      }
    }
  }
  return rows;
}

/**
 * Stored activity rows, or the profile preset, with background work applied —
 * before intensity scaling. This is what an edit starts from, so an edited row
 * does not get the intensity multiplier twice.
 */
export function baseActivities(state) {
  const source = state.activities && state.activities.length ? state.activities : presetRows(state.profile);
  const rows = source.map((r) => ({ ...r, source: r.source ?? 'preset', edited: r.edited === true }));
  const defaultBg = DATASET.background.defaultByProfile[state.profile] ?? null;
  if (state.background && state.background !== defaultBg && DATASET.background.levels[state.background]) {
    const units = DATASET.background.levels[state.background].units;
    for (const wid of ['W03', 'W04', 'W05']) {
      const existing = rows.find((r) => r.workload_id === wid && !r.band);
      if (existing) {
        existing.units_per_month = units[wid];
        existing.source = 'background';
        existing.edited = false;
      } else {
        const anchor = activityAnchorFor(wid, null);
        rows.push({
          workload_id: wid,
          band: null,
          label: anchor?.editorLabel ?? wid,
          unit: anchor?.unit ?? null,
          units_per_month: units[wid],
          cost_mean: anchor?.costMean ?? null,
          cost_p25: anchor?.costP25 ?? null,
          cost_p90: anchor?.costP90 ?? null,
          tokens_median: anchor?.tokensMedian ?? null,
          source: 'background',
          edited: false,
        });
      }
    }
  }
  return rows;
}

/**
 * The activity rows the results are actually computed from: stored rows (or the
 * profile preset), background work applied, intensity applied to un-edited
 * preset rows — the same order `buildEngineConfig` uses (D3/D4).
 */
export function effectiveActivities(state) {
  let rows = baseActivities(state);
  const mult = intensityMultiplier(state.intensity);
  if (mult !== 1) {
    rows = rows.map((row) => {
      if ((row.source ?? 'preset') !== 'preset' || row.edited === true) return row;
      if (['W03', 'W04', 'W05'].includes(row.workload_id)) return row;
      return { ...row, units_per_month: Number(row.units_per_month) * mult };
    });
  }
  return rows;
}

export function resolvedHostingId(state) {
  if (state.hosting?.touched && state.hosting.id && hostingRow(state.hosting.id)) return state.hosting.id;
  const rows = effectiveActivities(state);
  const hasScheduled = rows.some((r) => ['W03', 'W04', 'W05'].includes(r.workload_id) && Number(r.units_per_month) > 0);
  return hasScheduled || powerEnabled(state) ? 'CFG-02' : 'CFG-01';
}

/** Full state handed to `buildEngineConfig`, with derived values filled in. */
export function effectiveState(state) {
  const powerOn = powerEnabled(state);
  // A05 / REDESIGN-SPEC §0.2: the Advanced assumptions switch is the one gate
  // for advanced overrides (electricity/watts/rate, supporting services) now
  // that they live in Customize for every profile. With advanced.enabled false
  // (the default) every override stays inert, so default totals are unchanged.
  const advancedOn = state.advanced?.enabled === true;
  const hosting = { ...state.hosting, id: resolvedHostingId(state) };
  const supporting = { ...state.supporting };
  const advanced = { ...state.advanced, enabled: advancedOn };

  // Hidden-input isolation (D5): advanced-only edits stay out of the engine
  // while the Advanced panel is off, and supporting-service overrides only
  // apply once the field is actually touched.
  if (!advancedOn) {
    hosting.electricityOverrideUsd = null;
    hosting.wattsOverride = null;
    hosting.kwhRate = DATASET.hosting.electricity.rateUsdPerKwh;
    supporting.mode = 'default_free_tier';
    supporting.volumes = null;
  } else if (!advanced.touched?.supporting) {
    supporting.mode = 'default_free_tier';
    supporting.volumes = null;
  }

  let subscription = state.subscription;
  if (Number(subscription?.fallbackShare) > 0) {
    subscription = { ...subscription, fallbackModel: resolvedFallbackModel(state) };
  }

  const resolved = {
    ...state,
    activities: state.activities && state.activities.length ? state.activities.map((r) => ({ ...r })) : presetRows(state.profile),
    background: state.background ?? defaultBackgroundFor(state.profile),
    hosting,
    supporting,
    advanced,
    subscription,
  };
  resolved.power = { ...state.power, enabled: powerOn };
  return resolved;
}

/**
 * Fallback model when the user turned on an API fallback share (PRODUCT-SPEC
 * §6.7): an explicit choice wins; a plan uses its provider's premium API route
 * (null when the provider publishes no fallback price); with no plan the
 * fallback defaults to the premium route for the current provider.
 */
const ROUTE_PREMIUM_FALLBACK = Object.freeze({
  openai: 'gpt-6-2-sol',
  anthropic: 'claude-sonnet-5-6',
  google: 'gemini-3-8-flash',
  zai: 'glm-5-3-flash',
  deepseek: 'gpt-6-2-sol',
  local: 'gpt-6-2-sol',
});

export function resolvedFallbackModel(state) {
  const sub = state.subscription ?? {};
  if (sub.fallbackModel) return sub.fallbackModel;
  const plan = sub.enabled && sub.planId ? planById(sub.planId) : null;
  if (plan) {
    const providerDefault = DATASET.fallbackModels[plan.provider];
    if (!providerDefault) return null;
    const match = DATASET.curatedRoutes.find(
      (r) => r.provider === providerDefault.provider && r.model === providerDefault.model && r.regime === providerDefault.regime,
    );
    return { ...providerDefault, routeKey: match?.routeKey ?? null };
  }
  const key = ROUTE_PREMIUM_FALLBACK[state.route?.provider ?? ''];
  const curated = key ? routeByKey(key) : null;
  return curated ? { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey } : null;
}

/**
 * Build the engine config and run `calculate()`. Returns
 * `{ ok, state, effective, config, result, errors }`; never throws.
 */
export function computeResults(input, options = {}) {
  const state = normalizeState(input);
  const effective = effectiveState(state);
  let config = null;
  try {
    config = buildEngineConfig(effective, options, DATASET);
  } catch (error) {
    return { ok: false, state, effective, config: null, result: null, errors: [{ field: 'config', code: error.code ?? 'config_error', message: error.message }] };
  }
  const validation = validateInputs(config, DATASET);
  if (!validation.ok) {
    return { ok: false, state, effective, config, result: null, errors: validation.errors };
  }
  try {
    const result = calculate(config, DATASET);
    return { ok: true, state, effective, config, result, errors: [] };
  } catch (error) {
    return {
      ok: false,
      state,
      effective,
      config,
      result: null,
      errors: error.errors ?? [{ field: 'calculate', code: error.code ?? 'error', message: error.message }],
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Derived copy (labels, summary lines)                                        */
/* -------------------------------------------------------------------------- */

export function harnessLabel(harness) {
  if (harness === 'openclaw') return 'OpenClaw';
  if (harness === 'hermes') return 'Hermes';
  return 'OpenClaw & Hermes';
}

export function profileLabel(profileId) {
  return PROFILE_CHOICES.find((p) => p.value === profileId)?.label ?? 'Personal assistant';
}

export function intensityLabel(intensityKey) {
  return INTENSITY_CHOICES.find((i) => i.value === intensityKey)?.label ?? 'Typical';
}

export function backgroundLabel(backgroundKey) {
  return DATASET.background.levels[backgroundKey]?.label ?? 'Only when I ask';
}

export function routeLabel(route) {
  const curated = route?.routeKey ? routeByKey(route.routeKey) : null;
  if (curated) return curated.label;
  const match = DATASET.curatedRoutes.find((r) => r.provider === route?.provider && r.model === route?.model && r.regime === route?.regime);
  if (match) return match.label;
  return `${route?.provider ?? 'API'} · ${route?.model ?? 'model'}`;
}

export function routeSubLabel(route) {
  const curated = route?.routeKey ? routeByKey(route.routeKey) : null;
  if (curated) return curated.subLine;
  const match = DATASET.curatedRoutes.find((r) => r.provider === route?.provider && r.model === route?.model && r.regime === route?.regime);
  if (match) return match.subLine;
  return `${route?.provider ?? 'API'} · ${route?.regime ?? 'standard'}`;
}

/** One-line route name used in the results context line, e.g. "DeepSeek V4.1 Flash (off-peak)". */
export function routeShortLabel(route, state = null) {
  const curated = route?.routeKey ? routeByKey(route.routeKey) : null;
  const label = curated?.label ?? routeLabel(route);
  // DeepSeek time-of-day pricing: the context line must name the window the
  // headline is actually priced on, not the route's default regime.
  if ((route?.provider ?? '') === 'deepseek' && state && powerEnabled(state)) {
    const win = state.power?.priceWindow ?? 'off_peak';
    if (win === 'mixed_uniform') return `${label} (mixed peak/off-peak)`;
    if (win === 'peak') return `${label} (peak)`;
    if (win === 'schedule') return `${label} (custom schedule)`;
    return `${label} (off-peak)`;
  }
  if ((route?.provider ?? '') === 'deepseek' && route?.regime === 'off_peak') return `${label} (off-peak)`;
  if ((route?.provider ?? '') === 'deepseek' && route?.regime === 'peak') return `${label} (peak)`;
  return label;
}

export function hostingLabel(cfgId) {
  return HOSTING_COPY[cfgId]?.label ?? hostingRow(cfgId)?.configuration ?? cfgId;
}

/** Short host name for context lines: "Existing computer". */
export function hostingShortLabel(cfgId) {
  if (cfgId === 'CFG-01' || cfgId === 'CFG-02') return 'Existing computer';
  if (cfgId === 'CFG-03') return 'New Mac mini';
  if (cfgId === 'CFG-04') return 'Cloud VPS';
  if (cfgId === 'CFG-05') return 'Powerful cloud VPS';
  if (cfgId === 'CFG-06') return 'Local GPU rig';
  if (cfgId === 'CFG-07') return 'Managed hosting';
  if (cfgId === 'CFG-08') return 'Rented cloud GPU';
  return 'Host';
}

export function planLabel(plan) {
  if (!plan) return 'your plan';
  const provider = { openai: 'ChatGPT', anthropic: 'Claude', google: 'Google AI', zai: 'Z.ai GLM', nous: 'Nous Portal', ollama: 'Ollama Cloud', xai: 'Grok', mistral: 'Mistral' }[plan.provider] ?? plan.provider;
  const name = String(plan.planName ?? '');
  const low = name.toLowerCase();
  const lastWord = provider.toLowerCase().split(' ').pop();
  // Dataset plan names often already carry the provider (Google AI Plus,
  // Nous Portal Free, Ollama Cloud Pro, grok.com Plus, GLM Coding Plan): avoid
  // "Google AI Google AI Plus".
  if (low.startsWith(provider.toLowerCase()) || low.startsWith(lastWord)) return name;
  return `${provider} ${name}`;
}

export function summaryLine(state, result) {
  const host = hostingShortLabel(result?.hosting_detail?.hosting_id ?? resolvedHostingId(state));
  const profileName = profileLabel(state.profile);
  const intensity = intensityLabel(state.intensity);
  const route = routeShortLabel(state.route, state);
  const sub = state.subscription?.enabled ? planById(state.subscription.planId) : null;
  const routePart = sub ? `${route} + ${planLabel(sub)}` : route;
  return {
    line1: `${harnessLabel(state.harness)} · ${profileName} · ${intensity} use`,
    line2: sub ? `${routePart} · ${host}` : `${route} · ${host}`,
  };
}

/** Top activities as a plain sentence, e.g. "Quick questions most days, weekly problem-solving, …". */
export function usageSentence(result, state) {
  const rows = (result?.breakdown ?? [])
    .filter((row) => Number(row.units_per_month) > 0)
    .sort((a, b) => b.subtotal_expected_usd - a.subtotal_expected_usd)
    .slice(0, 4);
  if (!rows.length) return 'No activity selected yet. Add something you ask your agent to do.';
  const parts = rows.map((row) => `${activityLabel(row)}: ${frequencyPhrase(row.units_per_month).toLowerCase()}`);
  return parts.join(' · ');
}

/** Helper under the intensity control (PRODUCT-SPEC §5.3). */
export function resolvedFrequenciesSummary(result) {
  const rows = (result?.breakdown ?? [])
    .filter((row) => Number(row.units_per_month) > 0)
    .sort((a, b) => b.subtotal_expected_usd - a.subtotal_expected_usd)
    .slice(0, 4);
  if (!rows.length) return 'No activity selected yet.';
  return rows.map((row) => `${activityLabel(row)} ${frequencyPhrase(row.units_per_month).toLowerCase()}`).join(' · ');
}

/* -------------------------------------------------------------------------- */
/* Route previews (picker row prices)                                          */
/* -------------------------------------------------------------------------- */

/**
 * Model-only cost (expected + p25–p90) for every curated route on the current
 * workload. Uses `compareModelRoutes`, which holds the activity mix, hosting
 * and supporting services constant and drops the subscription/fallback so every
 * row is a pricing comparison on the same token usage (§8.5, E18).
 */
export function routePreviews(state) {
  const computed = computeResults(state);
  if (!computed.ok) return [];
  const routes = DATASET.curatedRoutes.map((r) => ({ provider: r.provider, model: r.model, regime: r.regime }));
  try {
    const comparison = compareModelRoutes(computed.config, routes, DATASET);
    return comparison.rows.map((row, i) => ({
      curated: DATASET.curatedRoutes[i],
      routeKey: DATASET.curatedRoutes[i].routeKey,
      modelCost: row.model_cost,
      hypothetical: row.hypothetical,
    }));
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/* HTML builders                                                               */
/* -------------------------------------------------------------------------- */

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function checked(flag) {
  return flag ? ' checked' : '';
}

/** Chip row of radios (used for harness, profile, intensity, route tabs). */
export function chipGroupHTML({ name, field, choices, selected, className = 'hc-chip', focusPrefix = '' }) {
  return choices
    .map((choice) => {
      const isOn = choice.value === selected;
      return `<label class="${className}${isOn ? ' is-selected' : ''}">
  <input type="radio" name="${esc(name)}" value="${esc(choice.value)}" data-hc-field="${esc(field)}"${checked(isOn)} />
  <span class="hc-chip-label">${isOn ? '<span class="hc-check" aria-hidden="true">✓</span>' : ''}${esc(choice.label)}</span>
  ${choice.subtitle ? `<span class="hc-chip-sub">${esc(choice.subtitle)}</span>` : ''}
</label>`;
    })
    .join('\n');
}

export function profileChipsHTML(state) {
  return chipGroupHTML({
    name: 'hc-profile',
    field: 'profile',
    choices: PROFILE_CHOICES,
    selected: state.profile,
    className: 'hc-chip hc-chip-profile',
  });
}

export function intensityHTML(state) {
  return INTENSITY_CHOICES.map((choice) => {
    const isOn = choice.value === state.intensity;
    return `<label class="hc-seg${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hc-intensity" value="${esc(choice.value)}" data-hc-field="intensity"${checked(isOn)} />
  <span>${esc(choice.label)}</span>
</label>`;
  }).join('\n');
}

export function harnessHTML(state) {
  return HARNESS_CHOICES.map((choice) => {
    const isOn = choice.value === state.harness;
    return `<label class="hc-seg${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hc-harness" value="${esc(choice.value)}" data-hc-field="harness"${checked(isOn)} />
  <span>${esc(choice.label)}</span>
</label>`;
  }).join('\n');
}

export function backgroundOptionsHTML(state) {
  const current = effectiveBackground(state);
  const order = ['ask', 'daily', 'frequent'];
  return order
    .map((key) => {
      const level = DATASET.background.levels[key];
      return `<option value="${esc(key)}"${key === current ? ' selected' : ''}>${esc(level.label)}</option>`;
    })
    .join('\n');
}

export function harnessNote(state) {
  if (state.harness === 'both') {
    return 'OpenClaw and Hermes work the same way here — pick one, or pick both. Running both? Describe your combined usage once. We don’t add two bills or multiply anything — this is your total across both harnesses.';
  }
  const other = state.harness === 'openclaw' ? 'Hermes' : 'OpenClaw';
  return `OpenClaw and Hermes work the same way here — pick one, or pick both. Routes marked “not supported in ${other}” are hidden from the model picker; every listed route works in both.`;
}

export function profileSubtitle(profileId) {
  return PROFILE_CHOICES.find((p) => p.value === profileId)?.subtitle ?? '';
}

/* ---- Activity editor ---------------------------------------------------- */

export function frequencyOptionsHTML(units) {
  const key = bandForUnits(units);
  const options = DATASET.frequencyBands.map(
    (band) => `<option value="${esc(band.key)}"${band.key === key ? ' selected' : ''}>${esc(band.label)}</option>`,
  );
  options.push(`<option value="custom"${key === 'custom' ? ' selected' : ''}>Custom…</option>`);
  return options.join('\n');
}

/** Workloads that can be added from the editor (W12 is a multiplier, W13 is nested). */
export const ADDABLE_WORKLOADS = Object.freeze(['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08', 'W09', 'W10', 'W11']);

/** Options for the Add-an-activity select, with the double-count rules applied. */
export function addActivityOptionsHTML(state) {
  const rows = effectiveActivities(state);
  const present = (wid) => rows.some((r) => r.workload_id === wid && Number(r.units_per_month) > 0);
  const blockW09 = present('W10') || present('W11');
  return ADDABLE_WORKLOADS.map((wid) => {
    const anchor = activityAnchorFor(wid, null);
    const disabled = wid === 'W09' && blockW09;
    const suffix = disabled ? ' — blocked while multi-hour projects or sprints are present' : '';
    return `<option value="${esc(wid)}"${disabled ? ' disabled' : ''}>${esc(anchor?.editorLabel ?? wid)}${esc(suffix)}</option>`;
  }).join('\n');
}

/** Grouped editor markup: "Work you ask it to do" then "Work it does automatically". */
export function editorRowsHTML(state, result) {
  const rows = effectiveActivities(state);
  const asked = rows.filter((r) => !['W03', 'W04', 'W05'].includes(r.workload_id));
  const auto = rows.filter((r) => ['W03', 'W04', 'W05'].includes(r.workload_id));
  const sections = [];
  sections.push(editorGroupHTML('Work you ask it to do', asked, state, result, rows));
  if (auto.length) sections.push(editorGroupHTML('Work it does automatically', auto, state, result, rows));
  return sections.join('\n');
}

function editorGroupHTML(title, rows, state, result, allRows) {
  if (!rows.length) return '';
  const body = rows.length ? activityRowsForGroup(rows, state, result, allRows) : '';
  return `<h3 class="hc-h3 hc-editor-group-title">${esc(title)}</h3>
${body}`;
}

function activityRowsForGroup(rows, state, result, allRows = rows) {
  const breakdown = result?.breakdown ?? [];
  const seen = new Map();
  return rows
    .map((row) => {
      const rowIndex = allRows.indexOf(row);
      // Match by row position first: duplicate workload+band rows (the
      // power_user preset's two W02 rows) each keep their own subtotal.
      let match = rowIndex >= 0 ? breakdown[rowIndex] : null;
      if (!match || match.workload_id !== row.workload_id || (match.band ?? null) !== (row.band ?? null)) {
        match = breakdown.find((b) => b.workload_id === row.workload_id && (b.band ?? null) === (row.band ?? null));
      }
      const cost = match ? match.subtotal_expected_usd : null;
      const isScheduled = ['W03', 'W04', 'W05'].includes(row.workload_id);
      const baseKey = `${row.workload_id}${row.band ? `-${row.band}` : ''}`;
      const occurrence = seen.get(baseKey) ?? 0;
      seen.set(baseKey, occurrence + 1);
      const key = occurrence === 0 ? baseKey : `${baseKey}-${occurrence + 1}`;
      const label = activityLabel(row);
      return `<div class="hc-act-row" data-hc-act-key="${esc(key)}" data-hc-row-index="${rowIndex}">
  <div class="hc-act-head">
    <label class="hc-act-label" for="hc-act-${esc(key)}">${esc(label)}</label>
    <span class="hc-act-cost"${cost != null ? '' : ' hidden'}>${cost != null ? esc(formatUsd(cost)) : ''}</span>
    <button type="button" class="hc-linkbtn hc-act-remove" data-hc-remove-activity data-hc-row-index="${rowIndex}" aria-label="Remove ${esc(label)}">Remove</button>
  </div>
  <p class="hc-act-desc">${esc(activityDescription(row))}${isScheduled ? ' <span class="hc-tag">scheduled</span>' : ''}</p>
  <select class="hc-select" id="hc-act-${esc(key)}" data-hc-activity="${esc(row.workload_id)}" data-hc-band="${esc(row.band ?? '')}" data-hc-row-index="${rowIndex}" data-hc-focus-key="act-${esc(key)}">
    ${frequencyOptionsHTML(row.units_per_month)}
  </select>
  <p class="hc-act-units">${esc(describeUnitsCount(row.units_per_month))}</p>
  <div class="hc-act-custom"${bandForUnits(row.units_per_month) === 'custom' ? '' : ' hidden'}>
    <label for="hc-act-custom-${esc(key)}">Times a month</label>
    <input class="hc-input" id="hc-act-custom-${esc(key)}" type="number" inputmode="decimal" min="0" max="10000" step="0.1" value="${esc(formatUnits(row.units_per_month))}" data-hc-activity-custom="${esc(row.workload_id)}" data-hc-band="${esc(row.band ?? '')}" data-hc-row-index="${rowIndex}" data-hc-focus-key="act-custom-${esc(key)}" />
  </div>
</div>`;
    })
    .join('\n');
}

/** Add-activity control shown under the editor rows. */
export function addActivityHTML(state) {
  return `<div class="hc-act-add">
  <label class="hc-label" for="hc-add-activity">Add an activity</label>
  <div class="hc-act-add-row">
    <select class="hc-select" id="hc-add-activity" data-hc-add-activity>${addActivityOptionsHTML(state)}</select>
    <button type="button" class="hc-btn hc-btn-secondary" data-hc-add-activity-btn>Add activity</button>
  </div>
  <p class="hc-caption">Parallel busy days (W12) are a multiplier and delegated subagents (W13) are nested inside other work, so they can’t be added as separate activities. Small coding tasks (W09) can’t be added while multi-hour projects or sprints are in the list.</p>
</div>`;
}

export function editorHeaderHTML(state) {
  const edited = state.activities?.some((r) => r.edited === true || (r.source && !['preset', 'background'].includes(r.source)));
  return `${esc(profileLabel(state.profile))} · ${esc(intensityLabel(state.intensity))}${edited ? ' · edited rows' : ''}`;
}

export function editorDeck(state) {
  return `We’ve filled in typical activities for a ${profileLabel(state.profile).toLowerCase()}. Adjust anything that doesn’t sound like you.`;
}

/* ---- Route picker ------------------------------------------------------- */

export function routeRowsHTML(state, previews) {
  const stateRouteKey = state.route.routeKey;
  const api = DATASET.curatedRoutes.filter((r) => r.tab === 'api' || r.tab === 'local');
  const render = (route) => {
    const preview = previews.find((p) => p.routeKey === route.routeKey);
    const isOn = stateRouteKey === route.routeKey;
    const cost = preview?.modelCost;
    const fresh = route.freshness ? `<span class="hc-route-fresh">${esc(route.freshness)}</span>` : '';
    return `<label class="hc-route-row${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hc-route" value="${esc(route.routeKey)}" data-hc-field="route"${checked(isOn)} />
  <span class="hc-route-main">
    <span class="hc-route-name">${esc(route.label)}${route.premium ? ' <span class="hc-tag">premium</span>' : ''}</span>
    <span class="hc-route-sub">${esc(route.subLine)}</span>
    ${route.suitabilityNote ? `<span class="hc-route-fit">✓ ${esc(route.suitabilityNote)}</span>` : ''}
    ${route.note ? `<span class="hc-route-note">${esc(route.note)}</span>` : ''}
    ${fresh}
  </span>
  <span class="hc-route-price">
    ${cost ? `<span class="hc-route-money">${esc(formatUsd(cost.expected))}/mo</span><span class="hc-route-range">${esc(formatUsdRange(cost.low, cost.high))}</span>` : '<span class="hc-route-money">—</span>'}
  </span>
</label>`;
  };
  return api.map(render).join('\n');
}

/** Plan rows for the "Subscriptions & local" tab (grouped by provider). */
export function planRowsHTML(state) {
  const groups = [
    { key: 'openai', title: 'ChatGPT', match: (p) => p.provider === 'openai' && p.planType === 'consumer_subscription' },
    { key: 'anthropic', title: 'Claude', match: (p) => p.provider === 'anthropic' && p.planType === 'consumer_subscription' },
    { key: 'google', title: 'Google AI', match: (p) => p.provider === 'google' },
    { key: 'zai', title: 'Z.ai GLM Coding Plan', match: (p) => p.provider === 'zai' },
    { key: 'nous', title: 'Nous Portal', match: (p) => p.provider === 'nous' },
    { key: 'ollama', title: 'Ollama Cloud', match: (p) => p.provider === 'ollama' },
  ];
  const seen = new Set();
  const out = [];
  for (const group of groups) {
    const plans = DATASET.plans.filter((p) => p.monthlyPriceUsd != null && !seen.has(p.planId) && group.match(p));
    if (!plans.length) continue;
    plans.forEach((p) => seen.add(p.planId));
    out.push(`<p class="hc-plan-group-label">${esc(group.title)}</p>`);
    out.push(
      plans
        .map((plan) => {
          const isOn = state.subscription.enabled && state.subscription.planId === plan.planId;
          const allowance = plan.allowanceQuantified ? 'allowance published' : 'allowance not published';
          return `<label class="hc-route-row${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hc-plan-row" value="${esc(plan.planId)}" data-hc-field="plan-row"${checked(isOn)} />
  <span class="hc-route-main">
    <span class="hc-route-name">${esc(planLabel(plan))}</span>
    <span class="hc-route-sub">${esc(allowance)}</span>
  </span>
  <span class="hc-route-price"><span class="hc-route-money">${esc(formatUsd(plan.monthlyPriceUsd))}/mo</span></span>
</label>`;
        })
        .join('\n'),
    );
  }
  return out.join('\n');
}

/** Plan select options, grouped by provider (plans without a price are hidden). */
export function planOptionsHTML(state) {
  const groups = [
    { title: 'ChatGPT', match: (p) => p.provider === 'openai' && p.planType === 'consumer_subscription' },
    { title: 'Claude', match: (p) => p.provider === 'anthropic' && p.planType === 'consumer_subscription' },
    { title: 'Google AI', match: (p) => p.provider === 'google' },
    { title: 'Z.ai GLM Coding Plan', match: (p) => p.provider === 'zai' },
    { title: 'Nous Portal', match: (p) => p.provider === 'nous' },
    { title: 'Ollama Cloud', match: (p) => p.provider === 'ollama' },
  ];
  const seen = new Set();
  const parts = [];
  for (const group of groups) {
    const plans = DATASET.plans.filter((p) => p.monthlyPriceUsd != null && !seen.has(p.planId) && group.match(p));
    if (!plans.length) continue;
    plans.forEach((p) => seen.add(p.planId));
    parts.push(`<optgroup label="${esc(group.title)}">`);
    parts.push(
      plans
        .map((plan) => {
          const selected = state.subscription.planId === plan.planId;
          return `<option value="${esc(plan.planId)}"${selected ? ' selected' : ''}>${esc(planLabel(plan))} · ${esc(formatUsd(plan.monthlyPriceUsd))} / month</option>`;
        })
        .join('\n'),
    );
    parts.push('</optgroup>');
  }
  return parts.join('\n');
}

/* ---- Hosting picker ----------------------------------------------------- */

export function hostingMonthlyDisplay(cfgId) {
  const row = hostingRow(cfgId);
  if (!row) return '';
  const rec = row.monthlyRecurringUsd.typical;
  const elec = row.electricityMonthlyUsd.typical;
  const upfront = row.upfrontCostUsd.typical;
  if (cfgId === 'CFG-01') return `$0.00 + ~${formatUsd(elec)} electricity`;
  if (cfgId === 'CFG-02') return `electricity only · ${formatUsd(elec)}/mo`;
  if (cfgId === 'CFG-03') return `${formatUsd(elec)}/mo electricity + ${formatUsd(upfront)} upfront`;
  if (cfgId === 'CFG-06') return `${formatUsd(elec)}/mo electricity + ${formatUsd(upfront)} upfront`;
  if (rec > 0) return `${formatUsd(rec)}/mo`;
  return `${formatUsd(rec + elec)}/mo`;
}

export function hostingCardsHTML(state, ids) {
  const current = resolvedHostingId(state);
  return ids
    .map((id) => {
      const copy = HOSTING_COPY[id];
      const isOn = current === id;
      return `<label class="hc-host-row${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hc-hosting" value="${esc(id)}" data-hc-field="hosting"${checked(isOn)} />
  <span class="hc-host-main">
    <span class="hc-host-name">${esc(copy.label)}</span>
    <span class="hc-host-sub">${esc(copy.subLine)}</span>
  </span>
  <span class="hc-host-price">${esc(hostingMonthlyDisplay(id))}</span>
</label>`;
    })
    .join('\n');
}

export function hostingSummaryText(state, result) {
  const cfgId = result?.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  const copy = HOSTING_COPY[cfgId];
  const detail = result?.hosting_detail;
  const amount = detail ? detail.total_monthly_usd : hostingRow(cfgId)?.totalMonthlyOwnershipUsdTypical ?? 0;
  return {
    label: copy?.label ?? cfgId,
    subLine: copy?.subLine ?? '',
    amount: formatUsd(amount),
    amountNote: cfgId === 'CFG-01' || cfgId === 'CFG-02' ? `electricity ${formatUsd(detail?.electricity_usd ?? 0)}` : 'electricity included',
  };
}

export function routeSummaryText(state, result) {
  const previews = routePreviews(state);
  const preview = previews.find((p) => p.routeKey === state.route.routeKey);
  const cost = preview?.modelCost;
  const sub = state.subscription?.enabled ? planById(state.subscription.planId) : null;
  return {
    label: routeLabel(state.route),
    subLine:
      state.route?.provider === 'deepseek' && powerEnabled(state)
        ? `API · ${COMPARE_WINDOW_LABELS[state.power?.priceWindow ?? 'off_peak'] ?? 'off-peak'}`
        : routeSubLabel(state.route),
    amount: cost ? `≈ ${formatUsd(cost.expected)}/mo` : '',
    range: cost ? `${formatUsdRange(cost.low, cost.high)} for this workload` : '',
    subscriptionNote: sub ? `Plan: ${planLabel(sub)}` : '',
  };
}

/* ---- Results ------------------------------------------------------------ */

export function headlineHTML(state, result) {
  if (!result) return '';
  const total = result.cost_usd;
  const range = result.range_usd;
  const ctx = summaryLine(state, result);
  const sub = state.subscription.enabled ? planById(state.subscription.planId) : null;
  const alreadyPaid = state.subscription.alreadyPaid;

  if (sub) {
    const planName = planLabel(sub);
    const totalBlock = `<div class="hc-stat">
  <p class="hc-eyebrow">Total operating cost · estimate</p>
  <p class="hc-stat-value">${esc(formatUsdExact(total.total_monthly_expected))} <span class="hc-stat-unit">/ mo</span></p>
  <p class="hc-range">${esc(formatUsdRange(range.low, range.high))} / mo</p>
</div>`;
    const extraBlock = alreadyPaid
      ? `<div class="hc-stat">
  <p class="hc-eyebrow">Extra on top of plan</p>
  <p class="hc-stat-value">${esc(formatUsdExact(total.incremental_monthly_expected))} <span class="hc-stat-unit">/ mo</span></p>
  <p class="hc-range">${esc(formatUsdRange(Math.max(0, range.low - total.fixed_subscription), Math.max(0, range.high - total.fixed_subscription)))} / mo</p>
</div>`
      : '';
    return `<div class="hc-headline" role="group" aria-label="Estimated monthly cost">
  <p class="hc-eyebrow">${alreadyPaid ? 'Monthly estimates assuming the plan covers conversations' : `If you subscribed to ${esc(planName)}`}</p>
  <div class="hc-headline-grid${alreadyPaid ? ' is-pair' : ''}">
    ${totalBlock}
    ${extraBlock}
  </div>
  <p class="hc-headline-context">${esc(ctx.line1)}<br />${esc(ctx.line2)}</p>
  <p class="hc-chips"><span class="hc-chip hc-chip-solid">ESTIMATE</span><span class="hc-chip hc-chip-quiet">prices checked ${esc(formatDateLabel(provenanceInfo().pricingVerifiedAt))}</span></p>
</div>
<p class="hc-note">Calculated from measured activity costs and assumed frequencies; not a guaranteed bill.</p>`;
  }

  return `<div class="hc-headline" role="group" aria-label="Estimated monthly cost">
  <p class="hc-eyebrow">Typical monthly total · estimate</p>
  <p class="hc-total"><span data-hc-total>${esc(formatUsd(total.total_monthly_expected))}</span> <span class="hc-total-unit">/ month</span></p>
  <p class="hc-range"><span data-hc-range>${esc(formatUsdRange(range.low, range.high))}</span> estimated range</p>
  <p class="hc-headline-context">${esc(ctx.line1)}<br />${esc(ctx.line2)}</p>
  <p class="hc-chips"><span class="hc-chip hc-chip-solid">ESTIMATE</span><span class="hc-chip hc-chip-quiet">prices checked ${esc(formatDateLabel(provenanceInfo().pricingVerifiedAt))}</span><details class="hc-what"><summary>What does this mean?</summary><div class="hc-what-body"><p><strong>ESTIMATE</strong> — estimated from measured activity costs and dated list prices; not a bill.</p><p><strong>MEASURED</strong> — measured from real usage, invoices or ledgers.</p><p><strong>HYPOTHETICAL</strong> — the same token usage priced at another model; not a benchmark.</p></div></details></p>
</div>
<p class="hc-note">Calculated from measured activity costs and assumed frequencies; not a guaranteed bill.</p>`;
}

export function costLinesHTML(state, result) {
  if (!result) return '';
  const c = result.cost_usd;
  const sub = state.subscription.enabled ? planById(state.subscription.planId) : null;
  const total = c.total_monthly_expected || 0;
  const lines = [];
  const push = (label, amount, { caption = '', strong = false, indent = false, key = '' } = {}) => {
    const share = total > 0 ? Math.max(0, Math.min(1, amount / total)) : 0;
    lines.push({ label, amount, caption, strong, indent, share, key });
  };
  push('Model (API)', c.llm_api_expected, { key: 'model' });
  if (sub) push(`Subscription (${planLabel(sub)}${state.subscription.alreadyPaid ? ', already paid' : ''})`, c.fixed_subscription, { key: 'subscription' });
  push(
    'Supporting services (search & tools)',
    c.supporting_services,
    { caption: c.supporting_services > 0 ? 'paid usage' : 'free tiers', key: 'supporting' },
  );
  push('Hosting', c.hosting, { key: 'hosting' });
  push('Electricity', c.electricity, { key: 'electricity' });
  const hd = result.hosting_detail ?? {};
  const amortInTotal = hd.ownership_in_total === true ? Number(hd.hardware_amortization_usd_month ?? 0) : 0;
  if (amortInTotal > 0) {
    push(`Hardware (${hardwareAmortizationLabel(result)})`, amortInTotal, { key: 'hardware' });
  } else if (Number(hd.hardware_amortization_usd_month ?? 0) > 0) {
    const ex = Number(hd.hardware_amortization_usd_month);
    lines.push({
      label: `Hardware (${hardwareAmortizationLabel(result)})`,
      amount: ex,
      caption: 'not in the monthly total',
      strong: false,
      indent: false,
      share: 0,
      key: 'hardware',
      plus: true,
    });
  }

  const bar = lines
    .filter((l) => l.share > 0)
    .map((l) => `<span class="hc-share-seg hc-share-${l.key}" style="width:${(l.share * 100).toFixed(1)}%" title="${esc(l.label)} ${esc(formatPct(l.share))}"></span>`)
    .join('');

  const rows = lines
    .map(
      (l) => `<div class="hc-line${l.strong ? ' is-strong' : ''}${l.plus ? ' is-excluded' : ''}">
  <span class="hc-line-label">${esc(l.label)}${l.caption ? ` <span class="hc-line-cap">(${esc(l.caption)})</span>` : ''}</span>
  <span class="hc-line-amount">${l.plus ? '+' : ''}${esc(formatUsd(l.amount))}</span>
</div>`,
    )
    .join('\n');

  const totalSub = `LLM only: ${formatUsd(c.llm_api_expected)}`;
  return `<div class="hc-sharebar" role="img" aria-label="${esc(costShareSentence(lines))}">${bar}</div>
<div class="hc-lines">
${rows}
</div>
<div class="hc-line hc-line-total">
  <span class="hc-line-label">${sub ? 'Total monthly cost of ownership' : 'Total monthly cost of ownership'}</span>
  <span class="hc-line-amount">${esc(formatUsd(c.total_monthly_expected))}</span>
</div>
<p class="hc-line-sub">${esc(totalSub)}</p>`;
}

function hardwareAmortizationLabel(result) {
  const h = result.hosting_detail?.hosting_id;
  const row = hostingRow(h);
  const upfront = row?.upfrontCostUsd?.typical ?? 0;
  return upfront > 0 ? `${formatUsd(upfront)} ÷ 36 mo` : 'ownership share';
}

function costShareSentence(lines) {
  const parts = lines.filter((l) => l.share > 0).map((l) => `${l.label} ${formatPct(l.share)}`);
  return parts.length ? `Share of the monthly total: ${parts.join(', ')}.` : 'No cost lines yet.';
}

/* The redundant "typical usage" box was deleted in A06 (CD-8.10): the result
 * panel carries the scenario context line, the takeaway block and the what-if
 * cards instead, and per-activity frequencies live in "See the numbers" and
 * in Customize my setup. */

export function breakdownHTML(state, result) {
  if (!result) return '';
  if (powerEnabled(state)) return groupedBreakdownHTML(state, result);
  const c = result.cost_usd;
  const modelTotal = c.llm_api_expected || 0;
  const rows = (result.breakdown ?? [])
    .filter((row) => Number(row.units_per_month) > 0 || Number(row.subtotal_expected_usd) > 0)
    .sort((a, b) => b.subtotal_expected_usd - a.subtotal_expected_usd);
  const top = rows[0];
  const summary = top
    ? `Your biggest driver is <strong>${esc(activityLabel(top))}</strong> — ${esc(formatPct(top.share_of_model_bill))} of the model bill.`
    : 'No activity has a cost yet. Open <a href="#activities" data-hc-open="activities">Customize activities and frequencies</a> to add one.';

  const rowHTML = rows
    .map((row) => {
      const share = Math.max(0, Math.min(1, Number(row.share_of_model_bill) || 0));
      const covered = row.is_plan_covered === true;
      const sub = covered
        ? `${esc(frequencyPhrase(row.units_per_month))} · included if covered`
        : `${esc(frequencyPhrase(row.units_per_month))} · ${esc(formatPct(share))} of model bill${row.is_hypothetical ? ' · HYPOTHETICAL' : ''}`;
      return `<li class="hc-brow">
  <div class="hc-brow-head">
    <span class="hc-brow-label">${esc(activityLabel(row))}</span>
    <span class="hc-brow-amount">${esc(formatUsd(row.subtotal_expected_usd))}</span>
  </div>
  <p class="hc-brow-sub">${sub}</p>
  <div class="hc-brow-bar" aria-hidden="true"><span style="width:${(share * 100).toFixed(1)}%"></span></div>
</li>`;
    })
    .join('\n');

  return `<p class="hc-deck">${summary}</p>
<div class="hc-model-card">
  <div>
    <p class="hc-eyebrow">Model cost · estimate</p>
    <p class="hc-model-value">${esc(formatUsd(c.llm_api_expected))} <span class="hc-stat-unit">/ mo</span></p>
  </div>
  <div class="hc-model-range">
    <p class="hc-model-range-value">${esc(formatUsdRange(c.llm_api_low_p25, c.llm_api_high_p90))}</p>
    <p class="hc-model-range-label">estimated range</p>
  </div>
</div>
<ol class="hc-brows">
${rowHTML}
</ol>
<p class="hc-caption">Shares and amounts rounded independently. Costs vary by request.</p>`;
}

/** The "Show exact workload assumptions" table (PRODUCT-SPEC §5.5.3). */
export function assumptionsTableHTML(state) {
  const rows = effectiveActivities(state).filter((r) => Number(r.units_per_month) > 0);
  const body = rows
    .map((row) => {
      const anchor = activityAnchorFor(row.workload_id, row.band) ?? {};
      const mean = anchor.costMean ?? row.cost_mean;
      const p25 = anchor.costP25 ?? row.cost_p25;
      const p90 = anchor.costP90 ?? row.cost_p90;
      const tokens = anchor.tokensMedian ?? row.tokens_median;
      return `<tr>
  <td>${esc(activityLabel(row))}</td>
  <td>${esc(anchor.unit ?? row.unit ?? '')}</td>
  <td class="hc-num">${esc(formatUnits(row.units_per_month))}</td>
  <td class="hc-num">${esc(mean != null ? formatUsd(mean) : '—')}</td>
  <td class="hc-num">${esc(p25 != null && p90 != null ? formatUsdRange(p25, p90) : '—')}</td>
  <td class="hc-num">${esc(tokens != null ? compactTokens(tokens) : 'derived')}</td>
  <td>${esc((anchor.basis ?? 'ESTIMATE').split('(')[0].trim())}</td>
  <td>${esc(anchor.confidence ?? 'medium')}</td>
</tr>`;
    })
    .join('\n');
  return `<div class="hc-table-wrap" tabindex="0">
<table class="hc-table">
  <caption class="hc-sr">Workload assumptions for the current activity mix</caption>
  <thead>
    <tr><th scope="col">Activity</th><th scope="col">One unit is</th><th scope="col">Units / month</th><th scope="col">Typical cost each</th><th scope="col">Range each</th><th scope="col">Tokens / unit</th><th scope="col">Basis</th><th scope="col">Confidence</th></tr>
  </thead>
  <tbody>
${body}
  </tbody>
</table>
</div>
<p class="hc-caption">Frequencies are assumptions you can edit in the activity editor. Costs per unit come from measured token shapes at dated list prices (ESTIMATE) or banded anchors where marked.</p>`;
}

function compactTokens(tokens) {
  const n = Number(tokens);
  if (!Number.isFinite(n)) return 'derived';
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${Math.round(n / 1e6)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(Math.round(n));
}

/* ---- Warnings, limits, subscription copy -------------------------------- */

/**
 * Warnings shown close to the results: the engine's structured warnings plus
 * the hosting-share and freshness lines from PRODUCT-SPEC §8.6. Never invents
 * a quota; unknown limits stay "not published".
 */
export function warningsFor(state, result) {
  if (!result) return [];
  const warnings = [];
  const seen = new Set();
  const add = (severity, code, message) => {
    if (seen.has(message)) return;
    seen.add(message);
    warnings.push({ severity, code, message });
  };

  for (const w of result.warnings ?? []) {
    const code = w.code ?? '';
    if (code === 'subscription_allowance_unverified') {
      const plan = planById(state.subscription.planId);
      const planName = plan ? planLabel(plan) : 'This plan';
      add(
        'warning',
        code,
        `Limits may interrupt long runs. ${planName} does not publish a fixed token allowance for this plan. Usage windows may pause work; API fallback costs extra.`,
      );
      continue;
    }
    if (code === 'plan_coverage_if_covered') {
      add('note', code, w.message);
      continue;
    }
    if (code === 'hosting_exceeds_model') continue; // replaced by the specific hosting-share sentence below
    add(w.severity === 'warning' ? 'warning' : 'note', code, w.message);
  }

  const c = result.cost_usd;
  const hostingTotal = (c.hosting ?? 0) + (c.electricity ?? 0);
  const total = c.total_monthly_expected ?? 0;
  const hostId = result.hosting_detail?.hosting_id;
  if (total > 0 && hostingTotal > 0 && hostingTotal / total >= 0.4 && !['CFG-01', 'CFG-02'].includes(hostId)) {
    const alt = computeResults({ ...state, hosting: { ...state.hosting, id: 'CFG-02', touched: true, ownershipOptIn: false } });
    const altTotal = alt.ok ? formatUsd(alt.result.cost_usd.total_monthly_expected) : 'a few dollars';
    add(
      'warning',
      'hosting_share',
      `Hosting is ${formatPct(hostingTotal / total)} of your monthly bill. If you already have a computer that stays on, the same agent costs an estimated ${altTotal}/month.`,
    );
  }
  if (hostId === 'CFG-04') {
    add('note', 'hosting_small_vps_browser', 'A 2–4 GB server will not run browser automation comfortably.');
  }
  if (hostId === 'CFG-01') {
    add('note', 'hosting_sleeps', 'Your agent stops when this machine sleeps. Scheduled work needs a computer that stays on when work is due.');
  }
  if (hostId === 'CFG-03') {
    add('note', 'hosting_payback', '$899 upfront is about 37 months of a $24/month VPS.');
  }
  const fresh = routeByKey(state.route.routeKey)?.freshness;
  if (fresh) add('note', 'route_freshness', `${routeLabel(state.route)}: ${fresh}`);
  const supportingCap = c.supporting_services ?? 0;
  if (total > 0 && supportingCap / total > 0.25) {
    add(
      'warning',
      'supporting_share',
      'At this volume search and tool costs are a large share of your bill — a pricier model won’t fix that.',
    );
  }
  return warnings;
}

export function warningsHTML(state, result) {
  const warnings = warningsFor(state, result);
  if (!warnings.length) return '';
  return warnings
    .map(
      (w) => `<p class="hc-callout ${w.severity === 'warning' ? 'hc-callout-amber' : 'hc-callout-quiet'}" data-hc-warning="${esc(w.code)}">
  ${esc(w.message)}
</p>`,
    )
    .join('\n');
}

/** Subscription panel: routing summary, plan field, pay-back callout. */
export function subscriptionDetailsHTML(state, result) {
  if (!state.subscription.enabled || !state.subscription.planId || !result) return '';
  const plan = planById(state.subscription.planId);
  const planName = planLabel(plan);
  const c = result.cost_usd;
  const interactive = c.interactive_api_equivalent;
  const planPrice = plan?.monthlyPriceUsd ?? 0;
  const creditsNote =
    plan?.includedApiCreditsUsdMonth > 0
      ? `<p class="hc-note">Includes ${esc(formatUsd(plan.includedApiCreditsUsdMonth))} of monthly API credits — separate from plan usage.</p>`
      : '';
  let payback = '';
  if (interactive != null) {
    if (interactive >= planPrice) {
      payback = `<p class="hc-callout hc-callout-purple">Is the subscription worth it? The same conversations would cost an estimated ${esc(formatUsdExact(interactive))} on a premium API model, if token usage stayed the same. <span class="hc-caption">HYPOTHETICAL · same tokens at premium API rates.</span></p>`;
    } else {
      payback = `<p class="hc-callout hc-callout-purple">The plan costs more than your conversations would on the API (~${esc(formatUsdExact(interactive))}). It pays for itself only if you also value the app or other features. <span class="hc-caption">HYPOTHETICAL · same tokens at premium API rates.</span></p>`;
    }
  }
  const apiOnly = computeResults({ ...state, subscription: { ...state.subscription, enabled: false }, hosting: { ...state.hosting, touched: true } });
  const apiOnlyTotal = apiOnly.ok ? formatUsd(apiOnly.result.cost_usd.total_monthly_expected) : '';
  return `<div class="hc-routing">
  <div class="hc-routing-row">
    <div><p class="hc-routing-label">Your conversations</p><p class="hc-routing-sub">Questions and problem-solving</p></div>
    <div class="hc-routing-value"><p><strong>${esc(planName)}</strong></p><p class="hc-routing-alt">Included if covered</p></div>
  </div>
  <div class="hc-routing-row">
    <div><p class="hc-routing-label">Your background work</p><p class="hc-routing-sub">Briefings, checks, upkeep and longer runs</p></div>
    <div class="hc-routing-value"><p><strong>${esc(routeLabel(state.route))}</strong></p><p class="hc-routing-alt">${esc(routeSubLabel(state.route))}</p></div>
  </div>
</div>
<p class="hc-caption">This scenario also routes simple web research to the API.</p>
${creditsNote}
${payback}
${apiOnlyTotal ? `<p class="hc-usage-link"><a href="#compare" data-hc-open="compare">Compare with API-only setup ›</a> <span class="hc-caption">API-only estimate for the same setup: ${esc(apiOnlyTotal)}/month.</span></p>` : ''}`;
}

export function noticeHTML(notices) {
  if (!notices || !notices.length) return '';
  return notices.map((n) => `<p class="hc-notice-line">${esc(n)}</p>`).join('\n');
}

/* -------------------------------------------------------------------------- */
/* V3 power-user mode: copy, controls, engine-backed previews                  */
/* -------------------------------------------------------------------------- */

export const WEEKDAY_LABELS = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
export const WEEKDAY_SHORT = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
export const TIME_ZONE_CHOICES = Object.freeze([
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
]);

function halfHourTimes() {
  const out = [];
  for (let h = 0; h < 24; h += 1) {
    out.push(`${String(h).padStart(2, '0')}:00`);
    out.push(`${String(h).padStart(2, '0')}:30`);
  }
  return out;
}

/** Switch copy that adapts to the selected profile (PRODUCT-SPEC §5.9). */
export function powerSwitchInfo(state) {
  const enabled = powerEnabled(state);
  if (state.profile === 'power_user') {
    return {
      label: 'Power-user questions',
      helper: 'Power-user questions are on for this preset. Pick another profile to hide them.',
      checked: true,
      locked: true,
    };
  }
  if (state.profile === 'autonomous_developer') {
    return {
      label: 'I run extended autonomous work',
      helper: 'Worker queues running for hours, multi-hour projects, overnight or multi-day sprints.',
      checked: enabled,
      locked: false,
    };
  }
  return {
    label: 'Show power-user questions',
    helper:
      'Runtime, queues, sprints, parallel workers, separate models for autonomous work, and DeepSeek pricing windows.',
    checked: enabled,
    locked: false,
  };
}

export function powerSwitchHTML(state) {
  const info = powerSwitchInfo(state);
  return `<div class="hc-switch-row hc-power-switch">
  <label class="hc-switch-label" for="hc-power">${esc(info.label)}</label>
  <input type="checkbox" id="hc-power" class="hc-switch" role="switch" data-hc-field="power-switch"${info.checked ? ' checked' : ''}${info.locked ? ' disabled' : ''} />
</div>
<p class="hc-help">${esc(info.helper)}</p>`;
}

/** Worker bucket, resolved from the profile default when untouched. */
export function powerWorkers(state) {
  return state.power?.workers ?? profileDefaultWorkers(state.profile);
}

/** W09/W10/W11 workload a sprint size selects (PRODUCT-SPEC §6.5.3). */
export function sprintWorkloadIdForSize(sizeKey) {
  const row = DATASET.sprintOptions.sizes.find((s) => s.key === sizeKey) ?? DATASET.sprintOptions.sizes.find((s) => s.key === 'sprint');
  return row.workloadId;
}

export function workersLabel(key) {
  return DATASET.workerBuckets.find((w) => w.key === key)?.label ?? key;
}

/** Units for a workload in the profile preset (0 when the profile has none). */
export function presetWorkloadUnits(profileId, workloadId) {
  return presetRows(profileId)
    .filter((r) => r.workload_id === workloadId)
    .reduce((sum, r) => sum + (Number(r.units_per_month) || 0), 0);
}

/** Resolved queue hours → W09 task count, or null while untouched. */
export function queueAssignment(state) {
  const q = state.power?.queue ?? {};
  if (q.hoursBucket == null && q.hours == null) return null;
  const resolved = queueUnitsForW09(
    {
      hours: q.hours ?? undefined,
      hoursBucket: q.hoursBucket ?? undefined,
      daysPerWeek: q.daysPerWeek,
      fill: q.fill,
    },
    DATASET,
  );
  if (!resolved.valid) return null;
  const profileHasW09 = presetRows(state.profile).some((r) => r.workload_id === 'W09');
  return {
    unitsPerMonth: resolved.unitsPerMonth,
    activeHours: resolved.activeHours,
    daysPerWeek: resolved.daysPerWeek,
    fill: q.fill,
    perDay: resolved.daysPerWeek > 0 ? Math.round((resolved.unitsPerMonth / (resolved.daysPerWeek * 4.33)) * 10) / 10 : 0,
    replaces: profileHasW09 ? presetWorkloadUnits(state.profile, 'W09') : null,
  };
}

/** Resolved sprint controls (size → W09/W10/W11, frequency → units/month). */
export function sprintAssignment(state) {
  const sp = state.power?.sprint ?? {};
  const sizeRow =
    DATASET.sprintOptions.sizes.find((s) => s.key === sp.size) ??
    DATASET.sprintOptions.sizes.find((s) => s.key === 'sprint');
  const workloadId = sizeRow.workloadId;
  const profileDefault = presetWorkloadUnits(state.profile, workloadId);
  const frequency = sp.frequency != null ? Number(sp.frequency) : profileDefault;
  const kindRow = DATASET.sprintOptions.kinds.find((k) => k.key === sp.kind);
  return {
    kind: sp.kind,
    kindLabel: kindRow?.label ?? sp.kind,
    evidence: kindRow?.evidence ?? 'measured',
    evidenceNote: kindRow?.note ?? '',
    size: sizeRow.key,
    sizeLabel: sizeRow.label,
    workloadId,
    durationKey: sp.durationKey,
    durationHours: sp.durationHours,
    frequency,
    profileDefault,
  };
}

/** Frequency option list matching a stored frequency key or custom number. */
function sprintFrequencyKey(state) {
  const sp = state.power?.sprint ?? {};
  if (sp.frequencyKey === 'custom') return 'custom';
  const value = sprintAssignment(state).frequency;
  const row = DATASET.sprintOptions.frequencies.find((f) => Math.abs(f.unitsPerMonth - value) < 1e-9);
  return row?.key ?? 'custom';
}

function projectFrequencyKey(state) {
  const value = state.power?.projects?.frequency;
  if (value == null) return null;
  const row = DATASET.sprintOptions.projectFrequencies.find((f) => Math.abs(f.unitsPerMonth - Number(value)) < 1e-9);
  return row?.key ?? 'custom';
}

/** Model-only DeepSeek pricing-window previews for the current workload. */
export function windowPreviews(state, options = {}) {
  if ((state.route?.provider ?? '') !== 'deepseek') return [];
  const rows = [];
  for (const mode of DATASET.peakModes) {
    const candidate = {
      ...state,
      power: { ...state.power, priceWindow: mode.key, enabled: true },
    };
    if (mode.key === 'schedule' && !state.power?.schedule) continue;
    const computed = computeResults(candidate, options);
    if (!computed.ok) continue;
    rows.push({
      key: mode.key,
      label: mode.label,
      subLine: mode.subLine,
      model: computed.result.cost_usd.llm_api_expected,
      range: { low: computed.result.cost_usd.llm_api_low_p25, high: computed.result.cost_usd.llm_api_high_p90 },
      total: computed.result.cost_usd.total_monthly_expected,
      active: (state.power?.priceWindow ?? 'off_peak') === mode.key,
    });
  }
  return rows;
}

/** Custom-schedule coverage line via the DeepSeek adapter (needs a reference instant). */
export function scheduleCoverageInfo(state, options = {}) {
  if (state.power?.priceWindow !== 'schedule') return null;
  const s = state.power.schedule ?? {};
  if (!Number.isFinite(options.referenceMs)) return null;
  try {
    const resolved = scheduleFrom({
      weekday: s.weekday,
      time: s.time,
      timeZone: s.timeZone,
      referenceMs: options.referenceMs,
      durationHours: s.durationHours,
    });
    return {
      ...resolved,
      startLabel: `${WEEKDAY_SHORT[resolved.weekday]} ${s.time}`,
      endLabel: (() => {
        const end = resolved.startMs + resolved.durationH * 3600 * 1000;
        const days = Math.floor(resolved.durationH / 24);
        const hours = resolved.durationH % 24;
        return `${hours}h later${days > 0 ? ` (+${days}d)` : ''}`;
      })(),
    };
  } catch {
    return null;
  }
}

/**
 * Curated API routes priced for the autonomous workloads (W09–W11) at the
 * current mix, used by the "separate model for autonomous work" control.
 */
export function autonomousModelPreviews(state) {
  const rows = [];
  for (const route of DATASET.curatedRoutes) {
    if (route.tab !== 'api') continue;
    const candidate = {
      ...state,
      power: { ...state.power, autonomousModel: { provider: route.provider, model: route.model, regime: route.regime, routeKey: route.routeKey }, enabled: true },
    };
    const computed = computeResults(candidate);
    if (!computed.ok) continue;
    const autoRows = computed.result.breakdown.filter((r) => ['W09', 'W10', 'W11'].includes(r.workload_id));
    const autoModel = autoRows.reduce((sum, r) => sum + (Number(r.subtotal_expected_usd) || 0), 0);
    rows.push({ route, modelCost: autoModel, total: computed.result.cost_usd.total_monthly_expected });
  }
  return rows;
}

/* ---- V3 section 9: Power-user setup: continuous work -------------------- */

export function powerSetupHTML(state, result, options = {}) {
  const p = state.power ?? {};
  const queue = p.queue ?? {};
  const queueRes = queueAssignment(state);
  const projKey = projectFrequencyKey(state);
  const projFreq = p.projects?.frequency;
  const sp = p.sprint ?? {};
  const sprintRes = sprintAssignment(state);
  const sprintKey = sprintFrequencyKey(state);
  const workers = powerWorkers(state);
  const autoOn = Boolean(p.autonomousModel);
  const autoPreviews = autonomousModelPreviews(state);
  const currentAuto = p.autonomousModel;
  const autoCost = autoPreviews.find((a) => a.route.routeKey === (currentAuto?.routeKey ?? state.route.routeKey));
  const mainRoute = routeLabel(state.route);

  // Per-sprint cost from the W11-style anchor (or the selected size unit).
  const sizeRow = DATASET.activities[sprintRes.workloadId];
  const perSprint = {
    mean: sizeRow?.costMean ?? null,
    p25: sizeRow?.costP25 ?? null,
    p90: sizeRow?.costP90 ?? null,
  };
  const freqRow = DATASET.sprintOptions.frequencies.find((f) => f.key === sprintKey);
  const freqLabel = sprintKey === 'custom' ? `${formatUnits(sprintRes.frequency)} a month` : freqRow?.label ?? 'Never';
  const monthlyFromFreq =
    perSprint.mean != null && Number.isFinite(sprintRes.frequency) ? perSprint.mean * sprintRes.frequency : null;

  const queueBuckets = DATASET.queuePresets.buckets
    .map((b) => `<option value="${esc(b.key)}"${queue.hoursBucket === b.key ? ' selected' : ''}>${esc(b.label)}</option>`)
    .join('\n');
  const daysOptions = [1, 2, 3, 4, 5, 6, 7]
    .map((d) => `<option value="${d}"${Number(queue.daysPerWeek) === d ? ' selected' : ''}>${d}</option>`)
    .join('\n');
  const fillOptions = Object.entries(DATASET.queuePresets.fills)
    .map(([key, fill]) => `<option value="${esc(key)}"${(queue.fill ?? 'usually') === key ? ' selected' : ''}>${esc(fill.label)}</option>`)
    .join('\n');
  const projOptions =
    '<option value="">Same as your profile</option>' +
    DATASET.sprintOptions.projectFrequencies
      .map((f) => `<option value="${esc(f.key)}"${projKey === f.key ? ' selected' : ''}>${esc(f.label)}</option>`)
      .join('') +
    `<option value="custom"${projKey === 'custom' ? ' selected' : ''}>Custom…</option>`;

  const sprintKindOptions = DATASET.sprintOptions.kinds
    .map((k) => `<option value="${esc(k.key)}"${sp.kind === k.key ? ' selected' : ''}>${esc(k.label)}</option>`)
    .join('\n');
  const sprintSizeOptions = DATASET.sprintOptions.sizes
    .map((s) => `<option value="${esc(s.key)}"${sp.size === s.key ? ' selected' : ''}>${esc(s.label)}</option>`)
    .join('\n');
  const sprintDurationOptions = DATASET.sprintOptions.durationsHours
    .map((d) => `<option value="${esc(d.key)}"${sp.durationKey === d.key ? ' selected' : ''}>${esc(d.label)}</option>`)
    .join('\n');
  const sprintFreqOptions =
    DATASET.sprintOptions.frequencies
      .map((f) => `<option value="${esc(f.key)}"${sprintKey === f.key ? ' selected' : ''}>${esc(f.label)}</option>`)
      .join('\n') + `<option value="custom"${sprintKey === 'custom' ? ' selected' : ''}>Custom…</option>`;

  const workerSeg = DATASET.workerBuckets
    .map((w) => {
      const on = workers === w.key;
      return `<label class="hc-seg${on ? ' is-selected' : ''}">
  <input type="radio" name="hc-workers" value="${esc(w.key)}" data-hc-field="workers"${on ? ' checked' : ''} />
  <span>${esc(w.label)}</span>
</label>`;
    })
    .join('\n');

  const autoRoutes = autoPreviews
    .map(({ route, modelCost }) => {
      const on = currentAuto?.routeKey === route.routeKey;
      return `<option value="${esc(route.routeKey)}"${on ? ' selected' : ''}>${esc(route.label)} · ${esc(route.subLine)} — ${esc(formatUsd(modelCost))}/mo for autonomous work</option>`;
    })
    .join('\n');

  return `<section class="hc-section hc-v3-section" id="power-user-setup" aria-labelledby="hc-v3-setup-heading">
  <p class="hc-v3-banner">Your power-user answers are saved. Turn this off and they stop counting toward the total.</p>
  <h2 class="hc-h2" id="hc-v3-setup-heading" tabindex="-1">Power-user setup: continuous work</h2>
  <p class="hc-deck">Most agent bills get big in the middle of long autonomous work — not while the harness sits idle. Answer these the way you actually run.</p>

  <fieldset class="hc-fieldset">
    <legend class="hc-legend">How much of a typical day is your harness actively working?</legend>
    <p class="hc-help">An agent that’s online all day doesn’t necessarily use AI all day. This is time workers are actually churning through a queue.</p>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-pq-hours">Active hours a day</label>
        <select class="hc-select" id="hc-pq-hours" data-hc-field="pq-hours">
          <option value="">Same as your profile</option>
          ${queueBuckets}
          <option value="custom"${queue.hours != null ? ' selected' : ''}>Custom hours…</option>
        </select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-pq-days">Days a week</label>
        <select class="hc-select" id="hc-pq-days" data-hc-field="pq-days">${daysOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-pq-fill">Does the queue run dry between tasks?</label>
        <select class="hc-select" id="hc-pq-fill" data-hc-field="pq-fill">${fillOptions}</select>
      </div>
    </div>
    <div class="hc-field" data-hc-queue-custom${queue.hours != null ? '' : ' hidden'}>
      <label class="hc-label" for="hc-pq-custom">Custom active hours (1–24)</label>
      <input class="hc-input" id="hc-pq-custom" type="number" inputmode="decimal" min="1" max="24" step="0.5" value="${esc(queue.hours ?? '')}" data-hc-field="pq-custom" />
    </div>
    <p class="hc-help hc-help-cost" data-hc-queue-line>${
      queueRes
        ? `≈ ${formatUnits(queueRes.unitsPerMonth)} small tasks a month (about ${formatUnits(queueRes.perDay)} a day on working days).${
            queueRes.replaces != null ? ` Replaces the profile’s ${formatUnits(queueRes.replaces)}.` : ''
          }`
        : 'No queue hours set yet — your profile’s small-task count is used.'
    }</p>
    <p class="hc-caption">Your queue hours resolve to a small-task count at 1 task per working hour, 4.33 weeks a month. This is an assumption — edit the count in the activity editor.</p>
  </fieldset>

  <fieldset class="hc-fieldset">
    <legend class="hc-legend">How often do you start a substantial multi-hour project?</legend>
    <p class="hc-help">One unit is a project board of 10–24 tasks, including retries. A rule of thumb: a half-day to two days of agent work.</p>
    <div class="hc-field">
      <label class="hc-label" for="hc-pr-freq">Multi-hour projects</label>
      <select class="hc-select" id="hc-pr-freq" data-hc-field="pr-freq">${projOptions}</select>
    </div>
    <div class="hc-field" data-hc-pr-custom${projKey === 'custom' ? '' : ' hidden'}>
      <label class="hc-label" for="hc-pr-custom">Projects a month</label>
      <input class="hc-input" id="hc-pr-custom" type="number" inputmode="decimal" min="0" max="200" step="0.1" value="${projFreq != null ? esc(formatUnits(projFreq)) : ''}" data-hc-field="pr-custom" />
    </div>
  </fieldset>

  <fieldset class="hc-fieldset">
    <legend class="hc-legend">Long-running autonomous sprints</legend>
    <p class="hc-help">A multi-hour or overnight project with workers, checkpoints and validation, not a single conversation.</p>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-sp-kind">What kind of work?</label>
        <select class="hc-select" id="hc-sp-kind" data-hc-field="sp-kind">${sprintKindOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sp-size">How big is a typical run?</label>
        <select class="hc-select" id="hc-sp-size" data-hc-field="sp-size">${sprintSizeOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sp-duration">How long does it tend to run?</label>
        <select class="hc-select" id="hc-sp-duration" data-hc-field="sp-duration">${sprintDurationOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sp-freq">How often do you do this?</label>
        <select class="hc-select" id="hc-sp-freq" data-hc-field="sp-freq">${sprintFreqOptions}</select>
      </div>
    </div>
    <div class="hc-field" data-hc-sp-custom${sprintKey === 'custom' ? '' : ' hidden'}>
      <label class="hc-label" for="hc-sp-custom">Sprints a month</label>
      <input class="hc-input" id="hc-sp-custom" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="${esc(formatUnits(sprintRes.frequency))}" data-hc-field="sp-custom" />
    </div>
    <p class="hc-caption">${esc(sprintRes.evidenceNote)} Elapsed hours shape scheduling and capacity, not a price.</p>
    <div class="hc-model-card hc-sprint-pay">
      <div>
        <p class="hc-eyebrow">Estimated model cost per run · estimate</p>
        <p class="hc-model-value">${esc(perSprint.mean != null ? formatUsd(perSprint.mean) : '—')}</p>
      </div>
      <div class="hc-model-range">
        <p class="hc-model-range-value">${esc(perSprint.p25 != null && perSprint.p90 != null ? formatUsdRange(perSprint.p25, perSprint.p90) : '—')}</p>
        <p class="hc-model-range-label">range</p>
      </div>
    </div>
    <p class="hc-help">${esc(freqLabel)} → ${esc(monthlyFromFreq != null ? `${formatUsd(monthlyFromFreq)}/month` : '—')} at this frequency.</p>
    <p class="hc-callout hc-callout-purple">Real example: one 26-hour autonomous coding sprint showed $7.59 on the API dashboard. The account-level reconciliation of the same window was $7.08 and the Hermes-linked worker share was $5.24 — the number depends on scope. A larger or harder job can cost considerably more than the typical estimate.</p>
    <p class="hc-caption">Off-peak baseline from the measured engineering board (4 sprints observed; low confidence). Other work kinds use it as a proxy. Elapsed hours shape scheduling and capacity, not a universal hourly price.</p>
  </fieldset>

  <fieldset class="hc-fieldset">
    <legend class="hc-legend">How many workers run at once on busy days?</legend>
    <div class="hc-seg-group hc-seg-group-4" data-hc-workers>${workerSeg}</div>
    <p class="hc-help">Parallel workers affect capacity and how much can get done. They do not automatically multiply the project bill.</p>
  </fieldset>

  <fieldset class="hc-fieldset">
    <legend class="hc-legend">Do you use a different model for autonomous work?</legend>
    <div class="hc-check-row">
      <input type="checkbox" id="hc-auto-on" data-hc-field="auto-on"${autoOn ? ' checked' : ''} />
      <label for="hc-auto-on">Use a different model for autonomous work</label>
    </div>
    <div class="hc-field" data-hc-auto-field${autoOn ? '' : ' hidden'}>
      <label class="hc-label" for="hc-auto-model">Model for tasks, projects and sprints</label>
      <select class="hc-select" id="hc-auto-model" data-hc-field="auto-model"${autoOn ? '' : ' disabled'}>
        <option value="">Same as your main route (${esc(mainRoute)})</option>
        ${autoRoutes}
      </select>
    </div>
    <p class="hc-help">Conversations and background work stay on ${esc(mainRoute)}. Tasks, projects and sprints run on ${
      currentAuto ? esc(routeLabel(currentAuto)) : 'the same route'
    } — a common split is a stronger model for conversations and DeepSeek for high-volume engineering work.${
      autoCost ? ` Autonomous model cost at this mix: ${esc(formatUsd(autoCost.modelCost))}/mo.` : ''
    }</p>
  </fieldset>
</section>`;
}

/* ---- V3 section 10: When will your workers run? ------------------------- */

export function windowPanelHTML(state, result, options = {}) {
  const isDeepseek = (state.route?.provider ?? '') === 'deepseek';
  if (!isDeepseek) {
    return `<section class="hc-section hc-v3-section" id="worker-windows" aria-labelledby="hc-window-heading">
  <h2 class="hc-h2" id="hc-window-heading" tabindex="-1">When will your workers run?</h2>
  <p class="hc-help">Time-of-day pricing applies to DeepSeek routes only. ${esc(routeLabel(state.route))} is priced the same all day.</p>
</section>`;
  }
  const previews = windowPreviews(state, options);
  const active = state.power?.priceWindow ?? 'off_peak';
  const coverage = scheduleCoverageInfo(state, options);
  const s = state.power?.schedule ?? {};
  const cards = previews
    .map((w) => {
      const on = active === w.key;
      return `<label class="hc-host-row${on ? ' is-selected' : ''}">
  <input type="radio" name="hc-window" value="${esc(w.key)}" data-hc-field="window"${on ? ' checked' : ''} />
  <span class="hc-host-main">
    <span class="hc-host-name">${esc(w.label)}</span>
    <span class="hc-host-sub">${esc(w.subLine)}</span>
  </span>
  <span class="hc-host-price">${esc(formatUsdExact(w.model))}/mo</span>
</label>`;
    })
    .join('\n');

  const weekdayOptions = WEEKDAY_LABELS.map(
    (label, i) => `<option value="${i}"${Number(s.weekday) === i ? ' selected' : ''}>${esc(label)}</option>`,
  ).join('\n');
  const timeOptions = halfHourTimes()
    .map((t) => `<option value="${t}"${s.time === t ? ' selected' : ''}>${t}</option>`)
    .join('\n');
  const tzList = TIME_ZONE_CHOICES.includes(s.timeZone)
    ? TIME_ZONE_CHOICES
    : [s.timeZone, ...TIME_ZONE_CHOICES];
  const tzOptions = tzList.map((tz) => `<option value="${esc(tz)}"${s.timeZone === tz ? ' selected' : ''}>${esc(tz)}</option>`).join('\n');

  const holidayDates = (coverage?.coverage?.holidayDates ?? [])
    .map((h) => (typeof h === 'string' ? h : h?.date))
    .filter(Boolean);
  const uniqueHolidayDates = [...new Set(holidayDates)];
  const holidayNote =
    uniqueHolidayDates.length > 0
      ? ` Includes ${uniqueHolidayDates.join(', ')} (public holiday): those hours are priced off-peak.`
      : coverage?.coverage?.unverifiedHolidayPeriod
        ? ` Holiday coverage is unverified after ${coverage?.coverage?.verifiedThrough ?? coverage?.coverage?.unverifiedFrom ?? 'that date'}; those hours are treated as ordinary weekdays.`
        : '';
  const strip = coverage
    ? `<div class="hc-window-strip" role="img" aria-label="${esc(
        `${coverage.startLabel} → ${coverage.endLabel} (${formatUnits(coverage.durationH)} h): off-peak ${formatUnits(coverage.offPeakHours)} h, peak ${formatUnits(coverage.peakHours)} h, price multiplier ${(1 + coverage.q).toFixed(2)}×, only if token use is spread evenly across the run.${holidayNote}`,
      )}">
  <span class="hc-window-seg hc-window-offpeak" style="width:${(100 - coverage.q * 100).toFixed(1)}%">Off-peak · ${esc(formatUnits(coverage.offPeakHours))}h</span>
  <span class="hc-window-seg hc-window-peak" style="width:${(coverage.q * 100).toFixed(1)}%">Peak · ${esc(formatUnits(coverage.peakHours))}h</span>
</div>
<p class="hc-caption">${esc(coverage.startLabel)} → ${esc(coverage.endLabel)} (${esc(formatUnits(coverage.durationH))} h): off-peak ${esc(formatUnits(coverage.offPeakHours))} h, peak ${esc(formatUnits(coverage.peakHours))} h → ${esc((1 + coverage.q).toFixed(2))}× price multiplier, only if token use is spread evenly across the run.${esc(holidayNote)}</p>`
    : `<p class="hc-caption">Choose a start time and a duration between 1 and 336 hours to see the peak/off-peak split.</p>`;

  return `<section class="hc-section hc-v3-section" id="worker-windows" aria-labelledby="hc-window-heading">
  <h2 class="hc-h2" id="hc-window-heading" tabindex="-1">When will your workers run?</h2>
  <p class="hc-deck">Estimated monthly model spend for the same workload, at each DeepSeek pricing window.</p>
  <fieldset class="hc-plain-fieldset">
    <legend class="hc-sr">DeepSeek pricing window</legend>
    <div data-hc-window-cards>${cards}</div>
  </fieldset>
  <details class="hc-sub-details hc-schedule-details" data-hc-schedule-details${active === 'schedule' ? ' open' : ''}>
    <summary>Custom schedule ›</summary>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-sd-weekday">Starts</label>
        <select class="hc-select" id="hc-sd-weekday" data-hc-field="sd-weekday">${weekdayOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sd-time">Time</label>
        <select class="hc-select" id="hc-sd-time" data-hc-field="sd-time">${timeOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sd-tz">Time zone</label>
        <select class="hc-select" id="hc-sd-tz" data-hc-field="sd-tz">${tzOptions}</select>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-sd-dur">Lasts (hours, 1–336)</label>
        <input class="hc-input" id="hc-sd-dur" type="number" inputmode="numeric" min="1" max="336" step="1" value="${esc(s.durationHours ?? 26)}" data-hc-field="sd-dur" />
      </div>
    </div>
    <div data-hc-schedule-strip>${strip}</div>
  </details>
  <p class="hc-help">Your actual bill depends on the model calls that happen during each window, not just how many hours the harness is online. Mixed pricing spreads token use evenly across the week.</p>
  <p class="hc-help"><a href="/tools/deepseek-usage-windows/" data-resource="deepseek_windows_planner" data-track-placement="cost_calculator">Open the DeepSeek usage-window planner ›</a></p>
</section>`;
}

/* ---- V3 section 11: What a busy month looks like ------------------------ */

export function busyMonthHTML(state, result, options = {}) {
  if (!result) return '';
  const typical = result.cost_usd.total_monthly_expected;
  const busyState = { ...state, view: { scenario: 'busy' } };
  const busy = computeResults(busyState, options);
  const busyTotal = busy.ok ? busy.result.cost_usd.total_monthly_expected : null;
  const busyRange = busy.ok ? busy.result.range_usd : null;
  const isBusy = state.view?.scenario === 'busy';
  const anchors = DATASET.observedActuals?.anchors ?? [];
  const card = (key, title, amount, sub, on) => `<label class="hc-host-row${on ? ' is-selected' : ''}">
  <input type="radio" name="hc-month" value="${esc(key)}" data-hc-field="month"${on ? ' checked' : ''} />
  <span class="hc-host-main">
    <span class="hc-host-name">${esc(title)}</span>
    <span class="hc-host-sub">${esc(sub)}</span>
  </span>
  <span class="hc-host-price">${esc(amount != null ? formatUsdExact(amount) + '/mo' : '—')}</span>
</label>`;
  return `<section class="hc-section hc-v3-section" id="busy-month" aria-labelledby="hc-busy-heading">
  <h2 class="hc-h2" id="hc-busy-heading" tabindex="-1">What a busy month looks like</h2>
  <fieldset class="hc-plain-fieldset">
    <legend class="hc-sr">Monthly pace</legend>
    <div>
      ${card('typical', 'Typical power-user pace', typical, '90-day activity mix used for this estimate.', !isBusy)}
      ${card('busy', 'Busy month', busyTotal, `Illustrative ${DATASET.busyMonth.multiplier}× activity mix; fixed electricity unchanged.`, isBusy)}
    </div>
  </fieldset>
  <p class="hc-caption">Busy-month estimate range: ${esc(busyRange ? formatUsdRange(busyRange.low, busyRange.high) : '—')}/month at off-peak rates. Fixed costs (hosting, electricity, plan) are unchanged.</p>
  <div class="hc-usage">
    <p class="hc-usage-title">How this compares to my usage · MEASURED usage · ESTIMATE at list prices</p>
    <p class="hc-usage-text"><strong>90-day average ~$49/mo</strong> · <strong>December run-rate ~$131/mo</strong> — local model ledgers, excluding subscription and extras. Reconstructed $146.16 over 90 days; $100.83 in the first 23 December days. The recent pace is higher than the historical average.${anchors.length ? '' : ''}</p>
  </div>
</section>`;
}

/* ---- V3 section 13: Will it keep running for hours? --------------------- */

export function capacityPanelHTML(state, result, options = {}) {
  if (!result) return '';
  const workers = powerWorkers(state);
  const workerRow = DATASET.workerBuckets.find((w) => w.key === workers);
  const plan = state.subscription.enabled ? planById(state.subscription.planId) : null;
  const autoCfg = DATASET.fallbackModels[plan?.provider ?? state.route?.provider ?? ''] ?? null;
  const fallbackShare = Number(state.subscription?.fallbackShare ?? 0);
  const fallbackModel = state.subscription?.fallbackModel ?? autoCfg;
  const longestRun = Number(state.power?.sprint?.durationHours ?? 0);
  const hostingId = result.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  const upgradeRow = hostingRow('CFG-02');
  const v3Hosts = ['CFG-02', 'CFG-05', 'CFG-04', 'CFG-07']
    .map((id) => {
      const copy = HOSTING_COPY[id];
      const on = hostingId === id;
      return `<label class="hc-host-row${on ? ' is-selected' : ''}">
  <input type="radio" name="hc-hosting" value="${esc(id)}" data-hc-field="hosting"${on ? ' checked' : ''} />
  <span class="hc-host-main">
    <span class="hc-host-name">${esc(copy.label)}</span>
    <span class="hc-host-sub">${esc(copy.subLine)}</span>
  </span>
  <span class="hc-host-price">${esc(hostingMonthlyDisplay(id))}</span>
</label>`;
    })
    .join('\n');

  const planBlock = plan
    ? `<p class="hc-help"><strong>${esc(planLabel(plan))}</strong> — allowance not published. ${
        longestRun > 5
          ? `A ${esc(formatUnits(longestRun))}-hour run will likely hit a usage window and should pause and resume, or fall back to an API key.`
          : 'Usage comes in windows; long runs may pause until the window resets.'
      }${fallbackShare > 0 && fallbackModel ? ` About ${esc(formatPct(fallbackShare))} of work falling back to ${esc(routeLabel(fallbackModel))} costs extra.` : ''}</p>`
    : `<p class="hc-help">No subscription selected. Long runs depend only on your API route’s rate limits.</p>`;

  const capacityNote =
    state.route?.provider === 'deepseek'
      ? 'DeepSeek publishes 2,500 concurrent requests for Flash; other rate limits are not published.'
      : `Per-model rate limits are not published by ${routeLabel(state.route)}’s provider; check the console. Limits may vary with capacity.`;

  return `<section class="hc-section hc-v3-section" id="will-it-keep-running" aria-labelledby="hc-capacity-heading">
  <h2 class="hc-h2" id="hc-capacity-heading" tabindex="-1">Will it keep running for hours?</h2>
  <p class="hc-deck">A harness running multi-hour jobs and parallel workers has different requirements from a chatbot.</p>
  <div class="hc-usage">
    <p class="hc-usage-title">Parallel workers</p>
    <p class="hc-usage-text"><strong>${esc(workerRow?.label ?? workers)}</strong> workers at once on busy days · rate-limit pressure ${esc(workerRow?.rateLimitPressure ?? 'unknown')}. ${esc(workerRow?.hostingNote ?? '')}. Parallel workers affect capacity, not a per-worker multiplier on the bill.</p>
  </div>
  <p class="hc-help"><strong>Provider limits.</strong> ${esc(capacityNote)}</p>
  ${planBlock}
  <fieldset class="hc-plain-fieldset">
    <legend class="hc-legend">Where should it run?</legend>
    <div data-hc-v3-hosts>${v3Hosts}</div>
    <p class="hc-help">Upgrade path: more RAM and free SSD space before more CPU; a GPU is irrelevant for remote API models. ${esc(upgradeRow?.specs?.storage_measured ?? '')}</p>
  </fieldset>
  <p class="hc-callout hc-callout-purple">My measured setup: a 2018 desktop handled a peak of 18 concurrent Hermes workers. Storage and RAM were the constraints, not a GPU.</p>
  <p class="hc-caption">GPU hardware is unnecessary for remote API models. Costs and recommendations are based on the research snapshot, not a hardware benchmark.</p>
  <p class="hc-usage-link"><a href="#advanced-assumptions" data-hc-open="advanced-assumptions">Edit hosting and supporting costs ›</a></p>
</section>`;
}

/* ---- Advanced assumptions (A05: always inside Customize) ---------------- */

/**
 * Search and supporting services controls (A05: their own Customize group).
 * Active only while the Advanced assumptions switch is on; when it is off the
 * fields are inert and the group says so.
 */
export function supportingPanelHTML(state, result, options = {}) {
  const adv = state.advanced ?? defaultAdvanced();
  const on = adv.enabled === true;
  const supporting = state.supporting ?? {};
  const vol = supporting.volumes ?? {};
  const defaultVolumes = DATASET.supporting.defaults.find((d) => d.profile_id === state.profile) ?? DATASET.supporting.defaults[0] ?? {};
  const volumeDefaults = {
    search_calls: defaultVolumes.web_search_calls_per_month ?? 0,
    extract_calls: defaultVolumes.web_extract_calls_per_month ?? 0,
    images: defaultVolumes.image_generations_per_month ?? 0,
    browser_hours: defaultVolumes.cloud_browser_hours_per_month ?? 0,
    embedding_tokens: defaultVolumes.embedding_tokens_per_month ?? 0,
  };
  const volumeRow = (key, label) =>
    `<div class="hc-field">
  <label class="hc-label" for="hc-adv-vol-${key}">${esc(label)}</label>
  <input class="hc-input" id="hc-adv-vol-${key}" type="number" inputmode="decimal" min="0" step="1" value="${esc(vol[key] ?? volumeDefaults[key])}" data-hc-field="adv-vol-${key}"${on ? '' : ' disabled'} />
</div>`;

  return `<p class="hc-help" data-hc-supporting-note${on ? ' hidden' : ''}>Turn on “Use advanced assumptions” to change these.</p>
  <div class="hc-field">
    <label class="hc-label" for="hc-adv-sup">How should supporting services be priced?</label>
    <select class="hc-select" id="hc-adv-sup" data-hc-field="adv-supporting"${on ? '' : ' disabled'}>
      <option value="default_free_tier"${supporting.mode === 'default_free_tier' ? ' selected' : ''}>Profile volumes, free allowances applied</option>
      <option value="list_price"${supporting.mode === 'list_price' ? ' selected' : ''}>Profile volumes at list price (no free tier)</option>
      <option value="explicit"${supporting.mode === 'explicit' ? ' selected' : ''}>Enter my own usage volumes</option>
      <option value="none"${supporting.mode === 'none' ? ' selected' : ''}>No supporting services</option>
    </select>
  </div>
  <div class="hc-v3-grid" data-hc-sup-volumes${supporting.mode === 'explicit' ? '' : ' hidden'}>
    ${volumeRow('search_calls', 'Web searches / month')}
    ${volumeRow('extract_calls', 'Page extracts / month')}
    ${volumeRow('images', 'Images generated / month')}
    ${volumeRow('browser_hours', 'Cloud browser hours / month')}
    ${volumeRow('embedding_tokens', 'Embedding tokens / month')}
  </div>
  <div class="hc-check-row" data-hc-sup-allow${supporting.mode === 'explicit' ? '' : ' hidden'}>
    <input type="checkbox" id="hc-adv-allow" data-hc-field="adv-allow"${supporting.includeFreeAllowances !== false ? ' checked' : ''}${on ? '' : ' disabled'} />
    <label for="hc-adv-allow">Apply free-tier allowances (first 1,000 searches / extracts)</label>
  </div>
  <p class="hc-caption">Default mode assumes you stay inside the free tiers; the $0 line is shown so the cliff is visible. Free-tier allowances: first 1,000 searches / extracts each month.</p>`;
}

/**
 * Advanced assumptions body (A05: rendered inside the Customize group, no
 * wrapper <details>). Master switch plus model, hosting and fallback overrides.
 */
export function advancedPanelHTML(state, result, options = {}) {
  const adv = state.advanced ?? defaultAdvanced();
  const on = adv.enabled === true;
  const hosting = state.hosting ?? {};
  const watts = hosting.wattsOverride;
  const elecOverride = hosting.electricityOverrideUsd;
  const elecComputed = watts != null ? electricityFromWatts({ watts, rateUsdPerKwh: hosting.kwhRate }, DATASET) : null;
  const pct = adv.cacheShareOverride != null ? Math.round(adv.cacheShareOverride * 1000) / 10 : null;

  return `<div class="hc-adv-body">
    <div class="hc-check-row">
      <input type="checkbox" id="hc-adv-on" data-hc-field="adv-on"${on ? ' checked' : ''} />
      <label for="hc-adv-on">Use advanced assumptions</label>
      </div>
      <p class="hc-help">Off by default. When it’s off, nothing in the other advanced fields affects the estimate.</p>
    <h3 class="hc-h3">Model usage</h3>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-rel">Retry and validation overhead</label>
        <select class="hc-select" id="hc-adv-rel" data-hc-field="adv-reliability"${on ? '' : ' disabled'}>
          <option value="off"${adv.reliability === 'off' ? ' selected' : ''}>Off</option>
          <option value="engineering_15"${adv.reliability === 'engineering_15' ? ' selected' : ''}>Add 15% to engineering work (W09–W11)</option>
        </select>
        <p class="hc-caption">Measured failed attempts and retries add about 15% to engineering work; profile totals already include retries inside projects.</p>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-cache">Cache-hit rate (%)</label>
        <input class="hc-input" id="hc-adv-cache" type="number" inputmode="decimal" min="90" max="99" step="0.1" value="${esc(pct != null ? pct : '')}" placeholder="measured" data-hc-field="adv-cache"${on ? '' : ' disabled'} />
        <p class="hc-caption">Measured 90–98.7% per workload. 98.28% → 95% on coding tasks costs +117%.</p>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-cachewrite">Cache-write share (%)</label>
        <input class="hc-input" id="hc-adv-cachewrite" type="number" inputmode="decimal" min="0" max="100" step="1" value="${esc(Math.round(Number(adv.cacheWriteShare || 0) * 1000) / 10)}" data-hc-field="adv-cachewrite"${on ? '' : ' disabled'} />
        <p class="hc-caption">Only some providers charge for writing to cache; 0 is a lower bound.</p>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-mult">Token multiplier (0.5–2.0)</label>
        <input class="hc-input" id="hc-adv-mult" type="number" inputmode="decimal" min="0.5" max="2" step="0.05" value="${esc(adv.tokenMultiplier ?? 1)}" data-hc-field="adv-tokenmult"${on ? '' : ' disabled'} />
        <p class="hc-caption">Same task, different token use. Shown as ±50% sensitivity, not a point.</p>
      </div>
    </div>
    <h3 class="hc-h3">Hosting and electricity</h3>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-watts">Average watts</label>
        <input class="hc-input" id="hc-adv-watts" type="number" inputmode="decimal" min="0" step="1" value="${watts != null ? esc(watts) : ''}" placeholder="15" data-hc-field="adv-watts"${on ? '' : ' disabled'} />
        <p class="hc-caption">watts ÷ 1000 × 24 × 30.4 × $${esc(DATASET.hosting.electricity.rateUsdPerKwh)}/kWh${elecComputed != null ? ` = ${esc(formatUsd(elecComputed))}/mo` : ''}.</p>
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-elec">Or electricity ($/month)</label>
        <input class="hc-input" id="hc-adv-elec" type="number" inputmode="decimal" min="0" step="0.01" value="${elecOverride != null ? esc(elecOverride) : ''}" placeholder="from host" data-hc-field="adv-elec"${on ? '' : ' disabled'} />
      </div>
      <div class="hc-field">
        <div class="hc-check-row">
          <input type="checkbox" id="hc-adv-own" data-hc-field="adv-own"${hosting.ownershipOptIn ? ' checked' : ''}${on ? '' : ' disabled'} />
          <label for="hc-adv-own">Include hardware purchase in the monthly total</label>
        </div>
        <p class="hc-caption">Amortised over 36 months.</p>
      </div>
    </div>
    <h3 class="hc-h3">Subscription API fallback</h3>
    <div class="hc-v3-grid">
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-fb">If the plan hits its limit, what share of work falls back to the API?</label>
        <select class="hc-select" id="hc-adv-fb" data-hc-field="fallback-share">
          <option value="0"${Number(state.subscription?.fallbackShare) === 0 ? ' selected' : ''}>Nothing — it pauses and resumes</option>
          <option value="0.01"${Number(state.subscription?.fallbackShare) === 0.01 ? ' selected' : ''}>About 1%</option>
          <option value="0.05"${Number(state.subscription?.fallbackShare) === 0.05 ? ' selected' : ''}>About 5%</option>
          <option value="0.1"${Number(state.subscription?.fallbackShare) === 0.1 ? ' selected' : ''}>About 10%</option>
          <option value="custom"${![0, 0.01, 0.05, 0.1].includes(Number(state.subscription?.fallbackShare)) ? ' selected' : ''}>Custom…</option>
        </select>
      </div>
      <div class="hc-field" data-hc-fb-custom${![0, 0.01, 0.05, 0.1].includes(Number(state.subscription?.fallbackShare)) ? '' : ' hidden'}>
        <label class="hc-label" for="hc-adv-fb-custom">Fallback share (%)</label>
        <input class="hc-input" id="hc-adv-fb-custom" type="number" inputmode="decimal" min="0" max="100" step="1" value="${esc(Math.round(Number(state.subscription?.fallbackShare || 0) * 1000) / 10)}" data-hc-field="fallback-custom" />
      </div>
      <div class="hc-field">
        <label class="hc-label" for="hc-adv-fbm">Fallback model</label>
        <select class="hc-select" id="hc-adv-fbm" data-hc-field="fallback-model">
          <option value=""${!state.subscription?.fallbackModel ? ' selected' : ''}>Plan provider’s premium API route</option>
          ${DATASET.curatedRoutes
            .filter((r) => r.tab === 'api')
            .map((r) => `<option value="${esc(r.routeKey)}"${state.subscription?.fallbackModel?.routeKey === r.routeKey ? ' selected' : ''}>${esc(r.label)} · ${esc(r.subLine)}</option>`)
            .join('')}
        </select>
      </div>
    </div>
    <p class="hc-caption">A small fallback share is expensive: 5% of tokens on a 20× priced model nearly doubles an autonomous engineering bill. Pause-and-resume is usually cheaper than fallback.</p>
  </div>`;
}

/** Backwards-compatible name for the Advanced assumptions body. */
export function advancedHTML(state, result, options = {}) {
  return advancedPanelHTML(state, result, options);
}

/**
 * Everything the V3 work container shows: the power-user continuous-work
 * controls. The DeepSeek pricing window and the Advanced assumptions panel are
 * separate Customize groups now (A05), rendered whether or not power mode is on.
 */
export function v3WorkHTML(state, result, options = {}) {
  if (!powerEnabled(state)) return '';
  return powerSetupHTML(state, result, options);
}

/* ---- Breakdown grouped by work type (V3) -------------------------------- */

const V3_GROUPS = Object.freeze([
  {
    key: 'autonomous',
    label: 'Autonomous work',
    workloads: ['W09', 'W10', 'W11'],
    subLabels: { W09: 'Standalone worker tasks', W10: 'Multi-hour projects', W11: 'Overnight / multi-day sprints' },
  },
  { key: 'conversations', label: 'Conversations & everyday questions', workloads: ['W01', 'W02'] },
  { key: 'scheduled', label: 'Scheduled work & memory', workloads: ['W03', 'W04', 'W05'] },
  { key: 'research', label: 'Research & editorial work', workloads: ['W06', 'W07', 'W08'] },
]);

export function groupedBreakdown(result) {
  const rows = (result?.breakdown ?? []).filter((r) => Number(r.units_per_month) > 0 || Number(r.subtotal_expected_usd) > 0);
  const modelTotal = result?.cost_usd?.llm_api_expected || 0;
  return V3_GROUPS.map((group) => {
    const groupRows = rows
      .filter((r) => group.workloads.includes(r.workload_id))
      .sort((a, b) => b.subtotal_expected_usd - a.subtotal_expected_usd);
    const amount = groupRows.reduce((sum, r) => sum + (Number(r.subtotal_expected_usd) || 0), 0);
    return {
      ...group,
      amount,
      share: modelTotal > 0 ? amount / modelTotal : 0,
      rows: groupRows.map((r) => ({
        ...r,
        groupLabel: group.subLabels?.[r.workload_id] ?? activityLabel(r),
      })),
    };
  }).filter((g) => g.rows.length > 0);
}

function groupedBreakdownHTML(state, result) {
  const c = result.cost_usd;
  const groups = groupedBreakdown(result).sort((a, b) => b.amount - a.amount);
  const top = groups[0];
  const summary = top
    ? `The expensive part of this workload is <strong>${esc(top.label.toLowerCase())}</strong> — ${esc(formatPct(top.share))} of the model bill.`
    : 'No activity has a cost yet.';
  const body = groups
    .map((g) => {
      const share = Math.max(0, Math.min(1, g.share));
      const isAuto = g.key === 'autonomous';
      const rows = g.rows
        .map((row) => {
          const covered = row.is_plan_covered === true;
          const sub = covered
            ? `${esc(frequencyPhrase(row.units_per_month))} · included if covered`
            : `${esc(frequencyPhrase(row.units_per_month))} · ${esc(formatPct(Number(row.share_of_model_bill) || 0))} of model bill${row.is_hypothetical ? ' · HYPOTHETICAL' : ''}`;
          return `${isAuto || g.rows.length <= 2 ? `<div class="hc-brow hc-brow-plain">
  <div class="hc-brow-head">
    <span class="hc-brow-label">${esc(row.groupLabel ?? activityLabel(row))}</span>
    <span class="hc-brow-amount">${esc(formatUsd(row.subtotal_expected_usd))}</span>
  </div>
  <p class="hc-brow-sub">${sub}</p>
</div>` : ''}`;
        })
        .join('\n');
      const autoInner = isAuto
        ? `<div class="hc-autobox">${rows}
  <p class="hc-usage-link"><a href="#power-user-setup" data-hc-open="power-user-setup">Adjust autonomous work ›</a></p>
</div>`
        : rows;
      return `<li class="hc-group">
  <div class="hc-brow-head">
    <span class="hc-brow-label">${esc(g.label)}</span>
    <span class="hc-brow-amount">${esc(formatUsd(g.amount))}</span>
  </div>
  <p class="hc-brow-sub">${esc(formatPct(share))} of model bill${isAuto ? ' · retries included inside measured project costs; no separate worker multiplier' : ''}</p>
  <div class="hc-brow-bar" aria-hidden="true"><span style="width:${(share * 100).toFixed(1)}%"></span></div>
  ${autoInner}
</li>`;
    })
    .join('\n');
  return `<p class="hc-deck">${summary}</p>
<div class="hc-model-card">
  <div>
    <p class="hc-eyebrow">Monthly model cost · estimate</p>
    <p class="hc-model-value">${esc(formatUsd(c.llm_api_expected))} <span class="hc-stat-unit">/ mo</span></p>
  </div>
  <div class="hc-model-range">
    <p class="hc-model-range-value">${esc(formatUsdRange(c.llm_api_low_p25, c.llm_api_high_p90))}</p>
    <p class="hc-model-range-label">estimated range</p>
  </div>
</div>
<ol class="hc-brows hc-brows-grouped">
${body}
</ol>
<p class="hc-caption">Grouped estimates rounded independently. Includes retries within measured project costs; no separate worker multiplier.</p>`;
}

/* ---- What-if previews (engine-computed, never typed) -------------------- */

/**
 * Apply a what-if preview to a state (PRODUCT-SPEC §8.4). Pure and shared by
 * the preview computation and the client button, so the quoted number and the
 * applied result always match. Doubling the autonomous workload doubles the
 * power-user controls when those are set, and the stored activity rows otherwise.
 */
export function applyWhatIfState(state, spec) {
  if (!spec) return state;
  if (spec.kind === 'double_autonomous') {
    const power = { ...state.power, touched: { ...state.power.touched } };
    const handled = new Set();
    if (power.touched.queue) {
      const res = queueAssignment(state);
      if (res) {
        const fillMultiplier = DATASET.queuePresets.fills[state.power.queue.fill]?.multiplier ?? 1;
        const target = res.unitsPerMonth * 2;
        const hours = Math.min(24, res.activeHours * 2);
        const days = Math.min(7, Math.max(1, Math.round((target / (hours * DATASET.queuePresets.weeksPerMonth * fillMultiplier)) * 10) / 10));
        power.queue = { ...state.power.queue, hoursBucket: null, hours, daysPerWeek: days };
      }
      handled.add('W09');
    }
    if (power.touched.projects && power.projects.frequency != null) {
      power.projects = { ...power.projects, frequency: Number((power.projects.frequency * 2).toFixed(2)) };
      handled.add('W10');
    }
    if (power.touched.sprint && power.sprint.frequency != null) {
      const workloadId = sprintWorkloadIdForSize(power.sprint.size);
      power.sprint = { ...power.sprint, frequency: Number((power.sprint.frequency * 2).toFixed(2)), frequencyKey: 'custom' };
      handled.add(workloadId);
    }
    const rows = effectiveActivities(state).map((row) => {
      if (!['W09', 'W10', 'W11'].includes(row.workload_id)) return { ...row };
      if (handled.has(row.workload_id)) return { ...row };
      return { ...row, units_per_month: Number(row.units_per_month) * 2, source: 'edit', edited: true };
    });
    return { ...state, activities: rows, power };
  }
  if (spec.kind === 'autonomous_model') {
    const curated = routeByKey(spec.routeKey);
    if (!curated) return state;
    return {
      ...state,
      power: {
        ...state.power,
        autonomousModel: { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey },
        touched: { ...state.power.touched, model: true },
      },
    };
  }
  if (spec.kind === 'route') {
    const curated = routeByKey(spec.routeKey);
    if (!curated) return state;
    return { ...state, route: { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey } };
  }
  if (spec.kind === 'hosting') {
    return { ...state, hosting: { ...state.hosting, id: spec.id, touched: true, ownershipOptIn: false } };
  }
  if (spec.kind === 'window') {
    return {
      ...state,
      power: { ...state.power, priceWindow: spec.window, touched: { ...state.power.touched, window: true } },
    };
  }
  return state;
}

function autonomousModelIsDeepSeekOffPeak(state) {
  const am = state.power?.autonomousModel;
  if (!am || !am.provider) return false;
  return am.provider === 'deepseek' && am.model === 'deepseek-flash' && (am.regime ?? 'off_peak') === 'off_peak';
}

/**
 * Engine-computed "ways to lower this bill" cards (CD-4.16–4.18, §7.4).
 * Every card quotes the total monthly estimate on both sides, drops any card
 * that would not change the total by at least $1, drops suggestions the state
 * already satisfies, dedupes by candidate total (keeping the earlier key in the
 * documented order) and returns at most two cards.
 */
export function whatIfs(state, result) {
  if (!result) return [];
  const candidates = [];
  const totalNow = Number(result.cost_usd.total_monthly_expected || 0);
  const powerOn = powerEnabled(state);
  const autoRows = (result.breakdown ?? []).filter((r) => AUTONOMOUS_WORKLOADS.includes(r.workload_id) && Number(r.units_per_month) > 0);
  const add = (key, label, text, apply, candidateTotal) =>
    candidates.push({ key, label, text, apply, total: Number(candidateTotal || 0) });
  const totalPhrase = (candidateTotal) =>
    `${formatUsdWhole(totalNow)} → ${formatUsdWhole(candidateTotal)} a month`;

  if (autoRows.length) {
    const doubledState = applyWhatIfState(state, { kind: 'double_autonomous' });
    const doubled = computeResults(doubledState);
    if (doubled.ok) {
      const label = 'Double just your autonomous workload';
      add(
        'double_autonomous',
        label,
        `${label}: ${totalPhrase(doubled.result.cost_usd.total_monthly_expected)} (same prices, twice the autonomous work).`,
        { kind: 'double_autonomous' },
        doubled.result.cost_usd.total_monthly_expected,
      );
    }
  }

  if (autoRows.length && (state.route.provider !== 'deepseek' || state.route.regime !== 'off_peak') && !autonomousModelIsDeepSeekOffPeak(state)) {
    const candidate = {
      ...state,
      power: { ...state.power, autonomousModel: { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', routeKey: 'deepseek-flash' }, enabled: true },
    };
    const computed = computeResults(candidate);
    if (computed.ok) {
      const label = 'Run autonomous work on DeepSeek V4.1 Flash off-peak';
      add(
        'autonomous_offpeak',
        label,
        `${label}: ${totalPhrase(computed.result.cost_usd.total_monthly_expected)} (same tokens held constant).`,
        { kind: 'autonomous_model', routeKey: 'deepseek-flash' },
        computed.result.cost_usd.total_monthly_expected,
      );
    }
  }

  if (state.route.provider === 'deepseek' && state.route.regime !== 'off_peak') {
    const candidate = { ...state, route: { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', routeKey: 'deepseek-flash' } };
    const computed = computeResults(candidate);
    if (computed.ok) {
      const label = 'Move every job to DeepSeek off-peak hours';
      add(
        'all_offpeak',
        label,
        `${label}: ${totalPhrase(computed.result.cost_usd.total_monthly_expected)} (same tokens held constant).`,
        { kind: 'route', routeKey: 'deepseek-flash' },
        computed.result.cost_usd.total_monthly_expected,
      );
    }
  }

  const hostId = result.hosting_detail?.hosting_id;
  if (hostId && !['CFG-01', 'CFG-02'].includes(hostId)) {
    const candidate = { ...state, hosting: { ...state.hosting, id: 'CFG-02', touched: true, ownershipOptIn: false } };
    const computed = computeResults(candidate);
    if (computed.ok) {
      const label = 'Move to the computer you already have';
      add(
        'cheaper_host',
        label,
        `${label}: ${totalPhrase(computed.result.cost_usd.total_monthly_expected)} (same tokens held constant).`,
        { kind: 'hosting', id: 'CFG-02' },
        computed.result.cost_usd.total_monthly_expected,
      );
    }
  }

  if (powerOn && state.route.provider === 'deepseek' && (state.power?.priceWindow ?? 'off_peak') === 'off_peak') {
    const candidate = { ...state, power: { ...state.power, priceWindow: 'mixed_uniform', enabled: true } };
    const computed = computeResults(candidate);
    if (computed.ok) {
      const label = 'If workers ran through peak and off-peak all week';
      add(
        'all_offpeak_continuous',
        label,
        `${label}: ${totalPhrase(computed.result.cost_usd.total_monthly_expected)} (uniform weekly pricing assumption, same tokens held constant).`,
        { kind: 'window', window: 'mixed_uniform' },
        computed.result.cost_usd.total_monthly_expected,
      );
    }
  }

  if (state.route.provider !== 'deepseek' && state.route.provider !== 'local') {
    const candidate = { ...state, route: { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', routeKey: 'deepseek-flash' } };
    const computed = computeResults(candidate);
    if (computed.ok) {
      const label = 'Run the same work on DeepSeek V4.1 Flash off-peak';
      add(
        'cheaper_model',
        label,
        `${label}: ${totalPhrase(computed.result.cost_usd.total_monthly_expected)} (same tokens held constant).`,
        { kind: 'route', routeKey: 'deepseek-flash' },
        computed.result.cost_usd.total_monthly_expected,
      );
    }
  }

  /* No-change guard (§7.4): a suggestion must move the total by at least $1. */
  const meaningful = candidates.filter((item) => Math.abs(item.total - totalNow) >= 1);
  /* Dedupe by candidate total to the cent, keeping the earlier key. */
  const seen = new Set();
  const unique = [];
  for (const item of meaningful) {
    const cents = comparisonCents(item.total);
    if (seen.has(cents)) continue;
    seen.add(cents);
    unique.push({ key: item.key, label: item.label, text: item.text, apply: item.apply, total: item.total });
  }
  return unique.slice(0, 2);
}

export function whatIfHTML(state, result) {
  const items = whatIfs(state, result);
  if (!items.length) return '';
  return items
    .map(
      (item) => `<div class="hc-whatif" data-hc-whatif-card="${esc(item.key)}">
  <p class="hc-whatif-text">${esc(item.text)}</p>
  <button type="button" class="hc-linkbtn" data-hc-whatif="${esc(item.key)}" data-hc-whatif-apply="${esc(JSON.stringify(item.apply))}">Apply · ${esc(item.label)}</button>
</div>`,
    )
    .join('\n');
}

/** "Explore other scenarios" block (CD-4.16) — empty when no card survives. */
export function whatIfBlockHTML(state, result) {
  const cards = whatIfHTML(state, result);
  if (!cards) return '';
  return `<h3 class="hc-sub-heading">Explore other scenarios</h3>
<div class="hc-whatifs" data-hc-whatifs>
${cards}
</div>`;
}

/* ---- Four dimension cards (COST · CAPACITY · CAPABILITY · INFRASTRUCTURE) */

const WORKLOAD_CATEGORY = Object.freeze({
  W01: 'C01', W02: 'C01',
  W03: 'C02', W04: 'C03', W05: 'C04',
  W06: 'C05', W07: 'C06', W08: 'C07',
  W09: 'C08', W10: 'C08', W11: 'C09',
  W12: 'C10', W13: 'C10',
});

const LAYER_LABEL = Object.freeze({
  model: 'model capability',
  provider_access: 'provider access',
  capacity: 'capacity and rate limits',
  framework: 'harness support',
  none: '',
});

export function dominantWorkloadCategories(result, limit = 2) {
  const totals = new Map();
  for (const row of result?.breakdown ?? []) {
    const cat = WORKLOAD_CATEGORY[row?.workload_id];
    if (!cat) continue;
    totals.set(cat, (totals.get(cat) ?? 0) + (Number(row.subtotal_expected_usd) || 0));
  }
  return [...totals.entries()]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([workloadId, amount]) => {
      const wl = DATASET.suitability.workloads.find((w) => w.workloadId === workloadId);
      return { workloadId, name: wl?.name ?? workloadId, amount };
    });
}

export function suitabilityOptionForRoute(route) {
  if (!route) return null;
  if (route.provider === 'local') return 'local-20-35b';
  const exact = DATASET.models.find((m) => m.provider === route.provider && m.model === route.model && m.suitabilityOptionId);
  if (exact) return exact.suitabilityOptionId;
  const lower = String(route.model ?? '').toLowerCase();
  const ci = DATASET.models.find(
    (m) => m.provider === route.provider && String(m.model ?? '').toLowerCase() === lower && m.suitabilityOptionId,
  );
  return ci?.suitabilityOptionId ?? null;
}

function costCard(state, result) {
  const c = result.cost_usd;
  const total = c.total_monthly_expected || 0;
  const model = c.llm_api_expected || 0;
  const verdict = model < 10 ? 'Model costs under $10/month' : `Model costs about ${formatUsd(model)}/month`;
  const elecShare = total > 0 ? c.electricity / total : 0;
  const hostingShare = total > 0 ? (c.hosting || 0) / total : 0;
  let support;
  if (hostingShare >= 0.4) support = `Hosting is ${formatPct(hostingShare)} of your monthly bill.`;
  else if (elecShare >= 0.25 && elecShare <= 0.45) support = 'Electricity is about a third of the total.';
  else if ((c.supporting_services || 0) > 0) support = `Supporting services add ${formatUsd(c.supporting_services)} a month.`;
  else support = `Electricity is ${formatUsd(c.electricity)} a month.`;

  const rows = (result.breakdown ?? []).filter((r) => Number(r.units_per_month) > 0).sort((a, b) => b.subtotal_expected_usd - a.subtotal_expected_usd).slice(0, 3);
  const levers = rows
    .map((r) => `<li>${esc(activityLabel(r))} — ${esc(formatUsd(r.subtotal_expected_usd))} (${esc(formatPct(Number(r.share_of_model_bill) || 0))} of the model bill)</li>`)
    .join('');
  const detail = `<ul class="hc-dim-list">${levers}</ul>
<p>Cache-hit share, the model you route high-volume work to, and whether a plan covers your conversations move the bill most. Time-of-day pricing on DeepSeek is at most +20.8%.</p>
<p>Excluded: taxes, cache writes where the provider charges them, and quality differences beyond the capability verdict.</p>`;
  return { key: 'cost', eyebrow: 'Cost', verdict, support, detail };
}

function capacityCard(state, result) {
  const plan = state.subscription.enabled ? planById(state.subscription.planId) : null;
  const workers = powerWorkers(state);
  const workerRow = DATASET.workerBuckets.find((w) => w.key === workers);
  const route = state.route ?? {};
  const providerName = routeLabel(route);
  const atRisk = routeByKey(route.routeKey)?.atRisk === true;
  let verdict;
  let support;
  if (atRisk) {
    verdict = 'Not a durable contract';
    support = 'Third-party use of this plan may be restricted; keep an API key configured as a fallback.';
  } else if (plan) {
    verdict = 'May pause between usage windows';
    support = 'Usage comes in 5-hour and weekly windows; long runs should pause and resume, or fall back to an API key.';
  } else if (route.provider === 'deepseek') {
    const elevated = ['5_9', '10plus'].includes(workers);
    verdict = elevated && powerEnabled(state) ? 'Parallel workers may hit concurrency limits' : 'Likely sufficient';
    support = elevated && powerEnabled(state)
      ? 'DeepSeek publishes 2,500 concurrent requests for Flash; other rate limits are not published.'
      : 'Other rate limits are not published. Estimate, not a guarantee.';
  } else {
    verdict = 'Limits not published by the provider';
    support = `Per-model rate limits are not published by ${providerName}’s provider; check the console.`;
  }
  const planLines = DATASET.rateLimits
    .filter((r) => (route.provider === 'deepseek' ? r.provider === 'deepseek' : r.provider === route.provider))
    .slice(0, 4)
    .map((r) => `<li>${esc(r.metric.replace(/_/g, ' '))}: ${esc(r.value ?? 'not published')} ${esc(r.unit ?? '')}${r.window ? ` · ${esc(r.window)}` : ''} (${esc(r.documentedStatus ?? 'unknown')})</li>`)
    .join('');
  const fallbackShare = Number(state.subscription?.fallbackShare ?? 0);
  const fallbackModel = state.subscription?.fallbackModel ?? (plan ? DATASET.fallbackModels[plan.provider] : null);
  const fallbackLine =
    fallbackShare > 0 && fallbackModel
      ? `<p>Fallback: about ${esc(formatPct(fallbackShare))} of work to ${esc(routeLabel(fallbackModel))} costs extra (engine blended).</p>`
      : '';
  const detail = `${planLines ? `<ul class="hc-dim-list">${planLines}</ul>` : ''}
${plan ? '<p>This plan does not publish a fixed token allowance; capacity is not comparable to an API rate card.</p>' : ''}
${fallbackLine}
<p>Capacity verdicts use the research’s published limits only. Unknown limits stay unknown — never “likely sufficient”.</p>`;
  return { key: 'capacity', eyebrow: 'Capacity', verdict, support, detail };
}

function capabilityCard(state, result) {
  const optionId = suitabilityOptionForRoute(state.route);
  const limit = powerEnabled(state) ? 3 : 2;
  const cats = dominantWorkloadCategories(result, limit);
  if (!optionId || !cats.length) {
    return {
      key: 'capability',
      eyebrow: 'Capability',
      verdict: 'Insufficient evidence',
      support: 'Not validated for this work — test it on 10 of your own tasks before relying on it.',
      detail: '<p>No capability study covers this route and workload combination in the research snapshot.</p>',
    };
  }
  const matrix = DATASET.suitability.matrix[optionId] ?? {};
  const cells = cats.map((c) => ({ ...c, cell: matrix[c.workloadId] ?? null })).filter((c) => c.cell);
  if (!cells.length) {
    return {
      key: 'capability',
      eyebrow: 'Capability',
      verdict: 'Insufficient evidence',
      support: 'Not validated for this work — test it on 10 of your own tasks before relying on it.',
      detail: '<p>No capability cell exists for the dominant workload and this route.</p>',
    };
  }
  const top = cells[0];
  const label = top.cell.suitability;
  let verdict;
  if (label === 'Well suited' && top.workloadId === 'C01') verdict = 'Well suited to everyday tasks';
  else if (label === 'Well suited') verdict = `Well suited to ${top.name.toLowerCase()}`;
  else verdict = `${label} for ${top.name.toLowerCase()}`;
  const layer = top.cell.constraintLayer ?? 'none';
  const bits = [`${capitalize(top.cell.confidence ?? 'medium')} confidence`];
  if (label === 'Adequate') bits.push('harder work may need a stronger model');
  if (layer !== 'none' && LAYER_LABEL[layer]) bits.push(`binding limit: ${LAYER_LABEL[layer]}`);
  const support = `${bits.join(' · ')}.`;
  const detailRows = cells
    .map(
      (c) => `<li><strong>${esc(c.name)}</strong> — ${esc(c.cell.suitability)} · ${esc(c.cell.confidence)} confidence${
        c.cell.constraintLayer && c.cell.constraintLayer !== 'none' ? ` · binding limit: ${esc(LAYER_LABEL[c.cell.constraintLayer] ?? c.cell.constraintLayer)}` : ''
      }<br /><span class="hc-caption">${esc(c.cell.rationale ?? '')}</span></li>`,
    )
    .join('');
  const insufficient = cells.some((c) => c.cell.suitability === 'Insufficient evidence')
    ? '<p>Not validated for this work — test it on 10 of your own tasks before relying on it.</p>'
    : '';
  const detail = `<ul class="hc-dim-list">${detailRows}</ul>${insufficient}
<p>This is a suitability judgement from dated evidence, not a numerical quality ranking. A pricing comparison holds tokens constant; it is not a benchmark.</p>`;
  return { key: 'capability', eyebrow: 'Capability', verdict, support, detail };
}

function infrastructureCard(state, result) {
  const hd = result.hosting_detail ?? {};
  const hostId = hd.hosting_id ?? resolvedHostingId(state);
  const row = hostingRow(hostId);
  const home = ['CFG-01', 'CFG-02'].includes(hostId);
  const hasScheduled = (result.breakdown ?? []).some((r) => ['W03', 'W04', 'W05'].includes(r.workload_id) && Number(r.units_per_month) > 0);
  let verdict;
  let support;
  if (home) {
    verdict = 'You probably don’t need new hardware';
    support = hasScheduled ? 'Keep your computer on for scheduled tasks.' : 'Run the agent while you are at the machine.';
  } else if (hostId === 'CFG-03' || hostId === 'CFG-06') {
    verdict = 'Buying hardware only pays back over time';
    support = hostId === 'CFG-03' ? '$899 upfront is about 37 months of a $24/month VPS.' : 'A local GPU rig does not pay back at single-user API spend.';
  } else if (hostId === 'CFG-04') {
    verdict = 'A small VPS is enough for light schedules';
    support = '2 vCPU / 4 GB will not run browser automation comfortably.';
  } else {
    verdict = 'Hosting is the biggest line you can move';
    support = `Hosting is ${formatUsd(hd.total_monthly_usd ?? 0)} a month.`;
  }
  const specs = row?.specs ?? {};
  const detail = `<ul class="hc-dim-list">
<li><strong>${esc(row?.configuration ?? hostId)}</strong></li>
${specs.cpu ? `<li>CPU: ${esc(specs.cpu)}</li>` : ''}
${specs.ram_gb != null ? `<li>RAM: ${esc(specs.ram_gb)} GB</li>` : ''}
${specs.storage_measured ? `<li>${esc(specs.storage_measured)}</li>` : ''}
${row?.parallelWorkerCapacity?.estimate ? `<li>Parallel workers: ${esc(row.parallelWorkerCapacity.estimate)}</li>` : ''}
${row?.browserAutomation ? `<li>Browser automation: ${esc(row.browserAutomation)}</li>` : ''}
</ul>
<p>Upgrade path: more RAM and free disk space before more CPU; a GPU is irrelevant for remote API models. Disk: a busy agent produced 43 GB of state in 6–9 months.</p>`;
  return { key: 'infrastructure', eyebrow: 'Infrastructure', verdict, support, detail };
}

function capitalize(value) {
  const s = String(value ?? '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** The four dimension cards in their fixed order (PRODUCT-SPEC §8.2). */
export function dimensionCards(state, result) {
  if (!result) return [];
  return [costCard(state, result), capacityCard(state, result), capabilityCard(state, result), infrastructureCard(state, result)];
}

export function dimensionCardsHTML(state, result) {
  if (!result) return '';
  const cards = dimensionCards(state, result);
  return `<div class="hc-dims" data-hc-dims>
${cards
  .map(
    (card) => `<details class="hc-dim" data-hc-dim="${esc(card.key)}">
  <summary class="hc-dim-summary">
    <span class="hc-dim-eyebrow">${esc(card.eyebrow)}</span>
    <span class="hc-dim-verdict">${esc(card.verdict)}</span>
    <span class="hc-dim-support">${esc(card.support)}</span>
  </summary>
  <div class="hc-dim-body">${card.detail}</div>
</details>`,
  )
  .join('\n')}
</div>`;
}

/* ---- Provider comparison centerpiece (A04) ------------------------------ */

const COMPARE_WINDOW_LABELS = Object.freeze({
  off_peak: 'off-peak',
  peak: 'peak hours',
  mixed_uniform: 'mixed hours',
  schedule: 'custom schedule',
});

const COMPARE_EVIDENCE_NOTE =
  'HYPOTHETICAL = the same tokens priced at another model. CONDITIONAL = assumes a plan covers conversation work (plans don’t publish allowances).';
const COMPARE_LOCAL_NOTE =
  'Local model: no API fee. Needs a GPU you host — not included unless you add it under Customize my setup.';
const COMPARE_QUALIFICATION =
  'Token use is held constant and no model is marked "best". A price comparison is not a test of how well a model does the work.';

/** Curated route record → the route object the engine expects. */
function comparisonRoute(routeKey) {
  const curated = routeByKey(routeKey);
  if (!curated) return null;
  return { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
}

/** The DeepSeek pricing window the current state actually prices on. */
function deepseekWindowFor(state) {
  if (powerEnabled(state)) return state.power?.priceWindow ?? 'off_peak';
  return state.route?.regime === 'peak' ? 'peak' : 'off_peak';
}

/** Row title: "DeepSeek V4.1 Flash · off-peak", "GPT-6 Luna · OpenAI". */
function comparisonRouteTitle(route, state, explicitWindow = null) {
  const curated = route?.routeKey ? routeByKey(route.routeKey) : null;
  const label = curated?.label ?? routeLabel(route);
  if ((route?.provider ?? '') === 'deepseek') {
    const win = explicitWindow ?? deepseekWindowFor(state);
    return `${label} · ${COMPARE_WINDOW_LABELS[win] ?? 'off-peak'}`;
  }
  if ((route?.provider ?? '') === 'local') return label;
  const sub = curated?.subLine ?? routeSubLabel(route);
  const providerShort = String(sub).split(' · ')[0].replace(/ API$/, '');
  return providerShort ? `${label} · ${providerShort}` : label;
}

const comparisonCents = (value) => Math.round(Number(value) * 100);

/** Ratio text for CD-5.5: one decimal under 10×, whole number at 10× and above. */
function comparisonRatioText(ratio) {
  const n = ratio >= 1 ? ratio : 1 / ratio;
  if (n >= 10) return String(Math.round(n));
  return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '');
}

/** "about the same" inside ±10%, otherwise "{n}× more" / "{n}× less". */
function comparisonDelta(total, currentTotal) {
  if (!(currentTotal > 0) || !Number.isFinite(total)) return '';
  const ratio = total / currentTotal;
  if (Math.abs(ratio - 1) < 1e-9) return '';
  if (ratio >= 0.9 && ratio <= 1.1) return 'about the same';
  return ratio > 1 ? `${comparisonRatioText(ratio)}× more` : `${comparisonRatioText(1 / ratio)}× less`;
}

function comparisonFootnote(labels) {
  const unique = [...new Set(labels.filter(Boolean))];
  if (!unique.length) return '';
  if (unique.length === 1) return `Same estimate as ${unique[0]}`;
  return `Same estimate as ${unique[0]} and ${unique.length - 1} more`;
}

/**
 * The provider comparison rows for the selected workload (REDESIGN-SPEC §5.2).
 * Every route is priced on the same tokens: other models through
 * `compareModelRoutes`, window and plan rows through a copy of the state.
 * Returns `{ rows, all }` — the up-to-six visible bar rows (sorted ascending by
 * exact total, whole dollars for the bar table) and the all-routes detail rows.
 */
export function comparisonRows(state, result) {
  if (!state || !result) return { rows: [], all: [] };
  const currentTotal = result.cost_usd.total_monthly_expected;
  const currentCents = comparisonCents(currentTotal);
  const curRoute = state.route ?? {};
  const curIsDeepSeek = (curRoute.provider ?? '') === 'deepseek';
  const curWindow = curIsDeepSeek ? deepseekWindowFor(state) : null;
  const plan = state.subscription?.enabled ? planById(state.subscription.planId) : null;

  const candidates = [];
  const seen = new Map();
  const add = (row) => {
    const cents = comparisonCents(row.total);
    const prior = seen.get(cents);
    row.hidden = false;
    row.dupes = [];
    if (prior) {
      row.hidden = true;
      prior.dupes.push(row);
    } else {
      seen.set(cents, row);
    }
    candidates.push(row);
    return row;
  };
  const visible = () => candidates.filter((r) => !r.hidden);

  const repriced = (routeKey) => {
    const curated = routeByKey(routeKey);
    if (!curated) return null;
    try {
      const base = computeResults(state);
      if (!base.ok || !base.config) return null;
      const cmp = compareModelRoutes(
        base.config,
        [{ provider: curated.provider, model: curated.model, regime: curated.regime }],
        DATASET,
      );
      const row = cmp.rows[0];
      if (!row) return null;
      return { total: row.result.cost_usd.total_monthly_expected, range: row.result.range_usd };
    } catch {
      return null;
    }
  };

  const windowRow = (routeKey, windowKey) => {
    try {
      const route = comparisonRoute(routeKey);
      if (!route) return null;
      const computed = computeResults({ ...state, route, power: { ...state.power, priceWindow: windowKey } });
      if (!computed.ok) return null;
      return { total: computed.result.cost_usd.total_monthly_expected, range: computed.result.range_usd };
    } catch {
      return null;
    }
  };

  /* 1 · the visitor's current selection */
  add({
    key: 'current',
    title: comparisonRouteTitle(curRoute, state),
    label: routeLabel(curRoute),
    sub: '',
    total: currentTotal,
    range: result.range_usd,
    evidence: plan ? 'CONDITIONAL' : 'ESTIMATE',
    current: true,
    routeKey: curRoute.routeKey ?? null,
    route: curRoute,
  });

  /* 2 · the other DeepSeek window (peak when off-peak is selected) */
  const contrastKey = curIsDeepSeek && curWindow === 'off_peak' ? 'deepseek-flash-peak' : 'deepseek-flash';
  const contrastWindow = contrastKey === 'deepseek-flash-peak' ? 'peak' : 'off_peak';
  if (!(curIsDeepSeek && curWindow === contrastWindow)) {
    const w = windowRow(contrastKey, contrastWindow);
    const route = comparisonRoute(contrastKey);
    if (w && route) {
      add({
        key: 'deepseek_contrast',
        title: comparisonRouteTitle(route, state, contrastWindow),
        label: routeByKey(contrastKey)?.label ?? 'DeepSeek V4.1 Flash',
        sub: contrastWindow === 'peak' ? 'Same work in peak pricing windows.' : 'Same work in off-peak pricing windows.',
        total: w.total,
        range: w.range,
        evidence: 'ESTIMATE',
        routeKey: contrastKey,
        route,
      });
    }
  }

  /* 3 · DeepSeek mixed-hours window (power workloads only) */
  if (powerEnabled(state) && curIsDeepSeek && curWindow !== 'mixed_uniform') {
    try {
      const computed = computeResults({ ...state, power: { ...state.power, priceWindow: 'mixed_uniform', enabled: true } });
      const route = { ...comparisonRoute('deepseek-flash'), routeKey: 'deepseek-flash-mixed' };
      if (computed.ok) {
        add({
          key: 'deepseek_mixed',
          title: 'DeepSeek V4.1 Flash · mixed hours',
          label: 'DeepSeek V4.1 Flash',
          sub: 'Work spread evenly across peak and off-peak hours all week.',
          total: computed.result.cost_usd.total_monthly_expected,
          range: computed.result.range_usd,
          evidence: 'ESTIMATE',
          routeKey: 'deepseek-flash-mixed',
          route,
        });
      }
    } catch {
      /* mixed-hours row omitted when it cannot be priced */
    }
  }

  /* 4–5 · cheapest non-DeepSeek reference and the premium reference */
  for (const key of ['gpt-6-luna', 'gpt-6-2-sol']) {
    if (curRoute.routeKey === key) continue;
    const rp = repriced(key);
    const route = comparisonRoute(key);
    if (!rp || !route) continue;
    add({
      key,
      title: comparisonRouteTitle(route, state),
      label: routeByKey(key)?.label ?? key,
      sub: '',
      total: rp.total,
      range: rp.range,
      evidence: 'HYPOTHETICAL',
      routeKey: key,
      route,
    });
  }

  /* 6 · subscription-plus-API, or the same setup without the plan */
  if (state.subscription?.enabled) {
    try {
      const apiOnly = computeResults({ ...state, subscription: { ...state.subscription, enabled: false } });
      if (apiOnly.ok && Math.abs(apiOnly.result.cost_usd.total_monthly_expected - currentTotal) >= 1) {
        add({
          key: 'api_only',
          title: 'Same setup without your plan',
          label: 'Same setup without your plan',
          sub: 'API-only pricing for the same work.',
          total: apiOnly.result.cost_usd.total_monthly_expected,
          range: apiOnly.result.range_usd,
          evidence: 'ESTIMATE',
          routeKey: null,
          route: null,
        });
      }
    } catch {
      /* api-only row omitted when it cannot be priced */
    }
  } else {
    try {
      const plusPlanId = state.subscription?.planId ?? 'openai-plus-plan';
      const plusPlan = planById(plusPlanId);
      const price = Number(plusPlan?.monthlyPriceUsd ?? 0);
      const plus = computeResults({
        ...state,
        subscription: { ...state.subscription, enabled: true, planId: plusPlanId, alreadyPaid: true },
      });
      const interactive = plus.ok ? Number(plus.result.cost_usd.interactive_api_equivalent ?? 0) : 0;
      if (plus.ok && plusPlan && interactive >= price) {
        add({
          key: 'subscription',
          title: `${planLabel(plusPlan)} + ${routeLabel(curRoute)}`,
          label: `${planLabel(plusPlan)} + ${routeLabel(curRoute)}`,
          sub: 'If your plan covers conversation work; autonomous work stays on the API.',
          total: plus.result.cost_usd.total_monthly_expected,
          range: plus.result.range_usd,
          evidence: 'CONDITIONAL',
          routeKey: null,
          route: null,
        });
      }
    } catch {
      /* plan row omitted when it cannot be priced */
    }
  }

  /* 7 · mid reference only when the list is still short */
  if (visible().length < 6 && curRoute.routeKey !== 'glm-5-3-flash') {
    const rp = repriced('glm-5-3-flash');
    const route = comparisonRoute('glm-5-3-flash');
    if (rp && route) {
      add({
        key: 'glm-5-3-flash',
        title: comparisonRouteTitle(route, state),
        label: routeByKey('glm-5-3-flash')?.label ?? 'GLM-5.3 Flash',
        sub: '',
        total: rp.total,
        range: rp.range,
        evidence: 'HYPOTHETICAL',
        routeKey: 'glm-5-3-flash',
        route,
      });
    }
  }

  /* All-route totals (used for the details table and to fill the last row) */
  const totalsByKey = {};
  const rangesByKey = {};
  for (const curated of DATASET.curatedRoutes) {
    if (curated.routeKey === curRoute.routeKey) {
      totalsByKey[curated.routeKey] = currentTotal;
      rangesByKey[curated.routeKey] = result.range_usd;
    } else if (curated.provider === 'deepseek') {
      const win = curated.regime === 'peak' ? 'peak' : 'off_peak';
      const w = windowRow(curated.routeKey, win);
      totalsByKey[curated.routeKey] = w?.total ?? null;
      rangesByKey[curated.routeKey] = w?.range ?? null;
    } else if (curated.provider === 'local') {
      try {
        const computed = computeResults({ ...state, route: comparisonRoute(curated.routeKey) });
        totalsByKey[curated.routeKey] = computed.ok ? computed.result.cost_usd.total_monthly_expected : null;
        rangesByKey[curated.routeKey] = computed.ok ? computed.result.range_usd : null;
      } catch {
        totalsByKey[curated.routeKey] = null;
        rangesByKey[curated.routeKey] = null;
      }
    } else {
      const rp = repriced(curated.routeKey);
      totalsByKey[curated.routeKey] = rp?.total ?? null;
      rangesByKey[curated.routeKey] = rp?.range ?? null;
    }
  }

  /* 8 · fill up to six rows with the cheapest remaining curated routes */
  const presentKeys = () => new Set(candidates.map((r) => r.routeKey).filter(Boolean));
  const fillList = () =>
    DATASET.curatedRoutes
      .filter((r) => r.provider !== 'local' && r.routeKey !== curRoute.routeKey)
      .filter((r) => totalsByKey[r.routeKey] != null)
      .sort((a, b) => totalsByKey[a.routeKey] - totalsByKey[b.routeKey]);
  let guard = 0;
  while (visible().length < 6 && guard < 12) {
    guard += 1;
    const takenKeys = presentKeys();
    const usedCents = new Set(visible().map((r) => comparisonCents(r.total)));
    const next = fillList().find(
      (r) => !takenKeys.has(r.routeKey) && !usedCents.has(comparisonCents(totalsByKey[r.routeKey])),
    );
    if (!next) break;
    const route = comparisonRoute(next.routeKey);
    if (!route) break;
    const isDeepSeekFill = next.provider === 'deepseek';
    const fillWindow = isDeepSeekFill ? (next.regime === 'peak' ? 'peak' : 'off_peak') : null;
    add({
      key: next.routeKey,
      title: comparisonRouteTitle(route, state, fillWindow),
      label: next.label,
      sub: '',
      total: totalsByKey[next.routeKey],
      range: rangesByKey[next.routeKey],
      evidence: isDeepSeekFill ? 'ESTIMATE' : 'HYPOTHETICAL',
      routeKey: next.routeKey,
      route,
    });
  }

  /* 9 · dedupe footnotes (hidden candidates + curated routes not on the list) */
  const candidateKeys = new Set(candidates.map((r) => r.routeKey).filter(Boolean));
  for (const row of visible()) {
    const cents = comparisonCents(row.total);
    const labels = row.dupes.map((d) => d.label);
    for (const curated of DATASET.curatedRoutes) {
      if (curated.provider === 'local') continue;
      if (candidateKeys.has(curated.routeKey)) continue;
      if (totalsByKey[curated.routeKey] == null) continue;
      if (comparisonCents(totalsByKey[curated.routeKey]) === cents) labels.push(curated.label);
    }
    row.footnote = comparisonFootnote(labels);
  }

  /* 10 · drop rows that say nothing (same total as the current route) */
  const kept = visible().filter((row) => {
    if (row.current) return true;
    if (comparisonCents(row.total) === currentCents) return false;
    return true;
  });

  /* 11 · delta labels against the current selection; 12 · sort ascending, cap at six */
  const rows = kept
    .map((row) => ({
      ...row,
      delta: row.current ? '' : comparisonDelta(row.total, currentTotal),
      display: formatUsdWhole(row.total),
    }))
    .sort((a, b) => a.total - b.total)
    .slice(0, 6);

  /* All-routes details table */
  const all = DATASET.curatedRoutes.map((curated) => {
    const route = comparisonRoute(curated.routeKey);
    const isDeepSeek = curated.provider === 'deepseek';
    const win = isDeepSeek ? (curated.regime === 'peak' ? 'peak' : 'off_peak') : null;
    return {
      key: curated.routeKey,
      title: comparisonRouteTitle(route, state, win),
      total: totalsByKey[curated.routeKey],
      range: rangesByKey[curated.routeKey],
      evidence: isDeepSeek || curated.provider === 'local' ? 'ESTIMATE' : 'HYPOTHETICAL',
      note: curated.subLine,
      current: curated.routeKey === curRoute.routeKey,
      local: curated.provider === 'local',
    };
  });
  for (const extra of candidates.filter((r) => r.key === 'subscription' || r.key === 'api_only')) {
    all.push({
      key: extra.key,
      title: extra.title,
      total: extra.total,
      range: extra.range ?? null,
      evidence: extra.evidence,
      note: extra.sub,
      current: false,
      local: false,
    });
  }

  return { rows, all };
}

function comparisonBarRowHTML(row, maxTotal) {
  const pct = maxTotal > 0 ? Math.max(0, Math.min(100, (row.total / maxTotal) * 100)) : 0;
  const tags = [
    row.current ? '<span class="hc-cmp-tag hc-cmp-tag-you">Your selection</span>' : '',
    `<span class="hc-cmp-tag hc-cmp-tag-ev">${esc(row.evidence)}</span>`,
  ]
    .filter(Boolean)
    .join('');
  const meta = [row.sub, row.footnote].filter(Boolean).join(' ');
  return `<li class="hc-cmp-bar-row${row.current ? ' is-current' : ''}" data-hc-cmp-row data-hc-cmp-key="${esc(row.key)}" data-hc-cmp-total="${esc(Number(row.total).toFixed(2))}" data-hc-cmp-evidence="${esc(row.evidence)}" data-hc-cmp-delta="${esc(row.delta)}">
  <div class="hc-cmp-bar-head">
    <p class="hc-cmp-bar-name"><span class="hc-cmp-bar-title">${esc(row.title)}</span>${tags}</p>
    <p class="hc-cmp-bar-amount">${esc(row.display)}</p>
  </div>
  <div class="hc-cmp-bar-track" aria-hidden="true"><span class="hc-cmp-bar-fill" style="width:${pct.toFixed(1)}%"></span></div>
  ${meta || row.delta ? `<div class="hc-cmp-bar-meta"><span class="hc-cmp-bar-sub">${esc(meta)}</span><span class="hc-cmp-bar-delta">${esc(row.delta)}</span></div>` : ''}
</li>`;
}

function comparisonTableHTML(all) {
  const body = all
    .map((row) => {
      const cost = row.total == null ? '—' : formatUsd(row.total);
      const range = row.range ? formatUsdRange(row.range.low, row.range.high) : '—';
      return `<tr data-hc-cmp-all-row data-hc-cmp-key="${esc(row.key)}"${row.current ? ' class="is-current"' : ''}>
  <th scope="row" data-label="Route">${esc(row.title)}</th>
  <td data-label="Estimated monthly cost">${esc(cost)}</td>
  <td data-label="Range">${esc(range)}</td>
  <td data-label="Evidence">${esc(row.evidence)}</td>
  <td data-label="Note">${esc(row.note ?? '')}</td>
</tr>`;
    })
    .join('\n');
  return `<div class="hc-cmp-table-wrap">
<table class="hc-cmp-table">
  <caption class="hc-sr">Every supported route priced on the same tokens, with its estimated range and evidence label</caption>
  <thead><tr><th scope="col">Route</th><th scope="col">Estimated monthly cost</th><th scope="col">Range</th><th scope="col">Evidence</th><th scope="col">Note</th></tr></thead>
  <tbody>
${body}
  </tbody>
</table>
</div>
<p class="hc-caption">${esc(COMPARE_EVIDENCE_NOTE)}</p>
<p class="hc-caption">${esc(COMPARE_LOCAL_NOTE)}</p>`;
}

/** Heading + deck for the comparison centerpiece (CD-5.1 / CD-5.2). */
export function compareIntro(state, result) {
  const heading = 'What the same work costs on other models';
  if (!result) return { heading, deck: '' };
  const host = hostingShortLabel(result.hosting_detail?.hosting_id ?? resolvedHostingId(state));
  const sameHost = host === 'Existing computer' ? 'same computer' : 'same host';
  return {
    heading,
    deck: `Same workload, ${sameHost}, same tokens — priced at each model's list rates.`,
  };
}

/** The provider comparison centerpiece: bar table, qualification, details. */
export function compareHTML(state, result) {
  if (!result) return '';
  let data;
  try {
    data = comparisonRows(state, result);
  } catch {
    return `<p class="hc-caption">We can’t price another model for this setup yet.</p>`;
  }
  const rows = data.rows ?? [];
  if (!rows.length) return `<p class="hc-caption">We can’t price another model for this setup yet.</p>`;
  const maxTotal = Math.max(...rows.map((r) => r.total), 1e-9);
  const powerOn = powerEnabled(state);
  return `<div class="hc-cmp" data-hc-cmp>
<p class="hc-cmp-axis">Estimated monthly cost</p>
<ol class="hc-cmp-bars">
${rows.map((row) => comparisonBarRowHTML(row, maxTotal)).join('\n')}
</ol>
${rows.length === 1 ? '<p class="hc-caption">We only have one priced route for this setup.</p>' : ''}
<p class="hc-cmp-qual" data-hc-cmp-qual>${esc(COMPARE_QUALIFICATION)}</p>
<details class="hc-cmp-details" data-hc-cmp-details>
  <summary>All routes and the numbers behind them ›</summary>
  ${comparisonTableHTML(data.all ?? [])}
</details>
<details class="hc-cmp-details" data-hc-cmp-dims>
  <summary>Capacity, capability and infrastructure for your selection ›</summary>
  <h3 class="hc-h3" id="hc-fit-heading">Is this setup a good fit?</h3>
  ${dimensionCardsHTML(state, result)}
</details>
<p class="hc-callout hc-callout-purple">${
    powerOn
      ? 'For long autonomous work, rate limits and completion quality matter as much as price. An inexpensive attempt that fails can cost more than a successful premium attempt.'
      : 'Price isn’t the whole story. A stronger model may finish complex work with fewer attempts. The best route depends on the task.'
  }</p>
<p class="hc-caption">Estimates use dated list prices; actual token usage may differ. Premium comparison excludes additional cache-write fees. No row is marked “best”. Checked ${esc(formatDateLabel(provenanceInfo().pricingVerifiedAt))}.</p>
</div>`;
}

/** Spec name for the comparison builder (REDESIGN-SPEC §11.1). */
export const comparisonHTML = compareHTML;

/* ---- FAQ (shared verbatim with FAQPage JSON-LD) ------------------------- */

export const FAQ_ENTRIES = Object.freeze([
  {
    question: 'How much does it cost to run OpenClaw?',
    answer:
      'Measured over 90 days, my OpenClaw usage was 7.9B tokens and about $85 at DeepSeek off-peak list prices, or roughly $28/month. A casual user doing a few questions a day is nearer $2.65/month including electricity.',
  },
  {
    question: 'How much does Hermes cost per month?',
    answer:
      'My Hermes usage was 7.1B tokens and about $61 over 90 days ($20/month), 83% of it autonomous Kanban workers. On a frontier model the same work costs 15–23× more.',
  },
  {
    question: 'Is ChatGPT Plus cheaper than paying for the API?',
    answer:
      'For conversations, often yes: the same conversations cost about $65 on premium API rates versus $20 for Plus. But a plan doesn’t cover unattended work — that stays on the API, and the plans don’t publish token allowances.',
  },
  {
    question: 'Do I need a GPU to run an AI harness?',
    answer:
      'No, if the model runs in the API. A 2018 6-core desktop with 16 GB handled a peak of 18 concurrent workers; RAM and disk were the constraints. A local model is the only case that needs a GPU, and it usually costs more than API spend.',
  },
  {
    question: 'Why did my agent bill jump from one month to the next?',
    answer:
      'Volume, not price: the same person ran 0.56× the expected volume in November and 2.19× in December 2026. Frequency is the biggest uncertainty, which is why every estimate has a range.',
  },
  {
    question: 'Does DeepSeek off-peak pricing matter for autonomous work?',
    answer:
      'Yes, up to 50%: off-peak is half the peak rate, and peak hours are Mon–Fri 01:00–04:00 and 06:00–10:00 UTC. A run that spans both windows is priced as a mix only if tokens are spread evenly across it.',
  },
]);

export function faqEntries() {
  return FAQ_ENTRIES.map((entry) => ({ ...entry }));
}

export function faqHTML() {
  return FAQ_ENTRIES.map(
    (entry) => `<h3>${esc(entry.question)}</h3>
<p>${esc(entry.answer)}</p>`,
  ).join('\n');
}

/* ---- Static editorial anchors (5-profile table) ------------------------- */

/**
 * The five profile anchors used by the editorial table and FAQ, computed by the
 * engine at build time (never typed): model $, model range, total incl.
 * electricity, total range.
 */
export function profileAnchorRows() {
  const order = ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer', 'power_user'];
  return order.map((profileId) => {
    const state = defaultState({ profile: profileId });
    const computed = computeResults(state);
    const result = computed.result;
    return {
      profileId,
      label: profileLabel(profileId),
      model: result.cost_usd.llm_api_expected,
      modelRange: formatUsdRange(result.cost_usd.llm_api_low_p25, result.cost_usd.llm_api_high_p90),
      total: result.cost_usd.total_monthly_expected,
      totalRange: formatUsdRange(result.range_usd.low, result.range_usd.high),
      hostingId: result.hosting_detail.hosting_id,
      confidence: result.confidence,
    };
  });
}

export function profileAnchorsTableHTML() {
  const rows = profileAnchorRows()
    .map(
      (row) => `<tr>
  <th scope="row">${esc(row.label)}</th>
  <td class="hc-num">${esc(formatUsd(row.model))}</td>
  <td class="hc-num">${esc(row.modelRange)}</td>
  <td class="hc-num">${esc(formatUsd(row.total))}</td>
  <td class="hc-num">${esc(row.totalRange)}</td>
</tr>`,
    )
    .join('\n');
  return `<div class="hc-table-wrap" tabindex="0">
<table class="hc-table">
  <caption class="hc-sr">Estimated monthly cost for the five usage profiles at DeepSeek V4.1 Flash off-peak list prices</caption>
  <thead>
    <tr><th scope="col">Profile</th><th scope="col">Model / month</th><th scope="col">Model range</th><th scope="col">Total incl. electricity</th><th scope="col">Total range</th></tr>
  </thead>
  <tbody>
${rows}
  </tbody>
</table>
</div>`;
}

/* -------------------------------------------------------------------------- */
/* Redesigned primary experience (addendum A03)                                */
/*   - six usage options → existing engine presets                             */
/*   - model chips (7 curated routes) + hosting tiles                          */
/*   - whole-dollar live result, included breakdown, cost driver               */
/* -------------------------------------------------------------------------- */

/**
 * The six usage options the primary estimator offers. Each one is exactly a
 * profile preset plus an intensity/background setting, so no new workload maths
 * exists here: `applyUsageOption` only writes the four state fields the preset
 * already used.
 */
export const USAGE_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'occasional',
    label: 'Occasional use',
    description: 'A few questions a week. Nothing runs in the background.',
    profile: 'casual_assistant',
    intensity: 'light',
    background: 'ask',
  }),
  Object.freeze({
    id: 'everyday',
    label: 'Everyday personal assistant',
    description: 'Daily briefings, reminders, a few longer conversations and light research.',
    profile: 'personal_assistant',
    intensity: 'typical',
    background: null,
  }),
  Object.freeze({
    id: 'research',
    label: 'Regular research and creative work',
    description: 'Research, drafting and an editorial pipeline most weeks.',
    profile: 'solo_creator_researcher',
    intensity: 'typical',
    background: null,
  }),
  Object.freeze({
    id: 'autonomous',
    label: 'Autonomous coding and project work',
    description: 'An agent working through coding tasks on a board, with a project or two and the odd long sprint.',
    profile: 'autonomous_developer',
    intensity: 'typical',
    background: null,
  }),
  Object.freeze({
    id: 'power',
    label: 'Power user',
    description: 'Parallel workers, multi-hour projects and long autonomous runs — the workload I actually ran.',
    profile: 'power_user',
    intensity: 'typical',
    background: null,
  }),
  Object.freeze({
    id: 'heavy',
    label: 'Heavy power user',
    description: 'Workers running for hours at a time, on several projects in parallel.',
    profile: 'power_user',
    intensity: 'heavy',
    background: null,
  }),
]);

export function usageOptionLabel(optionId) {
  return USAGE_OPTIONS.find((o) => o.id === optionId)?.label ?? 'Customized usage';
}

/**
 * Which usage option the current state matches, or null when the setup has been
 * customised (different profile/intensity/background, or edited activity rows).
 */
export function usageOptionFor(state) {
  if (!state) return null;
  const edited = (state.activities ?? []).some((row) => row?.edited === true);
  if (edited) return null;
  const profileDefault = defaultBackgroundFor(state.profile);
  const bg = state.background ?? null;
  for (const option of USAGE_OPTIONS) {
    if (state.profile !== option.profile) continue;
    if ((state.intensity ?? 'typical') !== option.intensity) continue;
    if (bg === null || bg === option.background || bg === profileDefault) return option.id;
  }
  return null;
}

/** Pure U1 transition: apply a usage option (profile preset + intensity + background). */
export function applyUsageOption(state, optionId) {
  const option = USAGE_OPTIONS.find((o) => o.id === optionId);
  if (!option) return state;
  return {
    ...state,
    profile: option.profile,
    intensity: option.intensity,
    background: option.background,
    activities: [],
  };
}

/* -------------------------------------------------------------------------- */
/* A05 · Customize my setup: summary status and per-group values               */
/* -------------------------------------------------------------------------- */

export const CUSTOMIZE_GROUP_ORDER = Object.freeze([
  'activities',
  'subscriptions',
  'models',
  'windows',
  'autonomous',
  'hosting',
  'services',
  'advanced',
  'assumptions',
]);

const SUPPORTING_MODE_LABELS = Object.freeze({
  default_free_tier: 'Free tiers',
  list_price: 'List price',
  explicit: 'Exact volumes',
  none: 'None',
});

/** CD-6.2 summary line: `{usage option} · {route display} · {host short}`. */
export function customizeStatus(state, result = null) {
  const usage = usageOptionFor(state);
  const usageLabel = usage ? usageOptionLabel(usage) : 'Customized · open to review';
  const routeDisplay = routeShortLabel(state.route, state);
  const hostShort = hostingShortLabel(result?.hosting_detail?.hosting_id ?? resolvedHostingId(state));
  return { usageLabel, routeDisplay, hostShort, line: `${usageLabel} · ${routeDisplay} · ${hostShort}` };
}

/** CD-6.10 … CD-6.90: the one-line status shown beside each group summary. */
export function customizeGroupValues(state, result = null) {
  const count = effectiveActivities(state).filter((r) => Number(r.units_per_month) > 0).length;
  const plan = state.subscription?.enabled && state.subscription.planId ? planById(state.subscription.planId) : null;
  const windowKey = state.power?.priceWindow ?? 'off_peak';
  const windowLabel =
    (state.route?.provider ?? '') === 'deepseek'
      ? DATASET.peakModes.find((m) => m.key === windowKey)?.label ?? 'Off-peak reference'
      : 'DeepSeek routes only';
  const supportingMode = state.supporting?.mode ?? 'default_free_tier';
  return {
    activities: `${count} ${count === 1 ? 'activity' : 'activities'} · ${intensityLabel(state.intensity)}`,
    subscriptions: plan ? planLabel(plan) : 'none',
    models: routeShortLabel(state.route, state),
    windows: windowLabel,
    autonomous: powerEnabled(state) ? workersLabel(powerWorkers(state)) : 'off',
    hosting: hostingShortLabel(result?.hosting_detail?.hosting_id ?? resolvedHostingId(state)),
    services: SUPPORTING_MODE_LABELS[supportingMode] ?? 'Free tiers',
    advanced: state.advanced?.enabled === true ? 'on' : 'off',
    assumptions: '—',
  };
}

/** The seven model chips: budget row first, then premium. */
export const MODEL_CHIPS = Object.freeze([
  Object.freeze({ value: 'deepseek-flash', label: 'DeepSeek V4.1 Flash · off-peak', group: 'budget' }),
  Object.freeze({ value: 'deepseek-flash-peak', label: 'DeepSeek V4.1 Flash · peak hours', group: 'budget' }),
  Object.freeze({ value: 'gpt-6-luna', label: 'GPT-6 Luna · OpenAI', group: 'budget' }),
  Object.freeze({ value: 'glm-5-3-flash', label: 'GLM-5.3 Flash · Z.ai', group: 'budget' }),
  Object.freeze({ value: 'gemini-3-8-flash', label: 'Gemini 3.8 Flash · Google', group: 'premium' }),
  Object.freeze({ value: 'gpt-6-2-sol', label: 'GPT-6.2 Sol · OpenAI', group: 'premium' }),
  Object.freeze({ value: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6 · Anthropic', group: 'premium' }),
]);

export const MODEL_GROUPS = Object.freeze([
  Object.freeze({ key: 'budget', label: 'Budget' }),
  Object.freeze({ key: 'premium', label: 'Premium' }),
]);

function routeMatchesChip(route, chipKey) {
  const curated = routeByKey(chipKey);
  if (!curated || !route) return false;
  if (route.routeKey && route.routeKey === chipKey) return true;
  return route.provider === curated.provider && route.model === curated.model && route.regime === curated.regime;
}

/** Control 1 · radio tiles for the six usage options. */
export function usageTilesHTML(state) {
  const selected = usageOptionFor(state);
  return USAGE_OPTIONS.map((option) => {
    const isOn = option.id === selected;
    return `<label class="hc-tile${isOn ? ' is-selected' : ''}">
  <input type="radio" name="usage" id="hc-usage-${esc(option.id)}" value="${esc(option.id)}" data-hc-field="usage"${checked(isOn)} />
  <span class="hc-tile-main">
    <span class="hc-tile-name">${esc(option.label)}</span>
    <span class="hc-tile-desc">${esc(option.description)}</span>
  </span>
</label>`;
  }).join('\n');
}

/** Control 2 · radio chips in a Budget row and a Premium row. */
export function modelChipsHTML(state) {
  const groups = MODEL_GROUPS.map((group) => {
    const chips = MODEL_CHIPS.filter((chip) => chip.group === group.key)
      .map((chip) => {
        const isOn = routeMatchesChip(state.route, chip.value);
        return `<label class="hc-model-chip${isOn ? ' is-selected' : ''}">
  <input type="radio" name="model" value="${esc(chip.value)}" data-hc-field="route"${checked(isOn)} />
  <span class="hc-chip-label">${esc(chip.label)}</span>
</label>`;
      })
      .join('\n');
    return `<div class="hc-model-group" data-hc-model-group="${esc(group.key)}">
  <p class="hc-model-group-label">${esc(group.label)}</p>
  <div class="hc-model-group-chips">
${chips}
  </div>
</div>`;
  }).join('\n');
  return `${groups}
<p class="hc-help hc-model-current" data-hc-model-current>Currently: ${esc(routeShortLabel(state.route, state))}</p>`;
}

/** Control 3 · the two primary hosting tiles. Amounts come from the dataset/result. */
export function hostingTilesHTML(state, result) {
  const current = result?.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  const electricity = Number(result?.cost_usd?.electricity ?? hostingRow('CFG-02')?.electricityMonthlyUsd?.typical ?? 0);
  const vps = hostingRow('CFG-04');
  const vpsMonthly = Number(vps?.monthlyRecurringUsd?.typical ?? 0);
  const tiles = [
    {
      id: 'CFG-02',
      label: 'My existing computer',
      desc: `Stays on when work is due. About ${formatUsdWhole(electricity)}/month of electricity.`,
    },
    {
      id: 'CFG-04',
      label: 'A cloud VPS',
      desc: `2 vCPU / 4 GB, ${formatUsdWhole(vpsMonthly)}/month, electricity included.`,
    },
  ];
  return tiles
    .map((tile) => {
      const isOn = current === tile.id || (tile.id === 'CFG-02' && current === 'CFG-01');
      return `<label class="hc-tile${isOn ? ' is-selected' : ''}">
  <input type="radio" name="hosting" value="${esc(tile.id)}" data-hc-field="hosting-quick"${checked(isOn)} />
  <span class="hc-tile-main">
    <span class="hc-tile-name">${esc(tile.label)}</span>
    <span class="hc-tile-desc">${esc(tile.desc)}</span>
  </span>
</label>`;
    })
    .join('\n');
}

/** Note shown under the hosting tiles when a host outside the two primary ones is active. */
export function hostingCustomNote(state, result) {
  const current = result?.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  if (['CFG-01', 'CFG-02', 'CFG-04'].includes(current)) return '';
  return `Customized host: ${hostingLabel(current)} — change it under Customize my setup.`;
}

const INCLUDED_ROWS = Object.freeze([
  { key: 'model', label: 'Model usage' },
  { key: 'subscriptions', label: 'Subscriptions' },
  { key: 'hosting', label: 'Hosting & electricity' },
  { key: 'services', label: 'Additional services' },
]);

/**
 * The four included categories. Exact values reconcile to the cent with the
 * engine total; `whole` values come from `wholeDollarParts`, so the displayed
 * rows always sum to the displayed total.
 */
export function includedBreakdown(state, result) {
  if (!result) return [];
  const c = result.cost_usd;
  const hd = result.hosting_detail ?? {};
  const exact = {
    model: Number(c.llm_api_expected || 0) + Number(c.reliability_added || 0),
    subscriptions: Number(c.fixed_subscription || 0),
    hosting: Number(hd.total_monthly_usd || 0),
    services: Number(c.supporting_services || 0),
  };
  const whole = wholeDollarParts(
    [exact.model, exact.subscriptions, exact.hosting, exact.services],
    Number(c.total_monthly_expected || 0),
  );
  const plan = state?.subscription?.enabled ? planById(state.subscription.planId) : null;
  const hostRecurring = Number(hd.monthly_recurring_usd ?? 0);
  const hostElectricity = Number(hd.electricity_usd ?? 0);
  const hostCaption = hostRecurring > 0
    ? (hostElectricity === 0 ? 'electricity included' : '')
    : (hostElectricity > 0 ? 'electricity only' : '');
  const captions = {
    subscriptions: plan ? planLabel(plan) : 'none',
    hosting: hostCaption,
    services: exact.services > 0 ? 'paid usage' : 'free tiers',
    model: '',
  };
  return INCLUDED_ROWS.map((row, i) => ({
    key: row.key,
    label: row.label,
    exact: exact[row.key],
    whole: whole[i],
    display: formatUsdWhole(whole[i]),
    caption: captions[row.key],
  }));
}

export function includedHTML(state, result) {
  const rows = includedBreakdown(state, result);
  if (!rows.length) return '';
  const body = rows
    .map((row) => {
      const showAmountOnly = !['subscriptions', 'services'].includes(row.key) || row.whole > 0;
      const amount = showAmountOnly ? `<span class="hc-included-amount">${esc(row.display)}</span>` : `<span class="hc-included-amount hc-included-none">${esc(row.caption)}</span>`;
      const caption = row.caption && showAmountOnly ? `<span class="hc-included-cap">${esc(row.caption)}</span>` : '';
      return `<div class="hc-included-row" data-hc-included-row="${esc(row.key)}">
  <dt>${esc(row.label)}${caption}</dt>
  <dd>${amount}</dd>
</div>`;
    })
    .join('\n');
  return `<h3 class="hc-included-heading">What’s included</h3>
<dl class="hc-included-list">
${body}
</dl>
<p class="hc-caption">Rounded to whole dollars. Exact figures are under “See the numbers”.</p>`;
}

/**
 * The single biggest group of the model bill (same four groups the V3
 * breakdown uses). Returns null when nothing has been selected to run.
 */
export function costDriver(result) {
  if (!result) return null;
  const bill = Number(result.cost_usd?.llm_api_expected || 0);
  const rows = result.breakdown ?? [];
  let best = null;
  for (const group of V3_GROUPS) {
    const amount = rows
      .filter((r) => group.workloads.includes(r.workload_id))
      .reduce((sum, r) => sum + (Number(r.subtotal_expected_usd) || 0), 0);
    if (amount <= 0) continue;
    if (!best || amount > best.amount) best = { groupKey: group.key, amount, share: bill > 0 ? amount / bill : 0 };
  }
  if (!best || bill <= 0) return null;
  return best;
}

const DRIVER_PHRASES = Object.freeze({
  autonomous: Object.freeze({ phrase: 'Autonomous work', verb: 'is' }),
  conversations: Object.freeze({ phrase: 'Conversations and everyday questions', verb: 'make up' }),
  scheduled: Object.freeze({ phrase: 'Scheduled work and memory', verb: 'make up' }),
  research: Object.freeze({ phrase: 'Research and editorial work', verb: 'makes up' }),
});

export function costDriverSentence(result) {
  const driver = costDriver(result);
  if (!driver) return 'No work selected yet. Add an activity under Customize my setup.';
  const phrasing = DRIVER_PHRASES[driver.groupKey] ?? { phrase: 'Your activity', verb: 'makes up' };
  return `${phrasing.phrase} ${phrasing.verb} ${formatPct(driver.share)} of your estimated model bill.`;
}

/* -------------------------------------------------------------------------- */
/* Recommendations (CD-4.30, REDESIGN-SPEC §7.2)                              */
/* -------------------------------------------------------------------------- */

const PREMIUM_ROUTE_KEYS = new Set(['gpt-6-2-sol', 'claude-sonnet-5-6', 'gemini-3-8-flash']);
const PREMIUM_ROUTE_MODELS = new Set(['gpt-6.2-sol', 'claude-sonnet-5-6', 'gemini-3-8-flash']);
const AUTONOMOUS_WORKLOADS = Object.freeze(['W09', 'W10', 'W11']);

function routeIsPremium(route) {
  if (!route) return false;
  return PREMIUM_ROUTE_KEYS.has(route.routeKey ?? '') || PREMIUM_ROUTE_MODELS.has(String(route.model ?? '').toLowerCase());
}

/** Autonomous work's share of the estimated model bill (0–1). */
function autonomousBillShare(result) {
  const bill = Number(result?.cost_usd?.llm_api_expected || 0);
  if (!(bill > 0)) return 0;
  const amount = (result.breakdown ?? [])
    .filter((r) => AUTONOMOUS_WORKLOADS.includes(r.workload_id))
    .reduce((sum, r) => sum + (Number(r.subtotal_expected_usd) || 0), 0);
  return amount / bill;
}

/**
 * The same work repriced on another curated route (tokens held constant).
 * Returns `{ total }` or null when the engine cannot price the route.
 */
function repricedRouteTotal(state, routeKey) {
  const route = comparisonRoute(routeKey);
  if (!route) return null;
  try {
    const base = computeResults(state);
    if (!base.ok || !base.config) return null;
    const cmp = compareModelRoutes(base.config, [{ provider: route.provider, model: route.model, regime: route.regime }], DATASET);
    const row = cmp.rows[0];
    if (!row) return null;
    return { total: row.result.cost_usd.total_monthly_expected };
  } catch {
    return null;
  }
}

/** The same state priced on DeepSeek V4.1 Flash off-peak. */
function offPeakDeepSeekTotal(state) {
  const route = comparisonRoute('deepseek-flash');
  if (!route) return null;
  try {
    const computed = computeResults({ ...state, route, power: { ...state.power, priceWindow: 'off_peak' } });
    if (!computed.ok) return null;
    return { total: computed.result.cost_usd.total_monthly_expected };
  } catch {
    return null;
  }
}

/**
 * One or two contextually relevant takeaways (REDESIGN-SPEC §7.2). Every
 * number comes from the current result or an engine repricing of the same
 * tokens; nothing here makes a claim about model quality, plan coverage or
 * reliability.
 */
export function recommendations(state, result) {
  if (!state || !result) return [];
  const out = [];
  const push = (key, text) => {
    if (out.length < 2) out.push({ key, text });
  };
  const c = result.cost_usd;
  const total = Number(c.total_monthly_expected || 0);
  const route = state.route ?? {};
  const isDeepSeek = (route.provider ?? '') === 'deepseek';
  const window = isDeepSeek ? deepseekWindowFor(state) : null;
  const hostId = result.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  const share = autonomousBillShare(result);
  // A10 (m2): the driver sentence under the total already names autonomous work
  // and its share, so a takeaway that repeats "Autonomous work is 59% of your
  // model bill" said the same thing twice. Drop the clause when it is the driver.
  const driverIsAutonomous = costDriver(result)?.groupKey === 'autonomous';

  /* 1 · premium route vs DeepSeek off-peak for the same tokens */
  if (routeIsPremium(route)) {
    const ds = repricedRouteTotal(state, 'deepseek-flash');
    if (ds && ds.total > 0 && ds.total <= total * (2 / 3)) {
      push(
        'premium_route',
        `You picked a premium model: about ${comparisonRatioText(total / ds.total)}× what the same work costs on DeepSeek V4.1 Flash off-peak.`,
      );
    }
  }

  /* 2 · autonomous-heavy workload already on DeepSeek off-peak */
  let cheapestFired = false;
  if (share >= 0.4 && isDeepSeek && window === 'off_peak') {
    const sol = repricedRouteTotal(state, 'gpt-6-2-sol');
    if (sol && total > 0 && sol.total >= total * 1.5) {
      cheapestFired = true;
      push(
        'autonomous_cheapest',
        `${driverIsAutonomous ? '' : `Autonomous work is ${formatPct(share)} of your model bill. `}DeepSeek V4.1 Flash is the cheapest route here — about ${comparisonRatioText(sol.total / total)}× less than GPT-6.2 Sol for the same tokens.`,
      );
    }
  }

  /* 3 · autonomous-heavy workload anywhere else */
  if (share >= 0.4 && !cheapestFired) {
    push(
      'autonomous_generic',
      driverIsAutonomous
        ? 'Autonomous work is the part where the model choice matters most.'
        : `Autonomous work is ${formatPct(share)} of your model bill — the part where the model choice matters most.`,
    );
  }

  /* 4 · DeepSeek priced at peak hours */
  if (isDeepSeek && (window === 'peak' || route.regime === 'peak')) {
    const off = offPeakDeepSeekTotal(state);
    if (off && total > 0 && off.total <= total * 0.9) {
      const save = Math.round((1 - off.total / total) * 100);
      push('deepseek_peak', `Peak-hour DeepSeek pricing is double off-peak. The same work off-peak is about ${save}% less.`);
    }
  }

  /* 5 · a plan covers conversations; autonomous work stays on the API */
  const extra = Number(c.incremental_monthly_expected || 0);
  if (state.subscription?.enabled && extra > 0) {
    const extraWhole = Math.round(extra);
    const extraText = extraWhole > 0 ? formatUsdWhole(extraWhole) : 'under $1';
    // A10 (m4): when the headline already says "Assuming your plan covers
    // conversations", the takeaway only needs the part the headline leaves out.
    const lead = state.subscription.alreadyPaid
      ? 'Autonomous work stays on the API.'
      : 'A plan can cover your conversations; autonomous work stays on the API.';
    push(
      'subscription_plus_api',
      `${lead} This estimate is ${formatUsdWhole(total)} a month, of which ${extraText} is on top of the plan.`,
    );
  }

  /* 6 · hosting is a big slice of the monthly bill */
  const hostingTotal = Number(result.hosting_detail?.total_monthly_usd ?? 0);
  if (!['CFG-01', 'CFG-02'].includes(hostId) && total > 0 && hostingTotal / total >= 0.25) {
    push('hosting_biggest', `Hosting is ${formatPct(hostingTotal / total)} of your monthly bill — the line you control most.`);
  }

  /* 7 · an existing computer is enough */
  if (['CFG-01', 'CFG-02'].includes(hostId)) {
    const electricity = Number(result.hosting_detail?.electricity_usd ?? hostingTotal);
    push(
      'existing_computer',
      `Your existing computer is enough for this workload: hosting adds only ${formatUsdWhole(electricity)} a month of electricity.`,
    );
  }

  return out;
}

/** The "What this means for you" block in the result panel (CD-4.19). */
export function takeawaysHTML(state, result) {
  const items = recommendations(state, result);
  if (!items.length) return '';
  const body = items
    .map((item) => `<li class="hc-takeaway" data-hc-takeaway="${esc(item.key)}">${esc(item.text)}</li>`)
    .join('\n');
  return `<h3 class="hc-sub-heading">What this means for you</h3>\n<ul class="hc-takeaways-list">\n${body}\n</ul>`;
}

const EVIDENCE_LEGEND = `<details class="hc-what"><summary>What does this mean?</summary><div class="hc-what-body"><p><strong>ESTIMATE</strong> — estimated from measured activity costs and dated list prices; not a bill.</p><p><strong>MEASURED</strong> — measured from real usage, invoices or ledgers.</p><p><strong>HYPOTHETICAL</strong> — the same token usage priced at another model; not a benchmark.</p><p><strong>CONDITIONAL</strong> — assumes a plan covers conversation work; plans don’t publish token allowances (UNVERIFIED).</p><p><strong>UNVERIFIED</strong> — the research could not confirm this.</p></div></details>`;

/**
 * Primary live-result block: one large whole-dollar monthly total, one useful
 * range, the scenario context and the evidence chips. Short enough to be
 * announced by the polite live region on every change.
 */
export function resultLiveHTML(state, result) {
  if (!result) return '';
  const c = result.cost_usd;
  const range = result.range_usd;
  const usageId = usageOptionFor(state);
  const usageLabel = usageId ? usageOptionLabel(usageId) : 'Customized usage';
  const hostId = result.hosting_detail?.hosting_id ?? resolvedHostingId(state);
  const context = `${usageLabel} · ${routeShortLabel(state.route, state)} · ${hostingShortLabel(hostId)}`;
  const plan = state.subscription?.enabled ? planById(state.subscription.planId) : null;
  // A10 (m1/m4): the section heading already says "Your monthly cost", so the
  // eyebrow was a third "monthly cost" label that added nothing when no plan is
  // on. Keep it only when it carries the plan qualification, and keep that
  // qualification short — the takeaway and the comparison row say the rest.
  const eyebrowText = plan
    ? (state.subscription.alreadyPaid ? 'Assuming your plan covers conversations' : `If you subscribed to ${planLabel(plan)}`)
    : '';
  const eyebrow = eyebrowText ? `\n  <p class="hc-eyebrow">${esc(eyebrowText)}</p>` : '';
  const extra = plan && state.subscription.alreadyPaid
    ? `\n  <p class="hc-range hc-extra">Extra on top of plan <span data-hc-extra>${esc(formatUsdExact(c.incremental_monthly_expected))}</span> a month</p>`
    : '';
  return `<div class="hc-headline" role="group" aria-label="Estimated monthly cost">${eyebrow}
  <p class="hc-total"><span data-hc-total>${esc(formatUsdWhole(c.total_monthly_expected))}</span> <span class="hc-total-unit">/ month</span></p>
  <p class="hc-range">Estimated range <span data-hc-range>${esc(formatUsdRangeWhole(range.low, range.high))}</span> a month</p>${extra}
  <p class="hc-headline-context">${esc(context)}</p>
  <p class="hc-chips"><span class="hc-chip hc-chip-solid">ESTIMATE</span><span class="hc-chip hc-chip-quiet">Prices checked ${esc(formatDateLabel(provenanceInfo().pricingVerifiedAt))}</span>${EVIDENCE_LEGEND}</p>
</div>
<p class="hc-note">Calculated from measured activity costs and assumed frequencies; not a guaranteed bill.</p>`;
}

/**
 * Measured spending from the dataset ledgers (CD-2.4). The daily rate is rounded
 * to cents first, then scaled to a 30-day month: $146.16 / 90 days = $1.62/day →
 * $49; $100.83 / 23 days = $4.38/day → $131. That reproduces the addendum's
 * "~$49" and "~$131" exactly, where rounding the raw monthly equivalent would
 * give $132.
 */
export function measuredSpending() {
  const rows = DATASET.observedActuals?.monthlyLedgerEstimates ?? [];
  const sum = rows.reduce((s, r) => s + (Number(r.ken_total_est_cost_usd) || 0), 0);
  const tokens = rows.reduce((s, r) => s + (Number(r.ken_total_tokens) || 0), 0);
  const december = rows.find((r) => r.month_utc === '2026-12');
  const dec = Number(december?.ken_total_est_cost_usd ?? 0);
  const decDays = 23;
  const dailyCents = (value, days) => Math.round((value / days) * 100) / 100;
  const ninetyDay = Math.round(dailyCents(sum, 90) * 30);
  const decemberRunRate = Math.round(dailyCents(dec, decDays) * 30);
  return {
    ninetyDayTotal: sum,
    decemberTotal: dec,
    ninetyDay,
    decemberRunRate,
    rawNinetyDay: (sum / 90) * 30,
    rawDecember: (dec / decDays) * 30,
    tokens,
    tokensLabel: `${(tokens / 1e9).toFixed(1)}B`,
    ninetyDayDisplay: `About ${formatUsdWhole(ninetyDay)}`,
    decemberDisplay: `${formatUsdWhole(decemberRunRate)}`,
    ninetyDayTotalDisplay: formatUsdExact(sum),
  };
}

/** Measured 90-day spend card for the real-world usage examples (CD-7.4–7.6). */
export function measuredCardHTML() {
  const m = measuredSpending();
  return `<aside class="hc-measured-card" data-hc-measured-card>
  <p class="hc-eyebrow">My measured 90-day spend</p>
  <p class="hc-measured-line">${esc(formatUsdExact(m.ninetyDayTotal))} over 90 days for ${esc(m.tokensLabel)} tokens — about ${esc(formatUsdWhole(m.ninetyDay))}/month on average, and about ${esc(formatUsdWhole(m.decemberRunRate))}/month at the December 2026 run rate (first 23 days).</p>
  <p class="hc-measured-note">MEASURED model spending · reconstructed from local Hermes + OpenClaw ledgers at dated list prices (Hermes off-peak, OpenClaw per-call peak). Excludes subscriptions, hosting and other extras. Not a complete operating cost.</p>
</aside>`;
}

/* -------------------------------------------------------------------------- */
/* Composite result blocks                                                     */
/* -------------------------------------------------------------------------- */

export function provenanceHTML() {
  const p = provenanceInfo();
  return `<p class="hc-prov">Prices checked ${esc(formatDateLabel(p.pricingVerifiedAt))} · <a href="#how-built" data-hc-open="how-built">Cost assumptions</a><br />
Dataset ${esc(p.bundleVersion)} · deepseek windows ${esc(p.deepseekPricingVersion)} · ${esc(p.notAffiliated)}</p>`;
}

/** Scheduled-work cost line under the background select (omitted at $0). */
export function scheduledCostLine(state, result) {
  if (!result) return '';
  const rows = (result.breakdown ?? []).filter((r) => ['W03', 'W04', 'W05'].includes(r.workload_id));
  const sum = rows.reduce((acc, r) => acc + (Number(r.subtotal_expected_usd) || 0), 0);
  if (sum <= 0) return '';
  return `Scheduled work at this setting: ${formatUsd(sum)}/month`;
}

/** Headline only — lives inside the persistent polite live region. */
export function resultsLiveHTML(state, result) {
  if (!result) return '';
  return resultLiveHTML(state, result);
}

/**
 * Compact live echo of the headline for narrow viewports (A10 · M1).
 *
 * Below the 1100 px desktop breakpoint the result card sits under all three
 * controls, so tapping a usage tile or a model chip changed the total off
 * screen. This small bar is pinned to the bottom of the viewport while the
 * visitor is in the estimator (or an open Customize panel): it shows the same
 * whole-dollar total and range, and links to the full result card. It is NOT a
 * live region (the real headline already announces changes), CSS hides it at
 * >=1100 px, and the client script hides it whenever the real total is on screen.
 */
export function miniLiveHTML(state, result) {
  if (!result) return '';
  const c = result.cost_usd;
  const range = result.range_usd;
  return `<a class="hc-mini-link" href="#bill-breakdown" data-hc-open="bill-breakdown" aria-label="View full cost breakdown">
  <span class="hc-mini-label"><span class="hc-mini-label-full">Estimated</span><span class="hc-mini-label-short">Est.</span></span>
  <span class="hc-mini-total"><strong data-hc-mini-total>${esc(formatUsdWhole(c.total_monthly_expected))}</strong> <span class="hc-mini-unit">/ month</span></span>
  <span class="hc-mini-range">range <span data-hc-mini-range>${esc(formatUsdRangeWhole(range.low, range.high))}</span></span>
  <span class="hc-mini-cta" aria-hidden="true">Breakdown ↓</span>
</a>`;
}

/** Everything after the live region: exact cost lines, warnings, assumptions link. */
export function resultsDetailHTML(state, result) {
  if (!result) return '';
  return `<div class="hc-costblock">
${costLinesHTML(state, result)}
</div>
${warningsHTML(state, result)}
<p class="hc-caption hc-detail-assump"><a href="#assumptions" data-hc-open="assumptions">Detailed workload assumptions ›</a></p>
${provenanceHTML()}`;
}

/**
 * Complete results markup for SSR/tests: a live region around the headline
 * plus the detail block. The browser keeps one live-region node alive and
 * updates its contents instead of re-rendering this string as innerHTML.
 */
export function resultsBodyHTML(state, result) {
  if (!result) return '';
  return `<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true">
${resultsLiveHTML(state, result)}
</div>
${resultsDetailHTML(state, result)}`;
}

export function editorFootHTML(state, result) {
  if (!result) return '';
  return `${addActivityHTML(state)}
<div class="hc-editor-foot">
  <div>
    <p class="hc-eyebrow">Estimated monthly total</p>
    <p class="hc-editor-total">${esc(formatUsd(result.cost_usd.total_monthly_expected))}</p>
    <p class="hc-range">${esc(formatUsdRange(result.range_usd.low, result.range_usd.high))} estimated range</p>
  </div>
  <a class="hc-btn hc-btn-primary" href="#build-your-setup" data-hc-back data-hc-apply>Apply my activities</a>
</div>`;
}

/** Price reference rows for the editorial section (curated API routes). */
export function routeReferenceRows() {
  return DATASET.curatedRoutes
    .filter((r) => r.tab === 'api' && r.provider !== 'local')
    .map((r) => {
      const row = DATASET.priceRows.find((p) => p.provider === r.provider && p.model === r.model && p.regime === r.regime);
      return {
        label: r.label,
        subLine: r.subLine,
        input: row?.inputPer1m ?? null,
        output: row?.outputPer1m ?? null,
        cacheRead: row?.cacheReadPer1m ?? null,
        verified: row?.verifiedDate ?? DATASET.meta.pricingVerifiedAt,
      };
    });
}

export function routeReferenceTableHTML() {
  const rows = routeReferenceRows()
    .map(
      (row) => `<tr>
  <th scope="row">${esc(row.label)}</th>
  <td>${esc(row.subLine)}</td>
  <td class="hc-num">${row.input != null ? `$${row.input.toFixed(2)}` : 'not priced'}</td>
  <td class="hc-num">${row.output != null ? `$${row.output.toFixed(2)}` : 'not priced'}</td>
  <td class="hc-num">${row.cacheRead != null ? `$${row.cacheRead.toFixed(3)}` : 'not published'}</td>
</tr>`,
    )
    .join('\n');
  return `<div class="hc-table-wrap" tabindex="0">
<table class="hc-table">
  <caption class="hc-sr">Dated list prices for the curated API routes, per 1 million tokens, in US dollars</caption>
  <thead>
    <tr><th scope="col">Route</th><th scope="col">Access</th><th scope="col">Input / 1M</th><th scope="col">Output / 1M</th><th scope="col">Cached input / 1M</th></tr>
  </thead>
  <tbody>
${rows}
  </tbody>
</table>
</div>`;
}
