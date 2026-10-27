import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toISODate, isISODate, greetingKey, greetingLines, cleanDishMeta, dailyIndex, dailyOrder, buildBackup, sanitizeName, dishKey, safeUrl, linkHost,
  groupDishes, sortDishes, filterDishes, entriesByDate, monthGrid, cleanEntry, validateBackup,
  STRINGS, pickLang, tr, cookedLabel, formatDate, MAX_NAME, weekDays, daysAgoLabel, daysBetween,
} from '../public/js/logic.js';

const entry = (name, date, extra = {}) => ({ id: 'a'.repeat(8) + date.replace(/-/g, ''), name, date, link: null, photoIds: [], createdAt: 1, ...extra });

const SAMPLE = [
  entry('Carbonara', '2026-10-05'),
  entry('carbonara', '2026-10-19', { link: 'https://example.com/carbonara' }),
  entry('Pasta al ragù', '2026-10-16'),
  entry('Pasta al ragù', '2026-10-25'),
  entry('Bistecche impanate', '2026-10-22'),
  entry('Pasta panna e prosciutto', '2026-10-12', { photoIds: ['bbbbbbbb'] }),
];

test('dates round-trip and invalid dates are rejected', () => {
  assert.equal(toISODate(new Date(2026, 9, 26)), '2026-10-26');
  assert.ok(isISODate('2026-10-26'));
  assert.ok(!isISODate('2026-02-30'));
  assert.ok(!isISODate('26/10/2026'));
  assert.ok(!isISODate(null));
});

test('greeting follows the time of day', () => {
  assert.equal(greetingKey(8), 'morning');
  assert.equal(greetingKey(12), 'morning');
  assert.equal(greetingKey(15), 'afternoon');
  assert.equal(greetingKey(20), 'evening');
  assert.equal(greetingKey(2), 'evening');
});

test('daily suggestion is stable within a day and in range', () => {
  assert.equal(dailyIndex('2026-10-26', 4), dailyIndex('2026-10-26', 4));
  assert.equal(dailyIndex('2026-10-26', 0), -1);
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    const i = dailyIndex(`2026-02-${String(d).padStart(2, '0')}`, 4);
    assert.ok(i >= 0 && i < 4);
    seen.add(i);
  }
  assert.ok(seen.size > 1, 'suggestion should change across days');
});

test("today's idea does not change when an existing dish is cooked again", () => {
  const day = '2026-10-26';
  const before = dailyOrder(groupDishes(SAMPLE), day)[0].key;
  const after = dailyOrder(groupDishes([...SAMPLE, entry('Bistecche impanate', day), entry('Carbonara', day)]), day)[0].key;
  assert.equal(after, before);
  const other = new Set();
  for (let d = 1; d <= 28; d++) other.add(dailyOrder(groupDishes(SAMPLE), `2026-11-${String(d).padStart(2, '0')}`)[0].key);
  assert.ok(other.size > 1, 'idea should change across days');
});

test('a backup survives the export/import round trip', () => {
  const photos = { bbbbbbbb: 'data:image/jpeg;base64,/9j/AAAA' };
  const json = JSON.stringify(buildBackup(SAMPLE, photos, new Date(0)));
  const back = validateBackup(JSON.parse(json));
  assert.equal(back.entries.length, SAMPLE.length);
  assert.deepEqual(back.photos, photos);
  assert.deepEqual(back.entries.find((e) => e.name.startsWith('Pasta panna')).photoIds, ['bbbbbbbb']);
});

test('names are cleaned and compared without case or accents', () => {
  assert.equal(sanitizeName('  Pasta   al\n ragù \u0007'), 'Pasta al ragù');
  assert.equal(sanitizeName('x'.repeat(200)).length, MAX_NAME);
  assert.equal(sanitizeName(42), '');
  assert.equal(dishKey('Ragù'), dishKey('RAGU'));
});

test('only http(s) links are accepted', () => {
  assert.equal(safeUrl('www.example.com/ricetta'), 'https://www.example.com/ricetta');
  assert.equal(safeUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('JaVaScRiPt:alert(1)'), null);
  assert.equal(safeUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeUrl('file:///etc/passwd'), null);
  assert.equal(safeUrl('https://user:pass@example.com'), null);
  assert.equal(safeUrl('localhost'), null);
  assert.equal(safeUrl(''), null);
  assert.equal(safeUrl('https://' + 'a'.repeat(3000) + '.com'), null);
  assert.equal(linkHost('https://www.example.com/x'), 'example.com');
});

test('dishes are grouped, counted and keep the newest link', () => {
  const dishes = groupDishes(SAMPLE);
  assert.equal(dishes.length, 4);
  const carb = dishes.find((d) => d.key === 'carbonara');
  assert.equal(carb.count, 2);
  assert.equal(carb.last, '2026-10-19');
  assert.equal(carb.name, 'carbonara');
  assert.equal(carb.link, 'https://example.com/carbonara');
  assert.deepEqual(dishes.find((d) => d.key.startsWith('pasta panna')).photoIds, ['bbbbbbbb']);
});

test('dish metas add links and photos, removing nothing from entries', () => {
  const metas = [cleanDishMeta({ key: 'Carbonara', links: ['www.example.org/b', 'javascript:alert(1)', 'https://example.com/carbonara'], photoIds: ['eeeeeeee', 'bad'] })];
  assert.deepEqual(metas[0].links, ['https://www.example.org/b', 'https://example.com/carbonara']);
  const carb = groupDishes(SAMPLE, metas).find((d) => d.key === 'carbonara');
  assert.deepEqual(carb.links, ['https://www.example.org/b', 'https://example.com/carbonara']);
  assert.equal(carb.link, 'https://www.example.org/b');
  assert.deepEqual(carb.photoIds, ['eeeeeeee']);
  assert.equal(groupDishes(SAMPLE, [cleanDishMeta({ key: 'sushi', links: ['https://x.com'] })]).length, 4);
  assert.equal(cleanDishMeta({ key: '' }), null);
});

test('backups keep dish metas, and old backups without them still load', () => {
  const photos = { eeeeeeee: 'data:image/jpeg;base64,AAAA' };
  const metas = [{ key: 'carbonara', links: ['https://example.org/b'], photoIds: ['eeeeeeee', 'ffffffff'] }];
  const back = validateBackup(JSON.parse(JSON.stringify(buildBackup(SAMPLE, photos, new Date(0), metas))));
  assert.deepEqual(back.dishes, [{ key: 'carbonara', links: ['https://example.org/b'], photoIds: ['eeeeeeee'] }]);
  assert.deepEqual(validateBackup({ app: 'mestolo', version: 1, entries: [] }).dishes, []);
});

test('sorting and search', () => {
  const dishes = groupDishes(SAMPLE);
  assert.equal(sortDishes(dishes, 'count')[0].count, 2);
  assert.equal(sortDishes(dishes, 'recent')[0].last, '2026-10-25');
  assert.equal(sortDishes(dishes, 'az')[0].name, 'Bistecche impanate');
  assert.equal(filterDishes(dishes, 'RAGU').length, 1);
  assert.equal(filterDishes(dishes, '').length, 4);
  assert.equal(filterDishes(dishes, 'sushi').length, 0);
});

test('entries are indexed by date', () => {
  const map = entriesByDate(SAMPLE);
  assert.equal(map.get('2026-10-25').length, 1);
  assert.equal(map.get('2026-10-01'), undefined);
});

test('month grid starts on Monday', () => {
  const oct = monthGrid(2026, 9); // 1 Oct 2026 is a Thursday
  assert.equal(oct.length % 7, 0);
  assert.deepEqual(oct.slice(0, 4), [null, null, null, '2026-10-01']);
  assert.equal(oct.filter(Boolean).length, 31);
  const feb = monthGrid(2027, 1); // 1 Feb 2027 is a Monday, 28 days
  assert.equal(feb[0], '2027-02-01');
  assert.equal(feb.length, 35);
});

test('entries from untrusted input are cleaned', () => {
  assert.equal(cleanEntry({ name: '', date: '2026-10-01' }), null);
  assert.equal(cleanEntry({ name: 'Pasta', date: 'ieri' }), null);
  const e = cleanEntry({ id: '../../x', name: ' Pasta ', date: '2026-10-01', link: 'javascript:alert(1)', photoIds: ['abcdef12', '<img>', 5] });
  assert.equal(e.name, 'Pasta');
  assert.equal(e.link, null);
  assert.match(e.id, /^[a-f0-9]{24}$/);
  assert.deepEqual(e.photoIds, ['abcdef12']);
});

test('backups are validated', () => {
  assert.throws(() => validateBackup({}), /invalid-backup/);
  assert.throws(() => validateBackup({ app: 'other', version: 1, entries: [] }), /invalid-backup/);
  const res = validateBackup({
    app: 'mestolo',
    version: 1,
    entries: [
      { id: 'aaaaaaaa', name: 'Carbonara', date: '2026-10-19', photoIds: ['cccccccc', 'dddddddd'] },
      { name: '<b>x</b>', date: 'bad' },
    ],
    photos: { cccccccc: 'data:image/jpeg;base64,AAAA', dddddddd: 'data:text/html;base64,AAAA', '../x': 'data:image/png;base64,AA' },
  });
  assert.equal(res.entries.length, 1);
  assert.deepEqual(res.entries[0].photoIds, ['cccccccc']);
  assert.deepEqual(Object.keys(res.photos), ['cccccccc']);
});

test('both languages have the same keys', () => {
  const it = Object.keys(STRINGS.it).sort();
  const en = Object.keys(STRINGS.en).sort();
  assert.deepEqual(en, it);
});

test('greeting uses the saved name, or none', () => {
  assert.deepEqual(greetingLines('it', 9, 'Maria'), ['Buongiorno,', 'Maria']);
  assert.deepEqual(greetingLines('en', 20, '  Anna  '), ['Good evening,', 'Anna']);
  assert.deepEqual(greetingLines('it', 15, ''), ['Ciao!']);
  assert.deepEqual(greetingLines('it', 15, undefined), ['Ciao!']);
  assert.equal(greetingLines('it', 9, 'x'.repeat(100))[1].length, 40);
});

test('language choice and translations', () => {
  assert.equal(pickLang('auto', ['en-US', 'it']), 'en');
  assert.equal(pickLang('auto', ['de-DE', 'it-IT']), 'it');
  assert.equal(pickLang('auto', ['fr']), 'it');
  assert.equal(pickLang('en', ['it']), 'en');
  assert.equal(tr('en', 'greet_evening'), 'Good evening');
  assert.equal(tr('it', 'lastTime', { date: '19 ottobre' }), 'Ultima volta: 19 ottobre');
  assert.equal(cookedLabel('it', 1), 'Cucinato 1 volta');
  assert.equal(cookedLabel('en', 5), 'Cooked 5 times');
  assert.equal(formatDate('2026-10-26', 'it', 'weekday'), 'Lunedì 26 ottobre');
  assert.equal(formatDate('2026-10-26', 'en', 'weekday'), 'Monday 26 October');
});

test('weekDays returns Monday to Sunday of the week', () => {
  assert.deepEqual(weekDays('2026-10-29'), ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
  assert.equal(weekDays('2026-10-26')[0], '2026-10-26');
  assert.equal(weekDays('2026-11-01')[0], '2026-10-26');
});

test('daysAgoLabel counts whole days, across DST and months', () => {
  assert.equal(daysAgoLabel('it', '2026-10-27', '2026-10-27'), 'oggi');
  assert.equal(daysAgoLabel('it', '2026-10-26', '2026-10-27'), 'ieri');
  assert.equal(daysAgoLabel('it', '2026-10-20', '2026-10-27'), '7 giorni fa');
  assert.equal(daysAgoLabel('en', '2026-10-24', '2026-11-02'), '9 days ago');
  assert.equal(daysAgoLabel('it', '2026-10-29', '2026-10-27'), 'tra 2 giorni');
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
});
