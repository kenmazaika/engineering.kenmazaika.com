/**
 * Tests for the presentation layer (`deepseek-usage-windows-ui.js`) and the
 * static pricing-reference content. Expected values are derived by hand from
 * the published DeepSeek rates and UTC schedule (verified 2026-12-16 against
 * https://api-docs.deepseek.com/quick_start/pricing.md), never from the
 * helper under test.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
	MS_HOUR,
	MS_MINUTE,
	getCalendar,
	getCoverage,
	getStatus,
} from '../src/lib/deepseek-pricing.js';
import { PRICING_DATASET } from '../src/lib/deepseek-pricing-data.js';
import {
	TIMEZONE_TABLE_ROWS,
	WORKLOAD_EXAMPLES,
	cacheMissToHitRatio,
	chartHTML,
	describeOffset,
	detailsHTML,
	faqEntries,
	faqHTML,
	finishText,
	formatClock,
	formatCountdown,
	formatDuration,
	formatHoursWords,
	formatMultiplier,
	formatRatioShort,
	formatUsdAmount,
	formatUsdRate,
	formatWeekdayClock,
	holidayNoteHTML,
	localPeakWindowsText,
	markerPercent,
	monthlyHalfCacheHitCostText,
	peakWindowText,
	pricingTableHTML,
	pricingTableRows,
	resultsHTML,
	scheduleWindowsText,
	statusClockText,
	statusCountdownText,
	statusNextText,
	statusRegimeText,
	timezoneTableHTML,
	timezoneTableRows,
	workloadCostUsd,
	workloadRows,
	workloadsTableHTML,
	zoneLabel,
	zoneSelectOptionsHTML,
	zoneSuffix,
} from '../src/lib/deepseek-usage-windows-ui.js';

const at = (iso) => Date.parse(iso);

describe('rate formatting', () => {
	it('formats the 12 published rates exactly as DeepSeek publishes them', () => {
		const rows = pricingTableRows();
		assert.equal(rows.length, 6);
		assert.deepEqual(
			rows.map((row) => `${row.model} | ${row.tokenType} | ${row.offPeak} | ${row.peak}`),
			[
				'deepseek-flash | Input — cache hit | $0.003 | $0.006',
				'deepseek-flash | Input — cache miss | $0.15 | $0.30',
				'deepseek-flash | Output | $0.60 | $1.20',
				'deepseek-v4-pro | Input — cache hit | $0.022 | $0.044',
				'deepseek-v4-pro | Input — cache miss | $0.66 | $1.32',
				'deepseek-v4-pro | Output | $1.98 | $3.96',
			],
		);
	});

	it('formatUsdRate keeps three decimals below ten cents and two above', () => {
		assert.equal(formatUsdRate(0.003), '$0.003');
		assert.equal(formatUsdRate(0.044), '$0.044');
		assert.equal(formatUsdRate(0.3), '$0.30');
		assert.equal(formatUsdRate(1.98), '$1.98');
	});

	it('formatUsdAmount rounds to cents', () => {
		assert.equal(formatUsdAmount(0.954), '$0.95');
		assert.equal(formatUsdAmount(1.908), '$1.91');
		assert.equal(formatUsdAmount(2.235), '$2.24');
		assert.equal(formatUsdAmount(44.7), '$44.70');
	});

	it('pricing table markup carries all 12 rates and accessible headers', () => {
		const html = pricingTableHTML();
		for (const rate of [
			'$0.003', '$0.006', '$0.15', '$0.30', '$0.60', '$1.20',
			'$0.022', '$0.044', '$0.66', '$1.32', '$1.98', '$3.96',
		]) {
			assert.ok(html.includes(`<td>${rate}</td>`), `missing rate ${rate}`);
		}
		assert.equal((html.match(/<tr><td>/g) ?? []).length, 6);
		assert.ok(html.includes('<th scope="col">Off-peak</th>'));
		assert.ok(html.includes('<th scope="col">Peak</th>'));
		assert.ok(html.includes('<caption class="dw-sr">'));
	});

	it('no rate literal from the table is typed anywhere but the dataset + tests', () => {
		// The static helpers read PRICING_DATASET; none of them embeds a rate.
		const tableFromDataset = pricingTableHTML(PRICING_DATASET);
		const doubled = JSON.parse(JSON.stringify(PRICING_DATASET));
		doubled.models['deepseek-flash'].ratesUsdPer1mTokens.output.offPeak = 0.75;
		const tableFromChanged = pricingTableHTML(doubled);
		assert.ok(tableFromDataset.includes('$0.60'));
		assert.ok(tableFromChanged.includes('$0.75'));
		assert.equal(tableFromChanged.includes('$0.60'), false);
	});
});

describe('workload cost arithmetic', () => {
	// Hand-computed from the Flash rates: hit $0.003/$0.006, miss $0.15/$0.30,
	// output $0.60/$1.20 (off-peak / peak, USD per 1M tokens).
	it('one long run: 20M input at 90% hits + 1M output = $0.95 off-peak / $1.91 peak', () => {
		const workload = WORKLOAD_EXAMPLES[0];
		// off-peak: 20*(0.9*0.003 + 0.1*0.15) + 1*0.6 = 20*0.0177 + 0.6 = 0.954
		assert.ok(Math.abs(workloadCostUsd(workload, 'offPeak') - 0.954) < 1e-9);
		// peak: 20*(0.9*0.006 + 0.1*0.30) + 1*1.2 = 20*0.0354 + 1.2 = 1.908
		assert.ok(Math.abs(workloadCostUsd(workload, 'peak') - 1.908) < 1e-9);
	});

	it('a full day: 100M input at 95% hits + 2M output = $2.24 off-peak / $4.47 peak', () => {
		const workload = WORKLOAD_EXAMPLES[1];
		assert.ok(Math.abs(workloadCostUsd(workload, 'offPeak') - 2.235) < 1e-9);
		assert.ok(Math.abs(workloadCostUsd(workload, 'peak') - 4.47) < 1e-9);
	});

	it('a month: 2B input at 95% hits + 40M output = $44.70 off-peak / $89.40 peak', () => {
		const workload = WORKLOAD_EXAMPLES[2];
		assert.ok(Math.abs(workloadCostUsd(workload, 'offPeak') - 44.7) < 1e-9);
		assert.ok(Math.abs(workloadCostUsd(workload, 'peak') - 89.4) < 1e-9);
	});

	it('50% cache hits on the monthly example is $177.00 off-peak', () => {
		// 2000*(0.5*0.003 + 0.5*0.15) + 40*0.6 = 2000*0.0765 + 24 = 153 + 24
		assert.equal(monthlyHalfCacheHitCostText(), '$177.00');
	});

	it('workload rows format the table figures', () => {
		assert.deepEqual(
			workloadRows().map((row) => `${row.offPeak} / ${row.peak}`),
			['$0.95 / $1.91', '$2.24 / $4.47', '$44.70 / $89.40'],
		);
		const html = workloadsTableHTML();
		for (const amount of ['$0.95', '$1.91', '$2.24', '$4.47', '$44.70', '$89.40']) {
			assert.ok(html.includes(`<td>${amount}</td>`), `missing ${amount}`);
		}
	});

	it('v4-pro workload costs use the v4-pro rate list', () => {
		const workload = WORKLOAD_EXAMPLES[0];
		// 20*(0.9*0.022 + 0.1*0.66) + 1*1.98 = 20*0.0858 + 1.98 = 3.696
		assert.ok(Math.abs(workloadCostUsd(workload, 'offPeak', 'deepseek-v4-pro') - 3.696) < 1e-9);
	});
});

describe('time zone reference table', () => {
	it('windows come from the dataset schedule, not typed copy', () => {
		assert.equal(scheduleWindowsText(), '01:00–04:00 and 06:00–10:00');
	});

	it('December and July clocks for the seven reference zones', () => {
		// Derived from 01:00–04:00 and 06:00–10:00 UTC on 2026-12-14 (winter in
		// the north) and 2026-07-13 (northern summer / southern winter).
		const rows = timezoneTableRows();
		assert.deepEqual(
			rows.map((row) => `${row.label} | ${row.december} | ${row.july}`),
			[
				'Los Angeles (PST / PDT) | 5 PM–8 PM and 10 PM–2 AM | 6 PM–9 PM and 11 PM–3 AM',
				'New York (EST / EDT) | 8 PM–11 PM and 1 AM–5 AM | 9 PM–12 AM and 2 AM–6 AM',
				'London (GMT / BST) | 1 AM–4 AM and 6 AM–10 AM | 2 AM–5 AM and 7 AM–11 AM',
				'Berlin (CET / CEST) | 2 AM–5 AM and 7 AM–11 AM | 3 AM–6 AM and 8 AM–12 PM',
				'Kolkata (IST) | 6:30 AM–9:30 AM and 11:30 AM–3:30 PM | same',
				'Shanghai (CST) | 9 AM–12 PM and 2 PM–6 PM | same',
				'Sydney (AEDT / AEST) | 12 PM–3 PM and 5 PM–9 PM | 11 AM–2 PM and 4 PM–8 PM',
			],
		);
	});

	it('the table rows match the engine clock formatting for the same instants', () => {
		// Independent cross-check: the table cell for each zone equals what
		// formatClock gives for the four UTC window endpoints of the reference date.
		for (const row of TIMEZONE_TABLE_ROWS) {
			const decStart1 = formatClock(at('2026-12-14T01:00:00Z'), row.timeZone);
			const decEnd1 = formatClock(at('2026-12-14T04:00:00Z'), row.timeZone);
			const decStart2 = formatClock(at('2026-12-14T06:00:00Z'), row.timeZone);
			const decEnd2 = formatClock(at('2026-12-14T10:00:00Z'), row.timeZone);
			const expected = `${decStart1}–${decEnd1} and ${decStart2}–${decEnd2}`;
			assert.equal(
				localPeakWindowsText('2026-12-14', row.timeZone),
				expected,
				row.timeZone,
			);
		}
	});

	it('timezone table markup includes every zone label and DST change', () => {
		const html = timezoneTableHTML();
		for (const row of TIMEZONE_TABLE_ROWS) {
			assert.ok(html.includes(row.label), `missing label ${row.label}`);
		}
		assert.ok(html.includes('Los Angeles (PST / PDT)'));
		assert.ok(html.includes('5 PM–8 PM and 10 PM–2 AM'));
	});
});

describe('FAQ entries', () => {
	it('has the four questions with computed answers', () => {
		const entries = faqEntries();
		assert.equal(entries.length, 4);
		assert.deepEqual(
			entries.map((entry) => entry.question),
			[
				"What are DeepSeek's peak and off-peak hours?",
				'Do weekends and Chinese public holidays really bill off-peak the whole day?',
				'How much does a cache hit save on DeepSeek?',
				'How much does a month of agent work cost on DeepSeek?',
			],
		);
		assert.ok(entries[0].answer.includes('01:00–04:00 and 06:00–10:00 UTC'));
		assert.ok(entries[1].answer.includes('weekends and Chinese public holidays in full'));
		assert.ok(entries[2].answer.includes('$0.003'));
		assert.ok(entries[2].answer.includes('$0.15'));
		assert.ok(entries[2].answer.includes('$0.60'));
		assert.ok(entries[2].answer.includes(`${cacheMissToHitRatio()} times cheaper`));
		assert.ok(entries[3].answer.includes('$44.70'));
		assert.ok(entries[3].answer.includes('$89.40'));
	});

	it('visible FAQ markup escapes and contains each question and answer', () => {
		const html = faqHTML();
		for (const entry of faqEntries()) {
			assert.ok(html.includes(entry.question));
			assert.ok(html.includes(entry.answer.replace(/"/g, '&quot;')));
		}
	});
});

describe('status and clock formatting', () => {
	it('formatRatioShort renders integers and hundredths', () => {
		assert.equal(formatRatioShort(2), '2×');
		assert.equal(formatRatioShort(1.5), '1.5×');
		assert.equal(formatRatioShort(1.25), '1.25×');
		assert.equal(formatRatioShort(Number.NaN), '');
	});

	it('statusRegimeText distinguishes peak from off-peak', () => {
		assert.equal(statusRegimeText({ regime: 'peak' }, 2), 'Surge pricing · 2×');
		assert.equal(statusRegimeText({ regime: 'off-peak' }, 2), 'Off-peak pricing · 1×');
	});

	it('formatClock and zoneSuffix follow DST in Los Angeles', () => {
		// 12:00 UTC = 4 AM PST in December, 5 AM PDT in July.
		assert.equal(formatClock(at('2026-12-14T12:00:00Z'), 'America/Los_Angeles'), '4 AM');
		assert.equal(formatClock(at('2026-07-13T12:00:00Z'), 'America/Los_Angeles'), '5 AM');
		assert.equal(zoneSuffix(at('2026-12-14T12:00:00Z'), 'America/Los_Angeles'), 'PST');
		assert.equal(zoneSuffix(at('2026-07-13T12:00:00Z'), 'America/Los_Angeles'), 'PDT');
		// Half-hour offsets keep the minutes: 12:00 UTC = 5:30 PM IST.
		assert.equal(formatClock(at('2026-12-14T12:00:00Z'), 'Asia/Kolkata'), '5:30 PM');
	});

	it('formatWeekdayClock joins weekday, clock and suffix', () => {
		assert.equal(formatWeekdayClock(at('2026-12-14T12:00:00Z'), 'America/Los_Angeles'), 'Mon 4 AM PST');
	});

	it('status texts for an off-peak instant and the next transition', () => {
		// 2026-12-16T22:00Z is Wednesday 14:00 PST, off-peak; next surge is
		// Thursday 01:00Z = Wednesday 5 PM PST, 3h away.
		const now = at('2026-12-16T22:00:00Z');
		const status = getStatus(now);
		assert.equal(status.regime, 'off-peak');
		assert.equal(formatCountdown(status.msUntilTransition), '3h 0m');
		assert.equal(statusCountdownText(status), '3h 0m until surge pricing');
		assert.equal(
			statusNextText(status, 'America/Los_Angeles'),
			'Next surge: Wednesday at 5 PM PST',
		);
		assert.equal(
			statusClockText(now, 'America/Los_Angeles'),
			'Wednesday, December 16 · 2 PM PST',
		);
	});

	it('duration helpers', () => {
		assert.equal(formatDuration(17 * MS_HOUR), '17h');
		assert.equal(formatDuration(7 * MS_HOUR + 30 * MS_MINUTE), '7h 30m');
		assert.equal(formatDuration(45 * MS_MINUTE), '45m');
		assert.equal(formatHoursWords(0), '0 hours');
		assert.equal(formatHoursWords(MS_HOUR), '1 hour');
		assert.equal(formatHoursWords(2 * MS_HOUR), '2 hours');
		assert.equal(formatHoursWords(MS_HOUR + MS_MINUTE), '1 hour 1 minute');
		assert.equal(describeOffset(24), 'a day');
		assert.equal(describeOffset(5), 'five hours');
		assert.equal(describeOffset(7), '7 hours');
	});

	it('finishText adds a date only for multi-day windows', () => {
		const endMs = at('2026-12-17T10:00:00Z');
		assert.equal(
			finishText(endMs, 12 * MS_HOUR, 'America/Los_Angeles'),
			'Thursday at 2 AM PST',
		);
		assert.equal(
			finishText(endMs, 60 * MS_HOUR, 'America/Los_Angeles'),
			'Thursday, Dec 17 at 2 AM PST',
		);
	});
});

describe('multiplier and results notes', () => {
	it('formatMultiplier is a single number only when categories agree', () => {
		assert.equal(formatMultiplier({ uniform: true, multiplier: 1.25 }), '1.25×');
		assert.equal(
			formatMultiplier({ uniform: false, byCategory: { cache_hit_input: 1.5, output: 1.25 } }),
			'1.25–1.50×',
		);
		assert.equal(formatMultiplier({ uniform: false, byCategory: { a: 1.25, b: 1.25 } }), '1.25×');
		assert.equal(formatMultiplier({ uniform: false, byCategory: {} }), '—');
	});

	it('resultsHTML explains holiday pricing when a holiday removes surge', () => {
		// 2026-10-06 is National Day (Tue): 7h of weekday peak removed.
		const startMs = at('2026-10-06T00:00:00Z');
		const endMs = at('2026-10-07T00:00:00Z');
		const coverage = getCoverage(startMs, endMs);
		assert.equal(coverage.holidayPeakSavedMs, 7 * MS_HOUR);
		const html = resultsHTML(coverage, { timeZone: 'UTC', days: [], startMs, endMs });
		assert.ok(html.includes('DeepSeek holiday pricing removes 7h of surge'));
		assert.ok(html.includes('National Day'));
		assert.ok(html.includes('<span class="dw-stat-value">100%</span>'));
		assert.ok(html.includes('<span class="dw-stat-value">1.00×</span>'));
	});

	it('resultsHTML flags the unverified holiday period', () => {
		const startMs = at('2028-02-07T00:00:00Z');
		const endMs = at('2028-02-08T00:00:00Z');
		const coverage = getCoverage(startMs, endMs);
		const html = resultsHTML(coverage, { timeZone: 'UTC', days: [], startMs, endMs });
		assert.ok(html.includes('Holiday data is verified through 2027-12-31'));
	});

	it('resultsHTML notes a clipped seven-day chart', () => {
		const startMs = at('2026-12-16T00:00:00Z');
		const endMs = at('2026-12-20T00:00:00Z');
		const days = getCalendar(startMs, { timeZone: 'UTC', days: 1 });
		const coverage = getCoverage(startMs, endMs);
		const html = resultsHTML(coverage, { timeZone: 'UTC', days, startMs, endMs });
		assert.ok(html.includes('This run extends past the seven-day chart.'));
	});

	it('resultsHTML never prints a single multiplier for a non-uniform ratio', () => {
		const coverage = {
			offPeakShare: 0.5,
			peakMs: MS_HOUR,
			offPeakMs: MS_HOUR,
			uniform: false,
			byCategory: { cache_hit_input: 1.5, output: 1.25 },
			holidayDates: [],
			unverifiedHolidayPeriod: false,
		};
		const html = resultsHTML(coverage, {
			timeZone: 'UTC',
			days: [],
			startMs: at('2026-12-16T00:00:00Z'),
			endMs: at('2026-12-16T02:00:00Z'),
		});
		assert.ok(html.includes('1.25–1.50×'));
		assert.ok(html.includes('The multiplier varies by token type'));
	});

	it('resultsHTML includes the recommendation when provided', () => {
		const startMs = at('2026-12-16T01:00:00Z');
		const endMs = at('2026-12-16T05:00:00Z');
		const coverage = getCoverage(startMs, endMs);
		const html = resultsHTML(coverage, {
			timeZone: 'UTC',
			days: [],
			startMs,
			endMs,
			recommendation: 'Starting four hours later would give you an entirely off-peak window.',
		});
		assert.ok(html.includes('<strong>A better window:</strong>'));
	});
});

describe('calendar presentation helpers', () => {
	const day = getCalendar(at('2026-12-16T22:00:00Z'), {
		timeZone: 'America/Los_Angeles',
		days: 1,
	})[0];

	it('peakWindowText lists the local surge clock ranges', () => {
		// Wed Dec 16 PST: 00:00–02:00 (tail of the 06–10Z window), 17:00–20:00
		// (01–04Z next UTC day) and 22:00–24:00 (06–08Z next UTC day).
		assert.equal(
			peakWindowText(day, 'America/Los_Angeles'),
			'Surge from 12 AM–2 AM and 5 PM–8 PM and 10 PM–12 AM.',
		);
	});

	it('peakWindowText says off-peak all day for a weekend', () => {
		const sat = getCalendar(at('2026-12-19T12:00:00Z'), {
			timeZone: 'America/Los_Angeles',
			days: 1,
		})[0];
		assert.equal(peakWindowText(sat, 'America/Los_Angeles'), 'Off-peak all day.');
	});

	it('detailsHTML renders the readable day summary', () => {
		assert.equal(
			detailsHTML([day], 'America/Los_Angeles'),
			'<li><strong>Wed 16</strong> — 17h off-peak, 7h surge. Surge from 12 AM–2 AM and 5 PM–8 PM and 10 PM–12 AM.</li>',
		);
	});

	it('chartHTML carries the data in a role=img aria-label', () => {
		const html = chartHTML(
			[day],
			at('2026-12-16T22:00:00Z'),
			at('2026-12-16T22:00:00Z'),
			at('2026-12-17T10:00:00Z'),
			'America/Los_Angeles',
		);
		assert.ok(html.includes('role="img" aria-label="Wednesday, Dec 16. 7h of surge pricing, 17h off-peak.'));
		assert.ok(html.includes('class="dw-row is-today"'));
		assert.ok(html.includes('class="dw-now is-today"'));
		// 22:00Z = 2 PM PST = 14/24 of the day.
		assert.ok(html.includes('left:58.333%'));
	});

	it('markerPercent is the local wall-clock fraction of the day', () => {
		assert.equal(markerPercent(at('2026-12-14T12:00:00Z'), 'America/Los_Angeles').toFixed(3), '16.667');
		assert.equal(markerPercent(at('2026-07-13T12:00:00Z'), 'America/Los_Angeles').toFixed(3), '20.833');
	});

	it('holidayNoteHTML names the visible holiday days', () => {
		const days = getCalendar(at('2026-10-01T12:00:00Z'), {
			timeZone: 'Asia/Shanghai',
			days: 3,
		});
		assert.equal(
			holidayNoteHTML(days),
			'Billed off-peak for a DeepSeek holiday: Thu 1 (National Day); Fri 2 (National Day); Sat 3 (National Day).',
		);
		assert.equal(holidayNoteHTML([day]), '');
	});

	it('zoneSelectOptionsHTML escapes zone labels and marks the selection', () => {
		const html = zoneSelectOptionsHTML(
			at('2026-12-14T12:00:00Z'),
			'America/Los_Angeles',
			'America/New_York',
		);
		assert.ok(html.includes('<option value="auto">Auto — Los Angeles (PST, UTC−8)</option>'));
		assert.ok(
			html.includes('<option value="America/New_York" selected>New York (EST, UTC−5)</option>'),
		);
		assert.ok(html.includes('<option value="America/Los_Angeles">Los Angeles (PST, UTC−8)</option>'));
		assert.equal(zoneLabel(at('2026-12-14T12:00:00Z'), 'UTC'), 'UTC');
	});
});
