import { test, eq } from './harness.js';
import { normalizeUrl, hostOf, initial, colorSlot } from '../widgets/link/link-data.js';

test('link: only http(s) URLs are accepted', () => {
  eq(normalizeUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  eq(normalizeUrl('example.com'), 'https://example.com/');
  eq(normalizeUrl('  github.com/user/repo '), 'https://github.com/user/repo');
  eq(normalizeUrl('http://localhost:8000/'), 'http://localhost:8000/');
  for (const bad of [
    'javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd',
    'mailto:a@b.co', 'ftp://example.com', 'https://user:pass@example.com', 'not a url', 'nodot', '', null,
  ]) eq(normalizeUrl(bad), null, String(bad));
});

test('link: host, initial and colour', () => {
  eq(hostOf('https://www.github.com/x'), 'github.com');
  eq(hostOf('nope'), '');
  eq([initial('GitHub'), initial('  42 things'), initial('¡Hola!'), initial('')], ['G', '4', 'H', '?']);
  eq(colorSlot('github.com'), colorSlot('github.com'));
  eq(colorSlot('a.com') >= 0 && colorSlot('a.com') < 8, true);
});
