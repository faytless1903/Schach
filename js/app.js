import { Chess } from './chess.js';
import { Engine, val, winP } from './engine.js';
import { pickMove, botSearch } from './bot.js';
import { opening, plan } from './openings.js';
import { CLS, BAD, de, classify, explain, botNote, accuracy, playLine, reason, sent, isThreat, merke, W } from './insight.js';
import { Board, IMG, pimg, useSet, setImg } from './board.js';
import * as CC from './chesscom.js';
import { S, saveCfg, saveCur, saveGame, saveDrill, saveCC, saveRaw, secured, connect, ratings, rating, botElo } from './store.js';
import { SET_NAMES } from './pieces.js';
import * as Cloud from './cloud.js';
import { THEMES, mainTheme, pick } from './taktik.js';
import { analyse, MOT } from './stats.js';
import { fazit, rueckblick } from './fazit.js';
import { LOGO, settled } from './intro.js';

const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const IC = { play: '<path d="M8 20h8M9 20c0-4 1-6 1-8h4c0 2 1 4 1 8M8.5 12h7"/><circle cx="12" cy="7.5" r="3.5"/>', drill: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', games: '<path d="M4 6h16M4 12h16M4 18h10"/>', me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', puzzle: '<path d="M4 9h4a2.5 2.5 0 1 1 5 0h4v4a2.5 2.5 0 1 1 0 5v3H4z"/>', stat: '<path d="M5 20v-7M12 20V4M19 20v-11"/>', hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c1 1 1 1.500 1 2.500h6c0-1 0-1.500 1-2.500A6 6 0 0 0 12 3z"/>', undo: '<path d="M4 9h11a5 5 0 0 1 0 10h-4M4 9l4-4M4 9l4 4"/>', threat: '<path d="M12 3l9 17H3zM12 10v4M12 17v.1"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', send: '<path d="M12 19V5M6 11l6-6 6 6"/>', best: '<path d="M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>' };
const ic = k => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const other = c => (c === 'w' ? 'b' : 'w'), sleep = ms => new Promise(r => setTimeout(r, ms));
let eng, liv, G = null, C = null, view = 0, tok = 0, pre = null, phase = 'setup', tab = 'moves', deco = {}, livep = null, sayAct = [], hintLv = 0, D = null, sideOpen = false, thinking = false;

/* ---------- Engine ---------- */
function boot(kind) {
  return new Promise((res, rej) => {
    let w; try { w = new Worker(`engine/stockfish-${kind}.js`); } catch (e) { return rej(e); }
    const t = setTimeout(() => { w.terminate(); rej(new Error('Zeitüberschreitung')); }, kind === 'wasm' ? 9000 : 25000);
    const e = new Engine({ postMessage: m => w.postMessage(m), set onmessage(f) { w.onmessage = f; } });
    w.onerror = x => { clearTimeout(t); rej(x); }; e.ready.then(() => { clearTimeout(t); res(e); });
  });
}
const engReady = settled.then(() => boot('wasm')).catch(() => boot('asm').then(e => { e.slow = true; return e; })).then(async e => { eng = e; boot(e.slow ? 'asm' : 'wasm').then(l => { liv = l; }).catch(() => { liv = e; }).then(() => liveReady()); return e; }).catch(() => { say('Die Schach-Engine konnte nicht starten. Lade die Seite bitte neu.'); return new Promise(() => {}); });

let liveReady; const livReady = new Promise(r => (liveReady = r)); // zweite Engine nur für Balken und Tipps

/* ---------- Partie-Hilfen ---------- */
const foe = () => G.opp || 'Coach', START = new Chess().fen(), lans = g => g.moves.map(m => m.uci), last = () => G.moves[G.moves.length - 1];
const fenAt = n => (n ? G.moves[n - 1].fen : G.fen0), live = () => phase === 'play' && view === G.moves.length;
const wpov = (l, turn) => (turn === 'w' ? 1 : -1) * val(l);
const evTxt = v => Math.abs(v) >= 9000 ? 'M' + (10000 - Math.abs(v)) : (Math.abs(v) >= 995 ? Math.round(Math.abs(v) / 100) + '' : (Math.abs(v) / 100).toFixed(1).replace('.', ','));
const you = v => G.color === 'w' ? v : -v;
const sgn = v => (Math.abs(v) < 5 ? '0,0' : (v > 0 ? '+' : '−') + evTxt(v)); // aus deiner Sicht
// Bewertung aus deiner Sicht als Zahl neben dem Zugurteil
function gauge(v, over) {
  const f = $('face'), off = phase !== 'review' || !G;
  const t = off ? '' : over != null ? (over === .5 ? '½' : (G.color === 'w') === !!over ? '1' : '0') : v == null ? '' : sgn(you(v)); f.hidden = !t; f.textContent = t; f.title = 'Bewertung für dich';
}
function setBar(v, over) {
  gauge(v, over);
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
  back = 'play'; backY = 0;  tok++; liv?.stop(); clearInterval(clk);
  const color = o.side === 'r' ? (Math.random() < .5 ? 'w' : 'b') : o.side, fen0 = o.fen || START;
  G = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ts: Date.now(), mode: o.mode, color, elo: o.elo, ...(o.auto ? { auto: true } : {}), my: rating(), tc: o.tc, fen0, moves: [], chat: [], slips: [], hold: false, over: false, res: null };
  if (o.tc) G.clk = { w: o.tc * 1000, b: o.tc * 1000 }; G.inc = o.inc || 0;
  C = new Chess(fen0); start(); 
  say(o.fen ? 'Weiter ab dieser Stellung. Zeig mir, wie du es besser machst.' : color === 'w' ? `Hallo! Ich spiele heute auf ${o.elo}. Du hast Weiß und beginnst. ${o.mode === 'learn' ? 'Wenn ein Zug schiefgeht, halte ich kurz an.' : 'Gewertet: ohne Tipps und Zurücknehmen.'}` : `Hallo! Ich spiele heute auf ${o.elo} und beginne mit Weiß.`);
  saveCur(G); go();
}
function start() { phase = 'play'; pre = null; thinking = false; hintLv = 0; deco = {}; tab = 'moves'; sideOpen = false; view = G.moves.length; route('play', true); board.setFlip(G.color === 'b'); renderAll(); if (G.tc) clk = setInterval(tick, 200); lastT = performance.now(); }
function resume(g) { back = 'play'; backY = 0; tok++; G = g; G.slips ||= []; G.chat ||= []; C = replay(G); let redo = null; if (last()?.by === 'u' && !last().cls) { redo = last().uci; C.undo(); G.moves.pop(); } start(); const n = last(); if (G.hold) holdSay(n); else say(n?.note || 'Weiter geht’s.', n); if (redo) return userMove({ from: redo.slice(0, 2), to: redo.slice(2, 4), promotion: redo[4] }); go(); }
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
  const mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }); clkMove(G.color);
  const node = { san: mv.san, uci: mv.lan, fen: C.fen(), by: 'u', v: n0 ? G.moves[n0 - 1].v : 20 }; G.moves.push(node); saveCur(G);
  view = G.moves.length; hintLv = 0; deco = {}; thinking = true; renderAll();
  await engReady; liv?.stop(); if (t !== tok) return;
  let before = myPre?.n === n0 && myPre.lines.length && myPre.depth >= (eng.slow ? 8 : 10) ? myPre.lines : (await eng.search({ fen, multipv: 3, depth: eng.slow ? 8 : 12, movetime: 1200 })).lines; if (t !== tok) return;
  let reply = null, afterV, over = C.isGameOver();
  if (C.isCheckmate()) afterV = 9999; else if (over) afterV = 0;
  else { const r = await eng.search({ fen: G.fen0, moves: lans(G), depth: eng.slow ? 9 : 14, movetime: 1100 }); if (t !== tok) return; reply = r.lines[0]; afterV = reply ? -val(reply) : 0; }
  const sans = G.moves.map(x => x.san), op = G.fen0 === START ? opening(sans) : { name: '', book: false }; if (op.name) G.op = op.name;
  const prev = prevCap(n0);
  const fam = op.name.split(':')[0], pl = G.mode === 'learn' && n0 > 2 && fam && G.fam !== fam ? plan(op.name, G.color) : ''; if (pl) G.fam = fam;
  const k = classify({ fen, before, afterV, reply, move: mv, book: op.book, legalCount: legal, prev });
  const ex = explain({ fen, move: mv, before, reply, afterV, prev, cls: k.cls, ply: n0, sans });
  if (pl && k.cls === 'book') ex.note = `${op.name}. Dein Plan: ${pl}`;
  Object.assign(node, { v: G.color === 'w' ? afterV : -afterV, cls: k.cls, loss: +k.loss.toFixed(4), note: ex.note, sol: ex.solution, mot: ex.mot, best: before[0]?.pv.slice(0, 7), reply: reply?.pv.slice(0, 7), alt: before.slice(0, 3).map(l => ({ pv: l.pv.slice(0, 5), cp: l.cp, mate: l.mate })) });
  thinking = false; if (view === G.moves.length) barFor(view);
  if (over) return finish();
  if (BAD.has(k.cls)) {
    G.slips.push({ fen, uci: mv.lan, best: node.best, cls: k.cls, note: ex.note, sol: ex.solution, mot: ex.mot, loss: node.loss });
    if (G.mode === 'learn' && S.cfg.pause) { G.hold = true; saveCur(G); holdSay(node); renderAll(); think(); return; }
  }
  saveCur(G); renderAll(); // kein Urteil während der Partie, das kommt in der Analyse
  botTurn();
}
function holdSay(n) { say(n.note, n, [['Nochmal', retry, 1], ['Lösung', () => { n.sol && say(`${n.sol} ${merke(n.mot)}`, n, [['Nochmal', retry, 1], ['Weiter', cont]]); deco = { arrows: arrow(n.best, G.moves.length - 1) }; view = G.moves.length - 1; renderBoard(); }], ['Weiter', cont]]); }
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
  const wasLive = view === G.moves.length, mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }); clkMove(other(G.color));
  const node = { san: mv.san, uci: mv.lan, fen: C.fen(), by: 'b', v: G.moves.length ? last().v : 20, note: botNote(fen, mv, r.lines.find(l => l.pv[0] === mv.lan), prevCap(G.moves.length)) };
  const op = G.fen0 === START ? opening([...G.moves.map(x => x.san), mv.san]) : {}; if (op.name) G.op = op.name;
  G.moves.push(node); thinking = false; if (wasLive) { view = G.moves.length; deco = {}; }
  saveCur(G); renderAll(); if (C.isGameOver()) { node.v = C.isCheckmate() ? (G.color === 'w' ? -9999 : 9999) : 0; return finish(); }
  if (G.mode === 'learn' && wasLive) await sayBot(node, t); if (t === tok) think();
}
async function sayBot(node, t) {
  const text = node.note; say(text); const n = sayN;
  if (C.inCheck()) return; const th = await threat(C.fen()); if (t === tok && n === sayN && th?.m) say(text + ' Achtung, da steckt eine Drohung drin.');
}
function finish(how) {
  tok++; liv?.stop(); clearInterval(clk); thinking = false; G.over = true; G.hold = false;
  const mate = C.isCheckmate(); let w = .5, why = 'Remis';
  if (how) { w = how.w; why = how.why; } else if (mate) { w = C.turn() === 'w' ? 0 : 1; why = 'Schachmatt'; }
  else if (C.isStalemate()) why = 'Patt'; else if (C.isThreefoldRepetition()) why = 'Dreimalige Stellungswiederholung'; else if (C.isInsufficientMaterial()) why = 'Zu wenig Material'; else why = '50-Züge-Regel';
  G.white = w; G.res = G.color === 'w' ? w : 1 - w; G.why = why; G.acc = { u: accuracy(G.moves, 'u') };
  const old = rating(); if (G.moves.filter(m => m.by === 'u').length < 2 && how) { saveCur(null); G = null; phase = 'setup'; route('play'); return toast('Partie abgebrochen, sie zählt nicht'); }
  saveGame(G); saveCur(null); const now = rating();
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
    if (r.lines[0].pv[0] !== n.uci && (BAD.has(n.cls))) n.sol = `${g.opp ? 'Für ihn' : 'Für mich'} besser gewesen wäre ${de(playLine(fen, r.lines[0].pv, 1)[0].san)}.`;
  }
  g.acc = { u: accuracy(g.moves, 'u'), b: accuracy(g.moves, 'b') }; saveGame(g); if (G === g && phase === 'review') { renderAll(); const a = $('mAccB'); if (a) a.textContent = pct(g.acc.b); }
}
const pct = a => (a == null ? '–' : a.toFixed(1).replace('.', ','));
function summary(old, now) {
  const t = G.res === 1 ? 'Gewonnen!' : G.res ? 'Remis' : 'Verloren', slips = ownSet(G).length;
  modal(`<h2>${t}</h2><p class="note">${esc(G.why)} nach ${Math.ceil(G.moves.length / 2)} Zügen${G.op ? ' · ' + esc(G.op) : ''}</p>
  ${G.mode === 'rated' ? `<p>Dein Rating: <b>${now}</b> (${now >= old ? '+' : '−'}${Math.abs(now - old)})</p>${G.auto && S.cfg.auto ? `<p class="note">Dein nächster Bot spielt auf ${botElo()}.</p>` : ''}` : ''}
  <div class="acc"><div><span>Deine Genauigkeit</span><b>${pct(G.acc.u)}</b></div><div><span>${esc(foe())} (${G.elo})</span><b id="mAccB">${G.acc.b == null ? '<small class="wait">wird berechnet</small>' : pct(G.acc.b)}</b></div></div>
  <button class="btn go big" data-a="rev">Partie analysieren</button>${slips ? `<button class="btn" data-a="drill">${slips === 1 ? 'Deinen Fehler' : `Deine ${slips} Fehler`} üben</button>` : ''}<button class="btn" data-a="again">${G.auto && S.cfg.auto && G.mode === 'rated' ? 'Nächste Partie' : 'Revanche'}</button>`, a => {
    if (a === 'again') newGame({ ...S.cfg, side: other(G.color), auto: !!G.auto, elo: G.auto && S.cfg.auto ? botElo() : G.elo, mode: G.mode, tc: G.tc, inc: G.inc }); if (a === 'drill') startDrill('own', G); if (a === 'rev' || !a) openReview(G);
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
  const c = node?.cls && CLS[node.cls], p = $('say'), k = node && G ? G.moves.indexOf(node) : -1, cost = k >= 0 && node.by === 'u' && (BAD.has(node.cls) || node.cls === 'inaccuracy') && (S.cfg.bar || phase === 'review');
  p.innerHTML = c ? `<b class="tag" style="color:color-mix(in srgb,${c[2]} 78%,#fff)"><i style="background:${c[2]}">${c[1]}</i>${c[0]}</b>${cost ? `<small>Von ${sgn(you(k ? G.moves[k - 1].v : 20))} auf ${sgn(you(node.v))}</small>` : ''}` : ''; const e = document.createElement('p'); e.textContent = t; p.append(e);
}
function say(t, node, acts = []) {
  sayN++; sayText(t, node);
  sayAct = [...acts]; drawActs(); openSay(false); requestAnimationFrame(fitSay);
}
const drawActs = () => { $('sayActs').innerHTML = sayAct.map((a, i) => `<button data-i="${i}" class="${a[2] ? 'go' : ''}">${esc(a[0])}</button>`).join(''); };
// Passt der Text nicht in die Karte, klappt „Mehr“ sie über dem Brett auf
const coach = $('coach'), more = $('more');
const fitSay = () => { if (coach.classList.contains('open')) return; const b = $('say').parentNode; more.hidden = !(b.clientHeight && b.scrollHeight > b.clientHeight + 4 && $('say').getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 2); };
const openSay = on => { coach.classList.toggle('open', on); more.textContent = on ? 'Weniger' : 'Mehr'; more.setAttribute('aria-expanded', on); if (!on) { $('say').parentNode.scrollTop = 0; fitSay(); } };
more.onclick = () => openSay(!coach.classList.contains('open'));
new ResizeObserver(() => fitSay()).observe($('say').parentNode); $('board').addEventListener('pointerdown', () => coach.classList.contains('open') && openSay(false), true);
$('sayActs').onclick = e => { const b = e.target.closest('button'); if (b) sayAct[b.dataset.i][1](); };

/* ---------- Tipps ---------- */
async function hint() {
  if (phase === 'drill') return drillHint();
  if (phase !== 'play' || G.over || G.hold || C.turn() !== G.color) return; if (view !== G.moves.length) jumpLive();
  const t = tok; while (!(pre?.lines[0] && pre.depth >= (eng?.slow ? 6 : 9))) { await sleep(80); if (t !== tok) return; }
  const l = pre.lines[0], m = playLine(C.fen(), l.pv, 1)[0]; if (!m) return; G.help = true; hintLv++;
  if (hintLv === 1) { deco = { marks: [{ sq: m.from, c: 'sqi' }] }; const w = reason(C.fen(), l.pv, { ...l, prev: prevCap(G.moves.length) }); say(`Schau dir ${{ p: 'den Bauern', n: 'den Springer', b: 'den Läufer', r: 'den Turm', q: 'die Dame', k: 'den König' }[m.piece]} auf ${m.from} an. ${/Matt|matt/.test(w) ? 'Da geht etwas Entscheidendes!' : /gewinnt|Gabel/.test(w) ? 'Damit kannst du Material gewinnen.' : 'Diese Figur hat den besten Zug.'}`, null, [['Zug zeigen', hint]]); }
  else { deco = { arrows: [{ from: m.from, to: m.to, c: '#1fa874' }] }; say(`${de(m.san)} ist der stärkste Zug.${sent(reason(C.fen(), l.pv, { ...l, prev: prevCap(G.moves.length) }))}`); }
  renderBoard();
}
async function showThreat() {
  if (phase !== 'play' || G.over || C.turn() !== G.color || G.hold) return; if (view !== G.moves.length) jumpLive(); if (C.inCheck()) return say('Du stehst im Schach. Erst das Schach abwehren: ziehen, blocken oder schlagen.'); const t = tok; const th = await threat(C.fen()); if (t !== tok) return; G.help = true;
  if (th?.m) { deco = { arrows: [{ from: th.m.from, to: th.m.to, c: '#d9483b' }] }; say(`Meine Drohung ist ${de(th.m.san)}.${sent(th.why)}`); } else { deco = {}; say('Im Moment droht dir nichts Konkretes. Gute Gelegenheit für einen eigenen Plan.'); }
  renderBoard();
}
const arrow = (pv, n, c = '#1fa874') => { const m = pv && playLine(fenAt(n), pv, 1)[0]; return m ? [{ from: m.from, to: m.to, c }] : []; };

/* ---------- Analyse ---------- */
function openReview(g) { if (phase === 'play') { back = 'play'; backY = 0; } tok++; liv?.stop(); clearInterval(clk); G = g; G.chat ||= []; C = replay(G); phase = 'review'; tab = 'moves'; sideOpen = false; deco = {}; view = 0; route('play', true); board.setFlip(G.color === 'b'); renderAll(); jump(0); if (G.moves.some(m => m.by === 'b' && !m.cls)) gradeBot(); }
function jump(n) {
  view = Math.max(0, Math.min(G.moves.length, n)); deco = {}; if (phase === 'review') { const m = G.moves[view - 1], bad = m && (BAD.has(m.cls) || m.cls === 'inaccuracy'), ans = m?.by === 'b' && BAD.has(m.cls) && G.moves[view]?.best, am = ans && playLine(m.fen, ans, 1)[0], hit = am && G.moves[view].uci === ans[0];
    if (!m) say(`${G.op || 'Partie'}: Geh Zug für Zug durch. Mit dem Stern siehst du jeweils den besten Zug.`, null, G.mode === 'cc' ? [['Woran lag es?', why]] : []);
    else if (m.by === 'b') say(`${G.opp ? 'Dein Gegner spielt' : 'Ich spiele'} ${de(m.san)}${m.san.includes('#') ? ' und setzt matt'.replace('setzt', G.opp ? 'setzt' : 'setze') : ''}.${m.san.includes('#') ? '' : ' ' + (m.note || '').replace(/^Ich spiele [^.]*\./, '').trim()}${am ? ` ${hit ? `Das hast du mit ${de(am.san)} richtig bestraft.` : `Bestrafen konntest du das mit ${de(am.san)}.${sent(reason(m.fen, ans))}`}` : m.sol ? ' ' + m.sol : ''}`, m);
    else say((bad && m.sol ? m.sol + ' ' : '') + (m.note || '') + (bad && m.mot && !/Prüfe zuerst/.test(m.note || '') ? ' ' + merke(m.mot) : ''), m, bad ? [['Ab hier spielen', () => fromHere(view - 1)]] : []);
    if (am) deco = { arrows: arrow(ans, view) }; else if (m?.best && bad && m.best[0] !== m.uci) deco = { arrows: arrow(m.best, view - 1), before: true };
  } renderBoard(); renderBars(); renderMoves(); renderActs(); barFor(view);
}
function fromHere(n) {
  const go = () => playFrom(n); if (running() > 1) return modal(`<h2>Pausierte Partie verwerfen?</h2><p class="note">${S.cur.mode === 'rated' ? 'Sie ist gewertet und zählt dann als aufgegeben.' : 'Du hast noch eine Partie offen. Sie geht verloren, wenn du ab hier spielst.'}</p><button class="btn go" data-a="y">Ab hier spielen</button><button class="btn" data-a="n">Abbrechen</button>`, a => { if (a === 'y') { dropCur(); go(); } }); go();
}
function playFrom(n) { newGame({ fen: fenAt(n), side: G.color, elo: Math.max(200, Math.min(2400, G.elo)), mode: 'learn', tc: 0 }); }
// Aus der Übersicht zu genau diesen Zügen: erst der nächste, dann mit „Nächste“ reihum
function jumpCls(k, by) {
  const l = G.moves.map((m, i) => (m.cls === k && m.by === by ? i + 1 : 0)).filter(Boolean); if (!l.length) return; const n = Math.max(0, l.findIndex(x => x > view)); follow = true; jump(l[n]);
  if (l.length < 2) return; const w = (n + 1) % l.length; sayAct.push([`Nächster: ${w + 1} von ${l.length}`, () => jumpCls(k, by)]); drawActs();
}
// chess.com-Partien: kurz lesen, woran es lag
function why() {
  const f = fazit(G), z = v => (Math.abs(v) >= 9000 ? (v > 0 ? 'Matt für dich' : 'Matt gegen dich') : sgn(v));
  modal(`<h2>${f.title}</h2><p class="note">${esc(G.why)} nach ${Math.ceil(G.moves.length / 2)} Zügen gegen ${esc(G.opp)} (${G.elo})<br>Genauigkeit: du ${pct(G.acc?.u)}, Gegner ${pct(G.acc?.b)}</p>${f.lead.length ? `<p class="fzt">${f.lead.map(esc).join(' ')}</p>` : ''}
  ${f.ply ? `<div class="fz"><div class="lt"><div class="mb" role="img" aria-label="Stellung vor dem Zug, Pfeil zeigt den besseren Zug">${mini(f.fen, G.color === 'b', f.uci, f.best)}</div><div><span class="kick">${f.kick}</span><h2>Zug ${f.no}: ${f.san}</h2><p class="note">von ${z(f.from)}<br>auf ${z(f.to)}</p></div></div><p>${esc(f.note)}</p></div>` : ''}
  ${f.text.length ? `<p class="fzt">${f.text.map(esc).join(' ')}</p>` : ''}${f.tip ? `<p class="fzt"><b>Merke:</b> ${esc(f.tip)}</p>` : ''}
  ${f.ply ? '<button class="btn go" data-a="at">Zu diesem Zug</button>' : ''}<button class="btn${f.ply ? '' : ' go'}" data-a="x">Von Anfang an ansehen</button>`, a => { if (a === 'at') jump(f.ply); });
}
function nextSlip() { // springt der Reihe nach durch die eigenen Fehler; Ungenauigkeiten nur, wenn es keine echten Fehler gibt
  const find = ok => G.moves.map((m, i) => (m.by === 'u' && ok(m.cls) ? i + 1 : 0)).filter(Boolean); let l = find(c => BAD.has(c)), w = 'Fehler'; if (!l.length) { l = find(c => c === 'inaccuracy'); w = 'Ungenauigkeit'; }
  if (!l.length) return toast('Keine Fehler in dieser Partie'); const n = l.findIndex(x => x > view), k = Math.max(0, n), at = view; jump(l[k]);
  toast(l.length < 2 && at === l[0] ? (w === 'Fehler' ? 'Das ist der einzige Fehler' : 'Das ist die einzige Ungenauigkeit') : `${n < 0 && at ? 'Wieder von vorn: ' : ''}${w} ${k + 1} von ${l.length}`);
}

/* ---------- Training ---------- */
const DAY = 864e5, IV = [0, 1, 3, 7, 21];
function ownSet(g) { const seen = new Set(), o = []; for (const x of (g ? [g] : [...S.games].reverse())) for (const s of x.slips || []) if (s.best?.length && !seen.has(s.fen)) { seen.add(s.fen); o.push({ ...s, key: 'o:' + s.fen }); } return o; }
const due = k => !(S.drill[k]?.due > Date.now());
const pr = () => S.drill.pr || Math.max(500, Math.min(1900, rating() + 150)); // Taktik-Rating, startet etwas über dem Spielrating
const lich = p => { const c = new Chess(p[1]), u = p[2].split(' '); const m = c.move({ from: u[0].slice(0, 2), to: u[0].slice(2, 4), promotion: u[0][4] }); return { l: p, setup: { san: m.san, uci: m.lan, fen: c.fen(), by: 'b' }, fen0: p[1], fen: c.fen(), best: u.slice(1), rating: p[3], theme: mainTheme(p[4]), key: 'l:' + p[0] }; };
let loading = false;
async function startDrill(kind, g, themes, given) {
  if (loading) return; let set = given;
  if (given) {} else
  if (kind === 'own') { set = ownSet(g).map(p => ({ ...p, fen0: p.fen })); if (!g) { const d = set.filter(p => due(p.key)); if (d.length) set = d; } set = set.slice(0, 15); }
  else {
    loading = true; toast('Aufgaben werden geladen');
    try {
      const again = Object.entries(S.drill).filter(([k, v]) => k.startsWith('l:') && v?.p && v.due <= Date.now() && (!themes || v.p[4].split(' ').some(t => themes.includes(t)))).slice(0, 3).map(([, v]) => v.p);
      set = [...again, ...await pick({ pr: pr(), themes, n: 10 - again.length, seen: [...(S.drill.seen || []), ...again.map(p => p[0])] })].map(lich);
    } catch { loading = false; return toast('Keine Verbindung. Aufgaben brauchen beim ersten Mal Internet.'); }
    loading = false;
  }
  if (!set.length) return toast('Hier gibt es noch nichts zu üben'); tok++; liv?.stop(); clearInterval(clk); $('toast').classList.remove('on'); D = { set, i: 0, kind, ok: 0, themes, from: page, y: scrollY }; loadDrill();
}
function loadDrill() {
  const p = D.set[D.i], t = ++tok; phase = 'drill'; D.st = p.setup ? 'wait' : 'go'; D.miss = false; D.lv = 0; D.k = 0; D.b = p.setup ? 1 : 0; const col = p.fen.split(' ')[1]; G = { fen0: p.fen0, moves: [], color: col, drill: true, elo: 0 }; C = new Chess(p.fen0); view = 0; deco = {}; route('play', true); board.setFlip(col === 'b');
  say(`${col === 'w' ? 'Weiß' : 'Schwarz'} am Zug. ${D.kind === 'own' ? 'Hier hast du dich in einer Partie vertan. Was ist besser?' : p.theme.startsWith('mateIn') ? `Finde das ${THEMES[p.theme][0]}!` : 'Finde den besten Zug!'}`); setBar(null); renderAll();
  if (p.setup) setTimeout(() => { if (t !== tok) return; const u = p.setup.uci; C.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); G.moves.push(p.setup); view = 1; D.st = 'go'; renderAll(); }, 550);
}
function rate(win) { // Taktik-Rating: nur der erste Versuch zählt
  const p = D.set[D.i]; if (D.rated) return; D.rated = true; if (!win) { const k = p.key, r = S.drill[k] || {}; S.drill[k] = { ...r, n: 0, due: Date.now() + (p.l ? DAY : 0), ...(p.l ? { p: p.l } : {}) }; } if (!p.l || (S.drill.seen || []).includes(p.l[0])) return saveDrill(); const a = pr(), e = 1 / (1 + 10 ** ((p.rating - a) / 400)), c = (S.drill.pc = (S.drill.pc || 0) + 1);
  S.drill.pr = Math.max(400, Math.round(a + (c < 20 ? 44 : 22) * ((win ? 1 : 0) - e))); D.diff = S.drill.pr - a; S.drill.seen = [...(S.drill.seen || []), p.l[0]].slice(-3000); D.sum = (D.sum || 0) + D.diff; saveDrill();
}
const themeTip = p => (p.theme ? ` ${THEMES[p.theme][0]}: ${THEMES[p.theme][1]}` : '');
// Aufgabe aus einer eigenen Partie: an den damaligen Zug erinnern
const wasBad = p => { if (p.l || !p.uci) return ''; const m = playLine(p.fen, [p.uci], 1)[0]; return m ? ` Damals hast du ${de(m.san)} gespielt. ${p.note || ''} ${merke(p.mot)}` : ''; };
async function drillMove(m) {
  if (D.st !== 'go') return; const p = D.set[D.i], fen = C.fen(), mv = C.move({ from: m.from, to: m.to, promotion: m.promotion }), t = ++tok; G.moves.push({ san: mv.san, uci: mv.lan, fen: C.fen(), by: 'u' }); view = G.moves.length; deco = {}; D.st = 'wait'; renderBoard(); renderActs();
  const sol = p.best, exact = mv.lan === sol[D.k]; let ok = exact || C.isCheckmate();
  if (!ok && !p.l) { await engReady; const a = await eng.search({ fen, depth: 12, movetime: 900 }), b = C.isGameOver() ? null : await eng.search({ fen: C.fen(), depth: 12, movetime: 900 }); if (t !== tok) return; ok = winP(val(a.lines[0])) - winP(b?.lines[0] ? -val(b.lines[0]) : 0) < .04; }
  if (!ok) { if (!D.miss && !D.lv) rate(false); D.miss = true; D.st = 'no'; const acts = [['Nochmal', () => { drillBack(); say('Versuch es noch einmal.'); renderAll(); }, 1], ['Lösung zeigen', drillSolve]]; say(`${de(mv.san)} ist es noch nicht. Prüfe Schachgebote, Schlagzüge, Drohungen.`, { cls: 'mistake' }, acts); renderAll();
    await engReady; if (t !== tok || C.isGameOver()) return; const w = (await eng.search({ fen: C.fen(), depth: 11, movetime: 600 })).lines[0]; if (t !== tok || !w) return; const x = playLine(C.fen(), w.pv, 1)[0]; if (!x) return;
    deco = { arrows: [{ from: x.from, to: x.to, c: '#ff5a5f' }] }; say(`${de(mv.san)} klappt nicht. Darauf käme ${de(x.san)}.${sent(reason(C.fen(), w.pv, w))}`, { cls: 'mistake' }, acts); return renderBoard(); }
  if (p.l && !C.isGameOver() && sol.length > D.k + 2) {
    D.k += 2; say('Richtig!', { cls: 'best' }); await sleep(420); if (t !== tok) return; const u = sol[D.k - 1], x = C.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); G.moves.push({ san: x.san, uci: x.lan, fen: C.fen(), by: 'b' }); view = G.moves.length; D.st = 'go'; say('Richtig! Wie geht es weiter?', { cls: 'best' }); return renderAll();
  }
  if (!D.miss && !D.lv) rate(true); done(true); say(exact || C.isCheckmate() ? `${de(mv.san)} ist richtig.${sent(reason(fen, [mv.lan, ...sol.slice(D.k + 1)]))}${themeTip(p)}${wasBad(p)}` : `${de(mv.san)} ist genauso stark.${wasBad(p)}`, { cls: 'best' }, nextBtn()); renderAll();
}
function done(ok) {
  D.st = 'done'; const p = D.set[D.i], k = p.key, r = S.drill[k] || { n: 0 }, clean = ok && !D.miss && !D.lv; r.n = clean ? Math.min(4, r.n + 1) : 0; r.due = Date.now() + (clean ? IV[Math.min(4, r.n + (p.l ? 1 : 0))] : p.l ? 1 : 0) * DAY; if (!clean && !(D.bad ||= []).includes(p)) D.bad.push(p);
  if (!p.l) S.drill[k] = r; else if (!clean) S.drill[k] = { ...r, p: p.l }; else if (S.drill[k]) { if (r.n >= 3) delete S.drill[k]; else S.drill[k] = r; } // nur Verpatztes wiederholen
  if (clean) D.ok++; if (ok) S.drill.solved = (S.drill.solved || 0) + 1; saveDrill();
}
const quitDrill = () => { const d = D; D = null; G = null; tok++; phase = 'setup'; route(d.from === 'err' ? 'err' : 'train'); scrollTo(0, d.from === 'err' ? d.y : 0); return d; };
const nextBtn = () => [[D.i + 1 < D.set.length ? 'Nächste Aufgabe' : 'Fertig', nextDrill, 1]];
let nextAt = 0;
function nextDrill() { if (performance.now() - nextAt < 400) return; nextAt = performance.now(); D.rated = false; D.diff = null; if (++D.i < D.set.length) return loadDrill(); const d = quitDrill(); if (d.set.length < 2) return toast(d.ok ? 'Auf Anhieb gelöst' : 'Geschafft');
  modal(`<h2>${d.ok} von ${d.set.length} auf Anhieb</h2>${d.set[0].l ? `<p>Taktik-Rating: <b>${pr()}</b>${d.sum ? ` (${d.sum > 0 ? '+' : '−'}${Math.abs(d.sum)})` : ''}</p>` : ''}${d.bad?.length ? `<button class="btn go big" data-a="bad">${d.bad.length === 1 ? 'Die verpatzte' : `Die ${d.bad.length} verpatzten`} nochmal</button>` : ''}${d.set[0].l ? `<button class="btn ${d.bad?.length ? '' : 'go big'}" data-a="more">Weitere Aufgaben</button>` : ''}<button class="btn" data-a="x">Fertig</button>`, a => { if (a === 'bad') startDrill(d.kind, null, d.themes, d.bad); if (a === 'more') startDrill(d.kind, null, d.themes); });
}
const drillBack = () => { tok++; C.undo(); G.moves.pop(); view = G.moves.length; D.st = 'go'; deco = {}; };
function drillHint() { if (D.st === 'no') { drillBack(); renderAll(); } if (D.st !== 'go') return; const p = D.set[D.i], u = p.best[D.k]; if (!D.miss && !D.lv) rate(false); D.lv = 1; const zwei = D.tip === D.i + '.' + D.k; D.tip = D.i + '.' + D.k; deco = { marks: [{ sq: u.slice(0, 2), c: 'sqi' }, ...(zwei ? [{ sq: u.slice(2, 4), c: 'sqi' }] : [])] }; say(zwei ? `Sie zieht nach ${u.slice(2, 4)}.` : `Diese Figur macht den entscheidenden Zug.${p.theme && !p.theme.startsWith('mateIn') ? ` Thema: ${THEMES[p.theme][0]}.` : ''}`, null, [['Lösung zeigen', drillSolve]]); renderBoard(); }
function drillSolve() {
  if (D.st === 'wait' || D.st === 'done') return; const p = D.set[D.i]; tok++; if (!D.miss && !D.lv) rate(false); while (G.moves.length > D.k + D.b) { C.undo(); G.moves.pop(); } view = G.moves.length; const f = C.fen(), rest = p.best.slice(D.k); D.miss = true; done(false);
  const l = playLine(f, rest, 9), m = l[0], t = tok; deco = { arrows: [{ from: m.from, to: m.to, c: '#1fa874' }] }; say(`Die Lösung ist ${l.length > 1 && p.l ? l.map(x => de(x.san)).join(' ') : de(m.san)}.${sent(reason(f, rest))}${themeTip(p)}${wasBad(p)}`, null, nextBtn()); renderAll();
  if (p.l) (async () => { for (const [i, x] of l.entries()) { await sleep(i ? 900 : 1300); if (t !== tok || phase !== 'drill') return; C.move({ from: x.from, to: x.to, promotion: x.promotion }); G.moves.push({ san: x.san, uci: x.lan, fen: C.fen(), by: x.color === G.color ? 'u' : 'b' }); view = G.moves.length; deco = {}; renderAll(); } })(); // Lösung auf dem Brett vorspielen
}

/* ---------- Darstellung ---------- */
const board = new Board($('board'), {
  onMove: m => userMove(m), canMove: () => (phase === 'drill' ? D.st === 'go' : live() && !G.over && !G.hold && C.turn() === G.color),
  legal: sq => { const p = C.get(sq); return p && p.color === G.color ? C.moves({ square: sq, verbose: true }) : null; },
});
$('board').addEventListener('pointerdown', () => { if (phase === 'play' && G && view < G.moves.length && !G.hold) { jumpLive(); } });
const jumpLive = () => { view = G.moves.length; deco = {}; renderAll(); };
const setsHtml = () => `<div class="sets">${Object.entries(SET_NAMES).map(([k, n]) => `<button data-set="${k}" class="${S.cfg.pieces === k ? 'on' : ''}"><div>${['wN', 'bQ', 'wK', 'bN'].map(p => `<img src="${setImg(k)[p]}" alt="">`).join('')}</div>${n}</button>`).join('')}</div>`;
function applySet() { useSet(S.cfg.pieces); board.redraw(); if (G) renderBars(); }
document.addEventListener('click', e => { const b = e.target.closest('[data-set]'); if (!b) return; S.cfg.pieces = b.dataset.set; saveCfg(); applySet(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
applySet();
function renderBoard() {
  if (!G) return; const before = deco.before, n = before ? view - 1 : view, m = G.moves[view - 1], shown = G.moves[n - 1]; board.set(fenAt(view), m);
  const marks = [...(deco.marks || [])], c = new Chess(fenAt(view)); if (m) marks.push({ sq: m.uci.slice(0, 2), c: 'sqh' }, { sq: m.uci.slice(2, 4), c: 'sqh' });
  if (c.inCheck()) marks.push({ sq: c.board().flat().find(x => x?.type === 'k' && x.color === c.turn()).square, c: 'sqc' });
  const k = m?.cls && (phase === 'review' || G.hold) && CLS[m.cls]; board.deco({ marks, arrows: deco.arrows, badge: k && !deco.arrows?.some(a => a.to === m.uci.slice(2, 4)) || k && phase === 'review' ? { sq: m.uci.slice(2, 4), t: k[1], c: k[2] } : null });
}
function renderBars() {
  if (!G) return; const fen = fenAt(view).split(' ')[0], cnt = {}; for (const ch of fen) if (/[a-z]/i.test(ch)) cnt[ch] = (cnt[ch] || 0) + 1;
  const full = { p: 8, n: 2, b: 2, r: 2, q: 1 }, bar = (id, s) => {
    const mine = s === G.color, o = other(s); let d = 0, h = ''; const got = t => cnt[o === 'w' ? t.toUpperCase() : t] || 0, have = t => cnt[s === 'w' ? t.toUpperCase() : t] || 0;
    for (const t in full) { d += (have(t) - got(t)) * W[t]; for (let i = got(t); i < full[t]; i++) h += `<img${o === 'b' ? ' class="b"' : ''} src="${IMG[o + t.toUpperCase()]}" alt="">`; }
    if (G.fen0 !== START) h = ''; if (phase === 'drill') d = 0;
    $(id).innerHTML = `<div class="ava${mine && s === 'b' ? ' b' : ''}">${pimg(mine ? s + 'K' : 'wN')}</div><div><div class="nm">${mine ? 'Du' : phase === 'drill' ? `Aufgabe ${D.i + 1} von ${D.set.length}` : esc(foe())} <small>${phase === 'drill' ? D.set[D.i].l ? mine ? 'Taktik ' + pr() + (D.diff ? ` <span class="${D.diff > 0 ? 'up' : 'dn'}">${D.diff > 0 ? '+' : '−'}${Math.abs(D.diff)}</span>` : '') : D.set[D.i].rating : '' : mine ? G.my || rating() : G.elo}</small></div><div class="cap">${h}${d > 0 ? `<u>+${d}</u>` : ''}</div></div>` + (phase === 'review' ? (x => (x == null ? '' : `<div class="clk gen"><small>Genauigkeit</small>${pct(x)}</div>`))(G.acc?.[mine ? 'u' : 'b']) : G.clk ? `<div class="clk" data-clk="${s}"></div>` : !mine && thinking && phase === 'play' ? '<div class="think dots">denkt nach</div>' : '');
  }; bar('pTop', board.flip ? 'w' : 'b'); bar('pBot', board.flip ? 'b' : 'w'); if (G.clk && phase !== 'review') drawClk();
}
const mvBtn = (m, i) => { const c = m.cls && phase === 'review' && CLS[m.cls]; return `<button class="mv${view === i + 1 ? ' on' : ''}" data-n="${i + 1}">${esc(de(m.san))}${c && !['good', 'excellent', 'forced', 'book', 'best'].includes(m.cls) ? `<i style="color:${c[2]}">${c[1]}</i>` : ''}</button>`; };
let follow = false; // Zugliste zum Zug scrollen, wenn mit den Knöpfen geblättert wird
function renderMoves() {
  if (!G) return; const off = G.fen0.split(' ')[1] === 'b' ? 1 : 0;
  $('strip').innerHTML = G.moves.length ? G.moves.map((m, i) => ((i + off) % 2 ? '' : `<span>${(i + off) / 2 + 1}.</span>`) + mvBtn(m, i)).join('') : `<em>${phase === 'drill' ? `Aufgabe ${D.i + 1} von ${D.set.length}` : 'Noch keine Züge'}</em>`;
  const box = $('moves'); if (box) { let h = off ? '<em>1</em><span></span>' : ''; G.moves.forEach((m, i) => { const j = i + off; if (j % 2 === 0) h += `<em>${j / 2 + 1}</em>`; h += mvBtn(m, i); }); box.innerHTML = h || '<p class="note" style="grid-column:1/-1;padding:12px">Hier erscheinen die Züge.</p>'; }
  for (const b of document.querySelectorAll('.mv.on')) { const p = b.closest('.strip,.pbody'); if (!p) continue; const r = b.getBoundingClientRect(), q = p.getBoundingClientRect(); if (p.id === 'strip') p.scrollLeft += r.left - q.left - q.width / 2 + r.width / 2; else if ((phase === 'play' || follow) && (r.top < q.top || r.bottom > q.bottom)) p.scrollTop += r.top - q.top - q.height / 2; } follow = false;
  drawGraph();
}
function renderActs() {
  if (!G) return; const b = (k, i, t, dis, c = '') => `<button data-a="${k}" class="${c}" ${dis ? 'disabled' : ''}>${ic(i)}<span>${t}</span></button>`, L = G.mode === 'learn', mine = phase === 'play' && C.turn() === G.color && !G.hold && !G.over;
  $('acts').innerHTML = phase === 'drill' ? b('quit', 'back', 'Beenden') + b('hint', 'hint', 'Tipp', D.st !== 'go' && D.st !== 'no') + b('solve', 'best', 'Lösung', D.st === 'done' || D.st === 'wait') + b('skip', 'next', 'Weiter')
    : phase === 'review' ? b('home', 'back', 'Fertig') + b('prev', 'left', 'Zurück', !view) + b('next', 'right', 'Vor', view === G.moves.length) + b('slip', 'threat', 'Fehler') + b('best', 'best', 'Bester', !G.moves[view - 1]?.best) + b('side', 'games', 'Details', 0, 'only-s')
      : L ? b('menu', 'more', 'Menü') + b('undo', 'undo', 'Zurück', !G.moves.some(m => m.by === 'u')) + b('hint', 'hint', 'Tipp', !mine) + b('threat', 'threat', 'Droht was?', !mine) + b('side', 'games', 'Züge', 0, 'only-s')
        : b('menu', 'more', 'Menü') + b('prev', 'left', 'Zurück', !view) + b('next', 'right', 'Vor', view === G.moves.length) + b('side', 'games', 'Züge', 0, 'only-s');
}
let keepId = '';
function renderSide() {
  const el = $('side'); document.body.dataset.board = S.cfg.board; if (phase === 'setup') return setup(el); if (!G) return; el.classList.toggle('open', sideOpen);
  if (phase === 'drill') { const p = D.set[D.i]; el.innerHTML = `<div class="tabs"><h2>${D.kind === 'own' ? 'Aus deinen Fehlern' : 'Taktik'}</h2><button class="x" data-t="x" aria-label="Schließen">${ic('x')}</button></div><div class="pad stack"><p>Aufgabe ${D.i + 1} von ${D.set.length}</p>${p.l ? `<div class="acc" style="padding:0"><div><span>Dein Taktik-Rating</span><b>${pr()}${D.diff ? `<small class="${D.diff > 0 ? 'up' : 'dn'}">${D.diff > 0 ? '+' : '−'}${Math.abs(D.diff)}</small>` : ''}</b></div><div><span>Diese Aufgabe</span><b>${p.rating}</b></div></div>` : ''}${D.st === 'done' && p.theme ? `<div class="lesson"><b>${THEMES[p.theme][0]}</b><p>${THEMES[p.theme][1]}</p></div>` : ''}<p class="note">${p.l ? 'Verpatzte Aufgaben kommen nach 1, 3 und 7 Tagen wieder. Nur der erste Versuch zählt fürs Taktik-Rating.' : 'Was du auf Anhieb löst, kommt nach 1, 3, 7 und 21 Tagen wieder.'}</p></div>`; return; }
  let h = `<div class="tabs"><h2>${phase === 'review' ? 'Analyse' : 'Züge'}</h2><button class="x" data-t="x" aria-label="Schließen">${ic('x')}</button></div>`;
  if (G.op) h += `<div class="op"><b>${esc(G.op)}</b>${G.fen0 === START ? `<span>${esc(plan(G.op, G.color))}</span>` : ''}</div>`;
  {
    h += '<div class="pbody">'; if (phase === 'review') {
      h += `<div class="acc"><div><span>Deine Genauigkeit</span><b>${pct(G.acc?.u)}</b></div><div><span>${esc(foe())} (${G.elo})</span><b>${pct(G.acc?.b)}</b></div></div>`; }
    if (phase === 'review') h += '<svg class="graph" id="graph" aria-label="Bewertungsverlauf"></svg>';
    if (phase === 'review') { const n = (k, by) => G.moves.filter(m => m.cls === k && m.by === by).length, z = (k, by, c, x) => `<button data-k="${k}" data-by="${by}" style="color:${c[2]}" aria-label="${c[0]}, ${by === 'u' ? 'du' : esc(foe())}: ${x}"${x ? '' : ' disabled'}>${x}</button>`;
      h += `<div class="ct"><span></span><small>Du</small><span></span><small>${G.opp ? 'Gegner' : 'Coach'}</small>${Object.entries(CLS).filter(([k]) => k !== 'forced').map(([k, c]) => { const u = n(k, 'u'), o = n(k, 'b'), by = u ? 'u' : 'b'; return `<button class="nm" data-k="${k}" data-by="${by}"${u + o ? '' : ' disabled'}>${c[0]}</button>${z(k, 'u', c, u)}<i class="b" style="background:${c[2]};font-style:normal">${c[1]}</i>${z(k, 'b', c, o)}`; }).join('')}</div>`; }
    h += '<div class="moves" id="moves"></div>';
    h += '</div>'; }
  const old = el.querySelector('.pbody')?.scrollTop || 0; el.innerHTML = h; const pb = el.querySelector('.pbody'); if (pb && keepId === G.id) pb.scrollTop = old; keepId = G.id; renderMoves();
}
function drawGraph() {
  const s = $('graph'); if (!s || !G) return; const w = s.clientWidth || 300, h = 92, n = Math.max(1, G.moves.length), X = i => i / n * w, Y = v => h - winP(v ?? 0) * h; s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const pts = [[0, Y(20)], ...G.moves.map((m, i) => [X(i + 1), Math.abs(m.v) >= 9000 ? (m.v > 0 ? 0 : h) : Y(m.v)])];
  s.innerHTML = `<path d="M0 ${h}L${pts.map(p => p.map(x => x.toFixed(1)).join(' ')).join('L')}V${pts.at(-1)[1].toFixed(1)}H${w}V${h}Z" fill="#f3f4f6"/><path d="M0 ${h / 2}H${w}" stroke="#8b93a5" stroke-dasharray="3 4"/><path d="M${X(view)} 0V${h}" stroke="#1e7bff" stroke-width="2"/>` + G.moves.map((m, i) => m.cls && m.by === 'u' && BAD.has(m.cls) ? `<circle cx="${X(i + 1)}" cy="${Math.max(5, Math.min(h - 5, pts[i + 1][1]))}" r="4.500" fill="${CLS[m.cls][2]}" stroke="#17181c"/>` : '').join('');
}
function renderAll() { document.body.classList.toggle('ingame', phase !== 'setup' && !$('stage').hidden); document.body.classList.toggle('plain', phase === 'play' && G?.mode === 'rated'); $('stage').className = phase === 'setup' ? 'setup' : ''; document.body.dataset.board = S.cfg.board; if (phase !== 'setup') { renderBoard(); renderBars(); renderActs(); if (phase !== 'drill') barFor(view); } renderSide(); if (phase !== 'setup') renderMoves(); }

/* Startbildschirm */
const TCS = [[0, 0, 'Ohne Uhr'], [300, 0, '5 Min'], [600, 0, '10 Min'], [900, 10, '15 | 10'], [1800, 0, '30 Min']];
const LV = e => e < 400 ? 'Kennt die Regeln, lässt oft Figuren stehen.' : e < 700 ? 'Übersieht Drohungen und einfache Taktik, so wie viele Einsteiger.' : e < 1000 ? 'Entwickelt vernünftig, patzt aber noch regelmäßig.' : e < 1300 ? 'Solider Hobbyspieler, nutzt einzügige Fehler meist aus.' : e < 1700 ? 'Vereinsniveau, sieht kurze Taktiken zuverlässig.' : e < 2100 ? 'Starker Vereinsspieler, bestraft fast jeden Fehler.' : 'Meisterniveau. Hier wird es sehr schwer.';
const step = `<button type="button" data-elo="-50" aria-label="Gegner schwächer">−</button>`, plus = `<button type="button" data-elo="50" aria-label="Gegner stärker">+</button>`;
const running = () => S.cur && !S.cur.none && S.cur.moves?.length;
const KIND = { rapid: 'Rapid', blitz: 'Blitz', bullet: 'Bullet', daily: 'Tagespartie' };
const day = ts => { const d = new Date(ts), t = new Date(), k = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / DAY); return k === 0 ? 'Heute' : k === 1 ? 'Gestern' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) }); };
const FZ = new WeakMap(), fz = g => { if (!FZ.has(g)) FZ.set(g, fazit(g)); return FZ.get(g); }; // Liste wird oft neu gezeichnet: je Partie nur einmal rechnen
const gameRow = (g, time) => { const f = !g.raw && g.moves?.length ? fz(g) : null;
  return `<button class="game" data-g="${esc(g.id)}"><span class="res ${g.res === 1 ? 'w' : g.res ? 'd' : 'l'}" aria-label="${g.res === 1 ? 'Gewonnen' : g.res ? 'Remis' : 'Verloren'}">${g.res === 1 ? '+' : g.res ? '=' : '−'}</span><p>${esc(g.op || 'Freies Spiel')}${f ? `<small class="ma">${f.ply ? `Zug ${f.no}: ` : ''}${esc(f.art)}</small>` : ''}<small class="el">${g.raw ? (g.id === job ? 'wird gerade analysiert' : 'wartet auf Analyse') : Math.round(g.acc?.u ?? 0) + ' % genau'} · ${g.opp ? `${esc(g.opp)} (${g.elo})` : `Bot ${g.elo}${g.mode === 'rated' ? '' : ', Lernpartie'}`}</small></p><small class="r">${time === true ? new Date(g.ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : day(g.ts)}</small>${ic('right')}</button>`; };
// Tagesrückblick: eigene Zeile oben, ab zwei Partien am Tag
const rvRow = (k, l) => { const r = l.length > 1 && rueckblick(l, fz); return r ? `<button class="game rv" data-rv="${esc(k)}"><span class="res">${ic('stat')}</span><p>Rückblick: ${esc(r.kopf)}<small class="el">${esc(r.kurz)}</small></p>${ic('right')}</button>` : ''; };
const perDay = l => { const m = new Map(); for (const g of l) { const k = day(g.ts); m.has(k) ? m.get(k).push(g) : m.set(k, [g]); } return m; };
const byDay = l => [...perDay(l)].map(([k, d]) => `<h2 class="dayh">${k}</h2><div class="list">${rvRow(k, d)}${d.map(g => gameRow(g, true)).join('')}</div>`).join('');
function review(k) {
  const r = rueckblick(perDay(shown()).get(k) || [], fz); if (!r) return; const t = r.top, g = t?.bsp.g, f = t?.bsp.f, bild = f?.ply && t.art !== 'Auf Zeit verloren';
  modal(`<h2>Rückblick ${k === 'Heute' || k === 'Gestern' ? k.toLowerCase() : k}</h2><p class="note">${r.n} Partien: ${[[r.s, 'gewonnen'], [r.u, 'remis'], [r.v, 'verloren']].filter(x => x[0]).map(x => x.join(' ')).join(', ')}<br>Genauigkeit im Schnitt: ${pct(r.acc)} %${r.offen ? `<br>${r.offen} ${r.offen === 1 ? 'Partie wird' : 'Partien werden'} noch analysiert` : ''}</p><p class="fzt">${t ? `<b>${esc(t.art)}.</b> ` : ''}${esc(r.text)}</p>
  ${bild ? `<div class="fz"><div class="lt"><div class="mb" role="img" aria-label="Stellung vor dem Zug, Pfeil zeigt den besseren Zug">${mini(f.fen, g.color === 'b', f.uci, f.best)}</div><div><span class="kick">${t.n > 1 ? 'Beispiel' : f.kick}</span><h2>Zug ${f.no}: ${f.san}</h2><p class="note">gegen ${g.opp ? esc(g.opp) : `Bot ${g.elo}`}</p></div></div><p>${esc(CC.neutral(f.note))}</p></div>` : ''}${t?.tip ? `<p class="fzt"><b>Merke:</b> ${esc(t.tip)}</p>` : ''}
  ${bild ? '<button class="btn go" data-a="at">Zu diesem Zug</button>' : ''}<button class="btn${bild ? '' : ' go'}" data-a="x">Schließen</button>`, a => { if (a === 'at') openGame(g.id, f.ply); });
}
const allGames = () => [...S.games, ...S.raw.filter(r => !S.games.some(g => g.id === r.id))].sort((a, b) => a.ts - b.ts);
// Startbildschirm. Am Handy ein kleines Brett: laufende Partie, sonst die Schlussstellung der letzten
const homeBoard = () => ['bK', 'wN', 'wQ', 'bR'].map(k => `<i>${pimg(k)}</i>`).join(''); // Vier Felder als Erkennungszeichen, keine Stellung
function mini(fen, flip, uci, best) {
  const xy = q => { const f = q.charCodeAt(0) - 97, r = 8 - q[1]; return flip ? [7 - f, 7 - r] : [f, r]; };
  const at = (q, h, k = '') => { const [x, y] = xy(q); return `<i class="${k}" style="left:${x * 12.5}%;top:${y * 12.5}%">${h}</i>`; }; let sq = '', h = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) sq += `M${x} ${y}h1v1h-1z`;
  if (uci) h += at(uci.slice(0, 2), '', 'sqh') + at(uci.slice(2, 4), '', 'sqh');
  fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const ch of row) if (+ch) f += +ch; else { h += at('abcdefgh'[f] + (8 - r), pimg((ch < 'a' ? 'w' : 'b') + ch.toUpperCase())); f++; } });
  if (best) { const [a, b] = [xy(best.slice(0, 2)), xy(best.slice(2, 4))].map(p => p.map(v => v + .5)), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / L, v = (b[1] - a[1]) / L, P = (d, o) => `${a[0] + u * d - v * o},${a[1] + v * d + u * o}`; h += `<svg class="ma" viewBox="0 0 8 8"><polygon points="${[P(.3, .12), P(L - .45, .12), P(L - .45, .3), P(L - .02, 0), P(L - .45, -.3), P(L - .45, -.12), P(.3, -.12)].join(' ')}"/></svg>`; }
  return `<svg viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="${sq}"/></svg>${h}`;
}
function setup(el) {
  const me = rating(), run = running(), all = allGames(), l = all.slice(-3).reverse(), f = analyse(S.games).focus[0], g = run ? S.cur : l[0];
  const mine = run && g.moves.at(-1).fen.split(' ')[1] === g.color, info = run ? `<b>${mine || g.hold ? 'Du bist am Zug' : 'Bot ist am Zug'}</b><span>Zug ${g.moves.at(-1).fen.split(' ')[5]} gegen ${g.elo}</span>` : g ? `<b class="${g.res === 1 ? 'gw' : g.res ? '' : 'gl'}">${g.res === 1 ? 'Gewonnen' : g.res ? 'Remis' : 'Verloren'}</b><span>Letzte Partie</span>` : '';
  el.innerHTML = `<div class="pad stack home"><div class="hh"><h1>Spielen</h1><div class="hmark" aria-hidden="true">${LOGO}</div></div>
  <section class="arc"><button class="hb" ${run ? 'data-a="resume" aria-label="Laufende Partie fortsetzen"' : g ? `data-g="${esc(g.id)}" aria-label="Letzte Partie ansehen"` : 'data-a="new" aria-label="Neue Partie beginnen"'}>${homeBoard()}</button>
  <div class="hbr"><p class="rt"><span>Dein Rating</span><b>${me}</b></p>${info ? `<p class="hbi">${info}</p>` : ''}</div>
  ${run ? `<div class="duo"><button class="btn go big" data-a="resume">Partie fortsetzen</button><button class="btn big" data-a="new">Neue Partie</button></div>` : '<button class="btn go big" data-a="new">Neue Partie</button>'}</section>
  <div class="tiles"><button data-go="train" class="hi">${ic('puzzle')}<b>Aufgaben</b><span>dein Niveau</span></button><button data-go="err">${ic('stat')}<b>Fehler</b><span>${f ? MOT[f.mot][0] : 'verstehen'}</span></button></div>
  ${l.length ? `<div><div class="lab"><h2>Letzte Partien</h2><button class="all" data-go="games">Alle</button></div><div class="list">${l.map(g => gameRow(g)).join('')}</div></div>` : ''}</div>`;
}
// PC: das große Brett zeigt die laufende, sonst die letzte Partie
function homeStage() { const g = running() ? S.cur : allGames().at(-1), m = g?.moves.at(-1); board.setFlip(g?.color === 'b'); board.set(m ? m.fen : START); board.deco(m ? { marks: [m.uci.slice(0, 2), m.uci.slice(2, 4)].map(sq => ({ sq, c: 'sqh' })) } : {}); setBar(m && !g.raw ? m.v : null, m && g.over && g.white != null && !running() ? g.white : undefined); }
function newSheet() { // Einstellungen für die neue Partie
  const c = S.cfg, me = rating();
  modal(`<div id="ng" class="stack"><h2>Neue Partie</h2>
  <div><div class="lab">Stärke des Bots <small>Du: ${me}</small></div><div class="seg au">${[[1, 'Passend zu dir'], [0, 'Selbst wählen']].map(([k, x]) => `<button data-au="${k}">${x}</button>`).join('')}</div><div class="lvl">${step}<output id="eloOut"></output>${plus}</div><p id="eloTxt" class="note"></p><div class="chips" id="eloChips">${[['Leichter', -150], ['Gleich stark', 0], ['Fordernd', 150]].map(([t, d]) => `<button data-e="${Math.max(200, Math.min(2400, Math.round((me + d) / 50) * 50))}">${t}</button>`).join('')}</div></div>
  <div><div class="seg">${[['learn', 'Lernpartie'], ['rated', 'Gewertet']].map(([k, t]) => `<button data-k="mode" data-v="${k}">${t}</button>`).join('')}</div><p class="note" id="modeTxt"></p></div>
  <div class="seg">${[['w', pimg('wK') + 'Weiß'], ['r', 'Zufall'], ['b', pimg('bK') + 'Schwarz']].map(([k, t]) => `<button data-k="side" data-v="${k}">${t}</button>`).join('')}</div>
  <div class="chips">${TCS.map(t => `<button data-tc="${t[0]}" data-inc="${t[1]}">${t[2]}</button>`).join('')}</div>
  <button class="btn go big" data-a="start">Spielen</button></div>`);
  const el = $('ng'), show = () => {
    $('eloOut').textContent = botElo(); $('eloTxt').textContent = c.auto ? 'So stark wie du. Gewinnst du, wird der nächste Bot stärker, verlierst du, wird er schwächer.' : LV(c.elo);
    $('eloChips').hidden = c.auto; el.querySelectorAll('[data-elo]').forEach(b => { b.hidden = c.auto; }); el.querySelector('.lvl').classList.toggle('auto', c.auto);
    $('modeTxt').textContent = c.mode === 'learn' ? 'Mit Tipps, Zurücknehmen und Coach. Zählt nicht fürs Rating' + (c.auto ? ', der Bot bleibt danach also gleich stark.' : '.') : 'Ohne Tipps und Zurücknehmen. Dein Rating ändert sich nach der Partie.';
    el.querySelectorAll('[data-e],[data-k],[data-tc],[data-au]').forEach(b => { const d = b.dataset, on = d.au ? !!+d.au === c.auto : d.e ? +d.e === c.elo : d.k ? c[d.k] === d.v : +d.tc === c.tc; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }; show();
  el.onclick = e => {
    e.stopPropagation(); const d = e.target.closest('button')?.dataset; if (!d) return;
    if (d.elo) c.elo = Math.max(200, Math.min(2400, c.elo + +d.elo)); if (d.e) c.elo = +d.e; if (d.au) c.auto = !!+d.au; if (d.k) c[d.k] = d.v; if (d.tc) { c.tc = +d.tc; c.inc = +d.inc; } if (d.a) { $('modal').hidden = true; return begin(); } saveCfg(); show();
  };
}
function begin() {
  const c = S.cfg; if (!(running() > 3)) return newGame({ ...c, elo: botElo() });
  modal(`<h2>Neue Partie?</h2><p class="note">${S.cur.mode === 'rated' ? 'Deine laufende gewertete Partie zählt dann als aufgegeben.' : 'Deine laufende Partie wird verworfen.'}</p><button class="btn go" data-a="y">Neue Partie starten</button><button class="btn" data-a="n">Abbrechen</button>`, a => { if (a !== 'y') return; dropCur(); newGame({ ...c, elo: botElo() }); });
}
function dropCur() { if (S.cur?.mode !== 'rated') return; const g = { ...S.cur, over: true, hold: false, res: 0, white: S.cur.color === 'w' ? 0 : 1, why: 'Aufgegeben' }; g.acc = { u: accuracy(g.moves, 'u') }; saveGame(g); }
$('side').onclick = e => {
  const b = e.target.closest('button'); if (e.target.closest('#graph')) { const s = $('graph'), r = s.getBoundingClientRect(); if (!wide.matches) { sideOpen = false; renderSide(); } return jump(Math.round((e.clientX - r.left) / r.width * G.moves.length)); } if (!b) return; const d = b.dataset;
  if (d.k) { if (!wide.matches) sideOpen = false; jumpCls(d.k, d.by); return renderSide(); }
  if (d.n) { return jump(+d.n); } if (d.t) { if (d.t === 'x') sideOpen = false; else tab = d.t; return renderSide(); }
  if (d.g) return openGame(d.g);
  if (d.go) { return route(d.go); }
  if (d.a === 'resume') return resume(JSON.parse(JSON.stringify(S.cur)));
  if (d.a === 'new') newSheet();
};
$('strip').onclick = e => { const b = e.target.closest('[data-n]'); if (b) jump(+b.dataset.n); };
$('acts').onclick = e => {
  const a = e.target.closest('button')?.dataset.a; if (!a) return;
  ({ hint, undo: takeback, threat: showThreat, prev: () => { follow = true; jump(view - 1); }, next: () => { follow = true; jump(view + 1); }, slip: () => { follow = true; nextSlip(); }, home: () => { G = null; tok++; phase = 'setup'; const y = backY; route(back); scrollTo(0, y); back = 'play'; backY = 0; },
    best: () => { const m = G.moves[view - 1]; if (m?.best) { deco = deco.arrows ? {} : { arrows: arrow(m.best, view - 1) }; renderBoard(); if (deco.arrows) toast('Grün: der beste Zug an dieser Stelle'); } }, side: () => { sideOpen = true; renderSide(); }, menu, quit: quitDrill, solve: drillSolve,
    skip: () => { if (performance.now() - nextAt < 400) return; tok++; nextDrill(); } })[a]?.();
};
function leave() { saveCur(G); } // ein noch nicht bewerteter Zug wird beim Fortsetzen nachgeholt
function menu() {
  modal(`<h2>Partie</h2><button class="btn" data-a="leave">Pause</button><button class="btn" data-a="res" ${G.moves.length ? '' : 'disabled'}>Aufgeben</button>`, a => {
    if (a === 'res') modal('<h2>Aufgeben?</h2><button class="btn go" data-a="y">Aufgeben</button><button class="btn" data-a="n">Weiterspielen</button>', x => x === 'y' && finish({ w: G.color === 'w' ? 0 : 1, why: 'Aufgegeben' }));
    if (a === 'leave') { leave(); tok++; liv?.stop(); clearInterval(clk); G = null; phase = 'setup'; route('play'); }
  });
}
let mcb; function modal(h, cb) { mcb = cb; $('modal').innerHTML = `<div class="dlg" role="dialog" aria-modal="true">${h}</div>`; $('modal').hidden = false; $('modal').querySelector('button')?.focus({ preventScroll: true }); }
$('modal').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.set) return; if (b || e.target === $('modal')) { const f = mcb; mcb = null; $('modal').hidden = true; f?.(b?.dataset.a); } };
let tt; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 2200); }
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) return $('modal').click(); if (e.target.matches('input') || !G || phase === 'drill' || !$('modal').hidden) return; if (/^Arrow(Left|Right)$/.test(e.key)) { follow = true; jump(view + (e.key === 'ArrowLeft' ? -1 : 1)); } if (e.key === 'f' && !e.metaKey && !e.ctrlKey) { board.setFlip(!board.flip); renderAll(); } });
addEventListener('resize', () => { drawGraph(); if (!$('page').hidden) drawRating(); });

/* PC-Ansicht: Coach und Knöpfe wandern neben das Brett */
const wide = matchMedia('(min-width:900px)');
function place() { if (wide.matches) { $('right').prepend($('coach')); $('right').append($('acts')); } else document.querySelector('.left').append($('coach'), $('acts')); }
wide.addEventListener('change', () => { place(); if (G || phase === 'setup') renderAll(); }); place();
const canFs = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function fullscreen() { const d = document, e = d.documentElement; try { if (isFs()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await (e.requestFullscreen || e.webkitRequestFullscreen).call(e); } catch { toast('Vollbild ist hier gesperrt. Öffne die App in einem eigenen Tab.'); } }
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { const b = document.querySelector('.fs'); b.querySelector('span').textContent = isFs() ? 'Beenden' : 'Vollbild'; b.setAttribute('aria-label', isFs() ? 'Vollbild beenden' : 'Vollbild'); });

/* ---------- Seiten ---------- */
let page = 'play'; const NAV = [['play', 'play', 'Spielen'], ['train', 'drill', 'Aufgaben'], ['err', 'stat', 'Fehler'], ['games', 'games', 'Partien'], ['me', 'me', 'Profil']];
$('nav').innerHTML = '<h1>Chess Arc</h1>' + NAV.map(([k, i, t]) => `<button data-p="${k}" aria-label="${t}">${ic(i)}<span>${t}</span></button>`).join('') + `<button class="fs" data-fs="1" aria-label="Vollbild">${ic('full')}<span>Vollbild</span></button>`;
$('nav').onclick = e => { if (e.target.closest('[data-fs]')) return fullscreen(); const p = e.target.closest('button')?.dataset.p; if (!p) return; if (phase !== 'setup' && !(p === 'play' && phase === 'play')) { if (phase === 'play' && G && !G.over) leave(); tok++; liv?.stop(); clearInterval(clk); G = null; D = null; phase = 'setup'; } route(p); };
function route(p, inner) {
  if (p !== page) ccMsg = ''; page = p; $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.p === (D && phase === 'drill' ? 'train' : p))); $('stage').hidden = p !== 'play'; $('page').hidden = p === 'play'; if (!inner) scrollTo(0, 0);
  if (p === 'play') { if (phase === 'setup') { say(S.games.length ? 'Lust auf eine Runde? Stell mich so stark ein, wie du möchtest.' : 'Hallo, ich bin dein Gegner und Coach. Stell mein Rating ein, dann erkläre ich dir während der Partie jeden Fehler.'); if (!G) { homeStage();  $('pTop').innerHTML = $('pBot').innerHTML = $('strip').innerHTML = $('acts').innerHTML = ''; } } if (!inner || phase === 'setup') renderAll(); return; }
  document.body.classList.remove('ingame'); ({ train, err, games, me })[p]();
}
const themeOf = mot => MOT[mot][2].filter(t => THEMES[t]);
const TOPICS = [['Matt', ['mateIn1', 'mateIn2', 'backRankMate']], ['Taktik', ['fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'trappedPiece', 'deflection', 'defensiveMove', 'promotion']], ['Partiephase', ['opening', 'endgame']]];
function themeSheet() { modal(`<div class="dh"><h2>Nach Thema</h2><button data-a="" aria-label="Schließen">${ic('x')}</button></div><div class="topics">${TOPICS.map(([h, l]) => `<h3>${h}</h3><div>${l.map(t => `<button data-a="${t}"><p><b>${THEMES[t][0]}</b><span>${THEMES[t][1]}</span></p>${ic('right')}</button>`).join('')}</div>`).join('')}</div>`, t => t && startDrill('tac', null, [t])); }
function train() {
  const own = ownSet(), od = own.filter(p => due(p.key)).length, f = analyse(S.games).focus.find(b => themeOf(b.mot).length), again = Object.keys(S.drill).filter(k => k.startsWith('l:') && S.drill[k].due <= Date.now()).length;
  const line = (icn, a, t, sub, n, off) => `<button class="lrow" ${a} ${off ? 'disabled' : ''}><span class="li">${ic(icn)}</span><p><b>${t}</b><small>${sub}</small></p>${n ? `<em>${n}</em>` : ''}${ic('right')}</button>`;
  $('page').innerHTML = `<div class="wrap"><h1>Aufgaben</h1><div class="card trate"><div><span class="note">Taktik-Rating</span><b>${pr()}</b></div><div><span class="note">Gelöst</span><b>${S.drill.solved || 0}</b></div></div>
  <div class="two"><button class="pick" data-a="tac">${pimg('wQ')}<div><b>Taktik auf deinem Niveau</b><span>10 Aufgaben um ${pr()}, aus echten Lichess-Partien.${again ? ` Davon ${Math.min(3, again)} zum Wiederholen.` : ''}</span></div></button>
  ${f ? `<button class="pick" data-th="${themeOf(f.mot).join(' ')}">${pimg('wB')}<div><b>Dein Schwerpunkt</b><span>${MOT[f.mot][0]}: ${f.n}-mal in deinen Partien. Übe ${themeOf(f.mot).slice(0, 2).map(t => THEMES[t][0]).join(' und ')}.</span></div></button>` : ''}
  <button class="pick" data-a="own" ${own.length ? '' : 'disabled'}>${pimg('wN')}<div><b>Aus deinen Fehlern</b><span>${own.length ? `${od} fällig, ${own.length} insgesamt. Jede Aufgabe stammt aus deinen Partien.` : 'Nach deiner ersten Partie entstehen hier Aufgaben aus deinen eigenen Fehlern.'}</span></div></button>
  <button class="pick" data-a="themes">${pimg('wR')}<div><b>Nach Thema</b><span>Such dir ein Motiv aus, zum Beispiel Gabel oder Matt in 2.</span></div></button></div></div>`;
}
const err = () => { $('page').innerHTML = `<div class="wrap"><h1>Fehler</h1>${errors()}</div>`; };
function motSheet(mot) { // Details zu einer Ursache
  const b = analyse(S.games).list.find(x => x.mot === mot); if (!b) return; const th = themeOf(mot);
  modal(`<h2>${MOT[mot][0]}</h2><p class="note">${b.n}-mal, ${b.pct} % der verlorenen Chancen</p><p>${MOT[mot][1]}</p>${th.length ? '<button class="btn go big" data-a="th">Üben</button>' : ''}${b.ex.map((e, k) => `<button class="btn" data-a="${k}">${e.back ? 'Stellung nochmal lösen' : b.ex.length > 1 ? 'Beispiel ' + (k + 1) : 'Beispiel ansehen'}</button>`).join('')}`, a => { if (a === 'th') return startDrill('tac', null, th); const e = b.ex[+a]; if (a == null || !e) return; e.back ? slipDrill(e.g.id, e.si) : openGame(e.g.id, e.ply); });
}
const slipDrill = (id, i) => { const x = S.games.find(g => g.id === id)?.slips[i]; if (x) startDrill('own', null, null, [{ ...x, key: 'o:' + x.fen, fen0: x.fen }]); };
function errors() { // Fehlerstatistik
  const a = analyse(S.games), pc = x => x.toFixed(1).replace('.', ','); if (!a.games) return '<div class="card stack"><h2>Deine Fehler</h2><p class="note">Nach deiner ersten Partie siehst du hier, welche Fehler dich am meisten kosten und was dagegen hilft.</p></div>';
  if (!a.errors) return '<div class="card stack"><h2>Deine Fehler</h2><p>Bisher keine Fehler gefunden. Spiel gegen eine höhere Stufe.</p></div>';
  const so = [...a.phases].sort((x, y) => y.avg - x.avg), w = so.length > 1 && so[0].avg > so[1].avg * 1.25 && so[0].avg - so[1].avg > .01 ? so[0] : null, mx = Math.max(...a.phases.map(p => p.avg), .001);
  const top = a.focus.length ? a.focus : a.list.slice(0, 1), T = top[0], e0 = T.ex.find(e => !e.back) || T.ex[0], m0 = e0 && (e0.back ? e0.g.slips[e0.si] : e0.m), f0 = e0 && (e0.back ? m0.fen : e0.ply > 1 ? e0.g.moves[e0.ply - 2].fen : e0.g.fen0), at0 = e0 && (e0.back ? `data-sl="${esc(e0.g.id)}|${e0.si}"` : `data-g="${esc(e0.g.id)}" data-ply="${e0.ply}"`);
  return `<div class="cols"><section class="card lead"><div class="lt">${e0 ? `<button class="mb" ${at0} aria-label="Beispiel ansehen">${mini(f0, e0.g.color === 'b', m0.uci, m0.best?.[0])}</button>` : ''}<div><span class="kick">Größte Baustelle</span><h2>${MOT[T.mot][0]}</h2><p class="note">${T.n}-mal, ${T.pct}\u00a0% der verlorenen Chancen</p></div></div><p>${MOT[T.mot][1]}</p>
  <div class="duo2">${themeOf(T.mot).length ? `<button class="btn go" data-th="${themeOf(T.mot).join(' ')}">Üben</button>` : ''}${e0 ? `<button class="btn" ${at0}>Beispiel</button>` : ''}</div></section>
  ${top.length > 1 ? `<div><h2 class="dayh">Danach</h2><div class="grp">${top.slice(1).map((b, i) => `<button class="lrow" data-mot="${b.mot}"><span class="li num">${i + 2}</span><p><b>${MOT[b.mot][0]}</b><small>${b.n}-mal, ${b.pct} %</small></p>${ic('right')}</button>`).join('')}</div><p class="note foot">Aus ${a.games} ${a.games === 1 ? 'Partie' : 'Partien'} mit ${a.errors} ${a.errors === 1 ? 'Fehler' : 'Fehlern und Ungenauigkeiten'}.${a.games < 5 ? ' Ab etwa 5 Partien wird es verlässlich.' : ''}</p></div>` : ''}
  <div class="card stack"><h2>${a.list.length > 6 ? 'Häufigste Ursachen' : 'Alle Ursachen'}</h2><div class="bars">${a.list.slice(0, 6).map(b => `<div class="${b.mot === 'stellung' ? 'dim' : ''}"><span>${MOT[b.mot][0]}</span><em>${b.n}×</em><i><u style="width:${Math.max(2, b.pct / a.list[0].pct * 100)}%"></u></i></div>`).join('')}</div><p class="note">Balken: Anteil an den verlorenen Chancen.${a.list.some(b => b.mot === 'stellung') ? ' Grau: Ungenauigkeiten ohne klares Muster.' : ''}</p></div>
  ${a.phases.length > 1 || a.lead || a.trend ? `<div class="card stack"><h2>Wann es passiert</h2>${a.phases.length > 1 ? `<div class="bars">${a.phases.map(p => `<div><span>${p.name}</span><em>${pc(p.avg * 100)} %</em><i><u style="width:${p.avg / mx * 100}%"></u></i></div>`).join('')}</div><p class="note">Verlorene Gewinnchance pro Zug im Schnitt.</p>${!w ? '<p>Kein klarer Schwachpunkt, die Phasen liegen nah beieinander.</p>' : `<p>Pro Zug verlierst du im ${w.name === 'Eröffnung' ? 'Schnitt in der Eröffnung' : w.name} am meisten. ${{ open: 'Spiel immer dieselben ein, zwei Eröffnungen und halte dich an deren Plan.', mid: 'Nimm dir hier bewusst Zeit: Was droht mir, was kann ich schlagen?', end: 'Übe Endspiele. Dort zählen aktiver König und Freibauern.' }[w.k]}</p>`}` : ''}
  ${a.lead ? `<p><b>Vorteil verwerten:</b> In ${a.lead} ${a.lead === 1 ? 'Partie' : 'Partien'} standst du klar besser, ${a.won} davon hast du gewonnen.${a.won / a.lead < .7 ? ' Tausche Figuren, wenn du vorne liegst, und spiele sicher.' : ''}</p>` : ''}
  ${a.trend ? `<p><b>Trend:</b> ${pc(a.trend.now)} grobe Fehler pro Partie in den letzten ${a.trend.k} Partien, davor ${pc(a.trend.old)}.${a.trend.now < a.trend.old - .2 ? ' Du wirst besser.' : a.trend.now > a.trend.old + .2 ? ' Zuletzt mehr Fehler. Spiel langsamer.' : ' Etwa gleich.'}</p>` : ''}</div>` : ''}
  ${a.openings.length ? `<div class="card stack"><h2>Deine Eröffnungen</h2><div class="ops">${a.openings.map(o => `<div><span>${esc(o.name)}</span><em>${o.n} Partien</em><b>${pc(o.s).replace(',0', '')} von ${o.n}</b></div>`).join('')}</div><p class="note">Punkte: Sieg 1, Remis 0,5.</p></div>` : ''}</div>`;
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
    const first = !S.games.length; let n = 0; for (const g of d.games) if (g?.id && Array.isArray(g.moves) && !S.games.some(x => x.id === g.id)) { delete g.chat; saveGame(g); n++; }
    if (d.cfg && ((d.cfg.ts || 0) > (S.cfg.ts || 0) || first)) { Object.assign(S.cfg, d.cfg); delete S.cfg.ai; if (d.cfg.look !== 'arc') Object.assign(S.cfg, { look: 'arc', board: 'arc', pieces: 'arc' }); saveCfg(); } if (d.drill && !(S.drill.solved > d.drill.solved)) { Object.assign(S.drill, d.drill); saveDrill(); }
    $('modal').hidden = true; applySet(); me(); toast(n ? `${n} ${n === 1 ? 'Partie' : 'Partien'} übernommen` : 'Alle Partien waren schon da');
  };
}
const dt = ts => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
let src = '';
const shown = () => { const all = allGames().reverse(); return !src || !all.some(g => g.opp) || !all.some(g => !g.opp) ? all : all.filter(g => (src === 'cc') === !!g.opp); };
function games() {
  const all = allGames().reverse(), mix = all.some(g => g.opp) && all.some(g => !g.opp), l = shown(); $('page').innerHTML = `<div class="wrap"><h1>Partien</h1>${mix ? `<div class="seg">${[['', 'Alle'], ['bot', 'Gegen Bot'], ['cc', 'chess.com']].map(([k, t]) => `<button data-src="${k}" class="${src === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}${l.length ? `<div class="days">${byDay(l)}</div>` : `<div class="card stack"><p>Noch keine Partie gespielt. Jede beendete Partie landet hier mit kompletter Analyse.</p><button class="btn go" data-a="play">Erste Partie spielen</button></div>`}</div>`;
}
function me() {
  const c = S.cfg, h = ratings(), g = S.games, w = g.filter(x => x.res === 1).length, ac = g.slice(-10).map(x => x.acc?.u).filter(x => x != null), sw = (k, t, s) => `<button class="lrow swr" role="switch" aria-checked="${!!c[k]}" data-sw="${k}"><p><b>${t}</b><small>${s}</small></p><span class="sw"></span></button>`;
  $('page').innerHTML = `<div class="wrap"><h1>Profil</h1><div class="cols"><section class="card hero2"><div class="rt2"><p><span>Dein Rating</span><b>${h.at(-1).r}</b></p>${h.length > 1 ? '<svg id="rg" aria-label="Ratingverlauf"></svg>' : '<p class="note">Der Verlauf startet mit deiner ersten gewerteten Partie.</p>'}</div>
  <div class="three"><p><b>${g.length}</b><span>${g.length === 1 ? 'Partie' : 'Partien'}</span></p><p><b>${g.length ? Math.round(w / g.length * 100) + ' %' : '–'}</b><span>gewonnen</span></p><p><b>${ac.length ? pct(ac.reduce((a, b) => a + b, 0) / ac.length) : '–'}</b><span>Genauigkeit</span></p></div></section>
  <div id="ccBox">${ccCard()}</div>
  <div><h2 class="dayh">Spiel</h2><div class="grp"><div class="lrow"><p><b>Startrating</b><small>Dein echtes Rating zu Beginn</small></p><span class="st3"><button data-st="-50" aria-label="Minus 50">−</button><b>${c.start}</b><button data-st="50" aria-label="Plus 50">+</button></span></div>${S.cc?.r?.rapid && S.cc.r.rapid !== c.start ? `<button class="lrow" data-cc="start"><p><b>Rating von chess.com nehmen</b><small>${S.cc.r.rapid} im Rapid</small></p>${ic('right')}</button>` : ''}${sw('pause', 'Bei Fehlern anhalten', 'In Lernpartien gleich neu versuchen')}${sw('bar', 'Bewertungsbalken', 'Zeigt live, wer vorne liegt')}</div></div>
  <div><h2 class="dayh">Aussehen</h2><div class="grp"><button class="lrow" data-a="sets"><p><b>Figuren</b><small>${SET_NAMES[c.pieces] || 'Arc'}</small></p><span class="two4">${['wN', 'bQ'].map(k => `<img src="${IMG[k]}" alt="">`).join('')}</span>${ic('right')}</button><div class="lrow"><p><b>Brett</b><small class="bn">${{ arc: 'Nachtblau', holz: 'Holz', grau: 'Grau' }[c.board] || ''}</small></p><span class="sws">${['arc', 'holz', 'grau'].map(k => `<button data-k="board" data-v="${k}" data-board="${k}" class="${c.board === k ? 'on' : ''}" aria-label="${{ arc: 'Nachtblau', holz: 'Holz', grau: 'Grau' }[k]}"></button>`).join('')}</span></div></div></div>
  <div id="konto">${Cloud.card()}</div>
  <div><h2 class="dayh">Daten</h2><div class="grp"><button class="lrow" data-dump="out"><p><b>Spielstand kopieren</b><small>Als Text sichern</small></p>${ic('right')}</button><button class="lrow" data-dump="in"><p><b>Spielstand einfügen</b><small>Zum Beispiel aus der alten App</small></p>${ic('right')}</button></div>
  <details class="src"><summary>Über die App und Quellen</summary><p class="note">Die Gegnerstärken sind Näherungswerte, kein offizielles Rating. Berechnungen: <a href="https://github.com/niklasf/stockfish.js">Stockfish.js</a> (GPL v3), Aufgaben und Eröffnungen: <a href="https://database.lichess.org">Lichess</a> (CC0), Regeln: <a href="https://github.com/jhlywa/chess.js">chess.js</a>, Figuren (teils umgefärbt): Staunton und Holz nach Maurizio Monge (MIT), Arc und Modern nach Maxime Chupin (GPL v3), Klassisch von Colin M.L. Burnett (GPL v2+), Buchdruck von Armando Hernandez Marroquin (GPL v2+), Rund von RhosGFX (CC0).</p></details></div></div></div>`; drawRating();
}
function drawRating() { const s = $('rg'); if (!s) return; const h = ratings(), w = s.clientWidth, H = s.clientHeight || 64, a = Math.min(...h.map(x => x.r)) - 15, b = Math.max(...h.map(x => x.r)) + 15, X = i => 6 + i / (h.length - 1) * (w - 16), Y = r => H - 8 - (r - a) / (b - a) * (H - 16); s.setAttribute('viewBox', `0 0 ${w} ${H}`); s.innerHTML = `<polyline points="${h.map((x, i) => X(i) + ',' + Y(x.r)).join(' ')}" fill="none" stroke="#f3f4f6" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(h.length - 1)}" cy="${Y(h.at(-1).r)}" r="5.5" fill="#4d668f" stroke="#f3f4f6" stroke-width="2.5"/>`; }
$('page').onclick = e => {
  if (Cloud.click(e)) return; const dd = e.target.closest('[data-dump]')?.dataset.dump; if (dd) return dd === 'in' ? pasteDump() : copyDump();
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.a === 'own') startDrill('own'); if (d.a === 'tac') startDrill('tac'); if (d.a === 'themes') themeSheet(); if (d.a === 'play') route('play'); if (d.rv) return review(d.rv); if (d.g) return openGame(d.g, +d.ply); if (d.src != null) { src = d.src; return games(); }
  if (d.sl) { const [id, i] = d.sl.split('|'); return slipDrill(id, +i); } if (d.mot) return motSheet(d.mot);
  if (d.cc) return ccClick(d.cc); if (d.a === 'sets') return modal(`<h2>Figuren</h2>${setsHtml()}<button class="btn go" data-a="ok">Fertig</button>`, () => { const y = scrollY; me(); scrollTo(0, y); });
  if (d.th) return startDrill('tac', null, d.th.split(' '));
  if (d.sw) { S.cfg[d.sw] = !S.cfg[d.sw]; saveCfg(); b.setAttribute('aria-checked', S.cfg[d.sw]); } if (d.k) { S.cfg[d.k] = d.v; saveCfg(); b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); document.body.dataset.board = S.cfg.board; const y = scrollY; me(); scrollTo(0, y); return; }
  if (d.st) { S.cfg.start = Math.max(100, Math.min(2400, S.cfg.start + +d.st)); saveCfg(); const y = scrollY; me(); scrollTo(0, y); $('page').querySelector(`[data-st="${d.st}"]`)?.focus(); }
};

/* ---------- chess.com ---------- */
let ccBusy = false, ccMsg = '', ccTry = '', ccAt = 0, job = null, want = null;
const ccCard = () => {
  const c = S.cc; if (!c?.u) return `<div class="card stack"><h2>chess.com verbinden</h2><p class="note">Deine Partien von dort landen hier mit Analyse und zählen in deiner Fehlerstatistik. Kein Passwort nötig.</p><form id="ccForm" class="ccf"><input id="ccIn" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" enterkeyhint="go" value="${esc(ccTry)}" placeholder="Profil-Link oder Benutzername" aria-label="chess.com Profil-Link oder Benutzername"><button class="btn go" ${ccBusy ? 'disabled' : ''}>${ccBusy ? 'Lädt' : 'Verbinden'}</button></form>${ccMsg ? `<p class="bad" role="alert">${esc(ccMsg)}</p>` : ''}</div>`;
  const left = S.raw.length, n = S.games.filter(g => g.opp).length;
  return `<div class="card stack"><div><h2>chess.com</h2><p class="note">${esc(c.u)}</p></div>${Object.keys(c.r || {}).length ? `<div class="ccr">${Object.entries(c.r).map(([k, v]) => `<div><b>${v}</b><span>${KIND[k]}</span></div>`).join('')}</div>` : ''}${ccMsg ? `<p class="bad" role="alert">${esc(ccMsg)}</p>` : ''}<p class="note">${`${n} ${n === 1 ? 'Partie' : 'Partien'} analysiert${left ? `, ${left} offen` : ''}. Stand: ${dt(c.at)}`}</p><div class="row" style="justify-content:flex-start"><button class="btn go" data-cc="sync" ${ccBusy ? 'disabled' : ''}>${ccBusy ? 'Lädt' : 'Aktualisieren'}</button><button class="btn" data-cc="off">Trennen</button></div></div>`;
};
const ccDraw = () => { if (page !== 'me' || !$('ccBox') || document.activeElement?.id === 'ccIn') return; const y = scrollY; me(); scrollTo(0, y); };
const redraw = () => { if (phase !== 'setup') return; if (page === 'play') renderSide(); else if (page === 'games') { const y = scrollY; games(); scrollTo(0, y); } else if (page === 'err') { const y = scrollY; err(); scrollTo(0, y); } else ccDraw(); };
async function ccSync(name, manual) {
  const u = name || S.cc?.u; if (!u || ccBusy || (!manual && Date.now() - ccAt < 3e5)) return; ccBusy = true; ccMsg = ''; ccAt = Date.now(); if (manual) { document.activeElement?.blur(); ccDraw(); }
  try {
    const x = await CC.load(u, id => S.games.some(g => g.id === id) || S.raw.some(g => g.id === id)); if (!name && S.cc?.u !== u) return;
    saveCC({ u, r: x.r, at: Date.now() }); saveRaw([...S.raw, ...x.games].filter(r => !S.games.some(g => g.id === r.id)).sort((a, b) => b.ts - a.ts).slice(0, 40));
    if (manual) toast(x.games.length ? `${x.games.length} neue ${x.games.length === 1 ? 'Partie' : 'Partien'} von chess.com` : 'Keine neuen Partien'); else if (x.games.length) toast(`${x.games.length} neue ${x.games.length === 1 ? 'Partie' : 'Partien'} von chess.com`);
  } catch (e) { if (manual || !S.cc?.u) ccMsg = e.message; } finally { ccBusy = false; redraw(); work(); }
}
function ccClick(k) {
  if (k === 'sync') ccSync(null, true); if (k === 'start') { S.cfg.start = S.cc.r.rapid; saveCfg(); const y = scrollY; me(); scrollTo(0, y); }
  if (k === 'off') modal('<h2>chess.com trennen?</h2><p class="note">Bereits analysierte Partien bleiben erhalten.</p><button class="btn go" data-a="y">Trennen</button><button class="btn" data-a="n">Verbunden bleiben</button>', a => { if (a === 'y') { saveCC({ u: '', at: Date.now() }); saveRaw([]); ccMsg = ''; ccDraw(); } });
}
$('page').addEventListener('submit', e => { if (e.target.id !== 'ccForm') return; e.preventDefault(); const t = ccTry = $('ccIn').value, u = CC.userOf(t); if (u) return ccSync(u, true); $('ccIn').blur(); ccMsg = t.trim() ? 'In diesem Link steht kein Benutzername. Gib einfach deinen chess.com-Namen ein.' : 'Gib deinen Link oder Namen ein.'; ccDraw(); });
// Auswertung im Hintergrund mit der zweiten Engine: angetippte Partie zuerst, danach alle offenen ab der neuesten. Pausiert, solange du spielst.
async function work() {
  if (job) return; const id = want && S.raw.some(g => g.id === want) ? want : [...S.raw].sort((a, b) => b.ts - a.ts)[0]?.id, g = S.raw.find(x => x.id === id); if (!g) return; job = id; if (page === 'games' && phase === 'setup') redraw();
  await livReady; let ok = false;
  try {
    const r = await CC.study(g, liv, async () => { while (phase === 'play') await sleep(500); if (want && want !== id) throw 0; if (!S.raw.some(x => x.id === id)) throw 0; }, p => { const b = $('anBar'); if (b && want === id) b.style.width = p * 100 + '%'; });
    saveGame(r); saveRaw(S.raw.filter(x => x.id !== id)); ok = true;
  } catch (e) { if (e) { console.warn('Analyse', e); saveRaw(S.raw.filter(x => x.id !== id)); if (want === id) { want = null; $('modal').hidden = true; toast('Diese Partie lässt sich nicht auswerten'); } } }
  job = null; if (ok && want === id) { want = null; $('modal').hidden = true; openGame(id); } else if (ok) redraw(); work();
}
let back = 'play', backY = 0; // wohin „Fertig“ nach der Analyse führt
function openGame(id, ply) {
  if (phase === 'setup') { back = page; backY = scrollY; }
  const g = S.games.find(x => x.id === id); if (g) { openReview(JSON.parse(JSON.stringify(g))); if (ply) jump(ply); else if (g.mode === 'cc') why(); return; }
  if (!S.raw.some(x => x.id === id)) return; want = id; modal('<h2>Partie wird analysiert</h2><div class="prog" role="progressbar" aria-label="Fortschritt"><i id="anBar"></i></div><p class="note">Jeder Zug wird einzeln bewertet. Das dauert meist unter einer Minute.</p><button class="btn" data-a="x">Abbrechen</button>', () => { want = null; }); work();
}

/* ---------- Start ---------- */
document.querySelector('.fs').classList.toggle('can', canFs());
route('play');
const sync = () => connect(() => settled.then(() => { applySet(); document.body.dataset.board = S.cfg.board; if (phase === 'setup') route(page); })).then(() => settled).then(() => ccSync());
Cloud.init({ modal, toast, secure: secured, onLogin: () => sync(), refresh: () => { if (page === 'me' && phase === 'setup') me(); } });
sync();
// Beim Zurückkehren (z. B. nach dem Spielen am anderen Gerät) neu abgleichen
let seen = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && phase === 'setup' && Date.now() - seen > 30000) { seen = Date.now(); sync(); } if (!document.hidden) ccSync(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
