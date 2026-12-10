import { test, eq, assert } from './harness.js';
import { monthGrid, weekOf, weekStart, weekdayNames, shiftMonth, dayKey, registerCalendarSource, eventsByDay } from '../widgets/calendar/calendar-data.js';

test('calendar: month grid covers whole weeks', () => {
  const mon = monthGrid(2026, 11, 1);            // December 2026, weeks from Monday
  eq(mon.length, 35);
  eq([mon[0].key, mon[0].inMonth], ['2026-11-30', false]);   // Dec 1 is a Tuesday
  eq(mon[1].key, '2026-12-01');
  eq(mon.filter((c) => c.inMonth).length, 31);
  const sun = monthGrid(2026, 11, 0);            // weeks from Sunday
  eq(sun[0].key, '2026-11-29');
  eq(monthGrid(2026, 1, 1).length, 35);         // Feb 2026 starts on a Sunday → 5 weeks from Monday
  eq(monthGrid(2027, 1, 1).length, 28);         // Feb 2027 starts on a Monday: exactly 4 weeks
  eq(monthGrid(2026, 7, 1).length, 42);         // Aug 2026: Sat 1st, 31 days → 6 weeks
});

test('calendar: weeks, starts and names', () => {
  eq(weekOf(new Date(2026, 11, 10), 1).map((c) => c.day), [7, 8, 9, 10, 11, 12, 13]);
  eq(weekOf(new Date(2026, 11, 10), 0).map((c) => c.day), [6, 7, 8, 9, 10, 11, 12]);
  eq([weekStart('mon'), weekStart('sun')], [1, 0]);
  assert([0, 1, 6].includes(weekStart('auto', 'en-US')));
  eq(weekdayNames(1, 'short', 'en-US'), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  eq(weekdayNames(0, 'short', 'en-US')[0], 'Sun');
  eq(shiftMonth({ year: 2026, month: 11 }, 1), { year: 2027, month: 0 });
  eq(shiftMonth({ year: 2026, month: 0 }, -1), { year: 2025, month: 11 });
  eq(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('calendar: sources give events by day; a broken one is skipped', () => {
  registerCalendarSource('zz-tasks', { label: 'Tasks', events: () => [
    { date: '2026-12-10', title: 'Pay rent' }, { date: '2026-12-10', title: 'Gym' }, { date: '2027-01-01', title: 'Out of range' }, null,
  ] });
  registerCalendarSource('zz-broken', { events: () => { throw new Error('boom'); } });
  const ev = eventsByDay('2026-12-01', '2026-12-31', ['zz-tasks', 'zz-broken']);
  eq(ev.get('2026-12-10').map((e) => e.title), ['Pay rent', 'Gym']);
  eq(ev.has('2027-01-01'), false);
  let threw = false;
  try { registerCalendarSource('x', /** @type {any} */ ({})); } catch { threw = true; }
  eq(threw, true);
});
