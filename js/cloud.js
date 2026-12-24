// Anmeldung und Speicher über Supabase, ohne Zusatzbibliothek. Ohne config.js-Werte läuft die App nur lokal.
import { SUPABASE_URL as URL_, SUPABASE_KEY as KEY, TABLE } from '../config.js';
import { setImg } from './board.js';
import { handOver, homeIn, calm, EASE, LOGO } from './intro.js';
const BASE = URL_.replace(/\/+$/, ''), ON = !!(BASE && KEY), SK = 'schach-session';
let ses = null, ui = {}, busy = null; try { ses = JSON.parse(localStorage.getItem(SK)); } catch {}
const store = s => { ses = s; try { s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); } catch {} };
const keep = d => store({ at: d.access_token, rt: d.refresh_token, exp: d.expires_at || Date.now() / 1000 + (d.expires_in || 3600), mail: d.user?.email || ses?.mail || '' });
const err = (code, msg) => Object.assign(new Error(msg || code), { code });
async function auth(path, body, bearer) {
  let r; try { r = await fetch(BASE + '/auth/v1/' + path, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) }, body: JSON.stringify(body || {}) }); } catch { throw err('offline'); }
  const d = await r.json().catch(() => ({})); if (!r.ok) throw err(r.status === 429 ? 'limit' : r.status >= 500 ? 'offline' : 'auth', d.msg || d.error_description || d.message); return d;
}
async function token(force) {
  if (!ses) throw err('auth'); if (!force && ses.exp > Date.now() / 1000 + 60) return ses.at;
  busy ||= auth('token?grant_type=refresh_token', { refresh_token: ses.rt }).then(keep, e => { if (e.code === 'auth') { store(null); ui.toast?.('Bitte neu anmelden, damit deine Partien gespeichert werden'); } throw e; }).finally(() => (busy = null));
  await busy; return ses.at;
}
async function rest(method, q, body, prefer) {
  for (let i = 0; i < 2; i++) {
    const t = await token(i > 0); let r;
    try { r = await fetch(`${BASE}/rest/v1/${TABLE}${q}`, { method, cache: 'no-store', headers: { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, body: body && JSON.stringify(body) }); } catch { throw err('offline'); }
    if (r.status === 401 && !i) continue; if (!r.ok) throw err('db', (await r.text()).slice(0, 200)); const s = await r.text(); return s ? JSON.parse(s) : null;
  }
}
const enc = encodeURIComponent;
export async function collection() {
  if (!ON || !ses) return null;
  return {
    get: async () => { const docs = []; for (let o = 0; ; o += 500) { const rows = await rest('GET', `?select=id,data&order=id&limit=500&offset=${o}`); docs.push(...rows.map(r => ({ id: r.id, data: () => r.data }))); if (rows.length < 500) return { docs }; } },
    doc: id => ({ set: v => rest('POST', '?on_conflict=user_id,id', [{ id, data: v, updated_at: new Date().toISOString() }], 'resolution=merge-duplicates,return=minimal'), delete: () => rest('DELETE', '?id=eq.' + enc(id), null, 'return=minimal') }),
  };
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const why = (e, neu) => ({ offline: 'Keine Verbindung. Prüfe dein Internet und versuch es noch einmal.', limit: 'Zu viele Versuche. Warte kurz.' })[e.code] || (/registered|already|exists/i.test(e.message) ? 'Für diese E-Mail gibt es schon ein Konto. Melde dich damit an.' : /confirm/i.test(e.message) ? 'Bestätige zuerst den Link in deiner E-Mail.' : neu ? (/password/i.test(e.message) ? 'Dieses Passwort ist zu einfach. Nimm ein anderes.' : 'Das hat nicht geklappt. Prüfe deine E-Mail-Adresse.') : 'E-Mail oder Passwort stimmt nicht.');

/* ---------- Anmeldebildschirm ---------- */
const root = document.documentElement, OWNER = 'schach-owner', ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const EYE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/><path class="cut" d="M4 4l16 16"/></svg>';
const TXT = [{ h: 'Anmelden', q: 'Noch kein Konto?', sw: 'Konto erstellen', s: 'Gleiche Anmeldung wie bei Gym Arc.' }, { h: 'Konto erstellen', q: 'Schon ein Konto?', sw: 'Anmelden', s: 'Das Passwort braucht mindestens 8 Zeichen.' }];
// Links am PC: echte Stellung nach 1. e4 e5 2. Sf3, so wie die App sie zeigt
function demo() {
  const I = setImg(document.body.dataset.set || 'arc'), at = (f, r, h) => `<div style="transform:translate(${f * 100}%,${r * 100}%)">${h}</div>`; let sq = '', pc = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) sq += `M${x} ${y}h1v1h-1z`;
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R'.split('/').forEach((row, r) => { let f = 0; for (const c of row) if (+c) f += +c; else { pc += at(f, r, `<img src="${I[(c < 'a' ? 'w' : 'b') + c.toUpperCase()]}" alt="">`); f++; } });
  return `<div class="au-demo" aria-hidden="true"><div class="au-board"><svg viewBox="0 0 8 8" shape-rendering="crispEdges"><path d="${sq}"/></svg>${at(6, 7, '<u></u>')}${at(5, 5, '<u></u>')}${pc}${at(5, 5, '<b>✓</b>')}</div><div class="au-say"><p>Springer f3 greift den Bauern auf e5 an.</p></div></div>`;
}
let el = null, neu = false, last = null;
const $ = q => el.querySelector(q), okMail = v => /^\S+@\S+\.\S+$/.test(v);
function msg(t, bad) { // Meldung unter dem Formular, bad: betroffenes Feld
  $('#cMsg').textContent = t || ''; el.querySelectorAll('.au-f').forEach(f => { const on = !!t && (bad === 'both' || f.contains($(bad || '#none'))); f.classList.toggle('bad', on); f.querySelector('input').setAttribute('aria-invalid', on); });
  if (t && bad) { $(bad === 'both' ? '#cPw' : bad).focus({ preventScroll: true }); if (!calm()) $('.au-fs').animate({ transform: [0, -9, 8, -6, 4, -2, 0].map(x => `translateX(${x}px)`) }, { duration: 380, easing: 'ease-out' }); }
}
function mode(n) {
  neu = n; const t = TXT[+n], set = () => { $('#auH').textContent = t.h; $('.au-go span').textContent = t.h; $('.au-sw span').textContent = t.q; $('.au-sw b').textContent = t.sw; $('.au-gym').textContent = t.s; };
  $('#cPw').autocomplete = n ? 'new-password' : 'current-password'; msg('');
  if (calm() || !el.classList.contains('up')) return set();
  const a = [$('.au-head'), $('.au-go span'), $('.au-sw'), $('.au-gym')]; a.forEach(x => x.animate({ opacity: [1, 0] }, { duration: 110, fill: 'forwards' }));
  setTimeout(() => { if (!el) return; set(); a.forEach((x, i) => { x.getAnimations().forEach(y => y.cancel()); x.animate(i ? { opacity: [0, 1] } : { opacity: [0, 1], transform: [`translateX(${n ? 14 : -14}px)`, 'none'] }, { duration: 220, easing: 'ease-out' }); }); }, 110);
}
const tall = {}; // größte Höhe je Breite: So fällt die Tastatur auch auf, wenn sie das ganze Fenster schrumpft (Android)
function fit() { const v = visualViewport; if (!el || !v) return; const w = innerWidth; tall[w] = Math.max(tall[w] || 0, innerHeight); el.style.setProperty('--h', v.height + 'px'); el.style.setProperty('--y', v.offsetTop + 'px'); el.classList.toggle('kb', v.height < 560 && tall[w] - v.height > 120); }
export function login({ cover = false } = {}) { // cover: aus dem Profil geöffnet, lässt sich schließen
  if (el) return; last = document.activeElement; const t = TXT[0];
  el = document.createElement('div'); el.id = 'auth'; el.className = cover ? 'cover' : ''; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'auH');
  el.innerHTML = `<div class="au-in">${demo()}<div class="au-pane">${cover ? '<button class="au-x" type="button" aria-label="Schließen"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' : ''}<div class="au-col"><div class="au-brand"><div class="au-logo">${LOGO}</div><strong>Chess Arc</strong></div>
  <div class="au-main"><div class="au-head"><h1 id="auH">${t.h}</h1><p>Damit Partien, Rating und Übungen auf Handy und PC gleich sind.</p></div>
  <form id="cForm" novalidate><div class="au-fs"><label class="au-f"><span>E-Mail</span><input id="cMail" name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next" value="${esc(ses?.mail || ls(OWNER) || '')}"></label>
  <div class="au-f"><label for="cPw">Passwort</label><input id="cPw" name="password" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><button class="au-eye" type="button" aria-label="Passwort anzeigen" aria-pressed="false">${EYE}</button></div></div>
  <p id="cMsg" role="alert"></p><p class="au-gym">${t.s}</p><button class="btn go big au-go" type="submit"><span>${t.h}</span></button></form>
  <button class="au-sw" type="button"><span>${t.q}</span> <b>${t.sw}</b></button></div>${cover ? '' : '<button class="au-skip" type="button">Ohne Konto spielen</button>'}</div></div></div>`;
  document.body.append(el); neu = false; fit(); visualViewport?.addEventListener('resize', fit); visualViewport?.addEventListener('scroll', fit);
  const app = document.getElementById('app'), done = () => { if (!el) return; root.classList.add('auth-on'); el.classList.add('up'); }; app.inert = true;
  if (cover && !calm()) { let i = false; const f = () => { if (!i) { i = true; done(); } }; el.addEventListener('animationend', e => e.target === el && f()); setTimeout(f, 700); } else done();
  if (matchMedia('(hover:hover) and (min-width:900px)').matches) setTimeout(() => el && $($('#cMail').value ? '#cPw' : '#cMail').focus({ preventScroll: true }), cover ? 450 : 1500);
  $('.au-sw').onclick = () => mode(!neu); $('.au-x')?.addEventListener('click', () => close()); $('.au-skip')?.addEventListener('click', () => { ls('schach-skip', '1'); close(true); });
  el.onkeydown = e => {
    if (e.key === 'Escape' && cover) { e.stopPropagation(); close(); }
    if (e.key === 'Enter' && e.target.id === 'cMail' && !$('#cPw').value) { e.preventDefault(); $('#cPw').focus(); }
  };
  $('.au-eye').onclick = e => { const b = e.currentTarget, i = $('#cPw'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Passwort verbergen' : 'Passwort anzeigen'); i.focus({ preventScroll: true }); };
  $('.au-eye').onpointerdown = e => e.preventDefault(); // Tastatur bleibt offen
  el.addEventListener('input', () => $('#cMsg').textContent && msg(''));
  $('#cForm').onsubmit = async e => {
    e.preventDefault(); if (el.classList.contains('busy')) return; const email = $('#cMail').value.trim().toLowerCase(), password = $('#cPw').value, n = neu, me = el;
    if (!okMail(email)) return msg(email ? 'Diese E-Mail-Adresse ist nicht vollständig.' : 'Gib deine E-Mail-Adresse ein.', '#cMail');
    if (!password) return msg('Gib dein Passwort ein.', '#cPw'); if (n && password.length < 8) return msg('Das Passwort braucht mindestens 8 Zeichen.', '#cPw');
    msg(''); load(true);
    try {
      const d = await auth(n ? 'signup?redirect_to=' + enc(location.origin + location.pathname) : 'token?grant_type=password', { email, password }); if (el !== me) return;
      if (d.access_token) return await enter(d, email);
      if ((d.identities || d.user?.identities)?.length === 0) throw err('auth', 'already registered'); // Supabase verrät es nur so
      load(false); sent(email);
    } catch (x) { if (el !== me) return; load(false); const off = x.code === 'offline' || x.code === 'limit'; msg(why(x, n), off ? null : n ? '#cMail' : 'both'); if (!off && !n) $('#cPw').select(); }
  };
}
const load = on => { el.classList.toggle('busy', on); $('.au-go').setAttribute('aria-busy', on); el.querySelectorAll('input,.au-sw,.au-skip,.au-x').forEach(x => (x.disabled = on)); };
async function enter(d, email) { // angemeldet: erst die Daten holen, dann in die App
  const other = ls(OWNER) && ls(OWNER) !== email; keep(d); ls(OWNER, email); document.activeElement?.blur();
  if (other) { wipe(); await fade(); return location.reload(); } // Reste eines anderen Kontos nie mischen
  await Promise.race([Promise.resolve(ui.onLogin()).then(() => ui.refresh?.()), new Promise(r => setTimeout(r, 4000))]); ui.refresh?.(); close(true);
}
function sent(email) {
  el.classList.add('sent'); const m = $('.au-main'); m.innerHTML = `<div class="au-sent"><span class="au-mail"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.500l8 6 8-6"/></svg></span><h1 id="auH" tabindex="-1">E-Mail bestätigen</h1><p>Wir haben einen Link an <b>${esc(email)}</b> geschickt. Tippe darauf und melde dich dann hier an.</p><button class="btn go big" type="button">Zur Anmeldung</button><p class="au-gym">Nichts angekommen? Schau im Spam-Ordner nach.</p></div>`;
  if (!calm()) m.animate({ opacity: [0, 1], transform: ['translateX(24px)', 'none'] }, { duration: 320, easing: EASE }); $('#auH').focus({ preventScroll: true });
  $('.au-sent .btn').onclick = () => { const cover = el.classList.contains('cover'); drop(); login({ cover }); el.classList.add('still'); $('#cMail').value = email; };
}
function drop() { visualViewport?.removeEventListener('resize', fit); visualViewport?.removeEventListener('scroll', fit); el.remove(); el = null; root.classList.remove('auth-on'); document.getElementById('app').inert = false; }
function close(into) { // into: der Startbildschirm kommt weich nach vorn, sonst gleitet der Bildschirm nach unten
  if (!el || el.classList.contains('out')) return; const me = el, cover = me.classList.contains('cover'); document.activeElement?.blur(); root.classList.remove('auth-on'); me.classList.add('out');
  const end = () => { if (el !== me) return; drop(); last?.isConnected && last.focus?.({ preventScroll: true }); }; if (calm()) return end(); if (!cover) setTimeout(homeIn, 90);
  if (cover) return void me.animate({ transform: ['none', 'translateY(100%)'] }, { duration: 340, easing: EASE, fill: 'forwards' }).finished.then(end, end);
  // Text blendet zuerst aus, das Symbol fliegt zum Coach (wie beim Start)
  const logo = me.querySelector('.au-logo .sp-t'), face = document.querySelector('.hmark') || document.body, a = logo.getBoundingClientRect(), b = face.getBoundingClientRect(), fly = into && a.width && b.width, o = { duration: 130, fill: 'forwards', easing: 'ease-out' };
  me.querySelectorAll('.au-demo,.au-main,.au-skip,.au-brand strong' + (fly ? '' : ',.au-logo')).forEach(x => x.animate({ opacity: [1, 0] }, o));
  me.animate({ backgroundColor: ['#000000', 'transparent'] }, { ...o, delay: 90, duration: 260 });
  if (!fly) return void setTimeout(end, 350);
  face.style.opacity = 0;
  logo.animate({ transform: ['none', `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`] }, { duration: 480, easing: EASE, fill: 'forwards' });
  setTimeout(() => { face.style.opacity = ''; me.animate({ opacity: [1, 0] }, { ...o, duration: 120 }); setTimeout(end, 120); }, 480);
}
const wipe = () => { try { Object.keys(localStorage).filter(k => k.startsWith('sgc.')).forEach(k => localStorage.removeItem(k)); } catch {} };
const fade = () => { const d = document.createElement('div'); d.className = 'au-fade'; document.body.append(d); return calm() ? null : d.animate({ opacity: [0, 1] }, { duration: 240, easing: 'ease-out' }).finished; };
export function init(o) {
  ui = o; const home = () => handOver(document.querySelector('.hmark'), { home: true }); if (!ON) return void home();
  const h = new URLSearchParams(location.hash.slice(1)); if (h.get('access_token')) { keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') }); history.replaceState(null, '', location.pathname);
    try { ses.mail = JSON.parse(atob(ses.at.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; store(ses); } catch {} if (ls(OWNER) && ses.mail && ls(OWNER) !== ses.mail) { wipe(); ls(OWNER, ses.mail); return location.reload(); } }
  if (ses?.mail) ls(OWNER, ses.mail);
  if (ses || ls('schach-skip')) return void home(); login(); handOver($('.au-logo'), { enter: 'auth-in' });
}
export const card = () => !ON ? '' : `<div class="card stack"><h2>Konto</h2>${ses ? `<div class="row"><p>Angemeldet<small>${esc(ses.mail)}</small></p><button class="btn" data-cloud="out">Abmelden</button></div>` : '<p class="note">Ohne Konto bleibt alles nur auf diesem Gerät.</p><button class="btn go" data-cloud="in">Anmelden</button>'}</div>`;
export function click(e) {
  const a = e.target.closest('[data-cloud]')?.dataset.cloud; if (!a) return false;
  if (a === 'in') login({ cover: true }); else ui.modal('<h2>Abmelden?</h2><p class="note">Deine Partien bleiben online gespeichert und werden von diesem Gerät entfernt.</p><button class="btn go" data-a="y">Abmelden</button><button class="btn" data-a="n">Angemeldet bleiben</button>', async x => { if (x !== 'y') return; ui.toast('Sichere deine Partien'); if (!(await ui.secure()) && !(await new Promise(r => ui.modal('<h2>Noch nicht alles gesichert</h2><p class="note">Gerade fehlt die Verbindung. Wenn du dich jetzt abmeldest, können Partien von diesem Gerät verloren gehen.</p><button class="btn go" data-a="n">Angemeldet bleiben</button><button class="btn" data-a="y">Trotzdem abmelden</button>', a => r(a === 'y'))))) return; try { await auth('logout?scope=local', {}, await token()); } catch {} store(null); wipe(); for (const k of ['schach-skip', OWNER]) try { localStorage.removeItem(k); } catch {} await fade(); location.reload(); });
  return true;
}
