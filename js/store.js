// Speicher: sofort lokal im Browser, zusätzlich in Supabase, wenn man angemeldet ist (geräteübergreifend)
import { collection } from './cloud.js';
const L = { get(k, d) { try { return JSON.parse(localStorage.getItem('sgc.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sgc.' + k, JSON.stringify(v)); } catch {} } };
export const DEF = { start: 600, elo: 600, auto: true, side: 'w', mode: 'learn', tc: 0, pause: true, bar: true, board: 'arc', pieces: 'arc', look: 'arc', ts: 0 };
const look = c => (c.look === 'arc' ? c : { ...c, look: 'arc', board: 'arc', pieces: 'arc' }); // alte Einstellung einmal auf die neue Optik umstellen
export const S = { cfg: { ...DEF, ...look(L.get('cfg', {})) }, games: L.get('games', []), cur: L.get('cur', null), drill: L.get('drill', {}), cc: L.get('cc', null), raw: L.get('raw', []), online: false };
// So viele Partien wie sicher in den Browser passen (rund 2 MB); das Rating bleibt über die Kurzliste richtig
export function keepGames() {
  L.set('led', ledger()); const old = S.games.length - 40, a = S.games.map((g, i) => (i < old ? { ...g, moves: g.moves.map(({ alt, reply, ...m }) => (m.mot || m.by === 'b' || !/^(inaccuracy|mistake|miss|blunder)$/.test(m.cls) ? m : { ...m, alt, reply })) } : g)).map(g => JSON.stringify(g));
  let n = a.reduce((t, x) => t + x.length, 0); while (n > 2e6 && a.length > 40) n -= a.shift().length; try { localStorage.setItem('sgc.games', '[' + a.join(',') + ']'); } catch { L.set('games', S.games.slice(-40)); }
}
const ledger = () => { const m = new Map((L.get('led', [])).map(x => [x.id, x])); for (const g of S.games) if (g.mode === 'rated' && g.res != null) m.set(g.id, { id: g.id, ts: g.ts, elo: g.elo, res: g.res, ...(g.auto ? { a: 1 } : {}) }); return [...m.values()].sort((a, b) => a.ts - b.ts); };
let col = null; const pend = new Map(); let busy = false;
let retry; async function flush() {
  if (!col || busy) return; busy = true;
  while (pend.size) {
    const [id, v] = pend.entries().next().value; pend.delete(id);
    try { v === null ? await col.doc(id).delete() : await col.doc(id).set(v); }
    catch { if (!pend.has(id)) pend.set(id, v); clearTimeout(retry); retry = setTimeout(flush, 20000); break; } // offline: später erneut
  }
  busy = false;
}
addEventListener('online', () => flush());
const push = (id, v) => { if (S.online || !col) pend.set(id, v === null ? null : JSON.parse(JSON.stringify(v))); if (S.online) flush(); };
export function saveCfg() { S.cfg.ts = Date.now(); L.set('cfg', S.cfg); push('cfg', S.cfg); }
export function saveCur(g) { S.cur = g ? JSON.parse(JSON.stringify({ ...g, saved: Date.now() })) : { none: true, saved: Date.now() }; L.set('cur', S.cur); push('cur', S.cur); }
export function saveGame(g) { const c = JSON.parse(JSON.stringify(g)); const i = S.games.findIndex(x => x.id === g.id); if (i < 0) S.games.push(c); else S.games[i] = c; S.games.sort((a, b) => a.ts - b.ts); keepGames(); push('g_' + g.id, c); }
export function saveDrill() { S.drill.ts = Date.now(); L.set('drill', S.drill); push('drill', S.drill); }
export function saveCC(c) { S.cc = { ...c, ts: Date.now() }; L.set('cc', S.cc); push('cc', S.cc); } // chess.com-Name und Ratings
export function saveRaw(r) { S.raw = r; L.set('raw', r); } // noch nicht ausgewertete Partien, nur auf diesem Gerät
// Vor dem Abmelden: Ist wirklich alles hochgeladen?
export async function secured() {
  if (!S.online) await connect(() => {}); if (!S.online) return false; flush(); for (let i = 0; i < 40 && (pend.size || busy); i++) await new Promise(r => setTimeout(r, 200)); return !pend.size && !busy;
}
export async function connect(onSync) {
  try {
    const c = await collection(); if (!c) return; const snap = await c.get();
    const have = new Set();
    for (const d of snap.docs) {
      const v = JSON.parse(JSON.stringify(d.data())); have.add(d.id);
      if (d.id === 'cfg') { if ((v.ts || 0) > (S.cfg.ts || 0)) S.cfg = { ...DEF, ...look(v) }; }
      else if (d.id === 'cur') { if ((v.saved || 0) > (S.cur?.saved || 0)) S.cur = v; }
      else if (d.id === 'cc') { if ((v.ts || 0) > (S.cc?.ts || 0)) S.cc = v; }
      else if (d.id === 'drill') { if ((v.ts || 0) > (S.drill.ts || 0)) S.drill = v; }
      else if (d.id.startsWith('g_') && !S.games.some(g => g.id === v.id)) S.games.push(v);
    }
    S.games.sort((a, b) => a.ts - b.ts); col = c; S.online = true;
    for (const g of S.games) if (!have.has('g_' + g.id)) pend.set('g_' + g.id, JSON.parse(JSON.stringify(g)));
    const at = Object.fromEntries(snap.docs.map(d => [d.id, d.data()])), newer = (id, v, k) => { if (v?.[k] && v[k] > (at[id]?.[k] || 0)) pend.set(id, JSON.parse(JSON.stringify(v))); };
    newer('cfg', S.cfg, 'ts'); newer('drill', S.drill, 'ts'); newer('cc', S.cc, 'ts'); newer('cur', S.cur, 'saved');
    L.set('cfg', S.cfg); keepGames(); L.set('cur', S.cur); L.set('drill', S.drill); L.set('cc', S.cc);
    flush(); onSync();
  } catch (e) { console.warn('Kein Online-Speicher', e); }
}
// Eigenes Rating wird aus den gewerteten Partien berechnet
export function ratings() {
  let r = S.cfg.start, n = 0, run = 0, last; const h = [{ r, ts: 0 }];
  for (const g of ledger()) {
    run = g.res === last && g.res !== .5 ? run + 1 : 1; last = g.res;
    // Passender Gegner und dreimal dasselbe Ergebnis: Das Rating liegt daneben und darf doppelt so schnell nachziehen
    const e = 1 / (1 + 10 ** ((g.elo - r) / 400)), k = (n < 10 ? 48 : 28) * (g.a && run > 2 ? 2 : 1);
    r = Math.max(100, Math.round(r + k * (g.res - e))); n++; h.push({ r, ts: g.ts, id: g.id });
  }
  return h;
}
export const rating = () => ratings().at(-1).r;

// Stärke des nächsten Bots: passend zum eigenen Rating oder selbst gewählt
export const botElo = () => (S.cfg.auto ? Math.max(200, Math.min(2400, Math.round(rating() / 10) * 10)) : S.cfg.elo);
