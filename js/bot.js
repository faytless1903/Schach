// Gegner mit einstellbarer Stärke. Die Engine bewertet alle legalen Züge flach,
// danach entscheidet ein Modell menschlicher Schwächen: Rauschen, Übersehen, Vorlieben.
import { val } from './engine.js';
const T = [ // Elo, Rauschen(cp), P(übersieht etwas), P(sieht Matt in 1), Suchtiefe
  [200, 1300, .60, .10, 1], [400, 330, .46, .40, 1], [600, 200, .28, .60, 1], [800, 148, .195, .76, 2],
  [1000, 105, .125, .88, 3], [1200, 68, .068, .95, 4], [1400, 45, .035, 1, 5], [1600, 30, .018, 1, 6],
  [1800, 21, .008, 1, 7], [2000, 14, .003, 1, 8], [2200, 8, 0, 1, 10], [2400, 3, 0, 1, 12]];
export function profile(elo) {
  elo = Math.max(200, Math.min(2400, elo));
  let i = 0; while (i < T.length - 2 && elo > T[i + 1][0]) i++;
  const a = T[i], b = T[i + 1], f = (elo - a[0]) / (b[0] - a[0]), m = k => a[k] + (b[k] - a[k]) * f;
  return { noise: m(1), blind: m(2), mate1: m(3), depth: Math.round(m(4)), prior: Math.max(0, Math.min(1, (1800 - elo) / 1000)) };
}
const V = { p: 100, n: 310, b: 325, r: 500, q: 900, k: 0 };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const squash = v => 1800 * Math.tanh(Math.max(-5000, Math.min(5000, v)) / 1800);

// Was Menschen „natürlich“ finden, in Centibauern
function prior(c, m, last, weak) {
  let s = 0; const n = c.moveNumber(), end = !/[qQ]/.test(c.fen().split(' ')[0]);
  const rank = m.color === 'w' ? +m.to[1] : 9 - +m.to[1], from = m.color === 'w' ? +m.from[1] : 9 - +m.from[1];
  if (m.captured) s += last && last.to === m.to ? 60 : 25;
  if (m.san.includes('+')) s += 18;
  if (m.promotion) s += m.promotion === 'q' ? 60 : -400;
  if (n <= 12) {
    if (m.isKingsideCastle() || m.isQueensideCastle()) s += 70;
    else if (m.piece === 'k') s -= 70;
    if (m.piece === 'p') s += 'de'.includes(m.to[0]) && from === 2 ? (n < 4 ? 55 : 25) : 'ah'.includes(m.to[0]) ? -20 : 'fg'.includes(m.to[0]) ? -15 : 0;
    if ('nb'.includes(m.piece)) s += from === 1 ? 38 : -12;
    if (m.piece === 'n' && 'ah'.includes(m.to[0])) s -= 40;
    if (m.piece === 'q') s -= weak > .9 ? 10 : 35;
    if (m.piece === 'r') s -= 35;
  } else if (end) { if (m.piece === 'p') s += 12 * Math.max(0, rank - 3); if (m.piece === 'k') s += 8; }
  return s;
}
export function pickMove(chess, lines, elo, rng = Math.random) {
  const p = profile(elo), legal = chess.moves({ verbose: true }), us = chess.turn(), them = us === 'w' ? 'b' : 'w';
  const hist = chess.history({ verbose: true }), last = hist[hist.length - 1];
  const byU = new Map(legal.map(m => [m.lan, m]));
  const L = lines.filter(l => byU.has(l.pv[0])).map(l => ({ m: byU.get(l.pv[0]), v: val(l), mate: l.mate }));
  if (!L.length) return legal[Math.floor(rng() * legal.length)];
  if (L.length === 1) return L[0].m;
  const m1 = L.find(x => x.mate === 1);
  if (m1 && rng() < p.mate1) return m1.m;
  const blind = rng() < p.blind;
  let best = null, bs = -1e9;
  for (const x of L) {
    if (m1 && x.mate === 1) continue;                       // bewusst übersehen
    const m = x.m; let s;
    if (blind) {                                            // spielt nach dem ersten Eindruck
      s = m.captured ? V[m.captured] * .7 : 0;
      const def = chess.attackers(m.to, them).length;
      if (def && rng() < .72) {
        const cheap = chess.attackers(m.to, them).some(q => V[chess.get(q).type] < V[m.piece] && chess.get(q).type !== 'k');
        const own = chess.attackers(m.to, us).length > (m.piece === 'p' ? 0 : 1);
        if (cheap || !own) s -= V[m.piece];
      }
      if (chess.attackers(m.from, them).length && rng() < .5) s += 60;
      s += squash(x.v) * .12 + prior(chess, m, last, 1) * 1.4 + gauss(rng) * 70;
    } else s = squash(x.v) + prior(chess, m, last, p.prior) * p.prior + gauss(rng) * p.noise;
    if (s > bs) { bs = s; best = m; }
  }
  return best || m1.m;
}
export const botSearch = elo => { const d = profile(elo).depth; return { depth: d, multipv: elo > 2000 ? 24 : 500 }; };
