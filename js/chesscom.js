// chess.com: öffentliche Partien und Ratings lesen (Published-Data API, ohne Schlüssel) und mit Stockfish auswerten
import { Chess } from './chess.js';
import { val } from './engine.js';
import { opening } from './openings.js';
import { BAD, classify, explain, accuracy, playLine } from './insight.js';
const API = 'https://api.chess.com/pub/player/', START = new Chess().fen();
// Benutzername aus Link oder Eingabe
export function userOf(t) {
  t = t.trim().replace(/^@/, ''); if (/^[\w-]{2,30}$/.test(t)) return t;
  const m = t.match(/chess\.com\/(?:[a-z]{2}(?:[_-][A-Za-z]{2})?\/)?(?:member|players?|games\/archive|stats\/(?:overview|puzzles|(?:live|daily)\/[\w-]+))\/([\w-]{2,30})/i); return m ? m[1] : null;
}
async function get(url) {
  let r; try { r = await fetch(url); } catch { throw Error(navigator.onLine === false ? 'Keine Internetverbindung.' : 'chess.com antwortet gerade nicht. Versuch es später noch einmal.'); }
  if (r.status === 404) throw Error('404'); if (r.status === 429) throw Error('chess.com bremst gerade. Versuch es in ein paar Minuten noch einmal.');
  if (!r.ok) throw Error(`chess.com meldet einen Fehler (${r.status}). Versuch es später noch einmal.`); return r.json();
}
const WHY = { checkmated: 'Schachmatt', resigned: 'Aufgegeben', timeout: 'Zeit abgelaufen', abandoned: 'Partie verlassen', agreed: 'Remis vereinbart', repetition: 'Dreimalige Stellungswiederholung', stalemate: 'Patt', insufficient: 'Zu wenig Material', '50move': '50-Züge-Regel', timevsinsufficient: 'Zeit abgelaufen, zu wenig Material' };
function convert(x, u) {
  if (x.rules !== 'chess' || !x.pgn || /\[SetUp "1"\]/.test(x.pgn)) return null;
  const color = x.white.username.toLowerCase() === u ? 'w' : 'b', me = color === 'w' ? x.white : x.black, op = color === 'w' ? x.black : x.white, c = new Chess();
  try { c.loadPgn(x.pgn); } catch { return null; } const h = c.history({ verbose: true }); if (h.length < 6) return null;
  const w = x.white.result === 'win' ? 1 : x.black.result === 'win' ? 0 : .5;
  return { id: 'cc' + x.url.split('/').pop(), url: x.url, ts: x.end_time * 1000, mode: 'cc', color, elo: op.rating, opp: op.username, my: me.rating, kind: x.time_class, fen0: START, over: true, white: w, res: color === 'w' ? w : 1 - w, why: WHY[me.result === 'win' ? op.result : me.result] || 'Beendet',
    op: opening(h.map(m => m.san)).name, moves: h.map(m => ({ san: m.san, uci: m.lan, fen: m.after, by: m.color === color ? 'u' : 'b', v: 0 })), slips: [], raw: true };
}
// Ratings und die neuesten Partien holen; nacheinander, wie chess.com es verlangt
export async function load(name, have, max = 30) {
  const u = name.toLowerCase(); let st; try { st = await get(API + u + '/stats'); } catch (e) { throw e.message === '404' ? Error(`Den Benutzer „${name}“ gibt es bei chess.com nicht.`) : e; }
  const r = {}; for (const k of ['rapid', 'blitz', 'bullet', 'daily']) if (st['chess_' + k]?.last) r[k] = st['chess_' + k].last.rating;
  let ar = []; try { ar = (await get(API + u + '/games/archives')).archives || []; } catch (e) { if (e.message !== '404') throw e; }
  const out = []; let n = 0; for (const a of ar.reverse().slice(0, 6)) { let m; try { m = (await get(a)).games || []; } catch (e) { if (e.message === '404') continue; throw e; }
    for (const x of m.reverse()) { if (n >= max) break; const id = 'cc' + x.url?.split('/').pop(); if (have(id)) { n++; continue; } const g = convert(x, u); if (g) { out.push(g); n++; } } if (n >= max) break; }
  return { r, games: out };
}
// Die Texte sprechen sonst aus Sicht des Coachs als Gegner
const NEU = [[/Jetzt kann ich dich/g, 'Jetzt kann dich der Gegner'], [/und hole mir danach/g, 'und holt sich danach'], [/Ich spiele als Nächstes (\S+) und gewinne/g, 'Der Gegner spielt als Nächstes $1 und gewinnt'], [/Ich spiele/g, 'Der Gegner spielt'], [/Ich habe/g, 'Der Gegner hat'], [/Ich kann/g, 'Der Gegner kann'], [/Danach kann ich/g, 'Danach kann der Gegner'], [/was ich als Nächstes angreife/g, 'was er als Nächstes angreift'], [/über die ich angreifen/g, 'über die der Gegner angreifen'], [/öffnet mir/g, 'öffnet dem Gegner'], [/eher mir/g, 'eher dem Gegner'], [/gibt mir/g, 'gibt dem Gegner'], [/\bmeine Dame/g, 'die Dame'], [/(^|[^r] )mein (Bauer|Springer|Läufer|Turm|König)/g, '$1der $2'], [/\bMein (Damenzug|Turmzug)/g, 'Der $1']];
export const neutral = s => NEU.reduce((t, [a, b]) => t.replace(a, b), s || '');
// Partie Zug für Zug bewerten. wait: hält an, solange gespielt wird
const CACHE = new Map(), K = 'sgc.an'; // angefangene Auswertung überlebt das Schließen der App
const merk = (id, L) => { try { localStorage.setItem(K, JSON.stringify({ id, L: L.map(x => x.map(l => ({ ...l, pv: l.pv.slice(0, 12) }))) })); } catch { /* Speicher voll: dann eben von vorn */ } };
const hole = id => { try { const x = JSON.parse(localStorage.getItem(K)); return x?.id === id && Array.isArray(x.L) ? x.L : []; } catch { return []; } };
export async function study(g, eng, wait, onProg = () => {}) {
  const L = CACHE.get(g.id) || hole(g.id); CACHE.set(g.id, L); const M = g.moves, U = M.map(m => m.uci), sans = M.map(m => m.san), end = new Chess(M.at(-1).fen);
  const last = end.isCheckmate() ? 'mate' : end.isGameOver() ? 'draw' : null;
  for (let i = L.length; i <= M.length; i++) { await wait(); if (i === M.length && last) break;
    L[i] = (await eng.search({ fen: START, moves: U.slice(0, i), multipv: M[i]?.by === 'u' ? 3 : 2, depth: eng.slow ? 8 : 12, movetime: 700 })).lines; onProg(i / M.length); if (i % 6 === 5) merk(g.id, L); }
  const g2 = JSON.parse(JSON.stringify(g)); delete g2.raw; const c = new Chess(); g2.slips = [];
  g2.moves.forEach((m, i) => {
    const fen = c.fen(), legal = c.moves().length, mv = c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] }), before = L[i] || [], reply = i + 1 === M.length && last ? null : L[i + 1]?.[0], av = reply ? -val(reply) : i + 1 === M.length && last === 'mate' ? 9999 : 0;
    m.v = mv.color === 'w' ? av : -av; const p = i ? playLine(i > 1 ? M[i - 2].fen : START, [U[i - 1]], 1)[0] : null, prev = p && { to: p.to, captured: p.captured }, s = sans.slice(0, i + 1);
    const k = classify({ fen, before, afterV: av, reply, move: mv, book: opening(s).book, legalCount: legal, prev }); m.cls = k.cls; m.loss = +k.loss.toFixed(4); m.best = before[0]?.pv.slice(0, 7);
    if (m.by !== 'u') return;
    const ex = explain({ fen, move: mv, before, reply, afterV: av, prev, cls: k.cls, ply: i, sans: s }); Object.assign(m, { note: neutral(ex.note), sol: neutral(ex.solution), mot: ex.mot, reply: reply?.pv.slice(0, 7), alt: before.slice(0, 3).map(l => ({ pv: l.pv.slice(0, 5), cp: l.cp, mate: l.mate })) });
    if (BAD.has(k.cls)) g2.slips.push({ fen, uci: m.uci, best: m.best, cls: k.cls, note: m.note, sol: m.sol, mot: ex.mot, loss: m.loss });
  });
  g2.acc = { u: accuracy(g2.moves, 'u'), b: accuracy(g2.moves, 'b') }; CACHE.delete(g.id); localStorage.removeItem(K); return g2;
}
