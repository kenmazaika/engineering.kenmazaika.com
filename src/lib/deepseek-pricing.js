/**
 * DeepSeek peak / off-peak pricing engine.
 *
 * Pure, dependency-free, side-effect-free: no DOM, no network, no implicit
 * clock. Every entry point takes an explicit instant in absolute UTC epoch
 * milliseconds, which is the only unit of time used internally.
 *
 * Everything else is derived:
 *   - peak windows come from data (minutes past midnight in the pricing
 *     reference zone, currently UTC),
 *   - holiday dates come from data (calendar dates in Asia/Shanghai),
 *   - local presentation runs through `Intl.DateTimeFormat` with an IANA zone.
 * There are no hard-coded UTC offsets and no manual DST arithmetic anywhere in
 * this file; local day boundaries are found by searching for the first instant
 * whose zoned calendar date is the requested date, so 23-hour and 25-hour days
 * fall out of the zone rules rather than out of our arithmetic.
 */

import {
  PRICING_DATASET,
  HOLIDAY_DATASET,
  HOLIDAY_BY_DATE,
  HOLIDAY_DATES,
  MAKEUP_WORKING_DATES,
} from './deepseek-pricing-data.js';

export const MS_SECOND = 1000;
export const MS_MINUTE = 60 * MS_SECOND;
export const MS_HOUR = 60 * MS_MINUTE;
export const MS_DAY = 24 * MS_HOUR;

/* -------------------------------------------------------------------------- */
/* Rules                                                                       */
/* -------------------------------------------------------------------------- */

function parseClockToMinutes(clock) {
  const match = /^(\d{2}):(\d{2})$/.exec(clock);
  if (!match) throw new Error(`Invalid HH:MM clock in pricing data: ${clock}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59) {
    throw new Error(`Invalid HH:MM clock in pricing data: ${clock}`);
  }
  return hours * 60 + minutes;
}

/**
 * Build the frozen rule set the engine works against. Callers normally use the
 * default rules; passing `rules` explicitly lets tests exercise alternative
 * data (e.g. a shifted peak window) without mutating the shipped dataset.
 */
export function createPricingRules(options = {}) {
  const pricing = options.pricing ?? PRICING_DATASET;
  const holidays = options.holidays ?? HOLIDAY_DATASET;
  const modelKey = options.model ?? pricing.defaultModel;

  const model = pricing.models[modelKey];
  if (!model) throw new Error(`Unknown pricing model: ${modelKey}`);

  const windows = pricing.schedule.peakWindows
    .map((window) => ({
      startMinute: parseClockToMinutes(window.start),
      endMinute: parseClockToMinutes(window.end),
      label: `${window.start}-${window.end}`,
    }))
    .sort((a, b) => a.startMinute - b.startMinute);

  for (const window of windows) {
    if (!(window.endMinute > window.startMinute)) {
      throw new Error(`Peak window must end after it starts: ${window.label}`);
    }
  }

  const holidayDates = new Set(options.holidayDates ?? HOLIDAY_DATES);
  if (options.extraHolidayDates) {
    for (const date of options.extraHolidayDates) holidayDates.add(date);
  }

  // Per-token-category peak:off-peak ratio, recomputed from the published
  // rates rather than trusting a stored 2x constant.
  const ratios = {};
  for (const [category, rate] of Object.entries(model.ratesUsdPer1mTokens)) {
    ratios[category] = rate.peak / rate.offPeak;
  }

  return Object.freeze({
    modelKey,
    modelVersion: model.modelVersion,
    pricingVersion: pricing.version,
    pricingEffectiveAt: pricing.effectiveAt ?? null,
    pricingVerifiedAt: pricing.verifiedAt ?? null,
    peakWeekdays: new Set(pricing.schedule.peakWeekdays),
    windows,
    calendarTimeZone: holidays.calendarTimeZone,
    holidayByDate: HOLIDAY_BY_DATE,
    holidayDates,
    makeupWorkingDates: new Set(MAKEUP_WORKING_DATES),
    verifiedThrough: holidays.verifiedThrough,
    unverifiedFrom: holidays.unverifiedFrom,
    ratios,
    peakRatio: ratios[Object.keys(ratios)[0]],
  });
}

const DEFAULT_RULES = createPricingRules();

/* -------------------------------------------------------------------------- */
/* Time zone helpers (Intl only — no offsets are written down anywhere)        */
/* -------------------------------------------------------------------------- */

const formatterCache = new Map();

function partsFormatter(timeZone) {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Calendar date (`YYYY-MM-DD`) of an instant as seen in an IANA zone. */
export function dateKeyInZone(instantMs, timeZone) {
  const parts = partsFormatter(timeZone).formatToParts(new Date(instantMs));
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Wall-clock fields of an instant as seen in an IANA zone. */
export function zonedFields(instantMs, timeZone) {
  const parts = partsFormatter(timeZone).formatToParts(new Date(instantMs));
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
    weekday: weekdayOfDateKey(dateKeyInZone(instantMs, timeZone)),
  };
}

/**
 * Offset of `timeZone` from UTC at an instant, in milliseconds.
 * Derived from Intl at that instant, so DST is always the platform's answer.
 */
export function zoneOffsetMs(instantMs, timeZone) {
  const fields = zonedFields(instantMs, timeZone);
  const asUtc = Date.UTC(
    fields.year,
    fields.month - 1,
    fields.day,
    fields.hour,
    fields.minute,
    fields.second,
  );
  const truncated = instantMs - (((instantMs % MS_SECOND) + MS_SECOND) % MS_SECOND);
  return asUtc - truncated;
}

export function formatInstant(instantMs, options = {}) {
  const { timeZone = 'UTC', locale = 'en-US', ...intlOptions } = options;
  return new Intl.DateTimeFormat(locale, { timeZone, ...intlOptions }).format(
    new Date(instantMs),
  );
}

/* Date-key helpers. Date keys are plain `YYYY-MM-DD` strings in a given zone. */

export function dateKeyToUtcMidnight(dateKey) {
  return Date.UTC(
    Number(dateKey.slice(0, 4)),
    Number(dateKey.slice(5, 7)) - 1,
    Number(dateKey.slice(8, 10)),
  );
}

export function addDaysToDateKey(dateKey, days) {
  const midnight = dateKeyToUtcMidnight(dateKey);
  return new Date(midnight + days * MS_DAY).toISOString().slice(0, 10);
}

export function utcDateKey(instantMs) {
  return new Date(instantMs).toISOString().slice(0, 10);
}

/** Weekday of a calendar date, 0 = Sunday … 6 = Saturday (date arithmetic on the date itself). */
export function weekdayOfDateKey(dateKey) {
  return new Date(dateKeyToUtcMidnight(dateKey)).getUTCDay();
}

/**
 * First instant of a local calendar day in `timeZone`.
 *
 * Found by binary search on "is the zoned calendar date >= dayKey", which is
 * strictly monotonic. This is why 23- and 25-hour days and zones that skip
 * local midnight (e.g. America/Santiago) need no special cases: whatever the
 * zone does, we return the real first instant of that local date.
 */
export function localDayStart(dayKey, timeZone) {
  const naiveMidnight = dateKeyToUtcMidnight(dayKey);
  let low = naiveMidnight - 26 * MS_HOUR;
  let high = naiveMidnight + 26 * MS_HOUR;

  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (dateKeyInZone(mid, timeZone) >= dayKey) high = mid;
    else low = mid;
  }
  return high;
}

/** `{ startMs, endMs, durationMs }` of a local calendar day. */
export function localDayRange(dayKey, timeZone) {
  const startMs = localDayStart(dayKey, timeZone);
  const endMs = localDayStart(addDaysToDateKey(dayKey, 1), timeZone);
  return { startMs, endMs, durationMs: endMs - startMs };
}

/* -------------------------------------------------------------------------- */
/* Classification                                                              */
/* -------------------------------------------------------------------------- */

function minutesIntoUtcDay(instantMs) {
  const remainder = ((instantMs % MS_DAY) + MS_DAY) % MS_DAY;
  return Math.floor(remainder / MS_MINUTE) + (remainder % MS_MINUTE) / MS_MINUTE;
}

function windowForMinute(minuteOfDay, windows) {
  for (const window of windows) {
    if (minuteOfDay >= window.startMinute && minuteOfDay < window.endMinute) {
      return window;
    }
  }
  return null;
}

function holidayFor(dateKey, rules) {
  if (!rules.holidayDates.has(dateKey)) return null;
  return rules.holidayByDate[dateKey] ?? { name: 'Chinese public holiday', date: dateKey };
}

/**
 * THE holiday precedence function. There is exactly one, and everything else
 * in this module goes through it.
 *
 * A Chinese public holiday date is a calendar date in Asia/Shanghai. Every
 * instant whose Shanghai calendar date is a holiday bills off-peak, in full —
 * holiday beats weekday and beats the peak clock. DeepSeek's peak windows
 * (01:00–04:00 and 06:00–10:00 UTC = 09:00–12:00 and 14:00–18:00 Beijing) sit
 * well inside one Beijing date, so "the instant's Beijing date" and "the
 * peak window's Beijing date" are the same date and the rule is unambiguous.
 *
 * Documented ambiguity (see evidence/RESEARCH.md): "Chinese public holidays" is
 * never enumerated by DeepSeek, and the pricing page does not say whether an
 * officially adjusted makeup working weekend bills peak. We follow DeepSeek's
 * own 2026-09-19 clarification (corroborated by four same-day outlets; the
 * primary copy is not hosted on api-docs) plus the page's literal wording
 * "including weekends ... in full": makeup working weekends bill off-peak, and
 * are never promoted to peak. Because they are all Saturdays/Sundays they are
 * already off-peak under the weekend rule, so this choice cannot be observed as
 * a peak day — it is recorded here so the intent is explicit rather than
 * accidental.
 */
export function classifyInstant(instantMs, rules = DEFAULT_RULES) {
  const dateKey = utcDateKey(instantMs);
  const weekday = new Date(dateKeyToUtcMidnight(dateKey)).getUTCDay();
  const holiday = holidayFor(dateKeyInZone(instantMs, rules.calendarTimeZone), rules);

  if (holiday) {
    return {
      instantMs,
      regime: 'off-peak',
      reason: 'holiday',
      holiday: { ...holiday },
      window: null,
    };
  }

  if (rules.peakWeekdays.has(weekday)) {
    const window = windowForMinute(minutesIntoUtcDay(instantMs), rules.windows);
    if (window) {
      return {
        instantMs,
        regime: 'peak',
        reason: 'peak-window',
        holiday: null,
        window: { startMinute: window.startMinute, endMinute: window.endMinute, label: window.label },
      };
    }
    return { instantMs, regime: 'off-peak', reason: 'between-windows', holiday: null, window: null };
  }

  return { instantMs, regime: 'off-peak', reason: 'weekend', holiday: null, window: null };
}

/* -------------------------------------------------------------------------- */
/* Peak intervals                                                              */
/* -------------------------------------------------------------------------- */

function utcDayStart(instantMs) {
  return Math.floor(instantMs / MS_DAY) * MS_DAY;
}

/**
 * Absolute peak intervals for one UTC calendar day, sorted, clipped to nothing.
 * Empty when the day is a weekend or when every window on it is a holiday in
 * the holiday calendar's zone.
 */
function peakIntervalsForDay(dayStartMs, rules, options = {}) {
  const weekday = new Date(dayStartMs).getUTCDay();
  if (!rules.peakWeekdays.has(weekday)) return [];

  const intervals = [];
  for (const window of rules.windows) {
    const startMs = dayStartMs + window.startMinute * MS_MINUTE;
    const endMs = dayStartMs + window.endMinute * MS_MINUTE;
    if (!options.ignoreHolidays) {
      const holidayKey = dateKeyInZone(startMs, rules.calendarTimeZone);
      if (holidayFor(holidayKey, rules)) continue;
    }
    intervals.push({ startMs, endMs });
  }
  return intervals;
}

/**
 * All peak intervals intersecting `[startMs, endMs)`, clipped to the window and
 * merged where adjacent. Real interval arithmetic at millisecond resolution.
 */
export function getPeakIntervals(startMs, endMs, rules = DEFAULT_RULES, options = {}) {
  assertRange(startMs, endMs);
  if (startMs === endMs) return [];

  const intervals = [];
  for (
    let dayStart = utcDayStart(startMs) - MS_DAY;
    dayStart <= endMs + MS_DAY;
    dayStart += MS_DAY
  ) {
    for (const interval of peakIntervalsForDay(dayStart, rules, options)) {
      const clippedStart = Math.max(interval.startMs, startMs);
      const clippedEnd = Math.min(interval.endMs, endMs);
      if (clippedEnd > clippedStart) {
        intervals.push({ startMs: clippedStart, endMs: clippedEnd });
      }
    }
  }

  // Merge (windows on a day never overlap, but clipping can produce adjacency).
  const merged = [];
  for (const interval of intervals.sort((a, b) => a.startMs - b.startMs)) {
    const last = merged[merged.length - 1];
    if (last && interval.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, interval.endMs);
    } else {
      merged.push({ ...interval });
    }
  }
  return merged;
}

function assertRange(startMs, endMs) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    throw new TypeError('Window bounds must be finite epoch milliseconds');
  }
  if (endMs < startMs) throw new RangeError('Window end must not precede its start');
}

/* -------------------------------------------------------------------------- */
/* Segments (for the calendar UI)                                              */
/* -------------------------------------------------------------------------- */

function offPeakReasonAt(instantMs, rules) {
  const classification = classifyInstant(instantMs, rules);
  return classification.reason === 'peak-window' ? 'between-windows' : classification.reason;
}

/**
 * Contiguous `[startMs, endMs)` segments covering `[startMs, endMs)` exactly,
 * each labelled `peak` or `off-peak` plus a human reason.
 */
export function getSegments(startMs, endMs, rules = DEFAULT_RULES) {
  assertRange(startMs, endMs);
  const segments = [];
  let cursor = startMs;

  for (const interval of getPeakIntervals(startMs, endMs, rules)) {
    if (interval.startMs > cursor) {
      const reason = offPeakReasonAt(cursor, rules);
      const holiday = reason === 'holiday'
        ? holidayFor(dateKeyInZone(cursor, rules.calendarTimeZone), rules)
        : null;
      segments.push({
        startMs: cursor,
        endMs: interval.startMs,
        regime: 'off-peak',
        reason,
        holiday: holiday ? { ...holiday } : null,
      });
    }
    segments.push({
      startMs: interval.startMs,
      endMs: interval.endMs,
      regime: 'peak',
      reason: 'peak-window',
      holiday: null,
    });
    cursor = interval.endMs;
  }

  if (cursor < endMs) {
    const reason = offPeakReasonAt(cursor, rules);
    const holiday = reason === 'holiday'
      ? holidayFor(dateKeyInZone(cursor, rules.calendarTimeZone), rules)
      : null;
    segments.push({
      startMs: cursor,
      endMs,
      regime: 'off-peak',
      reason,
      holiday: holiday ? { ...holiday } : null,
    });
  }

  return segments;
}

/* -------------------------------------------------------------------------- */
/* Status and transitions                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Next instant strictly after `instantMs` at which the regime changes, plus the
 * regime that begins there. Regimes only ever change at a peak-interval
 * boundary, so searching boundaries is exact — no sampling, no rounding.
 */
export function getNextTransition(instantMs, rules = DEFAULT_RULES, options = {}) {
  const horizonDays = options.horizonDays ?? 400;
  const current = classifyInstant(instantMs, rules).regime;
  const horizonEnd = instantMs + horizonDays * MS_DAY;

  let cursor = instantMs;
  while (cursor < horizonEnd) {
    const chunkEnd = Math.min(cursor + 30 * MS_DAY, horizonEnd);
    const boundaries = [];
    for (const interval of getPeakIntervals(cursor, chunkEnd + MS_DAY, rules)) {
      if (interval.startMs > cursor) boundaries.push(interval.startMs);
      if (interval.endMs > cursor) boundaries.push(interval.endMs);
    }
    boundaries.sort((a, b) => a - b);
    for (const atMs of boundaries) {
      const regime = classifyInstant(atMs, rules).regime;
      if (regime !== current) {
        return {
          atMs,
          regime,
          reason: classifyInstant(atMs, rules).reason,
          msUntil: atMs - instantMs,
        };
      }
    }
    // Step to just before the chunk edge so a boundary exactly on it is still
    // considered (it must satisfy `> cursor`).
    cursor = chunkEnd - 1;
  }
  return null;
}

/**
 * Current pricing status. `instantMs` is the caller's clock — this module never
 * reads a clock itself.
 */
export function getStatus(instantMs, rules = DEFAULT_RULES) {
  const classification = classifyInstant(instantMs, rules);
  const nextTransition = getNextTransition(instantMs, rules);
  return {
    instantMs,
    regime: classification.regime,
    reason: classification.reason,
    holiday: classification.holiday,
    window: classification.window,
    nextTransition,
    msUntilTransition: nextTransition ? nextTransition.msUntil : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Coverage and multiplier                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Multiplier for a window with the given peak/off-peak durations, relative to
 * an entirely off-peak baseline of 1.00.
 *
 * Each token category gets its own figure computed from the published rates
 * (ratio = peak rate / off-peak rate). If those ratios disagree, `multiplier`
 * is null and only `byCategory` is meaningful — the UI must not print one
 * blended number in that case.
 */
export function multiplierForDurations(peakMs, offPeakMs, rules = DEFAULT_RULES) {
  const totalMs = peakMs + offPeakMs;
  const peakShare = totalMs === 0 ? 0 : peakMs / totalMs;

  const byCategory = {};
  for (const [category, ratio] of Object.entries(rules.ratios)) {
    byCategory[category] =
      totalMs === 0 ? 1 : (offPeakMs + peakMs * ratio) / totalMs;
  }

  const values = Object.values(byCategory);
  const uniform = values.every((value) => Math.abs(value - values[0]) <= 1e-12);

  return {
    multiplier: uniform ? values[0] : null,
    byCategory,
    uniform,
    peakShare,
    offPeakShare: 1 - peakShare,
  };
}

/**
 * Full coverage report for an arbitrary `[startMs, endMs)` window.
 *
 * `timeZone` is presentation only: it adds the window's local date keys and the
 * per-local-day split, and provably cannot change any duration or total.
 */
export function getCoverage(startMs, endMs, options = {}) {
  const rules = options.rules ?? DEFAULT_RULES;
  const timeZone = options.timeZone ?? null;
  assertRange(startMs, endMs);

  const totalMs = endMs - startMs;
  const peakIntervals = getPeakIntervals(startMs, endMs, rules);
  const peakMs = peakIntervals.reduce(
    (sum, interval) => sum + (interval.endMs - interval.startMs),
    0,
  );
  const offPeakMs = totalMs - peakMs;

  // What the peak time would have been without any holiday exclusions, so the
  // UI can explain "DeepSeek holiday" as a concrete number instead of a vibe.
  const grossPeakMs = getPeakIntervals(startMs, endMs, rules, { ignoreHolidays: true })
    .reduce((sum, interval) => sum + (interval.endMs - interval.startMs), 0);

  const holidayDates = [];
  if (totalMs > 0) {
    const cursorStart = dateKeyInZone(startMs, rules.calendarTimeZone);
    const lastKey = dateKeyInZone(endMs - 1, rules.calendarTimeZone);
    for (let key = cursorStart; key <= lastKey; key = addDaysToDateKey(key, 1)) {
      const holiday = holidayFor(key, rules);
      if (holiday) holidayDates.push({ date: key, ...holiday });
    }
  }

  // Holiday dates are Asia/Shanghai calendar dates, so the verified boundary is
  // a Beijing midnight, not a UTC one. `endMs` is exclusive: the last billed
  // instant decides whether the window reaches into the unverified period.
  const lastBilledKey =
    totalMs > 0 ? dateKeyInZone(endMs - 1, rules.calendarTimeZone) : null;
  const extendsIntoUnverified =
    lastBilledKey !== null && lastBilledKey > rules.verifiedThrough;

  // Optional presentation split: how the same window falls across the viewer's
  // local calendar days. Durations are unchanged by construction.
  let localDays = null;
  let startDateKey = null;
  let endDateKey = null;
  if (timeZone && totalMs > 0) {
    startDateKey = dateKeyInZone(startMs, timeZone);
    endDateKey = dateKeyInZone(endMs, timeZone);
    localDays = [];
    for (let key = startDateKey; key <= dateKeyInZone(endMs - 1, timeZone); key = addDaysToDateKey(key, 1)) {
      const range = localDayRange(key, timeZone);
      const dayStart = Math.max(range.startMs, startMs);
      const dayEnd = Math.min(range.endMs, endMs);
      if (dayEnd <= dayStart) continue;
      const dayPeakMs = getPeakIntervals(dayStart, dayEnd, rules).reduce(
        (sum, interval) => sum + (interval.endMs - interval.startMs),
        0,
      );
      localDays.push({
        dayKey: key,
        startMs: dayStart,
        endMs: dayEnd,
        peakMs: dayPeakMs,
        offPeakMs: dayEnd - dayStart - dayPeakMs,
      });
    }
  }

  return {
    startMs,
    endMs,
    totalMs,
    peakMs,
    offPeakMs,
    peakIntervals,
    ...multiplierForDurations(peakMs, offPeakMs, rules),
    holidayPeakSavedMs: grossPeakMs - peakMs,
    holidayDates,
    unverifiedHolidayPeriod: extendsIntoUnverified,
    unverifiedFrom: extendsIntoUnverified ? rules.unverifiedFrom : null,
    timeZone,
    startDateKey,
    endDateKey,
    localDays,
    modelKey: rules.modelKey,
    pricingVersion: rules.pricingVersion,
    pricingEffectiveAt: rules.pricingEffectiveAt,
    pricingVerifiedAt: rules.pricingVerifiedAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Seven-day calendar                                                          */
/* -------------------------------------------------------------------------- */

/**
 * Consecutive local calendar days, starting with the local day containing
 * `instantMs`, each split into peak/off-peak segments at real local day
 * boundaries (so DST days are 23 or 25 hours, not 24).
 *
 * `holidays` lists the holiday dates whose instants fall inside that day, which
 * for viewers west of Beijing can differ from the plain day label.
 */
export function getCalendar(instantMs, options = {}) {
  const rules = options.rules ?? DEFAULT_RULES;
  const timeZone = options.timeZone ?? rules.calendarTimeZone;
  const dayCount = options.days ?? 7;
  if (!Number.isInteger(dayCount) || dayCount < 1) {
    throw new RangeError('days must be a positive integer');
  }

  const firstDayKey = dateKeyInZone(instantMs, timeZone);
  const days = [];

  for (let index = 0; index < dayCount; index += 1) {
    const dayKey = addDaysToDateKey(firstDayKey, index);
    const { startMs, endMs, durationMs } = localDayRange(dayKey, timeZone);
    const segments = getSegments(startMs, endMs, rules);
    const peakMs = segments
      .filter((segment) => segment.regime === 'peak')
      .reduce((sum, segment) => sum + (segment.endMs - segment.startMs), 0);

    // Holiday dates whose Beijing-day instants overlap this local day.
    const holidays = [];
    for (
      let key = dateKeyInZone(startMs, rules.calendarTimeZone);
      key <= dateKeyInZone(endMs - 1, rules.calendarTimeZone);
      key = addDaysToDateKey(key, 1)
    ) {
      const holiday = holidayFor(key, rules);
      if (holiday) holidays.push({ date: key, name: holiday.name });
    }

    days.push({
      dayKey,
      timeZone,
      weekday: weekdayOfDateKey(dayKey),
      startMs,
      endMs,
      durationMs,
      hourCount: durationMs / MS_HOUR,
      segments,
      peakMs,
      offPeakMs: durationMs - peakMs,
      ...multiplierForDurations(peakMs, durationMs - peakMs, rules),
      holidays,
      containsInstant: instantMs >= startMs && instantMs < endMs,
    });
  }

  return days;
}

/* -------------------------------------------------------------------------- */
/* Default rules accessors                                                     */
/* -------------------------------------------------------------------------- */

export function getRules() {
  return DEFAULT_RULES;
}

export const PRICING_META = Object.freeze({
  pricing: {
    version: PRICING_DATASET.version,
    verifiedAt: PRICING_DATASET.verifiedAt,
    effectiveAt: PRICING_DATASET.effectiveAt,
    sourceUrl: PRICING_DATASET.sourceUrl,
    sourceSnapshot: PRICING_DATASET.sourceSnapshot,
    sourceSha256: PRICING_DATASET.sourceSha256,
    quote: PRICING_DATASET.quote,
    boundaryConvention: PRICING_DATASET.schedule.boundaryConvention,
    assumption: PRICING_DATASET.multiplierPresentation.assumption,
  },
  holidays: {
    version: HOLIDAY_DATASET.version,
    verifiedAt: HOLIDAY_DATASET.verifiedAt,
    verifiedThrough: HOLIDAY_DATASET.verifiedThrough,
    unverifiedFrom: HOLIDAY_DATASET.unverifiedFrom,
    calendarTimeZone: HOLIDAY_DATASET.calendarTimeZone,
    coverageNote: HOLIDAY_DATASET.coverageNote,
    holidayDateCount: HOLIDAY_DATES.length,
    makeupWorkingDaysBilling: HOLIDAY_DATASET.interpretation.makeupWorkingDaysBilling,
    sources: HOLIDAY_DATASET.snapshots,
  },
});
