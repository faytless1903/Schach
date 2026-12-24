// Versteht einen Zug: Einstufung, Grund, bessere Idee. Alles auf Basis der Engine-Varianten.
import { Chess } from './chess.js';
import { val, winP } from './engine.js';
export const W = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const NAME = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const AKK = { p: 'einen Bauern', n: 'einen Springer', b: 'einen Läufer', r: 'einen Turm', q: 'die Dame' };
const DEIN = { p: 'Dein Bauer', n: 'Dein Springer', b: 'Dein Läufer', r: 'Dein Turm', q: 'Deine Dame', k: 'Dein König' };
const MEIN = { p: 'mein Bauer', n: 'mein Springer', b: 'mein Läufer', r: 'mein Turm', q: 'meine Dame', k: 'mein König' };
export const pieceName = t => NAME[t];
export const de = s => s.replace(/[NBRQ]/g, c => ({ N: 'S', B: 'L', R: 'T', Q: 'D' })[c]);
export const CLS = {
  book: ['Buchzug', '≡', '#b58d63'], best: ['Bester Zug', '★', '#7fb04c'], great: ['Starker Zug', '!', '#5b97c4'],
  excellent: ['Ausgezeichnet', '✓', '#7fb04c'], good: ['Gut', '✓', '#8aa67a'], forced: ['Erzwungen', '→', '#9a968c'],
  inaccuracy: ['Ungenauigkeit', '?!', '#eabb3c'], mistake: ['Fehler', '?', '#ee8f3a'], miss: ['Verpasste Chance', '×', '#ee6b5c'], blunder: ['Patzer', '??', '#e5443b'],
};
export const BAD = new Set(['mistake', 'miss', 'blunder']);
const other = c => (c === 'w' ? 'b' : 'w');
const parse = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export function playLine(fen, pv, n = 6) {
  const c = new Chess(fen), out = [];
  for (const u of (pv || []).slice(0, n)) { try { out.push(c.move(parse(u))); } catch { break; } }
  return out;
}
// Materialveränderung aus Sicht von us, endet in ruhiger Stellung
export function swing(fen, pv, us, min = 4, max = 12) {
  let s = 0; const l = playLine(fen, pv, max);
  for (let i = 0; i < l.length; i++) {
    const m = l[i]; if (i >= min && !m.captured && !l[i - 1]?.captured && !l[i + 1]?.captured) break;
    const g = (m.captured ? W[m.captured] : 0) + (m.promotion ? W[m.promotion] - 1 : 0);
    s += m.color === us ? g : -g;
  }
  return s;
}
// Schlagabtausch auf einem Feld: Was gewinnt die Seite am Zug dort bestenfalls?
function see(c, sq) {
  const ms = c.moves({ verbose: true }).filter(m => m.to === sq && m.captured); if (!ms.length) return 0;
  const m = ms.sort((a, b) => (W[a.piece] || 99) - (W[b.piece] || 99))[0], n = new Chess(m.after);
  return Math.max(0, W[m.captured] - see(n, sq));
}
export const seeMove = m => (m.captured ? W[m.captured] : 0) - see(new Chess(m.after), m.to);
// Welche wertvollen Ziele greift die Figur auf sq an?
function targets(c, sq) {
  const p = c.get(sq); if (!p) return [];
  const o = other(p.color), out = [];
  for (const row of c.board()) for (const x of row) if (x && x.color === o && c.attackers(x.square, p.color).includes(sq)) {
    const safe = c.attackers(x.square, o).length > 0;
    if (x.type === 'k' || W[x.type] > W[p.type] || (!safe && x.type !== 'p')) out.push(x);
  }
  return out;
}
const join = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' und ' + a.at(-1) : a[0];
const DEN = { p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' };
const reach = (c, sq) => { let n = 0; for (let f = 0; f < 8; f++) for (let r = 1; r < 9; r++) if (c.attackers('abcdefgh'[f] + r, c.get(sq).color).includes(sq)) n++; return n; };
const mid = sq => Math.abs(sq.charCodeAt(0) - 100.5) + Math.abs(+sq[1] - 4.5);
// Rettet der Zug eine angegriffene Figur auf ein sicheres Feld?
const rescues = (b, m) => { if (W[m.piece] < 3 || seeMove(m) < 0) return false; const foe = other(m.color), at = b.attackers(m.from, foe); return at.length > 0 && (!b.attackers(m.from, m.color).length || at.some(s => W[b.get(s).type] < W[m.piece] && b.get(s).type !== 'k')); };
// Warum ist dieser Zug gut? Satzteil ohne Subjekt, z. B. „gewinnt einen Springer“; leer, wenn nichts Wahres zu sagen ist
// o: {mate, cp} aus Sicht des Ziehenden, prev = vorheriger Zug {to, captured}
export function reason(fen, pv, { mate, cp, prev } = {}) {
  const l = playLine(fen, pv, 12); if (!l.length) return '';
  const m = l[0], b = new Chess(fen), us = m.color, a = new Chess(m.after), foe = other(us);
  if (a.isCheckmate()) return 'setzt matt';
  if (mate > 0 && mate <= 6) return `führt zu Matt in ${mate}`;
  const lost = mate < 0 || cp < -700, back = prev?.captured && prev.to === m.to, g = seeMove(m), long = l.length >= 3;
  const sw = swing(fen, pv, us) - (back ? W[prev.captured] : 0);
  if (m.promotion) return 'wandelt den Bauern um';
  if (back && (sw <= 0 || lost)) return 'schlägt zurück';
  if (!lost && m.captured && sw >= 1 && g >= 1) return `gewinnt ${sw >= W[m.captured] && g >= W[m.captured] ? AKK[m.captured] : 'Material'}`;
  const t = targets(a, m.to), safe = g >= 0;
  if (!lost && t.length >= 2 && safe && sw >= 2) return `greift ${t.length} Ziele gleichzeitig an (Gabel gegen ${join(t.slice(0, 3).map(x => NAME[x.type] + ' ' + x.square))})`;
  if (!lost && sw >= 2 && long) return 'gewinnt in der Folge Material';
  if (b.inCheck() && !m.captured) return 'wehrt das Schach ab';
  if (m.captured) return l[1]?.to === m.to && g === 0 ? 'tauscht ab' : `schlägt ${AKK[m.captured]}`;
  if (!safe || sw <= -2) return '';
  if (rescues(b, m)) return `bringt ${DEN[m.piece]} aus der Gefahr`;
  for (const x of b.board().flat()) if (x && x.color === us && W[x.type] >= 3 && x.square !== m.from && b.attackers(x.square, foe).length && !b.attackers(x.square, us).length && a.attackers(x.square, us).length) return `deckt ${x.type === 'q' ? 'die angegriffene Dame' : 'den angegriffenen ' + NAME[x.type]} auf ${x.square}`;
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'bringt den König in Sicherheit und den Turm ins Spiel';
  if (a.inCheck()) return 'gibt Schach';
  if (t.length) return `greift ${DEN[t[0].type]} auf ${t[0].square} an`;
  const n = b.moveNumber(), r0 = us === 'w' ? '1' : '8';
  if (n <= 14 && 'nb'.includes(m.piece) && m.from[1] === r0) return 'entwickelt eine neue Figur';
  if (n <= 14 && m.piece === 'p' && 'cdef'.includes(m.to[0]) && '45'.includes(m.to[1])) return 'kämpft um das Zentrum';
  if (m.piece === 'r' && m.from[0] !== m.to[0] && !b.board().flat().some(x => x && x.type === 'p' && x.color === us && x.square[0] === m.to[0])) return 'stellt den Turm auf eine Linie ohne eigene Bauern';
  if (m.piece === 'k' && mid(m.to) < mid(m.from) && !b.board().flat().some(x => x && x.type === 'q')) return 'aktiviert den König fürs Endspiel';
  if ('nbrq'.includes(m.piece) && reach(a, m.to) >= reach(b, m.from) + 2) return 'stellt die Figur aktiver';
  if (l[2] && !l[1].captured && !l[2].captured && !lost) return `bereitet ${de(l[2].san)} vor`;
  return '';
}
export const sent = r => (r ? ` Der Zug ${r}.` : '');
// Droht mit dieser Variante sofort etwas Handfestes?
export function isThreat(fen, l) {
  const m = playLine(fen, l.pv, 1)[0]; if (!m) return null;
  if (l.mate > 0 && l.mate <= 3 || m.promotion || m.captured && seeMove(m) > 0) return m;
  return swing(fen, l.pv.slice(0, 3), m.color) >= 2 && seeMove(m) >= 0 ? m : null;
}
export function classify({ fen, before, afterV, reply, move, book, legalCount, prev }) {
  const best = before[0]; if (!best) return { cls: 'good', loss: 0 };
  const bv = val(best), isBest = best.pv[0] === move.lan;
  const loss = isBest ? 0 : Math.max(0, winP(bv) - winP(afterV));
  let cls;
  if (legalCount === 1) cls = 'forced';
  else if (isBest) {
    const second = before[1], b = new Chess(fen);
    const easy = book || (prev?.captured && prev.to === move.to) || (move.captured && (W[move.captured] > W[move.piece] || !b.attackers(move.to, other(move.color)).length)) || rescues(b, move);
    cls = second && winP(bv) - winP(val(second)) > .18 && !easy ? 'great' : book ? 'book' : 'best';
  } else if (book && loss < .1) cls = 'book';
  else cls = loss < .02 ? 'excellent' : loss < .05 ? 'good' : loss < .1 ? 'inaccuracy' : loss < .2 ? 'mistake' : 'blunder';
  if (!isBest && legalCount > 1) {
    const hadMate = best.mate > 0 && best.mate <= 2 && afterV < 9000;
    if (hadMate) cls = 'miss';
    else if (BAD.has(cls) && winP(bv) >= .72 && winP(afterV) >= .42 && !(afterV < -9000)) cls = 'miss';
    else if (['excellent', 'good', 'book', 'inaccuracy'].includes(cls) && reply) { // auch in entschiedenen Stellungen ehrlich bleiben
      if (reply.mate > 0 && reply.mate <= 3 && !(best.mate < 0)) cls = 'mistake';
      else if (cls !== 'inaccuracy' && bv < 700 && !(best.mate < 0) && swing(fen, best.pv, move.color) - (move.captured ? W[move.captured] : 0) - swing(move.after, reply.pv, move.color) >= 3) cls = 'inaccuracy';
    }
  }
  return { cls, loss, isBest };
}
const pick = (a, i) => a[i % a.length];
// Text zum Zug des Schülers. note verrät die Lösung nicht, solution schon.
export function explain({ fen, move, before, reply, afterV = 0, prev, cls, ply, sans }) {
  const us = move.color, foe = other(us), best = before[0], a = new Chess(move.after), b = new Chess(fen);
  const bestM = best && playLine(fen, best.pv, 1)[0];
  const why = bestM ? reason(fen, best.pv, { ...best, prev }) : '';
  const solution = bestM && bestM.lan !== move.lan ? `Besser war ${de(bestM.san)}.${sent(why)}` : '';
  if (a.isCheckmate()) return { note: 'Schachmatt! Stark zu Ende gespielt.', solution: '' };
  if (!BAD.has(cls) && cls !== 'inaccuracy') {
    const r = reason(fen, [move.lan, ...(reply?.pv || [])], { mate: best?.pv[0] === move.lan ? best.mate : reply?.mate > 0 ? -1 : null, cp: afterV, prev });
    const lead = { book: 'Bekannter Eröffnungszug.', forced: 'Hier gab es nur diesen einen Zug.', great: 'Stark, das war der einzig wirklich gute Zug!', best: pick(['Genau richtig.', 'Bester Zug.', 'Sehr gut gesehen.'], ply), excellent: pick(['Sehr ordentlich.', 'Ausgezeichnet.', 'Gute Wahl.'], ply), good: pick(['Solide.', 'Kann man gut spielen.'], ply) }[cls];
    const hard = afterV < -700 && cls !== 'forced' && cls !== 'book'; return { note: (hard ? 'Die Stellung ist schwierig, aber der Zug ist vertretbar.' : lead) + (r && cls !== 'forced' ? ` ${de(move.san)} ${r}.` : ''), solution: cls === 'good' ? solution : '' };
  }
  let note = '';
  const total = (move.captured ? W[move.captured] : 0) + (reply ? swing(move.after, reply.pv, us) : 0);
  const r = reply && playLine(move.after, reply.pv, 1)[0];
  if (reply?.mate > 0 && reply.mate <= 5) note = reply.mate === 1 ? 'Vorsicht: Jetzt kann ich dich in einem Zug mattsetzen. Schau auf dein Königsumfeld.' : `Das ist gefährlich für deinen König: Ich habe jetzt ein erzwungenes Matt in ${reply.mate}.`;
  else if (best?.mate > 0 && best.mate <= 4) note = `Du hattest ein Matt in ${best.mate} auf dem Brett.${/[+#]/.test(bestM.san) ? ' Prüfe zuerst alle Schachgebote!' : ''}`;
  else if (r && total <= -1) {
    if (r.captured) {
      const sq = r.to, p = a.get(sq);
      if (p) {
        const D = DEIN[p.type], ihn = p.type === 'q' ? 'sie' : 'ihn', wert = `${MEIN[r.piece]} kann ${ihn} schlagen`;
        if (sq === move.to) note = `${D} steht auf ${sq} nicht sicher: ${wert}.`;
        else if (b.attackers(sq, foe).some(s => s === r.from)) note = b.attackers(sq, us).includes(move.from) && !a.attackers(sq, us).length ? `${D} auf ${sq} hat gerade seine Deckung verloren: ${wert}.`.replace(/(Deine Dame.*?)seine/, '$1ihre') : `Du hast etwas übersehen: ${D} auf ${sq} ist angegriffen und ${wert}.`;
        else note = `Dein Zug öffnet mir den Weg: ${D} auf ${sq} ist jetzt angegriffen und ${wert}.`;
      }
    }
    if (!note) {
      const t = targets(new Chess(r.after), r.to).slice(0, 3);
      note = t.length >= 2 ? `Ich kann jetzt mit einer Figur mehrere Ziele zugleich angreifen: ${join(t.map(x => NAME[x.type] + ' ' + x.square))}.` : 'Danach kann ich in wenigen Zügen Material gewinnen. Überlege, was ich als Nächstes angreife.';
    }
  }
  if (!note && best && swing(fen, best.pv, us) - (prev?.captured && prev.to === bestM.to ? W[prev.captured] : 0) - Math.max(0, total) >= (bestM.captured && seeMove(bestM) > 0 ? 1 : 2)) note = 'Du hättest hier Material gewinnen können. Prüfe zuerst alle Schlagzüge und Schachgebote.';
  if (!note) {
    const n = b.moveNumber();
    if (n <= 12 && move.piece === 'q' && n <= 6 && move.from[1] === (us === 'w' ? '1' : '8') && !move.captured) note = 'Die Dame ist früh draußen und kann mit Tempo gejagt werden. Entwickle erst Springer und Läufer.';
    else if (n <= 15 && move.piece === 'k' && !b.inCheck() && (us === 'w' ? /[KQ]/ : /[kq]/).test(fen.split(' ')[2])) note = 'Mit dem Königszug gibst du das Rochaderecht auf. Dein König bleibt in der Mitte angreifbar.';
    else if (n <= 12 && move.piece === 'p' && 'ah'.includes(move.to[0])) note = 'Randbauernzüge kosten Zeit in der Eröffnung. Besser: Figuren entwickeln, Zentrum besetzen, rochieren.';
    else if (n <= 12 && 'nb'.includes(move.piece) && move.from[1] !== (us === 'w' ? '1' : '8') && sans.length > 2) note = 'Du ziehst dieselbe Figur mehrmals, während andere noch auf der Grundreihe stehen.';
    else note = cls === 'inaccuracy' ? 'Spielbar, aber es gab einen genaueren Zug.'   : afterV > 50 ? 'Du stehst noch besser, hast aber einen Teil deines Vorteils verschenkt.' : afterV > -100 ? 'Hier war mehr drin. Nimm dir vor jedem Zug kurz Zeit für alle Schlagzüge und Schachgebote.' : 'Der Zug gibt mir spürbar Vorteil. Frag dich vor jedem Zug: Was will der Gegner, und was verändert mein Zug?';
  }
  return { note, solution };
}
// Kommentar zum eigenen (Bot-)Zug
export function botNote(fen, move, line, prev) {
  if (new Chess(move.after).isCheckmate()) return `${de(move.san)} und Schachmatt.`;
  return `Ich spiele ${de(move.san)}.${sent(reason(fen, line?.pv || [move.lan], { mate: line?.mate, cp: line?.cp, prev }))}`;
}
export function accuracy(moves, by) {
  const a = moves.filter(m => m.by === by && m.loss != null).map(m => Math.max(0, Math.min(100, 103.1668 * Math.exp(-4.354 * m.loss) - 3.1669)));
  if (!a.length) return null;
  const mean = a.reduce((x, y) => x + y, 0) / a.length, harm = a.length / a.reduce((x, y) => x + 1 / Math.max(5, y), 0);
  return Math.round((mean + harm) / 2 * 10) / 10;
}
