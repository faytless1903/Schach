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
  book: ['Buchzug', '≡', '#8c9bd6'], best: ['Bester Zug', '★', '#1fa874'], great: ['Starker Zug', '!', '#5b97c4'],
  excellent: ['Ausgezeichnet', '✓', '#1fa874'], good: ['Gut', '✓', '#5f9e8a'], forced: ['Erzwungen', '→', '#8b93a5'],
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
const RAYS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] }; RAYS.q = [...RAYS.b, ...RAYS.r];
// Erste zwei Figuren auf jeder Linie einer Dame, eines Turms oder Läufers
function rays(c, sq) {
  const p = c.get(sq), out = []; if (!p || !RAYS[p.type]) return out;
  for (const [dx, dy] of RAYS[p.type]) {
    const hit = []; let f = sq.charCodeAt(0), r = +sq[1];
    while (hit.length < 2) { f += dx; r += dy; if (f < 97 || f > 104 || r < 1 || r > 8) break; const q = String.fromCharCode(f) + r, x = c.get(q); if (x) hit.push({ ...x, square: q }); }
    if (hit.length === 2 && hit[0].color !== p.color && hit[1].color !== p.color) out.push(hit);
  }
  return out;
}
const val0 = t => (t === 'k' ? 99 : W[t]);
// Fesselung und Spieß, die die Figur auf sq gerade ausübt
export function lineMotif(c, sq) {
  const p = c.get(sq);
  for (const [a, b] of rays(c, sq)) {
    if (val0(b.type) > val0(a.type) && W[a.type] >= 3 && (b.type === 'k' || W[b.type] > W[p.type])) return { k: 'fesselung', a, b };
    if (val0(a.type) > val0(b.type) && W[b.type] >= 3 && (a.type === 'k' || W[a.type] > W[p.type]) && !(c.attackers(b.square, b.color).length && W[b.type] <= W[p.type])) return { k: 'spiess', a, b };
  }
  return null;
}
// Abzug: Der Zug gibt einer anderen eigenen Figur die Linie auf ein wertvolles Ziel frei
export function discovered(before, after, m) {
  for (const x of after.board().flat()) if (x && x.color !== m.color && (x.type === 'k' || W[x.type] >= 5)) for (const s of after.attackers(x.square, m.color)) {
    if (s === m.to || before.attackers(x.square, m.color).includes(s)) continue; const q = after.get(s); if (RAYS[q.type] && (x.type === 'k' || W[x.type] > W[q.type])) return { from: s, x };
  }
  return null;
}
// Welches Mattbild steht auf dem Brett?
export function mateKind(c, m) {
  const k = c.board().flat().find(x => x?.type === 'k' && x.color === c.turn()), f = k.square.charCodeAt(0), r = +k.square[1], up = k.color === 'w' ? 1 : -1;
  const near = []; for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const F = f + dx, R = r + dy; if ((dx || dy) && F > 96 && F < 105 && R > 0 && R < 9) near.push(String.fromCharCode(F) + R); }
  if (m.piece === 'n' && near.every(q => c.get(q)?.color === k.color)) return 'Ersticktes Matt';
  if ((m.piece === 'r' || m.piece === 'q' || m.promotion) && r === (k.color === 'w' ? 1 : 8) && +m.to[1] === r && near.filter(q => +q[1] === r + up).every(q => c.get(q)?.color === k.color)) return 'Grundreihenmatt';
  return '';
}
const join = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' und ' + a.at(-1) : a[0];
const DER = { p: 'der Bauer', n: 'der Springer', b: 'der Läufer', r: 'der Turm', q: 'die Dame', k: 'der König' };
const DEINEN = { p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame', k: 'deinen König' };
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
  if (a.isCheckmate()) { const k = mateKind(a, m); return 'setzt matt' + (k ? ` (${k})` : ''); }
  if (mate > 0 && mate <= 6) return `führt zu Matt in ${mate}`;
  const lost = mate < 0 || cp < -700, back = prev?.captured && prev.to === m.to, g = seeMove(m), long = l.length >= 3;
  const sw = swing(fen, pv, us) - (back ? W[prev.captured] : 0);
  if (!lost && l.length > 1 && l.length % 2 && l.at(-1).san.endsWith('#')) return `führt zum Matt mit ${de(l.at(-1).san)}`;
  if (m.promotion) return 'wandelt den Bauern um';
  if (back && (sw <= 0 || lost)) return 'schlägt zurück';
  if (!lost && m.captured && sw >= 1 && g >= 1) return `gewinnt ${sw >= W[m.captured] && g >= W[m.captured] ? AKK[m.captured] : 'Material'}`;
  const t = targets(a, m.to), safe = g >= 0;
  if (!lost && t.length >= 2 && safe && sw >= 2) return `greift ${t.length} Ziele gleichzeitig an (Gabel gegen ${join(t.slice(0, 3).map(x => NAME[x.type] + ' ' + x.square))})`;
  if (!lost && safe && sw >= 2) {
    const L = lineMotif(a, m.to), D = discovered(b, a, m);
    if (D) return `öffnet die Linie für ${DEN[a.get(D.from).type]} (Abzugsangriff auf ${DEN[D.x.type]} ${D.x.square})`;
    if (L?.k === 'spiess') return `spießt ${DEN[L.a.type]} auf ${L.a.square} auf: Weicht ${L.a.type === 'q' ? 'sie' : 'er'}, fällt ${DER[L.b.type]} auf ${L.b.square}`;
    if (L) return `fesselt ${DEN[L.a.type]} auf ${L.a.square} an ${DEN[L.b.type]} und gewinnt Material`;
  }
  if (!lost && sw >= 2 && long) {
    const w = l.filter((x, i) => i && x.color === us && x.captured && W[x.captured] >= 3).sort((x, y) => W[y.captured] - W[x.captured])[0];
    return w && sw >= W[w.captured] ? `bereitet ${de(w.san)} vor und gewinnt ${AKK[w.captured]}` : 'gewinnt in der Folge Material';
  }
  if (b.inCheck() && !m.captured) return 'wehrt das Schach ab';
  if (m.captured) return l[1]?.to === m.to && g === 0 ? 'tauscht ab' : `schlägt ${AKK[m.captured]}`;
  if (!safe || sw <= -2) return '';
  if (rescues(b, m)) return `bringt ${DEN[m.piece]} aus der Gefahr`;
  for (const x of b.board().flat()) if (x && x.color === us && W[x.type] >= 3 && x.square !== m.from && b.attackers(x.square, foe).length && !b.attackers(x.square, us).length && a.attackers(x.square, us).length) return `deckt ${x.type === 'q' ? 'die angegriffene Dame' : 'den angegriffenen ' + NAME[x.type]} auf ${x.square}`;
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'bringt den König in Sicherheit und den Turm ins Spiel';
  if (a.inCheck()) return 'gibt Schach';
  { const L = lineMotif(a, m.to); if (L?.k === 'fesselung' && !rays(b, m.from).some(h => h[0].square === L.a.square)) return `fesselt ${DEN[L.a.type]} auf ${L.a.square} an ${DEN[L.b.type]}`; }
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
  if (a.isCheckmate()) { const k = mateKind(a, move); return { note: `Schachmatt${k ? ` (${k})` : ''}! Stark zu Ende gespielt.`, solution: '' }; }
  if (!BAD.has(cls) && cls !== 'inaccuracy') {
    const r = reason(fen, [move.lan, ...(reply?.pv || [])], { mate: best?.pv[0] === move.lan ? best.mate : reply?.mate > 0 ? -1 : null, cp: afterV, prev });
    const lead = { book: 'Bekannter Eröffnungszug.', forced: 'Hier gab es nur diesen einen Zug.', great: 'Stark, das war der einzig wirklich gute Zug!', best: pick(['Genau richtig.', 'Bester Zug.', 'Sehr gut gesehen.'], ply), excellent: pick(['Sehr ordentlich.', 'Ausgezeichnet.', 'Gute Wahl.'], ply), good: pick(['Solide.', 'Kann man gut spielen.'], ply) }[cls];
    const hard = afterV < -700 && cls !== 'forced' && cls !== 'book'; return { note: (hard ? 'Die Stellung ist schwierig, aber der Zug ist vertretbar.' : lead) + (r && cls !== 'forced' ? ` ${de(move.san)} ${r}.` : ''), solution: cls === 'good' ? solution : '' };
  }
  let note = '', mot = 'stellung';
  const total = (move.captured ? W[move.captured] : 0) + (reply ? swing(move.after, reply.pv, us) : 0);
  const line = reply ? playLine(move.after, reply.pv, 9) : [], r = line[0], R = r && new Chess(r.after), n = b.moveNumber();
  if (reply?.mate > 0 && reply.mate <= 5) {
    mot = 'matt_erlaubt'; const end = line[reply.mate * 2 - 2], E = end && new Chess(end.after);
    if (E?.isCheckmate() && mateKind(E, end) === 'Grundreihenmatt') { mot = 'grundreihe'; note = `Deine Grundreihe ist offen: Mein ${NAME[end.piece] === 'Dame' ? 'Damenzug' : 'Turmzug'} auf ${end.to} setzt matt, weil dein König hinter den eigenen Bauern eingesperrt ist.`; }
    else note = reply.mate === 1 ? 'Vorsicht: Jetzt kann ich dich in einem Zug mattsetzen. Schau auf dein Königsumfeld.' : `Das ist gefährlich für deinen König: Ich habe jetzt ein erzwungenes Matt in ${reply.mate}.`;
  } else if (best?.mate > 0 && best.mate <= 4) { mot = 'matt_verpasst'; note = `Du hattest ein Matt in ${best.mate} auf dem Brett.${/[+#]/.test(bestM.san) ? ' Prüfe zuerst alle Schachgebote!' : ''}`; }
  else if (r && total <= -1) {
    if (r.captured) {
      const sq = r.to, p = a.get(sq);
      if (p) {
        const D = DEIN[p.type], ihn = p.type === 'q' ? 'sie' : 'ihn', wert = `${MEIN[r.piece]} kann ${ihn} schlagen`, was = b.attackers(sq, foe).some(x => x === r.from);
        if (sq === move.to && move.captured && W[move.captured] < W[p.type]) { mot = 'tausch'; note = `Der Tausch geht nicht auf: Du bekommst ${AKK[move.captured]}, verlierst dafür aber ${DEINEN[p.type]}.`; }
        else if (sq === move.to) { mot = 'eingestellt'; note = `${D} steht auf ${sq} nicht sicher: ${wert}.`; }
        else if (was && b.attackers(sq, us).includes(move.from) && !a.attackers(sq, us).length) { mot = 'deckung'; note = `${D} auf ${sq} hat gerade ${p.type === 'q' ? 'ihre' : 'seine'} Deckung verloren: ${wert}.`; }
        else if (was) { mot = 'uebersehen'; note = `Du hast etwas übersehen: ${D} auf ${sq} ist angegriffen und ${wert}.`; }
        else { mot = 'geoeffnet'; note = `Dein Zug öffnet mir den Weg: ${D} auf ${sq} ist jetzt angegriffen und ${wert}.`; }
      }
    }
    if (!note) {
      const t = targets(R, r.to).slice(0, 3), L = lineMotif(R, r.to), D = discovered(a, R, r);
      if (t.length >= 2 && seeMove(r) >= 0) { mot = 'gabel'; note = `Ich habe jetzt eine Gabel: ${de(r.san)} greift ${join(t.map(x => NAME[x.type] + ' ' + x.square))} gleichzeitig an.`; }
      else if (D) { mot = 'abzug'; note = `Ich habe einen Abzugsangriff: ${de(r.san)} macht die Linie frei, und ${MEIN[R.get(D.from).type]} greift ${DEINEN[D.x.type]} auf ${D.x.square} an.`; }
      else if (L?.k === 'spiess') { mot = 'spiess'; note = `Ich habe einen Spieß: ${de(r.san)} greift ${DEINEN[L.a.type]} auf ${L.a.square} an, und dahinter steht ${DEIN[L.b.type].replace(/^D/, 'd')} auf ${L.b.square}.`; }
      else if (L) { mot = 'fesselung'; note = `Ich kann ${DEINEN[L.a.type]} auf ${L.a.square} fesseln: Dahinter steht ${DEIN[L.b.type].replace(/^D/, 'd')}, deshalb kann ${L.a.type === 'q' ? 'sie' : 'er'} kaum wegziehen.`; }
      else {
        const w = line.filter((x, i) => i && x.color === foe && x.captured && W[x.captured] >= 1).sort((x, y) => W[y.captured] - W[x.captured])[0]; mot = 'folge';
        note = w && -total >= W[w.captured] ? `Ich spiele als Nächstes ${de(r.san)} und gewinne danach ${DEINEN[w.captured]} auf ${w.to}.` : w ? `Ich spiele als Nächstes ${de(r.san)} und hole mir danach Material.` : 'Danach kann ich in wenigen Zügen Material gewinnen. Überlege, was ich als Nächstes angreife.';
      }
    }
  }
  if (!note && best && bestM && swing(fen, best.pv, us) - (prev?.captured && prev.to === bestM.to ? W[prev.captured] : 0) - Math.max(0, total) >= (bestM.captured && seeMove(bestM) > 0 ? 1 : 2)) {
    mot = 'gewinn_verpasst'; const f = /Gabel/.test(why) ? 'Eine Gabel war möglich.' : /spießt/.test(why) ? 'Ein Spieß war möglich.' : /Abzug/.test(why) ? 'Ein Abzugsangriff war möglich.' : /fesselt/.test(why) ? 'Eine Fesselung hätte Material gewonnen.' : bestM.captured && seeMove(bestM) > 0 ? 'Du konntest direkt schlagen und Material gewinnen.' : 'Du hättest hier Material gewinnen können.';
    note = `${f} Prüfe zuerst alle Schlagzüge und Schachgebote.`;
  }
  if (!note) {
    const queens = b.board().flat().filter(x => x?.type === 'q').length;
    if (n <= 12 && move.piece === 'q' && n <= 6 && move.from[1] === (us === 'w' ? '1' : '8') && !move.captured) { mot = 'eroeffnung'; note = 'Die Dame ist früh draußen und kann mit Tempo gejagt werden. Entwickle erst Springer und Läufer.'; }
    else if (n <= 15 && move.piece === 'k' && !b.inCheck() && (us === 'w' ? /[KQ]/ : /[kq]/).test(fen.split(' ')[2])) { mot = 'koenig'; note = 'Mit dem Königszug gibst du das Rochaderecht auf. Dein König bleibt in der Mitte angreifbar.'; }
    else if (n <= 25 && queens && move.piece === 'p' && shield(b, us, move.from)) { mot = 'koenig'; note = 'Du ziehst einen Bauern vor deinem König. Dadurch entstehen Felder, über die ich angreifen kann.'; }
    else if (n <= 12 && move.piece === 'p' && 'ah'.includes(move.to[0])) { mot = 'eroeffnung'; note = 'Randbauernzüge kosten Zeit in der Eröffnung. Besser: Figuren entwickeln, Zentrum besetzen, rochieren.'; }
    else if (n <= 12 && 'nb'.includes(move.piece) && move.from[1] !== (us === 'w' ? '1' : '8') && sans.length > 2) { mot = 'eroeffnung'; note = 'Du ziehst dieselbe Figur mehrmals, während andere noch auf der Grundreihe stehen.'; }
    else if (n <= 14 && n >= 8 && queens && b.board().flat().filter(x => x && x.color === us && 'nb'.includes(x.type) && x.square[1] === (us === 'w' ? '1' : '8')).length >= 3) { mot = 'eroeffnung'; note = 'Mehrere deiner Figuren stehen noch auf der Grundreihe. Bring sie ins Spiel, bevor du etwas anderes planst.'; }
    else if (!queens && move.piece !== 'k' && bestM?.piece === 'k') { mot = 'endspiel'; note = 'Im Endspiel ist dein König eine starke Figur. Bring ihn Richtung Zentrum oder zu den Bauern.'; }
    else if (!queens && bestM?.piece === 'p') { mot = 'endspiel'; note = 'Im Endspiel zählen Freibauern. Prüfe, welcher Bauer am schnellsten laufen kann.'; }
    else if (move.captured && total === 0) { mot = 'stellung'; note = 'Der Abtausch hilft eher mir. Tausche vor allem dann, wenn du mehr Material hast oder unter Druck stehst.'; }
    else note = cls === 'inaccuracy' ? 'Spielbar, aber es gab einen genaueren Zug.' : afterV > 50 ? 'Du stehst noch besser, hast aber einen Teil deines Vorteils verschenkt.' : afterV > -100 ? 'Hier war mehr drin. Nimm dir vor jedem Zug kurz Zeit für alle Schlagzüge und Schachgebote.' : 'Der Zug gibt mir spürbar Vorteil. Frag dich vor jedem Zug: Was will der Gegner, und was verändert mein Zug?';
  }
  return { note, solution, mot };
}
// Steht der Bauer direkt vor dem eigenen, rochierten König?
function shield(c, us, sq) { const k = c.board().flat().find(x => x?.type === 'k' && x.color === us).square; return k[1] === (us === 'w' ? '1' : '8') && 'abcgh'.includes(k[0]) && Math.abs(k.charCodeAt(0) - sq.charCodeAt(0)) <= 1 && Math.abs(+k[1] - +sq[1]) === 1; }
// Ursachen: Name, Merksatz und passende Übungsthemen (Lichess)
export const MOT = {
  eingestellt: ['Figur eingestellt', 'Frag dich bei jedem Zug: Kann der Gegner die Figur auf dem neuen Feld schlagen?', ['hangingPiece', 'fork']],
  uebersehen: ['Angriff übersehen', 'Schau nach jedem gegnerischen Zug zuerst: Was greift diese Figur jetzt an?', ['hangingPiece', 'defensiveMove']],
  deckung: ['Deckung aufgegeben', 'Bevor du eine Figur wegziehst: Was hat sie bisher gedeckt?', ['deflection', 'hangingPiece']],
  geoeffnet: ['Linie geöffnet', 'Bauern und Figuren verstellen oft Linien. Prüfe, was dein Zug freigibt.', ['discoveredAttack', 'hangingPiece']],
  tausch: ['Schlechter Tausch', 'Rechne vor dem Schlagen: Springer und Läufer zählen 3, Turm 5, Dame 9.', ['hangingPiece', 'crushing']],
  gabel: ['Gabel zugelassen', 'Springer greifen gern König, Dame und Turm gleichzeitig an. Halte deine Figuren gedeckt.', ['fork']],
  spiess: ['Spieß zugelassen', 'Stell Dame oder König nicht vor eine andere Figur auf derselben Linie.', ['skewer']],
  fesselung: ['Fesselung zugelassen', 'Achte auf Läufer und Türme, die durch deine Figuren hindurch auf König oder Dame zielen.', ['pin']],
  abzug: ['Abzug zugelassen', 'Steht eine gegnerische Figur vor ihrem Läufer oder Turm, kann sie jederzeit mit Tempo wegziehen.', ['discoveredAttack']],
  folge: ['Drohung nicht erkannt', 'Denk einen Zug weiter: Was spielt der Gegner, wenn du nichts tust?', ['fork', 'pin', 'defensiveMove']],
  matt_erlaubt: ['Matt zugelassen', 'Prüfe vor jedem Zug alle Schachgebote des Gegners.', ['mateIn1', 'mateIn2', 'defensiveMove']],
  grundreihe: ['Schwache Grundreihe', 'Gib deinem König mit h3 oder h6 rechtzeitig ein Luftloch.', ['backRankMate']],
  matt_verpasst: ['Matt verpasst', 'Prüfe in deinem Zug zuerst alle Schachgebote, auch die mit Opfer.', ['mateIn1', 'mateIn2']],
  gewinn_verpasst: ['Gewinn verpasst', 'Reihenfolge vor jedem Zug: Schachgebote, Schlagzüge, Drohungen.', ['hangingPiece', 'fork', 'trappedPiece']],
  eroeffnung: ['Eröffnungsprinzip verletzt', 'Zentrum besetzen, Springer und Läufer entwickeln, rochieren. Erst danach angreifen.', ['opening']],
  koenig: ['König geschwächt', 'Rochiere früh und lass die Bauern vor dem König stehen.', ['kingsideAttack', 'exposedKing']],
  endspiel: ['Endspiel ungenau', 'König aktivieren, Freibauern laufen lassen, Türme hinter die Bauern stellen.', ['endgame', 'promotion']],
  stellung: ['Ungenauer Plan', 'Wenn nichts droht: Verbessere deine schlechteste Figur.', ['middlegame']],
};
export const merke = mot => (MOT[mot] ? 'Merke: ' + MOT[mot][1] : '');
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
