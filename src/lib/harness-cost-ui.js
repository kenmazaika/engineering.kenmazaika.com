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
  frequencyBandForUnits,
  profilePreset,
  powerEnabled,
  unitsForFrequencyBand as unitsForFrequencyBandRaw,
  validateInputs,
} from './harness-cost-engine.js';

export const UI_VERSION = '1.0.0';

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

export function defaultState(overrides = {}) {
  const base = {
    v: 1,
    harness: 'both',
    profile: 'personal_assistant',
    intensity: 'typical',
    background: null,
    activities: [],
    route: defaultRoute(),
    subscription: { enabled: false, planId: null, alreadyPaid: true, fallbackShare: 0 },
    hosting: {
      id: 'CFG-02',
      touched: false,
      ownershipOptIn: false,
      electricityOverrideUsd: null,
      wattsOverride: null,
      kwhRate: DATASET.hosting.electricity.rateUsdPerKwh,
    },
    supporting: { mode: 'default_free_tier' },
    power: { enabled: false, explicit: false, priceWindow: 'off_peak' },
    advanced: { enabled: false },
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
    supporting: {
      mode: ['default_free_tier', 'list_price', 'explicit', 'none'].includes(raw.supporting?.mode)
        ? raw.supporting.mode
        : 'default_free_tier',
    },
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
  };
}

function normalizeHosting(hosting) {
  const id = hostingRow(hosting?.id) ? hosting.id : 'CFG-02';
  const kwhRate = Number(hosting?.kwhRate);
  return {
    id,
    touched: hosting?.touched === true,
    ownershipOptIn: hosting?.ownershipOptIn === true,
    electricityOverrideUsd: hosting?.electricityOverrideUsd != null && Number.isFinite(Number(hosting.electricityOverrideUsd)) ? Number(hosting.electricityOverrideUsd) : null,
    wattsOverride: hosting?.wattsOverride != null && Number.isFinite(Number(hosting.wattsOverride)) ? Number(hosting.wattsOverride) : null,
    kwhRate: Number.isFinite(kwhRate) && kwhRate > 0 ? kwhRate : DATASET.hosting.electricity.rateUsdPerKwh,
  };
}

function normalizePower(power) {
  const out = power && typeof power === 'object' ? cloneJson(power) : {};
  delete out.enabled;
  if (!('priceWindow' in out) || !out.priceWindow) out.priceWindow = 'off_peak';
  out.explicit = power?.explicit === true;
  return out;
}

function normalizeAdvanced(advanced) {
  const out = advanced && typeof advanced === 'object' ? cloneJson(advanced) : {};
  delete out.enabled;
  return { ...out, enabled: false };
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
  const overrides = effective
    .filter((row, i) => {
      const base = sameShape ? baseline[i] : baseline.find((p) => p.workload_id === row.workload_id && (p.band ?? null) === (row.band ?? null));
      return !base || base.workload_id !== row.workload_id || (base.band ?? null) !== (row.band ?? null) || Number(base.units_per_month) !== Number(row.units_per_month);
    })
    .map((row) => {
      const suffix = row.band === 'extended' ? 'e' : row.band === 'medium' ? 'm' : '';
      return `${row.workload_id}${suffix}:${Number(row.units_per_month)}`;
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
  if (state.power?.priceWindow && state.power.priceWindow !== 'off_peak') params.set('win', state.power.priceWindow);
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
  const known = new Set(['v', 'h', 'p', 'i', 'b', 'w', 'm', 's', 'plan', 'paid', 'hst', 'own', 'pw', 'win', 'mode', 'acc']);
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
      const last = idPart.slice(-1);
      if (idPart.startsWith('W') && ['e', 'm'].includes(last) && /^W\d+$/.test(idPart.slice(0, -1))) {
        id = idPart.slice(0, -1);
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
      const existing = rows.find((r) => r.workload_id === id && (r.band ?? null) === band);
      if (existing) {
        existing.units_per_month = units;
        existing.source = 'edit';
        existing.edited = true;
      } else {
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
      }
    }
  }

  const m = params.get('m');
  if (m) {
    const curated = routeByKey(m);
    if (curated) {
      state.route = { provider: curated.provider, model: curated.model, regime: curated.regime, routeKey: curated.routeKey };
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
    if (['off_peak', 'mixed_uniform', 'peak', 'schedule'].includes(win)) state.power.priceWindow = win;
    else notices.push('Unknown pricing window in the link — showing off-peak.');
  }
  if (params.get('mode') === 'busy' && powerEnabled(state)) state.view.scenario = 'busy';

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
  const resolved = {
    ...state,
    activities: state.activities && state.activities.length ? state.activities.map((r) => ({ ...r })) : presetRows(state.profile),
    background: state.background ?? defaultBackgroundFor(state.profile),
    hosting: { ...state.hosting, id: resolvedHostingId(state) },
  };
  resolved.power = { ...state.power, enabled: powerEnabled(resolved) };
  return resolved;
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
export function routeShortLabel(route) {
  const curated = route?.routeKey ? routeByKey(route.routeKey) : null;
  const label = curated?.label ?? routeLabel(route);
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
  return `${provider} ${plan.planName}`;
}

export function summaryLine(state, result) {
  const host = hostingShortLabel(result?.hosting_detail?.hosting_id ?? resolvedHostingId(state));
  const profileName = profileLabel(state.profile);
  const intensity = intensityLabel(state.intensity);
  const route = routeShortLabel(state.route);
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

/** Grouped editor markup: "Work you ask it to do" then "Work it does automatically". */
export function editorRowsHTML(state, result) {
  const rows = effectiveActivities(state);
  const asked = rows.filter((r) => !['W03', 'W04', 'W05'].includes(r.workload_id));
  const auto = rows.filter((r) => ['W03', 'W04', 'W05'].includes(r.workload_id));
  const byId = (row) => rows.indexOf(row);
  asked.sort((a, b) => byId(a) - byId(b));
  const sections = [];
  sections.push(editorGroupHTML('Work you ask it to do', asked, state, result));
  if (auto.length) sections.push(editorGroupHTML('Work it does automatically', auto, state, result));
  return sections.join('\n');
}

function editorGroupHTML(title, rows, state, result) {
  if (!rows.length) return '';
  const body = rows.length ? activityRowsForGroup(rows, state, result) : '';
  return `<h3 class="hc-h3 hc-editor-group-title">${esc(title)}</h3>
${body}`;
}

function activityRowsForGroup(rows, state, result) {
  const breakdown = result?.breakdown ?? [];
  const costFor = (row) => {
    const match = breakdown.find((b) => b.workload_id === row.workload_id && (b.band ?? null) === (row.band ?? null));
    return match ? match.subtotal_expected_usd : null;
  };
  return rows
    .map((row) => {
      const cost = costFor(row);
      const isScheduled = ['W03', 'W04', 'W05'].includes(row.workload_id);
      const key = `${row.workload_id}${row.band ? `-${row.band}` : ''}`;
      return `<div class="hc-act-row" data-hc-act-key="${esc(key)}">
  <div class="hc-act-head">
    <label class="hc-act-label" for="hc-act-${esc(key)}">${esc(activityLabel(row))}</label>
    <span class="hc-act-cost"${cost != null ? '' : ' hidden'}>${cost != null ? esc(formatUsd(cost)) : ''}</span>
  </div>
  <p class="hc-act-desc">${esc(activityDescription(row))}${isScheduled ? ' <span class="hc-tag">scheduled</span>' : ''}</p>
  <select class="hc-select" id="hc-act-${esc(key)}" data-hc-activity="${esc(row.workload_id)}" data-hc-band="${esc(row.band ?? '')}" data-hc-focus-key="act-${esc(key)}">
    ${frequencyOptionsHTML(row.units_per_month)}
  </select>
  <p class="hc-act-units">${esc(describeUnitsCount(row.units_per_month))}</p>
  <div class="hc-act-custom"${bandForUnits(row.units_per_month) === 'custom' ? '' : ' hidden'}>
    <label for="hc-act-custom-${esc(key)}">Times a month</label>
    <input class="hc-input" id="hc-act-custom-${esc(key)}" type="number" inputmode="decimal" min="0" max="10000" step="0.1" value="${esc(formatUnits(row.units_per_month))}" data-hc-activity-custom="${esc(row.workload_id)}" data-hc-band="${esc(row.band ?? '')}" data-hc-focus-key="act-custom-${esc(key)}" />
  </div>
</div>`;
    })
    .join('\n');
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
    subLine: routeSubLabel(state.route),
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

export function usageBoxHTML(state, result) {
  return `<div class="hc-usage">
  <p class="hc-usage-title">Your typical usage</p>
  <p class="hc-usage-text">${esc(usageSentence(result, state))}</p>
  <p class="hc-usage-link"><a href="#activities" data-hc-open="activities">Edit usage ›</a></p>
</div>`;
}

export function breakdownHTML(state, result) {
  if (!result) return '';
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
  return `<div class="hc-table-wrap">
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
<p class="hc-caption">This scenario also routes simple web research to the API. Plans cover what you ask for interactively. Autonomous and background work usually stays on the API. We only treat a plan as covering your conversations — “included if covered”, not guaranteed.</p>
${creditsNote}
${payback}
${apiOnlyTotal ? `<p class="hc-usage-link"><a href="#compare" data-hc-open="compare">Compare with API-only setup ›</a> <span class="hc-caption">API-only estimate for the same setup: ${esc(apiOnlyTotal)}/month.</span></p>` : ''}`;
}

export function noticeHTML(notices) {
  if (!notices || !notices.length) return '';
  return notices.map((n) => `<p class="hc-notice-line">${esc(n)}</p>`).join('\n');
}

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
  return `<div class="hc-table-wrap">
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

/** Everything inside the live results region: headline, cost lines, warnings, usage, provenance. */
export function resultsBodyHTML(state, result) {
  if (!result) return '';
  return `<div class="hc-live" data-hc-live aria-live="polite" aria-atomic="true">
${headlineHTML(state, result)}
</div>
<div class="hc-costblock">
${costLinesHTML(state, result)}
</div>
${warningsHTML(state, result)}
${usageBoxHTML(state, result)}
${provenanceHTML()}`;
}

export function editorFootHTML(state, result) {
  if (!result) return '';
  return `<div class="hc-editor-foot">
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
  return `<div class="hc-table-wrap">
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
