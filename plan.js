// Plan hesabı. Tarihler 'YYYY-AA-GG' metnidir; `t` her yerde bugünün tarihidir.
export const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
export const weekStart = s => plus(s, -((day(s).getDay() + 6) % 7));

const studyDay = (s, wd) => { while (!wd.includes(day(s).getDay())) s = plus(s, 1); return s; };

// Videoları sırayı bozmadan günlere böler. Tek başına sınırı aşan video kendi gününü alır.
export function pack(videos, cap, speed = 1) {
  const out = [];
  let left = 0;
  for (const v of videos) {
    const s = v.s / speed;
    if (!out.length || s > left) { out.push([]); left = cap; }
    out.at(-1).push(v.id);
    left -= s;
  }
  return out;
}

// İzlenenler geçmişteki gününde kalır; kalan videolar bugünden (ya da başlangıçtan) itibaren dağıtılır.
export function schedule(p, t = today()) {
  const o = p.o, start = studyDay(o.start > t ? o.start : t, o.wd);
  const on = p.v.filter(v => !p.off[v.id]), left = on.filter(v => !p.done[v.id]);
  const past = p.days.filter(d => d.d < t)
    .map(d => ({ d: d.d, v: d.v.filter(id => p.done[id] && !p.off[id]) })).filter(d => d.v.length);
  const kept = new Set(past.flatMap(d => d.v));
  const early = on.filter(v => p.done[v.id] && !kept.has(v.id)).map(v => v.id);

  let cap = o.min * 60;
  if (o.mode === 'date') {
    let n = 0;
    for (let d = start; d <= o.end; d = studyDay(plus(d, 1), o.wd)) n++;
    if (!n) return { error: 'Bitiş tarihine kadar çalışma günü yok. Tarihi ya da günleri değiştir.' };
    // Videoları n güne sığdıran en küçük günlük süre
    let lo = Math.max(1, ...left.map(v => v.s / o.speed)), hi = Math.max(lo, left.reduce((a, v) => a + v.s / o.speed, 0) + 1);
    if (pack(left, lo, o.speed).length <= n) hi = lo;
    while (hi - lo > 1) { const m = (lo + hi) / 2; pack(left, m, o.speed).length <= n ? hi = m : lo = m; }
    cap = hi;
  }
  const next = pack(left, cap, o.speed);
  if (early.length) next.length ? next[0].unshift(...early) : next.push(early);
  let d = start;
  const days = next.map((v, i) => { if (i) d = studyDay(plus(d, 1), o.wd); return { d, v }; });
  return { days: [...past, ...days], count: next.length, left, long: o.mode === 'min' ? left.filter(v => v.s / o.speed > cap).length : 0 };
}

const addDay = p => p.days.push({ d: studyDay(plus(p.days.at(-1).d, 1), p.o.wd), v: [] });

export function shiftLater(p, i) {
  addDay(p);
  for (let k = p.days.length - 1; k > i; k--) p.days[k].v = p.days[k - 1].v;
  p.days[i].v = [];
}
export function closeDay(p, i) {
  for (let k = i; k < p.days.length - 1; k++) p.days[k].v = p.days[k + 1].v;
  p.days.pop();
}
// `id` verilmezse günün tamamı taşınır.
export function move(p, i, step, id) {
  if (step > 0 && i === p.days.length - 1) addDay(p);
  const from = p.days[i], to = p.days[i + step], ids = id ? [id] : from.v;
  from.v = from.v.filter(x => !ids.includes(x));
  step > 0 ? to.v.unshift(...ids) : to.v.push(...ids);
}
