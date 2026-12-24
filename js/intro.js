// Übergabe der Startanimation (Markup und CSS stehen in index.html): Das Symbol wandert an seinen Platz in der App.
// target: Element, auf dem das Symbol landen soll. home: Ziel liegt auf dem Startbildschirm, der dabei aufblendet.
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, root = document.documentElement;
const EASE = 'cubic-bezier(.32,.72,0,1)', wait = ms => new Promise(r => setTimeout(r, ms));
export const LOGO = `<div class="sp-t">${document.querySelector('#splash .sp-x')?.outerHTML || ''}</div>`;
let ran = false, settle; const frame = () => new Promise(r => requestAnimationFrame(r));
// Erfüllt, sobald der Start vorbei ist. Schweres (Engine, Abgleich) wartet darauf, damit nichts ruckelt.
export const settled = Promise.race([new Promise(r => (settle = r)), wait(5000)]);
export async function handOver(target, o = {}) { try { await fly(target, o); } finally { setTimeout(settle, 450); } }
async function fly(target, { home = false, enter = 'home-in' }) {
  const sp = document.getElementById('splash'); if (ran || !sp) return; ran = true;
  if (getComputedStyle(sp).visibility === 'hidden') return sp.remove(); // Seite kam sehr spät, Animation ist schon weg
  sp.style.animation = 'none'; const tile = sp.querySelector('.sp-t');
  if (calm()) { await sp.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' }).finished; return sp.remove(); }
  const t0 = await Promise.race([window.spGo, wait(3000)]) || 0; target.style.opacity = 0;
  await Promise.race([document.fonts?.ready, wait(250)]); await wait(Math.max(0, t0 + 780 - performance.now()));
  // Ziel vorab ausmessen und einen Moment Luft lassen, dann bewegt sich nur noch das fertige Symbol
  const w = tile.offsetWidth, x = innerWidth / 2, y = innerHeight / 2, b = target.getBoundingClientRect(); await frame(); await frame(); await wait(Math.max(0, t0 + 890 - performance.now()));
  const go = tile.animate({ transform: ['translate3d(0,0,0) scale(1)', `translate3d(${b.left + b.width / 2 - x}px,${b.top + b.height / 2 - y}px,0) scale(${b.width / w})`] }, { duration: 560, easing: 'cubic-bezier(.5,0,.1,1)', fill: 'forwards' });
  await Promise.race([go.ready, wait(200)]); await wait(130); // Inhalt erst einblenden, wenn das Symbol schon fliegt
  root.classList.add(enter); setTimeout(() => root.classList.remove(enter), 1000);
  sp.querySelector('.sp-g').animate({ opacity: [1, 0] }, { duration: home ? 260 : 1, fill: 'forwards', easing: 'ease-out' });
  await Promise.race([go.finished, wait(900)]); target.style.opacity = '';
  if (home) await sp.animate({ opacity: [1, 0] }, { duration: 120, fill: 'forwards' }).finished;
  sp.remove();
}
// Inhalt der App weich einblenden (nach dem Anmelden)
export function homeIn() { if (calm()) return; root.classList.remove('home-in'); void root.offsetWidth; root.classList.add('home-in'); setTimeout(() => root.classList.remove('home-in'), 900); }
export { calm, EASE };

// Startbild von iOS in der Grundfarbe, damit vor der Animation nichts Weißes aufblitzt
try {
  const d = devicePixelRatio || 1, c = document.createElement('canvas'); c.width = screen.width * d; c.height = screen.height * d;
  if (/iPhone|iPad/.test(navigator.userAgent)) {
    const g = c.getContext('2d'); g.fillStyle = '#000000'; g.fillRect(0, 0, c.width, c.height);
    const l = document.createElement('link'); l.rel = 'apple-touch-startup-image'; l.media = `(device-width:${screen.width}px) and (device-height:${screen.height}px) and (-webkit-device-pixel-ratio:${d}) and (orientation:portrait)`; l.href = c.toDataURL(); document.head.append(l);
  }
} catch {}
