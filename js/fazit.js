// Woran lag es? Kurze Erklärung zu einer ausgewerteten Partie, aus den vorhandenen Zugbewertungen berechnet
import { MOT, BAD, W, de, playLine, reason } from './insight.js';
import { neutral } from './chesscom.js';
const win = v => 1 / (1 + Math.exp(-.00368208 * Math.max(-1500, Math.min(1500, v)))); // Bewertung in Gewinnchance
const nr = i => Math.ceil((i + 1) / 2);
// Wendepunkt einer Seite: Vorher war die Partie offen, danach kam sie nicht mehr zurück. Sonst der teuerste Fehler.
function key(M, E, by, s) {
  const b = M.map((m, i) => i).filter(i => M[i].by === by && BAD.has(M[i].cls)).map(i => { const v = win(s * (i ? E[i - 1] : 0)), n = win(s * E[i]); return { i, v, d: v - n }; });
  const turn = b.filter(x => x.v >= .42 && x.v - x.d <= .4 && x.d >= .08 && M.every((m, j) => j < x.i || win(s * E[j]) < .5)).sort((x, y) => y.d - x.d)[0];
  return turn ? { ...turn, turn: true } : b.sort((x, y) => y.d - x.d)[0] || null;
}
const DEIN = { p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame' };
const mat = (fen, c) => [...fen.split(' ')[0]].reduce((s, x) => s + (/[a-z]/i.test(x) ? (W[x.toLowerCase()] || 0) * ((x < 'a') === (c === 'w') ? 1 : -1) : 0), 0);
const WERT = n => (n >= 9 ? 'mindestens eine Dame' : n >= 5 ? 'ein Turm' : n >= 3 ? 'ein Springer oder Läufer' : 'zwei Bauern');
const WEICH = new Set(['stellung', 'eroeffnung', 'koenig', 'endspiel']); // Hinweise auf Prinzipien erklären keinen großen Einbruch
// Warum der Zug schlecht war: konkret, aus Variante und Partieverlauf
function warum(g, E, i) {
  const M = g.moves, m = M[i], f0 = i ? M[i - 1].fen : g.fen0, out = []; let art = MOT[m.mot]?.[0] || 'Ungenauer Plan', tip = MOT[m.mot] && m.mot !== 'stellung' && !/Prüfe zuerst/.test(m.note || '') ? MOT[m.mot][1] : '', hard = false;
  const p = i ? playLine(i > 1 ? M[i - 2].fen : g.fen0, [M[i - 1].uci], 1)[0] : null, b = m.best && playLine(f0, m.best, 1)[0], me = playLine(f0, [m.uci], 1)[0], soft = !m.note || (WEICH.has(m.mot) && (i ? E[i - 1] : 0) - E[i] >= 150);
  if (p?.captured && b?.to === p.to && me.to !== p.to && (soft || m.mot === 'gewinn_verpasst')) { hard = true; art = 'Nicht zurückgeschlagen'; out.push(`Dein Gegner hatte gerade ${DEIN[p.captured]} auf ${p.to} geschlagen, und du hast nicht zurückgeschlagen. Richtig war ${de(b.san)}.`); tip = 'Hat der Gegner etwas geschlagen, prüfe immer zuerst, ob du zurückschlagen kannst.'; }
  else {
    const l = m.reply ? playLine(m.fen, m.reply, 7) : [], a = l[0];
    if (soft && a) { // Prinzip allein erklärt den Einbruch nicht: zeigen, was der Gegner dagegen hat
      const w = neutral(reason(m.fen, m.reply, { cp: -E[i] })), d = mat(l.at(-1).after, g.color) - mat(f0, g.color), x = M[i + 1]?.uci === m.reply[0];
      out.push(`Die stärkste Antwort darauf ${x ? 'war' : 'wäre'} ${de(a.san)}${x ? ', und genau so hat dein Gegner gespielt' : ''}.${w && !/aktiver/.test(w) ? ` Der Zug ${w}.` : ''}${d <= -2 ? ' Du verlierst danach Material.' : l[2] && (!w || /aktiver/.test(w)) ? ` Danach geht es zum Beispiel mit ${de(l[1].san)} und ${de(l[2].san)} weiter.` : ''}`);
      hard = m.mot !== 'koenig'; if (hard) art = 'Konter übersehen', tip = 'Frag dich vor jedem Zug: Was ist die stärkste Antwort des Gegners?'; else out.unshift(m.note);
    } else out.push(m.note);
    if (m.sol) out.push(m.sol.replace(/ Der Zug stellt [^.]*aktiver\./, ''));
  }
  if (!hard && m.mot === 'stellung' && /Material gewinnen können/.test(m.note || '')) [art, tip] = MOT.gewinn_verpasst;
  const n = Math.min(M.length - 1, i + 8), d = mat(M[n].fen, g.color) - mat(f0, g.color);
  if (M.at(-1).san.endsWith('#') && g.res === 0 && M.length - i <= 12) { const z = nr(M.length - 1) - nr(i); out.push(z < 1 ? 'Direkt danach warst du matt.' : z < 2 ? 'Einen Zug später warst du matt.' : `${['', '', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs'][z]} Züge später warst du matt.`); }
  else if (d <= -2) out.push(`Bis Zug ${nr(n)} hast du unterm Strich Material verloren, etwa so viel wert wie ${WERT(-d)}.`);
  return { note: out.filter(Boolean).join(' '), tip, hard, art };
}
export function fazit(g) {
  const M = g.moves, E = M.map(m => (g.color === 'w' ? m.v : -m.v)), lost = g.res === 0, won = g.res === 1, end = E.at(-1), text = [], lead = [];
  const k = key(M, E, 'u', 1), before = k ? E.slice(0, k.i) : E, top = Math.max(-9999, ...before), at = before.indexOf(top), bad = M.filter(m => m.by === 'u' && BAD.has(m.cls)), eng = k?.turn && lost;
  if (lost && /^Zeit/.test(g.why) && end > -150) lead.push(end > 150 ? 'Verloren hast du auf Zeit, nicht am Brett: In der Schlussstellung standest du sogar besser.' : 'Verloren hast du auf Zeit, nicht am Brett: Die Schlussstellung war noch offen.');
  else if (lost && g.why === 'Aufgegeben' && end > -150) lead.push(end > 150 ? 'Du hast aufgegeben, obwohl du besser standest.' : 'Du hast aufgegeben, obwohl die Stellung noch offen war.');
  else if (lost && g.why === 'Partie verlassen') lead.push('Die Partie zählt als verloren, weil du sie verlassen hast.');
  if (won) { const o = key(M, E, 'b', -1); if (o) lead.push(`Gewonnen hast du vor allem, weil dein Gegner in Zug ${nr(o.i)} mit ${de(M[o.i].san)} ${o.turn ? 'den entscheidenden' : 'seinen größten'} Fehler gemacht hat.`); }
  if (!won && k && top >= 300) text.push(top >= 9000 ? `Davor hattest du sogar ein Matt auf dem Brett, in Zug ${nr(at)}.` : `Davor standest du klar besser, am deutlichsten in Zug ${nr(at)}.`);
  else if (lost && k && !k.turn && k.v < .42) text.push('Du standest vorher schon schlechter. Es war nicht ein einzelner Zug, sondern mehrere Fehler nacheinander.');
  if (!k) text.push(lost && end <= -150 ? 'Einen groben Fehler gab es nicht. Du hast die Partie durch mehrere kleine Ungenauigkeiten verloren.' : 'Einen groben Fehler hast du nicht gemacht.');
  if (!k) return { title: lost ? 'Warum du verloren hast' : won ? 'Warum du gewonnen hast' : 'Remis', lead, text, art: lost && /^Zeit/.test(g.why) && end > -150 ? 'Auf Zeit verloren' : lost ? 'Viele kleine Ungenauigkeiten' : 'Kein grober Fehler' };
  const m = M[k.i], y = warum(g, E, k.i), same = bad.filter(x => x.mot === m.mot).length;
  if (same > 1 && !y.hard && MOT[m.mot] && m.mot !== 'stellung') text.push(`„${MOT[m.mot][0]}“ kam in dieser Partie ${same}-mal vor.`); else if (bad.length > 2) text.push(`Insgesamt hattest du ${bad.length} Fehler.`);
  return { title: lost ? 'Warum du verloren hast' : won ? 'Warum du gewonnen hast' : 'Warum es Remis wurde', lead, text, ply: k.i + 1, no: nr(k.i), san: de(m.san), kick: eng ? 'Entscheidender Fehler' : 'Größter Fehler', from: k.i ? E[k.i - 1] : 0, to: E[k.i], fen: k.i ? M[k.i - 1].fen : g.fen0, uci: m.uci, best: m.best?.[0],
    note: y.note, tip: y.tip, art: y.art, d: k.d, zeit: lost && /^Zeit/.test(g.why) && end > -150 };
}

// Rückblick auf einen Tag: Was war in den verlorenen Partien am häufigsten entscheidend?
const ZEIT = 'Auf Zeit verloren', ZT = 'Teil dir die Zeit ein: bei einfachen Zügen schnell spielen, nachdenken nur, wenn etwas droht oder geschlagen werden kann.';
export function rueckblick(list, F = fazit) {
  const L = list.filter(g => !g.raw && g.moves?.length).map(g => ({ g, f: F(g) })), v = L.filter(x => x.g.res === 0), B = v.length ? v : L.filter(x => x.f.ply), Z = {}, N = k => list.filter(g => g.res === k).length;
  if (!L.length) return null;
  for (const x of B) { const k = x.f.zeit ? ZEIT : x.f.art, z = (Z[k] ||= { art: k, n: 0, d: 0, bsp: x }); z.n++; z.d += x.f.d || 0; if ((x.f.d || 0) > (z.bsp.f.d || 0)) z.bsp = x; }
  const top = Object.values(Z).sort((a, b) => b.n - a.n || b.d - a.d)[0], ac = L.map(x => x.g.acc?.u).filter(x => x != null), n = top?.n, V = v.length; if (top) top.tip = top.art === ZEIT ? ZT : top.bsp.f.tip;
  const kurz = !top ? 'Keine groben Fehler' : !V ? `Keine Niederlage, größter Fehler: ${top.art}` : V === 1 ? 'Entscheidend in deiner Niederlage' : n > 1 ? `In ${n} von ${V} Niederlagen entscheidend` : `${V} Niederlagen, jede aus anderem Grund`;
  const text = !top ? 'Du hast an diesem Tag keinen groben Fehler gemacht.' : !V ? 'Verloren hast du nicht. Das war dein größter Fehler an diesem Tag.' : V === 1 ? 'Das hat deine einzige Niederlage entschieden.' : n > 1 ? `Das war dein Hauptproblem: Es hat ${n} von ${V} Niederlagen entschieden.` : `Ein klares Muster gab es nicht, deine ${V} Niederlagen hatten verschiedene Gründe. Am teuersten war dieser Fehler.`;
  return { n: list.length, offen: list.length - L.length, s: N(1), u: N(.5), v: N(0), top, kopf: !top || !V ? 'Gut gespielt' : top.art, kurz, text, acc: ac.length ? ac.reduce((a, b) => a + b, 0) / ac.length : null };
}
