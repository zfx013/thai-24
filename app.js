'use strict';
/* Thaï 24 — application d'entraînement quotidien. Aucune dépendance. */

const PROG_DAYS = 24;          // un niveau par jour en rythme intensif, à son rythme sinon
const KEY = 'thai24.v1';
const TEST_DAYS = [1, 8, 16, 24];
const NEW_BATCH = 5;          // nouveaux éléments présentés avant un mini-test
const TONE_Q = 20, LISTEN_Q = 15;

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ʉ/g, 'u').replace(/ɯ/g, 'u').replace(/ə/g, 'e').replace(/ɤ/g, 'e').replace(/ɛ/g, 'e').replace(/ɔ/g, 'o').replace(/[-’']/g, ' ').replace(/\s+/g, ' ').trim();
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* pictogrammes (dessinés dans index.html), illustrations, romanisation colorée selon le ton */
const ICO = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const pic = (n, cls = '') => `<img class="${cls}" src="img/${n}.webp" alt="" decoding="async">`;
const THEME = 'thai24.theme';
const setTheme = () => { const t = localStorage.getItem(THEME) === 'clair' ? 'clair' : 'sombre'; document.documentElement.dataset.theme = t; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'clair' ? '#f7f7f5' : '#0f1217'; return t; };
setTheme();
const lico = n => 'n' + String(n).padStart(2, '0'), eico = n => 'e' + String(n).padStart(2, '0');   // couverture et emblème d'un niveau
const tcls = x => { const n = x.normalize('NFD'); return n.includes('\u0302') ? 'f' : n.includes('\u030c') ? 'r' : n.includes('\u0300') ? 'l' : n.includes('\u0301') ? 'h' : 'm'; };
const LEGEND = `<div class="legend"><span class="t-m">moyen</span><span class="t-l">bas</span><span class="t-f">descendant</span><span class="t-h">haut</span><span class="t-r">montant</span></div>`;
const rz = ro => String(ro ?? '').split(/([\s\-,?!.…/()«»]+)/).map((x, i) => i % 2 ? esc(x) : x ? `<span class="t-${tcls(x)}">${esc(x)}</span>` : '').join('');

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const dstr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dnum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const today = () => dstr();
const tnum = () => dnum(today());
/* Niveau du jour. Rythme intensif (S.cal) : un niveau par jour de calendrier depuis S.start.
   À son rythme : le niveau suivant s'ouvre le lendemain du jour où tous les mots du niveau en cours sont appris. */
function dayN() {
  if (S.cal || !S.start) return Math.max(1, Math.min(PROG_DAYS, tnum() - dnum(S.start || today()) + 1));
  const c = S.cur = S.cur || { n: 1, d: today() };
  if (c.n < PROG_DAYS && D.items.length && D.items.filter(i => i.day === c.n).every(i => S.srs[i.id])) {
    if (!c.f || c.f < today()) { if (!c.f) c.f = today(); else S.cur = { n: c.n + 1, d: today() }; localStorage.setItem(KEY, JSON.stringify(S)); }
  }
  return S.cur.n;
}
const daysLeft = () => S.depart ? dnum(S.depart) - tnum() : null;

/* ---------- état ---------- */
let S;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
/* Rend sûr un état venu d'ailleurs (ancienne version, autre appareil, code collé) : types forcés, puis mise à niveau. */
function upgrade(s) {
  if (!isObj(s) || !isObj(s.srs)) return null;
  const num = (x, d = 0) => Number.isFinite(+x) ? +x : d, obj = x => isObj(x) ? x : {};
  for (const [id, c] of Object.entries(s.srs)) { if (!isObj(c)) { delete s.srs[id]; continue; } for (const k of ['step', 'ivl', 'due', 'last', 'lapses']) if (k in c) c[k] = num(c[k]); }
  s.log = obj(s.log); for (const [d, l] of Object.entries(s.log)) { if (!isDate(d) || !isObj(l)) { delete s.log[d]; continue; } for (const k of ['n', 'miss', 'xp']) if (k in l) l[k] = num(l[k]); }
  const t = obj(s.tones); s.tones = { ok: num(t.ok), n: num(t.n), miss: Object.fromEntries(Object.entries(obj(t.miss)).map(([k, v]) => [k, num(v)])) };
  s.done = obj(s.done); s.hymne = obj(s.hymne); s.seen = obj(s.seen); s.badges = obj(s.badges); s.updated = num(s.updated);
  if (s.xp != null) s.xp = Math.max(0, Math.round(num(s.xp)));
  s.plan = isObj(s.plan) ? Object.fromEntries(['matin', 'midi', 'soir'].map(k => [k, String(s.plan[k] || '').slice(0, 120)])) : undefined;
  s.start = isDate(s.start) ? s.start : undefined; s.depart = isDate(s.depart) ? s.depart : null;
  s.genre = s.genre === 'f' ? 'f' : s.genre === 'm' ? 'm' : undefined; s.cal = !!s.cal; s.hymneOn = !!s.hymneOn; s.mute = !!s.mute; s.hymneFrom = Math.max(1, Math.round(num(s.hymneFrom, 1)));
  s.cur = isObj(s.cur) ? { n: Math.max(1, Math.min(PROG_DAYS, Math.round(num(s.cur.n, 1)))), d: isDate(s.cur.d) ? s.cur.d : dstr(), f: isDate(s.cur.f) ? s.cur.f : undefined } : undefined;
  s.lv = Object.fromEntries(Object.entries(obj(s.lv)).filter(([k, v]) => +k >= 1 && +k <= PROG_DAYS && isObj(v)).map(([k, v]) => [k, Object.fromEntries(Object.keys(v).filter(x => /^[a-z]{2,8}$/.test(x)).map(x => [x, 1]))]));
  // progression d'avant la version publique : programme daté du 23 décembre 2026, voix d'homme, hymne au programme
  if (!s.start && (s.plan || Object.keys(s.srs).length)) {
    s.start = '2026-12-23'; s.depart = '2027-01-15'; s.cal = true; s.genre = 'm'; s.hymneOn = true; s.plan = s.plan || {}; s.old = 1;
    for (const [d, l] of Object.entries(s.log)) { const n = dnum(d) - dnum(s.start) + 1; if (n >= 1 && n <= PROG_DAYS) for (const k of ['ecoute', 'tons', 'hymne', 'test']) if (l[k]) (s.lv[n] = s.lv[n] || {})[k] = 1; }
  }
  return s;
}
function load() {
  try { const s = upgrade(JSON.parse(localStorage.getItem(KEY))); if (s) return s; } catch (e) { }
  return { srs: {}, log: {}, tones: { ok: 0, n: 0, miss: {} }, updated: 0 };
}
S = load();
function save() { S.updated = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); schedulePush(); }
const logDay = (d = today()) => (S.log[d] = S.log[d] || {});
const LV = n => (S.lv || {})[n] || {};   // étapes faites dans chaque niveau
/* un exercice lancé depuis la page d'un niveau compte pour ce niveau ; sinon pour le niveau du jour */
function markTask(t) { const n = fromDay || dayN(); S.lv = S.lv || {}; (S.lv[n] = S.lv[n] || {})[t] = 1; if (n === dayN()) logDay()[t] = true; save(); }
var fromDay = 0;   // niveau du parcours d'où l'on a ouvert l'exercice
const DONE = () => (S.done = S.done || {});
const isDone = (k, id) => !!DONE()[k + ':' + id];
function setDone(k, id) { DONE()[k + ':' + id] = 1; save(); }
/* les anciennes coches « du jour » deviennent des étapes terminées du niveau correspondant */
function migrate() { if (!S.old) return; delete S.old; for (const [d, l] of Object.entries(S.log)) { const m = D.meta.days.find(x => x.n === dnum(d) - dnum(S.start) + 1); if (!m) continue; if (l.dial && m.dialogue) DONE()['dial:' + m.dialogue] = 1; if (l.cult && m.culture) DONE()['cult:' + m.culture] = 1; } }
const workedDays = () => Object.values(S.log).filter(l => l.n || l.xp).length;

/* ---------- compte et sauvegarde en ligne ----------
   Volontairement basique : identifiant + mot de passe donnent une clé (empreinte SHA-256), et la progression
   est rangée sous cette clé dans textdb.online, un service gratuit de stockage de texte. Aucune donnée
   personnelle n'y est envoyée, seulement l'état des révisions. La copie locale reste la référence. */
const STORE = 'https://textdb.online', AKEY = 'thai24.compte';
let A = null; try { A = JSON.parse(localStorage.getItem(AKEY)); } catch (e) { }
let syncState = '', pushTimer = null;
const setAuth = a => { A = a; a ? localStorage.setItem(AKEY, JSON.stringify(a)) : localStorage.removeItem(AKEY); };
async function accountKey(user, pass) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('thai24|' + user.trim().toLowerCase() + '|' + pass));
  return 't24' + [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 44);
}
async function cloudGet(key) {
  const r = await fetch(`${STORE}/${key}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Sauvegarde : erreur ' + r.status);
  const t = (await r.text()).trim(); if (!t) return null;
  try { const d = JSON.parse(t); return d && d.srs ? d : null; } catch (e) { return null; }
}
async function cloudAlive() {
  try {
    const k = 't24ping' + Math.random().toString(36).slice(2, 12), v = String(Date.now());
    await fetch(STORE + '/update', { method: 'POST', body: new URLSearchParams({ key: k, value: v }) });
    return (await (await fetch(`${STORE}/${k}?t=${v}`, { cache: 'no-store' })).text()).trim() === v;
  } catch (e) { return false; }
}
async function cloudPut(key, data) {
  const r = await fetch(STORE + '/update', { method: 'POST', body: new URLSearchParams({ key, value: JSON.stringify(data) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status !== 1) throw new Error('Sauvegarde refusée');
}
/* fusion de deux progressions : pour chaque carte, la révision la plus récente gagne */
function merge(a, b) {
  const newer = (a.updated || 0) >= (b.updated || 0) ? a : b, o = { srs: {}, log: {}, tones: (a.tones.n || 0) >= (b.tones.n || 0) ? a.tones : b.tones, plan: newer.plan || a.plan || b.plan, start: newer.start || a.start || b.start, depart: newer.depart, cal: newer.cal, old: a.old || b.old, hymneFrom: newer.hymneFrom, genre: newer.genre || a.genre || b.genre, hymneOn: newer.hymneOn, cur: !a.cur ? b.cur : !b.cur ? a.cur : a.cur.n >= b.cur.n ? a.cur : b.cur, lv: Object.fromEntries([...new Set([...Object.keys(a.lv || {}), ...Object.keys(b.lv || {})])].map(k => [k, { ...(b.lv || {})[k], ...(a.lv || {})[k] }])), hymne: {}, done: { ...(b.done || {}), ...(a.done || {}) }, xp: Math.max(a.xp || 0, b.xp || 0), mute: newer.mute, badges: { ...(b.badges || {}), ...(a.badges || {}) }, seen: Object.fromEntries([...new Set([...Object.keys(a.seen || {}), ...Object.keys(b.seen || {})])].map(k => [k, Math.max((a.seen || {})[k] || 0, (b.seen || {})[k] || 0)])), updated: Math.max(a.updated || 0, b.updated || 0) };
  for (const id of new Set([...Object.keys(a.srs), ...Object.keys(b.srs)])) { const x = a.srs[id], y = b.srs[id]; o.srs[id] = !y ? x : !x ? y : (x.last || 0) > (y.last || 0) || ((x.last || 0) === (y.last || 0) && x.step >= y.step) ? x : y; }
  for (const i of new Set([...Object.keys(a.hymne || {}), ...Object.keys(b.hymne || {})])) { const x = (a.hymne || {})[i], y = (b.hymne || {})[i]; o.hymne[i] = !y ? x : !x ? y : (x.last || 0) >= (y.last || 0) ? x : y; }
  for (const d of new Set([...Object.keys(a.log), ...Object.keys(b.log)])) { const x = a.log[d] || {}, y = b.log[d] || {}; o.log[d] = { ...y, ...x }; for (const k of ['n', 'miss', 'xp']) if (x[k] || y[k]) o.log[d][k] = Math.max(x[k] || 0, y[k] || 0); }
  return o;
}
async function syncNow() {
  if (!A) return null;
  let found = false;
  try {
    syncState = 'en cours…';
    const remote = upgrade(await cloudGet(A.key)); found = !!remote;
    if (remote) { const g = S.genre; S = merge(S, remote); migrate(); if (S.genre !== g) applyGenre(); localStorage.setItem(KEY, JSON.stringify(S)); }
    await cloudPut(A.key, S);
    const back = await cloudGet(A.key); if (!back || back.updated !== S.updated) { syncState = 'le service de sauvegarde en ligne est en panne : ta progression reste dans cet appareil'; const e2 = $('#syncst'); if (e2) e2.textContent = syncState; return null; }
    syncState = 'sauvegardé à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { syncState = navigator.onLine ? 'sauvegarde impossible pour le moment' : 'hors ligne, sera envoyé plus tard'; found = null; }
  const el = $('#syncst'); if (el) el.textContent = syncState;
  return found;
}
function schedulePush() { if (!A) return; clearTimeout(pushTimer); pushTimer = setTimeout(syncNow, 4000); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow().then(() => { if (A && (location.hash || '#/') === '#/') route(); }); else if (pushTimer) { clearTimeout(pushTimer); syncNow(); } });
const accountCard = () => A ? `<h2>Sauvegarde en ligne</h2><div class="card"><p>Connecté : <b>${esc(A.user)}</b></p><p class="small mut">Ta progression est sauvegardée en ligne et suit sur tous tes appareils. <span id="syncst">${esc(syncState)}</span></p><div class="row"><button data-act="syncnow">Synchroniser maintenant</button><button class="ghost" data-act="logout">Se déconnecter</button></div></div>`
  : `<h2>Sauvegarde en ligne</h2><div class="card"><p class="small">Facultatif. Choisis un identifiant et un mot de passe : ta progression est copiée en ligne (chez textdb.online, voir « À propos »). Entre les mêmes sur un autre appareil pour la retrouver.</p><input type="text" id="aem" aria-label="Identifiant" placeholder="Identifiant" autocomplete="username" autocapitalize="off"><input type="password" id="apw" aria-label="Mot de passe" placeholder="Mot de passe" style="margin-top:8px" autocomplete="current-password"><div class="row" style="margin-top:10px"><button class="primary" data-act="login">Se connecter</button></div><p class="small mut" id="amsg">Première fois ? Le compte se crée tout seul.</p></div>`;

/* ---------- jeu : XP, rang, série, combo, sons ----------
   Principes tirés de recherche/06-gamification.md : la récompense suit la justesse et non le volume, la série
   pardonne deux jours manqués, pas de classement, pas d'effets pendant l'hymne. */
const RANKS = [[0, 'r1', 'Touriste'], [400, 'r2', 'Curieux'], [1500, 'r3', 'Voyageur'], [4000, 'r4', 'Habitué du soi'], [8000, 'r5', 'Farang bavard'], [13000, 'r6', 'Presque local'], [20000, 'r7', 'Khon Krung Thêep']];
const XP = () => { if (S.xp == null) S.xp = Object.values(S.log).reduce((a, l) => a + (l.n || 0) * 8, 0); return S.xp; };
const rank = () => { const x = XP(); let k = 0; RANKS.forEach((r, i) => { if (x >= r[0]) k = i; }); const nx = RANKS[k + 1]; return { k, ico: RANKS[k][1], name: RANKS[k][2], next: nx, p: nx ? Math.round(100 * (x - RANKS[k][0]) / (nx[0] - RANKS[k][0])) : 100 }; };
let combo = 0, sess = { xp: 0, ok: 0, ko: 0, max: 0 };
function startSess() { combo = 0; sess = { xp: 0, ok: 0, ko: 0, max: 0 }; }
function addXp(n) {
  const before = rank().k; S.xp = XP() + n; sess.xp += n;
  const l = logDay(today()); l.xp = (l.xp || 0) + n; save(); updateHud(n);
  const r = rank(); if (r.k > before) setTimeout(() => party(`${pic(r.ico, 'stamp')}<b>Nouveau rang : ${r.name}</b><div class="small mut">${XP().toLocaleString('fr-FR')} XP</div>`, true, 'win'), 700);
}
function score(ok, pts = 10) {
  const quiet = ctx.mode === 'hs';   // l'hymne se travaille sans effets
  if (ok) { combo++; sess.ok++; sess.max = Math.max(sess.max, combo); if (!quiet) sfx('ok'); addXp(pts + (quiet ? 0 : Math.min(5, combo - 1))); }
  else { combo = 0; sess.ko++; if (!quiet) sfx('ko'); updateHud(); }
}
const dfromnum = t => { const d = new Date(t * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const active = d => { const l = S.log[d]; return !!l && ((l.xp || 0) > 0 || (l.n || 0) > 0); };
/* série de jours : deux jours manqués sont pardonnés automatiquement */
function streak() {
  let n = 0, used = 0, gap = 0;
  for (let t = tnum(); t >= tnum() - 400; t--) {
    if (active(dfromnum(t))) { n++; used += gap; gap = 0; }
    else if (t === tnum()) continue;
    else if (used + ++gap > 2) break;
  }
  return { n, jok: n ? 2 - used : 2 };
}
let AC = null;
function sfx(kind) {
  if (S.mute) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    const notes = { ok: [[660, 0], [990, .08]], ko: [[196, 0], [147, .1]], star: [[784, 0], [1175, .1]], win: [[523, 0], [659, .1], [784, .2], [1047, .32]] }[kind];
    notes.forEach(([f, t]) => { const o = AC.createOscillator(), g = AC.createGain(), a = AC.currentTime + t; o.type = kind === 'ko' ? 'square' : 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, a); g.gain.exponentialRampToValueAtTime(kind === 'ko' ? .07 : .16, a + .02); g.gain.exponentialRampToValueAtTime(.0001, a + .2); o.connect(g); g.connect(AC.destination); o.start(a); o.stop(a + .22); });
  } catch (e) { }
}
/* laisse passer le petit son de réponse avant de faire entendre le thaï */
const later = (fn, ms = 380) => { const s = scene; setTimeout(() => { if (s === scene) fn(); }, ms); };
function updateHud(gain) {
  const h = $('#hud'); if (!h) return;
  if (!S.start) { h.innerHTML = ''; return; }
  const st = streak(), r = rank();
  h.innerHTML = `<span class="pill fire ${active(today()) ? '' : 'off'}" role="img" aria-label="${st.n} jour${st.n > 1 ? 's' : ''} de suite">${ICO('flame')}<b>${st.n}</b></span><a class="rank" href="#/passeport">${pic(r.ico, 'ri')}<span class="rc"><span class="rn">${r.name}</span><span class="rbar"><i style="width:${r.p}%"></i></span></span></a>${combo > 1 && document.body.classList.contains('play') ? `<span class="pill combo">x${combo}</span>` : ''}<span class="pill xp" role="img" aria-label="${XP()} points">${ICO('bolt')}<b>${XP().toLocaleString('fr-FR')}</b>${gain ? `<span class="xpfly">+${gain}</span>` : ''}</span>`;
}
const chang = (th, fr, mood = 'salut') => `<div class="chang">${pic('chang-' + mood, 'el')}<div class="bub">${th ? `<i>${rz(th)}</i>` : ''}${fr}</div></div>`;
/* bilan affiché à la fin de chaque séance */
function sessCard() {
  const t = sess.ok + sess.ko; if (!t && !sess.xp) return '';
  if (!sess.paid) { sess.paid = true; addXp(10 + (t >= 5 && !sess.ko ? 20 : 0)); if (ctx.mode !== 'hs') sfx('win'); }
  const acc = t ? Math.round(100 * sess.ok / t) : 100;
  const m = acc >= 90 ? ['kèng mâak !', t >= 5 && !sess.ko ? 'Sans faute : bonus de 20 XP.' : 'Très fort.'] : acc >= 65 ? ['dii mâak', 'Très bien, continue comme ça.'] : ['sûu sûu !', 'Courage : ce qui a été raté va revenir.'];
  return `${chang(m[0], m[1], acc >= 90 ? 'bravo' : acc >= 65 ? 'salut' : 'courage')}<div class="result"><div><b>+${sess.xp}</b><span>XP</span></div><div><b>${acc}%</b><span>justesse</span></div><div><b>x${sess.max}</b><span>meilleur combo</span></div></div>`;
}
function party(html, confetti, sound) {
  document.querySelectorAll('.party').forEach(x => x.remove());
  const o = document.createElement('div'); o.className = 'party';
  const cols = ['#f6b93b', '#3ecf8e', '#ff7a6b', '#5cc8ff', '#c792ff'];
  o.innerHTML = `${confetti ? Array.from({ length: 40 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${cols[i % 5]};animation-delay:${Math.random() * .6}s;animation-duration:${1.6 + Math.random()}s"></i>`).join('') : ''}<div class="box">${html}</div>`;
  o.onclick = () => o.remove(); document.body.appendChild(o); setTimeout(() => o.remove(), confetti ? 3400 : 2100);
  if (sound) sfx(sound);
}
const BADGES_ALL = [
  ['bag', 'Premier pas', 'un premier mot appris', () => learned().length >= 1],
  ['bowl', 'Commande passée', '50 mots et phrases', () => learned().length >= 50],
  ['map', 'En vadrouille', '150 mots et phrases', () => learned().length >= 150],
  ['home', 'Comme chez soi', 'tout le programme appris', () => learned().length >= 290],
  ['star', 'Premier niveau', 'un niveau à 100 %', () => D.meta.days.filter(d => pct(d.n) >= 100).length >= 1],
  ['spark', 'Semaine pleine', '7 niveaux à 100 %', () => D.meta.days.filter(d => pct(d.n) >= 100).length >= 7],
  ['cup', 'Le grand voyage', 'les 24 niveaux à 100 %', () => D.meta.days.filter(d => pct(d.n) >= 100).length >= 24],
  ['flame', 'Régulier', '3 jours de suite', () => streak().n >= 3],
  ['bolt', 'Inarrêtable', '7 jours de suite', () => streak().n >= 7],
  ['chat', 'Acteur', '5 jeux de rôle joués', () => Object.keys(DONE()).filter(k => k.startsWith('dial:')).length >= 5],
  ['lotus', 'Savoir-vivre', '10 fiches culture lues', () => Object.keys(DONE()).filter(k => k.startsWith('cult:')).length >= 10],
  ['tone', 'Oreille fine', '80 % aux tons sur 100 réponses', () => S.tones.n >= 100 && S.tones.ok / S.tones.n >= .8],
  ['music', 'Phleng Châat', "les 8 vers de l'hymne", () => Object.keys(HY()).length >= 8, () => S.hymneOn],
  ['anchor', 'Bien ancré', '100 mots solides', () => learned().filter(i => S.srs[i.id].ivl >= 7).length >= 100],
  ['mic', 'Micro ouvert', 'un test oral enregistré', () => Object.values(S.log).some(l => l.test)]
];

const BADGES = () => BADGES_ALL.map((b, i) => [...b.slice(0, 4), i]).filter((b, j) => !BADGES_ALL[j][4] || BADGES_ALL[j][4]());

/* ---------- données ---------- */
const D = { tv: null, items: [], meta: { domains: {}, days: [], ressources: [] }, tones: { sets: [] }, dialogues: [], hymne: { lines: [], links: [] }, culture: [] };
let byId = {};
async function loadData() {
  const get = async (f, def) => { try { const r = await fetch(`data/${f}.json`); if (!r.ok) throw 0; return await r.json(); } catch (e) { return def; } };
  [D.items, D.meta, D.tones, D.dialogues, D.hymne, D.culture] = await Promise.all([
    get('items', []), get('meta', D.meta), get('tones', D.tones), get('dialogues', []), get('hymne', D.hymne), get('culture', [])]);
  D.tv = await get('tones-voix', null); D.gloses = await get('gloses', {}); D.fem = await get('feminin', {});
  byId = Object.fromEntries(D.items.map(i => [i.id, i]));
  applyGenre(); migrate();
}
/* Locutrice : ce que dit l'apprenante passe à khâ / khá / chǎn, avec la voix de femme (fichiers id.w). */
const W = new Set();
function applyGenre() {
  const f = S.genre === 'f' && Object.keys(D.fem || {}).length > 0; W.clear();
  for (const x of [...D.items, ...D.dialogues.flatMap(d => d.lines.filter(l => l.who === 'moi'))]) {
    x.m0 = x.m0 || { th: x.th, ro: x.ro, fr: x.fr, note: x.note };
    Object.assign(x, x.m0, f ? D.fem[x.id] : null);
    if (f) W.add(x.id);
  }
}
const pol = () => S.genre === 'f' ? 'khâ' : 'khráp';
const dialDone = n => { const id = dayMeta(n).dialogue; if (!id) return false; return D.meta.days.find(x => x.dialogue === id).n === n ? isDone('dial', id) : !!LV(n).dial; };
const lvOf = (k, id) => (D.meta.days.find(x => x[k] === id) || {}).n;   // niveau auquel appartient un dialogue ou une fiche
const dayMeta = (n = dayN()) => D.meta.days.find(d => d.n === n) || { n, titre: `Jour ${n}` };

/* ---------- audio ----------
   Un seul lecteur pour toute l'app : un son à la fois, jamais de chevauchement. Sur iPhone, réutiliser le même
   élément est aussi ce qui permet d'enchaîner les sons sans nouveau toucher.
   `scene` change dès qu'on quitte ce qui est à l'écran : les suites en cours s'arrêtent d'elles-mêmes. */
const player = new Audio(); player.preservesPitch = true;
let gen = 0, curDone = null, scene = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
function stopSound(except) {
  gen++; player.pause();
  if (curDone) { const d = curDone; curDone = null; d(false); }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  document.querySelectorAll('audio').forEach(a => { if (a !== except) a.pause(); });
}
/* tout arrêter : son, suite de sons, enregistrement en cours */
function halt() {
  scene++; stopSound();
  if (rec && rec.state === 'recording') { rec.drop = true; rec.stop(); }
  if (trec && trec.state === 'recording') { trec.quiet = true; trec.stop(); }
  if (asrCur) { try { asrCur.abort(); } catch (e) { } asrCur = null; }
}
/* joue un son ; la promesse rend true s'il est allé au bout, false s'il a été coupé */
function playSrc(src, th, rate = 1) {
  stopSound(); const g = gen;
  return new Promise(res => {
    curDone = res;
    const end = ok => { if (g !== gen) return; gen++; curDone = null; res(ok); };
    const fallback = () => { if (g !== gen) return; th ? tts(th, rate).then(() => end(true)) : end(false); };
    player.onended = () => end(true); player.onerror = fallback;
    player.src = src; player.defaultPlaybackRate = rate; player.playbackRate = rate;
    const pr = player.play();
    if (pr) pr.catch(e => { if (g !== gen || (e && e.name === 'AbortError')) return; e && e.name === 'NotAllowedError' ? end(false) : fallback(); });
  });
}
const afile = id => W.has(id) ? id + '.w' : id;
const play = (id, th, rate = 1) => playSrc(`audio/${afile(id)}.m4a`, th, rate);
function tts(th, rate = 1) {
  return new Promise(res => {
    if (!('speechSynthesis' in window) || !th) return res();
    const u = new SpeechSynthesisUtterance(th); u.lang = 'th-TH'; u.rate = 0.85 * rate;
    u.onend = res; u.onerror = res; speechSynthesis.speak(u);
  });
}
/* un lecteur de la page (hymne chanté, tests enregistrés) coupe tout le reste quand il démarre */
document.addEventListener('play', e => { if (e.target !== player && e.target.tagName === 'AUDIO') { scene++; stopSound(e.target); } }, true);
/* enregistrement de sa propre voix */
let rec = null, recUrl = null, recStarting = false;
async function toggleRec(btn) {
  if (recStarting) return;   // un démarrage est déjà en cours : on ignore le double toucher
  if (rec && rec.state === 'recording') { rec.stop(); return; }
  halt(); const s = scene; recStarting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recStarting = false;
    if (s !== scene) { stream.getTracks().forEach(t => t.stop()); return; }
    const chunks = [], r = rec = new MediaRecorder(stream);
    r.ondataavailable = e => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (r.drop) { if (btn.isConnected) { btn.classList.remove('on'); btn.textContent = "● M'enregistrer"; } return; }
      const stale = rec !== r || recStarting;   // un nouvel enregistrement a déjà été lancé : ne rien rejouer par-dessus
      if (recUrl) URL.revokeObjectURL(recUrl);
      recUrl = URL.createObjectURL(new Blob(chunks, { type: r.mimeType }));
      const p = $('[data-act=myplay]'); if (p) p.disabled = false;
      if (stale) return;
      if (btn.isConnected) { btn.classList.remove('on'); btn.textContent = '● Réenregistrer'; }
      playSrc(recUrl);
    };
    r.start(); btn.classList.add('on'); btn.textContent = '■ Stop';
  } catch (e) { recStarting = false; alertBox('Micro indisponible. Autorise le micro pour cette page (il faut une adresse en https ou localhost).'); }
}
function alertBox(msg) { const d = document.createElement('div'); d.className = 'card'; d.style.borderColor = 'var(--bad)'; d.textContent = msg; $('#view').prepend(d); setTimeout(() => d.remove(), 6000); }
/* test de prononciation : la dictée du téléphone écoute, on compare ce qu'elle a compris au thaï attendu */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let asrCur = null;
const thNorm = s => String(s || '').replace(/[^\u0E00-\u0E7F]/g, '').replace(/ครับ|คับ|ค่ะ|คะ|ๆ/g, '');
function asr(btn) {
  const out = btn.closest('.recbox').querySelector('.asr');
  halt(); const want = thNorm(btn.dataset.th), label = btn.innerHTML;
  let r, got = false;
  try { r = new SR(); } catch (e) { out.textContent = "Test de prononciation indisponible dans ce navigateur."; return; }
  r.lang = 'th-TH'; r.maxAlternatives = 5; r.interimResults = false; asrCur = r;
  r.onresult = e => {
    got = true; const alts = [...e.results[0]].map(a => a.transcript), hit = alts.find(a => thNorm(a) === want), heard = hit || alts[0] || '';
    const known = D.items.find(i => thNorm(i.th) === thNorm(heard));
    out.innerHTML = hit ? `<span class="verdict ok">Compris ✓</span> Le téléphone a reconnu ta phrase.`
      : `<span class="verdict ko">Pas encore.</span> Le téléphone a compris : <b>${esc(heard)}</b>${known ? ` — « ${rz(known.ro)} », ${esc(known.fr)}` : ''}. Réécoute en lent et réessaie.`;
  };
  r.onerror = e => { got = true; out.textContent = e.error === 'no-speech' ? "Je n'ai rien entendu. Réessaie plus près du micro." : /not-allowed|service/.test(e.error) ? "Micro ou dictée refusés. Sur iPhone : Réglages > Général > Clavier > Activer Dictée, puis autorise le micro. Si ça ne marche pas depuis l'icône de l'écran d'accueil, ouvre l'app dans Safari." : "Test indisponible pour l'instant (" + e.error + ")."; };
  r.onend = () => { asrCur = null; btn.classList.remove('on'); btn.innerHTML = label; if (!got) out.textContent = "Je n'ai rien entendu. Réessaie."; };
  try { r.start(); btn.classList.add('on'); btn.textContent = 'Parle maintenant…'; out.textContent = "C'est la dictée de ton appareil qui écoute : le résultat est indicatif."; } catch (e) { out.textContent = 'Test indisponible pour l\'instant.'; }
}
const recRow = th => `<div class="recbox"><div class="recs"><button class="rec mini" data-act="rec">● M'enregistrer</button><button class="mini" data-act="myplay" disabled>▶ Ma voix</button>${th && SR ? `<button class="rec mini" data-act="asr" data-th="${esc(th)}">${ICO('mic')} Tester</button>` : ''}</div>${th && SR ? '<div class="asr small" aria-live="polite"></div>' : ''}</div>`;

/* ---------- répétition espacée ---------- */
const STEPS = [1, 3, 7, 14];   // échelle fixe, suffisante sur 24 jours
const nextStep = (c, g) => g === 0 ? -1 : g === 1 ? Math.max(0, c.step) : Math.min(STEPS.length - 1, c.step + (g === 3 ? 2 : 1));
function grade(id, g) {
  const c = S.srs[id] || { step: -1, lapses: 0, first: today() };
  if (g === 0) c.lapses++;
  c.step = nextStep(c, g);
  c.ivl = c.step < 0 ? 0 : STEPS[c.step];
  c.due = tnum() + c.ivl; c.last = tnum();
  S.srs[id] = c;
  const l = logDay(); l.n = (l.n || 0) + 1; if (g === 0) l.miss = (l.miss || 0) + 1;
  save();
}
const learned = () => D.items.filter(i => S.srs[i.id]);
const dueItems = () => D.items.filter(i => S.srs[i.id] && S.srs[i.id].due <= tnum()).sort((a, b) => S.srs[a.id].due - S.srs[b.id].due);
const newItems = () => D.items.filter(i => !S.srs[i.id] && (i.day || 1) <= dayN()).sort((a, b) => (a.day || 1) - (b.day || 1));
const nextIvl = (id, g) => { const st = nextStep(S.srs[id] || { step: -1 }, g); return st < 0 ? 'encore' : STEPS[st] + ' j'; };

/* ---------- rendu ---------- */
const view = $('#view');
let ctx = {};   // état de l'écran courant
function render(html, tab) {
  view.innerHTML = html; window.scrollTo(0, 0);
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  const th = $('#tab-hymne'); if (th) th.hidden = !S.hymneOn;
  updateHud(); setTimeout(checkReward, 250);
}
const regTag = r => r === 'fam' ? '<span class="tag fam">familier</span>' : r === 'vul' ? '<span class="tag vul">vulgaire — à éviter</span>' : '';
const home = () => fromDay ? '#/jour/' + fromDay : '#/';
const back = h => `<a class="back" href="${h || home()}">‹ Retour</a>`;

/* ----- Aujourd'hui ----- */
const quest = (ico, label, extra, href, done, go) => `<div class="task ${done ? 'ok' : ''}">${/^[er]\d/.test(ico) ? `<span class="qi img">${pic(ico)}</span>` : `<span class="qi k-${ico}">${ICO(ico)}</span>`}<a href="${href}">${label}${extra ? ` <span class="mut small">${esc(extra)}</span>` : ''}</a>${done ? `<a class="go" href="${href}" style="color:var(--mut);font-size:.75rem">${go || ''}</a><span class="chk">✓</span>` : `<a class="go" href="${href}">›</a>`}</div>`;
function vToday() {
  fromDay = 0;
  const n = dayN(), m = dayMeta(), L0 = logDay(), left = daysLeft();
  const due = dueItems().length, nw = newItems().length;
  if (due === 0 && learned().length && !L0.rev) markTask('rev');
  const l = { ...L0, rev: L0.rev || !due, new: !nw, dial: dialDone(n), test: !!LV(n).test, cult: m.culture && isDone('cult', m.culture) };
  const late = D.meta.days.filter(d => d.n < n && pct(d.n) < 100);
  const P = S.plan || {}, test = TEST_DAYS.includes(n);
  // les quêtes du jour, dans l'ordre conseillé
  const Q = [
    ['rev', 'repeat', 'Révisions du jour', '#/rev', due ? `${due} cartes` : 'à jour', 0],
    ['ecoute', 'ear', "Quiz d'écoute", '#/ecoute', `${LISTEN_Q} questions`, 0],
    ['new', 'spark', 'Nouveaux mots et phrases', '#/new', nw ? `${nw} à apprendre` : 'rien de nouveau', 1],
    S.hymneOn ? ['hymne', 'music', "L'hymne", '#/hymne', 'séance guidée', 1] : null,
    test ? ['test', 'mic', 'Test oral enregistré', '#/test', '60 secondes', 1] : null,
    m.dialogue ? ['dial', 'chat', 'Jeu de rôle du jour', `#/dial/${m.dialogue}`, 'avec les mots du jour', 2] : null,
    ['tons', 'tone', 'Entraînement aux tons', '#/tons/go', `${TONE_Q} questions`, 2],
    m.culture ? ['cult', 'lotus', 'Fiche culture', `#/culture/${m.culture}`, '', 2] : null
  ].filter(Boolean);
  const todo = Q.filter(q => !l[q[0]]), nextQ = todo.find(q => q[0] === 'rev') || todo.find(q => q[0] === 'new') || todo[0], p = pct(n);
  const msg = !todo.length ? ['yɔ̂ɔt yîam !', 'Journée bouclée. À demain !'] : todo.length === Q.length ? [`sà-wàt-dii ${pol()} !`, `Niveau ${n} : ${esc(m.titre || '')}. On y va ?`] : ['sûu sûu !', `Encore ${todo.length} quête${todo.length > 1 ? 's' : ''} aujourd'hui.`];
  const blocks = [[`${ICO('sun')} Matin — réviser`, P.matin], [`${ICO('bowl')} Midi — apprendre`, P.midi], [`${ICO('moon')} Soir — parler`, P.soir]];
  render(`
    ${chang(msg[0], msg[1])}
    <div class="card pic today">${pic(todo.length ? lico(n) : 'scene-repos', 'cover')}<div class="in"><div class="row" style="flex-wrap:nowrap;align-items:flex-start"><div class="grow"><div class="kick">${left > 0 ? `Niveau ${n} sur ${PROG_DAYS} · départ J-${left}` : `Niveau ${n} sur ${PROG_DAYS}`}</div><div class="tt">${esc(m.titre || '')}</div><div class="st">${starStr(stars(n))}</div></div>${ring(p)}</div>
      ${m.focus ? `<p class="small mut">${esc(m.focus)}</p>` : ''}
      ${nextQ ? `<a class="btn primary" style="width:100%;margin-top:8px" href="${nextQ[3]}">▶ ${todo.length === Q.length ? 'Commencer' : 'Continuer'} : ${nextQ[2]}</a>` : `<a class="btn primary" style="width:100%;margin-top:8px" href="#/parcours">Voir le parcours</a>`}</div></div>
    ${late.length ? `<div class="card"><h2 style="margin-top:0">${ICO('hour')} À rattraper</h2>${late.slice(0, 3).map(d => quest(eico(d.n), `Niveau ${d.n} · ${pct(d.n)} %`, dayParts(d.n).filter(x => !x.done).map(x => x.short).join(', '), `#/jour/${d.n}`, false)).join('')}</div>` : ''}
    ${S.cal || P.matin || P.midi || P.soir ? blocks.map(([t, plan], k) => `<div class="card"><h2 style="margin-top:0">${t}</h2>${plan ? `<div class="small mut">Ton plan : ${esc(plan)}</div>` : ''}${Q.filter(q => q[5] === k).map(q => quest(q[1], q[2], q[4], q[3], l[q[0]], 'refaire')).join('')}</div>`).join('')
      : `<div class="card"><h2 style="margin-top:0">${ICO('sun')} Au programme aujourd'hui</h2>${[...Q.filter(q => q[0] === 'new'), ...Q.filter(q => q[0] !== 'new')].map(q => quest(q[1], q[2], q[4], q[3], l[q[0]], 'refaire')).join('')}<p class="small mut" style="margin-bottom:0">Peu de temps ? Fais au moins les révisions : c'est elles qui fixent la mémoire.</p></div>`}
    <div class="hero">${left != null ? `<div class="stat"><div class="num">${Math.max(0, left)}</div><div class="small mut">jours avant le départ</div></div>` : `<div class="stat"><div class="num">${streak().n}</div><div class="small mut">jours de suite</div></div>`}<div class="stat"><div class="num">${workedDays()}</div><div class="small mut">jours faits</div></div><div class="stat"><div class="num">${learned().length}</div><div class="small mut">mots et phrases</div></div></div>
    ${learned().length >= 5 ? `<div class="card"><h2 style="margin-top:0">${ICO('radio')} En fond sonore</h2><p class="small">Rejoue en boucle ce que tu as déjà appris : français affiché, thaï à l'oreille.</p><a class="btn" href="#/boucle">▶ Lancer la boucle</a></div>` : ''}
    ${m.ecoute ? `<div class="card"><h2 style="margin-top:0">${ICO('tv')} Écoute libre</h2><p class="small">${esc(m.ecoute.txt)}</p>${m.ecoute.url ? `<a class="btn" target="_blank" rel="noopener" href="${esc(m.ecoute.url)}">Ouvrir ↗</a>` : ''}</div>` : ''}
    ${m.conseil ? `<div class="card small"><b>${ICO('bulb')} Conseil du jour.</b> ${esc(m.conseil)}</div>` : ''}`, 'today');
}

/* ----- Parcours : un niveau par jour, trois étoiles par niveau -----
   Les étoiles portent sur ce qui se rattrape : les mots du jour, le jeu de rôle, la fiche culture.
   Les niveaux s'ouvrent avec le calendrier ; un niveau complet ouvre le suivant un jour plus tôt. */
function dayParts(n) {
  const m = dayMeta(n), its = D.items.filter(i => i.day === n), parts = [], got = its.filter(i => S.srs[i.id]).length, lg = LV(n);
  if (its.length) parts.push({ ico: 'spark', short: 'mots', label: 'Nouveaux mots et phrases', href: `#/new/${n}`, done: got === its.length, frac: got / its.length, extra: `${got} / ${its.length}` });
  const d = m.dialogue && D.dialogues.find(x => x.id === m.dialogue), c = m.culture && D.culture.find(x => x.id === m.culture);
  if (d) parts.push({ ico: 'chat', short: 'jeu de rôle', label: 'Jeu de rôle', href: `#/dial/${d.id}`, done: dialDone(n), extra: d.titre });
  if (c) parts.push({ ico: 'lotus', short: 'fiche culture', label: 'Fiche culture', href: `#/culture/${c.id}`, done: isDone('cult', c.id), extra: c.titre });
  parts.push({ ico: 'ear', short: "quiz d'écoute", label: "Quiz d'écoute", href: '#/ecoute', done: !!lg.ecoute, extra: `${LISTEN_Q} questions` },
    { ico: 'tone', short: 'tons', label: 'Entraînement aux tons', href: '#/tons/go', done: !!lg.tons, extra: `${TONE_Q} questions` });
  if (S.hymneOn && n >= (S.hymneFrom || 1)) parts.push({ ico: 'music', short: 'hymne', label: "L'hymne", href: '#/hymne/go', done: !!lg.hymne, extra: 'séance guidée' });
  return parts;
}
const pct = n => { const p = dayParts(n); return Math.round(100 * p.reduce((a, x) => a + (x.frac != null ? x.frac : x.done ? 1 : 0), 0) / p.length); };
const stars = n => { const p = pct(n); return p >= 100 ? 3 : p >= 60 ? 2 : p >= 30 ? 1 : 0; };
const ring = (p, cls = '') => `<div class="ring ${cls} ${p >= 100 ? 'full' : ''}" style="--p:${p}"><b>${p}<small>%</small></b></div>`;
/* ce qu'il reste à faire dans le niveau, affiché à la fin de chaque exercice */
function nextUp() {
  const n = fromDay || dayN(), left = dayParts(n).filter(x => !x.done), p = pct(n);
  return `<div class="nextup">${ring(p)}<div><div class="st">${starStr(stars(n))}</div><div class="small mut">Niveau ${n} · ${left.length ? 'il te reste : ' + esc(left.map(x => x.short).join(', ')) : 'niveau terminé à 100 %'}</div></div></div>
    ${left.length ? `<p><a class="btn primary" style="width:100%" href="${left[0].href}">Continuer : ${left[0].label}</a></p>` : ''}
    <p><a class="btn ${left.length ? '' : 'primary'}" style="width:100%" href="${home()}">${fromDay ? 'Retour au niveau ' + fromDay : 'Retour au programme'}</a></p>`;
}
/* une étoile gagnée se fête, un niveau à 100 % encore plus */
function checkReward() {
  if (!D.meta.days.length || !S.start) return;
  if (!S.seen) { S.seen = {}; D.meta.days.forEach(d => S.seen[d.n] = stars(d.n)); }
  if (!S.badges) { S.badges = {}; BADGES().forEach(b => { if (b[3]()) S.badges[b[4]] = 1; }); }
  for (const d of D.meta.days) {
    const st = stars(d.n); if (st <= (S.seen[d.n] || 0)) continue;
    S.seen[d.n] = st; save();
    if (st === 3) { addXp(50); return party(`<div class="bigstars st">${starStr(3)}</div><b>Niveau ${d.n} terminé !</b><div class="small mut">100 % · coffre du niveau : +50 XP</div>`, true, 'win'); }
    return party(`<div class="bigstars st">${starStr(st)}</div><b>Niveau ${d.n} : ${st === 1 ? 'première' : 'deuxième'} étoile</b><div class="small mut">${pct(d.n)} % du niveau</div>`, false, 'star');
  }
  const nb = BADGES().find(b => !S.badges[b[4]] && b[3]());
  if (nb) { S.badges[nb[4]] = 1; save(); party(`<span class="bi big">${ICO(nb[0])}</span><b>Trophée : ${nb[1]}</b><div class="small mut">${nb[2]}</div>`, true, 'star'); }
}
function vPasseport() {
  fromDay = 0; const r = rank(), st = streak(), L = learned().length, full = D.meta.days.filter(d => pct(d.n) >= 100).length;
  render(`<h1>Passeport</h1>
    <div class="card today center">${pic(r.ico, 'stamp')}<div class="kick" style="margin-top:10px">Ton rang</div><div class="tt">${r.name}</div>
      <div class="bar"><i style="width:${r.p}%"></i></div><div class="small mut">${XP().toLocaleString('fr-FR')} XP${r.next ? ` · prochain rang « ${r.next[2]} » à ${r.next[0].toLocaleString('fr-FR')} XP` : ' · rang maximal'}</div></div>
    <div class="hero"><div class="stat"><div class="num">${st.n}</div><div class="small mut">jours de suite · ${st.jok} joker${st.jok > 1 ? 's' : ''}</div></div><div class="stat"><div class="num">${workedDays()}</div><div class="small mut">jours faits</div></div><div class="stat"><div class="num">${L}</div><div class="small mut">mots et phrases</div></div></div>
    <p class="small mut">La série pardonne deux jours manqués. Les XP récompensent les bonnes réponses, les séances finies et les niveaux à 100 %.</p>
    <h2>Ce que tu sais dire</h2><div class="card">${Object.entries(D.meta.domains).map(([k, t]) => { const all = D.items.filter(i => i.dom === k && (i.day || 1) <= PROG_DAYS), got = all.filter(i => S.srs[i.id]).length; return all.length ? `<div class="dom"><span>${esc(t)}</span><span class="bar"><i style="width:${Math.round(100 * got / all.length)}%"></i></span><b>${got}</b><span class="mut">/ ${all.length}</span></div>` : ''; }).join('')}</div>
    <h2>Trophées · ${BADGES().filter(b => b[3]()).length} sur ${BADGES().length}</h2>
    <div class="badges">${BADGES().map(b => `<div class="badge ${b[3]() ? 'on' : 'off'}"><span class="bi">${ICO(b[0])}</span><b>${b[1]}</b><span>${b[2]}</span></div>`).join('')}</div>
    <h2>Rangs</h2><div class="card">${RANKS.map((x, i) => `<div class="task rk ${i <= r.k ? 'on' : 'off'}"><span class="qi img">${pic(x[1])}</span><a>${x[2]} <span class="mut small">${x[0].toLocaleString('fr-FR')} XP</span></a><span class="chk">${i <= r.k ? '✓' : ''}</span></div>`).join('')}</div>
    <p class="small mut">${full} niveau${full > 1 ? 'x' : ''} à 100 % · ${D.meta.days.reduce((a, d) => a + stars(d.n), 0)} étoiles sur ${D.meta.days.length * 3}</p>`, 'plus');
}
const starStr = k => `<span role="img" aria-label="${k} étoile${k > 1 ? 's' : ''} sur 3">${'★'.repeat(k)}<i>${'★'.repeat(3 - k)}</i></span>`;
const unlocked = n => n <= dayN() || (n === dayN() + 1 && stars(dayN()) === 3);
const dayDate = n => { const [y, mo, d] = S.start.split('-').map(Number); return new Date(y, mo - 1, d + n - 1).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
function vParcours() {
  fromDay = 0; const cur = dayN(), days = D.meta.days, ROW = 112, CX = [16, 30, 44, 30]; let total = 0;
  const pts = days.map((d, i) => [CX[i % 4], i * ROW + 56]);
  const curve = k => pts.slice(0, k).map((q, i) => i ? `C${pts[i - 1][0]} ${pts[i - 1][1] + ROW / 2} ${q[0]} ${q[1] - ROW / 2} ${q[0]} ${q[1]}` : `M${q[0]} ${q[1]}`).join(' ');
  const reached = Math.max(1, days.filter(d => unlocked(d.n)).length);
  const nodes = days.map(d => {
    const st = stars(d.n), open = unlocked(d.n), p = open ? pct(d.n) : 0; total += st;
    const cls = !open ? 'lock' : p >= 100 ? 'full' : d.n < cur ? 'late' : d.n === cur ? 'cur' : '';
    return `<a class="lvl ${cls}" style="--cx:${CX[(d.n - 1) % 4]}" ${open ? `href="#/jour/${d.n}"` : ''} id="lv${d.n}">${cls === 'cur' ? '<span class="gob">GO !</span>' : ''}<span class="ringd" style="--p:${p}"><span class="disc">${pic(eico(d.n))}</span><span class="n">${open ? d.n : ICO('lock')}</span></span><span class="inf"><span class="ln">Niveau ${d.n}${TEST_DAYS.includes(d.n) ? ' · test oral' : ''}</span><span class="lt">${esc(d.titre || '')}</span><span class="st">${starStr(st)}${open ? `<em>${p} %</em>` : ''}${cls === 'late' ? '<em class="todo">à finir</em>' : ''}</span></span></a>`;
  });
  const prog = Math.round(days.reduce((a, d) => a + pct(d.n), 0) / days.length);
  render(`<div class="trip">${pic(prog >= 100 ? 'scene-fin' : 'scene-vol', 'cover')}<div class="in"><b>${prog >= 100 ? 'Voyage terminé' : 'En route pour Bangkok'}</b><span class="small">${daysLeft() == null ? `Niveau ${cur} sur ${PROG_DAYS}` : daysLeft() > 0 ? `Décollage dans ${daysLeft()} jour${daysLeft() > 1 ? 's' : ''}` : 'Tu y es !'} · ${prog} % du voyage</span><div class="tbar"><i style="width:${Math.max(3, prog)}%"></i></div></div></div>
    <div class="hero"><div class="stat"><div class="num">${total}</div><div class="small mut">étoiles sur ${days.length * 3}</div></div><div class="stat"><div class="num">${days.filter(d => pct(d.n) >= 100).length}</div><div class="small mut">niveaux à 100 %</div></div><div class="stat"><div class="num">${cur}</div><div class="small mut">niveau du jour</div></div></div>
    <p class="small mut">Touche un niveau pour le jouer, le finir ou le refaire. ${S.cal ? 'Un niveau à 100 % ouvre le suivant un jour plus tôt.' : 'Le niveau suivant s\'ouvre le lendemain du jour où tu as appris tous les mots ; tout de suite si tu finis le niveau à 100 %.'}</p>
    <div class="path"><svg viewBox="0 0 100 ${days.length * ROW}" height="${days.length * ROW}" preserveAspectRatio="none"><path d="${curve(days.length)}" fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13" vector-effect="non-scaling-stroke"/><path d="${curve(reached)}" fill="none" stroke="var(--acc)" stroke-width="6" stroke-linecap="round" stroke-dasharray="1 13" vector-effect="non-scaling-stroke"/></svg>${nodes.join('')}</div>`, 'parcours');
  const el = $('#lv' + cur); if (el) el.scrollIntoView({ block: 'center' });
}
function vJour(n) {
  n = +n; if (!D.meta.days.some(d => d.n === n)) return vParcours();
  const m = dayMeta(n);
  if (!unlocked(n)) return render(`${back('#/parcours')}<h1>Niveau ${n}</h1><div class="card center"><p>${ICO('lock')} ${S.cal ? `Ce niveau s'ouvre le ${dayDate(n)}.` : n === dayN() + 1 ? "Ce niveau s'ouvre quand tu as appris tous les mots du niveau en cours." : "Ce niveau s'ouvrira après les précédents."}</p><p class="small mut">Termine le niveau en cours à trois étoiles pour ouvrir le suivant en avance.</p></div>`, 'parcours');
  fromDay = n;
  const parts = dayParts(n), st = stars(n), its = D.items.filter(i => i.day === n);
  render(`${back('#/parcours')}<div class="card pic today center">${pic(lico(n), 'cover')}<div class="in"><div class="kick">Niveau ${n}</div><div class="tt">${esc(m.titre || '')}</div>${m.focus ? `<p class="small">${esc(m.focus)}</p>` : ''}<div class="row" style="justify-content:center;margin-top:10px">${ring(pct(n), 'big')}<div class="bigstars st">${starStr(st)}</div></div><div class="small mut">${S.cal ? dayDate(n) + ' · ' : ''}${parts.filter(p => p.done).length} étape${parts.filter(p => p.done).length > 1 ? 's' : ''} sur ${parts.length}${st === 3 ? ' · niveau terminé' : ''}</div></div></div>
    ${n > dayN() ? '<p class="small mut">Tu prends de l\'avance. Garde quand même tes révisions quotidiennes en priorité.</p>' : ''}
    <div class="card">${parts.map(p => quest(p.ico, p.label, p.extra, p.href, p.done, 'refaire')).join('')}</div>
    ${n === dayN() ? '<p><a class="btn" style="width:100%" href="#/">Le programme du jour</a></p>' : n < dayN() ? '<p class="small mut">Un exercice lancé depuis cette page compte pour ce niveau.</p>' : ''}
    ${its.length ? `<h2>Les mots de ce niveau</h2><div class="card">${its.map(i => S.srs[i.id] ? `<div class="entry"><button class="play" data-act="tplay" data-id="${esc(i.id)}" data-th="${esc(i.th)}" aria-label="Écouter">▶</button><div class="t"><span class="ro">${rz(i.ro)}</span><div class="small">${esc(i.fr)}</div></div></div>` : `<div class="entry"><div class="t"><span class="mut">${esc(i.fr)}</span><div class="small mut">pas encore appris</div></div></div>`).join('')}</div>` : ''}`, 'parcours');
}

/* ----- Révisions : des exercices corrigés par l'app (plus d'auto-évaluation) -----
   choose : français → choisir le thaï ; hear : audio → choisir le sens ; build : remettre les mots de la phrase dans l'ordre.
   Juste du premier coup = la carte monte d'un cran ; faux = elle repart de zéro et revient dans la séance. */
function vRev() {
  const q = dueItems().map(i => i.id);
  if (!q.length) { if (learned().length) markTask('rev'); return render(`${back()}<h1>Révisions</h1><div class="card pic center">${pic('scene-repos', 'cover')}<div class="in"><p>Rien à réviser pour l'instant. ${learned().length ? 'Tu es à jour.' : 'Commence par les nouveaux mots.'}</p><a class="btn primary" href="#/new">Nouveaux mots</a></div></div>`, 'today'); }
  startSess();
  ctx = { mode: 'rev', q, total: q.length, done: 0, miss: 0 };
  drawFlash();
}
const toks = ro => ro.trim().split(/\s+/);
const core = x => norm(x.ro).replace(/\b(khrap|kha|na|kha)\b/g, '').replace(/\s+/g, ' ').trim(), frn = x => norm(x.fr).replace(/\(.*?\)/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const same = (a, b) => core(a) === core(b) || frn(a) === frn(b);
/* mauvaises réponses plausibles : même domaine, même longueur, déjà vues de préférence */
function distractors(it, n) {
  const k = toks(it.ro).length, out = [], fr = new Set([it.fr]), ro = new Set([it.ro]);
  const cand = D.items.filter(x => x.id !== it.id && (S.srs[x.id] || (x.day || 1) <= dayN()))
    .filter(x => !same(x, it)).map(x => [x, (x.dom === it.dom ? 0 : 2) + Math.abs(toks(x.ro).length - k) * 1.5 + Math.abs(x.ro.length - it.ro.length) / 6 + (S.srs[x.id] ? 0 : 3) + Math.random() * 1.5])
    .sort((a, b) => a[1] - b[1]);
  for (const [x] of cand) { if (out.length >= n) break; if (fr.has(x.fr) || ro.has(x.ro)) continue; fr.add(x.fr); ro.add(x.ro); out.push(x); }
  return out;
}
function drawFlash() {
  if (!ctx.q.length) {
    if (ctx.mode === 'rev') markTask('rev');
    if (ctx.mode === 'test') return learnNext();
    return render(`<h1>Terminé</h1><div class="card center"><p>${ctx.done} cartes revues${ctx.miss ? `, ${ctx.miss} erreur${ctx.miss > 1 ? 's' : ''} retravaillée${ctx.miss > 1 ? 's' : ''}` : ', sans erreur'}.</p>${sessCard()}${nextUp()}</div>`, 'today');
  }
  const it = byId[ctx.q[0]], c = S.srs[it.id], step = c ? c.step : -1, t = toks(it.ro);
  const kind = ctx.mode !== 'test' && t.length >= 3 && (step >= 1 || Math.random() < .5) ? 'build' : ctx.mode === 'test' || Math.random() < .6 ? 'choose' : 'hear';
  ctx.kind = kind; ctx.ans = it.id; ctx.locked = false; ctx.okLast = null;
  const head = `${back()}<div class="bar"><i style="width:${Math.round(ctx.done / ctx.total * 100)}%"></i></div><div class="small mut">${ctx.mode === 'test' ? 'Mini-test' : 'Révisions'} · reste ${ctx.q.length}</div>`;
  if (kind === 'build') {
    const extra = [...new Set(distractors(it, 4).flatMap(x => toks(x.ro)))].filter(w => !t.includes(w)).slice(0, t.length > 5 ? 2 : 3);
    let bank; do { bank = shuffle([...t, ...extra]); } while (bank.slice(0, t.length).join(' ') === it.ro);
    ctx.bank = bank; ctx.sel = [];
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Construis la phrase en thaï</div><div class="fr">${esc(it.fr)}</div><div class="build" id="ans"></div><div id="fb" aria-live="polite"></div></div>
      <div class="bank" id="bank"></div>
      <div class="row" id="bbtn" style="margin-top:12px"><button class="ghost" data-act="bclear">Effacer</button><button class="primary grow" data-act="bcheck" disabled>Valider</button></div><div id="nx"></div>`, 'today');
    return drawBuild();
  }
  const opts = shuffle([it, ...distractors(it, 3)]);
  render(`${head}<div class="flash" style="min-height:150px">${kind === 'hear'
    ? `<div class="mut small">Qu'est-ce que tu entends ?</div><div class="row" style="justify-content:center"><button class="primary" data-act="play">▶ Réécouter</button><button data-act="slow">▶ Lent</button></div>`
    : `<div class="mut small">Comment dit-on en thaï ?</div><div class="fr">${esc(it.fr)}</div>`}<div id="fb" aria-live="polite"></div></div>
    <div class="opts">${opts.map(o => `<button data-act="qpick" data-id="${esc(o.id)}">${kind === 'hear' ? esc(o.fr) : `<b>${rz(o.ro)}</b>`}</button>`).join('')}</div><div id="nx"></div>`, 'today');
  if (kind === 'hear') play(it.id, it.th);
}
function drawBuild() {
  $('#ans').innerHTML = ctx.sel.map((k, n) => `<button class="word" data-act="bdel" data-n="${n}">${rz(ctx.bank[k])}</button>`).join('') || '<span class="mut small">Touche les mots dans l\'ordre</span>';
  $('#bank').innerHTML = ctx.bank.map((w, k) => `<button class="word" data-act="bw" data-k="${k}" ${ctx.sel.includes(k) ? 'disabled' : ''}>${rz(w)}</button>`).join('');
  const b = $('[data-act=bcheck]'); if (b) b.disabled = !ctx.sel.length;
}
/* la réponse est donnée : l'app note, montre la bonne réponse, la fait entendre */
function settle(ok) {
  const it = byId[ctx.ans]; ctx.locked = true; ctx.okLast = ok;
  grade(it.id, ok ? 2 : 0); score(ok, 10);
  $('#fb').innerHTML = `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Raté — la bonne réponse :'}</div><div class="ro">${rz(it.ro)}</div><div class="th" lang="th">${esc(it.th)}</div>${ctx.kind === 'choose' ? '' : `<div class="small">${esc(it.fr)}</div>`}${regTag(it.reg)}${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}
    <div class="row" style="justify-content:center"><button data-act="play">▶ Écouter</button><button data-act="slow">▶ Lent</button></div>`;
  $('#nx').innerHTML = `<p class="center small mut">Répète-le à voix haute, puis continue.</p>${recRow(it.th)}<div style="height:10px"></div><button class="primary wide" data-act="qnext">${ok ? 'Suivant' : 'Suivant (elle reviendra)'}</button>`;
  later(() => play(it.id, it.th));
}

/* ----- Nouveaux éléments : présentation par 5 puis mini-test ----- */
const markNew = () => { if (!newItems().length) markTask('new'); };
function vNew(day) {
  if (day && !unlocked(+day)) return vParcours();
  const pool = day ? D.items.filter(i => i.day === +day && !S.srs[i.id]) : newItems();
  if (!pool.length) { markNew(); return render(`${back()}<h1>Nouveaux mots</h1><div class="card center"><p>${day ? 'Tous les mots de ce niveau sont appris.' : "Tout le contenu prévu jusqu'à aujourd'hui est appris."}</p><a class="btn primary" href="${home()}">Retour</a></div>`, 'today'); }
  startSess();
  ctx.learn = { pool: pool.slice(0, 40).map(i => i.id), count: 0 };
  learnNext();
}
function learnNext() {
  const L = ctx.learn;
  if (!L || !L.pool.length) { markNew(); return render(`<h1>Bien joué</h1><div class="card center"><p>${L ? L.count : 0} nouveaux éléments appris. Ils reviendront demain en révision.</p>${sessCard()}${nextUp()}</div>`, 'today'); }
  const batch = L.pool.splice(0, NEW_BATCH);
  ctx = { learn: L, mode: 'present', batch, i: 0 };
  drawPresent();
}
function drawPresent() {
  const it = byId[ctx.batch[ctx.i]], d = D.meta.domains[it.dom] || it.dom || '';
  render(`${back()}
    <div class="small mut">Nouveau · ${ctx.i + 1} / ${ctx.batch.length} · ${esc(d)} · encore ${ctx.learn.pool.length} après ce groupe</div>
    <div class="flash">
      <div class="ro">${rz(it.ro)}</div><div class="th" lang="th">${esc(it.th)}</div>
      <div class="fr">${esc(it.fr)}</div>${regTag(it.reg)}
      ${it.note ? `<div class="note">${esc(it.note)}</div>` : ''}
      <div class="row" style="justify-content:center;margin-top:6px"><button class="primary" data-act="play">▶ Écouter</button><button data-act="slow">▶ Lent</button></div>
    </div>
    ${LEGEND}<p class="center small mut">La couleur montre le ton. Écoute, puis répète trois fois à voix haute. <a href="#/sons">Aide pour les sons</a></p>
    ${recRow(it.th)}
    <div class="row" style="margin-top:14px"><button class="ghost" data-act="stopnew">Arrêter là</button><button class="primary grow" data-act="pnext">${ctx.i + 1 < ctx.batch.length ? 'Suivant' : 'Mini-test'}</button></div>`, 'today');
  play(it.id, it.th);
}

/* ----- Quiz d'écoute : audio → sens ----- */
function vListen() {
  const L = learned();
  if (L.length < 4) return render(`${back()}<h1>Quiz d'écoute</h1><div class="card center"><p>Apprends d'abord quelques mots.</p><a class="btn primary" href="#/new">Nouveaux mots</a></div>`, 'today');
  const weak = L.slice().sort((a, b) => (S.srs[a.id].ivl - S.srs[b.id].ivl) || Math.random() - .5).slice(0, Math.max(LISTEN_Q * 2, 20));
  startSess();
  ctx = { mode: 'listen', q: shuffle(weak).slice(0, LISTEN_Q).map(i => i.id), i: 0, ok: 0, pool: L };
  drawListen();
}
function drawListen() {
  if (ctx.i >= ctx.q.length) { markTask('ecoute'); return render(`<h1>Quiz d'écoute</h1><div class="card center"><div class="hero"><div class="stat"><div class="num">${ctx.ok} / ${ctx.q.length}</div><div class="small mut">bonnes réponses</div></div></div><p>${sessCard()}${nextUp()}</p></div>`, 'today'); }
  const it = byId[ctx.q[ctx.i]];
  const opts = shuffle([it, ...shuffle(ctx.pool.filter(x => x.id !== it.id && !same(x, it))).slice(0, 3)]);
  ctx.ans = it.id; ctx.locked = false;
  render(`${back()}<div class="bar"><i style="width:${Math.round(ctx.i / ctx.q.length * 100)}%"></i></div>
    <div class="flash" style="min-height:140px"><div class="mut small">Qu'est-ce que tu entends ?</div><div class="row" style="justify-content:center"><button class="primary" data-act="play">▶ Réécouter</button><button data-act="slow">▶ Lent</button></div><div id="fb" aria-live="polite"></div></div>
    <div class="opts">${opts.map(o => `<button data-act="pick" data-id="${esc(o.id)}">${esc(o.fr)}</button>`).join('')}</div><div id="nx"></div>`, 'today');
  play(it.id, it.th);
}

/* ----- Guide des sons : ce que la romanisation veut dire pour une bouche française ----- */
const SONS = [
  ['p · ph · b', "« p » se dit sec, sans souffle, comme dans « papa ». « ph » est ce même p suivi d'un souffle d'air (pose la main devant ta bouche : tu dois le sentir). Ce n'est jamais un « f ». « b » est celui du français.", 't12'],
  ['t · th · d', "« t » sec, sans souffle, comme en français. « th » = t + souffle ; ce n'est jamais le « th » anglais. « d » comme en français.", 't13'],
  ['k · kh', "« k » sec, sans souffle, presque un « g ». « kh » = k + souffle. Même logique que p / ph.", 't11'],
  ['j · ch', "« j » se dit « dj » très sec, sans souffle (jamais le « j » de « je »). « ch » se dit « tch » avec un souffle.", null],
  ['ng en début de mot', "Le son final de « parking », mais placé au début. Dis « parking-aan » et garde seulement « ngaan ».", 't27'],
  ['Voyelle courte ou longue', "Une voyelle écrite deux fois (aa, ii, ɔɔ) dure deux fois plus longtemps. La longueur change le mot : tiens vraiment les longues.", 't17'],
  ['Encore courte ou longue', "Même contraste, avec une finale coupée.", 't22'],
  ['ʉ et u', "« u » est le « ou » français. Pour « ʉ », dis « ou » mais étire les lèvres comme pour sourire, sans les arrondir.", 't28'],
  ['ə · i · e · ɛ', "« ə » = le « eu » de « peur ». « e » = « é ». « ɛ » = le « è » de « père ». « ɔ » (ailleurs) = le « o » ouvert de « porte ».", 't29'],
  ['Finales coupées -k -p -t', "En fin de mot, k, p et t ne se relâchent pas : la bouche se met en position et s'arrête net, sans laisser sortir d'air.", 't30'],
  ['Finales -n -ng -m', "Trois finales nasales à tenir distinctes : langue derrière les dents (n), fond de la gorge (ng), lèvres fermées (m).", 't31'],
  ['r et l', "« r » est roulé du bout de la langue. Dans la rue à Bangkok, il devient souvent « l » ou disparaît : « khráp » s'entend « kháp ». Les deux se comprennent.", null]
];
function vSons() {
  fromDay = 0;
  render(`<h1>Prononciation</h1>
    <div class="card"><b>Comment travailler une phrase difficile</b>
      <p class="small">1. Écoute en « Lent » deux fois, sans parler.<br>2. Dis-la par morceaux en partant de la fin : le dernier mot, puis les deux derniers, puis toute la phrase.<br>3. Enregistre-toi et compare à la voix.<br>4. « Tester ma prononciation » : le téléphone écrit ce qu'il a compris. S'il comprend un autre mot, c'est souvent le ton ou le souffle (p / ph, t / th, k / kh).</p></div>
    <a class="card" style="display:block;text-decoration:none;color:inherit;border-color:var(--acc)" href="#/tons"><b>Les cinq tons</b><div class="small mut">L'explication, ton score et l'entraînement par questions ›</div></a>
    <h2>Les sons qui posent problème</h2>
    ${SONS.map(([t, txt, id]) => { const set = id && D.tones.sets.find(s => s.id === id); return `<div class="card"><b>${t}</b><p class="small">${txt}</p>${set ? set.items.map(i => `<div class="entry"><button class="play" data-act="tplay" data-id="${esc(tfile(i.id))}" data-th="${esc(i.th)}" aria-label="Écouter">▶</button><div class="t"><span class="ro">${rz(i.ro)}</span><div class="small">${esc(i.fr)}</div></div></div>`).join('') + (set.items.filter(i => tvoices(i.id).length).length > 1 ? `<p><a class="btn" style="width:100%" href="#/sons/${id}">Quiz : lequel entends-tu ?</a></p>` : '') : ''}</div>`; }).join('')}`, 'tons');
}

/* ----- Tons ----- */
// Chaque mot existe en voix d'homme (id) et de femme (id.f) ; tones-voix.json liste celles dont le ton a été contrôlé.
const tvoices = id => D.tv ? (D.tv[id] || []) : ['h'];
const tfile = id => { const v = tvoices(id); const k = v.length ? v[Math.floor(Math.random() * v.length)] : 'h'; return k === 'f' ? id + '.f' : id; };
const TONES = { m: 'moyen', l: 'bas', f: 'descendant', h: 'haut', r: 'montant' };
function vTones() {
  fromDay = 0;
  const t = S.tones, pct = t.n ? Math.round(t.ok / t.n * 100) : 0;
  render(`${back('#/sons')}${pic('scene-tons', 'cover bare')}<h1>Les tons</h1>
    <div class="card"><p>Le thaï a cinq tons. Un même son avec un autre ton est un autre mot. L'oreille s'entraîne : on te fait écouter, tu choisis.</p>
      <table class="tones">
        <tr class="t-m"><td><b>a</b></td><td><svg class="contour" viewBox="0 0 44 22"><path d="M3 11h38"/></svg></td><td>moyen</td><td class="mut">voix posée, plate</td></tr>
        <tr class="t-l"><td><b>à</b></td><td><svg class="contour" viewBox="0 0 44 22"><path d="M3 17h38"/></svg></td><td>bas</td><td class="mut">plat, plus grave</td></tr>
        <tr class="t-f"><td><b>â</b></td><td><svg class="contour" viewBox="0 0 44 22"><path d="M3 8c14-6 24 0 38 12"/></svg></td><td>descendant</td><td class="mut">part haut et tombe, comme « ah bon ! »</td></tr>
        <tr class="t-h"><td><b>á</b></td><td><svg class="contour" viewBox="0 0 44 22"><path d="M3 9c16 0 26-2 38-6"/></svg></td><td>haut</td><td class="mut">aigu, monte un peu à la fin</td></tr>
        <tr class="t-r"><td><b>ǎ</b></td><td><svg class="contour" viewBox="0 0 44 22"><path d="M3 12c12 10 24 6 38-8"/></svg></td><td>montant</td><td class="mut">creux puis remonte, comme « hein ? »</td></tr>
      </table></div>
    <div class="hero"><div class="stat"><div class="num">${pct}%</div><div class="small mut">de réussite (${t.n} réponses)</div></div></div>
    <p><a class="btn primary" style="width:100%" href="#/tons/go">Lancer ${TONE_Q} questions</a></p>
    <h2>Séries à écouter</h2>
    ${D.tones.sets.map(s => `<div class="card">${s.titre ? `<div class="small mut">${esc(s.titre)}</div>` : ''}${s.items.map(i => `<div class="entry"><button class="play" data-act="tplay" data-id="${esc(tfile(i.id))}" data-th="${esc(i.th)}" aria-label="Écouter">▶</button><div class="t"><span class="ro">${rz(i.ro)}</span><span class="th" lang="th">${esc(i.th)}</span><div class="small">${esc(i.fr)} <span class="mut">· ${TONES[i.tone] || ''}${tvoices(i.id).length ? '' : ' · audio non contrôlé'}</span></div></div></div>`).join('')}</div>`).join('')}`, 'tons');
}
function vTonesGo(only) {
  if (!D.tones.sets.length) return render(`<h1>Tons</h1><p>Contenu en préparation.</p>`, 'tons');
  startSess();
  ctx = { mode: 'tone', i: 0, ok: 0, n: only ? 8 : TONE_Q, only: only || null };
  drawTone();
}
function drawTone() {
  if (ctx.i >= ctx.n) { if (!ctx.only) markTask('tons'); return render(`<h1>${ctx.only ? 'Sons' : 'Tons'}</h1><div class="card center"><div class="hero"><div class="stat"><div class="num">${ctx.ok} / ${ctx.n}</div><div class="small mut">bonnes réponses</div></div></div><p class="small mut">Objectif : 80 % de bonnes réponses.</p><p><button data-act="tagain">Rejouer</button></p>${ctx.only ? '<p><a class="btn primary" style="width:100%" href="#/sons">Retour aux sons</a></p>' : sessCard() + nextUp()}</div>`, 'tons'); }
  // séries ratées plus souvent
  const pool = (ctx.only ? D.tones.sets.filter(s => ctx.only.includes(s.id)) : D.tones.sets.slice(0, 8 + 2 * dayN())).map(s => ({ ...s, items: s.items.filter(i => tvoices(i.id).length) })).filter(s => s.items.length > 1);
  if (!pool.length) return render(`<h1>Tons</h1><p>Audio en préparation.</p>`, 'tons');   // séries débloquées peu à peu, des contrastes larges aux plus fins
  const w = pool.map(s => 1 + 2 * (S.tones.miss[s.id] || 0));
  let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0; while ((r -= w[k]) > 0) k++;
  const set = pool[k], it = set.items[Math.floor(Math.random() * set.items.length)];
  ctx.set = set; ctx.ans = it.id; ctx.it = it; ctx.file = tfile(it.id); ctx.locked = false;
  render(`${back(ctx.only ? '#/sons' : fromDay ? home() : '#/tons')}<div class="bar"><i style="width:${Math.round(ctx.i / ctx.n * 100)}%"></i></div>
    <div class="flash" style="min-height:140px"><div class="mut small">Lequel entends-tu ?</div><div class="row" style="justify-content:center"><button class="primary" data-act="tq">▶ Réécouter</button></div><div id="fb" aria-live="polite"></div></div>
    <div class="opts ${set.items.length > 3 ? 'two' : ''}">${set.items.map(o => `<button data-act="tpick" data-id="${esc(o.id)}"><b>${rz(o.ro)}</b><span class="small">${esc(o.fr)}</span><span class="small mut">${TONES[o.tone] || ''}</span></button>`).join('')}</div><div id="nx"></div>`, 'tons');
  play(ctx.file, it.th);
}

/* ----- Dialogues ----- */
function vDialList() {
  render(`${back('#/plus')}<h1>Dialogues</h1>${D.dialogues.map(d => `<a class="card" style="display:block;text-decoration:none;color:inherit" href="#/dial/${esc(d.id)}"><b>${esc(d.titre)}</b><div class="small mut">${esc(d.contexte || '')}</div></a>`).join('') || '<p>Contenu en préparation.</p>'}`, 'plus');
}
const dtoks = ro => ro.replace(/[,?!.…]/g, '').trim().split(/\s+/);
const gloss = l => { let g = (D.gloses || {})[l.id]; if (g && W.has(l.id)) { const k = toks(l.ro).filter(w => /^kh[âá]$/.test(w.replace(/[,?!.]/g, ''))); let i = 0; g = g.map(([a, b]) => a === 'khráp' ? [(k[i++] || 'khâ').replace(/[,?!.]/g, ''), b.replace(/homme/g, 'femme')] : a === 'phǒm' ? ['chǎn', b.replace(/homme/g, 'femme')] : [a, b]); } return g ? `<div class="words">${g.map(([a, b]) => `<span><b>${rz(a)}</b>${esc(b)}</span>`).join('')}</div>` : ''; };
function vDial(id, go) {
  const d = D.dialogues.find(x => x.id === id);
  if (!d) return vDialList();
  if (go) return vDialGo(d);
  ctx = { mode: 'dial', d, hide: false };
  drawDial();
}
function drawDial() {
  const d = ctx.d, done = isDone('dial', d.id);
render(`${back()}${lvOf('dialogue', d.id) ? pic(lico(lvOf('dialogue', d.id)), 'cover bare') : ''}<h1>${esc(d.titre)}</h1><p class="mut small">${esc(d.contexte || '')}</p>
    <div class="card"><b>Scène guidée</b> ${done ? '<span class="tag" style="color:var(--ok);border-color:var(--ok)">faite ✓</span>' : ''}
      <p class="small">On travaille la scène réplique par réplique : comprendre ce qu'on te dit, apprendre tes réponses mot à mot, puis jouer la scène. L'app corrige.</p>
      <a class="btn primary" style="width:100%" href="#/dial/${esc(d.id)}/go">${done ? 'Rejouer la scène guidée' : 'Commencer'} (environ ${Math.round(d.lines.length * .8)} min)</a></div>
    <h2>Le texte de la scène</h2>
    <div class="row"><button data-act="dall">▶ Tout écouter</button><button data-act="dhide">${ctx.hide ? 'Montrer mes répliques' : 'Cacher mes répliques'}</button></div>
    <div class="card">${d.lines.map((l, i) => `<div class="line ${l.who === 'moi' ? 'me' : ''}"><div class="row"><button class="play" data-act="dplay" data-i="${i}" aria-label="Écouter">▶</button><div class="grow"><div class="small mut">${l.who === 'moi' ? 'Toi' : esc(l.who)}</div>
      ${ctx.hide && l.who === 'moi' ? `<div class="fr">${esc(l.fr)}</div><div class="small mut">à toi : dis-le, puis écoute</div>` : `<div class="ro">${rz(l.ro)}</div><div class="small mut">${esc(l.th)}</div><div class="small">${esc(l.fr)}</div>`}</div></div></div>`).join('')}</div>
    ${recRow()}`, 'today');
}
/* Scène guidée : écouter → comprendre chaque réplique de l'autre → apprendre les siennes (mot à mot, puis dans l'ordre) → jouer la scène */
function vDialGo(d) {
  const L = d.lines, steps = [{ t: 'scene' }];
  L.forEach((l, j) => { if (l.who !== 'moi') steps.push({ t: 'comp', j }); else { steps.push({ t: 'mine', j }); if (dtoks(l.ro).length >= 3) steps.push({ t: 'build', j }); } });
  L.forEach((l, j) => { if (l.who === 'moi') steps.push({ t: 'reply', j }); });
  steps.push({ t: 'fin' });
  startSess();
  ctx = { mode: 'ds', d, steps, k: 0, err: 0 };
  drawD();
}
const DTITLE = { scene: 'Écouter la scène', comp: 'Comprendre', mine: 'Ta réplique', build: "Dans l'ordre", reply: 'Jouer la scène' };
function drawD() {
  const st = ctx.steps[ctx.k], d = ctx.d, L = d.lines, l = st.j != null ? L[st.j] : null;
  if (st.t === 'fin') return dialFinish();
  ctx.locked = false;
  const head = `${back('#/dial/' + d.id)}<div class="bar"><i style="width:${Math.round(ctx.k / ctx.steps.length * 100)}%"></i></div><div class="small mut">${esc(d.titre)} · étape ${ctx.k + 1} sur ${ctx.steps.length - 1} · ${DTITLE[st.t]}${st.redo ? ' (on reprend)' : ''}</div>`;
  const next = (t = 'Suivant') => `<button class="primary wide" data-act="dnext">${t}</button>`;
  const say = `<div class="row" style="justify-content:center"><button data-act="dsay" data-r="1">▶ Écouter</button><button data-act="dsay" data-r="0.7">▶ Lent</button></div>`;
  if (st.t === 'scene') {
    return render(`${head}<p class="small">${esc(d.contexte || '')}</p>
      <div class="card">${L.map(x => `<div class="line ${x.who === 'moi' ? 'me' : ''}"><div class="small mut">${x.who === 'moi' ? 'Toi' : esc(x.who)}</div><div class="ro">${rz(x.ro)}</div><div class="small">${esc(x.fr)}</div></div>`).join('')}</div>
      <p><button class="wide" data-act="dall">▶ Écouter toute la scène</button></p>
      <p class="center small mut">Écoute une fois en suivant le texte. Inutile de retenir : on reprend chaque réplique juste après.</p>${next('Commencer')}`, 'today');
  }
  if (st.t === 'comp') {
    const others = shuffle([...new Set(L.map(x => x.fr))].filter(f => f !== l.fr)).slice(0, 3);
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">${esc(l.who)} te dit :</div><div class="ro" style="font-size:1.35rem">${rz(l.ro)}</div>${say}<div id="fb" aria-live="polite"></div></div>
      <p class="center small mut">Qu'est-ce que ça veut dire ?</p>
      <div class="opts">${shuffle([l.fr, ...others]).map(f => `<button data-act="dpick" data-ok="${f === l.fr ? 1 : 0}">${esc(f)}</button>`).join('')}</div><div id="nx"></div>`, 'today');
    return play(l.id, l.th);
  }
  if (st.t === 'mine') {
    render(`${head}<div class="flash"><div class="mut small">À toi de dire :</div><div class="fr">${esc(l.fr)}</div><div class="ro" style="font-size:1.35rem">${rz(l.ro)}</div>${gloss(l)}</div>${say}
      <p class="center small mut">Regarde le mot à mot, écoute, puis répète deux fois à voix haute.</p>${recRow(l.th)}<div style="height:10px"></div>${next("C'est répété")}`, 'today');
    return play(l.id, l.th);
  }
  if (st.t === 'build') {
    const t = dtoks(l.ro), extra = shuffle([...new Set(L.flatMap(x => dtoks(x.ro)))].filter(w => !t.includes(w))).slice(0, 2);
    let bank; do { bank = shuffle([...t, ...extra]); } while (bank.slice(0, t.length).join(' ') === t.join(' '));
    ctx.bank = bank; ctx.sel = [];
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Construis ta réplique</div><div class="fr">${esc(l.fr)}</div><div class="build" id="ans"></div><div id="fb" aria-live="polite"></div></div>
      <div class="bank" id="bank"></div><div class="row" id="bbtn" style="margin-top:12px"><button class="ghost" data-act="bclear">Effacer</button><button class="primary grow" data-act="bcheck" disabled>Valider</button></div><div id="nx"></div>`, 'today');
    return drawBuild();
  }
  // reply : on entend l'autre, on choisit sa réponse
  const prev = st.j > 0 && L[st.j - 1].who !== 'moi' ? L[st.j - 1] : null;
  const pool = [...new Set([...L.filter(x => x.who === 'moi'), ...L].map(x => x.ro))].filter(r => r !== l.ro);
  const opts = shuffle([l.ro, ...shuffle(pool.slice(0, Math.max(3, L.filter(x => x.who === 'moi').length - 1))).slice(0, 2)]);
  render(`${head}<div class="flash" style="min-height:150px">${prev ? `<div class="mut small">${esc(prev.who)} te dit :</div><div class="row" style="justify-content:center"><button class="primary" data-act="dsay" data-r="1">▶ Réécouter</button><button data-act="dsay" data-r="0.7">▶ Lent</button></div><div class="small mut">${esc(prev.fr)}</div>` : `<div class="mut small">C'est toi qui commences.</div><div class="fr" style="font-size:1.1rem">${esc(l.fr)}</div>`}<div id="fb" aria-live="polite"></div></div>
    <p class="center small mut">Que réponds-tu ?</p>
    <div class="opts">${opts.map(r => `<button data-act="dpick" data-ok="${r === l.ro ? 1 : 0}"><b>${rz(r)}</b></button>`).join('')}</div><div id="nx"></div>`, 'today');
  if (prev) play(prev.id, prev.th);
}
function dialAgain() { const st = ctx.steps[ctx.k]; ctx.err++; if (!st.redo) ctx.steps.splice(Math.min(ctx.steps.length - 1, ctx.k + 3), 0, { ...st, redo: true }); }
function dialFinish() {
  const d = ctx.d; setDone('dial', d.id);
  const here = fromDay || dayN(), day = dayMeta(here).dialogue === d.id ? here : (D.meta.days.find(x => x.dialogue === d.id) || {}).n;
  if (day === here) markTask('dial');
  render(`<h1>Scène jouée</h1><div class="card center">${day ? `<div class="bigstars st">${starStr(stars(day))}</div><div class="small mut">Niveau ${day}</div>` : ''}
    <p>${ctx.err ? `${ctx.err} erreur${ctx.err > 1 ? 's' : ''}, reprise${ctx.err > 1 ? 's' : ''} en cours de route.` : 'Sans faute.'}</p>
    <p class="small mut">Pour aller plus loin : rejoue-la en cachant tes répliques, à voix haute, jusqu'à ne plus hésiter.</p>
    <p><a class="btn" href="#/dial/${esc(d.id)}">Revoir le texte</a> ${sessCard()}${nextUp()}</p></div>`, 'today');
}

/* ----- Hymne ----- */
function vHymne(mode = 'learn') {
  fromDay = 0;
  const H = D.hymne;
  if (!H.lines.length) return render(`<h1>L'hymne national</h1><p>Contenu en préparation.</p>`, 'hymne');
  ctx = { mode: 'hymne', hm: mode, open: {} };
  const mask = ro => ro.split(' ').map(w => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' ');
  render(`${pic('scene-hymne', 'cover bare')}<h1>Phleng Châat Thai</h1>
    ${hymnCard()}
    <h2>Le texte complet</h2>
    <div class="chips">${[['learn', 'Apprendre'], ['mask', 'Premières lettres'], ['blind', 'Par cœur']].map(([k, t]) => `<button class="chip ${mode === k ? 'on' : ''}" data-act="hmode" data-m="${k}">${t}</button>`).join('')}</div>
    ${H.intro ? `<div class="card small">${esc(H.intro)}</div>` : ''}
    <div class="card">${H.lines.map((l, i) => `<div class="line"><div class="row"><button class="play" data-act="hplay" data-i="${i}" aria-label="Écouter">▶</button><div class="grow">
        <div class="small mut">Vers ${i + 1}</div>
        ${mode === 'learn' ? `<div class="ro">${rz(l.ro)}</div><div class="small mut">${esc(l.th)}</div><div class="small">${esc(l.fr)}</div>${l.words ? `<div class="words">${l.words.map(w => `<span><b>${rz(w.ro)}</b>${esc(w.fr)}</span>`).join('')}</div>` : ''}`
        : `<div class="ro" role="button" tabindex="0" data-act="hreveal" data-i="${i}" data-ro="${esc(l.ro)}">${mode === 'mask' ? esc(mask(l.ro)) : '· · · · ·'}</div><div class="small mut">touche pour vérifier</div>`}
      </div></div></div>`).join('')}</div>
    <div class="row"><button data-act="hall">▶ Tout écouter (parlé, lent)</button></div>
    ${recRow()}
    ${H.audio && H.audio.length ? `<h2>Chanté</h2><div class="card">${H.audio.map(a => `<p class="small">${esc(a.t)}</p><audio class="hsong" controls preload="none" src="${esc(a.file)}" style="width:100%"></audio>`).join('')}
      <div class="chips">${[['0.6', 'Très lent'], ['0.8', 'Lent'], ['1', 'Vitesse réelle']].map(([v, t]) => `<button class="chip ${v === '1' ? 'on' : ''}" data-act="hrate" data-v="${v}">${t}</button>`).join('')}</div></div>` : ''}
    ${H.links && H.links.length ? `<h2>Versions chantées</h2><div class="card">${H.links.map(k => `<div class="task"><a target="_blank" rel="noopener" href="${esc(k.url)}">${esc(k.t)} ↗</a></div>`).join('')}</div>` : ''}
    ${H.etiquette ? `<h2>À savoir</h2><div class="card small">${esc(H.etiquette)}</div>` : ''}
`, 'hymne');
}

/* ----- Hymne : séance guidée -----
   Chaque jour l'app déroule un cycle : rappel des vers déjà appris, puis pour chaque nouveau vers
   découvrir → comprendre les mots → répéter → remettre dans l'ordre → réciter mot à mot, enfin enchaîner et chanter.
   Tout est corrigé par l'app ; les vers suivent la même échelle de révision que le vocabulaire. */
const HY = () => (S.hymne = S.hymne || {});
function hymnPlan() {
  const H = D.hymne.lines, st = HY(), n = dayN(), idx = H.map((_, i) => i);
  const allowed = Math.min(H.length, n >= 9 ? 8 : n >= 7 ? 6 : n >= 3 ? 4 : 2);   // un distique tous les deux jours, avec une pause d'enchaînement au milieu
  const known = idx.filter(i => st[i]), fresh = idx.filter(i => !st[i] && i < allowed).slice(0, 2);
  let rev = known.filter(i => st[i].due <= tnum());
  if (!rev.length && !fresh.length) rev = known.slice().sort((a, b) => st[a].step - st[b].step || Math.random() - .5).slice(0, 3);
  return { known, fresh, rev: rev.slice(0, 4).sort((a, b) => a - b), allowed };
}
function hymnCard() {
  const H = D.hymne.lines, P = hymnPlan(), done = logDay().hymne;
  const what = [P.rev.length ? `rappel ${P.rev.length > 1 ? 'des vers' : 'du vers'} ${P.rev.map(i => i + 1).join(', ')}` : '', P.fresh.length ? `${P.fresh.length > 1 ? 'nouveaux vers' : 'nouveau vers'} ${P.fresh.map(i => i + 1).join(' et ')}` : '', P.known.length + P.fresh.length > 1 ? 'enchaînement' : '', 'chant'].filter(Boolean).join(' · ');
  return `<div class="card"><b>Séance du jour</b> ${done ? '<span class="tag" style="color:var(--ok);border-color:var(--ok)">faite ✓</span>' : ''}
    <div class="bar"><i style="width:${Math.round(P.known.length / H.length * 100)}%"></i></div>
    <div class="small mut">${P.known.length} vers sur ${H.length} appris</div>
    <p class="small">Au programme : ${what}. L'app te guide étape par étape et corrige tes réponses.</p>
    <a class="btn primary" style="width:100%" href="#/hymne/go">${done ? 'Refaire une séance' : 'Commencer la séance'} (environ ${3 + P.fresh.length * 3 + P.rev.length} min)</a></div>`;
}
function vHymneGo() {
  const H = D.hymne.lines; if (!H.length) return vHymne();
  const P = hymnPlan(), steps = [];
  for (const i of P.rev) steps.push({ t: 'suite', i });
  for (const i of P.fresh) {
    steps.push({ t: 'intro', i });
    shuffle((H[i].words || []).filter(w => w.ro !== 'thai' && !/^\(/.test(w.fr))).slice(0, 4).forEach(w => steps.push({ t: 'sens', i, w }));
    steps.push({ t: 'rep', i }, { t: 'ordre', i }, { t: 'suite', i });
  }
  const L = [...P.known, ...P.fresh], pairs = L.filter(i => L.includes(i + 1));
  shuffle(pairs).sort((a, b) => (P.fresh.includes(b) || P.fresh.includes(b + 1)) - (P.fresh.includes(a) || P.fresh.includes(a + 1))).slice(0, 4).forEach(i => steps.push({ t: 'lien', i }));
  steps.push({ t: 'chant' });
  startSess();
  ctx = { mode: 'hs', steps, k: 0, errs: {}, fresh: P.fresh, rev: P.rev, upto: Math.max(-1, ...L) + 1 };
  drawH();
}
const HTITLE = { suite: 'De mémoire', intro: 'Découvrir', sens: 'Comprendre', rep: 'Répéter', ordre: "Dans l'ordre", lien: 'Enchaîner', chant: 'Chanter' };
const hymnTokens = () => [...new Set(D.hymne.lines.flatMap(l => toks(l.ro)))];
function drawH() {
  const st = ctx.steps[ctx.k], H = D.hymne.lines, l = st.i != null ? H[st.i] : null;
  ctx.locked = false;
  const head = `${back('#/hymne')}<div class="bar"><i style="width:${Math.round(ctx.k / ctx.steps.length * 100)}%"></i></div><div class="small mut">Hymne · étape ${ctx.k + 1} sur ${ctx.steps.length} · ${HTITLE[st.t]}${st.redo ? ' (on reprend)' : ''}</div>`;
  const next = (t = 'Suivant') => `<button class="primary wide" data-act="hnext">${t}</button>`;
  if (st.t === 'intro') {
    render(`${head}<div class="flash"><div class="mut small">Vers ${st.i + 1}</div><div class="ro">${rz(l.ro)}</div><div class="th" lang="th">${esc(l.th)}</div><div class="fr" style="font-size:1.1rem">${esc(l.fr)}</div>
      ${l.words ? `<div class="words">${l.words.map(w => `<span><b>${rz(w.ro)}</b>${esc(w.fr)}</span>`).join('')}</div>` : ''}</div>
      <div class="row" style="justify-content:center"><button data-act="hsay" data-r="0.85">▶ Écouter</button><button data-act="hsay" data-r="0.65">▶ Lent</button></div>
      <p class="center small mut">Écoute deux fois en suivant le mot à mot. On vérifie les mots juste après.</p>${next()}`, 'hymne');
    return play(l.id, l.th, 0.85);
  }
  if (st.t === 'sens') {
    const mine = new Set(H.flatMap(x => (x.words || []).filter(w => w.ro === st.w.ro).map(w => w.fr)));
    const others = shuffle([...new Set(H.flatMap(x => (x.words || []).map(w => w.fr)))].filter(f => !mine.has(f) && !/^\(/.test(f))).slice(0, 3);
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Vers ${st.i + 1} — que veut dire ce mot ?</div><div class="ro">${esc(st.w.ro)}</div><div class="small mut">${rz(l.ro)}</div></div>
      <div class="opts two">${shuffle([st.w.fr, ...others]).map(f => `<button data-act="hpick" data-ok="${f === st.w.fr ? 1 : 0}">${esc(f)}</button>`).join('')}</div><div id="nx"></div>`, 'hymne');
    return;
  }
  if (st.t === 'rep') {
    render(`${head}<div class="flash"><div class="mut small">Vers ${st.i + 1} — répète avec la voix</div><div class="ro">${rz(l.ro)}</div><div class="small">${esc(l.fr)}</div></div>
      <div class="row" style="justify-content:center"><button data-act="hsay" data-r="0.65">▶ Lent</button><button data-act="hsay" data-r="0.85">▶ Normal</button></div>
      <p class="center small mut">Trois fois à voix haute : d'abord en même temps que la voix, puis seul. Scande en rythme, sans chanter. Enregistre-toi pour comparer.</p>
      ${recRow(l.th)}<div style="height:10px"></div>${next("C'est répété")}`, 'hymne');
    return play(l.id, l.th, 0.65);
  }
  if (st.t === 'ordre') {
    const t = toks(l.ro); let bank; do { bank = shuffle(t); } while (bank.join(' ') === l.ro);
    ctx.bank = bank; ctx.sel = [];
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Vers ${st.i + 1} — remets les mots dans l'ordre</div><div class="fr" style="font-size:1.1rem">${esc(l.fr)}</div><div class="build" id="ans"></div><div id="fb" aria-live="polite"></div></div>
      <div class="bank" id="bank"></div><div class="row" id="bbtn" style="margin-top:12px"><button class="ghost" data-act="bclear">Effacer</button><button class="primary grow" data-act="bcheck" disabled>Valider</button></div><div id="nx"></div>`, 'hymne');
    return drawBuild();
  }
  if (st.t === 'suite') {
    ctx.toks = toks(l.ro); ctx.pos = 0; ctx.miss = 0;
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Vers ${st.i + 1} de mémoire — quel mot vient ensuite ?</div><div class="fr" style="font-size:1.1rem">${esc(l.fr)}</div><div class="build" id="ans"></div><div id="fb" aria-live="polite"></div></div>
      <div class="opts" id="hw"></div><div id="nx"></div>`, 'hymne');
    return drawSuite();
  }
  if (st.t === 'lien') {
    const opts = shuffle([st.i + 1, ...shuffle(H.map((_, j) => j).filter(j => j !== st.i && j !== st.i + 1 && j < Math.max(ctx.upto, 3))).slice(0, 2)]);
    render(`${head}<div class="flash" style="min-height:150px"><div class="mut small">Quel vers vient juste après ?</div><div class="ro" style="font-size:1.25rem">${rz(l.ro)}</div></div>
      <div class="opts">${opts.map(j => `<button data-act="hpick" data-ok="${j === st.i + 1 ? 1 : 0}" data-line="${j}"><b>${esc(H[j].ro)}</b></button>`).join('')}</div><div id="nx"></div>`, 'hymne');
    return;
  }
  // chant
  const A0 = (D.hymne.audio || [])[0], n = ctx.upto, rate = n < H.length ? '0.6' : dayN() < 18 ? '0.8' : '1';
  render(`${head}<div class="card"><b>Chante ${n >= H.length ? "l'hymne en entier" : n > 1 ? `les vers 1 à ${n}` : 'le vers 1'}</b>
      <p class="small">Lance le chœur et chante par-dessus${n < H.length ? ' ; arrête-toi après le vers ' + n : ''}. La mélodie écrase les tons, c'est normal.</p>
      ${H.slice(0, n).map((x, i) => `<p class="small"><span class="mut">${i + 1}.</span> <b style="color:var(--acc)">${esc(dayN() >= 13 && HY()[i] && HY()[i].step >= 2 ? x.ro.split(' ').map(w => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' ') : x.ro)}</b></p>`).join('')}
      ${A0 ? `<audio class="hsong" controls preload="none" src="${esc(A0.file)}" style="width:100%"></audio><div class="chips">${[['0.6', 'Très lent'], ['0.8', 'Lent'], ['1', 'Vitesse réelle']].map(([v, t]) => `<button class="chip ${v === rate ? 'on' : ''}" data-act="hrate" data-v="${v}">${t}</button>`).join('')}</div>` : ''}</div>
    <button class="primary wide" data-act="hfin">J'ai chanté — terminer la séance</button>`, 'hymne');
  document.querySelectorAll('.hsong').forEach(x => { x.preservesPitch = true; x.defaultPlaybackRate = +rate; x.playbackRate = +rate; });
}
function drawSuite() {
  const t = ctx.toks, cur = t[ctx.pos];
  $('#ans').innerHTML = t.slice(0, ctx.pos).map(w => `<span class="word-done">${esc(w)}</span>`).join(' ') || '<span class="mut small">Premier mot ?</span>';
  const pool = shuffle([...new Set([...t, ...hymnTokens()])].filter(w => w !== cur));
  const near = pool.filter(w => t.includes(w)).slice(0, 1), far = pool.filter(w => !near.includes(w)).slice(0, 2 - near.length + 1);
  $('#hw').innerHTML = shuffle([cur, ...near, ...far].slice(0, 4)).map(w => `<button data-act="hword" data-w="${esc(w)}"><b>${esc(w)}</b></button>`).join('');
  $('#hw').className = 'opts two';
}
function hymnErr() { const st = ctx.steps[ctx.k]; ctx.errs[st.i] = (ctx.errs[st.i] || 0) + 1; }
function hymnAgain() { const st = ctx.steps[ctx.k]; if (!st.redo) ctx.steps.splice(Math.min(ctx.steps.length - 1, ctx.k + 3), 0, { ...st, redo: true }); }
function hymnFinish() {
  const st = HY(), touched = new Set([...ctx.fresh, ...ctx.rev]);
  for (const i of touched) {
    const c = st[i] || { step: -1 }, clean = !ctx.errs[i];
    if (st[i] && clean && c.due > tnum()) continue;   // séance refaite en avance : ça ne fait pas monter le vers plus vite
    c.step = !st[i] ? 0 : clean ? Math.min(STEPS.length - 1, c.step + 1) : 0;
    c.due = tnum() + STEPS[c.step]; c.last = Date.now(); st[i] = c;
  }
  markTask('hymne');
  const n = Object.keys(st).length, T = D.hymne.lines.length, bad = [...touched].filter(i => ctx.errs[i]).map(i => i + 1);
  render(`<h1>Séance terminée</h1><div class="card center"><div class="hero"><div class="stat"><div class="num">${n} / ${T}</div><div class="small mut">vers appris</div></div></div>
    <p class="small">${bad.length ? `À consolider : vers ${bad.join(', ')}. ${bad.length > 1 ? 'Ils reviendront' : 'Il reviendra'} demain.` : 'Aucune erreur sur les vers du jour.'} ${n < T ? 'Les prochains vers arrivent selon le programme.' : 'Tu as tous les vers : place au par cœur.'}</p>
    ${sessCard()}${nextUp()}</div>`, 'hymne');
}

/* ----- Carnet : recherche ----- */
function vCarnet() {
  fromDay = 0;
  ctx = { mode: 'carnet', q: ctx.cq || '', dom: ctx.cdom || 'all' };
  render(`<h1>Carnet</h1>
    <input type="search" id="q" aria-label="Chercher dans le carnet" placeholder="Chercher en français ou en thaï romanisé…" value="${esc(ctx.q)}" autocomplete="off" autocapitalize="off">
    <div class="chips" id="chips"></div><div id="res"></div>`, 'carnet');
  drawCarnet();
  $('#q').addEventListener('input', e => { ctx.q = ctx.cq = e.target.value; drawCarnet(); });
}
function drawCarnet() {
  const chips = [['all', 'Tout'], ['learned', 'Déjà appris'], ...Object.entries(D.meta.domains)];
  $('#chips').innerHTML = chips.map(([k, t]) => `<button class="chip ${ctx.dom === k ? 'on' : ''}" data-act="cdom" data-d="${esc(k)}">${esc(t)}</button>`).join('');
  const q = norm(ctx.q);
  let L = D.items.filter(i => ctx.dom === 'all' ? true : ctx.dom === 'learned' ? S.srs[i.id] : i.dom === ctx.dom);
  if (q) {
    L = L.map(i => { const f = norm(i.fr), r = norm(i.ro); const s = f === q || r === q ? 0 : f.startsWith(q) || r.startsWith(q) ? 1 : (' ' + f).includes(' ' + q) || (' ' + r).includes(' ' + q) ? 2 : f.includes(q) || r.includes(q) || (i.th || '').includes(ctx.q.trim()) || norm(i.note).includes(q) ? 3 : 9; return [s, i]; })
      .filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].fr.length - b[1].fr.length).map(x => x[1]);
  }
  const n = L.length; L = L.slice(0, 120);
  $('#res').innerHTML = `<div class="small mut">${n} résultat${n > 1 ? 's' : ''}${n > 120 ? ' (120 affichés)' : ''}</div>` +
    L.map(i => `<div class="entry"><button class="play" data-act="tplay" data-id="${esc(i.id)}" data-th="${esc(i.th)}" aria-label="Écouter">▶</button><div class="t"><div>${esc(i.fr)} ${regTag(i.reg)}</div><span class="ro">${rz(i.ro)}</span><span class="th" lang="th">${esc(i.th)}</span>${i.note ? `<div class="small mut">${esc(i.note)}</div>` : ''}</div><span class="dot ${S.srs[i.id] ? 'on' : ''}" title="${S.srs[i.id] ? 'appris' : 'pas encore vu'}"></span></div>`).join('');
}

/* ----- Culture ----- */
function vCulture(id) {
  if (!id) return render(`${back('#/plus')}<h1>Culture</h1>${D.culture.map(c => `<a class="card" style="display:block;text-decoration:none;color:inherit" href="#/culture/${esc(c.id)}"><b>${esc(c.titre)}</b></a>`).join('') || '<p>Contenu en préparation.</p>'}`, 'plus');
  const c = D.culture.find(x => x.id === id); if (!c) return vCulture();
  render(`${back()}${lvOf('culture', c.id) ? pic(eico(lvOf('culture', c.id)), 'stamp') : ''}<h1 class="center">${esc(c.titre)}</h1><div class="card">${c.texte.split('\n').filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('')}</div><p><button class="primary wide" data-act="cdone" data-id="${esc(c.id)}">${isDone('cult', c.id) ? 'Déjà lue ✓ — retour' : "C'est lu"}</button></p>`, 'today');
}

/* ----- Plus ----- */
function vPlus() {
  fromDay = 0;
  const L = learned().length, mature = learned().filter(i => S.srs[i.id].ivl >= 7).length;
  const days = workedDays();
  render(`<h1>Plus</h1>
    <div class="hero"><div class="stat"><div class="num">${L}</div><div class="small mut">appris sur ${D.items.filter(i => (i.day || 1) <= PROG_DAYS).length}</div></div><div class="stat"><div class="num">${mature}</div><div class="small mut">bien ancrés</div></div><div class="stat"><div class="num">${days}</div><div class="small mut">jours travaillés</div></div></div>
    <div class="card"><div class="task"><a href="#/dial">Tous les dialogues</a><a class="go" href="#/dial">›</a></div><div class="task"><a href="#/culture">Fiches culture</a><a class="go" href="#/culture">›</a></div><div class="task"><a href="#/programme">Le programme des ${PROG_DAYS} jours</a><a class="go" href="#/programme">›</a></div><div class="task"><a href="#/ressources">Quoi regarder et écouter</a><a class="go" href="#/ressources">›</a></div><div class="task"><a href="#/test">Mes tests oraux</a><a class="go" href="#/test">›</a></div>${S.hymneOn ? '' : `<div class="task"><a href="#/hymne">L'hymne national</a><a class="go" href="#/hymne">›</a></div>`}</div>
    <div class="card"><div class="task"><span class="qi k-pass">${ICO('pass')}</span><a href="#/passeport">Passeport : rang, série, trophées</a><a class="go" href="#/passeport">›</a></div><div class="task"><span class="qi k-book">${ICO('repeat')}</span><a href="#/reglages">Réglages<span class="mut small">${S.genre === 'f' ? 'féminin' : 'masculin'} · ${S.cal ? 'intensif' : 'à mon rythme'}${S.hymneOn ? ' · hymne' : ''}</span></a><a class="go" href="#/reglages">›</a></div><div class="task"><span class="qi">${ICO('sun')}</span><a href="#/plan">Mes moments de la journée</a><a class="go" href="#/plan">›</a></div><div class="task"><span class="qi k-ear">${ICO('lotus')}</span><a href="#/apropos">À propos, données et vie privée</a><a class="go" href="#/apropos">›</a></div></div>
    ${accountCard()}
    <h2>Sur ton téléphone</h2>
    <div class="card"><p class="small"><b>Installer l'app.</b> iPhone : dans Safari, touche Partager, puis « Sur l'écran d'accueil ». Android : menu du navigateur, puis « Installer l'application ».</p><p class="small"><b>Sans réseau.</b> Télécharge tout l'audio dans l'appareil pour t'entraîner dans l'avion ou le métro.</p><button data-act="dl">Télécharger l'audio</button> <span id="dlst" class="small mut"></span></div>
    <h2>Passer d'un appareil à l'autre</h2>
    <div class="card"><p class="small">Copie le code sur un appareil, colle-le sur l'autre : ta progression suit.</p>
      <div class="row"><button data-act="exp">Copier ma progression</button><button data-act="imp">Coller une progression</button></div>
      <textarea id="code" aria-label="Code de progression" placeholder="Le code apparaît ou se colle ici" style="margin-top:10px"></textarea></div>
    <p><button class="wide" data-act="share">Faire connaître l'app</button></p>
    <h2>Zone sensible</h2><div class="card"><button class="r0" data-act="reset">Tout remettre à zéro</button></div>`, 'plus');
}
function vProgramme() {
  render(`${back('#/plus')}<h1>Programme</h1>${D.meta.days.map(d => `<div class="card ${d.n < dayN() ? 'done' : ''}"><div class="small mut">Niveau ${d.n}${d.n === dayN() ? ' · en cours' : ''}</div><b>${esc(d.titre)}</b>${d.focus ? `<div class="small">${esc(d.focus)}</div>` : ''}</div>`).join('') || '<p>En préparation.</p>'}`, 'plus');
}
function vRessources() {
  render(`${back('#/plus')}<h1>Regarder et écouter</h1>${(D.meta.ressources || []).map(r => `<div class="card"><b>${esc(r.t)}</b><p class="small">${esc(r.txt)}</p>${r.url ? `<a class="btn" target="_blank" rel="noopener" href="${esc(r.url)}">Ouvrir ↗</a>` : ''}</div>`).join('') || '<p>En préparation.</p>'}`, 'plus');
}

/* ----- Premier lancement : trois écrans, puis directement la première leçon ----- */
function vWelcome(step = 0) {
  document.body.classList.add('play');
  const o = ctx.ob = ctx.ob || { genre: null, cal: false, depart: '', hymne: false }; ctx.obStep = step;
  const dots = `<div class="dots">${[0, 1, 2].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  if (step === 0) return render(`<div class="card pic welcome">${pic('scene-bangkok', 'cover')}<div class="in">
      <div class="kick">Thaï 24</div><h1>Parle thaï en 24 niveaux</h1>
      <div class="task"><span class="qi k-ear">${ICO('ear')}</span><a>Tout à l'oral<span class="mut small">Tu écoutes, tu répètes, tu réponds. Aucun alphabet à déchiffrer.</span></a></div>
      <div class="task"><span class="qi k-tone">${ICO('tone')}</span><a>Les cinq tons, à l'oreille<span class="mut small">Le vrai obstacle du thaï, entraîné tous les jours.</span></a></div>
      <div class="task"><span class="qi k-chat">${ICO('chat')}</span><a>Les phrases de la rue<span class="mut small">Commander, négocier, plaisanter : ce qui se dit vraiment à Bangkok.</span></a></div>
      <div class="task"><span class="qi k-lotus">${ICO('lotus')}</span><a>Gratuit, sans pub, sans compte<span class="mut small">Ta progression reste dans ton appareil.</span></a></div>
      <button class="primary wide" style="margin-top:12px" data-act="ob" data-step="1">Commencer</button>
      <p class="center small" style="margin-bottom:0"><a href="#/compte">J'ai déjà une progression sauvegardée</a></p></div></div>${dots}`, '');
  if (step === 1) return render(`<a class="back" href="#/" data-act="ob" data-step="0">‹ Retour</a><h1>Qui parle ?</h1>
    <p>En thaï, la politesse dépend de la personne qui parle : un homme finit ses phrases par <b class="rom">${rz('khráp')}</b>, une femme par <b class="rom">${rz('khâ')}</b>. L'app adapte les phrases et la voix modèle.</p>
    <div class="opts"><button class="${o.genre === 'm' ? 'sel' : ''}" data-act="obg" data-g="m"><b>${rz('khráp · phǒm')}</b><span>Je parle au masculin</span></button>
      <button class="${o.genre === 'f' ? 'sel' : ''}" data-act="obg" data-g="f"><b>${rz('khâ · chǎn')}</b><span>Je parle au féminin</span></button></div>
    <p class="small mut center">Modifiable à tout moment dans « Plus ».</p>${dots}`, '');
  render(`<a class="back" href="#/" data-act="ob" data-step="1">‹ Retour</a><h1>Ton rythme</h1>
    <div class="opts"><button class="${!o.cal ? 'sel' : ''}" data-act="obr" data-c="0"><b style="font-family:var(--ui)">À mon rythme</b><span>Un niveau s'ouvre quand le précédent est appris. 15 à 30 minutes par jour suffisent.</span></button>
      <button class="${o.cal ? 'sel' : ''}" data-act="obr" data-c="1"><b style="font-family:var(--ui)">Intensif — 24 jours</b><span>Un nouveau niveau chaque jour, quoi qu'il arrive. Compte 60 à 90 minutes par jour.</span></button></div>
    <div class="card"><label for="obd"><b>Tu pars en Thaïlande ?</b> <span class="mut small">facultatif</span></label><p class="small mut">Donne la date : l'app affiche le compte à rebours.</p><input type="date" id="obd" min="${today()}" value="${esc(o.depart)}"></div>
    <label class="card check"><input type="checkbox" id="obh" ${o.hymne ? 'checked' : ''}><span><b>Défi bonus : l'hymne national</b><span class="mut small">Deux vers tous les deux jours, jusqu'à le chanter par cœur.</span></span></label>
    <button class="primary wide" data-act="obgo">C'est parti — première leçon</button>${dots}`, '');
}
/* moments de la journée : facultatif, accessible depuis « Plus » */
function vPlan() {
  const P = S.plan || {};
  render(`${back('#/plus')}<h1>Mes moments</h1>
    <div class="card"><p>On tient bien mieux un programme quand chaque séance est accrochée à un moment précis de la journée.</p><p class="small mut">Complète : « Juste après …, je fais ma séance. »</p></div>
    <div class="card"><p><b>Matin — réviser</b></p><input type="text" id="p1" aria-label="Mon moment du matin" placeholder="ex. après mon café" value="${esc(P.matin || '')}">
      <p><b>Midi — apprendre</b></p><input type="text" id="p2" aria-label="Mon moment du midi" placeholder="ex. après le déjeuner" value="${esc(P.midi || '')}">
      <p><b>Soir — parler</b></p><input type="text" id="p3" aria-label="Mon moment du soir" placeholder="ex. après la douche, avant de dormir" value="${esc(P.soir || '')}"></div>
    <p class="small mut">Les jours chargés, le minimum : les révisions du jour (10 minutes).</p>
    <button class="primary wide" data-act="plansave">Enregistrer</button>`, 'plus');
}
/* réglages du programme */
function vReglages() {
  render(`${back('#/plus')}<h1>Réglages</h1>
    <h2>Apparence</h2><div class="opts two"><button class="${setTheme() === 'sombre' ? 'sel' : ''}" data-act="theme" data-t="sombre"><b style="font-family:var(--ui)">Sombre</b></button><button class="${setTheme() === 'clair' ? 'sel' : ''}" data-act="theme" data-t="clair"><b style="font-family:var(--ui)">Clair</b></button></div>
    <h2>Qui parle</h2><div class="opts two"><button class="${S.genre !== 'f' ? 'sel' : ''}" data-act="setg" data-g="m"><b>${rz('khráp · phǒm')}</b><span>masculin</span></button><button class="${S.genre === 'f' ? 'sel' : ''}" data-act="setg" data-g="f"><b>${rz('khâ · chǎn')}</b><span>féminin</span></button></div>
    <h2>Rythme</h2><div class="opts"><button class="${!S.cal ? 'sel' : ''}" data-act="setr" data-c="0"><b style="font-family:var(--ui)">À mon rythme</b><span>Le niveau suivant s'ouvre quand les mots du niveau en cours sont appris.</span></button><button class="${S.cal ? 'sel' : ''}" data-act="setr" data-c="1"><b style="font-family:var(--ui)">Intensif</b><span>Un nouveau niveau chaque jour.</span></button></div>
    <h2>Départ</h2><div class="card"><label for="setd" class="small mut">Date de ton départ en Thaïlande (facultatif)</label><input type="date" id="setd" value="${esc(S.depart || '')}"></div>
    <h2>Contenu</h2><label class="card check"><input type="checkbox" id="seth" ${S.hymneOn ? 'checked' : ''}><span><b>L'hymne national au programme</b><span class="mut small">Une séance guidée par jour, comptée dans chaque niveau.</span></span></label>
    <label class="card check"><input type="checkbox" id="setm" ${S.mute ? '' : 'checked'}><span><b>Sons du jeu</b><span class="mut small">Les petits sons de bonne et de mauvaise réponse.</span></span></label>`, 'plus');
  $('#setd').onchange = e => { S.depart = e.target.value || null; save(); };
  $('#seth').onchange = e => { S.hymneOn = e.target.checked; if (S.hymneOn) S.hymneFrom = dayN(); save(); vReglages(); };
  $('#setm').onchange = e => { S.mute = !e.target.checked; save(); if (!S.mute) sfx('ok'); };
}
function vCompte() { document.body.classList.add('play'); render(`<a class="back" href="#/">‹ Retour</a><h1>Retrouver ma progression</h1>${accountCard()}<h2>Avec un code, sans service en ligne</h2><div class="card"><p class="small">Sur l'appareil où se trouve ta progression : « Plus », puis « Copier ma progression ». Envoie-toi le code (message, note, mail) et colle-le ici.</p><textarea id="code" aria-label="Code de progression" placeholder="Colle le code ici"></textarea><p style="margin-bottom:0"><button class="primary wide" data-act="imp">Retrouver ma progression avec ce code</button></p></div><p class="small mut">La sauvegarde en ligne est facultative. Elle passe par textdb.online, un service tiers : seuls ton avancement et tes réglages y sont envoyés, sous une clé dérivée de ton identifiant et de ton mot de passe.</p>`, ''); }
function vApropos() {
  render(`${back('#/plus')}<h1>À propos</h1>
    <div class="card"><p><b>Thaï 24</b> est une application gratuite, sans publicité et sans traceur, pour apprendre le thaï parlé quand on parle français.</p><p class="small">Romanisation : système Paiboon+, toujours le même, avec les tons et la longueur des voyelles. Thaï de Bangkok, registre courant, quelques mots d'isan et d'argot signalés comme tels.</p></div>
    <h2>Tes données</h2><div class="card small" style="border-style:solid;box-shadow:var(--sh)">
      <p><b>Par défaut, rien ne quitte ton appareil.</b> Ta progression est rangée dans le navigateur ; tes enregistrements de voix aussi, et ils ne sont jamais envoyés.</p>
      <p><b>Sauvegarde en ligne (facultative).</b> Si tu crées un identifiant dans « Plus », ton avancement et tes réglages sont copiés chez textdb.online, un service tiers de stockage de texte, sans chiffrement. Aucun nom, aucune adresse, aucun enregistrement n'y va. N'utilise pas un mot de passe qui te sert ailleurs.</p>
      <p><b>Test de prononciation (facultatif).</b> Il utilise la dictée de ton téléphone ou de ton navigateur : selon l'appareil, ta voix peut être envoyée à Apple ou à Google pour être transcrite. Le résultat est indicatif, pas une note.</p>
      <p><b>Tout effacer :</b> « Plus », puis « Tout remettre à zéro ».</p></div>
    <h2>Les voix et le contenu</h2><div class="card small" style="border-style:solid;box-shadow:var(--sh)">
      <p>Les voix sont des voix de synthèse. Le ton des mots des exercices de tons a été contrôlé par mesure acoustique ; les phrases ont été vérifiées par transcription automatique.</p>
      <p><b>Le contenu n'a pas encore été relu en entier par une personne dont le thaï est la langue maternelle.</b> Si quelque chose sonne faux, crois d'abord ce que tu entends en Thaïlande, et signale-le.</p>
      <p>Police de la romanisation : Andika (licence libre OFL).</p></div>
    <p><a class="btn" style="width:100%" target="_blank" rel="noopener" href="https://github.com/zfx013/thai-24/issues">Signaler une erreur ↗</a></p>`, 'plus');
}

/* ----- Test oral enregistré (J1, J8, J16, J24), gardé dans l'appareil ----- */
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('thai24', 1); r.onupgradeneeded = () => r.result.createObjectStore('tests'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbPut = async (k, v) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('tests', 'readwrite'); t.objectStore('tests').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
const idbAll = async () => { const db = await idb(); return new Promise((res, rej) => { const o = db.transaction('tests').objectStore('tests'), out = {}; const c = o.openCursor(); c.onsuccess = () => { const x = c.result; if (x) { out[x.key] = x.value; x.continue(); } else res(out); }; c.onerror = () => rej(c.error); }); };
async function vTest() {
  const n = dayN(); let all = {};
  try { all = await idbAll(); } catch (e) { }
  const urls = Object.entries(all).sort((a, b) => a[0] - b[0]).map(([k, b]) => [k, URL.createObjectURL(b)]);
  ctx = { mode: 'test-oral' };
  render(`${back()}<h1>Test oral</h1>
    <div class="card"><p>Enregistre-toi une minute, sans notes, en thaï : présente-toi, dis d'où tu viens, ce que tu aimes, commande un plat, demande un prix. Dis tout ce que tu sais dire.</p><p class="small mut">Le même test revient aux niveaux 1, 8, 16 et 24 : tu entendras ta progression.</p>
      <div class="row"><button class="rec" data-act="trec">● Enregistrer le test du niveau ${n}</button></div></div>
    <h2>Tes enregistrements</h2>
    <div class="card">${urls.map(([k, u]) => `<p class="small">Niveau ${k}</p><audio controls src="${u}" style="width:100%"></audio>`).join('') || '<p class="small mut">Aucun pour l\'instant.</p>'}</div>`, 'today');
}
let trec = null;
async function toggleTest(btn) {
  if (trec && trec.state === 'recording') { trec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = [];
    trec = new MediaRecorder(stream);
    trec.ondataavailable = e => chunks.push(e.data);
    const r = trec; halt(); r.onstop = async () => { stream.getTracks().forEach(t => t.stop()); try { await idbPut(dayN(), new Blob(chunks, { type: r.mimeType })); markTask('test'); } catch (e) { if (!r.quiet) alertBox("L'enregistrement n'a pas pu être sauvegardé."); } if (!r.quiet) vTest(); };
    trec.start(); btn.classList.add('on'); btn.textContent = '■ Terminer';
  } catch (e) { alertBox('Micro indisponible. Autorise le micro pour cette page (il faut une adresse en https ou localhost).'); }
}

/* ----- Boucle d'écoute de ce qui est déjà appris ----- */
async function vBoucle() {
  const L = shuffle(learned()), s = scene;
  render(`${back()}<h1>En fond sonore</h1><div class="flash"><div class="fr" id="lfr"></div><div class="ro" id="lro"></div></div><p class="small mut center">Essaie de dire le thaï avant de l'entendre. Quitte l'écran pour arrêter.</p>`, 'today');
  for (let i = 0; L.length && s === scene; i = (i + 1) % L.length) {
    const it = L[i]; if (!$('#lfr')) break;
    $('#lfr').textContent = it.fr; $('#lro').textContent = '';
    await wait(2500); if (s !== scene) break;
    $('#lro').textContent = it.ro; await play(it.id, it.th); if (s !== scene) break;
    await wait(700); if (s !== scene) break;
    await play(it.id, it.th); if (s !== scene) break;
    await wait(900);
  }
}

/* ---------- actions ---------- */
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role=button][data-act]')) { e.preventDefault(); e.target.click(); } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, it = ctx.q && byId[ctx.q[0]] || ctx.batch && byId[ctx.batch[ctx.i]];
  // tout geste qui lance un son ou change de carte coupe d'abord ce qui joue (et un enregistrement en cours)
  if (!['rec', 'trec', 'asr', 'mute', 'ob', 'obg', 'obr', 'obgo', 'setg', 'setr', 'share', 'theme', 'hrate', 'hreveal', 'bw', 'bdel', 'bclear', 'cdom', 'exp', 'imp', 'dl', 'login', 'logout', 'syncnow', 'plansave', 'reset'].includes(a)) halt();
  const s = scene, c0 = ctx;
  if (a === 'login') {
    const user = $('#aem').value.trim(), pass = $('#apw').value, msg = $('#amsg');
    if (user.length < 3 || pass.length < 4) { msg.textContent = 'Identifiant de 3 caractères et mot de passe de 4 caractères au moins.'; return; }
    b.disabled = true; msg.textContent = '…';
    const had = learned().length;
    if (!S.start) {
      const key = await accountKey(user, pass); let remote;
      try { remote = upgrade(await cloudGet(key)); } catch (x) { msg.textContent = 'Connexion impossible. Vérifie le réseau et réessaie.'; b.disabled = false; return; }
      if (!remote || !remote.start) { msg.textContent = (await cloudAlive()) ? 'Aucune progression trouvée avec cet identifiant et ce mot de passe. Vérifie-les, ou reviens en arrière pour commencer.' : 'Le service de sauvegarde en ligne est en panne : il ne rend plus les progressions. Utilise le code ci-dessous pour passer ta progression d\'un appareil à l\'autre.'; b.disabled = false; return; }
      setAuth({ user, key }); S = remote; applyGenre(); migrate(); localStorage.setItem(KEY, JSON.stringify(S)); location.hash = '#/'; route(); return;
    }
    setAuth({ user, key: await accountKey(user, pass) });
    const found = await syncNow();
    if (found === null) { setAuth(null); msg.textContent = navigator.onLine ? 'Le service de sauvegarde en ligne ne répond pas correctement pour le moment. Ta progression reste dans cet appareil ; pour changer d\'appareil, utilise « Copier ma progression ».' : 'Connexion impossible. Vérifie le réseau et réessaie.'; b.disabled = false; return; }
    vPlus();
    alertBox(found ? `Progression retrouvée : ${learned().length} mots et phrases.` : `Nouveau compte « ${user} » créé${had ? ' avec la progression de cet appareil' : ''}. Si tu avais déjà un compte, vérifie l'identifiant et le mot de passe.`);
    return;
  }
  if (a === 'logout') { setAuth(null); return vPlus(); }
  if (a === 'syncnow') { await syncNow(); return vPlus(); }
  if (a === 'rec') return toggleRec(b);
  if (a === 'asr') return asr(b);
  if (a === 'share') { const d = { title: 'Thaï 24', text: 'Apprendre le thaï à l\'oral, gratuitement : 24 niveaux, les tons à l\'oreille.', url: location.href.split('#')[0] }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(d.url); b.textContent = 'Lien copié ✓'; } } catch (x) { } return; }
  if (a === 'mute') { S.mute = !S.mute; save(); if (!S.mute) sfx('ok'); return vPlus(); }
  if (a === 'tagain') return vTonesGo(ctx.only);
  if (a === 'trec') return toggleTest(b);
  if (a === 'plansave') { S.plan = { matin: $('#p1').value.trim(), midi: $('#p2').value.trim(), soir: $('#p3').value.trim() }; save(); location.hash = '#/'; return; }
  if (a === 'ob') { e.preventDefault(); return vWelcome(+b.dataset.step); }
  if (a === 'obg') { ctx.ob.genre = b.dataset.g; return vWelcome(2); }
  if (a === 'obr') { ctx.ob.depart = $('#obd').value; ctx.ob.hymne = $('#obh').checked; ctx.ob.cal = b.dataset.c === '1'; return vWelcome(2); }
  if (a === 'obgo') {
    const o = ctx.ob; S.start = today(); S.genre = o.genre || 'm'; S.cal = o.cal; S.depart = $('#obd').value || null; S.hymneOn = $('#obh').checked; S.hymneFrom = 1; S.cur = { n: 1, d: today() }; S.plan = S.plan || {};
    save(); applyGenre(); if (location.hash === '#/new') route(); else location.hash = '#/new'; return;
  }
  if (a === 'theme') { localStorage.setItem(THEME, b.dataset.t); setTheme(); return vReglages(); }
  if (a === 'setg') { S.genre = b.dataset.g; save(); applyGenre(); return vReglages(); }
  if (a === 'setr') { const c = b.dataset.c === '1'; if (c !== !!S.cal) { const n = dayN(); if (c) { const d = new Date(); d.setDate(d.getDate() - n + 1); S.start = dstr(d); } else S.cur = { n, d: today() }; S.cal = c; save(); } return vReglages(); }
  if (a === 'myplay') return recUrl && playSrc(recUrl);
  if (a === 'tplay') return play(b.dataset.id, b.dataset.th);
  if (a === 'play' || a === 'slow') { const x = ctx.mode === 'listen' ? byId[ctx.ans] : it; return x && play(x.id, x.th, a === 'slow' ? 0.7 : 1); }
  if (a === 'qpick') {
    if (ctx.locked) { const x = byId[b.dataset.id]; return x && play(x.id, x.th); }   // après la réponse, toucher un choix le fait entendre
    const ok = b.dataset.id === ctx.ans;
    b.classList.add(ok ? 'good' : 'wrong');
    const good = view.querySelector(`.opts [data-id="${CSS.escape(ctx.ans)}"]`); if (good) good.classList.add('good');
    return settle(ok);
  }
  if (a === 'bw') { if (ctx.locked) return; ctx.sel.push(+b.dataset.k); return drawBuild(); }
  if (a === 'bdel') { if (ctx.locked) return; ctx.sel.splice(+b.dataset.n, 1); return drawBuild(); }
  if (a === 'bclear') { if (ctx.locked) return; ctx.sel = []; return drawBuild(); }
  if (a === 'bcheck' && ctx.mode === 'ds') {
    if (ctx.locked) return; ctx.locked = true;
    const l = ctx.d.lines[ctx.steps[ctx.k].j], ok = ctx.sel.map(k => ctx.bank[k]).join(' ') === dtoks(l.ro).join(' ');
    $('#ans').classList.add(ok ? 'good' : 'wrong'); $('#bank').innerHTML = ''; $('#bbtn').innerHTML = '';
    score(ok, 10);
    if (!ok) dialAgain();
    $('#fb').innerHTML = `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Pas encore — la bonne phrase :'}</div><div class="ro" style="font-size:1.2rem">${rz(l.ro)}</div>${ok ? '' : gloss(l)}`;
    $('#nx').innerHTML = `<p class="center small mut">Redis-la à voix haute.</p><button class="primary wide" data-act="dnext">${ok ? 'Suivant' : 'Suivant (on y reviendra)'}</button>`;
    return later(() => play(l.id, l.th));
  }
  if (a === 'dnext') { ctx.k++; return drawD(); }
  if (a === 'dsay') { const st = ctx.steps[ctx.k], L = ctx.d.lines, l = st.t === 'reply' && !ctx.locked ? L[st.j - 1] : L[st.j]; return l && play(l.id, l.th, +b.dataset.r); }
  if (a === 'dpick') {
    if (ctx.locked) return; ctx.locked = true;
    const st = ctx.steps[ctx.k], l = ctx.d.lines[st.j], ok = b.dataset.ok === '1';
    score(ok, 5);
    b.classList.add(ok ? 'good' : 'wrong'); const g = view.querySelector('[data-ok="1"]'); if (g) g.classList.add('good');
    if (!ok) dialAgain();
    $('#fb').innerHTML = st.t === 'comp' ? `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Raté'}</div><div class="small">${esc(l.fr)}</div>${gloss(l)}`
      : `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Raté — ta réplique :'}</div><div class="ro" style="font-size:1.2rem">${rz(l.ro)}</div><div class="small">${esc(l.fr)}</div>`;
    $('#nx').innerHTML = `<p class="center small mut">${st.t === 'comp' ? 'Regarde le mot à mot.' : 'Dis ta réplique à voix haute.'}</p><button class="primary wide" data-act="dnext">${ok ? 'Suivant' : 'Suivant (on y reviendra)'}</button>`;
    if (st.t === 'reply') later(() => play(l.id, l.th));
    return;
  }
  if (a === 'bcheck' && ctx.mode === 'hs') {
    if (ctx.locked) return; ctx.locked = true;
    const l = D.hymne.lines[ctx.steps[ctx.k].i], ok = ctx.sel.map(k => ctx.bank[k]).join(' ') === l.ro;
    $('#ans').classList.add(ok ? 'good' : 'wrong'); $('#bank').innerHTML = ''; $('#bbtn').innerHTML = '';
    score(ok, 10);
    if (!ok) { hymnErr(); hymnAgain(); }
    $('#fb').innerHTML = `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Pas encore — le bon ordre :'}</div><div class="ro" style="font-size:1.2rem">${rz(l.ro)}</div>`;
    $('#nx').innerHTML = `<p class="center small mut">Redis-le à voix haute.</p><button class="primary wide" data-act="hnext">${ok ? 'Suivant' : 'Suivant (on y reviendra)'}</button>`;
    return play(l.id, l.th, 0.85);
  }
  if (a === 'hsay') { const l = D.hymne.lines[ctx.steps[ctx.k].i]; return play(l.id, l.th, +b.dataset.r); }
  if (a === 'hnext') { ctx.k++; return drawH(); }
  if (a === 'hfin') return hymnFinish();
  if (a === 'hpick') {
    if (ctx.locked) { if (b.dataset.line) { const l = D.hymne.lines[+b.dataset.line]; play(l.id, l.th, 0.85); } return; }
    ctx.locked = true; const ok = b.dataset.ok === '1', k0 = ctx.k;
    score(ok, 5);
    b.classList.add(ok ? 'good' : 'wrong'); const g = view.querySelector('[data-ok="1"]'); if (g) g.classList.add('good');
    const fl = view.querySelector('.flash'); if (fl) fl.insertAdjacentHTML('beforeend', `<div class="verdict ${ok ? 'ok' : 'ko'}" role="status">${ok ? 'Juste ✓' : 'Raté'}</div>`);
    if (ctx.steps[ctx.k].t === 'lien') { const l = D.hymne.lines[ctx.steps[ctx.k].i + 1]; play(l.id, l.th, 0.85); }
    if (ok && ctx.steps[ctx.k].t === 'sens') { setTimeout(() => { if (ctx !== c0 || ctx.k !== k0) return; halt(); ctx.k++; drawH(); }, 700); return; }
    if (!ok) { if (ctx.steps[ctx.k].t === 'lien') hymnErr(); hymnAgain(); }
    $('#nx').innerHTML = `<div style="height:10px"></div><button class="primary wide" data-act="hnext">${ok ? 'Suivant' : 'Suivant (on y reviendra)'}</button>`;
    return;
  }
  if (a === 'hword') {
    if (ctx.locked) return;
    if (b.dataset.w !== ctx.toks[ctx.pos]) { b.classList.add('wrong'); b.disabled = true; if (!b.dataset.c) { b.dataset.c = 1; ctx.miss++; score(false); } return; }
    if (++ctx.pos < ctx.toks.length) return drawSuite();
    ctx.locked = true; const l = D.hymne.lines[ctx.steps[ctx.k].i], m = ctx.miss;
    if (m) { hymnErr(); addXp(5); } else score(true, 15);
    if (m >= 2) hymnAgain();
    $('#ans').innerHTML = `<span class="ro" style="font-size:1.2rem">${rz(l.ro)}</span>`; $('#hw').innerHTML = '';
    $('#fb').innerHTML = `<div class="verdict ${m ? 'ko' : 'ok'}">${m ? `${m} hésitation${m > 1 ? 's' : ''}` : 'Sans faute ✓'}</div>`;
    $('#nx').innerHTML = `<p class="center small mut">Redis le vers en entier, à voix haute.</p><button class="primary wide" data-act="hnext">${m >= 2 && !ctx.steps[ctx.k].redo ? 'Suivant (on y reviendra)' : 'Suivant'}</button>`;
    return play(l.id, l.th, 0.85);
  }
  if (a === 'bcheck') {
    if (ctx.locked) return;
    const ok = ctx.sel.map(k => ctx.bank[k]).join(' ') === byId[ctx.ans].ro;
    $('#ans').classList.add(ok ? 'good' : 'wrong'); $('#bank').innerHTML = ''; $('#bbtn').innerHTML = '';
    return settle(ok);
  }
  if (a === 'qnext') {
    const id = ctx.q.shift();
    if (ctx.okLast) { ctx.done++; if (ctx.mode === 'test') ctx.learn.count++; } else { ctx.miss = (ctx.miss || 0) + 1; ctx.q.splice(Math.min(3, ctx.q.length), 0, id); }
    return drawFlash();
  }
  if (a === 'pnext') {
    if (++ctx.i < ctx.batch.length) return drawPresent();
    ctx = { learn: ctx.learn, mode: 'test', q: shuffle(ctx.batch), total: ctx.batch.length, done: 0, miss: 0 };
    return drawFlash();
  }
  if (a === 'stopnew') { markNew(); location.hash = home(); return; }
  if (a === 'pick' || a === 'tpick') {
    if (ctx.locked) { if (a === 'tpick') { const w = ctx.set.items.find(o => o.id === b.dataset.id); if (w) play(tfile(w.id), w.th); } return; }   // après la réponse, toucher un mot le rejoue
    ctx.locked = true;
    const ok = b.dataset.id === ctx.ans; if (ok) ctx.ok++;
    score(ok, 5);
    b.classList.add(ok ? 'good' : 'wrong');
    const good = view.querySelector(`[data-id="${CSS.escape(ctx.ans)}"]`); if (good) good.classList.add('good');
    if (a === 'tpick') { $('#fb').innerHTML = `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Raté — c\'était : ' + rz(ctx.it.ro)}</div>`; S.tones.n++; if (ok) { S.tones.ok++; S.tones.miss[ctx.set.id] = Math.max(0, (S.tones.miss[ctx.set.id] || 0) - 1); } else S.tones.miss[ctx.set.id] = (S.tones.miss[ctx.set.id] || 0) + 1; save(); }
    else { const x = byId[ctx.ans]; $('#fb').innerHTML = `<div class="verdict ${ok ? 'ok' : 'ko'}">${ok ? 'Juste ✓' : 'Raté'}</div><div class="ro">${rz(x.ro)}</div><div class="small">${esc(x.fr)}</div>`; if (!ok) grade(x.id, 0); }
    // juste : on enchaîne ; faux : on écoute la différence, puis on passe quand on veut
    if (ok) { const i0 = ctx.i; setTimeout(() => { if (ctx !== c0 || ctx.i !== i0) return; halt(); ctx.i++; a === 'pick' ? drawListen() : drawTone(); }, 800); return; }
    $('#nx').innerHTML = `<p class="center small mut">${a === 'tpick' ? 'Écoute la différence : le bon, puis ton choix. Touche un mot pour le réentendre.' : 'Réécoute, puis continue.'}</p><button class="primary wide" data-act="qgo">Suivant</button>`;
    if (a === 'tpick') { const w = ctx.set.items.find(o => o.id === b.dataset.id); await wait(380); if (s !== scene) return; if (!(await play(ctx.file, ctx.it.th)) || s !== scene) return; await wait(350); if (s !== scene) return; play(tfile(w.id), w.th); }
    else { const x = byId[ctx.ans]; later(() => play(x.id, x.th)); }
    return;
  }
  if (a === 'qgo') { ctx.i++; return ctx.mode === 'listen' ? drawListen() : drawTone(); }
  if (a === 'tq') return play(ctx.file, ctx.it.th);
  if (a === 'dplay') { const l = ctx.d.lines[+b.dataset.i]; return play(l.id, l.th); }
  if (a === 'dall') { for (const l of ctx.d.lines) { await play(l.id, l.th); if (s !== scene) return; await wait(400); if (s !== scene) return; } return; }
  if (a === 'dhide') { ctx.hide = !ctx.hide; return drawDial(); }
  if (a === 'hmode') return vHymne(b.dataset.m);
  if (a === 'hplay') { const l = D.hymne.lines[+b.dataset.i]; return play(l.id, l.th, 0.85); }
  if (a === 'hall') { for (const l of D.hymne.lines) { await play(l.id, l.th, 0.85); if (s !== scene) return; await wait(300); if (s !== scene) return; } return; }
  if (a === 'hrate') { document.querySelectorAll('.hsong').forEach(x => { x.preservesPitch = true; x.playbackRate = +b.dataset.v; x.defaultPlaybackRate = +b.dataset.v; }); document.querySelectorAll('[data-act=hrate]').forEach(x => x.classList.toggle('on', x === b)); return; }
  if (a === 'hreveal') { b.textContent = b.dataset.ro; return; }
  if (a === 'cdone') { if (!isDone('cult', b.dataset.id)) { addXp(15); sfx('star'); } setDone('cult', b.dataset.id); if (dayMeta().culture === b.dataset.id) markTask('cult'); location.hash = home(); return; }
  if (a === 'cdom') { ctx.dom = ctx.cdom = b.dataset.d; return drawCarnet(); }
  if (a === 'exp') { const c = btoa(unescape(encodeURIComponent(JSON.stringify(S)))); $('#code').value = c; try { await navigator.clipboard.writeText(c); b.textContent = 'Copié ✓'; } catch (x) { $('#code').select(); } return; }
  if (a === 'imp') {
    try { const s = upgrade(JSON.parse(decodeURIComponent(escape(atob($('#code').value.replace(/\s+/g, '')))))); if (!s) throw 0; if ((s.updated || 0) < (S.updated || 0) && !confirm('Ce code est plus ancien que la progression de cet appareil. Remplacer quand même ?')) return; const fresh = !S.start; S = s; applyGenre(); migrate(); save(); b.textContent = 'Importé ✓'; if (fresh) { location.hash = '#/'; route(); } }
    catch (x) { alertBox('Code invalide : colle le code complet copié depuis l\'autre appareil.'); } return;
  }
  if (a === 'reset') {
    if (!confirm(A ? 'Effacer toute ta progression, sur cet appareil et dans la sauvegarde en ligne ?' : 'Effacer toute ta progression et tes enregistrements sur cet appareil ?')) return;
    clearTimeout(pushTimer);
    if (A) { try { await cloudPut(A.key, {}); } catch (x) { } setAuth(null); }
    try { const db = await idb(); db.transaction('tests', 'readwrite').objectStore('tests').clear(); } catch (x) { }
    localStorage.removeItem(KEY); S = load(); applyGenre(); location.hash = '#/'; route(); return;
  }
  if (a === 'dl') {
    const ids = [...D.items.map(i => afile(i.id)), ...D.tones.sets.flatMap(s => s.items.flatMap(i => [i.id, i.id + '.f'])), ...D.dialogues.flatMap(d => d.lines.map(l => afile(l.id))), ...D.hymne.lines.map(l => l.id)];
    const st = $('#dlst'); let n = 0, ko = 0; b.disabled = true;
    try { const c = await caches.open('thai24-audio-v3'); for (const id of ids) { try { const u = `audio/${id}.m4a`; if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); else ko++; } } catch (x) { ko++; } st.textContent = `${++n} / ${ids.length}`; } st.textContent = ko ? `Terminé, ${ko} fichiers manquants` : 'Audio disponible hors ligne ✓'; }
    catch (x) { st.textContent = 'Téléchargement impossible dans ce navigateur.'; }
    b.disabled = false; return;
  }
});

/* ---------- routeur ---------- */
function route() {
  const [, p, arg, arg2] = (location.hash || '#/').split('/');
  document.body.classList.toggle('play', ['rev', 'new', 'ecoute', 'test'].includes(p) || (p === 'tons' && arg === 'go') || (p === 'sons' && !!arg) || (p === 'dial' && arg2 === 'go') || (p === 'hymne' && arg === 'go'));
  halt();
  if (!S.start && p !== 'compte') { const k0 = { ob: ctx.ob }; ctx = k0; return vWelcome(0); }
  const keep = { cq: ctx.cq, cdom: ctx.cdom }; ctx = keep;
  ({ '': vToday, rev: vRev, new: () => vNew(arg), parcours: vParcours, passeport: vPasseport, jour: () => vJour(arg), ecoute: vListen, tons: () => arg === 'go' ? vTonesGo() : vTones(), sons: () => arg ? vTonesGo([arg]) : vSons(), dial: () => arg ? vDial(arg, arg2 === 'go') : vDialList(), hymne: () => arg === 'go' ? vHymneGo() : vHymne(), carnet: vCarnet, test: vTest, boucle: vBoucle, plan: vPlan, culture: () => vCulture(arg), plus: vPlus, reglages: vReglages, apropos: vApropos, compte: vCompte, programme: vProgramme, ressources: vRessources }[p || ''] || vToday)();
}
window.addEventListener('hashchange', route);
loadData().then(route).then(() => syncNow()).then(() => { if (A && (location.hash || '#/') === '#/') route(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
