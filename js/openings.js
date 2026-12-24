// Kleine Eröffnungstafel: Zugfolge -> deutscher Name
const RAW = `e4|Königsbauernspiel
e4 e5|Offenes Spiel
e4 e5 Nf3|Königsspringerspiel
e4 e5 Nf3 Nc6|Königsspringerspiel
e4 e5 Nf3 Nc6 Bc4|Italienische Partie
e4 e5 Nf3 Nc6 Bc4 Bc5|Italienische Partie: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3|Italienische Partie: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6|Italienische Partie: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3|Italienische Partie: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4|Italienische Partie: Zentrumsangriff
e4 e5 Nf3 Nc6 Bc4 Bc5 b4|Evans-Gambit
e4 e5 Nf3 Nc6 Bc4 Bc5 O-O|Italienische Partie: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 d3|Italienische Partie: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3|Italienische Partie: Vierspringer-Aufbau
e4 e5 Nf3 Nc6 Bc4 Nf6|Zweispringerspiel im Nachzuge
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5|Zweispringerspiel: Springerangriff
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5|Zweispringerspiel: Hauptvariante
e4 e5 Nf3 Nc6 Bc4 Nf6 d3|Zweispringerspiel im Nachzuge
e4 e5 Nf3 Nc6 Bb5|Spanische Partie
e4 e5 Nf3 Nc6 Bb5 a6|Spanische Partie: Morphy-Verteidigung
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7|Spanische Partie: Geschlossenes System
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6|Spanische Partie: Abtauschvariante
e4 e5 Nf3 Nc6 Bb5 Nf6|Spanische Partie: Berliner Verteidigung
e4 e5 Nf3 Nc6 d4|Schottische Partie
e4 e5 Nf3 Nc6 d4 exd4 Nxd4|Schottische Partie
e4 e5 Nf3 Nc6 d4 exd4 Bc4|Schottisches Gambit
e4 e5 Nf3 Nc6 Nc3|Dreispringerspiel
e4 e5 Nf3 Nc6 Nc3 Nf6|Vierspringerspiel
e4 e5 Nf3 Nf6|Russische Verteidigung
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4|Russische Verteidigung
e4 e5 Nf3 d6|Philidor-Verteidigung
e4 e5 Nf3 d6 d4|Philidor-Verteidigung
e4 e5 Bc4|Läuferspiel
e4 e5 Bc4 Nf6|Läuferspiel
e4 e5 Nc3|Wiener Partie
e4 e5 Nc3 Nf6|Wiener Partie
e4 e5 Nc3 Nf6 f4|Wiener Gambit
e4 e5 f4|Königsgambit
e4 e5 f4 exf4 Nf3|Königsgambit, angenommen
e4 e5 d4|Mittelgambit
e4 e5 d4 exd4 Qxd4 Nc6|Mittelgambit
e4 e5 Qh5|Schäfermatt-Angriff
e4 c5|Sizilianische Verteidigung
e4 c5 Nf3|Sizilianische Verteidigung
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3|Offener Sizilianer
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6|Sizilianisch: Najdorf-Variante
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6|Sizilianisch: Drachenvariante
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4|Offener Sizilianer
e4 c5 Nf3 e6 d4 cxd4 Nxd4|Offener Sizilianer
e4 c5 Nc3 Nc6|Geschlossener Sizilianer
e4 c5 c3|Sizilianisch: Alapin-Variante
e4 e6|Französische Verteidigung
e4 e6 d4 d5|Französische Verteidigung
e4 e6 d4 d5 e5|Französisch: Vorstoßvariante
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3|Französisch: Vorstoßvariante
e4 e6 d4 d5 exd5 exd5|Französisch: Abtauschvariante
e4 e6 d4 d5 Nc3|Französisch: Paulsen-Variante
e4 c6|Caro-Kann-Verteidigung
e4 c6 d4 d5|Caro-Kann-Verteidigung
e4 c6 d4 d5 e5 Bf5|Caro-Kann: Vorstoßvariante
e4 c6 d4 d5 exd5 cxd5|Caro-Kann: Abtauschvariante
e4 c6 d4 d5 Nc3 dxe4 Nxe4|Caro-Kann: Hauptvariante
e4 d5|Skandinavische Verteidigung
e4 d5 exd5 Qxd5 Nc3|Skandinavische Verteidigung
e4 d5 exd5 Qxd5 Nc3 Qa5|Skandinavische Verteidigung: Hauptvariante
e4 d5 exd5 Nf6|Skandinavische Verteidigung: Moderne Variante
e4 d6|Pirc-Verteidigung
e4 d6 d4 Nf6 Nc3 g6|Pirc-Verteidigung
e4 g6|Moderne Verteidigung
e4 g6 d4 Bg7|Moderne Verteidigung
e4 Nf6|Aljechin-Verteidigung
e4 Nf6 e5 Nd5|Aljechin-Verteidigung
e4 Nc6|Nimzowitsch-Verteidigung
d4|Damenbauernspiel
d4 d5|Geschlossenes Spiel
d4 d5 c4|Damengambit
d4 d5 c4 e6|Abgelehntes Damengambit
d4 d5 c4 e6 Nc3 Nf6|Abgelehntes Damengambit
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7|Abgelehntes Damengambit: Orthodoxe Verteidigung
d4 d5 c4 c6|Slawische Verteidigung
d4 d5 c4 c6 Nf3 Nf6|Slawische Verteidigung
d4 d5 c4 dxc4|Angenommenes Damengambit
d4 d5 c4 dxc4 Nf3|Angenommenes Damengambit
d4 d5 Nf3|Damenbauernspiel
d4 d5 Nf3 Nf6|Damenbauernspiel
d4 d5 Nf3 Nf6 Bf4|Londoner System
d4 d5 Nf3 Nf6 e3|Colle-System
d4 d5 Bf4|Londoner System
d4 d5 Bf4 Nf6 e3|Londoner System
d4 d5 e4|Blackmar-Diemer-Gambit
d4 Nf6|Indische Verteidigung
d4 Nf6 Bf4|Londoner System
d4 Nf6 Bg5|Trompowsky-Angriff
d4 Nf6 Nf3|Indisches Spiel
d4 Nf6 c4|Indische Verteidigung
d4 Nf6 c4 g6|Königsindischer Aufbau
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6|Königsindische Verteidigung
d4 Nf6 c4 g6 Nc3 d5|Grünfeld-Indische Verteidigung
d4 Nf6 c4 e6|Indische Verteidigung
d4 Nf6 c4 e6 Nc3 Bb4|Nimzo-Indische Verteidigung
d4 Nf6 c4 e6 Nf3 b6|Damenindische Verteidigung
d4 Nf6 c4 e6 g3|Katalanische Eröffnung
d4 Nf6 c4 c5 d5|Benoni-Verteidigung
d4 f5|Holländische Verteidigung
d4 e6|Damenbauernspiel
c4|Englische Eröffnung
c4 e5|Englische Eröffnung
c4 e5 Nc3 Nf6|Englische Eröffnung
c4 c5|Englisch: Symmetrievariante
c4 Nf6|Englische Eröffnung
Nf3|Réti-Eröffnung
Nf3 d5|Réti-Eröffnung
Nf3 d5 c4|Réti-Eröffnung
Nf3 d5 g3|Königsindischer Angriff
Nf3 Nf6|Réti-Eröffnung
f4|Bird-Eröffnung
b3|Larsen-Eröffnung
g3|Benkő-Eröffnung
Nc3|Van-Geet-Eröffnung
b4|Orang-Utan-Eröffnung`;
export const LINES = RAW.split('\n').map(l => { const [m, n] = l.split('|'); return [m, n]; });
const NAMES = new Map(LINES);
// Name der letzten bekannten Stellung und ob der letzte Zug noch „Buch“ ist
export function opening(sans) {
  const k = sans.map(s => s.replace(/[+#]/g, ''));
  let name = ''; for (let i = 1; i <= Math.min(k.length, 14); i++) name = NAMES.get(k.slice(0, i).join(' ')) || name;
  const all = k.join(' ');
  return { name, book: inBook(sans) || k.length <= 14 && LINES.some(([m]) => m === all || m.startsWith(all + ' ')) };
}

// ---------- Erweiterte Bucherkennung und Pläne ----------
import { BOOK } from './book.js';
const PRE = new Set(); for (const l of BOOK.split('\n')) { const m = l.split(' '); for (let i = 1; i <= m.length; i++) PRE.add(m.slice(0, i).join(' ')); }
export const inBook = sans => PRE.has(sans.map(s => s.replace(/[+#]/g, '')).join(' '));
// [Namensanfang, Plan für Weiß, Plan für Schwarz]
const PLANS = [
  ['Italienische', 'Dein Läufer zielt auf f7. Rochiere kurz, stütze das Zentrum mit c3 und d3 und bring den Springer über d2 nach f1.', 'Entwickle Läufer c5 und Springer f6, rochiere kurz und spiele d6. Achte auf den schwachen Punkt f7.'],
  ['Zweispringerspiel', 'Mit d3 und kurzer Rochade stehst du solide. Der Angriff Sg5 auf f7 ist scharf, aber gut.', 'Kommt Sg5 mit Druck auf f7, antworte sofort d5. Sonst: Läufer entwickeln und rochieren.'],
  ['Spanische', 'Dein Läufer drückt auf den Springer c6, der e5 deckt. Rochiere, spiele Te1, c3 und dann d4.', 'Vertreib den Läufer mit a6 und b5, entwickle dich und rochiere kurz.'],
  ['Schottische', 'Du öffnest früh das Zentrum. Entwickle schnell und nutze die offenen Linien.', 'Greif den Springer d4 mit Lc5 oder Sf6 an und rochiere kurz.'],
  ['Russische', 'Hol dir den Bauern zurück, spiele d4 und entwickle mit Tempo gegen den Springer e4.', 'Nimm nach Sxe5 nicht sofort auf e4, sondern spiele zuerst d6.'],
  ['Philidor', 'Du hast mehr Raum. Spiele d4, Lc4 und rochiere kurz.', 'Solide, aber eng. Entwickle Sf6, Le7, rochiere und befreie dich mit c6 oder exd4.'],
  ['Schäfermatt', 'Die Dame kommt sehr früh heraus. Verteidigt der Gegner f7, verlierst du Zeit.', 'Decke zuerst e5 mit Sc6, dann f7 mit g6. Danach jagst du die Dame mit Tempo.'],
  ['Königsgambit', 'Du opferst einen Bauern für Zentrum und Angriff auf der f-Linie. Entwickle schnell.', 'Nimm den Bauern und halte ihn mit g5, oder gib ihn für schnelle Entwicklung zurück.'],
  ['Wiener', 'Entwickle Lc4 oder spiele f4 und greife am Königsflügel an.', 'Spiele Sf6 und kontere im Zentrum mit d5.'],
  ['Sizilianisch', 'Spiele Sf3 und d4, entwickle schnell und greife am Königsflügel an.', 'Du willst Spiel auf der c-Linie und am Damenflügel. Vergiss die Entwicklung und Rochade nicht.'],
  ['Offener Sizilianer', 'Du hast Entwicklungsvorsprung. Bring Läufer und Dame heraus und rochiere, oft auch lang.', 'Nutze die halboffene c-Linie und spiele a6 und b5.'],
  ['Geschlossener Sizilianer', 'Stell den Läufer nach g2 und greife mit f4 am Königsflügel an.', 'Kontrolliere d4 und spiele am Damenflügel mit b5.'],
  ['Französische', 'Du hast mehr Raum. Halte das Zentrum mit c3 und Sf3 und spiele am Königsflügel.', 'Greife die weiße Bauernkette mit c5 an. Dein Problemkind ist der Läufer c8.'],
  ['Französisch', 'Du hast mehr Raum. Halte das Zentrum mit c3 und Sf3 und spiele am Königsflügel.', 'Greife die weiße Bauernkette mit c5 an. Dein Problemkind ist der Läufer c8.'],
  ['Caro-Kann', 'Besetze das Zentrum mit d4 und nutze deinen Raumvorteil.', 'Bring den Läufer c8 heraus, bevor du e6 spielst. Danach stehst du sehr solide.'],
  ['Skandinavische', 'Entwickle mit Sc3 und greife die frühe Dame mit Tempo an.', 'Stell die Dame nach a5 oder d6, entwickle Sf6 und Lf5 und rochiere.'],
  ['Pirc', 'Besetze das Zentrum mit e4 und d4 und entwickle dich natürlich.', 'Läufer nach g7, kurze Rochade, dann mit e5 oder c5 gegen das Zentrum.'],
  ['Moderne', 'Besetze das Zentrum mit e4 und d4 und entwickle dich natürlich.', 'Läufer nach g7, kurze Rochade, dann mit e5 oder c5 gegen das Zentrum.'],
  ['Aljechin', 'Dein Zentrum gewinnt Zeit gegen den Springer. Überdehne es aber nicht.', 'Du lockst die weißen Bauern vor und greifst sie danach mit d6 an.'],
  ['Damengambit', 'Du drückst gegen d5. Entwickle Sc3, Sf3 und Lg5 und rochiere.', 'Decke d5 mit e6 oder c6 und entwickle dich. Den Bauern c4 dauerhaft zu halten klappt selten.'],
  ['Abgelehntes', 'Entwickle Lg5, e3, Sf3 und spiele auf der c-Linie.', 'Entwickle Le7, rochiere und befreie dich mit c5 oder dxc4.'],
  ['Angenommenes', 'Spiele e3 oder e4 und hol dir den Bauern c4 mit dem Läufer zurück.', 'Gib den Bauern zurück, entwickle dich und kontere mit c5.'],
  ['Slawische', 'Entwickle Sc3, Sf3 und e3 und halte den Druck auf d5.', 'Bring den Läufer nach f5 oder g4, bevor du e6 spielst.'],
  ['Londoner', 'Aufbau mit Lf4, e3, Sf3, c3, Ld3 und kurzer Rochade. Danach kommt oft Se5.', 'Kontere früh mit c5 und Db6 gegen den Bauern b2.'],
  ['Colle', 'Spiele Ld3, c3, Sbd2 und kurze Rochade. Dein Ziel ist der Vorstoß e4.', 'Entwickle Lf5 oder Lg4 und kontere mit c5.'],
  ['Königsindisch', 'Du hast ein breites Zentrum. Spiele am Damenflügel mit c5.', 'Läufer g7, Rochade, dann e5 und Angriff am Königsflügel.'],
  ['Nimzo', 'Vermeide Doppelbauern oder nimm sie für das Läuferpaar in Kauf.', 'Dein Läufer fesselt den Springer c3 und kontrolliert e4.'],
  ['Holländische', 'Stell den Läufer nach g2 und rochiere kurz.', 'Du kontrollierst e4 und spielst auf Königsangriff. Achte auf deinen eigenen König.'],
  ['Englische', 'Kontrolliere d5 mit c4, Sc3 und Lg2.', 'Besetze mit e5 und Sf6 das Zentrum und entwickle dich.'],
  ['Réti', 'Entwickle g3, Lg2, rochiere und greife das Zentrum mit c4 an.', 'Besetze das Zentrum mit d5 und entwickle dich natürlich.'],
];
const GEN = { w: 'Besetze das Zentrum, entwickle Springer und Läufer und rochiere früh.', b: 'Halte im Zentrum dagegen, entwickle Springer und Läufer und rochiere früh.' };
export const plan = (name, color) => { const p = PLANS.find(x => name.startsWith(x[0])); return p ? p[color === 'w' ? 1 : 2] : name ? GEN[color] : ''; };
