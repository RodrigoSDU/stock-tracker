import { test, eq } from './harness.js';
import { validZone, zoneOrLocal, zoneCity, zoneOffset, relativeOffset, utcLabel, zoneGroups } from '../widgets/clock/clock-data.js';

test('clock: zone names', () => {
  eq([validZone('Asia/Tokyo'), validZone('Mars/Olympus'), validZone(''), validZone(null)], [true, false, false, false]);
  eq([zoneOrLocal('Mars/Olympus'), zoneOrLocal(''), zoneOrLocal('UTC')], [undefined, undefined, 'UTC']);
  eq([zoneCity('Asia/Tokyo'), zoneCity('America/Argentina/Buenos_Aires'), zoneCity('UTC'), zoneCity('')], ['Tokyo', 'Buenos Aires', 'UTC', '']);
});

test('clock: offsets, with daylight saving', () => {
  const jan = new Date(Date.UTC(2026, 0, 15, 12)), jul = new Date(Date.UTC(2026, 6, 15, 12));
  eq([zoneOffset('Asia/Tokyo', jan), zoneOffset('Asia/Kolkata', jan), zoneOffset('UTC', jan)], [540, 330, 0]);
  eq([zoneOffset('America/New_York', jan), zoneOffset('America/New_York', jul)], [-300, -240]);
  eq([utcLabel('Asia/Tokyo', jan), utcLabel('Asia/Kolkata', jan), utcLabel('America/St_Johns', jan), utcLabel('UTC', jan)],
    ['UTC+9', 'UTC+5:30', 'UTC−3:30', 'UTC']);
  eq(zoneOffset('', jan), -jan.getTimezoneOffset());
});

test('clock: offset from device time', () => {
  const d = new Date(Date.UTC(2026, 0, 15, 12));
  const local = -d.getTimezoneOffset();
  const fmt = (m) => (m ? `${m > 0 ? '+' : '−'}${Math.floor(Math.abs(m) / 60) ? `${Math.floor(Math.abs(m) / 60)}h` : ''}${Math.floor(Math.abs(m) / 60) && Math.abs(m) % 60 ? ' ' : ''}${Math.abs(m) % 60 ? `${Math.abs(m) % 60}m` : ''}` : '');
  eq(relativeOffset('Asia/Kolkata', d), fmt(330 - local));
  eq(relativeOffset('UTC', d), fmt(-local));
  eq(relativeOffset('', d), '');
});

test('clock: zone list', () => {
  const groups = zoneGroups();
  eq(groups.at(-1)[0], 'Other');
  eq(groups.at(-1)[1].includes('UTC'), true);
  const asia = groups.find(([r]) => r === 'Asia')?.[1] || [];
  eq(asia.includes('Asia/Tokyo'), true);
  eq(asia.every((z, i) => !i || zoneCity(asia[i - 1]).localeCompare(zoneCity(z)) <= 0), true);
});
