import { test, eq } from './harness.js';
import { targetDate, describe, dateIn } from '../widgets/countdown/countdown-data.js';

const now = new Date(2026, 11, 10, 15, 30, 0);   // Thu 10 Dec 2026, 15:30 local
const pick = (r) => r && [r.value, r.unit, r.state, r.tick];

test('countdown: all-day dates count calendar days', () => {
  eq(pick(describe('2026-12-22', '', false, now)), ['12', 'days', 'future', 'minute']);
  eq(pick(describe('2026-12-11', '', false, now)), ['Tomorrow', '', 'future', 'minute']);
  eq(pick(describe('2026-12-10', '', false, now)), ['Today', '', 'now', 'minute']);
  eq(pick(describe('2026-12-09', '', false, now)), ['Yesterday', '', 'past', 'minute']);
  eq(pick(describe('2026-12-01', '', false, now)), ['9', 'days ago', 'past', 'minute']);
  eq(describe('nope', '', false, now), null);
});

test('countdown: timed targets get finer as they approach', () => {
  eq(pick(describe('2026-12-14', '09:00', false, now)), ['3', 'days', 'future', 'minute']);
  eq(pick(describe('2026-12-11', '20:00', false, now)), ['1 d 4 h', '', 'future', 'minute']);
  eq(pick(describe('2026-12-10', '18:45', false, now)), ['3 h 15 min', '', 'future', 'minute']);
  eq(pick(describe('2026-12-10', '15:42', false, now)), ['12:00', '', 'future', 'second']);
  eq(pick(describe('2026-12-10', '15:30', false, now)), ['Now', '', 'now', 'second']);
  eq(pick(describe('2026-12-10', '13:00', false, now)), ['2', 'hours ago', 'past', 'minute']);
  eq(describe('2026-12-10', '15:42', false, now).spoken, '12 minutes 0 seconds to go');
});

test('countdown: yearly dates roll to the next one', () => {
  eq(targetDate('1990-12-25', '', true, now).toDateString(), new Date(2026, 11, 25).toDateString());
  eq(targetDate('1990-03-01', '', true, now).toDateString(), new Date(2027, 2, 1).toDateString());
  eq(pick(describe('1985-12-10', '', true, now)), ['Today', '', 'now', 'minute']);        // stays "Today" all day
  eq(targetDate('2000-02-29', '', true, now).toDateString(), new Date(2027, 1, 28).toDateString());  // no Feb 29 in 2027
  eq(targetDate('1990-12-10', '09:00', true, now).getFullYear(), 2027);                  // time already passed today
});

test('countdown: dateIn', () => {
  eq(dateIn(30, now), '2027-01-09');
});
