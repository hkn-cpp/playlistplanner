import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, schedule, shiftLater, closeDay, move, weekStart } from '../plan.js';
import { parse } from '../api/playlist.js';

const T = '2026-12-23'; // çarşamba
const make = (n, o = {}) => ({
  v: Array.from({ length: n }, (_, i) => ({ id: 'v' + i, s: 1500 })), off: {}, done: {}, days: [],
  o: { mode: 'min', min: 60, end: '', wd: [1, 2, 3, 4, 5], start: T, speed: 1, ...o },
});
const flat = p => p.days.flatMap(d => d.v);

test('sınırı aşan video kendi gününü alır', () => {
  assert.deepEqual(pack([{ id: 'a', s: 600 }, { id: 'b', s: 9000 }, { id: 'c', s: 600 }], 3600), [['a'], ['b'], ['c']]);
});
test('günlük süreye böler, hafta sonunu atlar', () => {
  assert.deepEqual(schedule(make(8), T).days.map(d => d.d), ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-28']);
});
test('hız süreyi kısaltır', () => assert.equal(schedule(make(8, { speed: 2 }), T).count, 2));
test('bitiş tarihine yetişir, günleri dengeler', () => {
  const r = schedule(make(9, { mode: 'date', end: '2026-12-25' }), T);
  assert.deepEqual(r.days.map(d => d.v.length), [3, 3, 3]);
  assert.ok(schedule(make(3, { mode: 'date', end: '2026-12-27', start: '2026-12-26' }), T).error);
});
test('yeniden planlama izleneni gününde bırakır, video kaybetmez', () => {
  const p = make(8);
  p.days = schedule(p, T).days;
  p.done.v0 = 1; p.off.v7 = 1;
  p.days = schedule(p, '2026-12-28').days;
  assert.deepEqual(p.days[0], { d: T, v: ['v0'] });
  assert.equal(p.days[1].d, '2026-12-28');
  assert.deepEqual(flat(p), ['v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6']);
});
test('gün taşıma, erteleme ve kapatma', () => {
  const p = make(8), all = p.v.map(v => v.id);
  p.days = schedule(p, T).days;
  move(p, 1, 1); assert.deepEqual(p.days.map(d => d.v.length), [2, 0, 4, 2]); assert.deepEqual(flat(p), all);
  closeDay(p, 1); assert.deepEqual(p.days.map(d => d.v.length), [2, 4, 2]);
  move(p, 1, -1); shiftLater(p, 0); assert.deepEqual(p.days.map(d => d.v.length), [0, 6, 0, 2]); assert.deepEqual(flat(p), all);
  move(p, 3, 1); assert.equal(p.days.at(-1).d, '2026-12-29');
  move(p, 1, 1, 'v5'); assert.deepEqual(p.days[2].v, ['v5']);
});
test('hafta pazartesi başlar', () => { assert.equal(weekStart(T), '2026-12-21'); assert.equal(weekStart('2026-12-27'), '2026-12-21'); });
test('YouTube yanıtını okur', () => {
  const r = parse({ metadata: { playlistMetadataRenderer: { title: 'Liste' } }, contents: [
    { lockupViewModel: { contentId: 'abcdefghijk', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', metadata: { lockupMetadataViewModel: { title: { content: 'Ders' } } }, contentImage: { x: [{ thumbnailBadgeViewModel: { text: '1:02:03' } }] } } },
    { continuationItemViewModel: { a: { token: 'devam' } } }] });
  assert.deepEqual(r, { videos: [{ id: 'abcdefghijk', t: 'Ders', s: 3723 }], next: 'devam', title: 'Liste' });
});
