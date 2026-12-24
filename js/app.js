import { Chess } from './chess.js';
import { Engine, val, winP } from './engine.js';
import { pickMove, botSearch } from './bot.js';
import { opening } from './openings.js';
import { CLS, BAD, de, classify, explain, botNote, accuracy, playLine, reason, sent, isThreat, W } from './insight.js';
import { Board, IMG, pimg, useSet, setImg } from './board.js';
import { S, saveCfg, saveCur, saveGame, saveDrill, connect, ratings, rating } from './store.js';
import { SET_NAMES } from './pieces.js';
import * as Cloud from './cloud.js';
import { PUZZLES } from './puzzles.js';

const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const IC = { play: '<path d="M8 20h8M9 20c0-4 1-6 1-8h4c0 2 1 4 1 8M8.5 12h7"/><circle cx="12" cy="7.5" r="3.5"/>', drill: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', games: '<path d="M4 6h16M4 12h16M4 18h10"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c1 1 1 1.500 1 2.500h6c0-1 0-1.500 1-2.500A6 6 0 0 0 12 3z"/>', undo: '<path d="M4 9h11a5 5 0 0 1 0 10h-4M4 9l4-4M4 9l4 4"/>', threat: '<path d="M12 3l9 17H3zM12 10v4M12 17v.1"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', send: '<path d="M12 19V5M6 11l6-6 6 6"/>', best: '<path d="M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>' };
const ic = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const other = c => (c === 'w' ? 'b' : 'w'), sleep = ms => new Promise(r => setTimeout(r, ms));
let eng, liv, G = null, C = null, view = 0, tok = 0, pre = null, phase = 'setup', tab = 'moves', deco = {}, livep = null, sayAct = [], hintLv = 0, D = null, sideOpen = false, thinking = false;

/* ---------- Ton ---------- */
let ac; const snd = k => {
  if (!S.cfg.sound) return; try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const hit = (t, f, g, d) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); };
    const t = ac.currentTime + .005;
    if (k === 'move') hit(t, 330, .5, .08); if (k === 'cap') { hit(t, 420, .6, .07); hit(t + .045, 240, .5, .1); }
    if (k === 'check') { hit(t, 620, .4, .09); hit(t + .09, 780, .35, .12); } if (k === 'good') { hit(t, 660, .3, .12); hit(t + .11, 990, .3, .2); }
    if (k === 'bad') hit(t, 170, .5, .22); if (k === 'end') [392, 494, 587].forEach((f, i) => hit(t + i * .12, f, .3, .3));
  } catch {}
};
const mvSnd = m => snd(/[+#]/.test(m.san) ? 'check' : m.captured || m.san.includes('x') ? 'cap' : 'move');

/* ---------- Engine ---------- */
function boot(kind) {
  return new Promise((res, rej) => {
    let w; try { w = new Worker(`engine/stockfish-${kind}.js`); } catch (e) { return rej(e); }
    const t = setTimeout(() => { w.terminate(); rej(new Error('Zeitüberschreitung')); }, kind === 'wasm' ? 9000 : 25000);
    const e = new Engine({ postMessage: m => w.postMessage(m), set onmessage(f) { w.onmessage = f; } });
    w.onerror = x => { clearTimeout(t); rej(x); }; e.ready.then(() => { clearTimeout(t); res(e); });
  });
}
const engReady = boot('wasm').catch(() => boot('asm').then(e => { e.slow = true; return e; })).then(async e => { eng = e; boot(e.slow ? 'asm' : 'wasm').then(l => { liv = l; }).catch(() => { liv = e; }).then(() => liveReady()); return e; }).catch(() => { say('Die Schach-Engine konnte nicht starten. Lade die Seite bitte neu.'); return new Promise(() => {}); });

let liveReady; const livReady = new Promise(r => (liveReady = r)); // zweite Engine nur für Balken und Tipps

/* ---------- Partie-Hilfen ---------- */
const START = new Chess().fen(), lans = g => g.moves.map(m => m.uci), last = () => G.moves[G.moves.length - 1];
const fenAt = n => (n ? G.moves[n - 1].fen : G.fen0), live = () => phase === 'play' && view === G.moves.length;
const wpov = (l, turn) => (turn === 'w' ? 1 : -1) * val(l);
const evTxt = v => Math.abs(v) >= 9000 ? 'M' + (10000 - Math.abs(v)) : (Math.abs(v) >= 995 ? Math.round(Math.abs(v) / 100) + '' : (Math.abs(v) / 100).toFixed(1));
const you = v => G.color === 'w' ? v : -v;
function setBar(v, over) {
  const b = $('evalbar'), n = $('evalnum'); b.classList.toggle('off', !S.cfg.bar && phase === 'play' || phase === 'drill'); b.classList.toggle('flip', board.flip);
  if (v == null) { $('evalfill').style.transform = 'scaleY(.5)'; n.textContent = ''; return; }
  const p = over != null ? over * 100 : Math.abs(v) >= 9000 ? (v > 0 ? 100 : 0) : Math.max(4, Math.min(96, winP(v) * 100));
  $('evalfill').style.transform = `scaleY(${p / 100})`; n.textContent = over != null ? (over === .5 ? '½' : over ? '1:0' : '0:1') : evTxt(v);
  const white = over != null ? over >= .5 : v >= 0; n.classList.toggle('top', white === board.flip); n.classList.toggle('lt', !white);
  b.setAttribute('aria-label', over != null ? 'Partie beendet' : `Bewertung ${v >= 0 ? 'Weiß' : 'Schwarz'} plus ${evTxt(v)}`);
}
const barFor = n => { if (G.over && n === G.moves.length && G.white != null) return setBar(0, G.white); setBar(n ? G.moves[n - 1].v : 20); };
function threatFen(fen) { const p = fen.split(' '); p[1] = other(p[1]); p[3] = '-'; const f = p.join(' '); try { const c = new Chess(f); if (new Chess(fen).inCheck()) return null; if (c.isGameOver()) return null; return f; } catch { return null; } }
async function threat(fen) {
  const f = threatFen(fen); if (!f) return null; const r = await eng.search({ fen: f, depth: 9, movetime: 400 }), l = r.lines[0]; if (!l) return null;
  const m = isThreat(f, l); return m ? { m, why: reason(f, l.pv, l) } : { none: true };
}

/* ---------- Partie-Ablauf ---------- */
function newGame(o) {
  tok++; liv?.stop(); clearInterval(clk);
  const color = o.side === 'r' ? (Math.random() < .5 ? 'w' : 'b') : o.side, fen0 = o.fen || START;
  G = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: Date.now(), mode: o.mode, color, elo: o.elo, my: rating(), tc: o.tc, fen0, moves: [], chat: [], slips: [], hold: false, over: false, res: null };
  if (o.tc) G.clk = { w: o.tc * 1000, b: o.tc * 1000 }; G.inc = o.inc || 0;
  C = new Chess(fen0); start(); 
  say(o.fen ? 'Weiter ab dieser Stellung. Zeig mir, wie du es besser machst.' : color === 'w' ? `Hallo! Ich spiele heute auf ${o.elo}. Du hast Weiß und beginnst. ${o.mode === 'learn' ? 'Wenn ein Zug schiefgeht, halte ich kurz an.' : 'Gewertet: ohne Tipps und Zurücknehmen.'}` : `Hallo! Ich spiele heute auf ${o.elo} und beginne mit Weiß.`);
  saveCur(G); go();
}
function start() { phase = 'play'; pre = null; thinking = false; hintLv = 0; deco = {}; tab = 'moves'; sideOpen = false; view = G.moves.length; route('play', true); board.setFlip(G.color === 'b'); renderAll(); if (G.tc) clk = setInterval(tick, 200); lastT = performance.now(); }
function resume(g) { tok++; G = g; G.slips ||= []; G.chat ||= []; C = replay(G); if (last()?.by === 'u' && !last().cls) { C.undo(); G.moves.pop(); } start(); const n = last(); if (G.hold) holdSay(n); else say(n?.note || 'Weiter geht’s.', n); go(); }
const replay = g => { const c = new Chess(g.fen0); g.moves.forEach(m => c.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })); return c; };
function go() { if (G.over || G.hold) { if (G.hold) think(); return; } if (C.turn() === G.color) think(); else botTurn(); }

async function think() { // laufende Live-Bewertung der aktuellen Stellung
  const t = tok, n = G.moves.length, turn = C.turn(); await livReady; if (t !== tok || C.isGameOver()) return; let shown = 0;
  pre = { n, lines: [], depth: 0 }; const my = pre;
  livep = liv.search({ background: true, fen: G.fen0, moves: lans(G), multipv: 3, depth: eng.slow ? 11 : 18, movetime: 9000, onInfo: (l, d) => {
    if (t !== tok || pre !== my) return; my.lines = l.filter(Boolean); my.depth = d;
    if (d >= 8 && l[0] && performance.now() - shown > 180) { shown = performance.now(); const v = wpov(l[0], turn); if (n) G.moves[n - 1].v = v; if (view === n) setBar(v); }
  } });
  const r = await livep; if (t !== tok || pre !== my) return; if (r.lines.length) { my.lines = r.lines; my.depth = r.depth; }
}
// Zug n als {to, captured}, damit Zurückschlagen erkannt wird
const prevCap = n => { if (!n) return null; const x = playLine(fenAt(n - 1), [G.moves[n - 1].uci], 1)[0]; return x && { to: x.to, captured: x.captured }; };
async function userMove(m) {
  if (phase === 'drill') return drillMove(m);
  if (!live() || G.over || G.hold || C.turn() !== G.color) return;
  const t = ++tok, fen = C.fen(), legal = C.moves().length, n0 = G.moves.length, myPre = pre;
  const mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }); mvSnd(mv); clkMove(G.color);
  const node = { san: mv.san, uci: mv.lan, fen: C.fen(), by: 'u', v: n0 ? G.moves[n0 - 1].v : 20 }; G.moves.push(node);
  view = G.moves.length; hintLv = 0; deco = {}; thinking = true; renderAll();
  await engReady; liv?.stop(); if (t !== tok) return;
  let before = myPre?.n === n0 && myPre.lines.length && myPre.depth >= (eng.slow ? 8 : 10) ? myPre.lines : (await eng.search({ fen, multipv: 3, depth: eng.slow ? 8 : 12, movetime: 1200 })).lines; if (t !== tok) return;
  let reply = null, afterV, over = C.isGameOver();
  if (C.isCheckmate()) afterV = 9999; else if (over) afterV = 0;
  else { const r = await eng.search({ fen: G.fen0, moves: lans(G), depth: eng.slow ? 9 : 14, movetime: 1100 }); if (t !== tok) return; reply = r.lines[0]; afterV = reply ? -val(reply) : 0; }
  const sans = G.moves.map(x => x.san), op = G.fen0 === START ? opening(sans) : { name: '', book: false }; if (op.name) G.op = op.name;
  const prev = prevCap(n0);
  const k = classify({ fen, before, afterV, reply, move: mv, book: op.book, legalCount: legal, prev });
  const ex = explain({ fen, move: mv, before, reply, afterV, prev, cls: k.cls, ply: n0, sans });
  Object.assign(node, { v: G.color === 'w' ? afterV : -afterV, cls: k.cls, loss: +k.loss.toFixed(4), note: ex.note, sol: ex.solution, best: before[0]?.pv.slice(0, 7), reply: reply?.pv.slice(0, 7), alt: before.slice(0, 3).map(l => ({ pv: l.pv.slice(0, 5), cp: l.cp, mate: l.mate })) });
  thinking = false; if (view === G.moves.length) barFor(view);
  if (over) return finish();
  if (BAD.has(k.cls)) {
    snd('bad'); G.slips.push({ fen, uci: mv.lan, best: node.best, cls: k.cls, note: ex.note, sol: ex.solution });
    if (G.mode === 'learn' && S.cfg.pause) { G.hold = true; saveCur(G); holdSay(node); renderAll(); think(); return; }
  }
  say(ex.note, node); saveCur(G); renderAll();
  botTurn();
}
function holdSay(n) { say(n.note, n, [['Nochmal', retry, 1], ['Lösung', () => { n.sol && say(n.note + ' ' + n.sol, n, [['Nochmal', retry, 1], ['Weiter', cont]]); deco = { arrows: arrow(n.best, G.moves.length - 1) }; view = G.moves.length - 1; renderBoard(); }], ['Weiter', cont]]); }
function cont() { if (!G.hold) return; G.hold = false; tok++; liv?.stop(); deco = {}; view = G.moves.length; renderAll(); say('Alles klar, weiter geht’s.'); botTurn(); }
function retry() { if (!G.hold) return; G.hold = false; G.help = true; pop(1); say('Neuer Versuch. Prüfe vor dem Ziehen: Was wird danach angegriffen?'); go(); }
function pop(k) { tok++; liv?.stop(); while (k-- > 0 && G.moves.length) { C.undo(); G.moves.pop(); } if (G.fen0 === START) G.op = opening(G.moves.map(m => m.san)).name; thinking = false; pre = null; hintLv = 0; deco = {}; view = G.moves.length; saveCur(G); renderAll(); }
function takeback() {
  if (phase !== 'play' || G.over || G.mode !== 'learn' || !G.moves.some(m => m.by === 'u')) return; if (G.hold) return retry();
  G.help = true; pop(last().by === 'u' ? 1 : 2); say('Zurückgenommen. Du bist wieder dran.'); go();
}
async function botTurn() {
  const t = ++tok, began = performance.now(); thinking = true; renderBars(); await engReady; liv?.stop(); if (t !== tok) return;
  const fen = C.fen(), r = await eng.search({ fen: G.fen0, moves: lans(G), ...botSearch(G.elo), movetime: 2500 }); if (t !== tok) return;
  const m = pickMove(C, r.lines, G.elo), easy = C.moves().length < 4 || m.captured, want = 500 + Math.random() * (easy ? 500 : 1300);
  await sleep(Math.max(0, want - (performance.now() - began))); if (t !== tok || G.over) return;
  const wasLive = view === G.moves.length, mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }); mvSnd(mv); clkMove(other(G.color));
  const node = { san: mv.san, uci: mv.lan, fen: C.fen(), by: 'b', v: G.moves.length ? last().v : 20, note: botNote(fen, mv, r.lines.find(l => l.pv[0] === mv.lan), prevCap(G.moves.length)) };
  const op = G.fen0 === START ? opening([...G.moves.map(x => x.san), mv.san]) : {}; if (op.name) G.op = op.name;
  const prev = last(); G.moves.push(node); thinking = false; if (wasLive) { view = G.moves.length; deco = {}; }
  saveCur(G); renderAll(); if (C.isGameOver()) { node.v = C.isCheckmate() ? (G.color === 'w' ? -9999 : 9999) : 0; return finish(); }
  if (G.mode === 'learn' && wasLive) await sayBot(node, prev, t); if (t === tok) think();
}
async function sayBot(node, prev, t) {
  const keep = prev?.by === 'u' && prev.note && prev.cls !== 'forced' ? prev : null, text = (keep ? keep.note + ' ' : '') + node.note; say(text, keep); const n = sayN;
  if (C.inCheck()) return; const th = await threat(C.fen()); if (t === tok && n === sayN && th?.m) say(text + ' Achtung, da steckt eine Drohung drin.', keep);
}
function finish(how) {
  tok++; liv?.stop(); clearInterval(clk); thinking = false; G.over = true; G.hold = false;
  const mate = C.isCheckmate(); let w = .5, why = 'Remis';
  if (how) { w = how.w; why = how.why; } else if (mate) { w = C.turn() === 'w' ? 0 : 1; why = 'Schachmatt'; }
  else if (C.isStalemate()) why = 'Patt'; else if (C.isThreefoldRepetition()) why = 'Dreimalige Stellungswiederholung'; else if (C.isInsufficientMaterial()) why = 'Zu wenig Material'; else why = '50-Züge-Regel';
  G.white = w; G.res = G.color === 'w' ? w : 1 - w; G.why = why; G.acc = { u: accuracy(G.moves, 'u') };
  const old = rating(); if (G.moves.filter(m => m.by === 'u').length < 2 && how) { saveCur(null); G = null; phase = 'setup'; return route('play'); }
  saveGame(G); saveCur(null); snd('end'); const now = rating();
  phase = 'review'; view = G.moves.length; tab = 'moves'; renderAll(); summary(old, now); gradeBot();
}
async function gradeBot() { // Botzüge nachträglich einstufen, damit die Analyse vollständig ist
  const g = G, t = tok; let c = new Chess(g.fen0);
  for (let i = 0; i < g.moves.length; i++) {
    const n = g.moves[i], fen = c.fen(), legal = c.moves().length, mv = c.move({ from: n.uci.slice(0, 2), to: n.uci.slice(2, 4), promotion: n.uci[4] });
    if (n.by !== 'b' || n.cls) continue; await engReady;
    const r = await eng.search({ fen, multipv: 2, depth: eng.slow ? 8 : 11, movetime: 700 }); if (t !== tok || G !== g) return; if (!r.lines[0]) continue;
    const av = mv.color === 'w' ? n.v : -n.v, k = classify({ fen, before: r.lines, afterV: av, move: mv, prev: i ? (x => x && { to: x.to, captured: x.captured })(playLine(i > 1 ? g.moves[i - 2].fen : g.fen0, [g.moves[i - 1].uci], 1)[0]) : null, book: g.fen0 === START && opening(g.moves.slice(0, i + 1).map(x => x.san)).book, legalCount: legal });
    n.cls = k.cls; n.loss = +k.loss.toFixed(4); n.best = r.lines[0].pv.slice(0, 7);
    if (r.lines[0].pv[0] !== n.uci && (BAD.has(n.cls))) n.sol = `Für mich besser gewesen wäre ${de(playLine(fen, r.lines[0].pv, 1)[0].san)}.`;
  }
  g.acc = { u: accuracy(g.moves, 'u'), b: accuracy(g.moves, 'b') }; saveGame(g); if (G === g && phase === 'review') { renderAll(); const a = $('mAccB'); if (a) a.textContent = pct(g.acc.b); }
}
const pct = a => (a == null ? '–' : a.toFixed(1).replace('.', ','));
function summary(old, now) {
  const t = G.res === 1 ? 'Gewonnen!' : G.res ? 'Remis' : 'Verloren', slips = G.slips.length;
  modal(`<h2>${t}</h2><p class="note">${esc(G.why)} nach ${Math.ceil(G.moves.length / 2)} Zügen${G.op ? ' · ' + esc(G.op) : ''}</p>
  ${G.mode === 'rated' ? `<p>Dein Rating: <b>${now}</b> (${now >= old ? '+' : '−'}${Math.abs(now - old)})</p>` : ''}
  <div class="acc"><div><span>Deine Genauigkeit</span><b>${pct(G.acc.u)}</b></div><div><span>Coach (${G.elo})</span><b id="mAccB">${pct(G.acc.b)}</b></div></div>
  <button class="btn go big" data-a="rev">Partie analysieren</button>${slips ? `<button class="btn" data-a="drill">${slips === 1 ? 'Deinen Fehler' : `Deine ${slips} Fehler`} üben</button>` : ''}<button class="btn" data-a="again">Revanche</button>`, a => {
    if (a === 'again') newGame({ ...S.cfg, side: other(G.color), elo: G.elo, mode: G.mode, tc: G.tc, inc: G.inc }); if (a === 'drill') startDrill('own', G); if (a === 'rev' || !a) openReview(G);
  });
}
/* Uhr */
let clk, lastT = 0, lastSave = 0;
function tick() {
  const now = performance.now(), d = now - lastT; lastT = now; if (!G?.clk || G.over || G.hold || phase !== 'play') return; const s = C.turn();
  if (!G.moves.length && s === G.color) return; G.clk[s] = Math.max(0, G.clk[s] - d); drawClk(); if (now - lastSave > 5000) { lastSave = now; saveCur(G); }
  if (!G.clk[s]) finish({ w: s === 'w' ? 0 : 1, why: 'Zeit abgelaufen' });
}
const clkMove = s => { if (G.clk) G.clk[s] += G.inc * 1000; };
const tm = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function drawClk() { for (const s of 'wb') { const e = document.querySelector(`[data-clk=${s}]`); if (e) { e.textContent = tm(G.clk[s]); e.classList.toggle('on', C.turn() === s && !G.over); e.classList.toggle('low', G.clk[s] < 20000 && C.turn() === s); } } }

/* ---------- Coach-Anzeige ---------- */
let sayN = 0;
function sayText(t, node) {
  const c = node?.cls && CLS[node.cls], p = $('say'); p.innerHTML = c ? `<span class="tag" style="color:${{ '#eabb3c': '#a87a00' }[c[2]] || `color-mix(in srgb,${c[2]} 78%,#000)`}">${c[1]} ${c[0]}</span>` : ''; p.append(t);
}
function say(t, node, acts = []) {
  sayN++; sayText(t, node);
  sayAct = acts; $('sayActs').innerHTML = acts.map((a, i) => `<button data-i="${i}" class="${a[2] ? 'go' : ''}">${esc(a[0])}</button>`).join(''); $('say').scrollTop = 0;
}
$('sayActs').onclick = e => { const b = e.target.closest('button'); if (b) sayAct[b.dataset.i][1](); };

/* ---------- Musterzug: zeigt nach einem fragwürdigen Zug, was besser gewesen wäre ---------- */
let tipOpen = false;
function tipPly() { // Nummer des letzten eigenen Zuges, falls er gelb oder rot war
  if (phase !== 'play' || !G || G.over || G.hold) return 0; const n = G.moves.length;
  for (let i = n; i > Math.max(0, n - 2); i--) { const m = G.moves[i - 1]; if (m.by === 'u') return (BAD.has(m.cls) || m.cls === 'inaccuracy') && m.best?.length && m.best[0] !== m.uci ? i : 0; }
  return 0;
}
function renderTip() {
  const p = tipPly(), b = $('tip'), key = p ? G.id + p + tipOpen : ''; if (!p) tipOpen = false; b.hidden = !p; $('coach').classList.toggle('tip', !!p); if (!p) { b.dataset.k = ''; return; }
  if (b.dataset.k !== key) { b.dataset.k = key; b.className = tipOpen ? 'back' : ''; b.innerHTML = tipOpen ? ic('back') + 'Zurück zur Partie' : ic('best') + 'Musterzug anzeigen'; }
}
$('tip').onclick = () => {
  const p = tipPly(); if (!p) return; const m = G.moves[p - 1]; if (tipOpen) return jumpLive();
  jump(p - 1); tipOpen = true; deco = { arrows: arrow(m.best, p - 1) }; renderBoard(); renderTip(); say(m.sol || `Besser war ${de(playLine(fenAt(p - 1), m.best, 1)[0].san)}.`);
};
function closeTip() { if (!tipOpen) return; tipOpen = false; const p = tipPly(), m = p && G.moves[p - 1]; if (m) say(m.note, m); }

/* ---------- Tipps ---------- */
async function hint() {
  if (phase === 'drill') return drillHint();
  if (phase !== 'play' || G.over || G.hold || C.turn() !== G.color) return; if (view !== G.moves.length) jumpLive();
  const t = tok; while (!(pre?.lines[0] && pre.depth >= (eng?.slow ? 6 : 9))) { await sleep(80); if (t !== tok) return; }
  const l = pre.lines[0], m = playLine(C.fen(), l.pv, 1)[0]; if (!m) return; G.help = true; hintLv++;
  if (hintLv === 1) { deco = { marks: [{ sq: m.from, c: 'sqi' }] }; const w = reason(C.fen(), l.pv, { ...l, prev: prevCap(G.moves.length) }); say(`Schau dir ${{ p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' }[m.piece]} auf ${m.from} an. ${/Matt|matt/.test(w) ? 'Da geht etwas Entscheidendes!' : /gewinnt|Gabel/.test(w) ? 'Damit kannst du Material gewinnen.' : 'Diese Figur hat den besten Zug.'}`, null, [['Zug zeigen', hint]]); }
  else { deco = { arrows: [{ from: m.from, to: m.to, c: '#6fae3f' }] }; say(`${de(m.san)} ist der stärkste Zug.${sent(reason(C.fen(), l.pv, { ...l, prev: prevCap(G.moves.length) }))}`); }
  renderBoard();
}
async function showThreat() {
  if (phase !== 'play' || G.over || C.turn() !== G.color || G.hold) return; if (view !== G.moves.length) jumpLive(); if (C.inCheck()) return say('Du stehst im Schach. Erst das Schach abwehren: ziehen, blocken oder schlagen.'); const t = tok; const th = await threat(C.fen()); if (t !== tok) return; G.help = true;
  if (th?.m) { deco = { arrows: [{ from: th.m.from, to: th.m.to, c: '#d9483b' }] }; say(`Meine Drohung ist ${de(th.m.san)}.${sent(th.why)}`); } else { deco = {}; say('Im Moment droht dir nichts Konkretes. Gute Gelegenheit für einen eigenen Plan.'); }
  renderBoard();
}
const arrow = (pv, n, c = '#6fae3f') => { const m = pv && playLine(fenAt(n), pv, 1)[0]; return m ? [{ from: m.from, to: m.to, c }] : []; };

/* ---------- Analyse ---------- */
function openReview(g) { tok++; liv?.stop(); clearInterval(clk); G = g; G.chat ||= []; C = replay(G); phase = 'review'; tab = 'moves'; sideOpen = false; deco = {}; view = 0; route('play', true); board.setFlip(G.color === 'b'); renderAll(); const f = G.moves.findIndex(m => m.by === 'u' && BAD.has(m.cls)); jump(f < 0 ? G.moves.length : f + 1); if (G.moves.some(m => m.by === 'b' && !m.cls)) gradeBot(); }
function jump(n) {
  closeTip();
  view = Math.max(0, Math.min(G.moves.length, n)); deco = {}; if (phase === 'review') { const m = G.moves[view - 1];
    if (!m) say(`${G.op || 'Partie'}: Geh Zug für Zug durch. Mit dem Stern siehst du jeweils den besten Zug.`);
    else say((m.sol && m.by === 'u' ? m.sol + ' ' : '') + (m.by === 'b' ? `Mein Zug ${de(m.san)}. ` : '') + (m.by === 'b' ? (m.note.replace(/^Ich spiele [^.]*\./, '').trim()) : m.note || '') + (m.sol && m.by === 'b' ? ' ' + m.sol : ''), m, m.by === 'u' && BAD.has(m.cls) ? [['Ab hier spielen', () => fromHere(view - 1)]] : []);
    if (m?.best && BAD.has(m.cls)) deco = { arrows: arrow(m.best, view - 1), before: true };
  } renderBoard(); renderBars(); renderMoves(); renderActs(); barFor(view); renderTip();
}
function fromHere(n) { newGame({ fen: fenAt(n), side: G.color, elo: G.elo, mode: 'learn', tc: 0 }); }
function nextSlip() { const i = G.moves.findIndex((m, k) => k >= view && m.by === 'u' && (BAD.has(m.cls) || m.cls === 'inaccuracy')); if (i < 0) { toast('Keine weiteren Fehler'); return jump(G.moves.length); } jump(i + 1); }

/* ---------- Training ---------- */
const DAY = 864e5, IV = [0, 1, 3, 7, 21];
function ownSet(g) { const seen = new Set(), o = []; for (const x of (g ? [g] : [...S.games].reverse())) for (const s of x.slips || []) if (s.best?.length && !seen.has(s.fen)) { seen.add(s.fen); o.push({ ...s, key: 'o:' + s.fen }); } return o; }
const due = k => !(S.drill[k]?.due > Date.now());
function startDrill(kind, g) {
  let set = kind === 'own' ? ownSet(g) : PUZZLES.map(p => ({ fen: p[0], best: p[1].split(' '), th: p[2], key: 'p:' + p[0] }));
  if (!g) { const d = set.filter(p => due(p.key)); if (d.length) set = d; if (kind !== 'own') set.sort((a, b) => (S.drill[a.key]?.n || 0) - (S.drill[b.key]?.n || 0)); }
  if (!set.length) return toast('Hier gibt es noch nichts zu üben'); tok++; liv?.stop(); clearInterval(clk); D = { set: set.slice(0, 15), i: 0, kind, ok: 0 }; loadDrill();
}
function loadDrill() {
  const p = D.set[D.i]; phase = 'drill'; D.st = 'go'; D.miss = false; D.lv = 0; D.k = 0; const col = p.fen.split(' ')[1]; G = { fen0: p.fen, moves: [], color: col, chat: [], drill: true, elo: 0 }; C = new Chess(p.fen); view = 0; deco = {}; route('play', true); board.setFlip(col === 'b');
  say(`${col === 'w' ? 'Weiß' : 'Schwarz'} am Zug. ${D.kind === 'own' ? 'Hier hast du dich in einer Partie vertan. Was ist besser?' : p.th === 'Matt in 1' ? 'Setze in einem Zug matt!' : p.th?.startsWith('Matt') ? 'Finde das erzwungene Matt!' : 'Finde den Zug, der Material gewinnt!'}`); setBar(null); renderAll();
}
const mateLeft = p => (p.th?.startsWith('Matt') ? Math.ceil((p.best.length - D.k) / 2) : 0);
async function drillMove(m) {
  if (D.st !== 'go') return; const p = D.set[D.i], fen = C.fen(), mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }), t = ++tok; mvSnd(mv); G.moves.push({ san: mv.san, uci: mv.lan, fen: C.fen(), by: 'u' }); view = G.moves.length; deco = {}; D.st = 'wait'; renderBoard(); renderActs();
  const sol = p.best; let ok = mv.lan === sol[D.k] || C.isCheckmate(), v = null;
  if (!ok) { await engReady; const a = await eng.search({ fen, depth: 12, movetime: 900 }), b = C.isGameOver() ? null : await eng.search({ fen: C.fen(), depth: 12, movetime: 900 }); if (t !== tok) return; const bv = val(a.lines[0]), av = b?.lines[0] ? -val(b.lines[0]) : 0; v = av; const need = mateLeft(p) - 1, bl = b?.lines[0]; ok = mateLeft(p) ? !!bl && bl.mate < 0 && -bl.mate <= need : winP(bv) - winP(av) < .04; if (ok) D.off = true; }
  if (!ok) { snd('bad'); D.miss = true; D.st = 'no'; say(`${de(mv.san)} ist es noch nicht. Schau noch einmal auf alle Schachgebote, Schlagzüge und Drohungen.`, { cls: 'mistake' }, [['Nochmal', () => { C.undo(); G.moves.pop(); view = G.moves.length; D.st = 'go'; deco = {}; say('Versuch es noch einmal.'); renderAll(); }, 1], ['Lösung zeigen', drillSolve]]); return renderAll(); }
  const more = D.kind !== 'own' && !C.isGameOver() && !D.off && sol.length > D.k + 2 && p.th?.startsWith('Matt');
  if (more) { D.k += 2; await sleep(450); if (t !== tok) return; const u = sol[D.k - 1], x = C.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); mvSnd(x); G.moves.push({ san: x.san, uci: x.lan, fen: C.fen(), by: 'b' }); view = G.moves.length; D.st = 'go'; say('Richtig! Weiter, wie geht es zu Ende?', { cls: 'best' }); return renderAll(); }
  snd('good'); done(true); const best = mv.lan === sol[D.k]; say(best ? `${de(mv.san)} ist richtig.${sent(reason(fen, sol.slice(D.k), { mate: mateLeft(p) || null }))}` : `${de(mv.san)} ist genauso stark.`, { cls: C.isCheckmate() || mv.lan === sol[D.k] ? 'best' : 'excellent' }, nextBtn()); renderAll();
}
function done(ok) { D.off = false; D.st = 'done'; const k = D.set[D.i].key, r = S.drill[k] || { n: 0 }; r.n = ok && !D.miss && !D.lv ? Math.min(4, r.n + 1) : 0; r.due = Date.now() + IV[r.n] * DAY; S.drill[k] = r; if (ok && !D.miss && !D.lv) D.ok++; if (ok) S.drill.solved = (S.drill.solved || 0) + 1; saveDrill(); }
const nextBtn = () => [[D.i + 1 < D.set.length ? 'Nächste Aufgabe' : 'Fertig', () => { if (++D.i < D.set.length) loadDrill(); else { toast(`${D.ok} von ${D.set.length} auf Anhieb gelöst`); D = null; G = null; phase = 'setup'; route('train'); } }, 1]];
function drillHint() { if (D.st !== 'go') return; const u = D.set[D.i].best[D.k]; D.lv = 1; deco = { marks: [{ sq: u.slice(0, 2), c: 'sqi' }] }; say('Diese Figur macht den entscheidenden Zug.', null, [['Lösung zeigen', drillSolve]]); renderBoard(); }
function drillSolve() { const p = D.set[D.i]; tok++; while (G.moves.length > D.k) { C.undo(); G.moves.pop(); } view = G.moves.length; const f = C.fen(), u = p.best[D.k]; D.miss = true; done(false); const m = playLine(f, [u], 1)[0]; deco = { arrows: [{ from: m.from, to: m.to, c: '#6fae3f' }] }; say(`Die Lösung ist ${de(m.san)}.${sent(reason(f, p.best.slice(D.k), { mate: mateLeft(p) || null }))}`, null, nextBtn()); renderAll(); }

/* ---------- Darstellung ---------- */
const board = new Board($('board'), {
  onMove: m => userMove(m), canMove: () => (phase === 'drill' ? D.st === 'go' : live() && !G.over && !G.hold && C.turn() === G.color),
  legal: sq => { const p = C.get(sq); return p && p.color === G.color ? C.moves({ square: sq, verbose: true }) : null; },
});
$('board').addEventListener('pointerdown', () => { if (phase === 'play' && G && view < G.moves.length && !G.hold) { jumpLive(); } });
const jumpLive = () => { closeTip(); view = G.moves.length; deco = {}; renderAll(); };
const setsHtml = () => `<div class="sets">${Object.entries(SET_NAMES).map(([k, n]) => `<button data-set="${k}" class="${S.cfg.pieces === k ? 'on' : ''}"><div>${['wN', 'bQ', 'wK', 'bN'].map(p => `<img src="${setImg(k)[p]}" alt="">`).join('')}</div>${n}</button>`).join('')}</div>`;
function applySet() { useSet(S.cfg.pieces); board.redraw(); $('face').innerHTML = pimg('wN'); if (G) renderBars(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (!b) return; S.cfg.pieces = b.dataset.set; saveCfg(); applySet(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
applySet();
function renderBoard() {
  if (!G) return; const before = deco.before, n = before ? view - 1 : view, m = G.moves[view - 1], shown = G.moves[n - 1]; board.set(fenAt(view), m);
  const marks = [...(deco.marks || [])], c = new Chess(fenAt(view)); if (m) marks.push({ sq: m.uci.slice(0, 2), c: 'sqh' }, { sq: m.uci.slice(2, 4), c: 'sqh' });
  if (c.inCheck()) marks.push({ sq: c.board().flat().find(x => x?.type === 'k' && x.color === c.turn()).square, c: 'sqc' });
  const k = m?.cls && (phase === 'review' || m.by === 'u') && CLS[m.cls]; board.deco({ marks, arrows: deco.arrows, badge: k && !deco.arrows?.some(a => a.to === m.uci.slice(2, 4)) || k && phase === 'review' ? { sq: m.uci.slice(2, 4), t: k[1], c: k[2] } : null });
}
function renderBars() {
  if (!G) return; const fen = fenAt(view).split(' ')[0], cnt = {}; for (const ch of fen) if (/[a-z]/i.test(ch)) cnt[ch] = (cnt[ch] || 0) + 1;
  const full = { p: 8, n: 2, b: 2, r: 2, q: 1 }, bar = (id, s) => {
    const mine = s === G.color, o = other(s); let d = 0, h = ''; const got = t => cnt[o === 'w' ? t.toUpperCase() : t] || 0, have = t => cnt[s === 'w' ? t.toUpperCase() : t] || 0;
    for (const t in full) { d += (have(t) - got(t)) * W[t]; for (let i = got(t); i < full[t]; i++) h += `<img src="${IMG[o + t.toUpperCase()]}" alt="">`; }
    if (G.fen0 !== START) h = '';
    $(id).innerHTML = `<div class="ava ${mine ? '' : 'c'}">${pimg(mine ? s + 'K' : 'wN')}</div><div><div class="nm">${mine ? 'Du' : phase === 'drill' ? 'Gegner' : 'Coach'} <small>${phase === 'drill' ? '' : mine ? G.my || rating() : G.elo}</small></div><div class="cap">${h}${d > 0 ? `<u>+${d}</u>` : ''}</div></div>` + (G.clk ? `<div class="clk" data-clk="${s}"></div>` : !mine && thinking && phase === 'play' ? '<div class="think dots">denkt nach</div>' : '');
  }; bar('pTop', board.flip ? 'w' : 'b'); bar('pBot', board.flip ? 'b' : 'w'); if (G.clk) drawClk();
}
const mvBtn = (m, i) => { const c = m.cls && (phase === 'review' || m.by === 'u') && CLS[m.cls]; return `<button class="mv${view === i + 1 ? ' on' : ''}" data-n="${i + 1}">${esc(de(m.san))}${c && !['good', 'excellent', 'forced', 'book', 'best'].includes(m.cls) ? `<i style="color:${c[2]}">${c[1]}</i>` : ''}</button>`; };
function renderMoves() {
  if (!G) return; const off = G.fen0.split(' ')[1] === 'b' ? 1 : 0;
  $('strip').innerHTML = G.moves.length ? G.moves.map((m, i) => ((i + off) % 2 ? '' : `<span>${(i + off) / 2 + 1}.</span>`) + mvBtn(m, i)).join('') : `<em>${phase === 'drill' ? `Aufgabe ${D.i + 1} von ${D.set.length}` : 'Noch keine Züge'}</em>`;
  const box = $('moves'); if (box) { let h = off ? '<em>1</em><span></span>' : ''; G.moves.forEach((m, i) => { const j = i + off; if (j % 2 === 0) h += `<em>${j / 2 + 1}</em>`; h += mvBtn(m, i); }); box.innerHTML = h || '<p class="note" style="grid-column:1/-1;padding:12px">Hier erscheinen die Züge.</p>'; }
  for (const b of document.querySelectorAll('.mv.on')) { const p = b.closest('.strip,.pbody'); if (p) { if (p.id === 'strip') p.scrollLeft = b.offsetLeft - p.clientWidth / 2; else { const y = b.offsetTop - p.offsetTop; if (y < p.scrollTop || y > p.scrollTop + p.clientHeight - 40) p.scrollTop = y - p.clientHeight / 2; } } }
  drawGraph();
}
function renderActs() {
  if (!G) return; const b = (k, i, t, dis, c = '') => `<button data-a="${k}" class="${c}" ${dis ? 'disabled' : ''}>${ic(i)}<span>${t}</span></button>`, L = G.mode === 'learn', mine = phase === 'play' && C.turn() === G.color && !G.hold && !G.over;
  $('acts').innerHTML = phase === 'drill' ? b('quit', 'back', 'Beenden') + b('hint', 'hint', 'Tipp', D.st !== 'go') + b('solve', 'best', 'Lösung', D.st === 'done' || D.st === 'wait') + b('skip', 'next', 'Weiter')
    : phase === 'review' ? b('home', 'back', 'Fertig') + b('prev', 'left', 'Zurück', !view) + b('next', 'right', 'Vor', view === G.moves.length) + b('slip', 'threat', 'Fehler') + b('best', 'best', 'Bester', !G.moves[view - 1]?.best) + b('side', 'games', 'Details', 0, 'only-s')
      : L ? b('menu', 'more', 'Menü') + b('undo', 'undo', 'Zurück', !G.moves.some(m => m.by === 'u')) + b('hint', 'hint', 'Tipp', !mine) + b('threat', 'threat', 'Droht was?', !mine) + b('side', 'games', 'Züge', 0, 'only-s')
        : b('menu', 'more', 'Menü') + b('prev', 'left', 'Zurück', !view) + b('next', 'right', 'Vor', view === G.moves.length) + b('side', 'games', 'Züge', 0, 'only-s');
}
function renderSide() {
  const el = $('side'); document.body.dataset.board = S.cfg.board; if (phase === 'setup') return setup(el); if (!G) return; el.classList.toggle('open', sideOpen);
  if (phase === 'drill') { el.innerHTML = `<div class="pad stack"><h2>${D.kind === 'own' ? 'Aus deinen Fehlern' : 'Taktik'}</h2><p>Aufgabe ${D.i + 1} von ${D.set.length}${D.st === 'done' && D.set[D.i].th ? ' · ' + esc(D.set[D.i].th) : ''}</p><p class="note">Auf Anhieb gelöste Aufgaben kommen nach 1, 3, 7 und 21 Tagen wieder, falsch gelöste sofort.</p></div>`; return; }
  let h = `<div class="tabs"><button data-t="moves" class="${tab === 'moves' ? 'on' : ''}">${phase === 'review' ? 'Analyse' : 'Züge'}</button><button class="x" data-t="x" aria-label="Schließen">${ic('x')}</button></div>`;
  if (G.op) h += `<div class="op">${esc(G.op)}</div>`;
  {
    h += '<div class="pbody">'; if (phase === 'review') {
      h += `<div class="acc"><div><span>Deine Genauigkeit</span><b>${pct(G.acc?.u)}</b></div><div><span>Coach (${G.elo})</span><b>${pct(G.acc?.b)}</b></div></div>`; }
    h += '<svg class="graph" id="graph" aria-label="Bewertungsverlauf"></svg>';
    h += '<div class="moves" id="moves"></div>';
    if (phase === 'review') { const n = (k, by) => G.moves.filter(m => m.cls === k && m.by === by).length; h += `<div class="ct"><span></span><small>Du</small><span></span><small>Coach</small>${Object.entries(CLS).filter(([k]) => k !== 'forced').map(([k, c]) => `<span>${c[0]}</span><b style="color:${c[2]}">${n(k, 'u')}</b><i class="b" style="background:${c[2]};font-style:normal">${c[1]}</i><b style="color:${c[2]}">${n(k, 'b')}</b>`).join('')}</div>`; }
    h += '</div>'; }
  el.innerHTML = h; renderMoves();
}
function drawGraph() {
  const s = $('graph'); if (!s || !G) return; const w = s.clientWidth || 300, h = 92, n = Math.max(1, G.moves.length), X = i => i / n * w, Y = v => h - winP(v ?? 0) * h; s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pts = [[0, Y(20)], ...G.moves.map((m, i) => [X(i + 1), Math.abs(m.v) >= 9000 ? (m.v > 0 ? 0 : h) : Y(m.v)])];
  s.innerHTML = `<path d="M0 ${h}L${pts.map(p => p.map(x => x.toFixed(1)).join(' ')).join('L')}V${pts.at(-1)[1].toFixed(1)}H${w}V${h}Z" fill="#fbfaf6"/><path d="M0 ${h / 2}H${w}" stroke="#9a968c" stroke-dasharray="3 4"/><path d="M${X(view)} 0V${h}" stroke="#6fa644" stroke-width="2"/>` + G.moves.map((m, i) => m.cls && m.by === 'u' && BAD.has(m.cls) ? `<circle cx="${X(i + 1)}" cy="${Math.max(5, Math.min(h - 5, pts[i + 1][1]))}" r="4.500" fill="${CLS[m.cls][2]}" stroke="#23221f"/>` : '').join('');
}
function renderAll() { renderTip(); document.body.classList.toggle('ingame', phase !== 'setup' && !$('stage').hidden); $('stage').className = phase === 'setup' ? 'setup' : ''; document.body.dataset.board = S.cfg.board; if (phase !== 'setup') { renderBoard(); renderBars(); renderActs(); if (phase !== 'drill') barFor(view); } renderSide(); if (phase !== 'setup') renderMoves(); }

/* Startbildschirm */
const TCS = [[0, 0, 'Ohne Uhr'], [300, 0, '5 Min'], [600, 0, '10 Min'], [900, 10, '15 | 10'], [1800, 0, '30 Min']];
const LV = e => e < 400 ? 'Kennt die Regeln, lässt oft Figuren stehen.' : e < 700 ? 'Übersieht Drohungen und einfache Taktik, so wie viele Einsteiger.' : e < 1000 ? 'Entwickelt vernünftig, patzt aber noch regelmäßig.' : e < 1300 ? 'Solider Hobbyspieler, nutzt einzügige Fehler meist aus.' : e < 1700 ? 'Vereinsniveau, sieht kurze Taktiken zuverlässig.' : e < 2100 ? 'Starker Vereinsspieler, bestraft fast jeden Fehler.' : 'Meisterniveau. Hier wird es sehr schwer.';
function setup(el) {
  const c = S.cfg, me = rating(); if (!c.tcSet) c.inc = c.inc || 0;
  el.innerHTML = `<div class="pad stack"><h1>Neue Partie</h1>${S.cur && !S.cur.none && S.cur.moves?.length ? `<button class="btn big" data-a="resume">Partie fortsetzen (Zug ${Math.ceil(S.cur.moves.length / 2)})</button>` : ''}
  <div><div class="lab">Stärke des Gegners <small>Du: ${me}</small></div><div class="elo"><output id="eloOut">${c.elo}</output><p id="eloTxt">${LV(c.elo)}</p></div><input type="range" id="elo" min="200" max="2400" step="50" value="${c.elo}" style="--p:${(c.elo - 200) / 22}%" aria-label="Rating des Gegners"><div class="chips">${[['Leichter', -150], ['Gleich stark', 0], ['Fordernd', 150]].map(([t, d]) => { const e = Math.max(200, Math.min(2400, Math.round((me + d) / 50) * 50)); return `<button data-e="${e}" class="${e === c.elo ? 'on' : ''}">${t} · ${e}</button>`; }).join('')}</div></div>
  <div><div class="lab">Modus</div><div class="seg">${[['learn', 'Lernpartie'], ['rated', 'Gewertet']].map(([k, t]) => `<button data-k="mode" data-v="${k}" class="${c.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div><p class="note" style="margin-top:8px">${c.mode === 'learn' ? 'Mit Tipps, Zurücknehmen und Coach nach jedem Zug. Zählt nicht fürs Rating.' : 'Ohne Tipps und Zurücknehmen. Dein Rating ändert sich nach der Partie.'}</p></div>
  <div><div class="lab">Deine Farbe</div><div class="seg">${[['w', pimg('wK') + 'Weiß'], ['r', 'Zufall'], ['b', pimg('bK') + 'Schwarz']].map(([k, t]) => `<button data-k="side" data-v="${k}" class="${c.side === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
  <div><div class="lab">Bedenkzeit</div><div class="chips">${TCS.map(t => `<button data-tc="${t[0]}" data-inc="${t[1]}" class="${c.tc === t[0] ? 'on' : ''}">${t[2]}</button>`).join('')}</div></div>
  <button class="btn go big" data-a="start">Spielen</button></div>`;
  const r = $('elo'); r.oninput = () => { c.elo = +r.value; $('eloOut').textContent = c.elo; $('eloTxt').textContent = LV(c.elo); r.style.setProperty('--p', (c.elo - 200) / 22 + '%'); el.querySelectorAll('[data-e]').forEach(b => b.classList.toggle('on', +b.dataset.e === c.elo)); }; r.onchange = saveCfg;
}
$('side').onclick = e => {
  const b = e.target.closest('button'); if (e.target.closest('#graph')) { const s = $('graph'), r = s.getBoundingClientRect(); return jump(Math.round((e.clientX - r.left) / r.width * G.moves.length)); } if (!b) return; const d = b.dataset, c = S.cfg;
  if (d.n) { return jump(+d.n); } if (d.t) { if (d.t === 'x') sideOpen = false; else tab = d.t; return renderSide(); }
  if (d.e) { c.elo = +d.e; saveCfg(); return renderSide(); } if (d.k) { c[d.k] = d.v; saveCfg(); return renderSide(); } if (d.tc) { c.tc = +d.tc; c.inc = +d.inc; saveCfg(); return renderSide(); }
  if (d.a === 'resume') return resume(JSON.parse(JSON.stringify(S.cur)));
  if (d.a === 'start') { if (S.cur && !S.cur.none && S.cur.moves?.length > 3) return modal(`<h2>Neue Partie?</h2><p class="note">${S.cur.mode === 'rated' ? 'Deine laufende gewertete Partie zählt dann als aufgegeben.' : 'Deine laufende Partie wird verworfen.'}</p><button class="btn go" data-a="y">Neue Partie starten</button><button class="btn" data-a="n">Abbrechen</button>`, a => { if (a !== 'y') return; if (S.cur.mode === 'rated') { const g = { ...S.cur, over: true, hold: false, res: 0, white: S.cur.color === 'w' ? 0 : 1, why: 'Aufgegeben' }; g.acc = { u: accuracy(g.moves, 'u') }; saveGame(g); } newGame(c); }); newGame(c); }
};
$('strip').onclick = e => { const b = e.target.closest('[data-n]'); if (b) jump(+b.dataset.n); };
$('acts').onclick = e => {
  const a = e.target.closest('button')?.dataset.a; if (!a) return;
  ({ hint, undo: takeback, threat: showThreat, prev: () => jump(view - 1), next: () => jump(view + 1), slip: nextSlip, home: () => { G = null; tok++; phase = 'setup'; route('play'); },
    best: () => { const m = G.moves[view - 1]; if (m?.best) { deco = deco.arrows ? {} : { arrows: arrow(m.best, view - 1) }; renderBoard(); if (deco.arrows) toast('Grün: der beste Zug an dieser Stelle'); } }, side: () => { sideOpen = true; renderSide(); }, menu, quit: () => { D = null; G = null; tok++; phase = 'setup'; route('train'); }, solve: drillSolve,
    skip: () => { tok++; if (++D.i < D.set.length) { loadDrill(); } else { D = null; G = null; phase = 'setup'; route('train'); } } })[a]?.();
};
function leave() { if (last()?.by === 'u' && !last().cls && !G.over) { C.undo(); G.moves.pop(); } saveCur(G); }
function menu() {
  const can = G.moves.length > 0; modal(`<h2>Partie</h2><button class="btn" data-a="flip">Brett drehen</button>${canFs() ? `<button class="btn" data-a="full">${isFs() ? 'Vollbild beenden' : 'Vollbild'}</button>` : ''}<button class="btn" data-a="sets">Figuren ändern</button><button class="btn" data-a="bar">Bewertungsbalken ${S.cfg.bar ? 'ausblenden' : 'einblenden'}</button><button class="btn" data-a="draw" ${can && G.moves.length > 19 && !G.hold ? '' : 'disabled'}>Remis anbieten</button><button class="btn" data-a="res" ${can ? '' : 'disabled'}>Aufgeben</button><button class="btn" data-a="leave">Pause, später weiterspielen</button><button class="btn go" data-a="">Weiterspielen</button>`, a => {
    if (a === 'full') fullscreen();
    if (a === 'sets') modal(`<h2>Figuren</h2>${setsHtml()}<button class="btn go" data-a="ok">Fertig</button>`);
    if (a === 'flip') { board.setFlip(!board.flip); renderAll(); } if (a === 'bar') { S.cfg.bar = !S.cfg.bar; saveCfg(); renderAll(); }
    if (a === 'draw') { const v = -you(last().v); if (v < -60 || (Math.abs(v) < 40 && G.moves.length > 60)) finish({ w: .5, why: 'Remis vereinbart' }); else say('Danke, aber ich möchte weiterspielen.'); }
    if (a === 'res') modal('<h2>Aufgeben?</h2><button class="btn go" data-a="n">Weiterspielen</button><button class="btn" data-a="y">Ja, aufgeben</button>', x => x === 'y' && finish({ w: G.color === 'w' ? 0 : 1, why: 'Aufgegeben' }));
    if (a === 'leave') { leave(); tok++; liv?.stop(); clearInterval(clk); G = null; phase = 'setup'; route('play'); }
  });
}
let mcb; function modal(h, cb) { mcb = cb; $('modal').innerHTML = `<div class="dlg" role="dialog" aria-modal="true">${h}</div>`; $('modal').hidden = false; $('modal').querySelector('button')?.focus({ preventScroll: true }); }
$('modal').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.set) return; if (b || e.target === $('modal')) { const f = mcb; mcb = null; $('modal').hidden = true; f?.(b?.dataset.a); } };
let tt; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) return $('modal').click(); if (e.target.matches('input') || !G || phase === 'drill' || !$('modal').hidden) return; if (e.key === 'ArrowLeft') jump(view - 1); if (e.key === 'ArrowRight') jump(view + 1); if (e.key === 'f' && !e.metaKey && !e.ctrlKey) { board.setFlip(!board.flip); renderAll(); } });
addEventListener('resize', () => { drawGraph(); if (!$('page').hidden) drawRating(); });

/* PC-Ansicht: Coach und Knöpfe wandern neben das Brett */
const wide = matchMedia('(min-width:900px)');
function place() { if (wide.matches) { $('right').prepend($('coach')); $('right').append($('acts')); } else { document.querySelector('.left').prepend($('coach')); document.querySelector('.left').append($('acts')); } }
wide.addEventListener('change', () => { place(); if (G || phase === 'setup') renderAll(); }); place();
const canFs = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function fullscreen() { const d = document, e = d.documentElement; try { if (isFs()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await (e.requestFullscreen || e.webkitRequestFullscreen).call(e); } catch { toast('Vollbild ist hier gesperrt. Öffne die App in einem eigenen Tab.'); } }
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { const b = document.querySelector('.fs'); b.querySelector('span').textContent = isFs() ? 'Beenden' : 'Vollbild'; b.setAttribute('aria-label', isFs() ? 'Vollbild beenden' : 'Vollbild'); });

/* ---------- Seiten ---------- */
let page = 'play'; const NAV = [['play', 'play', 'Spielen'], ['train', 'drill', 'Üben'], ['games', 'games', 'Partien'], ['me', 'me', 'Profil']];
$('nav').innerHTML = '<h1>Schachcoach</h1>' + NAV.map(([k, i, t]) => `<button data-p="${k}" aria-label="${t}">${ic(i)}<span>${t}</span></button>`).join('') + `<button class="fs" data-fs="1" aria-label="Vollbild">${ic('full')}<span>Vollbild</span></button>`;
$('nav').onclick = e => { if (e.target.closest('[data-fs]')) return fullscreen(); const p = e.target.closest('button')?.dataset.p; if (!p) return; if (phase !== 'setup' && !(p === 'play' && phase === 'play')) { if (phase === 'play' && G && !G.over) leave(); tok++; liv?.stop(); clearInterval(clk); G = null; D = null; phase = 'setup'; } route(p); };
function route(p, inner) {
  page = p; $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.p === (D && phase === 'drill' ? 'train' : p))); $('stage').hidden = p !== 'play'; $('page').hidden = p === 'play'; if (!inner) scrollTo(0, 0);
  if (p === 'play') { if (phase === 'setup') { say(S.games.length ? 'Lust auf eine Runde? Stell mich so stark ein, wie du möchtest.' : 'Hallo, ich bin dein Gegner und Coach. Stell mein Rating ein, dann erkläre ich dir während der Partie jeden Fehler.'); if (!G) { board.set(START); board.deco(); board.setFlip(false); $('pTop').innerHTML = $('pBot').innerHTML = $('strip').innerHTML = $('acts').innerHTML = ''; setBar(null); } } if (!inner || phase === 'setup') renderAll(); return; }
  document.body.classList.remove('ingame'); ({ train, games, me })[p]();
}
function train() {
  const own = ownSet(), od = own.filter(p => due(p.key)).length, pd = PUZZLES.filter(p => due('p:' + p[0])).length;
  $('page').innerHTML = `<div class="wrap"><h1>Üben</h1><div class="two"><button class="pick" data-a="own" ${own.length ? '' : 'disabled'}>${pimg('bN')}<div><b>Aus deinen Fehlern</b><span>${own.length ? `${od} fällig, ${own.length} insgesamt. Jede Aufgabe stammt aus deinen Partien.` : 'Nach deiner ersten Partie entstehen hier Aufgaben aus deinen eigenen Fehlern.'}</span></div></button><button class="pick" data-a="tac">${pimg('wQ')}<div><b>Taktik</b><span>${pd} von ${PUZZLES.length} Aufgaben fällig: Matt in 1 und 2, Figuren gewinnen, Gabeln.</span></div></button></div><p class="note">Bisher gelöst: ${S.drill.solved || 0}. Was du auf Anhieb löst, kommt nach 1, 3, 7 und 21 Tagen wieder. So bleibt es hängen.</p></div>`;
}
/* Spielstand als Text: zum Umziehen oder Sichern */
const dump = () => JSON.stringify({ schach: 1, cfg: S.cfg, drill: S.drill, games: S.games });
async function copyDump() { try { await navigator.clipboard.writeText(dump()); toast(`Kopiert: ${S.games.length} Partien`); } catch { modal(`<h2>Spielstand</h2><p class="note">Alles markieren und kopieren.</p><textarea class="dump" readonly aria-label="Spielstand">${esc(dump())}</textarea><button class="btn go" data-a="x">Fertig</button>`); const t = document.querySelector('.dump'); t.onclick = e => { e.stopPropagation(); t.select(); }; } }
function pasteDump() {
  modal(`<h2>Spielstand einfügen</h2><p class="note">Füge den kopierten Text aus der alten App ein. Vorhandene Partien bleiben erhalten.</p><textarea class="dump" id="dumpIn" placeholder="Hier einfügen" aria-label="Spielstand"></textarea><p id="cMsg" role="alert"></p><button class="btn go" id="dumpGo">Übernehmen</button><button class="btn" data-a="x">Abbrechen</button>`);
  $('dumpIn').onclick = e => e.stopPropagation();
  $('dumpGo').onclick = e => {
    e.stopPropagation(); let d; try { d = JSON.parse($('dumpIn').value.trim()); } catch {}
    if (d?.schach !== 1 || !Array.isArray(d.games)) return ($('cMsg').textContent = 'Das ist kein gültiger Spielstand. Kopiere ihn noch einmal vollständig.');
    let n = 0; for (const g of d.games) if (g?.id && Array.isArray(g.moves) && !S.games.some(x => x.id === g.id)) { delete g.chat; saveGame(g); n++; }
    if (d.cfg) { Object.assign(S.cfg, d.cfg); delete S.cfg.ai; saveCfg(); } if (d.drill && !(S.drill.solved > d.drill.solved)) { Object.assign(S.drill, d.drill); saveDrill(); }
    $('modal').hidden = true; applySet(); me(); toast(`${n} Partien übernommen`);
  };
}
const dt = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function games() {
  const l = [...S.games].reverse(); $('page').innerHTML = `<div class="wrap"><h1>Partien</h1>${l.length ? `<div class="list">${l.map(g => `<button class="game" data-g="${esc(g.id)}"><span class="res ${g.res === 1 ? 'w' : g.res ? 'd' : 'l'}">${g.res === 1 ? '+' : g.res ? '=' : '−'}</span><p>${esc(g.op || 'Freies Spiel')}<br><small>Coach ${g.elo} · ${g.mode === 'rated' ? 'Gewertet' : 'Lernpartie'} · ${dt(g.ts)}</small></p><span class="r">${pct(g.acc?.u)}<br><small>Genauigkeit</small></span></button>`).join('')}</div>` : `<div class="card stack"><p>Noch keine Partie gespielt. Jede beendete Partie landet hier mit kompletter Analyse.</p><button class="btn go" data-a="play">Erste Partie spielen</button></div>`}</div>`;
}
function me() {
  const c = S.cfg, h = ratings(), g = S.games, w = g.filter(x => x.res === 1).length, ac = g.slice(-10).map(x => x.acc?.u).filter(x => x != null), sw = (k, t, s) => `<div class="row"><p>${t}<small>${s}</small></p><button class="sw" role="switch" aria-checked="${!!c[k]}" aria-label="${t}" data-sw="${k}"></button></div>`;
  $('page').innerHTML = `<div class="wrap"><h1>Profil</h1><div class="card hero"><span class="note">Dein Rating hier</span><b>${h.at(-1).r}</b>${h.length > 1 ? '<svg id="rg" style="width:100%;height:120px;margin-top:8px" aria-label="Ratingverlauf"></svg>' : '<p class="note">Der Verlauf startet mit deiner ersten gewerteten Partie.</p>'}</div>
  <div class="stats"><div><b>${g.length}</b><span>Partien</span></div><div><b>${g.length ? Math.round(w / g.length * 100) + ' %' : '–'}</b><span>gewonnen</span></div><div><b>${ac.length ? pct(ac.reduce((a, b) => a + b, 0) / ac.length) : '–'}</b><span>Ø Genauigkeit, letzte 10</span></div></div>
  <div class="card"><h2>Lernen</h2>${sw('pause', 'Bei Fehlern anhalten', 'In Lernpartien darfst du es direkt neu versuchen')}${sw('bar', 'Bewertungsbalken', 'Zeigt live, wer vorne liegt')}</div>
  ${Cloud.card()}
  <div class="card stack"><h2>Spielstand</h2><p class="note">Aus der alten App übernehmen oder als Text sichern.</p><div class="row" style="justify-content:flex-start;flex-wrap:wrap"><button class="btn" data-dump="in">Einfügen</button><button class="btn" data-dump="out">Kopieren</button></div></div>
  <div class="card stack"><h2>Figuren</h2>${setsHtml()}</div>
  <div class="card"><h2>Brett und Ton</h2>${sw('sound', 'Töne', 'Beim Ziehen und Schlagen')}<div class="lab" style="margin-top:12px">Brettfarbe</div><div class="seg">${[['gruen', 'Grün'], ['holz', 'Holz'], ['blau', 'Blau'], ['grau', 'Grau']].map(([k, t]) => `<button data-k="board" data-v="${k}" class="${c.board === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
  <div class="card"><h2>Startrating</h2><p class="note" style="margin:6px 0 10px">Trag dein echtes Rating ein. Daraus und aus deinen gewerteten Partien ergibt sich dein Rating hier.</p><div class="row" style="justify-content:flex-start"><button class="btn" data-st="-50" aria-label="Minus 50">−50</button><b style="font-size:26px;min-width:76px;text-align:center">${c.start}</b><button class="btn" data-st="50" aria-label="Plus 50">+50</button></div></div>
  <p class="note">Die Gegnerstärken sind Näherungswerte, kein offizielles Rating. Berechnungen: <a href="https://github.com/niklasf/stockfish.js">Stockfish.js</a> (GPL v3), Regeln: <a href="https://github.com/jhlywa/chess.js">chess.js</a>, Figuren (teils umgefärbt): Staunton und Holz nach Maurizio Monge (MIT), Modern nach Maxime Chupin (GPL v3), Klassisch von Colin M.L. Burnett (GPL v2+), Buchdruck von Armando Hernandez Marroquin (GPL v2+), Rund von RhosGFX (CC0).</p></div>`; drawRating();
}
function drawRating() { const s = $('rg'); if (!s) return; const h = ratings(), w = s.clientWidth, H = 120, a = Math.min(...h.map(x => x.r)) - 15, b = Math.max(...h.map(x => x.r)) + 15, X = i => 6 + i / (h.length - 1) * (w - 60), Y = r => H - 8 - (r - a) / (b - a) * (H - 16); s.setAttribute('viewBox', `0 0 ${w} ${H}`); s.innerHTML = `<polyline points="${h.map((x, i) => X(i) + ',' + Y(x.r)).join(' ')}" fill="none" stroke="#7fb04c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(h.length - 1)}" cy="${Y(h.at(-1).r)}" r="5" fill="#fbfaf6"/><text x="${X(h.length - 1) + 10}" y="${Y(h.at(-1).r) + 5}" fill="#f5f3ee" font-size="15" font-weight="700">${h.at(-1).r}</text>`; }
$('page').onclick = e => {
  if (Cloud.click(e)) return; const dd = e.target.closest('[data-dump]')?.dataset.dump; if (dd) return dd === 'in' ? pasteDump() : copyDump();
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.a === 'own') startDrill('own'); if (d.a === 'tac') startDrill('tac'); if (d.a === 'play') route('play'); if (d.g) openReview(JSON.parse(JSON.stringify(S.games.find(g => g.id === d.g))));
  if (d.sw) { S.cfg[d.sw] = !S.cfg[d.sw]; saveCfg(); b.setAttribute('aria-checked', S.cfg[d.sw]); } if (d.k) { S.cfg[d.k] = d.v; saveCfg(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); document.body.dataset.board = S.cfg.board; }
  if (d.st) { S.cfg.start = Math.max(100, Math.min(2400, S.cfg.start + +d.st)); saveCfg(); const y = scrollY; me(); scrollTo(0, y); $('page').querySelector(`[data-st="${d.st}"]`)?.focus(); }
};

/* ---------- Start ---------- */
document.querySelector('.fs').classList.toggle('can', canFs());
route('play');
const sync = () => connect(() => { applySet(); document.body.dataset.board = S.cfg.board; if (phase === 'setup') route(page); });
Cloud.init({ modal, toast, onLogin: () => location.reload(), refresh: () => { if (page === 'me' && phase === 'setup') me(); } });
sync();
// Beim Zurückkehren (z. B. nach dem Spielen am anderen Gerät) neu abgleichen
let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && phase === 'setup' && Date.now() - seen > 30000) { seen = Date.now(); sync(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
