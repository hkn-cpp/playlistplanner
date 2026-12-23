// shortcut: YouTube'un kendi sayfasının kullandığı resmi olmayan uç; YouTube değiştirir ya da engellerse YouTube Data API anahtarına geç.
const API = 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const CLIENT = { clientName: 'WEB', clientVersion: '2.20261201.00.00', hl: 'tr', gl: 'TR' };
const MAX_PAGES = 20;

function* find(o, key) {
  if (!o || typeof o !== 'object') return;
  for (const [k, v] of Object.entries(o)) {
    if (k === key) yield v;
    yield* find(v, key);
  }
}
const text = x => x?.simpleText ?? x?.content ?? x?.runs?.map(r => r.text).join('') ?? '';
const seconds = t => /^\d+(:\d\d){1,2}$/.test(t || '') ? t.split(':').reduce((a, n) => a * 60 + +n, 0) : 0;

// Süresi olmayanlar (canlı, gizli, silinmiş) plana giremez.
export function parse(json) {
  const videos = [];
  for (const v of find(json, 'playlistVideoRenderer'))
    videos.push({ id: v.videoId, t: text(v.title), s: +v.lengthSeconds || seconds(text(v.lengthText)) });
  for (const v of find(json, 'lockupViewModel')) {
    if (v.contentType && v.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') continue;
    const badge = [...find(v.contentImage, 'thumbnailBadgeViewModel')].map(b => seconds(b.text)).find(Boolean);
    videos.push({ id: v.contentId, t: text(v.metadata?.lockupMetadataViewModel?.title), s: badge || 0 });
  }
  const tokens = ['continuationItemRenderer', 'continuationItemViewModel'].flatMap(k => [...find(json, k)]).flatMap(c => [...find(c, 'token')]);
  return { videos, next: tokens.at(-1), title: find(json, 'playlistMetadataRenderer').next().value?.title || '' };
}

async function browse(body) {
  const r = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ context: { client: CLIENT }, ...body }),
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 400 || r.status === 404) return null;
  if (!r.ok) throw Error('YouTube ' + r.status);
  return parse(await r.json());
}

export default async function handler(req, res) {
  const id = String(req.query.id || '');
  if (!/^(PL|UU|FL|OL)[\w-]{10,60}$/.test(id)) return res.status(400).json({ error: 'gecersiz' });
  try {
    const seen = new Map();
    let page = await browse({ browseId: 'VL' + id }), skipped = 0, n = 0;
    const title = page?.title || 'Playlist';
    while (page) {
      const before = seen.size;
      for (const v of page.videos) {
        if (!/^[\w-]{11}$/.test(v.id || '') || seen.has(v.id)) continue;
        if (!v.s) skipped++;
        seen.set(v.id, v);
      }
      if (!page.next || seen.size === before || ++n >= MAX_PAGES) break;
      page = await browse({ continuation: page.next });
      if (!page) throw Error('Devam sayfası alınamadı');
    }
    const videos = [...seen.values()].filter(v => v.s);
    if (!videos.length) return res.status(404).json({ error: 'bos' });
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    res.status(200).json({ id, title, videos, skipped });
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: 'youtube' });
  }
}
