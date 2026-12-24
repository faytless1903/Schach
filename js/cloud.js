// Anmeldung und Speicher über Supabase, ohne Zusatzbibliothek. Ohne config.js-Werte läuft die App nur lokal.
import { SUPABASE_URL as URL_, SUPABASE_KEY as KEY, TABLE } from '../config.js';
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
const say = t => { const m = document.getElementById('cMsg'); if (m) m.textContent = t; };
const why = e => ({ offline: 'Keine Verbindung.', limit: 'Zu viele Versuche. Warte kurz.' })[e.code] || (/registered|already|exists/i.test(e.message) ? 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.' : /confirm/i.test(e.message) ? 'Bestätige zuerst den Link in deiner E-Mail.' : 'E-Mail oder Passwort stimmt nicht.');
function login(neu) {
  ui.modal(`<h2>${neu ? 'Konto erstellen' : 'Anmelden'}</h2><p class="note">Damit sind Partien, Rating und Übungen auf Handy und PC gleich.</p><form id="cForm" class="cform"><input id="cMail" type="email" autocomplete="username" placeholder="E-Mail" aria-label="E-Mail" required value="${esc(ses?.mail || '')}"><input id="cPw" type="password" autocomplete="${neu ? 'new' : 'current'}-password" placeholder="Passwort${neu ? ' (mindestens 8 Zeichen)' : ''}" aria-label="Passwort" minlength="${neu ? 8 : 1}" required><p id="cMsg" role="alert"></p><button class="btn go" type="submit">${neu ? 'Konto erstellen' : 'Anmelden'}</button></form><button class="btn" data-a="sw">${neu ? 'Ich habe schon ein Konto' : 'Neues Konto erstellen'}</button><button class="btn" data-a="x">Ohne Konto spielen</button>`, a => { if (a === 'sw') login(!neu); else try { localStorage.setItem('schach-skip', '1'); } catch {} });
  const f = document.getElementById('cForm'); f.onclick = e => e.stopPropagation();
  f.onsubmit = async e => {
    e.preventDefault(); const b = f.querySelector('button'), email = f.cMail.value.trim().toLowerCase(), password = f.cPw.value; b.disabled = true; say('');
    try { const d = await auth(neu ? 'signup?redirect_to=' + enc(location.origin + location.pathname) : 'token?grant_type=password', { email, password }); if (d.access_token) { keep(d); ui.onLogin(); } else { b.disabled = false; say('Wir haben dir eine E-Mail geschickt. Tippe auf den Link und melde dich dann hier an.'); } }
    catch (x) { b.disabled = false; say(why(x)); }
  };
}
export function init(o) {
  ui = o; if (!ON) return;
  const h = new URLSearchParams(location.hash.slice(1)); if (h.get('access_token')) { keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') }); history.replaceState(null, '', location.pathname); return ui.onLogin(); }
  let skip; try { skip = localStorage.getItem('schach-skip'); } catch {} if (!ses && !skip) login();
}
export const card = () => !ON ? '' : `<div class="card stack"><h2>Konto</h2>${ses ? `<div class="row"><p>Angemeldet<small>${esc(ses.mail)}</small></p><button class="btn" data-cloud="out">Abmelden</button></div>` : '<p class="note">Ohne Konto bleibt alles nur auf diesem Gerät.</p><button class="btn go" data-cloud="in">Anmelden</button>'}</div>`;
export function click(e) {
  const a = e.target.closest('[data-cloud]')?.dataset.cloud; if (!a) return false;
  if (a === 'in') login(); else ui.modal('<h2>Abmelden?</h2><p class="note">Deine Partien bleiben online gespeichert und werden von diesem Gerät entfernt.</p><button class="btn go" data-a="n">Angemeldet bleiben</button><button class="btn" data-a="y">Abmelden</button>', async x => { if (x !== 'y') return; try { await auth('logout?scope=local', {}, await token()); } catch {} store(null); try { Object.keys(localStorage).filter(k => k.startsWith('sgc.')).forEach(k => localStorage.removeItem(k)); } catch {} location.reload(); });
  return true;
}
