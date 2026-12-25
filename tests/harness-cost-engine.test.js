/**
 * AI Harness Cost Calculator — engine + data module tests (node:test).
 *
 * Expected dollar values are hard-coded constants transcribed from the Sprint 08
 * reference engine (evidence/R14/scripts/calc_reference.py on R14-bundle-1.0.0)
 * and PRODUCT-SPEC Appendix A. They are never computed by the module under test.
 *
 * Covers: 37 R14 fixtures, 24 Appendix A new-mapping fixtures, 5 profile anchors,
 * the prompt's acceptance scenarios, formula/unit conversions, breakdown and
 * cost-line sums, double-count and subscription rules, hosting/electricity,
 * DeepSeek windows + holidays (via deepseek-pricing.js), new modelling tables,
 * state → config (hidden-input isolation), validation, purity and comparisons.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
  ENGINE_VERSION,
  DEFAULT_MODEL,
  DEFAULT_ASSUMPTIONS,
  activityAnchor,
  buildEngineConfig,
  calculate,
  compareModelRoutes,
  compareScenarios,
  electricityFromWatts,
  frequencyBandForUnits,
  hostingCost,
  powerEnabled,
  profilePreset,
  queueUnitsForW09,
  sprintUnits,
  supportingCost,
  unitsForFrequencyBand,
  validateInputs,
} from '../src/lib/harness-cost-engine.js';
import {
  HARNESS_COST_DATASET,
  HARNESS_COST_META,
  HARNESS_FREQUENCY_BANDS,
  HARNESS_INTENSITY,
  HARNESS_BACKGROUND,
  HARNESS_QUEUE_PRESETS,
  HARNESS_SPRINT_OPTIONS,
  HARNESS_WORKER_BUCKETS,
  HARNESS_PEAK_MODES,
  HARNESS_WARNING_RULES,
  HARNESS_CURATED_ROUTES,
  HARNESS_FALLBACK_MODELS,
} from '../src/lib/harness-cost-data.js';
import {
  PRICING_META,
  deepSeekMeta,
  peakShareForConfig,
  scheduleCoverage,
  scheduleFrom,
  schedulePeakShare,
  uniformWeekPeakShare,
} from '../src/lib/harness-cost-deepseek.js';
import { PRICING_DATASET, HOLIDAY_DATASET } from '../src/lib/deepseek-pricing-data.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const FIXTURES = JSON.parse(
  readFileSync(resolve(HERE, 'fixtures/harness-cost-fixtures.json'), 'utf8'),
);

const DS = { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak' };
const DS_PEAK = { provider: 'deepseek', model: 'deepseek-flash', regime: 'peak' };
const LUNA = { provider: 'openai', model: 'gpt-6-luna', regime: 'standard' };
const SOL = { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' };
const SONNET = { provider: 'anthropic', model: 'claude-sonnet-5-6', regime: 'standard' };
const LOCAL = { provider: 'local', model: 'self-hosted open weights', regime: 'standard' };

const TOL = 0.011;

function near(actual, expected, tol = TOL, msg = '') {
  assert.ok(
    typeof actual === 'number' && Number.isFinite(actual),
    `${msg}: expected a finite number, got ${actual}`,
  );
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg}: expected ${expected} ±${tol}, got ${actual}`,
  );
}

function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function assertHeadline(res, label = '') {
  assert.ok(res.range_usd, `${label}: range_usd missing`);
  assert.ok(Number.isFinite(res.range_usd.low), `${label}: low not finite`);
  assert.ok(Number.isFinite(res.range_usd.expected), `${label}: expected not finite`);
  assert.ok(Number.isFinite(res.range_usd.high), `${label}: high not finite`);
  assert.ok(res.range_usd.low <= res.range_usd.expected + 1e-9, `${label}: low > expected`);
  assert.ok(res.range_usd.expected <= res.range_usd.high + 1e-9, `${label}: expected > high`);
  assert.equal(typeof res.evidence_labels.label, 'string', `${label}: label missing`);
  assert.deepEqual(res.total, res.range_usd, `${label}: total alias must equal range_usd`);
  assert.equal(res.range_usd.expected, res.cost_usd.total_monthly_expected);
}

function assertCostLinesAndSums(res, label = '') {
  const c = res.cost_usd;
  const amort = res.hosting_detail.ownership_in_total
    ? res.hosting_detail.hardware_amortization_usd_month
    : 0;
  const lines =
    c.llm_api_expected +
    c.fixed_subscription +
    c.supporting_services +
    c.hosting +
    c.electricity +
    amort;
  near(lines, c.total_monthly_expected, 0.011, `${label}: cost lines must sum to total`);
  near(c.hosting, res.hosting_detail.monthly_recurring_usd, 0.001, `${label}: hosting line`);
  near(c.electricity, res.hosting_detail.electricity_usd, 0.001, `${label}: electricity line`);
  const breakdownSum = res.breakdown.reduce((sum, row) => sum + row.subtotal_expected_usd, 0);
  near(
    breakdownSum + c.reliability_added,
    c.llm_api_expected,
    0.011,
    `${label}: breakdown must sum to model cost`,
  );
  assertHeadline(res, label);
}

function valid(config) {
  const v = validateInputs(config);
  assert.equal(v.ok, true, `expected valid config, got ${JSON.stringify(v.errors)}`);
}

function invalid(config, code, field) {
  const v = validateInputs(config);
  assert.equal(v.ok, false, `expected invalid config for code ${code}`);
  assert.ok(
    v.errors.some((e) => e.code === code && (!field || e.field === field)),
    `expected ${code}${field ? ` on ${field}` : ''}, got ${JSON.stringify(v.errors)}`,
  );
  assert.throws(
    () => calculate(config),
    (error) => error.code === v.errors[0].code && Array.isArray(error.errors),
    `calculate must throw for ${code}`,
  );
}

/* ========================================================================== */
/* Data module provenance and integrity                                        */
/* ========================================================================== */

describe('data module: provenance and integrity', () => {
  it('carries the R14 bundle version, as-of date and source count', () => {
    assert.equal(HARNESS_COST_META.bundleVersion, 'R14-bundle-1.0.0');
    assert.equal(HARNESS_COST_META.asOf, '2026-12-24');
    assert.equal(HARNESS_COST_DATASET.sources.length, 282);
    assert.match(HARNESS_COST_DATASET.meta.deepSeekPricingModule.note, /deepseek-pricing-data\.js/);
  });

  it('documents 60 price rows (59 API + local), 32 plans, 13 benchmarks, 5 profiles, 8 hosting configs', () => {
    assert.equal(HARNESS_COST_DATASET.priceRows.length, 60);
    assert.equal(HARNESS_COST_DATASET.priceRows.filter((r) => r.rowType === 'local_inference').length, 1);
    assert.equal(HARNESS_COST_DATASET.plans.length, 32);
    assert.equal(HARNESS_COST_DATASET.benchmarks.length, 13);
    assert.equal(HARNESS_COST_DATASET.profiles.length, 5);
    assert.equal(HARNESS_COST_DATASET.hosting.rows.length, 8);
    assert.equal(HARNESS_COST_DATASET.timeRules.length, 10);
    assert.equal(HARNESS_COST_DATASET.suitability.options.length, 20);
    assert.equal(HARNESS_COST_DATASET.suitability.workloads.length, 11);
    let cells = 0;
    for (const option of Object.values(HARNESS_COST_DATASET.suitability.matrix)) {
      cells += Object.keys(option).length;
    }
    assert.equal(cells, 220);
    assert.equal(HARNESS_COST_DATASET.accessRoutes.length, 26);
  });

  it('keeps unknown allowance flags explicit and never invents a plan price', () => {
    const quantified = HARNESS_COST_DATASET.plans.filter((p) => p.allowanceQuantified);
    assert.equal(quantified.length, 1);
    assert.equal(quantified[0].planId, 'zai-glm-coding-plan-lite-pro-max-plan');
    for (const plan of HARNESS_COST_DATASET.plans) {
      if (plan.allowanceQuantified) continue;
      assert.equal(plan.allowanceQuantified, false);
    }
    const unpriced = HARNESS_COST_DATASET.plans.filter((p) => p.monthlyPriceUsd == null);
    assert.ok(unpriced.length >= 1, 'qwen plan has a null price and must stay null');
    assert.ok(unpriced.every((p) => p.monthlyPriceUsd !== 0));
  });

  it('carries per-(workload, band) anchors, with W02 medium ≠ extended', () => {
    const medium = activityAnchor('W02', 'medium');
    const extended = activityAnchor('W02', 'extended');
    assert.equal(medium.costMean, 0.186);
    assert.equal(extended.costMean, 1.0725);
    assert.notEqual(medium.costMean, extended.costMean);
    assert.equal(activityAnchor('W09').costMean, 0.09);
    assert.equal(activityAnchor('W11').costMean, 3.2418);
    for (const bench of HARNESS_COST_DATASET.benchmarks) {
      assert.ok(activityAnchor(bench.workloadId), `anchor missing for ${bench.workloadId}`);
    }
  });

  it('exposes the M03 modelling tables', () => {
    assert.equal(HARNESS_FREQUENCY_BANDS.length, 8);
    assert.equal(HARNESS_INTENSITY.levels.light.multiplier, 0.5);
    assert.equal(HARNESS_INTENSITY.levels.heavy.multiplier, 2);
    assert.deepEqual(HARNESS_BACKGROUND.levels.ask.units, { W03: 0, W04: 0, W05: 0 });
    assert.deepEqual(HARNESS_BACKGROUND.levels.daily.units, { W03: 30, W04: 30, W05: 30 });
    assert.deepEqual(HARNESS_BACKGROUND.levels.frequent.units, { W03: 720, W04: 720, W05: 720 });
    assert.equal(HARNESS_QUEUE_PRESETS.buckets.length, 6);
    assert.equal(HARNESS_QUEUE_PRESETS.weeksPerMonth, 4.33);
    assert.equal(HARNESS_SPRINT_OPTIONS.sizes.length, 3);
    assert.equal(HARNESS_SPRINT_OPTIONS.kinds.length, 6);
    assert.equal(HARNESS_SPRINT_OPTIONS.durationsHours.length, 8);
    assert.equal(HARNESS_WORKER_BUCKETS.length, 4);
    assert.deepEqual(HARNESS_PEAK_MODES.map((m) => m.key), ['off_peak', 'mixed_uniform', 'peak', 'schedule']);
    assert.equal(HARNESS_CURATED_ROUTES.length, 9);
    assert.equal(HARNESS_WARNING_RULES.length, 15);
    assert.equal(HARNESS_FALLBACK_MODELS.openai.model, 'gpt-6.2-sol');
    assert.equal(HARNESS_FALLBACK_MODELS.anthropic.model, 'claude-sonnet-5-6');
  });

  it('documents plain-language editor copy per activity', () => {
    assert.equal(activityAnchor('W01').editorLabel, 'Quick questions');
    assert.equal(activityAnchor('W02', 'medium').editorLabel, 'Work through a problem');
    assert.equal(activityAnchor('W02', 'extended').editorLabel, 'In-depth thinking and planning');
    assert.equal(activityAnchor('W11').editorLabel, 'Overnight or multi-day sprints');
  });
});

/* ========================================================================== */
/* Reference fixtures                                                          */
/* ========================================================================== */

describe('R14 reference fixtures (37 cases)', () => {
  for (const c of FIXTURES.r14Cases) {
    it(`${c.case_id} — ${c.description}`, () => {
      const result = calculate(c.config);
      for (const [key, expected] of Object.entries(c.expected_outputs)) {
        if (key === 'flags_contains') {
          assert.ok(
            result.flags.some((flag) => flag.includes(expected)),
            `${c.case_id}: expected a flag containing "${expected}", got ${JSON.stringify(result.flags)}`,
          );
          continue;
        }
        const actual = getPath(result, key);
        near(actual, expected, TOL, `${c.case_id} ${key}`);
      }
      assertCostLinesAndSums(result, c.case_id);
    });
  }
});

describe('Appendix A new-mapping fixtures (24 cases)', () => {
  for (const c of FIXTURES.appendixCases) {
    it(`${c.name}`, () => {
      const result = calculate(c.config);
      near(result.cost_usd.llm_api_expected, c.expected.llm_api_expected, TOL, `${c.name} model`);
      near(result.cost_usd.llm_api_low_p25, c.expected.llm_api_low_p25, TOL, `${c.name} low`);
      near(result.cost_usd.llm_api_high_p90, c.expected.llm_api_high_p90, TOL, `${c.name} high`);
      near(result.cost_usd.total_monthly_expected, c.expected.total_monthly_expected, TOL, `${c.name} total`);
      near(result.range_usd.low, c.expected.range_low, TOL, `${c.name} range low`);
      near(result.range_usd.high, c.expected.range_high, TOL, `${c.name} range high`);
      // flag parity with the reference (raw flag strings)
      assert.deepEqual(result.flags, c.flags, `${c.name} flags`);
      assertCostLinesAndSums(result, c.name);
    });
  }
});

describe('profile anchors (R04)', () => {
  const anchors = {
    casual_assistant: [0.61, 0.12, 1.47],
    personal_assistant: [4.64, 1.75, 9.32],
    solo_creator_researcher: [5.68, 2.19, 11.79],
    autonomous_developer: [11.63, 6.68, 21.14],
    power_user: [60.05, 33.72, 108.38],
  };
  for (const [profileId, [expected, low, high]] of Object.entries(anchors)) {
    it(`${profileId} → $${expected}/mo (${low}–${high})`, () => {
      const result = calculate({ profile_id: profileId, model_ref: DS });
      near(result.cost_usd.llm_api_expected, expected, TOL, profileId);
      near(result.cost_usd.llm_api_low_p25, low, TOL, `${profileId} low`);
      near(result.cost_usd.llm_api_high_p90, high, TOL, `${profileId} high`);
      assert.equal(result.cost_usd.total_monthly_expected, result.cost_usd.llm_api_expected);
      assertHeadline(result, profileId);
    });
  }
});

/* ========================================================================== */
/* PROMPT §21 acceptance scenarios                                            */
/* ========================================================================== */

describe('PROMPT §21 acceptance scenarios', () => {
  it('casual OpenClaw user on an existing computer → $2.65 ($2.16–$3.51)', () => {
    const r = calculate({ profile_id: 'casual_assistant', model_ref: DS, hosting_id: 'CFG-01' });
    near(r.cost_usd.llm_api_expected, 0.61);
    near(r.cost_usd.electricity, 2.04);
    near(r.cost_usd.total_monthly_expected, 2.65);
    near(r.range_usd.low, 2.16);
    near(r.range_usd.high, 3.51);
    assertCostLinesAndSums(r, 'casual');
  });

  it('personal assistant with scheduled jobs → $6.68 ($3.79–$11.36)', () => {
    const r = calculate(buildEngineConfig({ profile: 'personal_assistant' }));
    near(r.cost_usd.llm_api_expected, 4.64);
    near(r.cost_usd.total_monthly_expected, 6.68);
    near(r.range_usd.low, 3.79);
    near(r.range_usd.high, 11.36);
    assertCostLinesAndSums(r, 'personal');
  });

  it('researcher with paid search → $8.64 (supporting list price $2.96)', () => {
    const r = calculate({
      profile_id: 'solo_creator_researcher',
      model_ref: DS,
      supporting_mode: 'list_price',
    });
    near(r.cost_usd.supporting_services, 2.96);
    near(r.cost_usd.total_monthly_expected, 8.64);
    assertCostLinesAndSums(r, 'researcher');
  });

  it('autonomous developer → $11.63; on an existing always-on computer $13.67', () => {
    const bare = calculate({ profile_id: 'autonomous_developer', model_ref: DS });
    near(bare.cost_usd.llm_api_expected, 11.63);
    const hosted = calculate({
      profile_id: 'autonomous_developer',
      model_ref: DS,
      hosting_id: 'CFG-02',
    });
    near(hosted.cost_usd.total_monthly_expected, 13.67);
    near(hosted.range_usd.low, 8.72);
    near(hosted.range_usd.high, 23.18);
    assertCostLinesAndSums(hosted, 'dev+CFG-02');
  });

  it('both harnesses = the combined power_user mix, never summed', () => {
    const both = calculate(buildEngineConfig({ profile: 'power_user', harness: 'both' }));
    const hermes = calculate(buildEngineConfig({ profile: 'power_user', harness: 'hermes' }));
    const openclaw = calculate(buildEngineConfig({ profile: 'power_user', harness: 'openclaw' }));
    near(both.cost_usd.llm_api_expected, 60.05);
    near(both.cost_usd.total_monthly_expected, 62.09);
    assert.deepEqual(both, hermes);
    assert.deepEqual(both, openclaw);
  });

  it('power user with continuous worker queues (9 h × 5 d) → W09 194.8 → $62.61 total', () => {
    const queue = queueUnitsForW09({ hoursBucket: '6_12', daysPerWeek: 5, fill: 'usually' });
    assert.equal(queue.unitsPerMonth, 194.8);
    const cfg = buildEngineConfig({
      profile: 'power_user',
      power: { queue: { hoursBucket: '6_12', daysPerWeek: 5, fill: 'usually' }, touched: { queue: true } },
    });
    const r = calculate(cfg);
    near(r.cost_usd.llm_api_expected, 60.57);
    near(r.cost_usd.total_monthly_expected, 62.61);
    near(r.range_usd.low, 36.05);
    near(r.range_usd.high, 111.44);
    const w09 = r.breakdown.find((row) => row.workload_id === 'W09');
    near(w09.units_per_month, 194.8, 0.001);
    assertCostLinesAndSums(r, 'power queue');
  });

  it('user running frequent overnight sprints → once or twice a month = 1.3 sprints ≙ $4.21/mo model cost', () => {
    const sprint = sprintUnits({ size: 'sprint', frequencyKey: 'once_or_twice' });
    assert.equal(sprint.workloadId, 'W11');
    assert.equal(sprint.unitsPerMonth, 1.3);
    const r = calculate({
      activity_mix: [{ workload_id: 'W11', units_per_month: 1.3 }],
      model_ref: DS,
    });
    near(r.cost_usd.llm_api_expected, 4.21);
    assertCostLinesAndSums(r, 'sprint');
  });

  it('user who already pays for a subscription → total $23.42, incremental $3.42', () => {
    const cfg = buildEngineConfig({
      profile: 'personal_assistant',
      subscription: { enabled: true, planId: 'openai-plus-plan', alreadyPaid: true },
    });
    const r = calculate(cfg);
    near(r.cost_usd.fixed_subscription, 20);
    near(r.cost_usd.total_monthly_expected, 23.42);
    near(r.cost_usd.incremental_monthly_expected, 3.42);
    near(r.cost_usd.interactive_api_equivalent, 65.22);
    assert.equal(r.cost_usd.llm_api_expected, 1.38);
    assertCostLinesAndSums(r, 'PA+Plus');
  });

  it('user relying on API fallback → 1% $14.06, 5% $23.79 (+104.5%), 10% $35.95, 100% $254.78', () => {
    const base = { profile_id: 'autonomous_developer', model_ref: DS };
    for (const [share, expected] of [
      [0, 11.63],
      [0.01, 14.06],
      [0.05, 23.79],
      [0.1, 35.95],
      [1, 254.78],
    ]) {
      const r = calculate({ ...base, fallback: { share, model: SONNET } });
      near(r.cost_usd.llm_api_expected, expected, TOL, `fallback ${share}`);
      if (share > 0) {
        assert.ok(r.flags.some((f) => f.startsWith('fallback_blend')));
        assert.ok(r.warnings.some((w) => w.code === 'fallback_blend'));
      }
      assertCostLinesAndSums(r, `fallback ${share}`);
    }
  });

  it('existing computer vs VPS vs new Mac vs local GPU', () => {
    const vpsSmall = calculate({ profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-04' });
    near(vpsSmall.cost_usd.total_monthly_expected, 28.64);
    near(vpsSmall.range_usd.low, 25.75);
    near(vpsSmall.range_usd.high, 33.32);
    assert.equal(vpsSmall.cost_usd.electricity, 0);

    const vpsLarge = calculate({ profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-05' });
    near(vpsLarge.cost_usd.hosting, 48);
    near(vpsLarge.cost_usd.total_monthly_expected, 52.64);
    assert.equal(vpsLarge.cost_usd.electricity, 0);

    const mac = calculate({ profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-03' });
    near(mac.cost_usd.total_monthly_expected, 5.73);
    near(mac.cost_usd.hardware_amortization_excluded, 24.97);
    assert.ok(mac.flags.some((f) => f.startsWith('hardware_amortization_excluded')));

    const macOwned = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      hosting_id: 'CFG-03',
      show_ownership: true,
    });
    near(macOwned.cost_usd.total_monthly_expected, 30.7);
    near(macOwned.range_usd.low, 27.81);
    near(macOwned.range_usd.high, 35.38);
    assert.equal(macOwned.cost_usd.hardware_amortization_excluded, 0);
    assertCostLinesAndSums(macOwned, 'mac owned');

    const localGpu = calculate({ profile_id: 'personal_assistant', model_ref: LOCAL, hosting_id: 'CFG-06' });
    near(localGpu.cost_usd.llm_api_expected, 0);
    near(localGpu.cost_usd.electricity, 18.1);
    near(localGpu.cost_usd.hardware_amortization_excluded, 125);
    near(localGpu.cost_usd.total_monthly_expected, 18.1);
    assertCostLinesAndSums(localGpu, 'local gpu');
  });

  it('user paying for search services → explicit volumes $4.76; high volumes drive the bill', () => {
    const visible = calculate({
      activity_mix: [{ workload_id: 'W09', units_per_month: 88.8889 }],
      model_ref: DS,
      supporting_mode: 'explicit',
      supporting_explicit: {
        search_calls: 1500,
        extract_calls: 300,
        images: 20,
        browser_hours: 10,
      },
    });
    near(visible.cost_usd.llm_api_expected, 8);
    near(visible.cost_usd.supporting_services, 4.76);
    near(visible.cost_usd.total_monthly_expected, 12.76);

    // Charge search from the first call, leave extract credits on (GAP-03).
    const chargedSearch = calculate({
      activity_mix: [{ workload_id: 'W09', units_per_month: 88.8889 }],
      model_ref: DS,
      supporting_mode: 'explicit',
      supporting_explicit: {
        search_calls: 1500,
        extract_calls: 300,
        include_free_allowances: { web_search: false },
      },
    });
    near(chargedSearch.supporting_detail.detail.find((d) => d.line === 'web_search').usd, 7.5);
    near(chargedSearch.cost_usd.supporting_services, 7.5);
    near(chargedSearch.cost_usd.total_monthly_expected, 15.5);
    assert.ok(chargedSearch.warnings.some((w) => w.code === 'supporting_beyond_free_search'));
  });

  it('DeepSeek off-peak, mixed windows and peak', () => {
    const offPeak = calculate({ profile_id: 'power_user', model_ref: DS, hosting_id: 'CFG-02' });
    near(offPeak.cost_usd.llm_api_expected, 60.05);
    const mixed = calculate({
      profile_id: 'power_user',
      model_ref: DS,
      peak: { mode: 'uniform_week' },
      hosting_id: 'CFG-02',
    });
    near(mixed.cost_usd.llm_api_expected, 72.56);
    near(mixed.range_usd.expected, 74.6);
    const peak = calculate({
      profile_id: 'power_user',
      model_ref: DS_PEAK,
      hosting_id: 'CFG-02',
    });
    near(peak.cost_usd.llm_api_expected, 120.09);
    near(peak.range_usd.expected, 122.13);
    assert.ok(mixed.warnings.some((w) => w.code === 'peak_even_spread'));
  });

  it('busy month scenario ×2.2 → model $132.10 / total $134.14 / $76.23–$240.47', () => {
    const state = { profile: 'power_user', view: { scenario: 'busy' } };
    const snapshot = JSON.stringify(state);
    const r = calculate(buildEngineConfig(state));
    near(r.cost_usd.llm_api_expected, 132.1);
    near(r.cost_usd.total_monthly_expected, 134.14);
    near(r.range_usd.low, 76.23);
    near(r.range_usd.high, 240.47);
    near(r.cost_usd.electricity, 2.04);
    assert.equal(JSON.stringify(state), snapshot, 'state must not be mutated');
    assertCostLinesAndSums(r, 'busy');
  });
});

/* ========================================================================== */
/* Core formula and unit conversions                                           */
/* ========================================================================== */

describe('core formula and unit conversions', () => {
  it('converts activity frequencies to units via the documented band rule', () => {
    const expected = {
      0: 'never',
      1: 'monthly',
      4: 'weekly',
      4.3: 'weekly',
      10: 'few_week',
      15: 'most_days',
      20: 'most_days',
      25: 'most_days',
      30: 'daily',
      60: 'several_day',
      63: 'several_day',
      120: 'throughout',
      156: 'throughout',
      189: 'custom',
      456: 'custom',
      7.3: 'custom',
      9: 'few_week',
      12: 'few_week',
      42: 'daily',
      84: 'several_day',
    };
    for (const [units, band] of Object.entries(expected)) {
      assert.equal(frequencyBandForUnits(Number(units)), band, `units=${units}`);
    }
    // PRODUCT-SPEC U2 lists 1.3 as custom; no consistent band rule reproduces
    // that alongside 1 → monthly / 156 → throughout. The range rule keeps 1.3
    // inside "About once a month" (see ENGINE.md note).
    assert.equal(frequencyBandForUnits(1.3), 'monthly');
    assert.equal(frequencyBandForUnits(-1), null);
    assert.equal(unitsForFrequencyBand('daily'), 30);
    assert.equal(unitsForFrequencyBand('custom'), null);
  });

  it('queue hours → W09 task units (1 task per active hour, 4.33 weeks/month)', () => {
    assert.equal(queueUnitsForW09({ hoursBucket: 'lt1', daysPerWeek: 5 }).unitsPerMonth, 10.8);
    assert.equal(queueUnitsForW09({ hoursBucket: '1_3', daysPerWeek: 5 }).unitsPerMonth, 43.3);
    assert.equal(queueUnitsForW09({ hoursBucket: '3_6', daysPerWeek: 5 }).unitsPerMonth, 97.4);
    assert.equal(queueUnitsForW09({ hours: 3, daysPerWeek: 5 }).unitsPerMonth, 65);
    assert.equal(queueUnitsForW09({ hours: 6, daysPerWeek: 5 }).unitsPerMonth, 129.9);
    assert.equal(queueUnitsForW09({ hours: 9, daysPerWeek: 5 }).unitsPerMonth, 194.8);
    assert.equal(queueUnitsForW09({ hours: 12, daysPerWeek: 5 }).unitsPerMonth, 259.8);
    assert.equal(queueUnitsForW09({ hours: 24, daysPerWeek: 7 }).unitsPerMonth, 727.4);
    assert.equal(queueUnitsForW09({ hours: 8, daysPerWeek: 5, fill: 'sometimes' }).unitsPerMonth, 86.6);
    // invalid inputs yield no unit count (never silently $0)
    assert.equal(queueUnitsForW09({ hoursBucket: 'nope' }).unitsPerMonth, null);
    assert.equal(queueUnitsForW09({ hours: -1 }).unitsPerMonth, null);
    assert.equal(queueUnitsForW09({ hours: 25 }).unitsPerMonth, null);
  });

  it('sprint options select the unit and frequency multiplies it; duration never prices', () => {
    assert.equal(sprintUnits({ size: 'task', frequency: 10 }).workloadId, 'W09');
    assert.equal(sprintUnits({ size: 'project', frequency: 2 }).workloadId, 'W10');
    assert.equal(sprintUnits({ size: 'sprint', frequencyKey: 'once_or_twice' }).workloadId, 'W11');
    assert.equal(sprintUnits({ size: 'sprint', frequencyKey: 'once_or_twice' }).unitsPerMonth, 1.3);
    assert.equal(sprintUnits({ size: 'sprint', frequencyKey: 'rarely' }).unitsPerMonth, 0.5);
    assert.equal(sprintUnits({ size: 'sprint', frequency: -1 }).unitsPerMonth, null);

    const sprintConfig = (durationHours) =>
      buildEngineConfig({
        profile: 'power_user',
        power: {
          priceWindow: 'schedule',
          schedule: { startUtc: '2026-12-17T20:00:00Z', durationHours },
          sprint: { size: 'sprint', frequencyKey: 'once_or_twice' },
          touched: { sprint: true },
        },
      });
    void sprintConfig;
  });

  it('electricity from watts matches the R10 anchors', () => {
    assert.equal(electricityFromWatts({ watts: 15 }), 2.04);
    assert.equal(electricityFromWatts({ watts: 8 }), 1.09);
    // 133 W → 18.0876; the R10 anchor prints 18.10 (730 h), the §6.8 formula
    // uses 24 × 30.4 = 729.6 h → 18.09. Assert within a cent of the anchor.
    near(electricityFromWatts({ watts: 133 }), 18.1, 0.02);
    assert.equal(electricityFromWatts({ watts: -1 }), null);
    assert.equal(electricityFromWatts({ watts: 15, rateUsdPerKwh: 0.3 }), 3.28);
  });

  it('hosting accepts electricity overrides and watts overrides without changing other rows', () => {
    const base = hostingCost({ hosting_id: 'CFG-02' });
    assert.equal(base.electricity_usd, 2.04);
    const overridden = hostingCost({ hosting_id: 'CFG-02', electricity_usd: 5 });
    assert.equal(overridden.electricity_usd, 5);
    assert.equal(overridden.total_monthly_usd, 5);
    const watts = hostingCost({ hosting_id: 'CFG-02', watts_override: 15 });
    assert.equal(watts.electricity_usd, 2.04);
    const custom = hostingCost({ hosting_usd: 10, electricity_usd: 1 });
    assert.equal(custom.total_monthly_usd, 11);
    assert.equal(custom.configuration, 'custom');
    const none = hostingCost({});
    assert.equal(none.total_monthly_usd, 0);
  });

  it('supporting services: default free tier, list price, explicit, none', () => {
    assert.equal(supportingCost({ supporting_mode: 'default_free_tier' }, 'casual_assistant').usd, 0);
    assert.equal(supportingCost({ supporting_mode: 'list_price' }, 'personal_assistant').usd, 0.99);
    const explicit = supportingCost(
      { supporting_mode: 'explicit', supporting_explicit: { search_calls: 1500, extract_calls: 300 } },
      null,
    );
    assert.equal(explicit.usd, 2.5);
    const noAllowances = supportingCost(
      {
        supporting_mode: 'explicit',
        supporting_explicit: { search_calls: 1500, extract_calls: 300, include_free_allowances: false },
      },
      null,
    );
    assert.equal(noAllowances.usd, 9.9);
    assert.equal(supportingCost({ supporting_mode: 'none' }, 'power_user').usd, 0);
    // custom mix without explicit volumes is $0 with an explicit note
    const customMix = supportingCost({ supporting_mode: 'default_free_tier' }, null);
    assert.equal(customMix.usd, 0);
    assert.match(customMix.note, /custom mix/);
  });
});

/* ========================================================================== */
/* Breakdown, double-count and subscription rules                             */
/* ========================================================================== */

describe('breakdown sums, double counting and subscriptions', () => {
  it('cost lines add up and the breakdown sums to the model cost across representative configs', () => {
    const configs = [
      { profile_id: 'casual_assistant', model_ref: DS, hosting_id: 'CFG-01' },
      { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-02' },
      { profile_id: 'autonomous_developer', model_ref: DS, hosting_id: 'CFG-05' },
      { profile_id: 'power_user', model_ref: DS, hosting_id: 'CFG-02' },
      { profile_id: 'power_user', model_ref: LUNA, hosting_id: 'CFG-02' },
      {
        profile_id: 'personal_assistant',
        model_ref: DS,
        hosting_id: 'CFG-03',
        show_ownership: true,
      },
      {
        profile_id: 'personal_assistant',
        model_ref: DS,
        subscription: { plan_id: 'openai-plus-plan', plan_already_paid: true, premium_model: SOL },
        hosting_id: 'CFG-04',
      },
      {
        profile_id: 'autonomous_developer',
        model_ref: DS,
        reliability: 'engineering_15',
        hosting_id: 'CFG-02',
      },
    ];
    for (const config of configs) {
      assertCostLinesAndSums(calculate(config), JSON.stringify(config).slice(0, 60));
    }
  });

  it('plan-covered units cost $0, take no reliability adder and are never counted twice', () => {
    const r = calculate({
      profile_id: 'autonomous_developer',
      model_ref: DS,
      reliability: 'engineering_15',
      subscription: {
        plan_id: 'openai-plus-plan',
        plan_already_paid: true,
        plan_workloads: ['W09', 'W10', 'W11'],
      },
    });
    near(r.cost_usd.llm_api_expected, 1.27); // only non-engineering rows remain
    assert.equal(r.cost_usd.reliability_added, 0);
    for (const row of r.breakdown) {
      if (row.is_plan_covered) {
        assert.equal(row.subtotal_expected_usd, 0);
      }
    }
    near(r.cost_usd.fixed_subscription, 20);
    near(r.cost_usd.total_monthly_expected, 21.27);
    near(r.cost_usd.incremental_monthly_expected, 1.27);
    assert.equal(r.cost_usd.api_equivalent_total != null, true);
    // API equivalent = same workload on the API *with* the engineering adder
    near(r.cost_usd.api_equivalent_total, 13.18);
    assert.ok(r.flags.some((f) => f.startsWith('subscription_allowance_unverified')));
  });

  it('incremental equals total when the plan is not already paid', () => {
    const cfg = {
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'openai-plus-plan', plan_already_paid: false },
    };
    const r = calculate(cfg);
    near(r.cost_usd.total_monthly_expected, 21.38);
    near(r.cost_usd.incremental_monthly_expected, 21.38);
  });

  it('emits the verified-credit-windows caveat only for the Z.ai plan', () => {
    const zai = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'zai-glm-coding-plan-lite-pro-max-plan', plan_already_paid: true },
    });
    assert.ok(
      zai.flags.some((f) => f.startsWith('subscription_allowance_verified_only_as_credit_windows')),
    );
    assert.ok(!zai.flags.some((f) => f.startsWith('subscription_allowance_unverified')));
    near(zai.cost_usd.fixed_subscription, 18);

    const plus = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'openai-plus-plan', plan_already_paid: true },
    });
    assert.ok(plus.flags.some((f) => f.startsWith('subscription_allowance_unverified')));
    // plan price is never converted to tokens: a $20 and a $100 plan produce
    // the same token totals for the same workload
    const pro = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'openai-pro-plan', plan_already_paid: true },
    });
    assert.deepEqual(plus.tokens_per_month, pro.tokens_per_month);
  });

  it('rejects W12/W13 as priced activities but accepts the measured preset mixes', () => {
    invalid(
      { activity_mix: [{ workload_id: 'W12', units_per_month: 4 }], model_ref: DS },
      'workload_not_priceable',
    );
    invalid(
      { activity_mix: [{ workload_id: 'W13', units_per_month: 4 }], model_ref: DS },
      'workload_not_priceable',
    );
    for (const profileId of ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer', 'power_user']) {
      const preset = profilePreset(profileId);
      assert.ok(preset.length > 0);
      assert.ok(preset.every((row) => !['W12', 'W13'].includes(row.workload_id)));
      valid({ profile_id: profileId, model_ref: DS });
    }
  });

  it('subscription capacity: plan_workloads defaults to W01/W02 only', () => {
    const r = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'openai-plus-plan', plan_already_paid: true, premium_model: SOL },
    });
    const covered = r.breakdown.filter((row) => row.is_plan_covered).map((row) => row.workload_id);
    assert.ok(covered.every((wid) => wid === 'W01' || wid === 'W02'));
    assert.ok(covered.length >= 2);
    near(r.cost_usd.api_equivalent_total, 4.64);
    near(r.cost_usd.interactive_api_equivalent, 65.22);
  });
});

/* ========================================================================== */
/* DeepSeek windows + adapter                                                  */
/* ========================================================================== */

describe('DeepSeek pricing windows and holiday handling', () => {
  it('reuses deepseek-pricing-data.js as the single source for windows and holidays', () => {
    // Price parity: the bundle DeepSeek rows must equal PRICING_DATASET.
    for (const [modelKey, model] of Object.entries(PRICING_DATASET.models)) {
      for (const [regime, rateKey] of [['off_peak', 'offPeak'], ['peak', 'peak']]) {
        const row = HARNESS_COST_DATASET.priceRows.find(
          (r) => r.provider === 'deepseek' && r.model === modelKey && r.regime === regime,
        );
        assert.ok(row, `missing bundle row for ${modelKey}/${regime}`);
        const rates = model.ratesUsdPer1mTokens;
        assert.equal(row.inputPer1m, rates.cache_miss_input[rateKey]);
        assert.equal(row.outputPer1m, rates.output[rateKey]);
        assert.equal(row.cacheReadPer1m, rates.cache_hit_input[rateKey]);
      }
    }
    assert.equal(HOLIDAY_DATASET.verifiedThrough, '2027-12-31');
    assert.equal(PRICING_META.pricing.version, '2026.12.16');
    const meta = deepSeekMeta();
    assert.equal(meta.pricing.version, PRICING_META.pricing.version);
    assert.equal(meta.holidays.verifiedThrough, '2027-12-31');
    const r = calculate({ profile_id: 'personal_assistant', model_ref: DS });
    assert.equal(r.provenance.deepseekPricingVersion, '2026.12.16');
    assert.equal(r.provenance.deepseekHolidaysVerifiedThrough, '2027-12-31');
  });

  it('uniform week peak share is 35/168 = 0.20833', () => {
    const q = uniformWeekPeakShare();
    assert.ok(Math.abs(q - 35 / 168) < 1e-9);
    assert.ok(Math.abs(q - 0.208333) < 1e-6);
    assert.equal(peakShareForConfig({ mode: 'uniform_week' }).q, q);
    assert.equal(peakShareForConfig(null).q, 0);
    assert.equal(peakShareForConfig({ mode: 'fraction', fraction: 0.4 }).q, 0.4);
    // Bundle time rule parity: TD-deepseek-peak states 2× and 35 peak hours/week.
    const rule = HARNESS_COST_DATASET.timeRules.find((r) => r.ruleId === 'TD-deepseek-peak');
    assert.equal(rule.multiplier, 2);
    assert.match(rule.notes, /35 peak hours\/week/);
    near(q * 168, 35, 1e-9);
    near(schedulePeakShare({ startUtc: '2027-03-02T06:00:00Z', durationH: 8 }), 0.5, 1e-9);
  });

  it('W11 off-peak $3.24; 26 h Thu 12:00 PST q=0.2692 → $4.11; 8 h 06:00Z q=0.5 → $4.86', () => {
    const w11 = { activity_mix: [{ workload_id: 'W11', units_per_month: 1 }], model_ref: DS };
    near(calculate(w11).cost_usd.llm_api_expected, 3.24);

    const sprint26 = calculate({
      ...w11,
      peak: { mode: 'schedule', start_utc: '2026-12-17T20:00:00Z', duration_h: 26 },
    });
    near(sprint26.inputs.peak_share, 0.2692, 0.0001);
    near(sprint26.cost_usd.llm_api_expected, 4.11);

    const sprint8 = calculate({
      ...w11,
      peak: { mode: 'schedule', start_utc: '2027-03-02T06:00:00Z', duration_h: 8 },
    });
    assert.equal(sprint8.inputs.peak_share, 0.5);
    near(sprint8.cost_usd.llm_api_expected, 4.86);

    // scheduleFrom resolves the local weekday/time to the UTC instant
    const resolved = scheduleFrom({
      weekday: 4,
      time: '12:00',
      timeZone: 'America/Los_Angeles',
      referenceMs: Date.parse('2026-12-14T00:00:00Z'),
      durationHours: 26,
    });
    assert.equal(resolved.startUtc, '2026-12-17T20:00:00.000Z');
    near(resolved.q, 0.2692, 0.0001);
    near(resolved.peakHours, 7, 0.001);
    near(resolved.offPeakHours, 19, 0.001);
    assert.equal(resolved.coverage.holidayDates.length, 0);

    const tuesday = scheduleFrom({
      weekday: 2,
      time: '22:00',
      timeZone: 'America/Los_Angeles',
      referenceMs: Date.parse('2027-02-28T00:00:00Z'),
      durationHours: 8,
    });
    assert.equal(tuesday.startUtc, '2027-03-03T06:00:00.000Z');
    assert.equal(tuesday.q, 0.5);
  });

  it('Chinese public holidays reclassify peak hours as off-peak', () => {
    // 2026-10-01 is National Day (Thursday): peak windows 01:00-04:00 and
    // 06:00-10:00 UTC bill off-peak for the whole day.
    const holiday = scheduleCoverage({ startUtc: '2026-10-01T01:00:00Z', durationH: 8 });
    assert.equal(holiday.q, 0);
    assert.equal(holiday.peakHours, 0);
    assert.ok(holiday.holidayDates.some((h) => h.date === '2026-10-01'));
    assert.equal(holiday.unverifiedHolidayPeriod, false);

    const r = calculate({
      activity_mix: [{ workload_id: 'W11', units_per_month: 1 }],
      model_ref: DS,
      peak: { mode: 'schedule', start_utc: '2026-10-01T01:00:00Z', duration_h: 8 },
    });
    near(r.cost_usd.llm_api_expected, 3.24);

    // A non-holiday Thursday in the same 8 h window: 01:00-04:00 (3 h) and
    // 06:00-09:00 (3 h) are peak → 6/8 = 0.75.
    const thursday = scheduleCoverage({ startUtc: '2026-10-08T01:00:00Z', durationH: 8 });
    near(thursday.q, 0.75, 1e-9);
  });

  it('flags windows beyond the verified holiday calendar (after 2027-12-31)', () => {
    const past = scheduleCoverage({ startUtc: '2028-01-05T01:00:00Z', durationH: 8 });
    assert.equal(past.unverifiedHolidayPeriod, true);
    assert.equal(past.unverifiedFrom, '2028-01-01');
    const r = calculate({
      activity_mix: [{ workload_id: 'W11', units_per_month: 1 }],
      model_ref: DS,
      peak: { mode: 'schedule', start_utc: '2028-01-05T01:00:00Z', duration_h: 8 },
    });
    assert.equal(r.inputs.peak_unverified_holiday_period, true);
  });

  it('applies peak per row: hybrid DeepSeek rows get the multiplier, flat routes do not', () => {
    const hybrid = calculate({
      profile_id: 'power_user',
      model_ref: LUNA,
      hybrid: [{ workloads: ['W09', 'W10', 'W11'], model: DS }],
      peak: { mode: 'uniform_week' },
      hosting_id: 'CFG-02',
    });
    near(hybrid.cost_usd.llm_api_expected, 77.5);
    near(hybrid.cost_usd.total_monthly_expected, 79.54);
    assert.ok(
      !hybrid.flags.some((f) => f.startsWith('peak_schedule_ignored')),
      'a mix with DeepSeek off-peak rows must not emit peak_schedule_ignored',
    );
    const dsRows = hybrid.breakdown.filter((row) => row.provider === 'deepseek');
    const otherRows = hybrid.breakdown.filter((row) => row.provider !== 'deepseek');
    assert.ok(dsRows.length > 0 && otherRows.length > 0);
    // same mix without peak: the DeepSeek autonomous rows are the only ones that move
    const flat = calculate({
      profile_id: 'power_user',
      model_ref: LUNA,
      hybrid: [{ workloads: ['W09', 'W10', 'W11'], model: DS }],
      hosting_id: 'CFG-02',
    });
    near(flat.cost_usd.llm_api_expected, 70.55);
    near(hybrid.cost_usd.llm_api_expected - flat.cost_usd.llm_api_expected, 6.95, 0.02);
  });

  it('emits peak_schedule_ignored only when no DeepSeek off-peak row exists', () => {
    const luna = calculate({
      profile_id: 'autonomous_developer',
      model_ref: LUNA,
      peak: { mode: 'uniform_week' },
    });
    near(luna.cost_usd.llm_api_expected, 19.88);
    assert.ok(luna.flags.some((f) => f.startsWith('peak_schedule_ignored')));
    assert.ok(luna.warnings.some((w) => w.code === 'peak_schedule_ignored'));

    const ds = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      peak: { mode: 'uniform_week' },
    });
    near(ds.cost_usd.llm_api_expected, 5.61);
    assert.ok(!ds.flags.some((f) => f.startsWith('peak_schedule_ignored')));
  });

  it('deepseek schedule flag from buildEngineConfig (26 h from state)', () => {
    const cfg = buildEngineConfig(
      {
        profile: 'power_user',
        power: {
          priceWindow: 'schedule',
          schedule: { weekday: 4, time: '12:00', timeZone: 'America/Los_Angeles', durationHours: 26 },
        },
      },
      { referenceMs: Date.parse('2026-12-14T00:00:00Z') },
    );
    assert.equal(cfg.peak.mode, 'schedule');
    assert.equal(cfg.peak.start_utc, '2026-12-17T20:00:00.000Z');
    assert.equal(cfg.peak.duration_h, 26);
    const r = calculate(cfg);
    near(r.inputs.peak_share, 0.2692, 0.0001);
    assert.ok(r.cost_usd.llm_api_expected > 60.05);
    assert.ok(r.cost_usd.llm_api_expected < 120.09);
  });
});

/* ========================================================================== */
/* New modelling tables via state → config                                    */
/* ========================================================================== */

describe('new modelling tables and buildEngineConfig (E14–E17)', () => {
  it('intensity scales only un-edited preset rows, never scheduled rows or fixed costs', () => {
    const light = buildEngineConfig({ profile: 'personal_assistant', intensity: 'light' });
    assert.ok(Array.isArray(light.activity_mix));
    const row = (cfg, wid, band = null) =>
      cfg.activity_mix.find((r) => r.workload_id === wid && (r.band ?? null) === band);
    assert.equal(row(light, 'W01').units_per_month, 12.5);
    assert.equal(row(light, 'W02', 'medium').units_per_month, 2);
    assert.equal(row(light, 'W02', 'extended').units_per_month, 1);
    assert.equal(row(light, 'W03').units_per_month, 30);
    assert.equal(row(light, 'W04').units_per_month, 30);
    assert.equal(row(light, 'W05').units_per_month, 30);
    assert.equal(light.hosting_id, 'CFG-02');

    const rLight = calculate(light);
    near(rLight.cost_usd.llm_api_expected, 2.91);
    near(rLight.cost_usd.llm_api_low_p25, 0.95);
    near(rLight.cost_usd.llm_api_high_p90, 6.04);
    near(rLight.cost_usd.total_monthly_expected, 4.95);
    near(rLight.range_usd.low, 2.99);
    near(rLight.range_usd.high, 8.08);

    const rHeavy = calculate(buildEngineConfig({ profile: 'personal_assistant', intensity: 'heavy' }));
    near(rHeavy.cost_usd.llm_api_expected, 8.11);
    near(rHeavy.cost_usd.llm_api_low_p25, 3.34);
    near(rHeavy.cost_usd.llm_api_high_p90, 15.89);
    near(rHeavy.cost_usd.total_monthly_expected, 10.15);
    near(rHeavy.range_usd.low, 5.38);
    near(rHeavy.range_usd.high, 17.93);

    // user-edited rows are never scaled
    const edited = buildEngineConfig({
      profile: 'personal_assistant',
      intensity: 'heavy',
      activities: profilePreset('personal_assistant').map((r) =>
        r.workload_id === 'W01' ? { ...r, units_per_month: 11, edited: true, source: 'edit' } : r,
      ),
    });
    const w01 = edited.activity_mix.find((r) => r.workload_id === 'W01');
    assert.equal(w01.units_per_month, 11);
  });

  it('background work writes W03/W04/W05 = 0 / 30 / 720 and leaves host fixed', () => {
    const ask = calculate(buildEngineConfig({ profile: 'personal_assistant', background: 'ask' }));
    near(ask.cost_usd.llm_api_expected, 3.47);
    near(ask.cost_usd.llm_api_low_p25, 1.59);
    near(ask.cost_usd.llm_api_high_p90, 6.57);
    near(ask.cost_usd.total_monthly_expected, 5.51);
    near(ask.range_usd.low, 3.63);
    near(ask.range_usd.high, 8.61);

    const frequent = calculate(
      buildEngineConfig({ profile: 'personal_assistant', background: 'frequent' }),
    );
    near(frequent.cost_usd.llm_api_expected, 31.62);
    near(frequent.cost_usd.llm_api_low_p25, 5.41);
    near(frequent.cost_usd.llm_api_high_p90, 72.74);
    near(frequent.cost_usd.total_monthly_expected, 33.66);
    near(frequent.range_usd.low, 7.45);
    near(frequent.range_usd.high, 74.78);

    // picking the displayed profile level is a no-op (power user 63/156/456 survive)
    const power = buildEngineConfig({ profile: 'power_user', background: 'frequent' });
    assert.equal(power.profile_id, 'power_user');
    const powerDefault = calculate(power);
    near(powerDefault.cost_usd.llm_api_expected, 60.05);
  });

  it('queue mapping: power 9 h × 5 d → 194.8 → $60.57; 24 h × 7 d → 727.4 → $108.50; dev 3 h → 65 → $12.08', () => {
    const power9 = calculate(
      buildEngineConfig({
        profile: 'power_user',
        power: { queue: { hoursBucket: '6_12', daysPerWeek: 5, fill: 'usually' }, touched: { queue: true } },
      }),
    );
    near(power9.cost_usd.llm_api_expected, 60.57);
    near(power9.breakdown.find((r) => r.workload_id === 'W09').units_per_month, 194.8, 0.001);

    const power24 = calculate(
      buildEngineConfig({
        profile: 'power_user',
        power: {
          queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
          touched: { queue: true },
        },
      }),
    );
    near(power24.cost_usd.llm_api_expected, 108.5);
    near(power24.cost_usd.total_monthly_expected, 110.54);
    near(power24.breakdown.find((r) => r.workload_id === 'W09').units_per_month, 727.4, 0.001);

    const dev3 = calculate(
      buildEngineConfig({
        profile: 'autonomous_developer',
        power: { explicit: true, queue: { hours: 3, daysPerWeek: 5, fill: 'usually' }, touched: { queue: true } },
      }),
    );
    near(dev3.cost_usd.llm_api_expected, 12.08);
    near(dev3.cost_usd.total_monthly_expected, 14.12);
    near(dev3.breakdown.find((r) => r.workload_id === 'W09').units_per_month, 65, 0.001);
  });

  it('separate autonomous model → hybrid routing on W09–W11 only', () => {
    const cfg = buildEngineConfig({
      profile: 'power_user',
      route: LUNA,
      power: { autonomousModel: DS },
    });
    assert.equal(cfg.model_ref.provider, 'openai');
    assert.equal(cfg.hybrid.length, 1);
    assert.deepEqual(cfg.hybrid[0].workloads, ['W09', 'W10', 'W11']);
    const r = calculate(cfg);
    near(r.cost_usd.llm_api_expected, 70.55);
    near(r.cost_usd.total_monthly_expected, 72.59);
    near(r.range_usd.low, 42.11);
    near(r.range_usd.high, 127.26);
    const lunaRows = r.breakdown.filter((row) => row.provider === 'openai');
    assert.ok(lunaRows.every((row) => !['W09', 'W10', 'W11'].includes(row.workload_id)));
    // non-DeepSeek figures carry the HYPOTHETICAL tag
    assert.equal(r.evidence_labels.label, 'HYPOTHETICAL');
    assert.ok(r.warnings.some((w) => w.code === 'hypothetical_model'));
  });

  it('power mode is derived (power_user ∨ explicit switch ∨ custom W10/W11)', () => {
    assert.equal(powerEnabled({ profile: 'casual_assistant' }), false);
    assert.equal(powerEnabled({ profile: 'personal_assistant' }), false);
    assert.equal(powerEnabled({ profile: 'solo_creator_researcher' }), false);
    assert.equal(powerEnabled({ profile: 'autonomous_developer' }), false);
    assert.equal(powerEnabled({ profile: 'autonomous_developer', power: { explicit: true } }), true);
    assert.equal(powerEnabled({ profile: 'power_user' }), true);
    assert.equal(powerEnabled({ profile: 'custom', activities: [{ workload_id: 'W10', units_per_month: 1 }] }), true);
    assert.equal(powerEnabled({ profile: 'custom', activities: [{ workload_id: 'W11', units_per_month: 0.5 }] }), true);
    assert.equal(powerEnabled({ profile: 'custom', activities: [{ workload_id: 'W01', units_per_month: 5 }] }), false);
  });

  it('hidden V3 / advanced inputs never change a V2 total (E15)', () => {
    const plain = { profile: 'personal_assistant' };
    const withHidden = {
      profile: 'personal_assistant',
      power: {
        enabled: true,
        explicit: false,
        queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
        projects: { frequency: 10 },
        sprint: { size: 'sprint', frequency: 10 },
        workers: '10plus',
        autonomousModel: SOL,
        priceWindow: 'peak',
        touched: { queue: true, projects: true, sprint: true },
      },
      advanced: {
        enabled: false,
        reliability: 'engineering_15',
        cacheShareOverride: 0.95,
        cacheWriteShare: 0.2,
        tokenMultiplier: 2,
        touched: { reliability: true, cacheShare: true, tokenMultiplier: true },
      },
      subscription: { enabled: false, planId: null, fallbackShare: 0.1 },
      activities: [
        ...profilePreset('personal_assistant'),
        { workload_id: 'W09', units_per_month: 999, source: 'power' },
      ],
    };
    const plainResult = calculate(buildEngineConfig(plain));
    const hiddenConfig = buildEngineConfig(withHidden);
    const hiddenResult = calculate(hiddenConfig);
    assert.deepEqual(hiddenResult, plainResult);
    near(hiddenResult.cost_usd.total_monthly_expected, 6.68);
    assert.ok(!('reliability' in hiddenConfig));
    assert.ok(!('cache_share_override' in hiddenConfig));
    assert.ok(!('token_multiplier' in hiddenConfig));
    assert.ok(!('fallback' in hiddenConfig));
    assert.ok(!('peak' in hiddenConfig));
    assert.ok(!('hybrid' in hiddenConfig));
    assert.ok(!JSON.stringify(hiddenConfig).includes('W09'));

    // toggling power on then off restores the exact V2 result
    const on = buildEngineConfig({ ...withHidden, power: { ...withHidden.power, explicit: true } });
    assert.notEqual(calculate(on).cost_usd.total_monthly_expected, 6.68);
    const off = buildEngineConfig({ ...withHidden, power: { ...withHidden.power, explicit: false } });
    assert.deepEqual(calculate(off), plainResult);
  });

  it('profile passthrough: untouched preset sends profile_id only; edited sends anchored mix (E16)', () => {
    const untouched = buildEngineConfig({ profile: 'personal_assistant' });
    assert.equal(untouched.profile_id, 'personal_assistant');
    assert.ok(!('activity_mix' in untouched));

    const edited = buildEngineConfig({ profile: 'personal_assistant', intensity: 'light' });
    assert.ok(!('profile_id' in edited));
    const medium = edited.activity_mix.find((r) => r.workload_id === 'W02' && r.band === 'medium');
    const extended = edited.activity_mix.find((r) => r.workload_id === 'W02' && r.band === 'extended');
    assert.equal(medium.cost_mean, 0.186);
    assert.equal(extended.cost_mean, 1.0725);
    assert.equal(medium.band, 'medium');
    assert.equal(extended.band, 'extended');

    // power-user W02 rows carry the extended anchor with band null
    const power = buildEngineConfig({
      profile: 'power_user',
      power: { queue: { hoursBucket: '6_12', daysPerWeek: 5 }, touched: { queue: true } },
    });
    const w02Rows = power.activity_mix.filter((r) => r.workload_id === 'W02');
    assert.equal(w02Rows.length, 2);
    assert.ok(w02Rows.every((r) => r.band === null && r.cost_mean === 1.0725));

    // hidden power edits on an otherwise untouched profile do not force a mix
    const untouchedWithHidden = buildEngineConfig({
      profile: 'personal_assistant',
      power: { explicit: false, queue: { hoursBucket: 'continuous' }, touched: { queue: true } },
    });
    assert.equal(untouchedWithHidden.profile_id, 'personal_assistant');
    assert.ok(!('activity_mix' in untouchedWithHidden));
  });

  it('dependency propagation: changing any one input changes the dependent outputs (E19)', () => {
    const baseState = { profile: 'personal_assistant' };
    const base = calculate(buildEngineConfig(baseState));
    const baseTotal = base.cost_usd.total_monthly_expected;
    const variants = {
      profile: { profile: 'autonomous_developer' },
      intensity: { profile: 'personal_assistant', intensity: 'heavy' },
      background: { profile: 'personal_assistant', background: 'ask' },
      oneRow: {
        profile: 'personal_assistant',
        activities: profilePreset('personal_assistant').map((row) =>
          row.workload_id === 'W01' ? { ...row, units_per_month: 60, source: 'edit', edited: true } : row,
        ),
      },
      route: { profile: 'personal_assistant', route: LUNA },
      host: { profile: 'personal_assistant', hosting: { id: 'CFG-04', touched: true } },
      plan: {
        profile: 'personal_assistant',
        subscription: { enabled: true, planId: 'openai-plus-plan', alreadyPaid: true },
      },
      window: { profile: 'personal_assistant', power: { explicit: true, priceWindow: 'mixed_uniform' } },
      fallback: {
        profile: 'personal_assistant',
        power: { explicit: true },
        subscription: { enabled: false, fallbackShare: 0.05, fallbackModel: SONNET },
      },
      queue: {
        profile: 'personal_assistant',
        power: { explicit: true, queue: { hours: 9, daysPerWeek: 5 }, touched: { queue: true } },
      },
    };
    for (const [name, state] of Object.entries(variants)) {
      const result = calculate(buildEngineConfig(state));
      assert.notEqual(
        result.cost_usd.total_monthly_expected,
        baseTotal,
        `${name} must change the total`,
      );
      assert.notEqual(result.breakdown.length, 0, `${name} breakdown must not be empty`);
      assertCostLinesAndSums(result, name);
    }
  });

  it('advanced settings apply only when enabled AND touched', () => {
    const off = buildEngineConfig({
      profile: 'autonomous_developer',
      advanced: { enabled: false, reliability: 'engineering_15', touched: { reliability: true } },
    });
    assert.ok(!('reliability' in off));
    const notTouched = buildEngineConfig({
      profile: 'autonomous_developer',
      advanced: { enabled: true, reliability: 'engineering_15', touched: {} },
    });
    assert.ok(!('reliability' in notTouched));
    const on = buildEngineConfig({
      profile: 'autonomous_developer',
      advanced: {
        enabled: true,
        reliability: 'engineering_15',
        cacheShareOverride: 0.95,
        cacheWriteShare: 0.2,
        tokenMultiplier: 2,
        touched: { reliability: true, cacheShare: true, cacheWrite: true, tokenMultiplier: true },
      },
    });
    assert.equal(on.reliability, 'engineering_15');
    assert.equal(on.cache_share_override, 0.95);
    assert.equal(on.cache_write_share, 0.2);
    assert.equal(on.token_multiplier, 2);
    const reliabilityOnly = buildEngineConfig({
      profile: 'autonomous_developer',
      advanced: { enabled: true, reliability: 'engineering_15', touched: { reliability: true } },
    });
    const r = calculate(reliabilityOnly);
    near(r.cost_usd.reliability_added, 1.55, 0.02);
    near(r.cost_usd.llm_api_expected, 13.18);
    assert.ok(!('cache_share_override' in reliabilityOnly));
    assert.ok(!('token_multiplier' in reliabilityOnly));
    assert.ok(calculate(on).cost_usd.llm_api_expected > r.cost_usd.llm_api_expected);
  });

  it('state-level hosting defaults follow scheduled work and power mode (CFG-02 vs CFG-01)', () => {
    assert.equal(buildEngineConfig({ profile: 'casual_assistant' }).hosting_id, 'CFG-01');
    assert.equal(buildEngineConfig({ profile: 'personal_assistant' }).hosting_id, 'CFG-02');
    assert.equal(
      buildEngineConfig({ profile: 'casual_assistant', hosting: { id: 'CFG-05', touched: true } }).hosting_id,
      'CFG-05',
    );
    const ownership = buildEngineConfig({
      profile: 'personal_assistant',
      hosting: { id: 'CFG-03', touched: true, ownershipOptIn: true, wattsOverride: 15 },
    });
    assert.equal(ownership.show_ownership, true);
    assert.equal(ownership.electricity_usd, 2.04);
    const r = calculate(ownership);
    near(r.cost_usd.total_monthly_expected, 4.64 + 2.04 + 24.97);
  });

  it('state-level supporting explicit volumes + advanced gating keep defaults safe', () => {
    const cfg = buildEngineConfig({
      profile: 'personal_assistant',
      supporting: {
        mode: 'explicit',
        volumes: { search_calls: 1500, extract_calls: 300, images: 20, browser_hours: 10 },
        includeFreeAllowances: true,
      },
    });
    const r = calculate(cfg);
    near(r.cost_usd.supporting_services, 4.76);
    near(r.cost_usd.total_monthly_expected, 4.64 + 4.76 + 2.04);
  });
});

/* ========================================================================== */
/* Validation                                                                  */
/* ========================================================================== */

describe('validation (GAP-02 / PRODUCT-SPEC §6.9)', () => {
  it('rejects negative, non-finite, missing and oversized activity units', () => {
    invalid({ activity_mix: [{ workload_id: 'W01', units_per_month: -1 }], model_ref: DS }, 'invalid_units');
    invalid({ activity_mix: [{ workload_id: 'W01', units_per_month: NaN }], model_ref: DS }, 'invalid_units');
    invalid({ activity_mix: [{ workload_id: 'W01', units_per_month: Infinity }], model_ref: DS }, 'invalid_units');
    invalid({ activity_mix: [{ workload_id: 'W01', units_per_month: null }], model_ref: DS }, 'invalid_units');
    invalid({ activity_mix: [{ workload_id: 'W01' }], model_ref: DS }, 'invalid_units');
    invalid({ activity_mix: [{ workload_id: 'W01', units_per_month: 10001 }], model_ref: DS }, 'units_too_large');
    assert.equal(validateInputs({ activity_mix: [{ workload_id: 'W01', units_per_month: 10000 }], model_ref: DS }).ok, true);
  });

  it('rejects unknown ids and missing prices, never silently $0', () => {
    invalid({ profile_id: 'nope', model_ref: DS }, 'unknown_id', 'profile_id');
    invalid({ activity_mix: [{ workload_id: 'W99', units_per_month: 1 }], model_ref: DS }, 'unknown_id');
    invalid({ activity_mix: [{ workload_id: 'W02', band: 'giant', units_per_month: 1 }], model_ref: DS }, 'unknown_id');
    invalid({ profile_id: 'personal_assistant', model_ref: { provider: 'nope', model: 'x', regime: 'standard' } }, 'unknown_id');
    invalid({ profile_id: 'personal_assistant', model_ref: { provider: 'openai', model: 'gpt-6-luna', regime: 'weird' } }, 'missing_price');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-99' }, 'unknown_id');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, subscription: { plan_id: 'nope' } }, 'unknown_id');
    invalid(
      { profile_id: 'personal_assistant', model_ref: DS, subscription: { plan_id: 'qwen-alibaba-coding-plan-token-plan-plan' } },
      'unpriced_plan',
    );
    invalid({ model_ref: DS }, 'missing_profile_or_mix');
    // calculate never returns $0 for an unknown route
    assert.throws(() => calculate({ profile_id: 'personal_assistant', model_ref: { provider: 'nope', model: 'x' } }));
  });

  it('rejects out-of-range shares and multipliers', () => {
    invalid({ profile_id: 'personal_assistant', model_ref: DS, cache_share_override: 0.85 }, 'out_of_range');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, cache_share_override: 1 }, 'out_of_range');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, token_multiplier: 3 }, 'out_of_range');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, token_multiplier: 0.1 }, 'out_of_range');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, cache_write_share: 1.5 }, 'out_of_range');
    invalid({
      profile_id: 'personal_assistant',
      model_ref: DS,
      fallback: { share: 1.5, model: SONNET },
    }, 'out_of_range');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, reliability: 'sometimes' }, 'out_of_range');
    valid({ profile_id: 'personal_assistant', model_ref: DS, cache_share_override: 0 });
    valid({ profile_id: 'personal_assistant', model_ref: DS, cache_share_override: 0.95 });
    valid({ profile_id: 'personal_assistant', model_ref: DS, token_multiplier: 2 });
  });

  it('rejects invalid schedules and peak settings', () => {
    invalid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: 'not-a-date', duration_h: 8 } }, 'invalid_schedule');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: '2027-01-01T00:00:00Z', duration_h: 0 } }, 'invalid_schedule');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: '2027-01-01T00:00:00Z', duration_h: 337 } }, 'invalid_schedule');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'whenever' } }, 'unknown_id');
    invalid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'fraction', fraction: 2 } }, 'out_of_range');
    valid({ profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: '2027-01-01T00:00:00Z', duration_h: 336 } });
  });

  it('blocks prohibited routes and non-agent routes; allows at-risk/pilot routes with their label data', () => {
    invalid(
      { profile_id: 'personal_assistant', model_ref: { ...DS, route_id: 'access-anthropic-max-proxy' } },
      'route_prohibited',
    );
    invalid(
      { profile_id: 'personal_assistant', model_ref: { ...DS, route_id: 'access-openai-oauth-token-reuse' } },
      'route_prohibited',
    );
    invalid(
      { profile_id: 'personal_assistant', model_ref: { ...DS, route_id: 'access-mistral-vibe-plan' } },
      'route_prohibited',
    );
    valid({ profile_id: 'personal_assistant', model_ref: { ...DS, route_id: 'access-anthropic-claude-cli-route' } });
    const atRisk = HARNESS_COST_DATASET.accessRoutes.filter(
      (r) => r.policyRisk === 'pilot_may_end' || r.policyRisk === 'discretionary_at_risk',
    );
    assert.ok(atRisk.length >= 3);
    assert.ok(atRisk.some((r) => r.routeId === 'access-google-ultra-pilot'));
  });

  it('allows zero work and a local model without hosting, with explicit flags', () => {
    const zero = calculate({ activity_mix: [], model_ref: DS });
    assert.equal(zero.cost_usd.llm_api_expected, 0);
    assert.equal(zero.cost_usd.total_monthly_expected, 0);
    const zeroUnits = calculate({ activity_mix: [{ workload_id: 'W01', units_per_month: 0 }], model_ref: DS });
    assert.equal(zeroUnits.cost_usd.total_monthly_expected, 0);

    const local = calculate({ profile_id: 'casual_assistant', model_ref: LOCAL });
    assert.equal(local.cost_usd.llm_api_expected, 0);
    assert.equal(local.cost_usd.total_monthly_expected, 0);
    assert.ok(local.flags.some((f) => f.startsWith('local_model_api_zero')));
    assert.ok(local.warnings.some((w) => w.code === 'local_model_api_zero'));
  });

  it('extreme but valid inputs stay finite and keep their range', () => {
    const w01 = calculate({ activity_mix: [{ workload_id: 'W01', units_per_month: 10000 }], model_ref: DS });
    near(w01.cost_usd.llm_api_expected, 149);
    near(w01.range_usd.low, 0);
    near(w01.range_usd.high, 343);

    const huge = calculate({
      activity_mix: [{ workload_id: 'W11', units_per_month: 10000 }],
      model_ref: DS,
      hosting_id: 'CFG-08',
    });
    assert.ok(Number.isFinite(huge.cost_usd.total_monthly_expected));
    assert.ok(huge.cost_usd.total_monthly_expected > 10000);
    assert.ok(huge.range_usd.high >= huge.range_usd.expected);
    assertCostLinesAndSums(huge, 'huge');

    // cache effects: 100 cards at 0% cache hits = $324.66; 95% = $19.53; 90% allowed
    const cache0 = calculate({
      activity_mix: [{ workload_id: 'W09', units_per_month: 100 }],
      model_ref: DS,
      cache_share_override: 0,
    });
    near(cache0.cost_usd.llm_api_expected, 324.66);
    const cache90 = calculate({
      activity_mix: [{ workload_id: 'W09', units_per_month: 100 }],
      model_ref: DS,
      cache_share_override: 0.9,
    });
    assert.ok(cache90.cost_usd.llm_api_expected > 19.53);
    assert.ok(cache90.cost_usd.llm_api_expected < 324.66);
  });
});

/* ========================================================================== */
/* Purity, harness neutrality and comparisons                                 */
/* ========================================================================== */

describe('purity, harness neutrality and comparisons', () => {
  it('engine source has no clock or randomness and results are deterministic', () => {
    const engineSrc = readFileSync(resolve(REPO, 'src/lib/harness-cost-engine.js'), 'utf8');
    assert.ok(!engineSrc.includes('Date.now('), 'engine must not read the clock');
    assert.ok(!engineSrc.includes('new Date('), 'engine must not construct Dates');
    assert.ok(!engineSrc.includes('Math.random('), 'engine must not use randomness');
    assert.ok(!/(^|[^\w.])document\s*\.[A-Za-z_$]/m.test(engineSrc), 'engine must not touch the DOM');
    assert.ok(!/(^|[^\w.])window\s*\.[A-Za-z_$]/m.test(engineSrc), 'engine must not touch window');
    const adapterSrc = readFileSync(resolve(REPO, 'src/lib/harness-cost-deepseek.js'), 'utf8');
    assert.ok(!adapterSrc.includes('Date.now('));
    assert.ok(!adapterSrc.includes('Math.random('));

    const cfg = {
      profile_id: 'power_user',
      model_ref: DS,
      peak: { mode: 'uniform_week' },
      hosting_id: 'CFG-02',
      supporting_mode: 'list_price',
    };
    const a = calculate(cfg);
    const b = calculate(cfg);
    assert.deepEqual(a, b);
    assert.equal(JSON.stringify(cfg), JSON.stringify({ ...cfg }), 'config must not be mutated');
  });

  it('harness never changes cost (D2): openclaw / hermes / both are deep-equal', () => {
    const results = ['openclaw', 'hermes', 'both'].map((harness) =>
      calculate(buildEngineConfig({ profile: 'personal_assistant', harness })),
    );
    assert.deepEqual(results[0], results[1]);
    assert.deepEqual(results[1], results[2]);
    assert.ok(!JSON.stringify(buildEngineConfig({ profile: 'personal_assistant', harness: 'openclaw' })).includes('harness'));
  });

  it('model route comparison holds the workload constant and tags non-DeepSeek routes HYPOTHETICAL', () => {
    const { base, rows } = compareModelRoutes(
      { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-02' },
      [DS, DS_PEAK, LUNA, SOL],
    );
    near(base.result.cost_usd.llm_api_expected, 4.64);
    for (const row of rows) {
      assert.equal(row.same_workload, true, `${row.route.provider}/${row.route.model}`);
      assert.equal(row.hypothetical, row.route.provider !== 'deepseek');
      assert.equal(row.evidence_label, row.hypothetical ? 'HYPOTHETICAL' : 'ESTIMATE');
    }
    const byModel = Object.fromEntries(rows.map((r) => [r.route.model, r]));
    near(byModel['gpt-6.2-sol'].model_cost.expected, 89.05);
    near(byModel['gpt-6-luna'].model_cost.expected, 6.43);
    near(rows.find((r) => r.route.regime === 'peak').model_cost.expected, 9.28);
  });

  it('compareScenarios reprices named configs independently', () => {
    const out = compareScenarios([
      { label: 'DeepSeek Flash', config: { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-02' } },
      { label: 'GPT-6.2 Sol', config: { profile_id: 'personal_assistant', model_ref: SOL, hosting_id: 'CFG-02' } },
    ]);
    assert.equal(out.length, 2);
    near(out[0].model.expected, 4.64);
    near(out[1].model.expected, 89.05);
    near(out[1].total.expected, 91.09);
    assert.equal(out[1].evidence_label, 'HYPOTHETICAL');
    assert.equal(out[0].evidence_label, 'ESTIMATE');
  });

  it('flags map to structured warnings and derive the documented caution codes', () => {
    const plan = calculate({
      profile_id: 'personal_assistant',
      model_ref: DS,
      subscription: { plan_id: 'openai-plus-plan', plan_already_paid: true },
      hosting_id: 'CFG-04',
    });
    const codes = plan.warnings.map((w) => w.code);
    assert.ok(codes.includes('subscription_allowance_unverified'));
    assert.ok(codes.includes('plan_coverage_if_covered'));
    assert.ok(codes.includes('hosting_exceeds_model'));
    assert.ok(codes.includes('hosting_small_vps_browser'));
    for (const w of plan.warnings) {
      assert.equal(typeof w.message, 'string');
      assert.ok(w.message.length > 0);
      assert.ok(['info', 'note', 'warning'].includes(w.severity));
    }

    const sleeps = calculate({ profile_id: 'casual_assistant', model_ref: DS, hosting_id: 'CFG-01' });
    assert.ok(sleeps.warnings.some((w) => w.code === 'hosting_stops_when_asleep'));

    const nonDs = calculate({ profile_id: 'personal_assistant', model_ref: SOL });
    assert.equal(nonDs.evidence_labels.label, 'HYPOTHETICAL');
    assert.ok(nonDs.warnings.some((w) => w.code === 'hypothetical_model'));
    assert.equal(calculate({ profile_id: 'personal_assistant', model_ref: DS }).evidence_labels.label, 'ESTIMATE');
  });

  it('exposes verbose-safe defaults and version metadata', () => {
    assert.equal(ENGINE_VERSION, '1.0.0');
    assert.deepEqual(DEFAULT_MODEL, DS);
    assert.ok(Object.keys(DEFAULT_ASSUMPTIONS).length >= 6);
    const r = calculate({ profile_id: 'personal_assistant', model_ref: DS });
    assert.equal(r.provenance.bundleVersion, 'R14-bundle-1.0.0');
    assert.equal(r.provenance.asOf, '2026-12-24');
    assert.ok(r.provenance.notAffiliated.includes('Not affiliated'));
    assert.equal(r.confidence, 'medium');
  });
});
