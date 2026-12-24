// Handy-Gefühl: Seitenwechsel, Blätter nach unten wegziehen, Partie öffnet sich weich
import { calm, EASE } from './intro.js';
const $ = i => document.getElementById(i), small = matchMedia('(max-width:899px)');
document.addEventListener('touchstart', () => {}, { passive: true }); // :active in Safari

/* Seitenwechsel: neue Seite schiebt sich leicht aus ihrer Richtung herein */
const tabs = [...$('nav').querySelectorAll('[data-p]')], now = () => tabs.findIndex(b => b.classList.contains('on')); let at = now();
const slide = dx => { if (calm()) return; const e = $('page').hidden ? $('stage') : $('page'); e.animate({ opacity: [0, 1], transform: [small.matches ? `translateX(${dx}px)` : 'translateY(8px)', 'none'] }, { duration: 260, easing: EASE }); };
document.addEventListener('click', e => { const b = e.target.closest('#nav [data-p]'); if (!b) return; const n = now(); if (n !== at) slide(n > at ? 22 : -22); at = n; });

/* Partie, Analyse oder Aufgabe beginnt oder endet */
let game = document.body.classList.contains('ingame');
new MutationObserver(() => { const g = document.body.classList.contains('ingame'); if (g === game) return; game = g; at = now(); if (small.matches && !calm()) $('stage').animate({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' }); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* Zugliste gleitet auch wieder hinaus */
const side = $('side'); let open = false;
new MutationObserver(() => { const o = side.classList.contains('open'); if (o === open) return; open = o; if (o) side.classList.remove('closing'); else if (small.matches && game && !calm()) { side.classList.add('closing'); setTimeout(() => side.classList.remove('closing'), 240); } }).observe(side, { attributes: true, attributeFilter: ['class'] });

/* Blätter am Griff oder Inhalt nach unten ziehen */
let d = null;
document.addEventListener('touchstart', e => {
  d = null; if (!small.matches || e.touches.length > 1 || e.target.closest('input,textarea,.graph')) return;
  const el = e.target.closest('.dlg') || e.target.closest('.ingame .side.open'); if (!el) return;
  for (let x = e.target; x && x !== el.parentNode; x = x.parentElement) if (x.scrollTop > 0) return;
  d = { el, x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), dy: 0, on: false };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!d) return; const p = e.touches[0], dy = p.clientY - d.y;
  if (!d.on) { if (dy < -6 || Math.abs(p.clientX - d.x) > 12) return (d = null); if (dy < 8) return; d.on = true; d.y = p.clientY; d.t = performance.now(); d.el.style.transition = d.el.style.animation = 'none'; }
  if (e.cancelable) e.preventDefault(); d.dy = Math.max(0, p.clientY - d.y); d.el.style.translate = `0 ${d.dy}px`;
}, { passive: false });
const drop = () => {
  if (!d?.on) return (d = null); const { el, dy } = d, go = dy > 110 || dy > 30 && dy / (performance.now() - d.t) > .5; d = null; void el.offsetHeight;
  if (el === side) { if (calm()) { el.style.cssText = ''; if (go) el.querySelector('[data-t=x]')?.click(); return; }
    el.animate({ translate: [`0 ${dy}px`, go ? '0 100%' : '0 0'] }, { duration: 240, easing: EASE, fill: 'forwards' }).finished.then(a => { if (go) { el.style.animation = 'none'; el.querySelector('[data-t=x]')?.click(); } setTimeout(() => { a.cancel(); el.style.cssText = ''; }, go ? 260 : 0); }); return; }
  el.style.transition = ''; void el.offsetHeight; el.style.translate = ''; if (go) $('modal').click();
};
document.addEventListener('touchend', drop); document.addEventListener('touchcancel', drop);

/* Hintergrund hinter einem Blatt nicht scrollen. Bewusst ohne overflow:hidden auf der Seite: iOS macht die
   installierte App dann um die Statusleiste kürzer und schneidet Blätter unten ab. */
document.addEventListener('touchmove', e => {
  if ($('modal').hidden || !e.cancelable || e.touches.length > 1 || e.target.closest?.('textarea')) return; const s = e.target.closest?.('.dlg');
  if (!s || s.scrollHeight <= s.clientHeight + 1) e.preventDefault();
}, { passive: false });

/* Kein Zoomen: Safari beachtet die Angabe im Kopf der Seite nicht überall */
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false }); // Trackpad und Strg+Mausrad
