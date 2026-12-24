// Dünne UCI-Schicht um Stockfish. Immer nur eine Suche gleichzeitig, weitere warten.
export class Engine {
  constructor(port) {
    this.port = port; this.cur = null; this.queue = []; this.mpv = 1; this.dead = false;
    port.onmessage = e => this.line(typeof e === 'string' ? e : e.data);
    this.ready = new Promise(r => (this.onReady = r));
    this.send('uci'); this.send('setoption name Hash value 16');
    this.send('setoption name Contempt value 0'); this.send('setoption name Analysis Contempt value Off');
    this.send('isready');
  }
  send(s) { this.port.postMessage(s); }
  // o: {fen, moves:[uci], multipv, depth, movetime, background, onInfo}
  search(o) { return new Promise(res => { this.queue.push({ ...o, res, lines: [], done: 0 }); this.next(); }); }
  next() {
    if (this.cur || !this.queue.length) return;
    const s = (this.cur = this.queue.shift()), m = s.multipv || 1;
    if (s.cancelled) { this.cur = null; s.res({ lines: [], depth: 0 }); return this.next(); }
    if (m !== this.mpv) { this.send('setoption name MultiPV value ' + m); this.mpv = m; }
    this.send('position ' + (s.fen ? 'fen ' + s.fen : 'startpos') + (s.moves?.length ? ' moves ' + s.moves.join(' ') : ''));
    this.send('go' + (s.depth ? ' depth ' + s.depth : '') + (s.movetime ? ' movetime ' + s.movetime : ''));
  }
  // Beendet die laufende Hintergrundsuche (die Engine prüft das zwischen zwei Suchtiefen)
  stop() {
    for (const q of this.queue) if (q.background) q.cancelled = true;
    const c = this.cur; if (!c || !c.background || c.stopping) return;
    c.stopping = true; this.send('stop');
  }
  line(t) {
    if (t.startsWith('readyok')) return this.onReady();
    const s = this.cur; if (!s) return;
    if (t.startsWith('bestmove')) {
      this.cur = null; s.res({ lines: s.lines.filter(Boolean), depth: s.done }); return this.next();
    }
    if (!t.startsWith('info') || !t.includes(' pv ') || t.includes('bound ')) return;
    const n = k => { const m = t.match(new RegExp(' ' + k + ' (-?\\d+)')); return m ? +m[1] : null; };
    const i = n('multipv') || 1, l = { depth: n('depth'), cp: n('cp'), mate: n('mate'), pv: t.split(' pv ')[1].trim().split(' ') };
    s.lines[i - 1] = l;
    if (i === 1) s.done = l.depth;
    s.onInfo?.(s.lines, s.done);
  }
}
// Bewertung (Sicht der Seite am Zug) als Zahl; Matt wird zu ±(10000-n)
export const val = l => l.mate != null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp;
export const winP = v => 1 / (1 + Math.exp(-0.00368208 * Math.max(-10000, Math.min(10000, v))));
