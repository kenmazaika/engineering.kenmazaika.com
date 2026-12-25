/**
 * DeepSeek pricing-window adapter for the AI Harness Cost Calculator.
 *
 * This is the ONLY module in the calculator that imports `deepseek-pricing.js`
 * (PRODUCT-SPEC §6.10.7). It turns a DeepSeek peak/off-peak window — an explicit
 * `[start, duration)` run, a uniform week, or a local weekday+time schedule —
 * into the peak share `q` the cost engine multiplies onto DeepSeek off-peak
 * rows: effective multiplier = 1 + q.
 *
 * Single source of truth for the rules: `deepseek-pricing-data.js`
 *   - peak windows: Mon-Fri 01:00-04:00 and 06:00-10:00 UTC
 *   - Chinese public holidays 2026-2027 (verified through 2027-12-31)
 * Nothing about the schedule or the holiday calendar is re-typed here.
 *
 * Pure and deterministic: every entry point takes explicit instants in UTC
 * epoch milliseconds; this module never reads a clock.
 */

import {
  getCoverage,
  getRules,
  getStatus,
  zonedFields,
  dateKeyInZone,
  localDayRange,
  weekdayOfDateKey,
  addDaysToDateKey,
  PRICING_META,
  MS_HOUR,
  MS_MINUTE,
} from './deepseek-pricing.js';

export { PRICING_META };

const DEFAULT_RULES = getRules();

/**
 * Peak share of a representative full week: weekday count × peak-window minutes
 * ÷ (7 × 24 × 60). Computed from the pricing rules (35 / 168 = 0.208333…),
 * holiday-free because it describes a generic week, matching the reference
 * engine's `uniform_week` assumption.
 */
export function uniformWeekPeakShare(rules = DEFAULT_RULES) {
  const peakMinutesPerDay = rules.windows.reduce(
    (sum, window) => sum + (window.endMinute - window.startMinute),
    0,
  );
  const peakDays = rules.peakWeekdays.size;
  return (peakDays * peakMinutesPerDay) / (7 * 24 * 60);
}

function parseStartMs(startUtc, startMs) {
  if (Number.isFinite(startMs)) return startMs;
  if (typeof startUtc === 'number' && Number.isFinite(startUtc)) return startUtc;
  if (typeof startUtc === 'string' && startUtc.length > 0) {
    const ms = Date.parse(startUtc);
    if (Number.isFinite(ms)) return ms;
  }
  throw new RangeError('schedule start must be an ISO-8601 UTC instant or epoch milliseconds');
}

/**
 * Full peak/off-peak coverage for an explicit run.
 * `q` is the fraction of the run inside peak windows (holiday-aware).
 */
export function scheduleCoverage({ startUtc, startMs, durationH } = {}, rules = DEFAULT_RULES) {
  const hours = Number(durationH);
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new RangeError('schedule duration must be a positive number of hours');
  }
  const start = parseStartMs(startUtc, startMs);
  const end = start + Math.round(hours * MS_HOUR);
  const coverage = getCoverage(start, end, { rules });
  return {
    startMs: start,
    endMs: end,
    durationH: hours,
    q: coverage.totalMs === 0 ? 0 : coverage.peakMs / coverage.totalMs,
    peakMs: coverage.peakMs,
    offPeakMs: coverage.offPeakMs,
    peakHours: coverage.peakMs / MS_HOUR,
    offPeakHours: coverage.offPeakMs / MS_HOUR,
    totalHours: coverage.totalMs / MS_HOUR,
    uniform: coverage.uniform,
    byCategory: coverage.byCategory,
    multiplier: coverage.multiplier,
    holidayDates: coverage.holidayDates,
    holidayPeakSavedMs: coverage.holidayPeakSavedMs,
    unverifiedHolidayPeriod: coverage.unverifiedHolidayPeriod,
    unverifiedFrom: coverage.unverifiedFrom,
    verifiedThrough: rules.verifiedThrough,
    pricingVersion: coverage.pricingVersion,
    pricingVerifiedAt: coverage.pricingVerifiedAt,
  };
}

/** Peak share `q` for an explicit run. */
export function schedulePeakShare(input, rules = DEFAULT_RULES) {
  return scheduleCoverage(input, rules).q;
}

/**
 * Peak share for the engine's `peak` config object.
 *   off_peak      → 0
 *   uniform_week  → 35/168 (generic week)
 *   schedule      → holiday-aware share from `deepseek-pricing.js`
 *   fraction      → explicit, caller-supplied share
 */
export function peakShareForConfig(peak, rules = DEFAULT_RULES) {
  if (!peak) return { q: 0, basis: 'default off_peak', mode: 'off_peak', coverage: null };
  const mode = peak.mode ?? 'off_peak';

  if (mode === 'off_peak') {
    return { q: 0, basis: 'off-peak (no peak hours)', mode, coverage: null };
  }
  if (mode === 'uniform_week') {
    const q = uniformWeekPeakShare(rules);
    const peakHours = Math.round(q * 168 * 100) / 100;
    return {
      q,
      basis: `uniform tokens across the week (${peakHours}/168 peak hours)`,
      mode,
      coverage: null,
    };
  }
  if (mode === 'schedule') {
    const coverage = scheduleCoverage(
      { startUtc: peak.start_utc, startMs: peak.start_ms, durationH: peak.duration_h },
      rules,
    );
    return {
      q: coverage.q,
      basis: `schedule ${peak.start_utc ?? new Date(coverage.startMs).toISOString()} +${peak.duration_h}h -> ${Number((coverage.q * 100).toFixed(1))}% peak`,
      mode,
      coverage,
    };
  }
  if (mode === 'fraction') {
    const q = Number(peak.fraction);
    if (!Number.isFinite(q) || q < 0 || q > 1) {
      throw new RangeError('peak fraction must be between 0 and 1');
    }
    return { q, basis: 'explicit peak share', mode, coverage: null };
  }
  throw new RangeError(`unknown peak mode: ${mode}`);
}

/**
 * Resolve a local weekday + wall-clock time in an IANA time zone to the next
 * occurrence at or after `referenceMs`, then measure the peak share of the run.
 * The caller supplies `referenceMs`; this module never reads a clock.
 *
 * `weekday` follows JS Date#getUTCDay: 0 = Sunday … 6 = Saturday.
 * A local time skipped by a DST spring-forward resolves to the day's first
 * valid instant (never crashes, never invents a time).
 */
export function scheduleFrom(
  { weekday, time, timeZone = 'UTC', referenceMs, durationHours = 24 } = {},
  rules = DEFAULT_RULES,
) {
  const wd = Number(weekday);
  if (!Number.isInteger(wd) || wd < 0 || wd > 6) {
    throw new RangeError('weekday must be an integer 0 (Sunday) to 6 (Saturday)');
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? ''));
  if (!match) throw new RangeError('time must be HH:MM');
  const targetMinutes = Number(match[1]) * 60 + Number(match[2]);
  if (Number(match[1]) > 23 || Number(match[2]) > 59) {
    throw new RangeError('time must be a valid wall-clock HH:MM');
  }
  if (!Number.isFinite(referenceMs)) {
    throw new RangeError('referenceMs is required (the engine never reads a clock)');
  }

  let dayKey = dateKeyInZone(referenceMs, timeZone);
  for (let attempt = 0; attempt < 14; attempt += 1) {
    if (weekdayOfDateKey(dayKey) === wd) {
      const range = localDayRange(dayKey, timeZone);
      const startFields = zonedFields(range.startMs, timeZone);
      const startMinutes = startFields.hour * 60 + startFields.minute;
      let candidate = range.startMs + (targetMinutes - startMinutes) * MS_MINUTE;
      // Correct for a zone-offset change between local midnight and the target.
      for (let step = 0; step < 3; step += 1) {
        const fields = zonedFields(candidate, timeZone);
        const diff = targetMinutes - (fields.hour * 60 + fields.minute);
        if (diff === 0) break;
        candidate += diff * MS_MINUTE;
      }
      if (candidate < range.startMs || candidate >= range.endMs) {
        // Target time skipped by a DST jump: use the first instant of the day.
        candidate = range.startMs;
      }
      if (candidate >= referenceMs) {
        const coverage = scheduleCoverage({ startMs: candidate, durationH: durationHours }, rules);
        return {
          startMs: candidate,
          startUtc: new Date(candidate).toISOString(),
          weekday: wd,
          time,
          timeZone,
          durationH: Number(durationHours),
          q: coverage.q,
          peakHours: coverage.peakHours,
          offPeakHours: coverage.offPeakHours,
          coverage,
          basis: `next ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][wd]} ${time} ${timeZone} from referenceMs`,
        };
      }
    }
    dayKey = addDaysToDateKey(dayKey, 1);
  }
  throw new RangeError('could not resolve the requested local weekday/time within 14 days');
}

/** Current pricing status (for an optional "right now" line; UI passes its clock). */
export function currentStatus(instantMs, timeZone = 'UTC', rules = DEFAULT_RULES) {
  const status = getStatus(instantMs, rules);
  return {
    instantMs,
    timeZone,
    regime: status.regime,
    reason: status.reason,
    window: status.window,
    holiday: status.holiday,
    nextTransition: status.nextTransition,
  };
}

/** Provenance for the method page (no duplicated numbers). */
export function deepSeekMeta() {
  return {
    pricing: PRICING_META.pricing,
    holidays: PRICING_META.holidays,
    uniformWeekPeakShare: uniformWeekPeakShare(),
  };
}
