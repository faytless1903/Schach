// Übergabe der Startanimation (Markup und CSS stehen in index.html): Das Symbol wandert an seinen Platz in der App.
// target: Element, auf dem das Symbol landen soll. clay: Symbol wird dabei zum Coach-Gesicht.
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, root = document.documentElement;
const EASE = 'cubic-bezier(.32,.72,0,1)', wait = ms => new Promise(r => setTimeout(r, ms));
export const LOGO = `<div class="sp-t">${document.querySelector('#splash .sp-x')?.outerHTML || ''}</div>`;
let ran = false;
export async function handOver(target, { clay = false, enter = 'home-in' } = {}) {
  const sp = document.getElementById('splash'); if (ran || !sp) return; ran = true;
  const show = () => { if (calm()) return; root.classList.add(enter); setTimeout(() => root.classList.remove(enter), 900); };
  if (getComputedStyle(sp).visibility === 'hidden') return sp.remove(); // Seite kam sehr spät, Animation ist schon weg
  sp.style.animation = 'none';
  const tile = sp.querySelector('.sp-t'), runs = sp.getAnimations({ subtree: true });
  if (!calm()) await Promise.race([Promise.all(runs.map(a => a.finished.catch(() => {}))), wait(1300)]);
  if (calm()) { await sp.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' }).finished; return sp.remove(); }
  target.style.opacity = 0; show(); // erst jetzt messen, die Schrift kann inzwischen da sein
  const a = tile.getBoundingClientRect(), b = target.getBoundingClientRect(), k = b.width / a.width, ms = 480;
  sp.querySelector('.sp-g').animate({ opacity: [1, 0] }, { duration: clay ? 260 : 1, fill: 'forwards', easing: 'ease-out' });
  if (clay) tile.style.setProperty('--to', 1);
  await Promise.race([tile.animate({ transform: ['none', `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${k})`] }, { duration: ms, easing: EASE, fill: 'forwards' }).finished, wait(ms + 400)]);
  target.style.opacity = '';
  if (clay) await sp.animate({ opacity: [1, 0] }, { duration: 120, fill: 'forwards' }).finished;
  sp.remove();
}
// Inhalt der App weich einblenden (nach dem Anmelden)
export function homeIn() { if (calm()) return; root.classList.remove('home-in'); void root.offsetWidth; root.classList.add('home-in'); setTimeout(() => root.classList.remove('home-in'), 900); }
export { calm, EASE };

// Startbild von iOS in der Grundfarbe, damit vor der Animation nichts Weißes aufblitzt
try {
  const d = devicePixelRatio || 1, c = document.createElement('canvas'); c.width = screen.width * d; c.height = screen.height * d;
  if (/iPhone|iPad/.test(navigator.userAgent)) {
    const g = c.getContext('2d'); g.fillStyle = '#1f1e1c'; g.fillRect(0, 0, c.width, c.height);
    const l = document.createElement('link'); l.rel = 'apple-touch-startup-image'; l.media = `(device-width:${screen.width}px) and (device-height:${screen.height}px) and (-webkit-device-pixel-ratio:${d}) and (orientation:portrait)`; l.href = c.toDataURL(); document.head.append(l);
  }
} catch {}
