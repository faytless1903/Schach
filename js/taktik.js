// Taktikaufgaben aus der Lichess-Datenbank (CC0), nach Rating in data/r<Stufe>.json abgelegt
// Aufgabe: [id, Stellung, Züge (der erste ist vom Gegner), Rating, Themen]
export const THEMES = {
  mateIn1: ['Matt in 1', 'Prüfe alle Schachgebote, auch die mit Opfer.'],
  mateIn2: ['Matt in 2', 'Suche ein Schachgebot, das dem König alle Fluchtfelder nimmt.'],
  mateIn3: ['Matt in 3', 'Zwing den König Zug für Zug mit Schachgeboten in die Ecke.'],
  backRankMate: ['Grundreihenmatt', 'Ein König hinter eigenen Bauern ohne Luftloch ist auf der Grundreihe verwundbar.'],
  smotheredMate: ['Ersticktes Matt', 'Der Springer setzt matt, weil der König von eigenen Figuren eingesperrt ist.'],
  fork: ['Gabel', 'Eine Figur greift zwei Ziele gleichzeitig an. Nur eines kann sich retten.'],
  pin: ['Fesselung', 'Eine Figur darf nicht ziehen, weil dahinter etwas Wertvolleres steht. Greif sie an!'],
  skewer: ['Spieß', 'Die wertvolle Figur muss weichen, dahinter wird geschlagen.'],
  discoveredAttack: ['Abzugsangriff', 'Eine Figur zieht weg und öffnet die Linie für eine andere.'],
  doubleCheck: ['Doppelschach', 'Zwei Figuren geben Schach. Der König muss ziehen.'],
  hangingPiece: ['Ungedeckte Figur', 'Schau nach jeder gegnerischen Figur ohne Deckung.'],
  trappedPiece: ['Gefangene Figur', 'Eine Figur ohne sichere Felder kannst du in Ruhe angreifen.'],
  capturingDefender: ['Verteidiger schlagen', 'Schlag die Figur, die alles zusammenhält.'],
  deflection: ['Ablenkung', 'Zwing den Verteidiger, sein Feld zu verlassen.'],
  attraction: ['Hinlenkung', 'Zieh eine Figur auf ein Feld, auf dem sie angreifbar wird.'],
  defensiveMove: ['Verteidigung', 'Finde den Zug, der die Drohung wirklich abwehrt.'],
  promotion: ['Umwandlung', 'Bring den Bauern durch. Prüfe, wer ihn noch aufhalten kann.'],
  advancedPawn: ['Freibauer', 'Ein weit vorgerückter Bauer bindet gegnerische Figuren.'],
  kingsideAttack: ['Angriff am Königsflügel', 'Bring mehr Angreifer heran, als der Gegner Verteidiger hat.'],
  exposedKing: ['Offener König', 'Ein König ohne Bauernschutz ist anfällig für Schachgebote mit Tempo.'],
  endgame: ['Endspiel', 'König aktivieren und Freibauern laufen lassen.'],
  opening: ['Eröffnung', 'Frühe Fehler bestrafst du mit Entwicklung und Schachgeboten.'],
};
const ORDER = Object.keys(THEMES), MIN = 400, MAX = 2000, cache = {};
export const mainTheme = t => ORDER.find(k => t.split(' ').includes(k)) || '';
const load = b => (cache[b] ||= fetch(`data/r${b}.json`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).catch(e => { delete cache[b]; throw e; }));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// n Aufgaben rund um das Taktik-Rating pr, leicht darunter beginnend
export async function pick({ pr, themes, n = 10, seen = [] }) {
  const S = new Set(seen), mid = Math.max(MIN, Math.min(MAX, Math.floor(pr / 100) * 100)); let out = [], miss = false;
  for (const steps of [[0, -100], [100, -200], [200, -300], [300, -400], [400, -500], [500, -600], [600, -700]]) {
    const got = await Promise.allSettled(steps.map(d => mid + d).filter(b => b >= MIN && b <= MAX).map(load)); const all = got.filter(x => x.value).flatMap(x => x.value);
    miss ||= got.some(x => x.status === 'rejected');
    out.push(...shuffle(all.filter(p => !S.has(p[0]) && (!themes || p[4].split(' ').some(t => themes.includes(t)))))); if (out.length >= n * 2) break;
  }
  if (!out.length && miss) throw Error('offline');
  return out.sort((a, b) => Math.abs(a[3] - pr + 40) - Math.abs(b[3] - pr + 40)).slice(0, Math.max(n * 3, 30)).sort(() => Math.random() - .5).slice(0, n).sort((a, b) => a[3] - b[3]);
}
