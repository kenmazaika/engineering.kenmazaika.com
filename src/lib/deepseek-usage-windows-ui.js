/**
 * Presentation helpers for the DeepSeek Usage Windows page.
 *
 * Shared by the Astro server render and the browser bundle so the static HTML
 * and the live re-render stay byte-identical for the same inputs. Pure string
 * builders only: no DOM, no clock, no storage.
 */

import {
  MS_HOUR,
  MS_MINUTE,
  PRICING_META,
  dateKeyInZone,
  formatInstant,
  zoneOffsetMs,
  zonedFields,
} from './deepseek-pricing.js';
import { PRICING_DATASET } from './deepseek-pricing-data.js';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Curated IANA zones for the compact selector. The browser-detected zone is
 * inserted at runtime when it is not already here.
 */
export const ZONE_CHOICES = [
  'UTC',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

const formatterCache = new Map();

function formatter(timeZone, options) {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  let instance = formatterCache.get(key);
  if (!instance) {
    instance = new Intl.DateTimeFormat('en-US', { timeZone, ...options });
    formatterCache.set(key, instance);
  }
  return instance;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/'/g, '&#39;');
}

function cityName(timeZone) {
  if (timeZone === 'UTC') return 'UTC';
  const tail = timeZone.split('/').pop() ?? timeZone;
  return tail.replace(/_/g, ' ');
}

/** "UTC−8", "UTC+5:30", "UTC" (typographic minus sign). */
export function offsetLabel(offsetMs) {
  const totalMinutes = Math.round(offsetMs / MS_MINUTE);
  if (totalMinutes === 0) return 'UTC';
  const sign = totalMinutes < 0 ? '\u2212' : '+';
  const absolute = Math.abs(totalMinutes);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/** "PST", "CEST", "GMT+8", … at the given instant. */
export function zoneAbbreviation(instantMs, timeZone) {
  const parts = formatter(timeZone, { timeZoneName: 'short' }).formatToParts(
    new Date(instantMs),
  );
  return parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
}

/** "PST", "CEST", "UTC+8", … at the given instant (offset instead of GMT+n). */
export function zoneSuffix(instantMs, timeZone) {
  const abbreviation = zoneAbbreviation(instantMs, timeZone);
  if (!abbreviation || /^GMT/.test(abbreviation)) {
    return offsetLabel(zoneOffsetMs(instantMs, timeZone));
  }
  return abbreviation;
}

/** Compact label: "Los Angeles (PST, UTC−8)" / "Shanghai (UTC+8)" / "UTC". */
export function zoneLabel(instantMs, timeZone) {
  const offset = offsetLabel(zoneOffsetMs(instantMs, timeZone));
  if (timeZone === 'UTC') return 'UTC';
  const abbreviation = zoneAbbreviation(instantMs, timeZone);
  const city = cityName(timeZone);
  if (!abbreviation || /^GMT/.test(abbreviation)) {
    return `${city} (${offset})`;
  }
  return abbreviation === offset
    ? `${city} (${offset})`
    : `${city} (${abbreviation}, ${offset})`;
}

/** "4:30 PM" — hour only when the minute is zero ("5 PM"). */
export function formatClock(instantMs, timeZone, { compact = true } = {}) {
  const minute = zonedFields(instantMs, timeZone).minute;
  return formatInstant(instantMs, {
    timeZone,
    hour: 'numeric',
    minute: compact && minute === 0 ? undefined : '2-digit',
  });
}

/** "Sun 5 PM PST", "Sun 5:30 PM PST". */
export function formatWeekdayClock(instantMs, timeZone) {
  const weekday = formatInstant(instantMs, { timeZone, weekday: 'short' });
  const suffix = zoneSuffix(instantMs, timeZone);
  return `${weekday} ${formatClock(instantMs, timeZone)}${suffix ? ` ${suffix}` : ''}`;
}

/** "Friday, December 11 · 4:30 PM PST". */
export function statusClockText(instantMs, timeZone) {
  const date = formatInstant(instantMs, {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const suffix = zoneSuffix(instantMs, timeZone);
  return `${date} · ${formatClock(instantMs, timeZone)}${suffix ? ` ${suffix}` : ''}`;
}

export function formatRatioShort(ratio) {
  if (!Number.isFinite(ratio)) return '';
  const rounded = Math.round(ratio * 100) / 100;
  return `${rounded}×`;
}

/** "Off-peak pricing · 1×" / "Surge pricing · 2×". */
export function statusRegimeText(status, peakRatio) {
  if (status.regime === 'peak') {
    return `Surge pricing · ${formatRatioShort(peakRatio)}`;
  }
  return 'Off-peak pricing · 1×';
}

/** "48h 30m" — total hours, never days. */
export function formatCountdown(ms) {
  const totalMinutes = Math.max(0, Math.floor(ms / MS_MINUTE));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

export function statusCountdownText(status) {
  if (!status.nextTransition) return 'No pricing changes in the next year.';
  const nextLabel =
    status.nextTransition.regime === 'peak' ? 'surge pricing' : 'off-peak pricing';
  return `${formatCountdown(status.msUntilTransition)} until ${nextLabel}`;
}

/** "Next surge: Sunday at 5 PM PST" / "Off-peak resumes: Monday at 4 AM PST". */
export function statusNextText(status, timeZone) {
  const next = status.nextTransition;
  if (!next) return 'Pricing schedule stable for the next year.';
  const label = next.regime === 'peak' ? 'Next surge' : 'Off-peak resumes';
  const when = `${formatInstant(next.atMs, { timeZone, weekday: 'long' })} at ${formatClock(next.atMs, timeZone)}`;
  const suffix = zoneSuffix(next.atMs, timeZone);
  return `${label}: ${when}${suffix ? ` ${suffix}` : ''}`;
}

/** "17h", "7h 30m", "45m". */
export function formatDuration(ms) {
  const totalMinutes = Math.max(0, Math.round(ms / MS_MINUTE));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/** "12 hours", "0 hours", "1 hour", "1 hour 30 minutes". */
export function formatHoursWords(ms) {
  const totalMinutes = Math.max(0, Math.round(ms / MS_MINUTE));
  if (totalMinutes === 0) return '0 hours';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hourPart = hours
    ? `${hours} hour${hours === 1 ? '' : 's'}`
    : '';
  const minutePart = minutes
    ? `${minutes} minute${minutes === 1 ? '' : 's'}`
    : '';
  return [hourPart, minutePart].filter(Boolean).join(' ');
}

function monthDay(instantMs, timeZone) {
  const key = dateKeyInZone(instantMs, timeZone);
  return `${MONTH_SHORT[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}`;
}

/** "Saturday at 4:30 AM PST"; adds the date for multi-day windows. */
export function finishText(endMs, durationMs, timeZone) {
  const weekday = formatInstant(endMs, { timeZone, weekday: 'long' });
  const datePart = durationMs > 48 * MS_HOUR ? `, ${monthDay(endMs, timeZone)}` : '';
  const suffix = zoneSuffix(endMs, timeZone);
  return `${weekday}${datePart} at ${formatClock(endMs, timeZone)}${suffix ? ` ${suffix}` : ''}`;
}

function peakSegments(day) {
  return day.segments.filter((segment) => segment.regime === 'peak');
}

/** "Surge: 1–4 AM and 6–10 AM." (local clocks, compact when on the hour). */
export function peakWindowText(day, timeZone) {
  const segments = peakSegments(day);
  if (segments.length === 0) return 'Off-peak all day.';
  const ranges = segments.map(
    (segment) =>
      `${formatClock(segment.startMs, timeZone)}–${formatClock(segment.endMs, timeZone)}`,
  );
  return `Surge ${ranges.length === 1 ? '' : 'from '}${ranges.join(' and ')}.`;
}

function holidayNames(day) {
  // A local calendar day can overlap two holiday dates of the same holiday
  // period, which would otherwise repeat the name; dedupe for the copy.
  return [...new Set(day.holidays.map((holiday) => holiday.name))];
}

export function holidayTitle(day) {
  const names = holidayNames(day);
  return names.length
    ? `Billed off-peak for DeepSeek holiday: ${names.join(', ')}`
    : '';
}

function dayAriaLabel(day, timeZone) {
  const key = day.dayKey;
  const label = `${WEEKDAY_LONG[day.weekday]}, ${MONTH_SHORT[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}`;
  const pieces = [`${label}.`];
  if (day.peakMs === 0) {
    pieces.push('Off-peak all day.');
  } else {
    pieces.push(
      `${formatDuration(day.peakMs)} of surge pricing, ${formatDuration(day.offPeakMs)} off-peak.`,
    );
    pieces.push(peakWindowText(day, timeZone));
  }
  if (day.holidays.length) {
    pieces.push(`DeepSeek holiday: ${holidayNames(day).join(', ')}; billed off-peak.`);
  }
  return pieces.join(' ');
}

/** Percentage of a wall-clock day elapsed at `instantMs` (ignores DST length). */
export function markerPercent(instantMs, timeZone) {
  const fields = zonedFields(instantMs, timeZone);
  const seconds =
    fields.hour * 3600 + fields.minute * 60 + Math.min(fields.second, 59);
  return (seconds / 86400) * 100;
}

function percentWithinDay(day, instantMs) {
  return ((instantMs - day.startMs) / day.durationMs) * 100;
}

/** The seven chart rows. Colors are decoration; the aria-label carries the data. */
export function chartHTML(days, nowMs, planStartMs, planEndMs, timeZone) {
  const marker = markerPercent(nowMs, timeZone).toFixed(3);
  return days
    .map((day, index) => {
      const segments = day.segments
        .map((segment) => {
          const left = percentWithinDay(day, segment.startMs);
          const width =
            ((segment.endMs - segment.startMs) / day.durationMs) * 100;
          const regime = segment.regime === 'peak' ? 'is-peak' : 'is-off';
          return `<span class="dw-seg ${regime}" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%"></span>`;
        })
        .join('');

      const overlapStart = Math.max(day.startMs, planStartMs);
      const overlapEnd = Math.min(day.endMs, planEndMs);
      let plan = '';
      if (overlapEnd > overlapStart) {
        const left = percentWithinDay(day, overlapStart);
        const width = ((overlapEnd - overlapStart) / day.durationMs) * 100;
        plan = `<span class="dw-plan" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%"></span>`;
      }

      const isToday = day.containsInstant;
      const holiday = day.holidays.length > 0;
      const dot = holiday
        ? `<span class="dw-holiday-dot" title="${escapeAttr(holidayTitle(day))}" aria-hidden="true"></span>`
        : '';
      return `<div class="dw-row${isToday ? ' is-today' : ''}" data-day-index="${index}" role="img" aria-label="${escapeAttr(dayAriaLabel(day, timeZone))}">
        <div class="dw-day" aria-hidden="true"><span class="dw-dow">${WEEKDAY_SHORT[day.weekday]}${dot}</span><span class="dw-date">${Number(day.dayKey.slice(8, 10))}</span></div>
        <div class="dw-track">
          <div class="dw-rail" aria-hidden="true">${segments}</div>
          ${plan}
          ${isToday ? `<span class="dw-now is-today" aria-hidden="true" style="left:${marker}%"></span>` : ''}
        </div>
      </div>`;
    })
    .join('');
}

/** Visible, readable equivalents of the chart rows. */
export function detailsHTML(days, timeZone) {
  return days
    .map((day) => {
      const label = `${WEEKDAY_SHORT[day.weekday]} ${Number(day.dayKey.slice(8, 10))}`;
      const holiday = day.holidays.length
        ? ` DeepSeek holiday: ${holidayNames(day).join(', ')}.`
        : '';
      const pricing =
        day.peakMs === 0
          ? 'Off-peak all day.'
          : `${formatDuration(day.offPeakMs)} off-peak, ${formatDuration(day.peakMs)} surge. ${peakWindowText(day, timeZone)}`;
      return `<li><strong>${label}</strong> — ${pricing}${holiday}</li>`;
    })
    .join('');
}

/** Visible unobtrusive holiday note; empty string when no holiday is visible. */
export function holidayNoteHTML(days) {
  const entries = [];
  for (const day of days) {
    for (const holiday of day.holidays) {
      const label = `${WEEKDAY_SHORT[day.weekday]} ${Number(day.dayKey.slice(8, 10))}`;
      entries.push(`${label} (${holiday.name})`);
    }
  }
  if (entries.length === 0) return '';
  const unique = [...new Set(entries)];
  return `Billed off-peak for a DeepSeek holiday: ${unique.join('; ')}.`;
}

export function zoneSelectOptionsHTML(instantMs, detectedZone, selectedPreference) {
  const zones = [...ZONE_CHOICES];
  if (!zones.includes(detectedZone)) {
    const utcIndex = zones.indexOf('UTC');
    zones.splice(utcIndex + 1, 0, detectedZone);
  }
  const options = [
    `<option value="auto"${selectedPreference === 'auto' ? ' selected' : ''}>Auto — ${escapeHtml(zoneLabel(instantMs, detectedZone))}</option>`,
    ...zones.map((zone) => {
      const selected = selectedPreference === zone ? ' selected' : '';
      return `<option value="${escapeAttr(zone)}"${selected}>${escapeHtml(zoneLabel(instantMs, zone))}</option>`;
    }),
  ];
  return options.join('');
}

/** "1.00×"; a range when token categories disagree (never a false single value). */
export function formatMultiplier(coverage) {
  if (coverage.uniform && Number.isFinite(coverage.multiplier)) {
    return `${coverage.multiplier.toFixed(2)}×`;
  }
  const values = Object.values(coverage.byCategory ?? {});
  if (!values.length) return '—';
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (Math.abs(max - min) < 0.005) return `${min.toFixed(2)}×`;
  return `${min.toFixed(2)}–${max.toFixed(2)}×`;
}

export function resultsHTML(
  coverage,
  { timeZone, days = [], startMs, endMs, recommendation = '' },
) {
  const percent = Math.round(coverage.offPeakShare * 100);
  const lastDay = days.length ? days[days.length - 1] : null;
  const clipped = Boolean(lastDay && endMs > lastDay.endMs);
  const notes = [];

  if (coverage.holidayDates?.length) {
    const names = [...new Set(coverage.holidayDates.map((holiday) => holiday.name))];
    notes.push(
      `DeepSeek holiday pricing removes ${formatDuration(coverage.holidayPeakSavedMs)} of surge from this window (${names.join(', ')}).`,
    );
  }
  if (coverage.unverifiedHolidayPeriod) {
    notes.push(
      `Holiday data is verified through ${PRICING_META.holidays.verifiedThrough}. This window extends past that, so later dates use the normal weekday schedule.`,
    );
  }
  notes.push(
    'Assumes token use is spread evenly across the window; it is not a token-cost guarantee.',
  );

  const nonUniform = !coverage.uniform
    ? '<p class="dw-note">The multiplier varies by token type; the figure above is the range across cached input, input, and output rates.</p>'
    : '';

  return `<div class="dw-stats">
      <div class="dw-stat"><span class="dw-stat-value">${percent}%</span><span class="dw-stat-label">Off-peak coverage</span></div>
      <div class="dw-stat"><span class="dw-stat-value">${formatMultiplier(coverage)}</span><span class="dw-stat-label">Estimated cost multiplier</span></div>
    </div>
    <p class="dw-breakdown">${formatHoursWords(coverage.offPeakMs)} off-peak · ${formatHoursWords(coverage.peakMs)} surge</p>
    <p class="dw-finish">Finishes ${finishText(endMs, endMs - startMs, timeZone)}</p>
    ${nonUniform}
    ${clipped ? '<p class="dw-note dw-note-clipped">This run extends past the seven-day chart. The figures above cover the entire window, including the clipped days.</p>' : ''}
    ${notes.map((note) => `<p class="dw-note">${note}</p>`).join('')}
    ${recommendation ? `<p class="dw-recommendation"><strong>A better window:</strong> ${escapeHtml(recommendation)}</p>` : ''}`;
}

const OFFSET_WORDS = {
  1: 'an hour',
  2: 'two hours',
  3: 'three hours',
  4: 'four hours',
  5: 'five hours',
  6: 'six hours',
  8: 'eight hours',
  12: 'twelve hours',
  24: 'a day',
  48: 'two days',
};

export function describeOffset(hours) {
  return OFFSET_WORDS[hours] ?? `${hours} hours`;
}

/* -------------------------------------------------------------------------- */
/* Static reference content (crawlable, built from PRICING_DATASET)            */
/* -------------------------------------------------------------------------- */

const MODEL_ORDER = ['deepseek-flash', 'deepseek-v4-pro'];
const TOKEN_CATEGORY_LABELS = [
  { key: 'cache_hit_input', label: 'Input — cache hit' },
  { key: 'cache_miss_input', label: 'Input — cache miss' },
  { key: 'output', label: 'Output' },
];

/**
 * USD rate per 1M tokens as DeepSeek publishes it: three decimals below a
 * cent ($0.003), two decimals otherwise ($0.30, $0.60, $1.98).
 */
export function formatUsdRate(rate) {
  const decimals = rate < 0.1 ? 3 : 2;
  return `$${rate.toFixed(decimals)}`;
}

/** Dollar amount rounded to cents, always two decimals: $0.95, $44.70. */
export function formatUsdAmount(amount) {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return `$${rounded.toFixed(2)}`;
}

/** All 12 published rates, formatted, in a fixed model/token order. */
export function pricingTableRows(dataset = PRICING_DATASET) {
  const rows = [];
  for (const modelKey of MODEL_ORDER) {
    const rates = dataset.models[modelKey].ratesUsdPer1mTokens;
    for (const category of TOKEN_CATEGORY_LABELS) {
      rows.push({
        model: modelKey,
        tokenType: category.label,
        offPeak: formatUsdRate(rates[category.key].offPeak),
        peak: formatUsdRate(rates[category.key].peak),
      });
    }
  }
  return rows;
}

export function pricingTableHTML(dataset = PRICING_DATASET) {
  const rows = pricingTableRows(dataset)
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.model)}</td><td>${escapeHtml(row.tokenType)}</td><td>${row.offPeak}</td><td>${row.peak}</td></tr>`,
    )
    .join('\n');
  return `<div class="dw-table-wrap">
  <table class="dw-table">
    <caption class="dw-sr">DeepSeek direct API list rates in USD per 1 million tokens</caption>
    <thead><tr><th scope="col">Model</th><th scope="col">Token type</th><th scope="col">Off-peak</th><th scope="col">Peak</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</div>`;
}

/**
 * Illustrative agent workloads. Token counts and cache-hit shares are the
 * assumptions; every dollar figure is computed from PRICING_DATASET.
 */
export const WORKLOAD_EXAMPLES = Object.freeze([
  {
    label: 'One long run',
    tokens: '20M input at 90% cache hits, 1M output',
    faqTokens: '20M input tokens at 90% cache hits and 1M output tokens',
    inputTokens: 20_000_000,
    cacheHitShare: 0.9,
    outputTokens: 1_000_000,
  },
  {
    label: 'A full day of agent work',
    tokens: '100M input at 95% cache hits, 2M output',
    faqTokens: '100M input tokens at 95% cache hits and 2M output tokens',
    inputTokens: 100_000_000,
    cacheHitShare: 0.95,
    outputTokens: 2_000_000,
  },
  {
    label: 'A month of agent work',
    tokens: '2B input at 95% cache hits, 40M output',
    faqTokens: '2B input tokens at 95% cache hits and 40M output tokens',
    inputTokens: 2_000_000_000,
    cacheHitShare: 0.95,
    outputTokens: 40_000_000,
  },
]);

/** Dollar cost of a workload at one price regime ('offPeak' or 'peak'). */
export function workloadCostUsd(
  workload,
  regime = 'offPeak',
  modelKey = PRICING_DATASET.defaultModel,
  dataset = PRICING_DATASET,
) {
  const rates = dataset.models[modelKey].ratesUsdPer1mTokens;
  const hitRate = rates.cache_hit_input[regime];
  const missRate = rates.cache_miss_input[regime];
  const outputRate = rates.output[regime];
  const inputCost =
    (workload.inputTokens / 1_000_000) *
    (workload.cacheHitShare * hitRate + (1 - workload.cacheHitShare) * missRate);
  const outputCost = (workload.outputTokens / 1_000_000) * outputRate;
  return inputCost + outputCost;
}

export function workloadRows(dataset = PRICING_DATASET) {
  return WORKLOAD_EXAMPLES.map((workload) => ({
    label: workload.label,
    tokens: workload.tokens,
    offPeak: formatUsdAmount(workloadCostUsd(workload, 'offPeak', dataset.defaultModel, dataset)),
    peak: formatUsdAmount(workloadCostUsd(workload, 'peak', dataset.defaultModel, dataset)),
  }));
}

export function workloadsTableHTML(dataset = PRICING_DATASET) {
  const rows = workloadRows(dataset)
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.label)}</td><td>${escapeHtml(row.tokens)}</td><td>${row.offPeak}</td><td>${row.peak}</td></tr>`,
    )
    .join('\n');
  return `<div class="dw-table-wrap">
  <table class="dw-table">
    <caption class="dw-sr">Illustrative DeepSeek Flash workload costs in US dollars, all off-peak versus all peak</caption>
    <thead><tr><th scope="col">Workload</th><th scope="col">Tokens</th><th scope="col">All off-peak</th><th scope="col">All peak</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</div>`;
}

/** The monthly example at 50% cache hits instead of 95%, all off-peak. */
export function monthlyHalfCacheHitCostText(dataset = PRICING_DATASET) {
  const monthly = WORKLOAD_EXAMPLES[WORKLOAD_EXAMPLES.length - 1];
  return formatUsdAmount(
    workloadCostUsd({ ...monthly, cacheHitShare: 0.5 }, 'offPeak', dataset.defaultModel, dataset),
  );
}

/**
 * Reference dates for the time-zone table: a Monday in December (standard
 * time in the northern hemisphere) and a Monday in July (daylight time).
 */
export const TIMEZONE_TABLE_REFERENCE_DATES = Object.freeze({
  december: '2026-12-14',
  july: '2026-07-13',
});

export const TIMEZONE_TABLE_ROWS = Object.freeze([
  { timeZone: 'America/Los_Angeles', label: 'Los Angeles (PST / PDT)' },
  { timeZone: 'America/New_York', label: 'New York (EST / EDT)' },
  { timeZone: 'Europe/London', label: 'London (GMT / BST)' },
  { timeZone: 'Europe/Berlin', label: 'Berlin (CET / CEST)' },
  { timeZone: 'Asia/Kolkata', label: 'Kolkata (IST)' },
  { timeZone: 'Asia/Shanghai', label: 'Shanghai (CST)' },
  { timeZone: 'Australia/Sydney', label: 'Sydney (AEDT / AEST)' },
]);

/**
 * The two UTC peak windows of one UTC date, expressed as local clock ranges:
 * "5 PM–8 PM and 10 PM–2 AM". Schedule windows come from PRICING_DATASET.
 */
export function localPeakWindowsText(utcDateKey, timeZone, dataset = PRICING_DATASET) {
  return dataset.schedule.peakWindows
    .map((window) => {
      const startMs = Date.parse(`${utcDateKey}T${window.start}:00Z`);
      const endMs = Date.parse(`${utcDateKey}T${window.end}:00Z`);
      return `${formatClock(startMs, timeZone)}–${formatClock(endMs, timeZone)}`;
    })
    .join(' and ');
}

export function timezoneTableRows(dataset = PRICING_DATASET) {
  const { december, july } = TIMEZONE_TABLE_REFERENCE_DATES;
  return TIMEZONE_TABLE_ROWS.map((row) => {
    const dec = localPeakWindowsText(december, row.timeZone, dataset);
    const jul = localPeakWindowsText(july, row.timeZone, dataset);
    return {
      label: row.label,
      december: dec,
      july: jul === dec ? 'same' : jul,
    };
  });
}

export function timezoneTableHTML(dataset = PRICING_DATASET) {
  const rows = timezoneTableRows(dataset)
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.label)}</td><td>${escapeHtml(row.december)}</td><td>${escapeHtml(row.july)}</td></tr>`,
    )
    .join('\n');
  return `<div class="dw-table-wrap">
  <table class="dw-table">
    <caption class="dw-sr">DeepSeek peak hours in local time, December and July</caption>
    <thead><tr><th scope="col">Time zone</th><th scope="col">December</th><th scope="col">July</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</div>`;
}

/** Peak windows joined for prose: "01:00–04:00 and 06:00–10:00". */
export function scheduleWindowsText(dataset = PRICING_DATASET) {
  return dataset.schedule.peakWindows
    .map((window) => `${window.start}–${window.end}`)
    .join(' and ');
}

/** Cache-hit to cache-miss ratio on the default model, as a whole number. */
export function cacheMissToHitRatio(dataset = PRICING_DATASET) {
  const rates = dataset.models[dataset.defaultModel].ratesUsdPer1mTokens;
  return Math.round(rates.cache_miss_input.offPeak / rates.cache_hit_input.offPeak);
}

/**
 * The four visible FAQ entries. The same strings feed the FAQPage JSON-LD, so
 * the schema answer always equals the text on the page.
 */
export function faqEntries(dataset = PRICING_DATASET) {
  const modelKey = dataset.defaultModel;
  const rates = dataset.models[modelKey].ratesUsdPer1mTokens;
  const ratio = cacheMissToHitRatio(dataset);
  const monthly = WORKLOAD_EXAMPLES[WORKLOAD_EXAMPLES.length - 1];
  const quoteTailStart = dataset.quote.indexOf('All other hours');
  const quoteTail =
    quoteTailStart >= 0
      ? dataset.quote.slice(quoteTailStart).replace(/\.$/, '')
      : 'all other hours are off-peak, including weekends and Chinese public holidays in full';
  const lowerTail = quoteTail.charAt(0).toLowerCase() + quoteTail.slice(1);

  return [
    {
      question: "What are DeepSeek's peak and off-peak hours?",
      answer: `Peak is ${scheduleWindowsText(dataset)} UTC, Monday through Friday, excluding Chinese public holidays. All other hours — including weekends and Chinese public holidays in full — are off-peak. Off-peak prices are half of peak prices.`,
    },
    {
      question: 'Do weekends and Chinese public holidays really bill off-peak the whole day?',
      answer: `Yes. DeepSeek's pricing page says "${lowerTail}." Officially shifted working weekends still bill off-peak.`,
    },
    {
      question: 'How much does a cache hit save on DeepSeek?',
      answer: `On ${modelKey} a cache-hit input token costs ${formatUsdRate(rates.cache_hit_input.offPeak)} per million off-peak versus ${formatUsdRate(rates.cache_miss_input.offPeak)} for a cache miss — ${ratio} times cheaper. Output tokens are billed separately at ${formatUsdRate(rates.output.offPeak)} per million off-peak.`,
    },
    {
      question: 'How much does a month of agent work cost on DeepSeek?',
      answer: `With heavy context reuse, low single-digit dollars a day and tens of dollars a month, depending on volume. One month of ${monthly.faqTokens} is about ${formatUsdAmount(workloadCostUsd(monthly, 'offPeak', modelKey, dataset))} all off-peak, ${formatUsdAmount(workloadCostUsd(monthly, 'peak', modelKey, dataset))} all peak. See the examples above for the assumptions.`,
    },
  ];
}

/** Visible FAQ markup; question/answer text is plain HTML-escaped text. */
export function faqHTML(dataset = PRICING_DATASET) {
  return faqEntries(dataset)
    .map(
      (entry) =>
        `<h3>${escapeHtml(entry.question)}</h3>\n<p>${escapeHtml(entry.answer)}</p>`,
    )
    .join('\n');
}
