import { day, plus, today, weekStart, pack, schedule, shiftLater, closeDay, move } from './plan.js';
import { state, start, touch, remove, login, signup, logout, deleteAccount } from './store.js';

const $ = s => document.querySelector(s), app = $('#app'), dialog = $('#account');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const date = (s, o) => day(s).toLocaleDateString('tr-TR', o);
const DM = { day: 'numeric', month: 'long' }, DMY = { ...DM, year: 'numeric' };
const dur = s => { const m = Math.round(s / 60), h = Math.floor(m / 60); return !h ? `${m} dk` : m % 60 ? `${h} sa ${m % 60} dk` : `${h} sa`; };
const clock = s => { const p = n => String(n).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? `${h}:${p(m)}` : m) + ':' + p(s % 60); };
const WD = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']];
const total = (vs, speed) => vs.reduce((a, v) => a + v.s / speed, 0);

let view = state.plans.length ? 'plan' : 'home', tab = 'week', cur = state.plans[0]?.id;
let picked = null, week = null, draft = null, undo = null, minutes = 60, intro = true, byId = {};
const plan = () => state.plans.find(p => p.id === cur);

const animate = fn => {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion:reduce)').matches) return fn();
  document.startViewTransition(fn).finished.catch(() => {});
};

/* Hafta panosu: bloğun genişliği videonun süresidir. */
const blocks = (vs, scale, speed, done = {}, live = false) => vs.map(v => {
  const w = v.s / speed / scale * 100;
  return `<span class="block${done[v.id] ? ' done' : ''}${w < 13 ? ' tiny' : ''}" style="width:calc(${w.toFixed(2)}% - 3px)${live ? `;view-transition-name:v${v.id}` : ''};--n:${v.n ?? 0}">${esc(v.t)}</span>`;
}).join('');

function board(p, from, live) {
  const cells = WD.map(([wd, name], k) => {
    const d = plus(from, k), i = p.days.findIndex(x => x.d === d);
    return { wd, name, d, i, vs: i < 0 ? [] : p.days[i].v.map(id => byId[id]) };
  });
  const scale = Math.max(1, ...cells.map(c => total(c.vs, p.o.speed)));
  return cells.map(c => {
    const label = `<span><b>${c.name}</b><small>${date(c.d, { day: 'numeric', month: 'short' })}</small></span><span class="track">${blocks(c.vs, scale, p.o.speed, p.done, live)}</span>`;
    return c.i < 0 ? `<div class="row off" style="--c:var(--g${c.wd})">${label}</div>`
      : `<button class="row" style="--c:var(--g${c.wd})" data-day="${c.i}" aria-pressed="${live && c.i === picked}" aria-label="${date(c.d, { ...DM, weekday: 'long' })}, ${c.vs.length} video, ${dur(total(c.vs, p.o.speed))}">${label}</button>`;
  }).join('');
}

/* Açılış */
const SAMPLE = [['Fonksiyonlar 1', 24], ['Fonksiyonlar 2', 31], ['Soru çözümü', 18], ['Polinomlar', 36], ['İkinci derece denklemler', 28], ['Parabol', 33], ['Soru çözümü', 22], ['Eşitsizlikler', 27], ['Logaritma 1', 34], ['Logaritma 2', 25], ['Soru çözümü', 19], ['Diziler', 38], ['Limit 1', 29], ['Limit 2', 26], ['Türev 1', 35], ['Türev 2', 32]]
  .map(([t, m], n) => ({ id: 'ornek' + n, t, s: m * 60, n }));
function demo() {
  const days = pack(SAMPLE, minutes * 60), get = Object.fromEntries(SAMPLE.map(v => [v.id, v]));
  const scale = Math.max(...days.map(d => total(d.map(id => get[id]), 1)));
  $('#demo-rows').innerHTML = WD.map(([wd, name], k) => `<div class="row${days[k] ? '' : ' off'}" style="--c:var(--g${wd})"><b>${name}</b><span class="track">${blocks((days[k] || []).map(id => get[id]), scale, 1, {}, !intro)}</span></div>`).join('');
  $('#demo-min').textContent = dur(minutes * 60);
  $('#demo-end').textContent = days.length > 7 ? `Bu örnek liste ${days.length} günde biter, ilk haftası böyle görünür.` : `Bu örnek liste ${days.length} günde biter.`;
}
const home = () => `<div class="dark"><div class="wrap">${header()}
<main class="hero"><div><h1 class="wide">Playlistini haftana yay</h1>
<p class="say">YouTube playlistini yapıştır, günde ne kadar izleyeceğini seç. Hangi gün hangi videoyu izleyeceğin çıksın.</p>
<form id="fetch"><label for="links">Playlist bağlantısı</label><div class="links"><textarea id="links" name="links" rows="2" required placeholder="https://www.youtube.com/playlist?list=…" aria-describedby="hint err"></textarea><button class="main">Videoları getir</button></div>
<p class="hint" id="hint">Birden fazla playlist için her satıra bir bağlantı yaz. Playlist herkese açık ya da liste dışı olmalı.</p><p class="err" id="err" role="alert"></p></form></div>
<section class="board demo${intro ? ' intro' : ''}" aria-label="Örnek hafta"><div id="demo-rows"></div>
<div class="slide"><label for="demo-range">Günde ne kadar izlersin?</label><output id="demo-min" class="wide" for="demo-range"></output><input type="range" id="demo-range" min="40" max="180" step="10" value="${minutes}"><p id="demo-end"></p></div></section></main></div></div>`;
const footer = `<footer class="wrap"><a href="https://github.com/hkn-cpp/playlistplanner">Kaynak kodu GitHub'da</a><span>YouTube ile resmi bir bağı yoktur.</span><a class="by" href="https://lagari.tr" target="_blank" rel="noopener">Made by <img src="/lagari.png" alt="Lagari" width="126" height="20"></a></footer>`;

const header = () => `<header><button class="brand" data-go="${state.plans.length ? 'plan' : 'home'}"><img src="/logo.svg" alt="">Playlist Planım</button>${
  view === 'home' && state.plans.length ? '<button class="line" data-go="plan">Planıma dön</button>' : view === 'plan' ? '<button class="line" data-go="home">Yeni plan</button>' : ''}${
  state.user ? '' : '<button class="line" data-act="account">Giriş yap</button>'}</header>`;

/* Plan ayarları */
function setup() {
  const p = draft, o = p.o, lists = [...new Set(p.v.map(v => v.l))], edit = state.plans.some(x => x.id === p.id);
  const video = v => `<label class="v"><input type="checkbox" name="on" value="${v.id}" ${p.off[v.id] ? '' : 'checked'}><span class="t">${esc(v.t)}</span><span class="len">${clock(v.s)}</span></label>`;
  return `<div class="dark"><div class="wrap">${header()}<div class="plan-head"><h1 class="wide">${edit ? 'Planı düzenle' : 'Planını ayarla'}</h1><p class="facts"><span><b>${p.v.length}</b> video</span><span>toplam <b>${dur(total(p.v, 1))}</b></span>${p.missing ? `<span>${p.missing} video alınamadı (gizli, silinmiş ya da canlı)</span>` : ''}</p></div></div></div>
<main class="wrap body"><form id="setup" class="setup"><div class="sheet fields">
<label class="f">Plan adı<input name="name" maxlength="80" required value="${esc(p.name)}"></label>
<fieldset><legend>Neye göre planlansın?</legend><div class="pills">${[['min', 'Günlük süreme göre'], ['date', 'Bitiş tarihine göre']].map(([k, l]) => `<label><input type="radio" name="mode" value="${k}" ${o.mode === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
<label class="f" data-for="min">Günde kaç dakika izlersin?<input type="number" name="min" min="5" max="960" inputmode="numeric" value="${o.min}"></label>
<label class="f" data-for="date">Ne zamana bitsin?<input type="date" name="end" min="${today()}" value="${o.end}"></label>
<fieldset><legend>Hangi günler izlersin?</legend><div class="pills wd">${WD.map(([k, l]) => `<label style="--c:var(--g${k});--k:var(--gece)"><input type="checkbox" name="wd" value="${k}" ${o.wd.includes(k) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
<label class="f">Başlangıç<input type="date" name="start" required min="${today()}" value="${o.start > today() ? o.start : today()}"></label>
<label class="f">İzleme hızı<select name="speed">${[1, 1.25, 1.5, 1.75, 2].map(x => `<option value="${x}" ${o.speed === x ? 'selected' : ''}>${String(x).replace('.', ',')}x</option>`).join('')}</select></label>
<details><summary>Bildiğin videoları çıkar</summary><div class="pick">${lists.map(l => (lists.length > 1 ? `<label class="v"><input type="checkbox" data-list="${esc(l)}" ${p.v.some(v => v.l === l && !p.off[v.id]) ? 'checked' : ''}><span class="t wide">${esc(l)}</span><span class="len">Listenin tümü</span></label>` : '') + p.v.filter(v => v.l === l).map(video).join('')).join('')}</div></details>
</div><aside class="board"><div class="board-top"><h2>İlk haftan</h2></div><div id="preview-rows"></div><p class="result" id="preview" role="status"></p>
<div class="acts dark" style="background:none"><button class="main">${edit ? 'Planı güncelle' : 'Planı oluştur'}</button><button type="button" class="line" data-go="${edit ? 'plan' : 'home'}">Vazgeç</button></div></aside></form></main>`;
}
function readForm() {
  const f = $('#setup'), d = new FormData(f), on = new Set(d.getAll('on'));
  f.querySelectorAll('[data-for]').forEach(x => x.hidden = x.dataset.for !== d.get('mode'));
  draft.name = d.get('name').trim() || draft.name;
  draft.off = Object.fromEntries(draft.v.filter(v => !on.has(v.id)).map(v => [v.id, 1]));
  const o = draft.o = { mode: d.get('mode'), min: +d.get('min'), end: d.get('end'), wd: d.getAll('wd').map(Number), start: d.get('start'), speed: +d.get('speed') };
  if (!o.wd.length) return { error: 'En az bir gün seç.' };
  if (!o.start || o.start > plus(today(), 1830)) return { error: 'Önümüzdeki 5 yıl içinde bir başlangıç tarihi seç.' };
  if (o.mode === 'min' && !(o.min >= 5 && o.min <= 960)) return { error: 'Günlük süre 5 ile 960 dakika arasında olmalı.' };
  if (o.mode === 'date' && (!o.end || o.end > plus(today(), 1830))) return { error: 'Önümüzdeki 5 yıl içinde bir bitiş tarihi seç.' };
  if (!on.size) return { error: 'En az bir video seç.' };
  return schedule(draft);
}
function preview() {
  const r = readForm(), e = $('#preview');
  e.classList.toggle('bad', !!r.error);
  $('#setup .main').disabled = !!r.error;
  if (r.error) { e.textContent = r.error; $('#preview-rows').innerHTML = ''; return; }
  byId = Object.fromEntries(draft.v.map(v => [v.id, v]));
  const next = r.days[r.days.length - r.count];
  $('#preview-rows').innerHTML = next ? board({ ...draft, days: r.days }, weekStart(next.d)).replaceAll('<button class="row"', '<div class="row"').replaceAll('</button>', '</div>') : '';
  e.textContent = !r.left.length ? 'Seçili videoların hepsini izledin.'
    : `${r.count} günde biter, son gün ${date(r.days.at(-1).d, DMY)}. Günde ortalama ${dur(total(r.left, draft.o.speed) / r.count)}.${r.long ? ` Günlük süreni tek başına aşan ${r.long} video ayrı güne konuldu.` : ''}`;
}

/* Plan */
function dayCard(p, i) {
  const x = p.days[i], wd = day(x.d).getDay(), vs = x.v.map(id => byId[id]), ok = vs.length && vs.every(v => p.done[v.id]);
  const act = (a, text, label, off, id) => `<button data-act="${a}" data-i="${i}"${id ? ` data-v="${id}"` : ''} aria-label="${label}" ${off ? 'disabled' : ''}>${text}</button>`;
  const state_ = !vs.length ? 'Boş gün' : ok ? 'Bitti' : x.d < today() ? 'Gecikti' : x.d === today() ? 'Bugün' : `${i + 1}. gün`;
  return `<section class="day" style="--c:var(--g${wd})" aria-label="Seçili gün"><div class="day-top d${wd}"><h2 class="wide">${date(x.d, { weekday: 'long' })}</h2><p>${date(x.d, DM)}, ${state_}${vs.length ? `, ${dur(total(vs, p.o.speed))}` : ''}</p></div><div class="day-in">${
    vs.length ? '' : '<p class="empty">Bu güne video koymadın. Boş bırakabilir ya da günü kapatıp sonraki günleri öne alabilirsin.</p>'}${
    vs.map(v => `<div class="v${p.done[v.id] ? ' done' : ''}"><input type="checkbox" data-done="${v.id}" aria-label="İzledim: ${esc(v.t)}" ${p.done[v.id] ? 'checked' : ''}><a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">${esc(v.t)}</a><span class="len">${clock(v.s)}</span><span class="mv">${act('prev', '‹', 'Önceki güne al', !i, v.id)}${act('next', '›', 'Sonraki güne at', false, v.id)}</span></div>`).join('')}<div class="acts">${
    vs.length ? act('prev', 'Tümünü öne çek', 'Bu günün tüm videolarını önceki güne al', !i) + act('next', 'Tümünü ileri at', 'Bu günün tüm videolarını sonraki güne at') + act('later', 'Planı 1 gün ertele', 'Bu günü ve sonrasını bir gün ertele')
      : act('close', 'Boş günü kapat', 'Boş günü kaldır, sonraki günleri öne al', p.days.length === 1)}</div></div></section>`;
}
const weekTitle = w => `${date(w, DM)} – ${date(plus(w, 6), DM)}`;
function planView() {
  const p = plan(), t = today();
  byId = Object.fromEntries(p.v.map(v => [v.id, v]));
  const all = p.days.flatMap(d => d.v).map(id => byId[id]), done = all.filter(v => p.done[v.id]), sum = total(all, p.o.speed), got = total(done, p.o.speed);
  const open = p.days.map((d, i) => ({ d: d.d, i, open: d.v.some(id => !p.done[id]) })).filter(d => d.open), late = open.filter(d => d.d < t);
  if (picked === null || !p.days[picked]) {
    const now = p.days.findIndex(d => d.d === t);
    picked = now >= 0 ? now : open.find(d => d.d > t)?.i ?? late[0]?.i ?? p.days.length - 1;
    week = weekStart(p.days[picked].d);
  }
  let h = `<div class="dark"><div class="wrap">${header()}<div class="plan-head">${state.plans.length > 1 ? `<label class="f">Plan<select id="pick">${state.plans.map(x => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
<h1 class="wide">${esc(p.name)}</h1><div class="bar" role="progressbar" aria-label="İzlenen süre" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(sum ? got / sum * 100 : 0)}"><i style="width:${sum ? got / sum * 100 : 0}%"></i></div>
<p class="facts"><span><b>${done.length}/${all.length}</b> video izlendi</span><span><b>${dur(sum - got)}</b> kaldı</span><span>Son gün <b>${date(p.days.at(-1).d, DMY)}</b></span></p>${state.saved ? '' : '<p class="err" role="alert">Bu tarayıcı kayda izin vermiyor. Sayfayı kapatırsan plan silinir.</p>'}${state.cloud ? `<p class="err" role="status">${esc(state.cloud)}</p>` : ''}</div>
<nav class="tabs" aria-label="Plan">${[['week', 'Bu hafta'], ['all', 'Tüm plan'], ['set', 'Ayarlar']].map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</nav></div></div><main class="wrap body">`;
  if (tab === 'set') h += settings();
  else if (tab === 'all') {
    const weeks = [...new Set(p.days.map(d => weekStart(d.d)))];
    h += `<div class="weeks">${weeks.map((w, k) => `<section class="board"><div class="board-top"><h2>${k + 1}. hafta, ${weekTitle(w)}</h2></div>${board(p, w)}</section>`).join('')}</div>`;
  } else {
    if (late.length) h += `<section class="note"><p><b>${late.length} gün geridesin</b>Kalan videoları bugünden başlayarak yeniden dağıtabilirsin.</p><span class="dark" style="background:none"><button class="main" data-act="replan">Bugünden yeniden planla</button></span></section>`;
    if (!open.length) h += '<section class="note"><p><b>Plan bitti</b>Bütün videoları izledin.</p></section>';
    h += `<div class="split"><section class="board"><div class="board-top"><button data-week="-7" aria-label="Önceki hafta" ${week <= weekStart(p.days[0].d) ? 'disabled' : ''}>‹</button><h2>${weekTitle(week)}</h2><button data-week="7" aria-label="Sonraki hafta" ${week >= weekStart(p.days.at(-1).d) ? 'disabled' : ''}>›</button></div>${board(p, week, true)}</section>${dayCard(p, picked)}</div>`;
  }
  return h + `</main>${undo ? '<p class="undo" role="status">Plan değişti <button data-act="undo">Geri al</button></p>' : ''}`;
}
const settings = () => `<div class="settings"><section class="sheet"><h2 class="wide">Planı düzenle</h2><p>Süreyi, günleri, hızı ya da videoları değiştir. İzlediklerin korunur, kalan videolar yeniden dağıtılır.</p><button data-act="edit">Planı düzenle</button></section>
<section class="sheet"><h2 class="wide">Hesap</h2>${state.user ? `<p>${esc(state.user)} olarak giriş yaptın. Planların hesabına kaydedilir, başka cihazda da aynı hesapla açılır.</p><div class="acts"><button data-act="logout">Çıkış yap</button><button class="danger" data-act="delete-account">Hesabı sil</button></div>`
  : '<p>Planın şu an yalnızca bu tarayıcıda. Hesap açarsan kaybolmaz ve her cihazda açılır.</p><button data-act="account">Giriş yap ya da hesap aç</button>'}</section>
<section class="sheet"><h2 class="wide">Planı sil</h2><p>Plan ve izledim işaretleri kalıcı olarak silinir.</p><button class="danger" data-act="delete">Planı sil</button></section></div>`;

function render() {
  if (view === 'plan' && !plan()) { cur = state.plans[0]?.id; picked = null; if (!cur) view = 'home'; }
  app.innerHTML = { home, setup, plan: planView }[view]() + footer;
  if (view === 'home') { demo(); intro = false; }
  if (view === 'setup') preview();
}
const go = v => { view = v; undo = null; picked = null; render(); scrollTo(0, 0); };
const keep = () => {
  const y = scrollY, a = document.activeElement, d = a?.dataset ?? {};
  // Yeniden çizimde klavye odağı kaybolmasın
  const same = d.done ? `[data-done="${d.done}"]` : d.day ? `[data-day="${d.day}"]` : d.tab ? `[data-tab="${d.tab}"]` : d.week ? `[data-week="${d.week}"]` : d.act ? `[data-act="${d.act}"]${d.v ? `[data-v="${d.v}"]` : ':not([data-v])'}` : null;
  render(); scrollTo(0, y);
  if (same) app.querySelector(same)?.focus({ preventScroll: true });
};

/* Hesap penceresi */
function openAccount(mode = 'login', email = '') {
  const isNew = mode === 'signup';
  dialog.innerHTML = `<form id="auth" data-mode="${mode}"><h2 class="wide" id="account-title">${isNew ? 'Hesap aç' : 'Giriş yap'}</h2>
<label class="f">E-posta<input type="email" name="email" autocomplete="username" required value="${esc(email)}"></label>
<label class="f">Şifre<input type="password" name="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" ${isNew ? 'minlength="8" maxlength="72"' : ''} required></label>
${isNew ? '<p class="hint">En az 8 karakter. Şifre sıfırlama henüz yok, şifreni bir yere kaydet.</p>' : ''}<p class="err" id="auth-err" role="alert"></p>
<button class="main">${isNew ? 'Hesap aç' : 'Giriş yap'}</button><button type="button" class="swap" data-act="${isNew ? 'login' : 'signup'}">${isNew ? 'Hesabım var, giriş yap' : 'Hesabım yok, hesap aç'}</button><button type="button" data-act="close-account">Kapat</button></form>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('input').focus();
}
async function submitAuth(form) {
  const b = form.querySelector('.main'), err = $('#auth-err');
  b.disabled = true; err.textContent = '';
  try {
    await (form.dataset.mode === 'signup' ? signup : login)(form.email.value.trim(), form.password.value);
    dialog.close();
    if (view !== 'setup') go(state.plans.length ? 'plan' : 'home');
  } catch (e) { err.textContent = e.msg || 'Bağlantı kurulamadı. İnternetini kontrol et.'; }
  b.disabled = false;
}

/* Playlist getirme */
const ERR = {
  gecersiz: 'Bu playlist açılamıyor. Karışık (Mix) ve Daha Sonra İzle listeleri desteklenmez.',
  bos: 'Playlist bulunamadı ya da gizli. Herkese açık veya liste dışı olmalı.',
  youtube: 'YouTube şu an yanıt vermedi. Biraz sonra yeniden dene.',
};
async function load(form) {
  const b = form.querySelector('.main'), err = $('#err'), lines = form.links.value.split(/\s+/).filter(Boolean);
  err.textContent = '';
  const ids = lines.map(l => (l.match(/[?&]list=([\w-]+)/) || l.match(/^([A-Z]{2}[\w-]{10,})$/) || [])[1]), bad = ids.findIndex(x => !x);
  if (bad >= 0) { err.textContent = `Şu bağlantıda playlist yok: ${lines[bad].slice(0, 80)}`; return; }
  if (!ids.length) return;
  if (ids.length > 10) { err.textContent = 'Tek planda en fazla 10 playlist olabilir.'; return; }
  b.disabled = true; b.textContent = 'Videolar getiriliyor…';
  try {
    const got = await Promise.all([...new Set(ids)].map(async id => {
      const r = await fetch('/api/playlist?id=' + id), j = await r.json().catch(() => ({}));
      if (!r.ok) throw { msg: ERR[j.error] || ERR.youtube };
      return j;
    }));
    const seen = new Set();
    const v = got.flatMap(g => g.videos.map(x => ({ id: x.id, t: x.t, s: x.s, l: g.title }))).filter(x => !seen.has(x.id) && seen.add(x.id));
    draft = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: got[0].title.slice(0, 80), v, missing: got.reduce((a, g) => a + g.skipped, 0),
      off: {}, done: {}, days: [], o: { mode: 'min', min: minutes, end: plus(today(), 30), wd: [1, 2, 3, 4, 5, 6, 0], start: today(), speed: 1 },
    };
    go('setup');
  } catch (e) { err.textContent = e.msg || 'Bağlantı kurulamadı. İnternetini kontrol et.'; b.disabled = false; b.textContent = 'Videoları getir'; }
}

/* Olaylar */
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'fetch') return load(e.target);
  if (e.target.id === 'auth') return submitAuth(e.target);
  const r = readForm();
  if (r.error) return preview();
  const p = draft, i = state.plans.findIndex(x => x.id === p.id);
  p.days = r.days;
  i < 0 ? state.plans.unshift(p) : state.plans[i] = p;
  cur = p.id; tab = 'week'; touch(p); go('plan');
});
document.addEventListener('input', e => {
  if (e.target.id === 'demo-range') { minutes = +e.target.value; $('.demo').classList.remove('intro'); return animate(demo); }
  if (!e.target.closest('#setup')) return;
  const l = e.target.dataset.list;
  if (l !== undefined) {
    const ids = new Set(draft.v.filter(v => v.l === l).map(v => v.id));
    document.querySelectorAll('[name=on]').forEach(x => { if (ids.has(x.value)) x.checked = e.target.checked; });
  }
  preview();
});
document.addEventListener('change', e => {
  if (e.target.id === 'pick') { cur = e.target.value; return go('plan'); }
  const id = e.target.dataset.done;
  if (!id) return;
  const p = plan();
  e.target.checked ? p.done[id] = 1 : delete p.done[id];
  touch(p); keep();
});
const ACCOUNT = {
  account: () => openAccount(),
  login: () => openAccount('login', $('#auth').email.value),
  signup: () => openAccount('signup', $('#auth').email.value),
  'close-account': () => dialog.close(),
  logout: async () => { await logout(); go(state.plans.length ? 'plan' : 'home'); },
  'delete-account': async () => {
    if (!confirm('Hesabın ve buluttaki bütün planların silinsin mi? Bu işlem geri alınamaz.')) return;
    try { await deleteAccount(); go('home'); } catch { alert('Hesap silinemedi. Biraz sonra yeniden dene.'); }
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { go: to, tab: tb, act, v, day: d, week: w } = b.dataset, i = +b.dataset.i;
  if (to) return go(to);
  if (tb) { tab = tb; return keep(); }
  if (w) { week = plus(week, +w); return keep(); }
  if (d) { picked = +d; week = weekStart(plan().days[picked].d); if (tab === 'all') { tab = 'week'; render(); return scrollTo(0, 0); } keep(); if (innerWidth < 900) $('.day').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  if (!act) return;
  if (ACCOUNT[act]) return ACCOUNT[act]();
  const p = plan();
  if (act === 'edit') { draft = structuredClone(p); return go('setup'); }
  if (act === 'delete') { if (confirm('Plan silinsin mi? Bu işlem geri alınamaz.')) { remove(p); tab = 'week'; go('plan'); } return; }
  const back = JSON.stringify(p.days);
  if (act === 'undo') { p.days = JSON.parse(undo); undo = null; }
  else {
    if (act === 'replan') {
      const r = schedule(p.o.mode === 'date' && p.o.end < today() ? { ...p, o: { ...p.o, mode: 'min' } } : p);
      if (r.error) return alert(r.error);
      p.days = r.days; picked = null;
    }
    if (act === 'later') shiftLater(p, i);
    if (act === 'close') closeDay(p, i);
    if (act === 'prev') move(p, i, -1, v);
    if (act === 'next') move(p, i, 1, v);
    undo = back;
  }
  touch(p); animate(keep);
});
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== shown) { shown = today(); picked = null; if (view === 'plan') render(); } });

start(() => { if (view === 'plan') keep(); });
render();
