// Fehlerstatistik: Was kostet dich am meisten, in welcher Phase, und was hilft dagegen?
import { Chess } from './chess.js';
import { explain, MOT, BAD, W } from './insight.js';
const ISBAD = c => BAD.has(c) || c === 'inaccuracy';
// Ältere Partien haben noch keine Ursache gespeichert: aus den Varianten nachrechnen
function cause(g, i, m) {
  if (m.mot) return m.mot;
  try {
    const fen = i ? g.moves[i - 1].fen : g.fen0, c = new Chess(fen), mv = c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] }), av = g.color === 'w' ? m.v : -m.v;
    let prev = null; if (i) { const b = new Chess(i > 1 ? g.moves[i - 2].fen : g.fen0), u = g.moves[i - 1].uci, x = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); prev = { to: x.to, captured: x.captured }; }
    const before = m.alt?.length ? m.alt.map((l, k) => (k || !m.best?.length || l.pv[0] !== m.best[0] ? l : { ...l, pv: m.best })) : m.best?.length ? [{ pv: m.best, cp: 0 }] : [], reply = m.reply?.length ? { pv: m.reply, cp: -av, mate: av <= -9000 ? 10000 + av : null } : null;
    const ex = explain({ fen, move: mv, before, reply, afterV: av, prev, cls: m.cls, ply: i, sans: g.moves.slice(0, i + 1).map(x => x.san) }); m.note = ex.note; m.sol = ex.solution; return (m.mot = ex.mot || 'stellung'); // Text und Ursache müssen zusammenpassen
  } catch { return 'stellung'; }
}
const heavy = fen => [...fen.split(' ')[0]].reduce((s, ch) => s + (/[nbrq]/i.test(ch) ? W[ch.toLowerCase()] : 0), 0);
const phase = (fen, ply) => (heavy(fen) <= 26 ? 'end' : ply < 20 ? 'open' : 'mid');
export const PHASE = { open: 'Eröffnung', mid: 'Mittelspiel', end: 'Endspiel' };
export function analyse(games) {
  const gs = games.filter(g => g.moves.some(m => m.by === 'u' && m.cls)), err = [], ph = { open: [0, 0], mid: [0, 0], end: [0, 0] }; let lead = 0, won = 0;
  for (const g of gs) {
    let up = false;
    g.moves.forEach((m, i) => {
      const you = g.color === 'w' ? m.v : -m.v; if (you >= 300) up = true; if (m.by !== 'u' || !m.cls) return;
      const p = phase(m.fen, i); ph[p][0] += m.loss || 0; ph[p][1]++;
      if (ISBAD(m.cls)) err.push({ g, ply: i + 1, m, cls: m.cls, loss: m.loss || .05, mot: cause(g, i, m), phase: p });
    });
    (g.slips || []).forEach((s, si) => { // zurückgenommene Fehler
      if (!s.mot || g.moves.some((m, i) => m.uci === s.uci && (i ? g.moves[i - 1].fen : g.fen0) === s.fen)) return; const f = s.fen.split(' '), p = phase(s.fen, f[5] * 2 - (f[1] === 'w' ? 2 : 1)), loss = s.loss || .15;
      ph[p][0] += loss; ph[p][1]++; err.push({ g, cls: s.cls, loss, mot: s.mot, phase: p, back: true, si });
    });
    if (up) { lead++; if (g.res === 1) won++; }
  }
  const total = err.reduce((a, e) => a + e.loss, 0) || 1, by = {};
  for (const e of err) { const b = (by[e.mot] ||= { mot: e.mot, n: 0, loss: 0, ex: [] }); b.n++; b.loss += e.loss; b.ex.push(e); }
  const list = Object.values(by).map(b => ({ ...b, pct: Math.round(b.loss / total * 100), ex: b.ex.sort((a, z) => z.loss - a.loss).slice(0, 3) })).sort((a, b) => b.loss - a.loss);
  const cnt = a => a.length ? err.filter(e => BAD.has(e.cls) && a.includes(e.g)).length / a.length : 0, k = Math.min(10, Math.floor(gs.length / 2)), now = gs.slice(-k), old = gs.slice(-2 * k, -k);
  const op = {}; for (const g of gs) if (g.op) { const n = g.op.split(':')[0], o = (op[n] ||= { name: n, n: 0, s: 0, a: [] }); o.n++; o.s += g.res ?? 0; if (g.acc?.u != null) o.a.push(g.acc.u); }
  return {
    games: gs.length, errors: err.length, list, focus: list.filter(b => b.mot !== 'stellung').slice(0, 3),
    phases: Object.entries(ph).filter(([, x]) => x[1] >= 5).map(([k, x]) => ({ k, name: PHASE[k], avg: x[0] / x[1] })), lead, won,
    trend: k >= 3 ? { now: cnt(now), old: cnt(old), k } : null, openings: Object.values(op).filter(o => o.n > 1).sort((a, b) => b.n - a.n).slice(0, 5),
  };
}
export { MOT };
