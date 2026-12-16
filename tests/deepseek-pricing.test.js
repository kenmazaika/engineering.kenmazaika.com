/**
 * Deterministic tests for the DeepSeek peak/off-peak pricing engine.
 *
 * Rules under test (quoted from https://api-docs.deepseek.com/quick_start/pricing/,
 * verified 2026-12-12):
 *   "Peak hours are 01:00 - 04:00 and 06:00 - 10:00 UTC, Monday through Friday,
 *    excluding Chinese public holidays. All other hours are off-peak, including
 *    weekends and Chinese public holidays in full."
 *   -> 3h + 4h = 7 peak hours per weekday, 35 peak hours per week.
 *   -> peak rates are exactly 2x off-peak rates in every token category, so a
 *      window that is 50% peak costs (0.5*1 + 0.5*2) = 1.5x an off-peak window.
 *
 * Every expected number below is derived by hand from those two facts and the
 * State Council calendar. The engine's own helpers are never used to compute an
 * expectation. The clock is always injected; the module never reads one.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  MS_MINUTE,
  MS_HOUR,
  MS_DAY,
  PRICING_META,
  addDaysToDateKey,
  classifyInstant,
  createPricingRules,
  dateKeyInZone,
  getCalendar,
  getCoverage,
  getNextTransition,
  getPeakIntervals,
  getRules,
  getSegments,
  getStatus,
  localDayRange,
  localDayStart,
  multiplierForDurations,
  utcDateKey,
  weekdayOfDateKey,
  zoneOffsetMs,
} from '../src/lib/deepseek-pricing.js';
import {
  HOLIDAY_BY_DATE,
  HOLIDAY_DATES,
  HOLIDAY_DATASET,
  MAKEUP_WORKING_DATES,
  PRICING_DATASET,
  expandDateRange,
} from '../src/lib/deepseek-pricing-data.js';

const at = (iso) => Date.parse(iso);

/* Calendar facts used throughout (checked by the data-integrity block below):
 *   2026-12-11 Fri   2026-12-12 Sat   2026-12-14 Mon   2026-12-16 Wed
 *   2026-12-17 Thu   2026-12-18 Fri   2026-12-31 Thu   2027-01-01 Fri
 *   2026-10-01 Thu   2026-10-09 Fri   2026-10-10 Sat   2027-06-09 Wed
 *   2026-02-16 Mon   2026-09-24 Thu   2026-09-25 Fri   2028-02-07 Mon
 */

describe('peak window boundaries (Wed 2026-12-16, UTC)', () => {
  // Windows: 01:00-04:00 and 06:00-10:00 UTC. Start-inclusive, end-exclusive.
  const cases = [
    ['2026-12-16T00:59:59.999Z', 'off-peak', 'between-windows'], // before the first window
    ['2026-12-16T01:00:00.000Z', 'peak', 'peak-window'], // first instant of 01:00-04:00
    ['2026-12-16T03:59:59.999Z', 'peak', 'peak-window'], // last instant of 01:00-04:00
    ['2026-12-16T04:00:00.000Z', 'off-peak', 'between-windows'], // 04:00 excluded -> gap
    ['2026-12-16T05:59:59.999Z', 'off-peak', 'between-windows'], // gap 04:00-06:00 ends
    ['2026-12-16T06:00:00.000Z', 'peak', 'peak-window'], // second window starts
    ['2026-12-16T09:59:59.999Z', 'peak', 'peak-window'], // last instant of 06:00-10:00
    ['2026-12-16T10:00:00.000Z', 'off-peak', 'between-windows'], // 10:00 excluded
    ['2026-12-16T23:59:59.999Z', 'off-peak', 'between-windows'],
  ];

  for (const [instant, regime, reason] of cases) {
    it(`${instant} -> ${regime} (${reason})`, () => {
      const result = classifyInstant(at(instant));
      assert.equal(result.regime, regime);
      assert.equal(result.reason, reason);
    });
  }

  it('the 04:00-06:00 gap is off-peak for its whole length', () => {
    // 2 hours from 04:00 to 06:00 inclusive of neither endpoint -> 0 peak ms.
    const coverage = getCoverage(at('2026-12-16T04:00:00Z'), at('2026-12-16T06:00:00Z'));
    assert.equal(coverage.totalMs, 2 * MS_HOUR);
    assert.equal(coverage.peakMs, 0);
    assert.equal(coverage.multiplier, 1);
  });

  it('exposes each peak interval as exactly 3h and 4h on a weekday', () => {
    const intervals = getPeakIntervals(
      at('2026-12-16T00:00:00Z'),
      at('2026-12-17T00:00:00Z'),
    );
    assert.deepEqual(
      intervals.map((i) => [i.startMs, i.endMs]),
      [
        [at('2026-12-16T01:00:00Z'), at('2026-12-16T04:00:00Z')],
        [at('2026-12-16T06:00:00Z'), at('2026-12-16T10:00:00Z')],
      ],
    );
    // 7 peak hours per weekday = the published 35/week rule over 5 weekdays.
    assert.equal(intervals[0].endMs - intervals[0].startMs, 3 * MS_HOUR);
    assert.equal(intervals[1].endMs - intervals[1].startMs, 4 * MS_HOUR);
  });
});

describe('weekends are off-peak all day', () => {
  // 02:00Z on a Saturday would be peak on any weekday.
  it('Saturday 2026-12-12 02:00Z is off-peak', () => {
    const result = classifyInstant(at('2026-12-12T02:00:00Z'));
    assert.equal(result.regime, 'off-peak');
    assert.equal(result.reason, 'weekend');
  });

  it('Sunday 2026-12-13 08:00Z is off-peak', () => {
    const result = classifyInstant(at('2026-12-13T08:00:00Z'));
    assert.equal(result.regime, 'off-peak');
    assert.equal(result.reason, 'weekend');
  });

  it('a whole weekend has no peak intervals', () => {
    const intervals = getPeakIntervals(
      at('2026-12-12T00:00:00Z'),
      at('2026-12-14T00:00:00Z'),
    );
    assert.deepEqual(intervals, []);
  });
});

describe('normal weekday pricing', () => {
  it('Thursday 2026-12-17 has 7 peak hours', () => {
    const coverage = getCoverage(at('2026-12-17T00:00:00Z'), at('2026-12-18T00:00:00Z'));
    assert.equal(coverage.totalMs, 24 * MS_HOUR);
    assert.equal(coverage.peakMs, 7 * MS_HOUR); // 3h + 4h
    assert.equal(coverage.offPeakMs, 17 * MS_HOUR);
  });
});

describe('Chinese public holidays', () => {
  it('single-day weekday holiday (2027-06-09 Wed, Dragon Boat) is off-peak in both windows', () => {
    for (const instant of ['2027-06-09T02:00:00Z', '2027-06-09T08:00:00Z']) {
      const result = classifyInstant(at(instant));
      assert.equal(result.regime, 'off-peak');
      assert.equal(result.reason, 'holiday');
      assert.equal(result.holiday.name, 'Dragon Boat Festival');
    }
  });

  it("New Year's Day 2026-01-01 (Thu) is off-peak", () => {
    const result = classifyInstant(at('2026-01-01T07:00:00Z'));
    assert.equal(result.regime, 'off-peak');
    assert.equal(result.reason, 'holiday');
  });

  it('the Friday right after the holiday is peak again (2026-01-02 is also a holiday, so use 2026-01-08)', () => {
    // 2026-01-01..03 is the holiday. 2026-01-08 is the following Thursday.
    assert.equal(classifyInstant(at('2026-01-08T02:00:00Z')).regime, 'peak');
  });

  it('multi-day National Day holiday removes peak from every weekday in 2026-10-01..07', () => {
    // Weekday dates inside the range: Oct 1 (Thu), 2 (Fri), 5 (Mon), 6 (Tue), 7 (Wed).
    for (const date of ['2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07']) {
      const result = classifyInstant(at(`${date}T02:00:00Z`));
      assert.equal(result.regime, 'off-peak', `${date} should be holiday off-peak`);
      assert.equal(result.reason, 'holiday');
    }
  });

  it('a full holiday day has zero peak coverage and reports the peak it saved', () => {
    const coverage = getCoverage(
      at('2026-10-01T00:00:00Z'),
      at('2026-10-02T00:00:00Z'),
    );
    assert.equal(coverage.totalMs, 24 * MS_HOUR);
    assert.equal(coverage.peakMs, 0);
    assert.equal(coverage.multiplier, 1);
    // Without the holiday this Thursday would have carried 3h + 4h = 7h of peak.
    assert.equal(coverage.holidayPeakSavedMs, 7 * MS_HOUR);
    assert.deepEqual(
      coverage.holidayDates.map((h) => [h.date, h.name]),
      [
        ['2026-10-01', 'National Day'],
        ['2026-10-02', 'National Day'],
      ],
    );
  });

  it('the first working day after National Day is peak again (2026-10-09 Fri)', () => {
    assert.equal(classifyInstant(at('2026-10-09T02:00:00Z')).regime, 'peak');
  });

  it('a Spring Festival week is off-peak across Mon-Fri', () => {
    // 2026-02-16..20 are Mon..Fri inside the 2026-02-15..23 holiday.
    for (const date of ['2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20']) {
      assert.equal(classifyInstant(at(`${date}T07:00:00Z`)).regime, 'off-peak');
    }
  });

  it('holiday precedence: the holiday reason wins inside a peak window', () => {
    const result = classifyInstant(at('2026-10-06T01:30:00Z'));
    assert.equal(result.reason, 'holiday');
    assert.equal(result.window, null);
  });
});

describe('makeup working weekends never become peak', () => {
  it('all makeup days bill off-peak (2026-09-20 Sun, 2026-10-10 Sat, 2026-01-04 Sun)', () => {
    for (const date of ['2026-09-20', '2026-10-10', '2026-01-04']) {
      const result = classifyInstant(at(`${date}T02:00:00Z`));
      assert.equal(result.regime, 'off-peak', `${date} must not be peak`);
      assert.equal(result.reason, 'weekend');
    }
  });

  it('the makeup lists and the holiday lists are disjoint and every makeup date is a weekend', () => {
    for (const date of MAKEUP_WORKING_DATES) {
      assert.equal(HOLIDAY_BY_DATE[date], undefined, `${date} is both holiday and makeup`);
      const weekday = weekdayOfDateKey(date);
      assert.ok(weekday === 0 || weekday === 6, `${date} should be Sat or Sun`);
    }
  });
});

describe('missing future holiday data', () => {
  it('2028-02-07 (Mon) is treated as peak: the 2028 calendar is not published', () => {
    const result = classifyInstant(at('2028-02-07T02:00:00Z'));
    assert.equal(result.regime, 'peak');
  });

  it('windows ending inside the verified period are not flagged', () => {
    // 2027-12-31 is a Friday: 01:00-04:00Z and 06:00-10:00Z are both inside
    // 00:00-12:00Z, so 7h of peak and no unverified warning.
    const covered = getCoverage(at('2027-12-31T00:00:00Z'), at('2027-12-31T12:00:00Z'));
    assert.equal(covered.unverifiedHolidayPeriod, false);
    assert.equal(covered.peakMs, 7 * MS_HOUR);

    const beyond = getCoverage(at('2028-02-07T00:00:00Z'), at('2028-02-08T00:00:00Z'));
    assert.equal(beyond.unverifiedHolidayPeriod, true);
    assert.equal(beyond.unverifiedFrom, '2028-01-01');
    // A plain 2028 Monday: 3h + 4h of peak, nothing excluded.
    assert.equal(beyond.peakMs, 7 * MS_HOUR);
  });

  it('the verified boundary is a Beijing midnight: a window ending at 2027-12-31T16:00Z is fully verified', () => {
    // 2027-12-31T16:00:00Z = 2028-01-01 00:00 Asia/Shanghai, and the end is
    // exclusive: the last billed instant is 2027-12-31 23:59:59.999 Beijing.
    const coverage = getCoverage(at('2027-12-31T15:00:00Z'), at('2027-12-31T16:00:00Z'));
    assert.equal(coverage.unverifiedHolidayPeriod, false);
    assert.equal(coverage.endMs, at('2027-12-31T16:00:00Z'));
  });

  it('the first unverified instant is 2028-01-01 00:00 Asia/Shanghai (2027-12-31T16:00:00Z)', () => {
    // A window whose last billed instant is 2027-12-31T16:00:00Z — already
    // 2028-01-01 00:00 Beijing — is flagged even though UTC still says Dec 31.
    const coverage = getCoverage(at('2027-12-31T16:00:00Z'), at('2027-12-31T16:00:01Z'));
    assert.equal(coverage.unverifiedHolidayPeriod, true);
    assert.equal(coverage.unverifiedFrom, '2028-01-01');
  });

  it('UTC-midnight windows inside the 8-hour band are flagged once they cross Beijing midnight', () => {
    // 2027-12-31T23:00Z -> 2028-01-01T00:00Z is already 2028-01-01 in Beijing.
    const late = getCoverage(at('2027-12-31T23:00:00Z'), at('2028-01-01T00:00:00Z'));
    assert.equal(late.unverifiedHolidayPeriod, true);
    // 2027-12-31T15:59:59Z is still 2027-12-31 23:59:59 Beijing.
    const edge = getCoverage(at('2027-12-31T15:00:00Z'), at('2027-12-31T15:59:59Z'));
    assert.equal(edge.unverifiedHolidayPeriod, false);
  });
});

describe('date-key arithmetic at month, year and leap-day boundaries', () => {
  it('rolls over month ends', () => {
    assert.equal(addDaysToDateKey('2026-01-31', 1), '2026-02-01');
    assert.equal(addDaysToDateKey('2026-04-30', 1), '2026-05-01');
    assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
  });

  it('rolls over year ends in both directions', () => {
    assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
    assert.equal(addDaysToDateKey('2027-12-31', 1), '2028-01-01');
    assert.equal(addDaysToDateKey('2027-01-01', -1), '2026-12-31');
  });

  it('handles the 2028 leap day', () => {
    assert.equal(addDaysToDateKey('2028-02-28', 1), '2028-02-29');
    assert.equal(addDaysToDateKey('2028-02-29', 1), '2028-03-01');
    assert.equal(addDaysToDateKey('2028-03-01', -1), '2028-02-29');
    // 2027 is not a leap year.
    assert.equal(addDaysToDateKey('2027-02-28', 1), '2027-03-01');
  });
});

describe('pricing data currency and transitions', () => {
  it('pins the verified model versions and dataset version', () => {
    // Checked against https://api-docs.deepseek.com/quick_start/pricing.md
    // on 2026-12-16T17:57:36Z (changelog 2026-12-14: Flash-1214, pricing unchanged).
    assert.equal(PRICING_DATASET.models['deepseek-flash'].modelVersion, 'DeepSeek-V4.1-Flash-1214');
    assert.equal(PRICING_DATASET.models['deepseek-v4-pro'].modelVersion, 'DeepSeek-V4-Pro-0813');
    assert.equal(PRICING_DATASET.version, '2026.12.16');
    assert.equal(PRICING_DATASET.verifiedAt, '2026-12-16T17:57:36Z');
  });

  it('pins all 12 published rates (USD per 1M tokens, off-peak / peak)', () => {
    const published = {
      'deepseek-flash': {
        cache_hit_input: [0.003, 0.006],
        cache_miss_input: [0.15, 0.3],
        output: [0.6, 1.2],
      },
      'deepseek-v4-pro': {
        cache_hit_input: [0.022, 0.044],
        cache_miss_input: [0.66, 1.32],
        output: [1.98, 3.96],
      },
    };
    for (const [modelKey, categories] of Object.entries(published)) {
      const rates = PRICING_DATASET.models[modelKey].ratesUsdPer1mTokens;
      assert.deepEqual(Object.keys(rates).sort(), ['cache_hit_input', 'cache_miss_input', 'output']);
      for (const [category, [offPeak, peak]] of Object.entries(categories)) {
        assert.equal(rates[category].offPeak, offPeak, `${modelKey} ${category} off-peak`);
        assert.equal(rates[category].peak, peak, `${modelKey} ${category} peak`);
      }
    }
  });

  it('effectiveAt is not in the future relative to verifiedAt', () => {
    assert.ok(Date.parse(PRICING_DATASET.effectiveAt) <= Date.parse(PRICING_DATASET.verifiedAt));
    assert.ok(Date.parse(PRICING_DATASET.verifiedAt) <= Date.now());
  });

  it('getCoverage reports the single pricing era it priced with', () => {
    // The engine is single-era: every window, past or future, is priced with
    // the current published list. The era metadata travels with the coverage
    // so the page can say which price list an estimate used.
    const coverage = getCoverage(at('2026-09-01T00:00:00Z'), at('2026-09-01T05:00:00Z'));
    assert.equal(coverage.pricingVersion, '2026.12.16');
    assert.equal(coverage.pricingEffectiveAt, '2026-09-10T04:00:00Z');
    assert.equal(coverage.pricingVerifiedAt, '2026-12-16T17:57:36Z');
    // A window before effectiveAt is still priced with the current list —
    // the tool never claims historical rates.
    const current = getCoverage(at('2026-12-16T00:00:00Z'), at('2026-12-16T05:00:00Z'));
    assert.equal(coverage.peakMs, current.peakMs);
    assert.equal(coverage.multiplier, current.multiplier);
    assert.ok(Math.abs(coverage.multiplier - 1.6) < 1e-12);
  });

  it('deepseek-v4-pro builds its own rules with 2x ratios in every category', () => {
    const rules = createPricingRules({ model: 'deepseek-v4-pro' });
    assert.equal(rules.modelKey, 'deepseek-v4-pro');
    assert.equal(rules.modelVersion, 'DeepSeek-V4-Pro-0813');
    assert.equal(rules.peakRatio, 2);
    for (const [category, ratio] of Object.entries(rules.ratios)) {
      assert.ok(Math.abs(ratio - 2) < 1e-12, `${category} ratio is ${ratio}`);
    }
    const coverage = getCoverage(at('2026-12-16T01:00:00Z'), at('2026-12-16T06:00:00Z'), { rules });
    // 3h of peak out of 5h: 0.6*2 + 0.4*1 = 1.6x.
    assert.equal(coverage.uniform, true);
    assert.ok(Math.abs(coverage.multiplier - 1.6) < 1e-12);
    assert.equal(coverage.modelKey, 'deepseek-v4-pro');
  });

  it('makeup working day labels name the right holiday shifts', () => {
    const labels = Object.fromEntries(
      HOLIDAY_DATASET.makeupWorkingDays.map((day) => [day.date, day.note]),
    );
    assert.equal(labels['2026-01-04'], "New Year's Day shift");
    assert.equal(labels['2026-09-20'], 'National Day shift');
    assert.equal(labels['2027-09-26'], 'National Day shift');
    assert.equal(labels['2026-02-14'], 'Spring Festival shift');
    assert.equal(labels['2027-10-09'], 'National Day shift');
  });
});

describe('current status and next transition', () => {
  it('reproduces the mockup scenario: Fri Dec 11 2026 4:30 PM PST', () => {
    // 4:30 PM PST (UTC-8) on 2026-12-11 = 2026-12-12T00:30:00Z.
    const now = at('2026-12-12T00:30:00Z');
    const localParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(now));
    const part = (type) => localParts.find((p) => p.type === type)?.value;
    assert.equal(part('weekday'), 'Fri');
    assert.equal(part('hour'), '16');
    assert.equal(part('minute'), '30');

    const status = getStatus(now);
    assert.equal(status.regime, 'off-peak');
    // Next peak is Monday 2026-12-14 01:00Z = Sunday 5:00 PM PST.
    assert.equal(status.nextTransition.atMs, at('2026-12-14T01:00:00Z'));
    assert.equal(status.nextTransition.regime, 'peak');
    // Fri 16:30 PST -> Mon 01:00Z is 48h30m = 174,600,000 ms.
    assert.equal(status.msUntilTransition, 174_600_000);
    assert.equal(status.msUntilTransition, 48 * MS_HOUR + 30 * MS_MINUTE);
  });

  it('30 minutes before a window opens', () => {
    const status = getStatus(at('2026-12-17T00:30:00Z'));
    assert.equal(status.regime, 'off-peak');
    assert.equal(status.nextTransition.atMs, at('2026-12-17T01:00:00Z'));
    assert.equal(status.msUntilTransition, 30 * MS_MINUTE);
  });

  it('inside a peak window the next transition is its end', () => {
    const status = getStatus(at('2026-12-18T08:00:00Z'));
    assert.equal(status.regime, 'peak');
    assert.equal(status.nextTransition.atMs, at('2026-12-18T10:00:00Z'));
    assert.equal(status.msUntilTransition, 2 * MS_HOUR);
  });

  it('from Friday evening the next transition is Monday morning, skipping the weekend', () => {
    // Fri 22:00Z -> Sat 00:00 (2h) + Sat 24h + Sun 24h + Mon 00:00->01:00 (1h) = 51h.
    const status = getStatus(at('2026-12-18T22:00:00Z'));
    assert.equal(status.nextTransition.atMs, at('2026-12-21T01:00:00Z'));
    assert.equal(status.msUntilTransition, 51 * MS_HOUR);
  });

  it('skips a Friday holiday and the following weekend (2026-09-25 Mid-Autumn)', () => {
    // Thu 2026-09-24 12:00Z -> Mon 2026-09-28 01:00Z
    // = 12h (to Fri 00:00) + 24h (Fri, holiday) + 24h (Sat) + 24h (Sun) + 1h = 85h.
    const status = getStatus(at('2026-09-24T12:00:00Z'));
    assert.equal(status.nextTransition.atMs, at('2026-09-28T01:00:00Z'));
    assert.equal(status.msUntilTransition, 85 * MS_HOUR);
  });

  it('a peak start is itself a transition away from off-peak', () => {
    const transition = getNextTransition(at('2026-12-16T03:59:59.999Z'));
    assert.equal(transition.atMs, at('2026-12-16T04:00:00Z'));
    assert.equal(transition.regime, 'off-peak');
    assert.equal(transition.msUntil, 1);
  });
});

describe('window coverage arithmetic', () => {
  it('runs crossing midnight: Wed 20:00Z -> Thu 08:00Z', () => {
    // Thu 01:00-04:00 (3h) + Thu 06:00-08:00 (2h) = 5h peak, 7h off-peak, 12h total.
    // Multiplier = (7*1 + 5*2) / 12 = 17/12.
    const coverage = getCoverage(at('2026-12-16T20:00:00Z'), at('2026-12-17T08:00:00Z'));
    assert.equal(coverage.totalMs, 12 * MS_HOUR);
    assert.equal(coverage.peakMs, 5 * MS_HOUR);
    assert.equal(coverage.offPeakMs, 7 * MS_HOUR);
    assert.ok(Math.abs(coverage.multiplier - 17 / 12) < 1e-12);
  });

  it('runs crossing multiple peak periods: Wed 01:00Z -> 10:00Z', () => {
    // 01:00-04:00 (3h) + 04:00-06:00 gap (2h off) + 06:00-10:00 (4h) = 7h peak, 2h off.
    // Multiplier = (2*1 + 7*2) / 9 = 16/9.
    const coverage = getCoverage(at('2026-12-16T01:00:00Z'), at('2026-12-16T10:00:00Z'));
    assert.equal(coverage.totalMs, 9 * MS_HOUR);
    assert.equal(coverage.peakMs, 7 * MS_HOUR);
    assert.equal(coverage.offPeakMs, 2 * MS_HOUR);
    assert.ok(Math.abs(coverage.multiplier - 16 / 9) < 1e-12);
  });

  it('a full week has exactly the published 35 peak hours', () => {
    // Mon 2026-12-14T00:00Z -> Mon 2026-12-21T00:00Z: 5 weekdays * 7h = 35h.
    const coverage = getCoverage(at('2026-12-14T00:00:00Z'), at('2026-12-21T00:00:00Z'));
    assert.equal(coverage.totalMs, 7 * MS_DAY);
    assert.equal(coverage.peakMs, 35 * MS_HOUR);
    assert.equal(coverage.offPeakMs, 133 * MS_HOUR);
    // (133*1 + 35*2) / 168 = 203/168 = 1.2083333...
    assert.ok(Math.abs(coverage.multiplier - 203 / 168) < 1e-12);
    assert.ok(Math.abs(coverage.peakShare - 35 / 168) < 1e-12);
  });

  it('runs crossing a year boundary fall on New Year 2027, a holiday', () => {
    // 2026-12-31 is a Thursday whose windows end at 10:00Z, before noon; 2027-01-01
    // is a Friday holiday. Expected peak: 0.
    const coverage = getCoverage(at('2026-12-31T12:00:00Z'), at('2027-01-01T12:00:00Z'));
    assert.equal(coverage.totalMs, 24 * MS_HOUR);
    assert.equal(coverage.peakMs, 0);
    assert.equal(coverage.multiplier, 1);
    assert.equal(coverage.holidayPeakSavedMs, 7 * MS_HOUR);
    assert.deepEqual(
      coverage.holidayDates.map((h) => h.date),
      ['2027-01-01'],
    );
  });

  it('partial-minute intersections are not rounded', () => {
    const tiny = getCoverage(
      at('2026-12-16T01:00:00.250Z'),
      at('2026-12-16T01:00:00.750Z'),
    );
    assert.equal(tiny.totalMs, 500);
    assert.equal(tiny.peakMs, 500);
    assert.equal(tiny.multiplier, 2);

    const straddling = getCoverage(
      at('2026-12-16T00:59:59.900Z'),
      at('2026-12-16T01:00:00.100Z'),
    );
    assert.equal(straddling.totalMs, 200);
    assert.equal(straddling.peakMs, 100); // only 01:00:00.000 .. .100
    assert.equal(straddling.multiplier, 1.5);
  });

  it('partial-hour intersections inside the 04:00 boundary', () => {
    const coverage = getCoverage(
      at('2026-12-16T03:30:00Z'),
      at('2026-12-16T04:30:00Z'),
    );
    assert.equal(coverage.totalMs, MS_HOUR);
    assert.equal(coverage.peakMs, 30 * MS_MINUTE); // 03:30 -> 04:00
    assert.equal(coverage.multiplier, 1.5);
  });

  it('an empty window is well defined', () => {
    const coverage = getCoverage(at('2026-12-16T02:00:00Z'), at('2026-12-16T02:00:00Z'));
    assert.equal(coverage.totalMs, 0);
    assert.equal(coverage.peakMs, 0);
    assert.equal(coverage.multiplier, 1);
    assert.equal(coverage.peakShare, 0);
  });

  it('rejects inverted windows', () => {
    assert.throws(
      () => getCoverage(at('2026-12-16T05:00:00Z'), at('2026-12-16T04:00:00Z')),
      RangeError,
    );
  });
});

describe('cost multiplier examples from the spec', () => {
  it('12 hours entirely off-peak = 1.00x (Sat 2026-12-12 10:00Z -> 22:00Z)', () => {
    const coverage = getCoverage(at('2026-12-12T10:00:00Z'), at('2026-12-12T22:00:00Z'));
    assert.equal(coverage.peakMs, 0);
    assert.equal(coverage.multiplier, 1);
    assert.equal(coverage.peakShare, 0);
  });

  it('18h off-peak + 6h peak = 1.25x (Fri 2026-12-18 02:00Z -> Sat 02:00Z)', () => {
    // Fri 02:00-04:00 (2h) + Fri 06:00-10:00 (4h) = 6h peak; the rest of the 24h is off.
    // (18*1 + 6*2) / 24 = 30/24 = 1.25.
    const coverage = getCoverage(at('2026-12-18T02:00:00Z'), at('2026-12-19T02:00:00Z'));
    assert.equal(coverage.totalMs, 24 * MS_HOUR);
    assert.equal(coverage.peakMs, 6 * MS_HOUR);
    assert.equal(coverage.offPeakMs, 18 * MS_HOUR);
    assert.equal(coverage.multiplier, 1.25);
  });

  it('6h off-peak + 6h peak = 1.50x (Wed 2026-12-16 02:00Z -> 14:00Z)', () => {
    // 02:00-04:00 (2h) + 06:00-10:00 (4h) = 6h peak; 04:00-06:00 (2h) + 10:00-14:00 (4h) off.
    // (6*1 + 6*2) / 12 = 18/12 = 1.5.
    const coverage = getCoverage(at('2026-12-16T02:00:00Z'), at('2026-12-16T14:00:00Z'));
    assert.equal(coverage.totalMs, 12 * MS_HOUR);
    assert.equal(coverage.peakMs, 6 * MS_HOUR);
    assert.equal(coverage.offPeakMs, 6 * MS_HOUR);
    assert.equal(coverage.multiplier, 1.5);
  });

  it('reports per-category multipliers and flags non-uniform ratios', () => {
    const uniform = multiplierForDurations(6 * MS_HOUR, 6 * MS_HOUR);
    assert.equal(uniform.uniform, true);
    assert.equal(uniform.multiplier, 1.5);
    assert.deepEqual(Object.keys(uniform.byCategory).sort(), [
      'cache_hit_input',
      'cache_miss_input',
      'output',
    ]);

    // Hypothetical future price list where only output doubles: the single
    // blended number would be a lie, so `multiplier` must be null.
    const skewedPricing = {
      ...PRICING_DATASET,
      models: {
        ...PRICING_DATASET.models,
        'deepseek-flash': {
          ...PRICING_DATASET.models['deepseek-flash'],
          ratesUsdPer1mTokens: {
            cache_hit_input: { offPeak: 0.003, peak: 0.0045 },
            cache_miss_input: { offPeak: 0.15, peak: 0.225 },
            output: { offPeak: 0.6, peak: 1.2 },
          },
        },
      },
    };
    const skewed = createPricingRules({ pricing: skewedPricing });
    const result = multiplierForDurations(6 * MS_HOUR, 6 * MS_HOUR, skewed);
    assert.equal(result.uniform, false);
    assert.equal(result.multiplier, null);
    assert.ok(Math.abs(result.byCategory.cache_hit_input - 1.25) < 1e-12); // 0.0045/0.003 = 1.5
    assert.ok(Math.abs(result.byCategory.output - 1.5) < 1e-12);
  });
});

describe('daylight saving time, via real local day boundaries', () => {
  it('America/Los_Angeles: 2026-03-08 is a 23-hour day (spring forward)', () => {
    // 2026-03-08 00:00 PST (UTC-8) = 08:00Z; 2026-03-09 00:00 PDT (UTC-7) = 07:00Z.
    const range = localDayRange('2026-03-08', 'America/Los_Angeles');
    assert.equal(range.startMs, at('2026-03-08T08:00:00Z'));
    assert.equal(range.endMs, at('2026-03-09T07:00:00Z'));
    assert.equal(range.durationMs, 23 * MS_HOUR);
  });

  it('America/Los_Angeles: 2026-11-01 is a 25-hour day (fall back)', () => {
    // 2026-11-01 00:00 PDT (UTC-7) = 07:00Z; 2026-11-02 00:00 PST (UTC-8) = 08:00Z.
    const range = localDayRange('2026-11-01', 'America/Los_Angeles');
    assert.equal(range.startMs, at('2026-11-01T07:00:00Z'));
    assert.equal(range.endMs, at('2026-11-02T08:00:00Z'));
    assert.equal(range.durationMs, 25 * MS_HOUR);
  });

  it('2026-11-01 in Los Angeles is a 25-hour day that still contains 5h of peak', () => {
    // The local day runs 07:00Z Nov 1 -> 08:00Z Nov 2, so it reaches into UTC
    // Monday Nov 2, whose windows are 01:00-04:00Z (3h) and 06:00-08:00Z (2h).
    // Peak is defined in UTC, so those 5 hours are genuinely peak for a viewer
    // whose local calendar says Sunday.
    const [day] = getCalendar(at('2026-11-01T12:00:00Z'), {
      timeZone: 'America/Los_Angeles',
      days: 1,
    });
    assert.equal(day.hourCount, 25);
    assert.equal(day.peakMs, 5 * MS_HOUR);
    assert.equal(day.offPeakMs, 20 * MS_HOUR);
  });

  it('America/New_York spring-forward day is 23 hours too', () => {
    // 2026-03-08 00:00 EST (UTC-5) = 05:00Z; 2026-03-09 00:00 EDT (UTC-4) = 04:00Z.
    const range = localDayRange('2026-03-08', 'America/New_York');
    assert.equal(range.startMs, at('2026-03-08T05:00:00Z'));
    assert.equal(range.durationMs, 23 * MS_HOUR);
  });

  it('Europe/London: 2026-03-29 is 23 hours, 2026-10-25 is 25 hours', () => {
    // 2026-03-29 00:00 GMT = 00:00Z; 2026-03-30 00:00 BST (UTC+1) = 2026-03-29T23:00Z.
    assert.equal(localDayRange('2026-03-29', 'Europe/London').durationMs, 23 * MS_HOUR);
    // 2026-10-25 00:00 BST = 2026-10-24T23:00Z; 2026-10-26 00:00 GMT = 2026-10-26T00:00Z.
    assert.equal(localDayRange('2026-10-25', 'Europe/London').durationMs, 25 * MS_HOUR);
  });

  it('a DST-transition day still partitions exactly into its own length', () => {
    for (const [dayKey, timeZone, hours] of [
      ['2026-03-08', 'America/Los_Angeles', 23],
      ['2026-11-01', 'America/Los_Angeles', 25],
      ['2026-03-29', 'Europe/London', 23],
      ['2026-10-25', 'Europe/London', 25],
    ]) {
      const range = localDayRange(dayKey, timeZone);
      const segments = getSegments(range.startMs, range.endMs);
      const summed = segments.reduce((sum, s) => sum + (s.endMs - s.startMs), 0);
      assert.equal(summed, hours * MS_HOUR, `${dayKey} ${timeZone}`);
    }
  });
});

describe('time zones: UTC, Beijing, New York, London, India', () => {
  const zones = [
    ['UTC', '2026-12-16T00:00:00Z'],
    ['Asia/Shanghai', '2026-12-15T16:00:00Z'], // UTC+8, no DST
    ['America/New_York', '2026-12-16T05:00:00Z'], // EST, UTC-5
    ['Europe/London', '2026-12-16T00:00:00Z'], // GMT in December
    ['Asia/Kolkata', '2026-12-15T18:30:00Z'], // UTC+5:30, fractional offset
    ['America/Los_Angeles', '2026-12-16T08:00:00Z'], // PST, UTC-8
  ];

  for (const [timeZone, expectedStart] of zones) {
    it(`${timeZone}: local midnight of 2026-12-16 is ${expectedStart}`, () => {
      assert.equal(localDayStart('2026-12-16', timeZone), at(expectedStart));
      assert.equal(dateKeyInZone(at(expectedStart), timeZone), '2026-12-16');
      assert.equal(dateKeyInZone(at(expectedStart) - 1, timeZone), '2026-12-15');
    });
  }

  it('Asia/Kolkata has a +05:30 offset and Beijing +08:00 (derived, not hard-coded)', () => {
    assert.equal(zoneOffsetMs(at('2026-12-16T00:00:00Z'), 'Asia/Kolkata'), 5.5 * MS_HOUR);
    assert.equal(zoneOffsetMs(at('2026-12-16T00:00:00Z'), 'Asia/Shanghai'), 8 * MS_HOUR);
  });

  it('changing the display timezone never changes totals', () => {
    const start = at('2026-12-16T05:00:00Z');
    const end = at('2026-12-19T05:00:00Z');
    const baseline = getCoverage(start, end);
    const localDateKeys = new Set();
    for (const [timeZone] of zones) {
      const coverage = getCoverage(start, end, { timeZone });
      assert.equal(coverage.totalMs, baseline.totalMs);
      assert.equal(coverage.peakMs, baseline.peakMs);
      assert.equal(coverage.offPeakMs, baseline.offPeakMs);
      assert.equal(coverage.multiplier, baseline.multiplier);
      // The per-local-day split is presentation only: it must still add up.
      assert.ok(Array.isArray(coverage.localDays));
      assert.equal(
        coverage.localDays.reduce((sum, day) => sum + (day.endMs - day.startMs), 0),
        coverage.totalMs,
      );
      assert.equal(
        coverage.localDays.reduce((sum, day) => sum + day.peakMs, 0),
        coverage.peakMs,
      );
      localDateKeys.add(coverage.startDateKey);
    }
    // 05:00Z is 2026-12-16 in UTC/London, 2026-12-16 in Beijing (13:00) and
    // 2026-12-15 in New York and Los Angeles — labels differ, totals did not.
    assert.ok(localDateKeys.size > 1, 'start date key should vary by zone');
  });

  it('the same absolute window yields the same peak intervals regardless of zone', () => {
    const start = at('2026-10-01T00:00:00Z');
    const end = at('2026-10-10T00:00:00Z');
    const intervals = getPeakIntervals(start, end);
    // Holiday windows removed: Oct 1, 2, 5, 6, 7 are National Day. Remaining
    // weekdays are Thu Oct 8 and Fri Oct 9 -> 2 days * 7h = 14h peak.
    const total = intervals.reduce((sum, i) => sum + (i.endMs - i.startMs), 0);
    assert.equal(total, 14 * MS_HOUR);
  });

  it('a seven-day calendar covers each local week exactly once per zone', () => {
    for (const [timeZone] of zones) {
      const days = getCalendar(at('2026-12-16T12:00:00Z'), { timeZone, days: 7 });
      assert.equal(days.length, 7);
      for (let i = 1; i < days.length; i += 1) {
        assert.equal(days[i].startMs, days[i - 1].endMs, `${timeZone} days must abut`);
        assert.equal(
          days[i].dayKey,
          addDaysToDateKey(days[i - 1].dayKey, 1),
          `${timeZone} days must be consecutive local dates`,
        );
      }
      const totalMs = days.reduce((sum, day) => sum + day.durationMs, 0);
      assert.equal(totalMs, days[6].endMs - days[0].startMs);
    }
  });
});

describe('seven-day calendar segments', () => {
  const days = getCalendar(at('2026-12-16T22:00:00Z'), {
    timeZone: 'America/Los_Angeles',
    days: 7,
  });

  it('starts on the local day containing the instant', () => {
    // 2026-12-16T22:00Z = 14:00 PST on Wed 2026-12-16.
    assert.equal(days[0].dayKey, '2026-12-16');
    assert.equal(days[0].containsInstant, true);
    assert.equal(days[6].dayKey, '2026-12-22');
  });

  it('marks exactly one day as containing the instant', () => {
    assert.equal(days.filter((day) => day.containsInstant).length, 1);
  });

  it('segments tile each day with no gaps or overlaps', () => {
    for (const day of days) {
      let cursor = day.startMs;
      for (const segment of day.segments) {
        assert.equal(segment.startMs, cursor);
        assert.ok(segment.endMs > segment.startMs);
        cursor = segment.endMs;
      }
      assert.equal(cursor, day.endMs);
    }
  });

  it('alternates regime between adjacent segments', () => {
    for (const day of days) {
      for (let i = 1; i < day.segments.length; i += 1) {
        assert.notEqual(day.segments[i].regime, day.segments[i - 1].regime);
      }
    }
  });

  it('local peak hours on Wed 2026-12-16 in PST are 00:00-02:00, 17:00-20:00 and 22:00-24:00', () => {
    // The local day runs 08:00Z Dec 16 -> 08:00Z Dec 17 (00:00-24:00 PST).
    // 01:00-04:00Z = 17:00-20:00 PST the same local day.
    // 06:00-10:00Z = 22:00-02:00 PST, split by local midnight:
    //   22:00-24:00 PST (Dec 16 06:00-08:00Z) and 00:00-02:00 PST (Dec 16
    //   08:00-10:00Z, the tail of the previous UTC day's window).
    const wednesday = days[0];
    const peak = wednesday.segments
      .filter((segment) => segment.regime === 'peak')
      .map((segment) => [segment.startMs, segment.endMs]);
    assert.deepEqual(peak, [
      [at('2026-12-16T08:00:00Z'), at('2026-12-16T10:00:00Z')], // Wed 00:00-02:00 PST
      [at('2026-12-17T01:00:00Z'), at('2026-12-17T04:00:00Z')], // Wed 17:00-20:00 PST
      [at('2026-12-17T06:00:00Z'), at('2026-12-17T08:00:00Z')], // Wed 22:00-24:00 PST
    ]);
    // 2h + 3h + 2h = 7h of peak in this local day, same as any full weekday.
    assert.equal(wednesday.peakMs, 7 * MS_HOUR);
  });

  it('a local weekend day carries no peak', () => {
    const saturday = days.find((day) => day.dayKey === '2026-12-19');
    assert.equal(saturday.weekday, 6);
    assert.equal(saturday.peakMs, 0);
  });

  it('labels holiday days that intersect the local day', () => {
    const holidayWeek = getCalendar(at('2026-10-01T12:00:00Z'), {
      timeZone: 'Asia/Shanghai',
      days: 3,
    });
    assert.deepEqual(
      holidayWeek[0].holidays.map((h) => h.name),
      ['National Day'],
    );
    assert.equal(holidayWeek[0].peakMs, 0);
  });

  it('rejects a non-positive day count', () => {
    assert.throws(() => getCalendar(at('2026-12-16T00:00:00Z'), { days: 0 }), RangeError);
  });
});

describe('data integrity', () => {
  it('pricing rules match the quoted schedule', () => {
    const rules = getRules();
    assert.deepEqual(rules.windows.map((w) => [w.startMinute, w.endMinute]), [
      [60, 240], // 01:00-04:00
      [360, 600], // 06:00-10:00
    ]);
    assert.deepEqual([...rules.peakWeekdays].sort(), [1, 2, 3, 4, 5]); // Mon-Fri
    assert.equal(rules.peakRatio, 2); // 0.006/0.003, 0.3/0.15, 1.2/0.6 ...
  });

  it('every token category has the same peak:off-peak ratio', () => {
    const rules = getRules();
    for (const [category, ratio] of Object.entries(rules.ratios)) {
      assert.ok(Math.abs(ratio - 2) < 1e-12, `${category} ratio is ${ratio}`);
    }
  });

  it('holiday ranges expand to 62 dates and match their weekday lists', () => {
    assert.equal(HOLIDAY_DATES.length, 62);
    assert.equal(HOLIDAY_DATASET.holidayRanges.length, 14);

    for (const range of HOLIDAY_DATASET.holidayRanges) {
      const dates = expandDateRange(range.startDate, range.endDate);
      // Beijing weekdays = UTC weekdays for these date labels (no offset crossing
      // at 00:00 Beijing because the label is already a Beijing calendar date).
      const weekdays = dates.filter((date) => {
        const day = weekdayOfDateKey(date);
        return day !== 0 && day !== 6;
      });
      assert.deepEqual(weekdays, range.weekdayDates, `${range.name} ${range.year}`);
    }
  });

  it('holiday coverage metadata is exposed for the transparency note', () => {
    assert.equal(PRICING_META.holidays.verifiedThrough, '2027-12-31');
    assert.equal(PRICING_META.holidays.unverifiedFrom, '2028-01-01');
    assert.equal(PRICING_META.holidays.calendarTimeZone, 'Asia/Shanghai');
    assert.equal(PRICING_META.pricing.sourceUrl, 'https://api-docs.deepseek.com/quick_start/pricing/');
    assert.equal(PRICING_META.pricing.version, '2026.12.16');
    assert.equal(PRICING_META.holidays.holidayDateCount, 62);
  });

  it('utcDateKey and weekdayOfDateKey agree with the calendar', () => {
    assert.equal(utcDateKey(at('2026-12-16T23:59:59.999Z')), '2026-12-16');
    assert.equal(weekdayOfDateKey('2026-12-16'), 3); // Wednesday
    assert.equal(weekdayOfDateKey('2026-12-20'), 0); // Sunday
  });
});

describe('engine purity and one-minute sensitivity', () => {
  it('the module never reads a clock and never uses raw offsets', () => {
    const source = readFileSync(new URL('../src/lib/deepseek-pricing.js', import.meta.url), 'utf8');
    assert.equal(/Date\.now\s*\(/.test(source), false, 'Date.now() must not appear');
    assert.equal(/new Date\(\s*\)/.test(source), false, 'new Date() with no args must not appear');
    assert.equal(/getTimezoneOffset/.test(source), false, 'no local-time offset math');
    assert.equal(/performance\.now/.test(source), false);
    // No "-08:00"-style literals: every offset must come from Intl.
    assert.equal(/[+-]\d{2}:?00['"`]/.test(source), false, 'no hard-coded UTC offsets');
  });

  it('shifting a peak window by one minute changes classifications (tests are sensitive)', () => {
    const shifted = {
      ...PRICING_DATASET,
      schedule: {
        ...PRICING_DATASET.schedule,
        peakWindows: [
          { start: '01:01', end: '04:01' },
          { start: '06:00', end: '10:00' },
        ],
      },
    };
    const mutated = createPricingRules({ pricing: shifted });

    // 01:00:30Z is peak under the real rules, off-peak under the shift.
    assert.equal(classifyInstant(at('2026-12-16T01:00:30Z')).regime, 'peak');
    assert.equal(classifyInstant(at('2026-12-16T01:00:30Z'), mutated).regime, 'off-peak');
    // 04:00:30Z is off-peak under the real rules, peak under the shift.
    assert.equal(classifyInstant(at('2026-12-16T04:00:30Z')).regime, 'off-peak');
    assert.equal(classifyInstant(at('2026-12-16T04:00:30Z'), mutated).regime, 'peak');
    // Coverage totals move by one minute per weekday window.
    const real = getCoverage(at('2026-12-14T00:00:00Z'), at('2026-12-21T00:00:00Z'));
    const altered = getCoverage(at('2026-12-14T00:00:00Z'), at('2026-12-21T00:00:00Z'), {
      rules: mutated,
    });
    assert.equal(real.peakMs, 35 * MS_HOUR);
    assert.equal(altered.peakMs, 35 * MS_HOUR); // same length, shifted by a minute
    assert.notEqual(real.peakIntervals[0].startMs, altered.peakIntervals[0].startMs);
  });
});
