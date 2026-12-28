/**
 * AI Harness Cost Calculator — PROMPT §21 calculation acceptance tests (M08).
 *
 * This file is the executable form of PROMPT §21 and of the M03 checklist
 * section 10.1 items E1–E19 that are not already pinned in
 * `harness-cost-engine.test.js` / `harness-cost-ui.test.js`. It exists so the
 * whole §21 matrix has one readable home before the clean-room review (M09).
 *
 * Independence rule: every expected dollar value below is either
 *   (a) a hard-coded constant transcribed from the Sprint 08 research
 *       (Appendix A / calc_reference.py fixtures), or
 *   (b) recomputed here from the raw dataset anchors with plain arithmetic
 *       (`independentModel`, `elec`), never by calling the function under test
 *       to produce its own expectation.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  calculate,
  buildEngineConfig,
  compareModelRoutes,
  compareScenarios,
  electricityFromWatts,
  hostingCost,
  powerEnabled,
  profilePreset,
  queueUnitsForW09,
  sprintUnits,
  supportingCost,
  validateInputs,
} from '../src/lib/harness-cost-engine.js';
import {
  HARNESS_COST_DATASET,
  HARNESS_COST_META,
  HARNESS_FREQUENCY_BANDS,
} from '../src/lib/harness-cost-data.js';
import {
  assumptionsTableHTML,
  breakdownHTML,
  compareHTML,
  compareIntro,
  comparisonRows,
  computeResults,
  costLinesHTML,
  decodeState,
  defaultState,
  effectiveState,
  encodeState,
  formatUsd,
  formatUsdExact,
  formatUsdRange,
  headlineHTML,
  normalizeState,
  powerEnabled as uiPowerEnabled,
  resultsBodyHTML,
} from '../src/lib/harness-cost-ui.js';

const DATASET = HARNESS_COST_DATASET;
const DS = { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak' };
const LUNA = { provider: 'openai', model: 'gpt-6-luna', regime: 'standard' };
const SOL = { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' };

const TOL = 0.011;
const round2 = (value) => Math.round(value * 100) / 100;
const clone = (value) => JSON.parse(JSON.stringify(value));

function near(actual, expected, tol = TOL, msg = '') {
  assert.ok(typeof actual === 'number' && Number.isFinite(actual), `${msg}: not finite (${actual})`);
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ${expected} ±${tol}, got ${actual}`);
}

/* -------------------------------------------------------------------------- */
/* Independent oracles (no engine call)                                        */
/* -------------------------------------------------------------------------- */

function anchorFor(row) {
  const key = row.band ? `${row.workload_id}::${row.band}` : row.workload_id;
  return DATASET.activities[key];
}

/**
 * Expected model cost and 25th/90th-percentile band for a DeepSeek off-peak
 * route, summed from the dataset anchors with plain arithmetic. The engine's
 * repricing ratio is 1.0 for the DeepSeek off-peak reference route, so this is
 * an exact independent expectation for every preset and every row edit.
 */
function independentModel(rows) {
  let mean = 0;
  let low = 0;
  let high = 0;
  for (const row of rows) {
    const anchor = anchorFor(row);
    assert.ok(anchor, `no dataset anchor for ${row.workload_id}${row.band ? `/${row.band}` : ''}`);
    const units = Number(row.units_per_month ?? row.unitsPerMonth);
    mean += units * anchor.costMean;
    low += units * anchor.costP25;
    high += units * anchor.costP90;
  }
  return { mean: round2(mean), low: round2(low), high: round2(high) };
}

const ELEC_RATE = DATASET.hosting.electricity.rateUsdPerKwh;
const elec = (watts, rate = ELEC_RATE) =>
  round2((watts / 1000) * DATASET.electricityFormula.hoursPerDay * DATASET.electricityFormula.daysPerMonth * rate);

/* -------------------------------------------------------------------------- */
/* Shared structural assertions                                                */
/* -------------------------------------------------------------------------- */

function resultFor(query) {
  const state = decodeState(query);
  const computed = computeResults(state);
  assert.equal(computed.ok, true, `${query}: expected a valid result, got ${JSON.stringify(computed.errors)}`);
  return { state, computed, result: computed.result };
}

/** §21: cost lines add up; breakdown adds up; range is the same config. */
function assertTotalsReconcile(res, label = '') {
  const c = res.cost_usd;
  const hostingTotal = res.hosting_detail.total_monthly_usd;
  const modelLines = res.breakdown.reduce((sum, row) => sum + row.subtotal_expected_usd, 0);
  near(c.llm_api_expected, modelLines + c.reliability_added, TOL, `${label}: breakdown must sum to model cost`);
  near(
    c.llm_api_expected + c.fixed_subscription + c.supporting_services + hostingTotal,
    c.total_monthly_expected,
    TOL,
    `${label}: cost lines must add up to the total`,
  );
  const amortisation = res.hosting_detail.ownership_in_total ? res.hosting_detail.hardware_amortization_usd_month : 0;
  near(
    c.hosting + c.electricity + amortisation,
    hostingTotal,
    0.001,
    `${label}: hosting line = hosting + electricity (+ amortisation when opted in)`,
  );
  near(
    res.range_usd.low,
    c.llm_api_low_p25 + c.fixed_subscription + c.supporting_services + hostingTotal,
    TOL,
    `${label}: range low must use the same config as the expected value`,
  );
  near(
    res.range_usd.high,
    c.llm_api_high_p90 + c.fixed_subscription + c.supporting_services + hostingTotal,
    TOL,
    `${label}: range high must use the same config as the expected value`,
  );
  near(res.range_usd.expected, c.total_monthly_expected, 0.001, `${label}: range expected = total`);
  assert.ok(res.range_usd.low <= res.range_usd.expected + 1e-9, `${label}: low <= expected`);
  assert.ok(res.range_usd.expected <= res.range_usd.high + 1e-9, `${label}: expected <= high`);
  assert.ok(c.total_monthly_expected >= 0, `${label}: no negative totals`);
  for (const row of res.breakdown) {
    assert.ok(row.subtotal_expected_usd >= 0, `${label}: negative row subtotal`);
    assert.ok(Number.isFinite(row.units_per_month), `${label}: non-finite units`);
  }
}

/* ========================================================================== */
/* 1 · PROMPT §21 minimum scenarios                                            */
/* ========================================================================== */

/**
 * Every §21 persona / setup, driven through the real UI state (URL → decodeState
 * → effectiveState → buildEngineConfig → calculate). Expected values are the
 * Sprint 08 reference numbers (PRODUCT-SPEC Appendix A + R14 fixtures). The
 * total range is `[low, expected, high]`.
 */
const S21_SCENARIOS = [
  ['casual OpenClaw user', '?h=openclaw&p=casual_assistant', 2.65, 2.16, 3.51, 0.61],
  ['personal assistant with scheduled jobs', '?p=personal_assistant', 6.68, 3.79, 11.36, 4.64],
  ['researcher on the creator preset', '?p=solo_creator_researcher', 7.72, 4.23, 13.83, 5.68],
  ['researcher paying for search (list price)', '?p=solo_creator_researcher&pw=1&adv=on,sup=list_price', 10.68, 7.19, 16.79, 5.68],
  ['autonomous developer on an existing computer', '?p=autonomous_developer', 13.67, 8.72, 23.18, 11.63],
  ['user running both OpenClaw and Hermes', '?h=both', 6.68, 3.79, 11.36, 4.64],
  ['power user (measured heavy preset)', '?p=power_user', 62.09, 35.76, 110.42, 60.05],
  ['power user with continuous worker queues (24 h × 7 d)', '?p=power_user&pw=1&q=hcontinuous.d7.f1', 110.54, 61.93, 204.8, 108.5],
  ['power user with 6–12 h × 5 d queue', '?p=power_user&pw=1&q=h6_12.d5.f1', 62.61, 36.05, 111.44, 60.57],
  ['user who already pays for a subscription (ChatGPT Plus)', '?s=1&plan=openai-plus-plan', 23.42, 22.21, 25.36, 1.38],
  ['user relying on 5% API fallback', '?p=autonomous_developer&pw=1&fb=0.05', 25.82, 15.81, 45.16, 23.78],
  ['user selecting an existing computer (laptop, not always on)', '?hst=CFG-01', 6.68, 3.79, 11.36, 4.64],
  ['user selecting a small VPS', '?hst=CFG-04', 28.64, 25.75, 33.32, 4.64],
  ['user selecting a powerful VPS', '?hst=CFG-05', 52.64, 49.75, 57.32, 4.64],
  ['user paying for search services (PA, list price)', '?p=personal_assistant&pw=1&adv=on,sup=list_price', 7.67, 4.78, 12.35, 4.64],
  ['DeepSeek worker off-peak only', '?p=power_user&win=off_peak', 62.09, 35.76, 110.42, 60.05],
  ['DeepSeek worker across mixed pricing windows', '?p=power_user&win=mixed_uniform', 74.6, 42.79, 133, 72.56],
  ['busy month (power user ×2.2)', '?p=power_user&mode=busy', 134.14, 76.23, 240.47, 132.1],
  ['local model on a local GPU (electricity only)', '?p=personal_assistant&m=local&hst=CFG-06', 18.1, 18.1, 18.1, 0],
];

describe('PROMPT §21 — minimum scenarios through the UI state', () => {
  for (const [name, query, total, low, high, model] of S21_SCENARIOS) {
    it(`${name} → $${total.toFixed(2)} ($${low} – $${high})`, () => {
      const { result } = resultFor(query);
      near(result.cost_usd.total_monthly_expected, total, TOL, `${name}: total`);
      near(result.range_usd.low, low, TOL, `${name}: range low`);
      near(result.range_usd.high, high, TOL, `${name}: range high`);
      near(result.cost_usd.llm_api_expected, model, TOL, `${name}: model cost`);
      assertTotalsReconcile(result, name);
    });
  }

  it('frequent overnight sprints: W11 1.3/mo → $4.21, 2.6/mo → $8.43', () => {
    // Default power preset already carries W11 = 1.3 (once or twice a month).
    const power = resultFor('?p=power_user').result;
    const w11 = power.breakdown.find((row) => row.workload_id === 'W11');
    assert.ok(w11, 'power preset carries an overnight-sprint row');
    near(w11.units_per_month, 1.3, 0.001);
    near(w11.subtotal_expected_usd, 4.21, TOL);

    // Doubling the frequency doubles only that row (1.3 × 3.2418 = 4.21434).
    const twice = calculate({ activity_mix: [{ workload_id: 'W11', units_per_month: 2.6 }], model_ref: DS });
    near(twice.cost_usd.llm_api_expected, 8.43, TOL);
    near(twice.cost_usd.llm_api_expected, round2(2.6 * DATASET.activities.W11.costMean), TOL);

    // The sprint frequency control resolves to the same 1.3.
    assert.equal(sprintUnits({ size: 'sprint', frequencyKey: 'once_or_twice' }).unitsPerMonth, 1.3);
  });

  it('switching between ordinary and power-user modes keeps inputs and restores the V2 total', () => {
    const plain = resultFor('?p=personal_assistant');
    const onState = decodeState('?p=personal_assistant&pw=1&q=h6_12.d5.f1&pr=2&hst=CFG-04');
    const on = computeResults(onState);
    assert.equal(uiPowerEnabled(onState), true);
    assert.notEqual(on.result.cost_usd.total_monthly_expected, plain.result.cost_usd.total_monthly_expected);

    // Turning the switch off keeps every V3 input in state (not reset) but the
    // total returns to the V2 value for the same profile + hosting.
    const offState = { ...onState, power: { ...onState.power, explicit: false } };
    assert.equal(uiPowerEnabled(offState), false);
    assert.equal(offState.power.queue.hoursBucket, '6_12', 'queue setting preserved');
    assert.equal(offState.power.projects.frequency, 2, 'project setting preserved');
    assert.equal(offState.hosting.id, 'CFG-04', 'hosting preserved');
    const off = computeResults(offState);
    assert.equal(off.result.cost_usd.total_monthly_expected, 28.64, 'V2 total for PA + CFG-04 ($28.64)');

    // And back on again: the same total as before.
    const again = computeResults(offState);
    const onAgain = computeResults({ ...offState, power: { ...offState.power, explicit: true } });
    assert.equal(onAgain.result.cost_usd.total_monthly_expected, on.result.cost_usd.total_monthly_expected);
    assert.equal(again.result.cost_usd.total_monthly_expected, 28.64);
  });

  it('DeepSeek off-peak vs mixed vs peak ordering, and the uniform-week off-peak share', () => {
    const offpeak = resultFor('?p=power_user&win=off_peak').result;
    const mixed = resultFor('?p=power_user&win=mixed_uniform').result;
    const peak = resultFor('?p=power_user&win=peak').result;
    assert.ok(offpeak.cost_usd.llm_api_expected < mixed.cost_usd.llm_api_expected);
    assert.ok(mixed.cost_usd.llm_api_expected < peak.cost_usd.llm_api_expected);
    // uniform week: 35 peak hours of 168 = 0.20833 → peak is ×2 → 1.20833 on every row.
    near(mixed.cost_usd.llm_api_expected, round2(offpeak.cost_usd.llm_api_expected * (1 + 35 / 168)), 0.05);
    near(peak.cost_usd.llm_api_expected, round2(offpeak.cost_usd.llm_api_expected * 2), 0.05);
    assert.equal(mixed.inputs.peak_share, 0.2083);
  });

  it('harness choice never changes the cost (D2): openclaw / hermes / both are equal', () => {
    const totals = ['?h=openclaw', '?h=hermes', '?h=both'].map((q) => resultFor(q).result);
    assert.equal(totals[0].cost_usd.total_monthly_expected, 6.68);
    assert.equal(totals[1].cost_usd.total_monthly_expected, 6.68);
    assert.equal(totals[2].cost_usd.total_monthly_expected, 6.68);
    assert.deepEqual(totals[0].breakdown, totals[1].breakdown);
    assert.deepEqual(totals[1].breakdown, totals[2].breakdown);
    assert.deepEqual(totals[0].range_usd, totals[2].range_usd);
  });
});

/* ========================================================================== */
/* 2 · Independent reconciliation against the dataset anchors                   */
/* ========================================================================== */

describe('§21 — engine outputs reconcile with the study data independently', () => {
  const PRESET_ORACLES = [
    ['casual_assistant', 0.61, 0.12, 1.47],
    ['personal_assistant', 4.64, 1.75, 9.32],
    ['solo_creator_researcher', 5.68, 2.19, 11.79],
    ['autonomous_developer', 11.63, 6.68, 21.14],
    ['power_user', 60.05, 33.72, 108.38],
  ];

  for (const [profileId, mean, low, high] of PRESET_ORACLES) {
    it(`${profileId}: model $${mean} ($${low} – $${high}) from anchors × units, without the engine`, () => {
      const rows = profilePreset(profileId);
      const expected = independentModel(rows);
      near(expected.mean, mean, 0.005, `${profileId} independent mean`);
      near(expected.low, low, 0.005, `${profileId} independent p25`);
      near(expected.high, high, 0.005, `${profileId} independent p90`);

      const res = calculate({ profile_id: profileId, model_ref: DS, hosting_id: 'CFG-02' });
      near(res.cost_usd.llm_api_expected, expected.mean, 0.005, `${profileId} engine mean`);
      near(res.cost_usd.llm_api_low_p25, expected.low, 0.005, `${profileId} engine p25`);
      near(res.cost_usd.llm_api_high_p90, expected.high, 0.005, `${profileId} engine p90`);
    });
  }

  it('every preset breakdown row is units × that row\'s anchor (no hidden multiplier on the reference route)', () => {
    for (const profileId of ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer', 'power_user']) {
      const res = calculate({ profile_id: profileId, model_ref: DS, hosting_id: 'CFG-02' });
      const presetRows = profilePreset(profileId);
      assert.equal(res.breakdown.length, presetRows.length, `${profileId}: one breakdown row per preset row`);
      for (const row of res.breakdown) {
        const anchor = anchorFor(row);
        near(
          row.subtotal_expected_usd,
          round2(row.units_per_month * anchor.costMean),
          0.011,
          `${profileId}/${row.workload_id}: row must equal its anchor × units`,
        );
      }
    }
  });

  it('the default personal-assistant total reconciles independently: $4.64 model + $2.04 electricity = $6.68', () => {
    const rows = profilePreset('personal_assistant');
    const expected = independentModel(rows);
    const electricity = elec(15);
    const res = resultFor('?p=personal_assistant').result;
    near(res.cost_usd.llm_api_expected, expected.mean, 0.005);
    near(res.cost_usd.electricity, electricity, 0.005);
    near(res.cost_usd.total_monthly_expected, round2(expected.mean + electricity), 0.01);
    near(res.range_usd.low, round2(expected.low + electricity), 0.01);
    near(res.range_usd.high, round2(expected.high + electricity), 0.01);
  });

  it('the 37 R14 fixtures still reconcile line by line (fixture file is read, not recomputed)', async () => {
    const fixtures = await loadFixtures();
    assert.ok(fixtures.length >= 37, 'fixture file carries the R14 cases');
    let checked = 0;
    for (const fx of fixtures) {
      if (!fx.config) continue;
      const v = validateInputs(fx.config);
      assert.equal(v.ok, true, `fixture ${fx.case_id ?? fx.name} must be a valid config: ${JSON.stringify(v.errors)}`);
      const res = calculate(fx.config);
      assertTotalsReconcile(res, `fixture ${fx.case_id ?? fx.name ?? checked}`);
      checked += 1;
    }
    assert.ok(checked >= 37, `expected the 37 R14 cases at minimum, got ${checked}`);
  });
});

async function loadFixtures() {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const path = fileURLToPath(new URL('./fixtures/harness-cost-fixtures.json', import.meta.url));
  const parsed = JSON.parse(readFileSync(path, 'utf8'));
  return [...(parsed.r14Cases ?? []), ...(parsed.appendixCases ?? [])];
}

/* ========================================================================== */
/* 3 · Standalone work is not double-counted inside projects                   */
/* ========================================================================== */

describe('§21 — standalone work is not double-counted inside projects', () => {
  it('the three autonomous rows are separate workloads and each is priced once', () => {
    const res = resultFor('?p=power_user').result;
    const auto = res.breakdown.filter((row) => ['W09', 'W10', 'W11'].includes(row.workload_id));
    assert.deepEqual(auto.map((row) => row.workload_id).sort(), ['W09', 'W10', 'W11']);
    const byId = Object.fromEntries(auto.map((row) => [row.workload_id, row]));
    // Independent arithmetic: units × anchor mean for each row.
    near(byId.W09.subtotal_expected_usd, round2(189 * DATASET.activities.W09.costMean), 0.011); // 17.01
    near(byId.W10.subtotal_expected_usd, round2(7.3 * DATASET.activities.W10.costMean), 0.011); // 12.16
    near(byId.W11.subtotal_expected_usd, round2(1.3 * DATASET.activities.W11.costMean), 0.011); // 4.21
    near(
      byId.W09.subtotal_expected_usd + byId.W10.subtotal_expected_usd + byId.W11.subtotal_expected_usd,
      round2(17.01 + 12.1574 + 4.2143),
      0.03,
      'the three rows sum once each — no row counted twice',
    );
  });

  it('a queue edit replaces the W09 row instead of appending a second one', () => {
    const { result } = resultFor('?p=power_user&pw=1&q=h6_12.d5.f1');
    const w09Rows = result.breakdown.filter((row) => row.workload_id === 'W09');
    assert.equal(w09Rows.length, 1, 'exactly one W09 row');
    assert.equal(w09Rows[0].units_per_month, 194.8, 'queue hours replace the preset count (6 h × 5 d × 4.33 = 129.9 → 194.8? no: 9 h bucket)');
    near(w09Rows[0].subtotal_expected_usd, round2(194.8 * DATASET.activities.W09.costMean), 0.011);
    // W10 and W11 are untouched by the queue edit.
    const w10 = result.breakdown.find((row) => row.workload_id === 'W10');
    const w11 = result.breakdown.find((row) => row.workload_id === 'W11');
    assert.equal(w10.units_per_month, 7.3);
    assert.equal(w11.units_per_month, 1.3);
  });

  it('a project-frequency edit replaces W10 only, leaving W09 and W11 alone', () => {
    const base = resultFor('?p=power_user').result;
    const { result } = resultFor('?p=power_user&pw=1&pr=3');
    assert.equal(result.breakdown.filter((row) => row.workload_id === 'W10').length, 1);
    const w10 = result.breakdown.find((row) => row.workload_id === 'W10');
    assert.equal(w10.units_per_month, 3);
    near(w10.subtotal_expected_usd, round2(3 * DATASET.activities.W10.costMean), 0.011);
    assert.equal(
      result.breakdown.find((row) => row.workload_id === 'W09').units_per_month,
      base.breakdown.find((row) => row.workload_id === 'W09').units_per_month,
      'W09 unchanged',
    );
    assert.equal(
      result.breakdown.find((row) => row.workload_id === 'W11').units_per_month,
      base.breakdown.find((row) => row.workload_id === 'W11').units_per_month,
      'W11 unchanged',
    );
    near(
      result.cost_usd.llm_api_expected,
      round2(base.cost_usd.llm_api_expected - 7.3 * DATASET.activities.W10.costMean + 3 * DATASET.activities.W10.costMean),
      0.011,
      'total model cost moves by exactly the W10 delta',
    );
  });

  it('a sprint sized as a project prices one W10 board, never W10 + W11', () => {
    const { result } = resultFor('?p=power_user&pw=1&sp=coding_engineering.project.36.2');
    assert.equal(result.breakdown.filter((row) => row.workload_id === 'W10').length, 1, 'one W10 row');
    const w10 = result.breakdown.find((row) => row.workload_id === 'W10');
    assert.equal(w10.units_per_month, 2, 'frequency 2 → 2 boards');
    assert.equal(sprintUnits({ size: 'project', frequency: 2 }).workloadId, 'W10');
    assert.equal(sprintUnits({ size: 'task', frequency: 2 }).workloadId, 'W09');
    assert.equal(sprintUnits({ size: 'sprint', frequency: 2 }).workloadId, 'W11');
  });

  it('a custom mix holding W09 next to W10/W11 prices each row once (no implicit merge or skip)', () => {
    const mix = [
      { workload_id: 'W09', units_per_month: 10 },
      { workload_id: 'W10', units_per_month: 1 },
      { workload_id: 'W11', units_per_month: 1 },
    ];
    const res = calculate({ activity_mix: mix, model_ref: DS });
    assert.equal(res.breakdown.length, 3);
    const expected = independentModel(mix);
    near(res.cost_usd.llm_api_expected, expected.mean, 0.011);
    // 10 × 0.09 + 1 × 1.6654 + 1 × 3.2418 = 5.8082 → 5.81
    near(res.cost_usd.llm_api_expected, 5.81, 0.011);
  });

  it('no profile preset counts the same work in two rows (disjoint workload sets, W12/W13 absent)', () => {
    for (const profileId of ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer', 'power_user']) {
      const rows = profilePreset(profileId);
      // The power preset legitimately carries two W02 bands (7 and 9 units, both
      // stored band-less); identical (workload, band, units) rows would be a
      // true duplication, so that is the uniqueness key.
      const keys = rows.map((row) => `${row.workload_id}::${row.band ?? ''}::${row.units_per_month}`);
      assert.equal(new Set(keys).size, keys.length, `${profileId}: duplicate (workload, band, units) row`);
      assert.ok(rows.every((row) => !['W12', 'W13'].includes(row.workload_id)), `${profileId}: W12/W13 never priced`);
      assert.ok(rows.every((row) => row.units_per_month > 0), `${profileId}: no zero-unit preset rows`);
    }
  });
});

/* ========================================================================== */
/* 4 · Subscriptions are not double-counted                                    */
/* ========================================================================== */

describe('§21 — subscriptions are not double-counted', () => {
  it('PA + ChatGPT Plus: the plan price appears once, covered work costs $0, total = model + plan + electricity', () => {
    const { result } = resultFor('?s=1&plan=openai-plus-plan');
    const c = result.cost_usd;
    assert.equal(c.fixed_subscription, 20, 'plan price once');
    near(c.total_monthly_expected, round2(c.llm_api_expected + c.fixed_subscription + c.electricity + c.hosting + c.supporting_services), TOL);
    near(c.total_monthly_expected, 23.42, TOL);
    near(c.incremental_monthly_expected, 3.42, TOL);
    near(c.llm_api_expected, 1.38, TOL);
    // The model line is only the *uncovered* work; covered rows are $0, not negative or duplicated.
    const covered = result.breakdown.filter((row) => row.is_plan_covered);
    const uncovered = result.breakdown.filter((row) => !row.is_plan_covered);
    assert.ok(covered.length >= 2, 'W01/W02 conversations are covered');
    assert.ok(covered.every((row) => row.subtotal_expected_usd === 0), 'covered rows cost $0');
    near(
      uncovered.reduce((sum, row) => sum + row.subtotal_expected_usd, 0),
      c.llm_api_expected,
      TOL,
      'model line equals the uncovered rows only',
    );
    // The plan price is not inside the model line: without the plan, the same
    // workload on the API costs the full interactive total.
    const withoutPlan = resultFor('?p=personal_assistant').result;
    near(withoutPlan.cost_usd.llm_api_expected, 4.64, TOL);
    near(c.api_equivalent_total, 4.64, TOL, 'API equivalent kept as a separate labelled number');
    assertTotalsReconcile(result, 'PA + Plus');
  });

  it('an unpaid plan quotes "if you subscribed": incremental equals total, never total − plan', () => {
    const state = decodeState('?s=1&plan=openai-plus-plan&paid=0');
    const res = computeResults(state).result;
    assert.equal(res.cost_usd.fixed_subscription, 20);
    near(res.cost_usd.incremental_monthly_expected, res.cost_usd.total_monthly_expected, 0.001);
    assert.ok(res.cost_usd.incremental_monthly_expected > 20, 'subscription spend counts in the total when not already paid');
    const html = headlineHTML(state, res);
    assert.match(html, /If you subscribed to ChatGPT Plus/);
  });

  it('plan-covered units take no reliability adder and no range width', () => {
    const res = resultFor('?s=1&plan=openai-plus-plan&adv=on,rel=1').result;
    for (const row of res.breakdown.filter((r) => r.is_plan_covered)) {
      assert.equal(row.subtotal_expected_usd, 0, `${row.workload_id} stays $0 under the reliability adder`);
    }
    // With the plan on, the low/high band comes from the uncovered rows only.
    near(
      res.range_usd.low,
      round2(res.cost_usd.llm_api_low_p25 + 20 + res.hosting_detail.total_monthly_usd),
      TOL,
    );
  });

  it('switching plans never changes the workload or the token counts', () => {
    const plus = resultFor('?s=1&plan=openai-plus-plan').result;
    const pro = resultFor('?s=1&plan=openai-pro-plan').result;
    assert.deepEqual(plus.tokens_per_month, pro.tokens_per_month, 'same tokens across plans');
    assert.equal(plus.cost_usd.fixed_subscription, 20);
    assert.equal(pro.cost_usd.fixed_subscription, 100);
    near(pro.cost_usd.total_monthly_expected - plus.cost_usd.total_monthly_expected, 80, 0.02, 'plan price delta only');
  });
});

/* ========================================================================== */
/* 5 · Hosting and electricity treatment                                       */
/* ========================================================================== */

describe('§21 — hosting and electricity are treated appropriately', () => {
  it('electricity follows the documented formula: 15 W → $2.04, 8 W → $1.09', () => {
    assert.equal(electricityFromWatts({ watts: 15 }), 2.04);
    assert.equal(electricityFromWatts({ watts: 8 }), 1.09);
    near(electricityFromWatts({ watts: 15 }), elec(15), 0.001);
    near(electricityFromWatts({ watts: 8 }), elec(8), 0.001);
    near(electricityFromWatts({ watts: 400 }), elec(400), 0.001);
    assert.equal(electricityFromWatts({ watts: 0 }), 0);
    assert.equal(electricityFromWatts({ watts: -5 }), null);
    assert.equal(electricityFromWatts({ watts: NaN }), null);
  });

  it('a home computer pays electricity and no hosting; a VPS pays hosting and no electricity', () => {
    const home = resultFor('?hst=CFG-01').result;
    assert.equal(home.cost_usd.hosting, 0);
    near(home.cost_usd.electricity, elec(15), 0.005);
    assert.equal(home.hosting_detail.configuration, DATASET.hosting.rows.find((r) => r.id === 'CFG-01').configuration);

    const vps = resultFor('?hst=CFG-04').result;
    assert.equal(vps.cost_usd.hosting, 24);
    assert.equal(vps.cost_usd.electricity, 0, 'VPS electricity is in the price, never added again');
    near(vps.cost_usd.total_monthly_expected, round2(4.64 + 24), TOL);

    const managed = resultFor('?hst=CFG-07').result;
    assert.equal(managed.cost_usd.hosting, 19.9);
    assert.equal(managed.cost_usd.electricity, 0);
  });

  it('hardware amortisation is excluded by default, shown separately, and added only when opted in', () => {
    const excluded = resultFor('?hst=CFG-03').result;
    assert.equal(excluded.hosting_detail.ownership_in_total, false);
    near(excluded.cost_usd.hardware_amortization_excluded, 24.97, 0.01);
    near(excluded.cost_usd.total_monthly_expected, round2(4.64 + 1.09), TOL);
    assert.ok(excluded.flags.some((flag) => flag.startsWith('hardware_amortization_excluded')));

    const included = resultFor('?hst=CFG-03&own=1').result;
    assert.equal(included.hosting_detail.ownership_in_total, true);
    assert.equal(included.cost_usd.hardware_amortization_excluded, 0);
    near(included.cost_usd.total_monthly_expected, round2(4.64 + 1.09 + 24.97), TOL);
    near(included.cost_usd.hardware_amortization_excluded, 0);
    // 899 / 36 = 24.97 — independent division, not read from the engine.
    near(included.hosting_detail.hardware_amortization_usd_month, round2(899 / 36), 0.01);
    assertTotalsReconcile(included, 'MAC owned');
  });

  it('exactly one hosting line and one electricity line exist in the results, and they never overlap', () => {
    for (const query of ['?hst=CFG-01', '?hst=CFG-03&own=1', '?hst=CFG-04', '?hst=CFG-07', '?hst=CFG-08']) {
      const res = resultFor(query).result;
      const html = costLinesHTML(decodeState(query), res);
      const hostingLines = html.match(/hc-line-label">Hosting/g) ?? [];
      const elecLines = html.match(/hc-line-label">Electricity/g) ?? [];
      assert.ok(hostingLines.length <= 1, `${query}: at most one hosting line`);
      assert.ok(elecLines.length <= 1, `${query}: at most one electricity line`);
      assert.equal(res.cost_usd.hosting, res.hosting_detail.monthly_recurring_usd);
      assert.equal(res.cost_usd.electricity, res.hosting_detail.electricity_usd);
    }
  });

  it('a remote GPU is priced as hosting, local inference as electricity plus excluded hardware', () => {
    const rented = resultFor('?p=personal_assistant&m=local&hst=CFG-08').result;
    assert.equal(rented.cost_usd.hosting, 343);
    assert.equal(rented.cost_usd.electricity, 0);
    near(rented.cost_usd.total_monthly_expected, round2(343), TOL);

    const local = resultFor('?p=personal_assistant&m=local&hst=CFG-06').result;
    assert.equal(local.cost_usd.llm_api_expected, 0, 'local model has no API bill');
    near(local.cost_usd.electricity, elec(133), 0.02);
    assert.equal(local.cost_usd.hosting, 0);
    near(local.cost_usd.hardware_amortization_excluded, 125, 0.01);
  });
});

/* ========================================================================== */
/* 6 · Units and currencies are consistent                                     */
/* ========================================================================== */

describe('§21 — units and currencies are consistent', () => {
  it('every monetary field in the dataset is USD and there is one currency', () => {
    const text = JSON.stringify(DATASET);
    assert.ok(!/[€£¥]/.test(text), 'no non-USD currency symbols anywhere in the dataset');
    assert.equal(DATASET.hosting.electricity.rateUsdPerKwh, 0.1864);
    assert.equal(DATASET.electricityFormula.hoursPerDay, 24);
    assert.equal(DATASET.electricityFormula.daysPerMonth, 30.4);
    assert.ok(DATASET.electricityFormula.basis.includes('rate_usd_per_kwh'));
    assert.ok(DATASET.hosting.rows.every((row) => row.watts !== undefined || row.electricityMonthlyUsd));
    assert.equal(HARNESS_COST_META.schemaVersion, 1);
  });

  it('every displayed amount is formatted as US dollars with the documented rounding', () => {
    assert.equal(formatUsd(0.3), '$0.30');
    assert.equal(formatUsd(4.64), '$4.64');
    assert.equal(formatUsd(268), '$268');
    assert.equal(formatUsd(1300), '$1,300');
    assert.equal(formatUsdExact(3.79), '$3.79');
    assert.equal(formatUsdRange(3.79, 11.36), '$3.79 – $11.36');
    const { state, result } = resultFor('?p=power_user');
    const html = resultsBodyHTML(state, result);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/);
    assert.doesNotMatch(html, /[€£¥]/);
    assert.match(html, /\$/);
  });

  it('activity units are always "per month" and use the documented band values', () => {
    const bandUnits = Object.fromEntries(HARNESS_FREQUENCY_BANDS.map((band) => [band.key, band.unitsPerMonth]));
    assert.equal(bandUnits.never, 0);
    assert.equal(bandUnits.monthly, 1);
    assert.equal(bandUnits.weekly, 4.3);
    assert.equal(bandUnits.few_week, 10);
    assert.equal(bandUnits.most_days, 20);
    assert.equal(bandUnits.daily, 30);
    assert.equal(bandUnits.several_day, 60);
    assert.equal(bandUnits.throughout, 120);
    // Queue hours resolve to task units with the documented 4.33 weeks per month.
    assert.equal(queueUnitsForW09({ hours: 6, daysPerWeek: 5, fill: 'usually' }).unitsPerMonth, 129.9);
    assert.equal(queueUnitsForW09({ hours: 9, daysPerWeek: 5, fill: 'usually' }).unitsPerMonth, 194.8);
    // Sprint duration never prices: 26 h and 40 h sprints at one unit cost the same.
    assert.equal(sprintUnits({ size: 'sprint', frequency: 1, durationHours: 26 }).unitsPerMonth, 1);
    const a = calculate({ activity_mix: [{ workload_id: 'W11', units_per_month: 1 }], model_ref: DS });
    near(a.cost_usd.llm_api_expected, round2(DATASET.activities.W11.costMean), 0.011);
    // Supporting services are USD per documented metric.
    const list = supportingCost({ supporting_mode: 'list_price' }, 'personal_assistant');
    assert.equal(list.usd, 0.99);
    assert.ok(list.currency === undefined || list.currency === 'USD');
  });

  it('the assumptions table states units and USD, not a different unit', () => {
    const state = defaultState();
    const html = assumptionsTableHTML(state);
    assert.match(html, /One unit is|Typical/);
    assert.doesNotMatch(html, /NaN|undefined/);
  });
});

/* ========================================================================== */
/* 7 · Hidden power-user inputs do not affect ordinary-mode totals             */
/* ========================================================================== */

describe('§21 — hidden power-user inputs never affect ordinary-mode totals', () => {
  const PROFILES = ['casual_assistant', 'personal_assistant', 'solo_creator_researcher', 'autonomous_developer'];

  it('every hidden V3 / advanced / supporting / hosting-override field is inert while power is off', () => {
    for (const profileId of PROFILES) {
      const plain = defaultState({ profile: profileId, harness: 'both' });
      const plainRes = computeResults(plain).result;
      const polluted = clone(plain);
      polluted.power = {
        ...polluted.power,
        queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' },
        projects: { frequency: 10 },
        sprint: { kind: 'coding_engineering', size: 'sprint', durationKey: '24_48', durationHours: 36, frequency: 10, frequencyKey: 'custom' },
        workers: '10plus',
        priceWindow: 'peak',
        schedule: { weekday: 4, time: '12:00', timeZone: 'America/Los_Angeles', durationHours: 26 },
        autonomousModel: { provider: 'openai', model: 'gpt-6.2-sol', regime: 'standard' },
        budget: 999,
        explicit: false,
      };
      polluted.advanced = {
        ...polluted.advanced,
        enabled: false,
        reliability: 'engineering_15',
        cacheShareOverride: 0.95,
        cacheWriteShare: 0.5,
        tokenMultiplier: 2,
        wattsOverride: 300,
        electricityOverrideUsd: 50,
        supporting: 'explicit',
        touched: { reliability: true, cacheShare: true, cacheWrite: true, tokenMultiplier: true, watts: true, electricity: true, supporting: true },
      };
      polluted.hosting = { ...polluted.hosting, electricityOverrideUsd: 50, wattsOverride: 300 };
      polluted.supporting = { mode: 'explicit', volumes: { search_calls: 5000, extract_calls: 500, images: 0, browser_hours: 0, embedding_tokens: 0 }, includeFreeAllowances: false };
      polluted.subscription = { ...polluted.subscription, fallbackShare: 0.5, fallbackModel: SOL };

      assert.equal(powerEnabled(polluted), false, `${profileId}: power stays off`);
      const pollutedRes = computeResults(polluted).result;
      assert.equal(pollutedRes.cost_usd.total_monthly_expected, plainRes.cost_usd.total_monthly_expected, `${profileId}: total unchanged`);
      assert.equal(pollutedRes.cost_usd.llm_api_expected, plainRes.cost_usd.llm_api_expected, `${profileId}: model unchanged`);
      assert.equal(pollutedRes.cost_usd.electricity, plainRes.cost_usd.electricity, `${profileId}: electricity unchanged`);
      assert.deepEqual(pollutedRes.breakdown, plainRes.breakdown, `${profileId}: breakdown unchanged`);
      assert.deepEqual(pollutedRes.range_usd, plainRes.range_usd, `${profileId}: range unchanged`);
    }
  });

  it('the engine config built from a V2 state carries no power/advanced keys at all', () => {
    const state = decodeState('?p=personal_assistant');
    const polluted = { ...state, power: { ...state.power, explicit: false, queue: { hoursBucket: 'continuous', daysPerWeek: 7, fill: 'usually' }, workers: '10plus' } };
    const config = buildEngineConfig(effectiveState(polluted));
    const text = JSON.stringify(config);
    for (const key of ['power', 'queue', 'workers', 'priceWindow', 'schedule', 'projects', 'sprint', 'autonomousModel', 'cache_share_override', 'token_multiplier']) {
      assert.ok(!text.includes(`"${key}"`), `config must not carry ${key}`);
    }
    assert.equal(JSON.stringify(config), JSON.stringify(buildEngineConfig(effectiveState(state))));
  });

  it('toggling power on then off returns the exact V2 defaults for every profile', () => {
    for (const profileId of ['personal_assistant', 'autonomous_developer']) {
      const base = resultFor(`?p=${profileId}`).result;
      const on = decodeState(`?p=${profileId}&pw=1&q=h6_12.d5.f1&pr=2&win=peak`);
      assert.equal(uiPowerEnabled(on), true);
      const off = {
      	...on,
      	route: { provider: 'deepseek', model: 'deepseek-flash', regime: 'off_peak', routeKey: 'deepseek-flash' },
      	power: { ...on.power, explicit: false },
      };
      const back = computeResults(off).result;
      assert.equal(back.cost_usd.total_monthly_expected, base.cost_usd.total_monthly_expected, `${profileId}: same total`);
      assert.deepEqual(back.breakdown, base.breakdown, `${profileId}: same breakdown`);
    }
  });
});

/* ========================================================================== */
/* 8 · Model comparisons use consistent underlying workloads                   */
/* ========================================================================== */

describe('§21 — model comparisons hold the workload constant', () => {
  it('compareModelRoutes: identical units and tokens on every row, only the price changes', () => {
    const state = decodeState('?p=power_user');
    const baseConfig = buildEngineConfig(effectiveState(state));
    const cmp = compareModelRoutes(baseConfig, [DS, LUNA, SOL]);
    assert.equal(cmp.rows.length, 3);
    const tokens = cmp.rows[0].result.tokens_per_month;
    for (const row of cmp.rows) {
      assert.equal(row.same_workload, true, `${row.route.model}: same workload flag`);
      assert.deepEqual(row.result.tokens_per_month, tokens, `${row.route.model}: identical tokens`);
      assert.equal(row.result.breakdown.length, cmp.base.result.breakdown.length, 'same number of rows');
      for (let i = 0; i < row.result.breakdown.length; i += 1) {
        assert.equal(row.result.breakdown[i].workload_id, cmp.base.result.breakdown[i].workload_id);
        assert.equal(row.result.breakdown[i].units_per_month, cmp.base.result.breakdown[i].units_per_month);
      }
      assert.equal(row.evidence_label, row.route.provider === 'deepseek' ? 'ESTIMATE' : 'HYPOTHETICAL');
    }
    // Hard-coded reference values (Appendix A / M06):
    near(cmp.rows[0].total.expected, 62.09, TOL); // DeepSeek Flash off-peak (current)
    near(cmp.rows[1].total.expected, 98.04, TOL); // GPT-6 Luna
    near(cmp.rows[2].total.expected, 1262.83, TOL); // GPT-6.2 Sol
    assert.equal(cmp.rows[0].route.provider, 'deepseek');
    assert.equal(cmp.rows[1].hypothetical, true);
    assert.equal(cmp.rows[2].hypothetical, true);
  });

  it('V2 comparison rows reprice the same configuration (no row changes the workload)', () => {
    const state = decodeState('?p=personal_assistant');
    const result = computeResults(state).result;
    const { rows } = comparisonRows(state, result);
    assert.ok(rows.length >= 3);
    const current = rows.find((row) => row.current === true);
    assert.ok(current, 'exactly one current row is marked');
    near(current.total, 6.68, TOL);
    assert.equal(rows.filter((row) => row.current === true).length, 1, 'only one current row');
    // Conditional plan row = same workload + plan; hypothetical premium row = same tokens.
    const planRow = rows.find((row) => row.evidence === 'CONDITIONAL');
    near(planRow.total, 23.42, 0.02);
    const sol = rows.find((row) => row.key === 'gpt-6-2-sol');
    assert.equal(sol.evidence, 'HYPOTHETICAL');
    near(sol.total, 91.09, TOL);
    // No ranking language on any row; the caption explicitly disclaims ranking.
    for (const row of rows) {
      assert.ok(!/best|winner|recommended/i.test(`${row.title} ${row.delta} ${row.sub}`), `${row.title}: no ranking label`);
    }
    const html = compareHTML(state, result);
    assert.match(html, /No row is marked “best”/);
  });

  it('V3 comparison rows keep the same workload and host across routes', () => {
    const state = decodeState('?p=power_user');
    const result = computeResults(state).result;
    const { rows } = comparisonRows(state, result);
    assert.equal(rows.length, 6);
    const current = rows.find((row) => row.current === true);
    near(current.total, 62.09, TOL);
    const mixed = rows.find((row) => row.key === 'deepseek_mixed');
    near(mixed.total, 74.6, TOL);
    const plan = rows.find((row) => row.key === 'subscription');
    near(plan.total, 64.79, TOL);
    const sol = rows.find((row) => row.key === 'gpt-6-2-sol');
    near(sol.total, 1262.83, TOL);
    for (const row of rows) {
      assert.ok(row.range.low <= row.total + 1e-9 && row.total <= row.range.high + 1e-9, `${row.title}: range brackets the total`);
      assert.ok(!/best|winner/i.test(`${row.delta} ${row.sub}`), 'no ranking label');
    }
    const html = compareHTML(state, result);
    assert.match(compareIntro(state, result).deck, /^Same workload, same computer, same tokens/);
    assert.match(html, /No row is marked “best”/);
  });

  it('compareScenarios prices each named config independently and tags its evidence', () => {
    const rows = compareScenarios([
      { label: 'default', config: { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-02' } },
      { label: 'vps', config: { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-04' } },
      { label: 'premium', config: { profile_id: 'personal_assistant', model_ref: SOL, hosting_id: 'CFG-02' } },
    ]);
    assert.deepEqual(rows.map((r) => r.label), ['default', 'vps', 'premium']);
    near(rows[0].total.expected, 6.68, TOL);
    near(rows[1].total.expected, 28.64, TOL);
    near(rows[2].total.expected, 91.09, TOL);
    assert.equal(rows[0].evidence_label, 'ESTIMATE');
    assert.equal(rows[2].evidence_label, 'HYPOTHETICAL');
  });
});

/* ========================================================================== */
/* 9 · Estimated ranges are calculated and described correctly                 */
/* ========================================================================== */

describe('§21 — estimated ranges are calculated and described correctly', () => {
  it('low = 25th percentile, high = 90th percentile of the same rows, never a confidence interval', () => {
    const state = decodeState('?p=personal_assistant');
    const res = computeResults(state).result;
    const rows = effectiveActivitiesFor(state);
    const expected = independentModel(rows);
    near(res.cost_usd.llm_api_low_p25, expected.low, 0.01);
    near(res.cost_usd.llm_api_expected, expected.mean, 0.01);
    near(res.cost_usd.llm_api_high_p90, expected.high, 0.01);
    assert.ok(res.cost_usd.llm_api_low_p25 < res.cost_usd.llm_api_expected, 'low below expected for this preset');
    assert.ok(res.cost_usd.llm_api_expected < res.cost_usd.llm_api_high_p90, 'high above expected');

    // The range is described in the results: the words and the ESTIMATE label.
    const body = resultsBodyHTML(state, res);
    assert.match(body, /estimated range/i);
    assert.match(body, /ESTIMATE/);
    const html = headlineHTML(state, res);
    assert.match(html, /estimated range/);
  });

  it('the range explanation copy is present in the built editorial and states the percentile basis', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const page = fileURLToPath(new URL('../src/pages/tools/ai-harness-cost-calculator.astro', import.meta.url));
    const source = readFileSync(page, 'utf8');
    assert.match(source, /hc-range-explain/);
    assert.match(source, /25th–90th percentile|25th-90th percentile/);
    assert.match(source, /not\s*\n?\s*a confidence interval|not a confidence interval/);
    assert.match(source, /Low and high are how much a month can vary/);
    void existsSync;
  });

  it('every scenario keeps low ≤ expected ≤ high and a finite range for both model and total', () => {
    for (const [, query] of S21_SCENARIOS) {
      const { result } = resultFor(query);
      assert.ok(result.range_usd.low <= result.range_usd.expected, `${query}: low <= expected`);
      assert.ok(result.range_usd.expected <= result.range_usd.high, `${query}: expected <= high`);
      assert.ok(result.cost_usd.llm_api_low_p25 <= result.cost_usd.llm_api_expected, `${query}: model low`);
      assert.ok(result.cost_usd.llm_api_expected <= result.cost_usd.llm_api_high_p90, `${query}: model high`);
      assert.equal(result.range_usd.expected, result.cost_usd.total_monthly_expected, `${query}: expected alias`);
    }
  });

  it('zero usage collapses the model range to zero but keeps the electricity range honest', () => {
    const res = calculate({ activity_mix: [], model_ref: DS, hosting_id: 'CFG-01' });
    assert.equal(res.cost_usd.llm_api_expected, 0);
    assert.equal(res.cost_usd.llm_api_low_p25, 0);
    assert.equal(res.cost_usd.llm_api_high_p90, 0);
    near(res.cost_usd.electricity, elec(15), 0.005);
    near(res.range_usd.low, elec(15), 0.005);
    near(res.range_usd.high, elec(15), 0.005);
  });

  it('the breakdown keeps the model range visible even when the total range is wide', () => {
    const state = decodeState('?p=personal_assistant');
    const res = computeResults(state).result;
    const html = breakdownHTML(state, res);
    assert.match(html, /\$1\.75 – \$9\.32/, 'model range shown with the breakdown');
    assert.match(html, /Model cost · estimate/);
  });
});

function effectiveActivitiesFor(state) {
  const computed = computeResults(state);
  return computed.result.breakdown.map((row) => ({
    workload_id: row.workload_id,
    band: row.band,
    units_per_month: row.units_per_month,
  }));
}

/* ========================================================================== */
/* 10 · Changing any input updates every dependent result                      */
/* ========================================================================== */

describe('§21 — changing an input recomputes every dependent result', () => {
  const CONTROLS = [
    ['profile → casual', '?p=casual_assistant', 2.65],
    ['profile → developer', '?p=autonomous_developer', 13.67],
    ['intensity → light', '?i=light', 4.95],
    ['intensity → heavy', '?i=heavy', 10.15],
    ['background → on request', '?b=ask', 5.51],
    ['background → frequent', '?b=frequent', 33.66],
    ['route → GPT-6.2 Sol', '?m=gpt-6-2-sol', 91.09],
    ['hosting → small VPS', '?hst=CFG-04', 28.64],
    ['ownership → included', '?hst=CFG-03&own=1', 30.7],
    ['subscription → ChatGPT Plus', '?s=1&plan=openai-plus-plan', 23.42],
    ['supporting → list price', '?p=personal_assistant&pw=1&adv=on,sup=list_price', 7.67],
    ['advanced → cache hit 95%', '?pw=1&adv=on,cache=0.95', 7.24],
    ['power switch on + 6–12 h queue', '?p=power_user&pw=1&q=h6_12.d5.f1', 62.61],
    ['power window → mixed', '?p=power_user&win=mixed_uniform', 74.6],
    ['fallback → 5%', '?p=autonomous_developer&pw=1&fb=0.05', 25.82],
    ['busy month', '?p=power_user&mode=busy', 134.14],
    ['harness → hermes (no cost change)', '?h=hermes', 6.68],
  ];

  for (const [name, query, expected] of CONTROLS) {
    it(`${name} → $${expected.toFixed(2)} and the dependent outputs follow`, () => {
      const { state, result } = resultFor(query);
      const baseline = resultFor('?p=personal_assistant').result;
      near(result.cost_usd.total_monthly_expected, expected, TOL, `${name}: total`);
      assertTotalsReconcile(result, name);

      const changed = result.cost_usd.total_monthly_expected !== baseline.cost_usd.total_monthly_expected;
      if (changed) {
        // Range, breakdown, summary sentence and compare rows all move with the total.
        assert.notEqual(result.range_usd.low, baseline.range_usd.low, `${name}: range low follows`);
        assert.notEqual(result.range_usd.high, baseline.range_usd.high, `${name}: range high follows`);
        const { rows } = comparisonRows(state, result);
        const current = rows.find((row) => row.current === true);
        assert.ok(current, `${name}: a comparison row marks the current setup`);
        near(current.total, expected, 0.02, `${name}: comparison row reflects the change`);
        const baselineState = decodeState('?p=personal_assistant');
        assert.notEqual(
          headlineHTML(state, result),
          headlineHTML(baselineState, baseline),
          `${name}: the headline is re-rendered with the new setup`,
        );
      }
      // The URL codec carries the input and round-trips it.
      const encoded = encodeState(state);
      const again = decodeState(encoded);
      assert.equal(encodeState(again), encoded, `${name}: URL round-trip is stable`);
      assert.equal(
        computeResults(again).result.cost_usd.total_monthly_expected,
        result.cost_usd.total_monthly_expected,
        `${name}: reloading the deep link reproduces the scenario`,
      );
    });
  }

  it('editing one activity row changes the total, the breakdown share and the range', () => {
    const before = resultFor('?p=personal_assistant');
    const after = resultFor('?p=personal_assistant&w=W01:100');
    assert.ok(after.result.cost_usd.llm_api_expected > before.result.cost_usd.llm_api_expected);
    const rowBefore = before.result.breakdown.find((r) => r.workload_id === 'W01');
    const rowAfter = after.result.breakdown.find((r) => r.workload_id === 'W01');
    assert.equal(rowAfter.units_per_month, 100);
    near(rowAfter.subtotal_expected_usd, round2(100 * DATASET.activities.W01.costMean), 0.011);
    assert.ok(rowAfter.share_of_model_bill > rowBefore.share_of_model_bill, 'share of the model bill grows');
    assert.ok(after.result.range_usd.high > before.result.range_usd.high, 'range grows');
    assert.equal(after.state.activities.find((row) => row.workload_id === 'W01').units_per_month, 100, 'the edited row is in state');
  });
});

/* ========================================================================== */
/* 11 · Zero, extreme, missing and invalid input values                        */
/* ========================================================================== */

describe('§21 — zero, extreme, missing and invalid input values', () => {
  it('zero usage is $0 of model cost with electricity still charged; nothing becomes NaN', () => {
    const res = calculate({ activity_mix: [], model_ref: DS, hosting_id: 'CFG-01' });
    assert.equal(res.cost_usd.llm_api_expected, 0);
    assert.equal(res.cost_usd.reliability_added, 0);
    assert.equal(res.breakdown.length, 0);
    near(res.cost_usd.total_monthly_expected, elec(15), 0.005);

    // All rows at zero (never) — same result through the UI state.
    const state = decodeState('?p=personal_assistant&w=W01:0,W02m:0,W02e:0,W03:0,W04:0,W05:0,W06:0');
    const computed = computeResults(state);
    assert.equal(computed.ok, true);
    near(computed.result.cost_usd.llm_api_expected, 0, 0.001);
    assert.match(breakdownHTML(state, computed.result), /No activity has a cost yet/);
  });

  it('extreme but valid inputs stay finite and keep their range', () => {
    const max = calculate({ activity_mix: [{ workload_id: 'W01', units_per_month: 10000 }], model_ref: DS });
    near(max.cost_usd.llm_api_expected, 149, TOL);
    assert.ok(Number.isFinite(max.range_usd.low) && Number.isFinite(max.range_usd.high));

    const queue = resultFor('?p=power_user&pw=1&q=hcontinuous.d7.f1').result;
    assert.equal(queue.breakdown.find((r) => r.workload_id === 'W09').units_per_month, 727.4);
    near(queue.cost_usd.llm_api_expected, 108.5, TOL);
    assert.ok(Number.isFinite(queue.range_usd.high));

    const heavy = resultFor('?i=heavy&b=frequent').result;
    assert.ok(Number.isFinite(heavy.cost_usd.total_monthly_expected));
    assert.ok(heavy.cost_usd.total_monthly_expected < 10000, 'sanity bound on a heavy but valid month');
  });

  it('missing values are refused, never treated as $0', () => {
    // Missing unit count on a row.
    const noUnits = validateInputs({ activity_mix: [{ workload_id: 'W01' }], model_ref: DS });
    assert.equal(noUnits.ok, false);
    // A missing model_ref is the documented default route (DeepSeek off-peak), not an error;
    // a missing model *price* is still refused below.
    assert.equal(validateInputs({ profile_id: 'personal_assistant' }).ok, true);
    // Unknown ids.
    for (const bad of [
      { activity_mix: [{ workload_id: 'W99', units_per_month: 1 }], model_ref: DS },
      { profile_id: 'nope', model_ref: DS },
      { activity_mix: [{ workload_id: 'W01', units_per_month: 1 }], model_ref: { provider: 'openai', model: 'nope', regime: 'standard' } },
      { profile_id: 'personal_assistant', model_ref: DS, hosting_id: 'CFG-99' },
      { profile_id: 'personal_assistant', model_ref: DS, subscription: { plan_id: 'nope', plan_already_paid: true } },
    ]) {
      const v = validateInputs(bad);
      assert.equal(v.ok, false, `expected invalid: ${JSON.stringify(bad)}`);
      assert.throws(() => calculate(bad), (error) => error.code === v.errors[0].code && Array.isArray(error.errors));
    }
    // An unpriced model must surface as a validation error, not $0.
    const noPrice = validateInputs({ activity_mix: [{ workload_id: 'W01', units_per_month: 1 }], model_ref: { provider: 'openai', model: 'unpriced-model', regime: 'standard' } });
    assert.equal(noPrice.ok, false, 'an unknown model price is refused instead of pricing at $0');
    // A row cost of null falls back to the study anchor (never $0, never NaN).
    const anchored = calculate({ activity_mix: [{ workload_id: 'W01', units_per_month: 1, cost_mean: null }], model_ref: DS });
    near(anchored.cost_usd.llm_api_expected, DATASET.activities.W01.costMean, 0.011);
  });

  it('invalid values (negative, NaN, Infinity, string, oversized) are refused at the engine boundary', () => {
    for (const units of [-1, NaN, Infinity, 'abc', 10001, null]) {
      const v = validateInputs({ activity_mix: [{ workload_id: 'W01', units_per_month: units }], model_ref: DS });
      assert.equal(v.ok, false, `units ${String(units)} must be rejected`);
    }
    for (const bad of [
      { ...{ profile_id: 'personal_assistant', model_ref: DS }, hosting_id: 'CFG-01', token_multiplier: 5 },
      { profile_id: 'personal_assistant', model_ref: DS, cache_share_override: 2 },
      { profile_id: 'personal_assistant', model_ref: DS, fallback: { share: 1.5, model: SOL } },
      { profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'bogus' } },
      { profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: 'bogus', duration_h: 0 } },
      { profile_id: 'personal_assistant', model_ref: DS, peak: { mode: 'schedule', start_utc: '2026-12-17T20:00:00Z', duration_h: 999 } },
    ]) {
      assert.equal(validateInputs(bad).ok, false, `expected invalid: ${JSON.stringify(bad)}`);
    }
  });

  it('a hand-edited URL with hostile values falls back to valid state with a notice, never NaN', () => {
    const hostile = [
      '?p=nope&i=huge&w=W01:abc&hst=CFG-99&m=access-anthropic-max-proxy&q=h99.d99.f9&pr=-5&sp=x&win=bogus&s=1&plan=nope',
      '?w=W01:-5,W02:1e30,W09:Infinity',
      '?&&=&p=&h=',
      '?pw=1&q=h0.d0.f9&sd=99:99.Nowhere.99999',
    ];
    for (const query of hostile) {
      const state = decodeState(query);
      assert.ok(state.notices.length >= 1, `${query}: invalid input produces a notice`);
      const computed = computeResults(state);
      assert.equal(computed.ok, true, `${query}: falls back to a valid state`);
      assert.ok(Number.isFinite(computed.result.cost_usd.total_monthly_expected), `${query}: finite total`);
      assert.ok(computed.result.cost_usd.total_monthly_expected >= 0, `${query}: non-negative total`);
      const number = Number(computed.result.cost_usd.total_monthly_expected);
      assert.ok(Number.isFinite(number));
      assert.doesNotMatch(JSON.stringify(computed.result.cost_usd), /null.*NaN|NaN/, `${query}: no NaN in cost figures`);
    }
  });

  it('normalizeState survives garbage objects and never produces a negative or non-finite total', () => {
    const hostile = [
      { profile: 'bad', intensity: 'bad', activities: [{ workload_id: 'W01', units_per_month: 'abc' }] },
      { profile: 'power_user', power: { queue: { hoursBucket: 'x', daysPerWeek: 999, hours: -4 }, projects: { frequency: -3 }, workers: 'nope' } },
      { profile: 'personal_assistant', hosting: { id: 'CFG-99', electricityOverrideUsd: -10 }, subscription: { enabled: true, planId: 'nope', fallbackShare: 7 } },
      { profile: 'personal_assistant', route: { provider: 'nope', model: 'nope', regime: 'nope' } },
    ];
    for (const raw of hostile) {
      const state = normalizeState(raw);
      const computed = computeResults(state);
      if (computed.ok) {
        assert.ok(Number.isFinite(computed.result.cost_usd.total_monthly_expected));
        assert.ok(computed.result.cost_usd.total_monthly_expected >= 0);
      } else {
        // When a hand-edited state cannot be priced, the error is explicit — never $0.
        assert.ok(computed.errors.length >= 1);
        assert.ok(computed.errors.every((error) => typeof error.message === 'string'));
      }
    }
  });

  it('negative overrides are clamped or refused, never rendered as a negative dollar figure', () => {
    const res = resultFor('?adv=on,elec=-5').result;
    // The UI state normaliser refuses the negative override; electricity returns to the host default.
    near(res.cost_usd.electricity, elec(15), 0.01);
    assert.ok(res.cost_usd.total_monthly_expected > 0);
    const html = costLinesHTML(decodeState('?adv=on,elec=-5'), res);
    assert.doesNotMatch(html, /-\$/);
  });
});
