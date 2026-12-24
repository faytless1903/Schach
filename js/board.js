// Brett: Darstellung, Ziehen/Tippen, Pfeile, Umwandlung
import { SETS } from './pieces.js';
const cache = {};
export const setImg = n => (cache[n] ||= Object.fromEntries(Object.entries(SETS[n]).map(([k, v]) => [k, 'data:image/svg+xml;base64,' + btoa(v)])));
export const IMG = {};
export const useSet = n => { Object.assign(IMG, setImg(SETS[n] ? n : 'staunton')); };
useSet('staunton');
export const pimg = k => `<img src="${IMG[k]}" alt="" draggable="false">`;
const el = (c, h = '') => { const e = document.createElement('div'); e.className = c; e.innerHTML = h; return e; };
export class Board {
  constructor(root, { onMove, legal, canMove }) {
    Object.assign(this, { root, onMove, legal, canMove, flip: false, pcs: new Map(), sel: null });
    this.under = []; this.over = [];
    // 64 exakte Felder statt Farbverlauf: keine Nähte bei krummen Größen
    let d = ''; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) d += `M${x} ${y}h1v1h-1z`;
    root.insertAdjacentHTML('afterbegin', `<svg class="sq64" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`); this.base = root.firstChild;
    root.addEventListener('pointerdown', e => this.down(e));
    root.addEventListener('pointermove', e => this.move(e));
    root.addEventListener('pointerup', e => this.up(e));
    root.addEventListener('pointercancel', () => this.cancel());
    this.coords();
  }
  // Figurensatz im laufenden Betrieb wechseln
  redraw() { for (const p of this.pcs.values()) p.innerHTML = pimg(p.dataset.k); }
  xy(sq) { const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  put(e, sq) { const [x, y] = this.xy(sq); e.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  at(e) {
    const b = this.box || this.root.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * 8), y = Math.floor((e.clientY - b.top) / b.height * 8);
    if (x < 0 || y < 0 || x > 7 || y > 7) return null;
    return String.fromCharCode(97 + (this.flip ? 7 - x : x)) + (this.flip ? y + 1 : 8 - y);
  }
  coords() {
    this.root.querySelectorAll('.co').forEach(x => x.remove());
    for (let i = 0; i < 8; i++) {
      const f = this.flip ? 'hgfedcba'[i] : 'abcdefgh'[i], r = this.flip ? i + 1 : 8 - i;
      const a = el('co f', f), b = el('co', r);
      a.style.cssText = `transform:translate(${i * 100}%,700%);color:var(--${i % 2 ? 'D' : 'L'})`; b.style.cssText = `transform:translate(0,${i * 100}%);color:var(--${i % 2 ? 'L' : 'D'})`;
      this.root.append(a, b);
    }
  }
  setFlip(f) { if (f !== this.flip) { this.flip = f; this.coords(); for (const [s, p] of this.pcs) this.put(p, s); } }
  // Figuren abgleichen; bewegte Figuren gleiten
  set(fen, move) {
    this.cancel(); this.closePromo();
    const want = new Map(); fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const ch of row) if (+ch) f += +ch; else { want.set(String.fromCharCode(97 + f) + (8 - r), (ch < 'a' ? 'w' : 'b') + ch.toUpperCase()); f++; } });
    const free = [];
    for (const [s, p] of [...this.pcs]) if (want.get(s) !== p.dataset.k) { free.push([s, p]); this.pcs.delete(s); }
    for (const [s, k] of want) if (!this.pcs.has(s)) {
      let i = move && move.to === s ? free.findIndex(([f]) => f === move.from) : -1;
      if (i < 0) i = free.findIndex(([, p]) => p.dataset.k === k);
      let p;
      if (i >= 0) { p = free.splice(i, 1)[0][1]; if (p.dataset.k !== k) { p.dataset.k = k; p.innerHTML = pimg(k); } this.root.append(p); }
      else { p = el('pc', pimg(k)); p.dataset.k = k; this.root.append(p); }
      this.put(p, s); this.pcs.set(s, p);
    }
    free.forEach(([, p]) => p.remove());
  }
  // marks: [{sq, c}] ; arrows: [{from,to,c}] ; badge: {sq,t,c}
  deco({ marks = [], arrows = [], badge } = {}) {
    this.under.forEach(x => x.remove()); this.over.forEach(x => x.remove()); this.under = []; this.over = [];
    const first = this.base.nextSibling;
    for (const m of marks) { const e = el(m.c); this.put(e, m.sq); this.root.insertBefore(e, first); this.under.push(e); }
    if (arrows.length) {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 8 8'); s.setAttribute('class', 'ar');
      s.innerHTML = arrows.map(a => {
        const [x1, y1] = this.xy(a.from).map(v => v + .5), [x2, y2] = this.xy(a.to).map(v => v + .5), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, h = .42, w = .1, W = .25;
        const P = (d, o) => `${x1 + ux * d - uy * o},${y1 + uy * d + ux * o}`;
        return `<polygon points="${[P(.3, w), P(L - h, w), P(L - h, W), P(L - .04, 0), P(L - h, -W), P(L - h, -w), P(.3, -w)].join(' ')}" fill="${a.c}" opacity=".82"/>`;
      }).join('');
      this.root.append(s); this.over.push(s);
    }
    if (badge) { const [x, y] = this.xy(badge.sq), e = el('badge' + (x === 7 ? ' r' : '') + (y === 0 ? ' t' : ''), `<b style="background:${badge.c}">${badge.t}</b>`); this.put(e, badge.sq); this.root.append(e); this.over.push(e); }
  }
  select(sq, tg) {
    this.desel(); this.sel = sq; this.tg = tg; this.selE = [];
    const add = (c, s) => { const e = el(c); this.put(e, s); this.root.insertBefore(e, this.pcs.values().next().value || null); this.selE.push(e); };
    add('sqs', sq); this.tg.forEach(m => add('dot' + (m.captured ? ' x' : ''), m.to));
  }
  desel() { this.selE?.forEach(e => e.remove()); this.selE = []; this.sel = null; this.hovE?.remove(); this.hovE = null; }
  down(e) {
    if (e.button || this.promoE || this.busy || this.d) return;
    const sq = this.at(e); if (!sq || !this.canMove()) return;
    if (this.sel && this.sel !== sq && this.tg.some(m => m.to === sq)) return this.go(this.sel, sq);
    const own = this.legal(sq);
    const p = this.pcs.get(sq);
    if (!p || !own) { this.desel(); return; }
    const was = this.sel === sq; this.select(sq, own); this.box = this.root.getBoundingClientRect();
    this.d = { id: e.pointerId, sq, p, x: e.clientX, y: e.clientY, was, on: false };
    try { this.root.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  }
  move(e) {
    const d = this.d; if (!d || e.pointerId !== d.id) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true; d.p.classList.add('drag');
    const b = this.box, s = b.width / 8, lift = e.pointerType === 'touch' ? .65 : .5; // am Finger etwas darüber, damit man die Figur sieht
    d.p.style.transform = `translate3d(${e.clientX - b.left - s / 2}px,${e.clientY - b.top - s * lift}px,0)`;
    const sq = this.at(e); if (sq !== d.h) { d.h = sq; this.hovE?.remove(); this.hovE = null; if (sq) { this.hovE = el('hov'); this.put(this.hovE, sq); this.root.append(this.hovE); } }
  }
  up(e) {
    const d = this.d; if (!d || e.pointerId !== d.id) return; this.d = null; this.snap(d.p);
    const sq = this.at(e); this.box = null; this.hovE?.remove(); this.hovE = null;
    if (d.on && sq && sq !== d.sq && this.tg.some(m => m.to === sq)) return this.go(d.sq, sq);
    this.put(d.p, d.sq); if (!d.on && d.was) this.desel();
  }
  // Losgelassene Figur rastet sofort ein, statt nachzugleiten
  snap(p) { p.classList.remove('drag'); p.classList.add('snap'); setTimeout(() => p.classList.remove('snap'), 60); }
  cancel() { this.box = null; if (this.d) { this.d.p.classList.remove('drag'); this.put(this.d.p, this.d.sq); this.d = null; } this.desel(); }
  go(from, to) {
    const ms = this.tg.filter(m => m.to === to), p = this.pcs.get(from); this.desel(); this.put(p, to);
    if (ms.length === 1) { // erst die Figur zeichnen, dann rechnen
      const hit = this.pcs.get(to); if (hit) hit.style.opacity = 0;
      this.busy = true; return requestAnimationFrame(() => setTimeout(() => { this.busy = false; if (hit) hit.style.opacity = ''; this.onMove(ms[0]); }));
    }
    const [x, y] = this.xy(to), top = y === 0, v = el('veil'), b = el('promo'), o = top ? 'qnrb' : 'brnq';
    b.style.transform = `translate(${x * 100}%,${top ? 0 : 100}%)`;
    b.innerHTML = [...o].map(t => `<button data-t="${t}" aria-label="${{ q: 'Dame', n: 'Springer', r: 'Turm', b: 'Läufer' }[t]}">${pimg(ms[0].color + t.toUpperCase())}</button>`).join('');
    this.root.append(v, b); this.promoE = [v, b]; this.promoBack = [p, from]; let armed = false;
    v.onpointerdown = ev => { ev.stopPropagation(); this.closePromo(); };
    b.onpointerdown = ev => { ev.stopPropagation(); armed = true; };
    b.onclick = ev => { const t = ev.target.closest('button'); if (!t || !armed && ev.detail) return; this.promoBack = null; this.closePromo(); this.onMove(ms.find(m => m.promotion === t.dataset.t)); };
  }
  closePromo() { this.promoE?.forEach(x => x.remove()); this.promoE = null; if (this.promoBack) this.put(...this.promoBack); this.promoBack = null; }
}
