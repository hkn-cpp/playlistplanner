// Planlar önce tarayıcıya yazılır; giriş yapılmışsa buluta da gönderilir. Çakışmada son değişen plan kalır.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const PLANS = 'playlist-planlari', META = 'playlist-planlari-esitleme', SESSION = 'playlist-planlari-oturum';
const read = (k, empty) => { try { return JSON.parse(localStorage.getItem(k)) ?? empty; } catch { return empty; } };
const write = (k, v) => {
  try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); state.saved = true; }
  catch { state.saved = false; }
};
const noMeta = () => ({ owner: null, dirty: {}, del: {} });

export const state = { plans: read(PLANS, []), saved: true, cloud: '', user: null };
let meta = read(META, noMeta()), ses = read(SESSION, null), timer, busy = false, again = false, onChange = () => {};
state.user = ses?.email ?? null;

const persist = () => { write(PLANS, state.plans); write(META, meta); };
const setSession = j => {
  ses = j && { a: j.access_token, r: j.refresh_token, exp: Date.now() + j.expires_in * 1000, id: j.user.id, email: j.user.email };
  state.user = ses?.email ?? null;
  write(SESSION, ses);
};
const later = ms => { clearTimeout(timer); timer = setTimeout(sync, ms); };

export function touch(p) {
  p.u = Math.max(Date.now(), (p.u || 0) + 1);
  meta.dirty[p.id] = 1;
  persist();
  if (ses) later(600);
}
export function remove(p) {
  state.plans = state.plans.filter(x => x !== p);
  delete meta.dirty[p.id];
  if (meta.owner) meta.del[p.id] = 1;
  persist();
  if (ses) later(0);
}

const token = (type, body) => fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${type}`, {
  method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

async function rest(path, opt = {}) {
  if (Date.now() > ses.exp - 60000) {
    ses = read(SESSION, null) || ses; // başka sekme yenilemiş olabilir
    if (Date.now() > ses.exp - 60000) {
      const q = await token('refresh_token', { refresh_token: ses.r });
      if ([400, 401, 403].includes(q.status)) { setSession(null); throw { msg: 'Oturumun süresi doldu. Yeniden giriş yap.' }; }
      if (!q.ok) throw Error(q.status);
      const j = await q.json();
      if (j.user?.id !== ses.id) { setSession(null); throw { msg: 'Oturumun değişti. Yeniden giriş yap.' }; }
      setSession(j);
    }
  }
  const q = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opt, headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + ses.a, 'Content-Type': 'application/json', ...opt.headers },
  });
  if (q.status === 401) { setSession(null); throw { msg: 'Oturumun süresi doldu. Yeniden giriş yap.' }; }
  if (!q.ok) {
    const text = await q.text();
    if (text.includes('plan_limit')) throw { msg: 'Hesabında en çok 30 plan durabilir. Yeni planı kaydetmek için eski bir planı sil.' };
    throw Error(q.status + ' ' + text);
  }
  return q;
}

export async function sync() {
  if (!ses || ses.id !== meta.owner) return; // başka hesabın listesiyle eşitlemek yerel planları silerdi
  if (busy) { again = true; return; }
  busy = true; again = false; clearTimeout(timer);
  try {
    const remote = Object.fromEntries((await (await rest('plans?select=id,u')).json()).map(r => [r.id, r.u]));
    for (const id of Object.keys(meta.del)) {
      if (id in remote) await rest('plans?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
      delete remote[id]; delete meta.del[id];
    }
    const pull = Object.keys(remote).filter(id => !state.plans.some(p => p.id === id));
    for (const p of [...state.plans]) {
      const r = remote[p.id];
      if (meta.dirty[p.id] && !(r > p.u)) {
        const u = p.u;
        await rest('plans?on_conflict=user_id,id', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ user_id: ses.id, id: p.id, u, data: p }),
        });
        if (p.u === u) delete meta.dirty[p.id];
      } else if (r === undefined) state.plans = state.plans.filter(x => x !== p); // başka cihazda silinmiş
      else if (r !== p.u) { delete meta.dirty[p.id]; pull.push(p.id); }
    }
    if (pull.length) {
      const rows = await (await rest(`plans?select=id,data&id=in.(${pull.map(id => `"${encodeURIComponent(id)}"`)})`)).json();
      for (const { id, data } of rows) {
        if (meta.dirty[id] || meta.del[id]) continue;
        const i = state.plans.findIndex(p => p.id === id);
        i < 0 ? state.plans.push(data) : state.plans[i] = data;
      }
    }
    state.cloud = '';
  } catch (e) {
    console.error(e);
    state.cloud = e.msg || 'Buluta kaydedilemedi. Bağlantı gelince yeniden denenecek.';
    if (!e.msg) later(30000);
  }
  if (ses) persist();
  busy = false;
  onChange();
  if (again) sync();
}

export async function login(email, password) {
  const q = await token('password', { email, password });
  if (!q.ok) throw { msg: q.status === 400 ? 'E-posta ya da şifre yanlış.' : q.status === 429 ? 'Çok fazla deneme yapıldı. Biraz bekleyip yeniden dene.' : 'Giriş yapılamadı. Biraz sonra yeniden dene.' };
  const j = await q.json();
  if (meta.owner && meta.owner !== j.user.id) { state.plans = []; meta = noMeta(); } // önceki hesabın planları karışmasın
  if (!meta.owner) for (const p of state.plans) { p.u ||= 1; meta.dirty[p.id] = 1; }
  meta.owner = j.user.id;
  setSession(j);
  persist();
  await sync();
}
const SIGNUP = {
  exists: 'Bu e-postayla bir hesap var. Giriş yapmayı dene.', email: 'E-posta adresini kontrol et.',
  password: 'Şifre 8 ile 72 karakter arasında olmalı ve kolay tahmin edilmemeli.', limit: 'Bu bağlantıdan çok fazla hesap açıldı. Bir saat sonra yeniden dene.',
};
export async function signup(email, password) {
  const q = await fetch(`${SUPABASE_URL}/functions/v1/kayit`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  if (!q.ok) throw { msg: SIGNUP[(await q.json().catch(() => ({}))).code] || 'Hesap açılamadı. Biraz sonra yeniden dene.' };
  await login(email, password);
}
const forget = () => { clearTimeout(timer); setSession(null); state.plans = []; meta = noMeta(); state.cloud = ''; persist(); };
export async function logout() {
  await sync();
  if (Object.keys(meta.dirty).length && !confirm('Bazı değişiklikler buluta kaydedilemedi. Çıkış yaparsan silinirler. Yine de çıkılsın mı?')) return;
  if (ses) fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + ses.a } }).catch(() => {});
  forget();
}
export async function deleteAccount() {
  await rest('rpc/delete_account', { method: 'POST', body: '{}' });
  forget();
}

export function start(fn) {
  onChange = fn;
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  addEventListener('storage', e => {
    if (![PLANS, META, SESSION].includes(e.key)) return;
    state.plans = read(PLANS, []); meta = read(META, noMeta()); ses = read(SESSION, null); state.user = ses?.email ?? null;
    fn();
  });
  sync();
}
