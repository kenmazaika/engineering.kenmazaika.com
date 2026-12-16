/**
 * DeepSeek pricing + Chinese public holiday dataset.
 *
 * Transcribed from the research card's verified evidence:
 *   evidence/pricing.json  (sha256 of the captured pricing page is recorded below)
 *   evidence/holidays.json (State Council 2026 + 2027 schedules)
 *
 * This file is DATA ONLY. All scheduling logic lives in `deepseek-pricing.js`.
 * To maintain the tool when DeepSeek changes pricing, edit this file and the
 * tests in `tests/deepseek-pricing.test.js` will tell you what moved.
 *
 * Source: https://api-docs.deepseek.com/quick_start/pricing/
 * Verified: 2026-12-16T17:57:36Z
 */

/** Peak windows, quoted verbatim from the pricing page (footnote 2). */
const PRICING_QUOTE =
  'Off-peak rates are half of the peak rates. Peak hours are 01:00 - 04:00 and 06:00 - 10:00 UTC, ' +
  'Monday through Friday, excluding Chinese public holidays. All other hours are off-peak, including ' +
  'weekends and Chinese public holidays in full.';

export const PRICING_DATASET = {
  schemaVersion: 1,
  dataset: 'deepseek-pricing',
  version: '2026.12.16',
  verifiedAt: '2026-12-16T17:57:36Z',
  effectiveAt: '2026-09-10T04:00:00Z',
  sourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing/',
  sourceSnapshot: 'evidence/raw/pricing-2026-12-12.md',
  sourceSha256: 'd4b1ee6901fac9285311cd23ad70626eaddbfc84b51aaf181a3659c35a8e44f6',
  quote: PRICING_QUOTE,

  schedule: {
    // All clock arithmetic is absolute-UTC; nothing here is local time.
    timeReference: 'UTC',
    // JS Date#getUTCDay numbering: 0 = Sunday … 6 = Saturday.
    peakWeekdays: [1, 2, 3, 4, 5],
    // Local wall clock in the reference zone, expressed as HH:MM (start-inclusive, end-exclusive).
    peakWindows: [
      { start: '01:00', end: '04:00' },
      { start: '06:00', end: '10:00' },
    ],
    // Documented interpretation (DeepSeek states neither boundary's inclusivity).
    boundaryConvention: 'start-inclusive, end-exclusive',
  },

  models: {
    'deepseek-flash': {
      modelId: 'deepseek-flash',
      modelVersion: 'DeepSeek-V4.1-Flash-1214',
      legacyNamesAccepted: ['deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'],
      // USD per 1M tokens, exactly as published.
      ratesUsdPer1mTokens: {
        cache_hit_input: { offPeak: 0.003, peak: 0.006 },
        cache_miss_input: { offPeak: 0.15, peak: 0.3 },
        output: { offPeak: 0.6, peak: 1.2 },
      },
    },
    'deepseek-v4-pro': {
      modelId: 'deepseek-v4-pro',
      modelVersion: 'DeepSeek-V4-Pro-0813',
      legacyNamesAccepted: [],
      ratesUsdPer1mTokens: {
        cache_hit_input: { offPeak: 0.022, peak: 0.044 },
        cache_miss_input: { offPeak: 0.66, peak: 1.32 },
        output: { offPeak: 1.98, peak: 3.96 },
      },
    },
  },

  defaultModel: 'deepseek-flash',

  // The UI may only print one blended multiplier while every token category
  // moves by the same factor. That is a property of this price list, not a
  // promise: the engine recomputes the ratio from the rates above.
  multiplierPresentation: {
    singleNumberRequiresUniformRatio: true,
    assumption: 'Token consumption is distributed evenly across the selected window.',
  },
};

// ---------------------------------------------------------------------------
// Chinese public holidays — State Council of the PRC, official schedules.
// Dates are calendar dates in Asia/Shanghai (UTC+8). Every hour of a holiday
// date bills off-peak; that only changes anything on Mon–Fri dates, because
// Saturday and Sunday are off-peak all day regardless.
// ---------------------------------------------------------------------------

const GOVERNMENT_2026 =
  'https://www.gov.cn/zhengce/content/202511/content_7047090.htm';
const GOVERNMENT_2027 =
  'https://www.gov.cn/zhengce/content/202611/content_7085101.htm';

export const HOLIDAY_DATASET = {
  schemaVersion: 1,
  dataset: 'cn-public-holidays',
  version: '2026.12.16',
  verifiedAt: '2026-12-16T17:57:36Z',
  calendarTimeZone: 'Asia/Shanghai',
  verifiedThrough: '2027-12-31',
  unverifiedFrom: '2028-01-01',
  coverageNote:
    'The 2026 and 2027 State Council schedules are published. Windows reaching past ' +
    '2027-12-31 run into a period whose holiday calendar does not exist yet, so holiday ' +
    'adjustments may be incomplete there.',
  interpretation: {
    holidayDatesAreCalendarDatesIn: 'Asia/Shanghai',
    makeupWorkingDaysBilling: 'off-peak',
    makeupWorkingDaysBasis:
      'DeepSeek peak/off-peak clarification of 2026-09-19 (secondary-sourced; primary ' +
      'copy is not hosted on api-docs.deepseek.com) states makeup working weekends and ' +
      'Chinese public holidays bill off-peak all day. Consistent with the pricing page\'s ' +
      'literal rule "including weekends and Chinese public holidays in full".',
  },

  holidayRanges: [
    {
      year: 2026,
      name: "New Year's Day",
      nameZh: '元旦',
      startDate: '2026-01-01',
      endDate: '2026-01-03',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      // Beijing-local weekdays covered (the dates that actually cancel peak pricing).
      weekdayDates: ['2026-01-01', '2026-01-02'],
    },
    {
      year: 2026,
      name: 'Spring Festival',
      nameZh: '春节',
      startDate: '2026-02-15',
      endDate: '2026-02-23',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: [
        '2026-02-16',
        '2026-02-17',
        '2026-02-18',
        '2026-02-19',
        '2026-02-20',
        '2026-02-23',
      ],
    },
    {
      year: 2026,
      name: 'Qingming Festival',
      nameZh: '清明节',
      startDate: '2026-04-04',
      endDate: '2026-04-06',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: ['2026-04-06'],
    },
    {
      year: 2026,
      name: 'Labour Day',
      nameZh: '劳动节',
      startDate: '2026-05-01',
      endDate: '2026-05-05',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: ['2026-05-01', '2026-05-04', '2026-05-05'],
    },
    {
      year: 2026,
      name: 'Dragon Boat Festival',
      nameZh: '端午节',
      startDate: '2026-06-19',
      endDate: '2026-06-21',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: ['2026-06-19'],
    },
    {
      year: 2026,
      name: 'Mid-Autumn Festival',
      nameZh: '中秋节',
      startDate: '2026-09-25',
      endDate: '2026-09-27',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: ['2026-09-25'],
    },
    {
      year: 2026,
      name: 'National Day',
      nameZh: '国庆节',
      startDate: '2026-10-01',
      endDate: '2026-10-07',
      sourceUrl: GOVERNMENT_2026,
      decree: '国办发明电〔2025〕7号',
      weekdayDates: [
        '2026-10-01',
        '2026-10-02',
        '2026-10-05',
        '2026-10-06',
        '2026-10-07',
      ],
    },
    {
      year: 2027,
      name: "New Year's Day",
      nameZh: '元旦',
      startDate: '2027-01-01',
      endDate: '2027-01-03',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: ['2027-01-01'],
    },
    {
      year: 2027,
      name: 'Spring Festival',
      nameZh: '春节',
      startDate: '2027-02-05',
      endDate: '2027-02-13',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: [
        '2027-02-05',
        '2027-02-08',
        '2027-02-09',
        '2027-02-10',
        '2027-02-11',
        '2027-02-12',
      ],
    },
    {
      year: 2027,
      name: 'Qingming Festival',
      nameZh: '清明节',
      startDate: '2027-04-03',
      endDate: '2027-04-05',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: ['2027-04-05'],
    },
    {
      year: 2027,
      name: 'Labour Day',
      nameZh: '劳动节',
      startDate: '2027-05-01',
      endDate: '2027-05-05',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: ['2027-05-03', '2027-05-04', '2027-05-05'],
    },
    {
      year: 2027,
      name: 'Dragon Boat Festival',
      nameZh: '端午节',
      startDate: '2027-06-09',
      endDate: '2027-06-09',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: ['2027-06-09'],
    },
    {
      year: 2027,
      name: 'Mid-Autumn Festival',
      nameZh: '中秋节',
      startDate: '2027-09-15',
      endDate: '2027-09-15',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: ['2027-09-15'],
    },
    {
      year: 2027,
      name: 'National Day',
      nameZh: '国庆节',
      startDate: '2027-10-01',
      endDate: '2027-10-07',
      sourceUrl: GOVERNMENT_2027,
      decree: '国办发明电〔2026〕10号',
      weekdayDates: [
        '2027-10-01',
        '2027-10-04',
        '2027-10-05',
        '2027-10-06',
        '2027-10-07',
      ],
    },
  ],

  /**
   * Officially adjusted working weekends ("makeup days"). Recorded for
   * transparency and testing only — they bill off-peak, exactly like any other
   * Saturday or Sunday, so they are never encoded as peak.
   */
  makeupWorkingDays: [
    { date: '2026-01-04', year: 2026, note: "New Year's Day shift" },
    { date: '2026-02-14', year: 2026, note: 'Spring Festival shift' },
    { date: '2026-02-28', year: 2026, note: 'Spring Festival shift' },
    { date: '2026-05-09', year: 2026, note: 'Labour Day shift' },
    { date: '2026-09-20', year: 2026, note: 'National Day shift' },
    { date: '2026-10-10', year: 2026, note: 'National Day shift' },
    { date: '2027-01-31', year: 2027, note: 'Spring Festival shift' },
    { date: '2027-02-14', year: 2027, note: 'Spring Festival shift' },
    { date: '2027-05-08', year: 2027, note: 'Labour Day shift' },
    { date: '2027-09-26', year: 2027, note: 'National Day shift' },
    { date: '2027-10-09', year: 2027, note: 'National Day shift' },
  ],

  snapshots: {
    gov2026: {
      url: GOVERNMENT_2026,
      path: 'evidence/raw/gov2026.html',
      sha256:
        '36fe1206ceb7685bc8827350d9552d60fff8393919f6afd0d1b0161c97628c0d',
    },
    gov2027: {
      url: GOVERNMENT_2027,
      path: 'evidence/raw/gov2027.html',
      sha256:
        'ab3c398d86bb5215ee49bb03b5f0d8bc14810d54b752e8a806608388564ec9dc',
    },
  },
};

/** Expand `YYYY-MM-DD` .. `YYYY-MM-DD` (inclusive) into date keys. */
export function expandDateRange(startDate, endDate) {
  const out = [];
  let cursor = dateKeyToUtcMidnight(startDate);
  const end = dateKeyToUtcMidnight(endDate);
  while (cursor <= end) {
    out.push(utcMidnightToDateKey(cursor));
    cursor += 86400000;
  }
  return out;
}

function dateKeyToUtcMidnight(dateKey) {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(5, 7));
  const day = Number(dateKey.slice(8, 10));
  return Date.UTC(year, month - 1, day);
}

function utcMidnightToDateKey(utcMs) {
  return new Date(utcMs).toISOString().slice(0, 10);
}

/** Flat, sorted list of every Chinese public holiday date (2026–2027). */
export const HOLIDAY_DATES = Object.freeze(
  HOLIDAY_DATASET.holidayRanges
    .flatMap((range) => expandDateRange(range.startDate, range.endDate))
    .sort(),
);

/** date key -> { name, nameZh, year, sourceUrl, decree } */
export const HOLIDAY_BY_DATE = Object.freeze(
  HOLIDAY_DATASET.holidayRanges.reduce((acc, range) => {
    for (const date of expandDateRange(range.startDate, range.endDate)) {
      acc[date] = {
        name: range.name,
        nameZh: range.nameZh,
        year: range.year,
        startDate: range.startDate,
        endDate: range.endDate,
        sourceUrl: range.sourceUrl,
        decree: range.decree,
      };
    }
    return acc;
  }, {}),
);

export const MAKEUP_WORKING_DATES = Object.freeze(
  HOLIDAY_DATASET.makeupWorkingDays.map((day) => day.date).sort(),
);
