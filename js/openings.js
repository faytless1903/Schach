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
  return { name, book: k.length <= 14 && LINES.some(([m]) => m === all || m.startsWith(all + ' ')) };
}
