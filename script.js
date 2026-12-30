/* ====== SETTINGS ======
   1) Paste your Firebase web-app config below (see the setup steps) so ALL students see the same data.
   2) Until you do, the site runs in DEMO mode: data stays on this device only, and the admin password is ADMIN_PASS. */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDoprMVKZLwMF4qJ4Qhu0Wj5U0F1A63zXA',
  authDomain: 'focus-osis-database.firebaseapp.com',
  projectId: 'focus-osis-database',
  appId: '1:320030191601:web:dd473bc6d6b2c53f3d9e50'
};
const ADMIN_PASS = 'focus123'; // demo mode only; with Firebase you log in with an email + password instead
/* ====================== */
const LOCAL = FIREBASE_CONFIG.apiKey.startsWith('YOUR_');
const $ = s => document.querySelector(s);
const KEY = 'focus_db_v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const COLORS = ['#6b8b57','#3f5a35','#a8873f','#7f9a6c','#8a7a4a'];
const colorOf = id => COLORS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const fmt = d => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'}) : '';

function seed() {
  return {
    lomba: [
      {id:'l1', judul:'Math Olympiad', kat:'akademik', deadline:'2027-01-20', desc:'School-level selection for grades 10-12.', img:'', ic:''},
      {id:'l2', judul:'Scientific Writing Contest', kat:'akademik', deadline:'2027-02-05', desc:'Theme: innovation for a greener campus.', img:'', ic:''},
      {id:'l3', judul:'Inter-Class Futsal', kat:'non', deadline:'2027-01-30', desc:'Teams of up to 8 players.', img:'', ic:''},
      {id:'l4', judul:'Poster Design Contest', kat:'non', deadline:'2027-02-12', desc:'Entries may be digital or hand-drawn.', img:'', ic:''}
    ],
    prestasi: [
      {id:'p1', judul:'1st Place Science Olympiad', tahun:'2026', desc:'City level', img:''},
      {id:'p2', judul:"2nd Place Girls' Basketball", tahun:'2026', desc:'Provincial level', img:''},
      {id:'p3', judul:'Best Performer, School Choir', tahun:'2025', desc:'Student arts festival', img:''}
    ],
    event: [
      {id:'e0', judul:'Welcome Back Day', tanggal:'2026-11-20', tempat:'Main courtyard', desc:'Games and refreshments to welcome students back.', img:''},
      {id:'e1', judul:'FOCUS Arts Night', tanggal:'2027-01-24', tempat:'School hall', desc:'An evening of music, dance, and theatre performed by students.', img:''},
      {id:'e2', judul:'Campus Clean-Up Day', tanggal:'2027-02-07', tempat:'Main field', desc:'All students are invited to take part. Gloves will be provided.', img:''}
    ],
    notices: [
      {id:'n1', judul:'Student Council Meeting', desc:'All class representatives are invited to the monthly meeting on Friday after school, in the Student Council room.', pin:'yes', until:'', ts: Date.now(), img:''},
      {id:'n2', judul:'Library Hours Extended', desc:'The library will stay open until 5 PM during the exam period.', pin:'no', until:'', ts: Date.now() - 86400000, img:''},
      {id:'n3', judul:'Lost and Found', desc:'Several items have been collected near the main field. Please check at the front office.', pin:'no', until:'', ts: Date.now() - 2 * 86400000, img:''}
    ],
    aspirasi: [], daftar: [], batches: {
      b1: {id:'b1', judul:'Batch of 2027', tahun:'2027', kat:'current', desc:'The students of today. Their story is still being written.', n:0, photos:[]},
      b2: {id:'b2', judul:'Batch of 2025', tahun:'2025', kat:'alumni', desc:'The graduating class of 2025, remembered for their school spirit and their memorable class trip.', n:0, photos:[]}
    }, recaps: {e0: {headline:'A warm welcome for the new semester', story:'The Student Council welcomed students back with a day of friendly games and refreshments in the main courtyard. Participation exceeded expectations, with every grade level taking part in the inter-class tug-of-war.\nThe day closed with a shared clean-up effort. The Student Council thanks everyone who attended, volunteered, and helped set up.', quote:'A great start to the semester.', photos:[]}}
  };
}
let db = LOCAL ? (JSON.parse(localStorage.getItem(KEY) || 'null') || seed()) : {lomba: [], prestasi: [], event: [], recaps: {}, batches: {}, aspirasi: [], daftar: []};
db.batches ||= {}; db.recaps ||= {}; db.students ||= []; db.council ||= [];
if (!db.notices) db.notices = LOCAL ? seed().notices : [];
if (LOCAL && !db.students.length) db.students.push({id: 's1', name: 'Demo Student', username: 'student', password: 'student123'});
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db, (k, v) => k === 'recap' ? undefined : v)); return true; } catch (e) { alert('Storage is full. Delete old items or use fewer or smaller photos.'); return false; } };
let admin = false;
let recapPhotos = [], studs = [], winners = [], moreP = [], coverIdx = 0;
let kat = 'akademik', aspKat = 'Facilities', pendingImg = null;

/* ---- data layer: same calls for demo mode and Firebase ---- */
let ready = LOCAL, put, remove, putAlbum, removeAlbum, getPhotos, getStudents, addRec, getCooldown, sendOpinion, loginStudent, loginAdmin, signOutAll, importStudents, removeStudent;
const CD = 14 * 24 * 60 * 60 * 1000; // opinion cooldown: 14 days
const coverOf = r => r.cover || (r.photos && (r.photos[r.ci || 0] || r.photos[0]) && (r.photos[r.ci || 0] || r.photos[0]).src) || '';
const pick = (ph, r) => (ph[r.ci || 0] || ph[0] || {}).src || coverOf(r);
const emp = m => `<p class="empty">${ready ? m : 'Loading the latest…'}</p>`;
const rebuild = () => { db.event.forEach(e => e.recap = db.recaps[e.id]); render(); };
const run = async fn => { try { await fn(); return true; } catch (e) { console.error(e); alert(e.code === 'permission-denied' ? (admin ? 'The server refused this change even though you are logged in. Please check that your Firestore rules are up to date (all collections in firestore.rules) and that the admin email in the rules matches your login email.' : 'You don’t have permission to do that. Please log in as admin.') : 'Something went wrong. Please check your connection and try again.'); return false; } };

/* ---- announcement board: notes appear as you scroll ---- */
const seenNotes = new Set();
const noteObs = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); seenNotes.add(e.target.dataset.nid); noteObs.unobserve(e.target); } }), {threshold: .15}) : null;
const watchNotes = () => document.querySelectorAll('.note:not(.in)').forEach(el => noteObs ? noteObs.observe(el) : el.classList.add('in'));

/* ---- login gate, student session ---- */
const STUDENT_DOMAIN = '@students.focus.app'; // students log in with a username; Firebase needs an email, so we build one from it
const toEmail = u => u.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') + STUDENT_DOMAIN;
let me = null, gAdmin = false;
const setMe = m => {
  me = m; admin = !!m && m.role === 'admin';
  document.body.classList.toggle('gated', !m);
  document.body.classList.toggle('admin', admin);
  $('#wname').textContent = m ? `Welcome, ${m.name}!` : 'Welcome!';
  $('#whoami').textContent = m ? m.name : '';
  if (!m) { gAdmin = false; drawGate(true); go('home'); }
};
const gateMsg = t => { $('#gerr').innerHTML = `<div class="ok bad">${esc(t)}</div>`; };
function drawGate(keepMsg) {
  const hideU = gAdmin && LOCAL;
  $('#gtitle').textContent = gAdmin ? 'Admin login' : 'Student login';
  $('#gulab').textContent = gAdmin ? 'Email' : 'Username';
  $('#gu').type = gAdmin ? 'email' : 'text';
  $('#gulab').hidden = $('#gu').hidden = hideU;
  $('#gmode').textContent = gAdmin ? 'Back to student login' : 'Admin login';
  if (!keepMsg) $('#gerr').innerHTML = '';
}
$('#gmode').onclick = () => { gAdmin = !gAdmin; drawGate(); };
if (LOCAL) { $('#ghint').hidden = false; $('#ghint').textContent = 'Demo mode: student login is “student” / “student123”. Admin: use the ADMIN_PASS from script.js.'; }
$('#gform').addEventListener('submit', async e => {
  e.preventDefault();
  const u = $('#gu').value, p = $('#gp').value, btn = $('#gbtn');
  if (!p || (!(gAdmin && LOCAL) && !u.trim())) return gateMsg(`Please enter your ${gAdmin ? 'email' : 'username'} and password.`);
  btn.disabled = true; btn.textContent = 'Logging in…'; $('#gerr').innerHTML = '';
  try { await (gAdmin ? loginAdmin(u, p) : loginStudent(u, p)); $('#gp').value = ''; }
  catch (err) {
    console.error(err); const c = err.code || '';
    gateMsg(c === 'auth/too-many-requests' ? 'Too many attempts. Please wait a few minutes and try again.' : c === 'auth/network-request-failed' ? 'Network error. Please check your connection.' : c === 'auth/operation-not-allowed' ? 'Email/Password sign-in is not enabled in Firebase (Authentication, Sign-in method).' : gAdmin ? 'Wrong email or password.' : 'Wrong username or password.');
  }
  btn.disabled = false; btn.textContent = 'Log in';
});

/* ---- admin: student accounts ---- */
const parseRoster = txt => {
  const rows = [], bad = [];
  txt.split(/\r?\n/).map(l => l.replace(/[\t;]/g, ',').trim()).filter(Boolean).forEach(l => {
    const p = l.split(','), password = (p.pop() || '').trim(), username = (p.pop() || '').trim().toLowerCase(), name = p.join(',').trim();
    if (username === 'username' && password.toLowerCase() === 'password') return; // header line
    if (name && /^[a-z0-9._-]{3,30}$/.test(username) && password.length >= 6) rows.push({name, username, password}); else bad.push(l);
  });
  return {rows, bad};
};
function drawStuList() {
  const el = $('#stuList'); if (!el) return;
  const q = (($('#stuSearch') || {}).value || '').toLowerCase();
  const l = db.students.filter(x => (x.name + ' ' + x.username).toLowerCase().includes(q));
  el.innerHTML = l.length ? `<table><tr><th>Name</th><th>Username</th><th></th></tr>${l.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.username)}</td><td><button class="btn s del2" data-act="rmStudent" data-id="${x.id}">Remove</button></td></tr>`).join('')}</table>` : '<p class="empty">No student accounts yet.</p>';
  $('#stuCount').textContent = db.students.length;
}
function openStudents() {
  openModal(`<h2 class="title" style="font-size:1.5rem">Student accounts (<span id="stuCount">0</span>)</h2>
  <p class="fnote" style="margin-top:6px">Paste one student per line as <b>Full name, username, password</b>. Usernames use letters, numbers, dots, dashes or underscores. Passwords need at least 6 characters.</p>
  <textarea id="impTxt" placeholder="Aisyah Putri, aisyah.putri, focus2027&#10;Budi Santoso, budi.santoso, focus2027"></textarea>
  <button class="btn" data-act="doImport">Create accounts</button><div id="impOut"></div>
  <h3 class="fsec">Existing accounts</h3><input id="stuSearch" placeholder="Search by name or username"><div id="stuList"></div>`);
  drawStuList();
}
if (LOCAL) {
  $('#demo').hidden = false;
  put = async (c, o) => { const {recap, ...d} = o; const i = db[c].findIndex(x => x.id === d.id); if (i < 0) db[c].push(d); else db[c][i] = d; save(); rebuild(); };
  remove = async (c, id) => { db[c] = db[c].filter(x => x.id !== id); save(); rebuild(); };
  putAlbum = async (c, id, r) => { db[c][id] = {...r, n: r.photos.length, ns: (r.students || []).length}; if (!save()) throw new Error('storage'); rebuild(); };
  removeAlbum = async (c, id) => { delete db[c][id]; save(); rebuild(); };
  getPhotos = async (c, id) => (db[c][id] && db[c][id].photos) || [];
  getStudents = async id => (db.batches[id] && db.batches[id].students) || [];
  getCooldown = async () => !me ? 0 : Math.max(0, (+localStorage.getItem('focus_cd_' + me.uid) || 0) + CD - Date.now());
  sendOpinion = async o => { db.aspirasi.unshift(o); if (!save()) throw new Error('storage'); localStorage.setItem('focus_cd_' + me.uid, String(Date.now())); };
  addRec = async (c, o) => { db[c].unshift(o); if (!save()) throw new Error('storage'); };
  const startLocal = m => { sessionStorage.setItem('focus_me', JSON.stringify(m)); setMe(m); rebuild(); };
  loginStudent = async (u, p) => { const x = db.students.find(t => t.username === u.trim().toLowerCase() && t.password === p); if (!x) throw {code: 'auth/invalid-credential'}; startLocal({role: 'student', uid: x.id, name: x.name}); };
  loginAdmin = async (_, p) => { if (p !== ADMIN_PASS) throw {code: 'auth/invalid-credential'}; startLocal({role: 'admin', uid: 'admin', name: 'Admin'}); };
  signOutAll = async () => { sessionStorage.removeItem('focus_me'); setMe(null); };
  importStudents = async (rows, step) => {
    const res = {created: 0, existing: 0, failed: []};
    rows.forEach((r, i) => { step(i + 1, rows.length); const x = db.students.find(t => t.username === r.username);
      if (!x) { db.students.push({id: uid(), ...r}); res.created++; } else if (x.password === r.password) { x.name = r.name; res.existing++; } else res.failed.push({...r, code: 'exists'}); });
    save(); return res;
  };
  removeStudent = async id => { db.students = db.students.filter(x => x.id !== id); save(); };
}

function go(v) {
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === v));
  render(); window.scrollTo({top: 0});
  if (v === 'aspirasi') refreshCooldown();
}
const adm = (t, id) => `<div class="adm"><button data-act="edit" data-t="${t}" data-id="${id}">Edit</button><button class="del" data-act="del" data-t="${t}" data-id="${id}">Delete</button></div>`;
const pic = x => x.img ? `<img src="${x.img}" alt="${esc(x.judul)}">` : `<div class="pt">${esc(x.judul)}</div>`;

function render() {
  $('#kat').innerHTML = ['Facilities','Activities','Academics','Other'].map(k => `<button class="chip ${k === aspKat ? 'on' : ''}" data-k="${k}">${k}</button>`).join('');
  $('#pList').innerHTML = db.prestasi.map(p => { const w = p.winners || [];
    return `<div class="exh"><button class="frame" data-act="achv" data-id="${p.id}" aria-label="View details: ${esc(p.judul)}">${p.img ? `<img src="${p.img}" alt="${esc(p.judul)}">` : `<div class="pt noimg">${esc(p.judul)}</div>`}</button>
    <div class="plaque"><b>${esc(p.judul)}</b><small>${esc(p.tahun)} · ${esc(p.desc)}</small></div>
    ${w.length ? `<div class="wmini">${w.slice(0, 4).map(x => `<img src="${x.src}" alt="">`).join('')}${w.length > 4 ? `<span>+${w.length - 4}</span>` : ''}</div>` : ''}${adm('prestasi', p.id)}</div>`; }).join('') || emp('No achievements have been published yet.');
  const dir = directory().sort((a, b) => (b.list.length - a.list.length) || a.key.localeCompare(b.key)); // most achievements first
  $('#sList').innerHTML = dir.map(({key, info, list}) => stuCard(info, `data-act="person" data-key="${esc(key)}"`, `${info.cls ? `<span class="scls">Class ${esc(info.cls)}</span>` : ''}<span class="scls">${list.length} achievement${list.length === 1 ? '' : 's'}</span><span class="sbadge ${info.status === 'alumni' ? 'alumni' : 'current'}">${info.status === 'alumni' ? 'Alumni' : 'Current student'}</span>`)).join('') || emp('Students will appear here once winners are added to an achievement.');
  const ls = db.lomba.filter(l => l.kat === kat);
  $('#lList').innerHTML = ls.map(l => `<div><button class="poster" data-act="open" data-id="${l.id}"><span class="klik">Register</span>
    <div class="pic" style="background:${colorOf(l.id)}">${pic(l)}</div><h3>${esc(l.judul)}</h3><small>Register by ${fmt(l.deadline)}</small></button>${adm('lomba', l.id)}</div>`).join('') || emp('No competitions are listed in this category yet.');
  const t0 = today();
  const up = db.event.filter(e => e.tanggal >= t0 && !e.recap).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const past = db.event.filter(e => e.tanggal < t0 || e.recap).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  $('#eList').innerHTML = up.map(e => { const d = new Date(e.tanggal + 'T00:00:00');
    return `<div class="ev"><div class="date"><b>${d.getDate()}</b>${d.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</div>
    <div><h3>${esc(e.judul)}</h3><p>Venue: ${esc(e.tempat)}</p><p>${esc(e.desc)}</p>${e.img ? `<img src="${e.img}" alt="${esc(e.judul)}">` : ''}${adm('event', e.id)}</div></div>`; }).join('') || emp('No upcoming events have been announced.');
  $('#rList').innerHTML = past.map(e => { const cv = e.recap ? coverOf(e.recap) : '';
    const body = e.recap
      ? `<button class="mag" style="--c:${colorOf(e.id)}" data-act="mag" data-id="${e.id}" aria-label="Open recap: ${esc(e.judul)}">${cv ? `<img src="${cv}" alt="">` : ''}<span class="mast">FOCUS</span><span class="badge">Recap</span><h3>${esc(e.judul)}<br><small>${fmt(e.tanggal)}</small></h3></button>`
      : `<div class="mag soon"><span class="mast" style="opacity:.5">FOCUS</span><h3>${esc(e.judul)}<br><small>Recap coming soon</small></h3></div>`;
    return `<div>${body}<div class="adm"><button data-act="recap" data-id="${e.id}">${e.recap ? 'Edit recap' : 'Add recap'}</button>${e.recap ? `<button class="del" data-act="delrecap" data-id="${e.id}">Delete recap</button>` : ''}</div>${adm('event', e.id)}</div>`; }).join('') || emp('No recaps have been published yet.');
  const bcard = b => { const cv = coverOf(b), n = b.n || (b.photos ? b.photos.length : 0), ns = b.ns || (b.students ? b.students.length : 0);
    return `<div><button class="album" data-act="batch" data-id="${b.id}"><span class="acover" style="--c:${colorOf(b.id)}">${cv ? `<img src="${cv}" alt="">` : `<b>${esc(b.tahun || '')}</b>`}</span><span class="abody"><b>${esc(b.judul)}</b><small>${esc(b.tahun)} · ${n} photo${n === 1 ? '' : 's'}${ns ? ` · ${ns} student${ns === 1 ? '' : 's'}` : ''}</small></span></button>
    <div class="adm"><button data-act="editbatch" data-id="${b.id}">Edit</button><button class="del" data-act="delbatch" data-id="${b.id}">Delete</button></div></div>`; };
  const bs = Object.values(db.batches), byYear = (a, b) => String(b.tahun).localeCompare(String(a.tahun));
  $('#bCur').innerHTML = bs.filter(b => b.kat === 'current').sort(byYear).map(bcard).join('') || emp('No albums for current students yet.');
  $('#bAlu').innerHTML = bs.filter(b => b.kat !== 'current').sort(byYear).map(bcard).join('') || emp('No alumni albums yet.');
  const t1 = today(), rots = [-1.2, .8, -.6, 1.1, -.9, .5], papers = ['#fffdf7', '#eef3e2', '#f7edd3'], hs = id => [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0);
  const notes = db.notices.filter(n => admin || !n.until || n.until >= t1).sort((a, b) => ((b.pin === 'yes') - (a.pin === 'yes')) || ((b.ts || 0) - (a.ts || 0)));
  $('#nList').innerHTML = notes.map(n => { const h = hs(n.id), exp = n.until && n.until < t1;
    return `<article class="note${seenNotes.has(n.id) ? ' in' : ''}" data-nid="${n.id}" style="--rot:${rots[h % 6]}deg;--paper:${papers[h % 3]}"><span class="pin"></span>${n.pin === 'yes' ? '<span class="ntag">Pinned</span>' : ''}${exp ? '<span class="ntag exp">Expired</span>' : ''}
    ${n.img ? `<img src="${n.img}" alt="${esc(n.judul)}">` : ''}<h3>${esc(n.judul)}</h3><p>${esc(n.desc).replace(/\n/g, '<br>')}</p>
    <small>Posted ${n.ts ? new Date(n.ts).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}) : ''}${n.until ? ` · Until ${fmt(n.until)}` : ''}</small>${adm('notices', n.id)}</article>`; }).join('') || emp(admin ? 'No announcements yet. Click “+ Add announcement” above to post the first one.' : 'No announcements right now. Please check back soon.');
  watchNotes();
  drawCouncil();
}

const openModal = (h, cls = '') => { $('#mbox').className = 'mbox ' + cls; $('#mbox').innerHTML = `<button class="x" data-act="close" aria-label="Close">×</button>` + h; $('#modal').classList.add('on'); };
const closeModal = () => { stuCache = {}; $('#modal').classList.remove('on'); pendingImg = null; recapPhotos = []; studs = []; winners = []; moreP = []; coverIdx = 0; };

function openLomba(id) {
  const l = db.lomba.find(x => x.id === id);
  openModal(`<div class="split"><div>${l.img ? `<img src="${l.img}" alt="${esc(l.judul)}">` : `<div class="pic" style="background:${colorOf(l.id)}">${pic(l)}</div>`}</div>
  <div><h2 class="title" style="font-size:1.7rem">${esc(l.judul)}</h2><p>${esc(l.desc)}</p><p><b>Register by:</b> ${fmt(l.deadline)}</p>
  <label for="rn">Full name</label><input id="rn" maxlength="80">
  <label for="rk">Class</label><input id="rk" placeholder="e.g. Grade 11-B" maxlength="20">
  <label for="rt">Phone / WhatsApp number</label><input id="rt" type="tel" inputmode="tel" maxlength="20">
  <button class="btn" data-act="reg" data-id="${l.id}">Submit registration</button><div id="regOk"></div></div></div>`);
}

const FIELDS = {
  lomba: [['judul','Competition name'],['kat','Category','select',[['akademik','Academic'],['non','Non-Academic']]],['deadline','Registration deadline','date'],['desc','Description','textarea']],
  prestasi: [['judul','Achievement title'],['tahun','Year'],['desc','Details (level, winners, etc.)','textarea']],
  event: [['judul','Event name'],['tanggal','Date','date'],['tempat','Location'],['desc','Description','textarea']]
};
const NAMES = {lomba:'competition', prestasi:'achievement', event:'event'};
FIELDS.notices = [['judul','Title'],['desc','Message','textarea'],['pin','Pin to the top','select',[['no','No'],['yes','Yes']]],['until','Show until (optional)','date']];
NAMES.notices = 'announcement';
function openAchv(id) {
  const p = db.prestasi.find(x => x.id === id); if (!p) return;
  const w = (p.winners || []).map((x, i) => ({...x, i})).sort((a, b) => (a.status === 'alumni') - (b.status === 'alumni'));
  const card = x => { const show = x.name || x.full || 'Winner';
    return `<button class="stu win" data-act="profile" data-id="${p.id}" data-i="${x.i}" aria-label="View profile: ${esc(show)}"><img src="${x.src}" alt=""><span class="cap"><b>${esc(show)}</b>${x.full && x.name && x.full !== x.name ? `<span class="sfull">${esc(x.full)}</span>` : ''}${x.cls ? `<span class="scls">Class ${esc(x.cls)}</span>` : x.role ? `<em>${esc(x.role)}</em>` : ''}<span class="sbadge ${x.status === 'alumni' ? 'alumni' : 'current'}">${x.status === 'alumni' ? 'Alumni' : 'Current student'}</span>${roleLines(x)}</span></button>`; };
  openModal(`<h2 class="title" style="font-size:1.7rem;padding-right:40px">${esc(p.judul)}</h2>
  <p class="fnote" style="font-size:1rem;margin-top:2px">${esc(p.tahun)} · ${esc(p.desc)}</p>
  ${p.img ? `<img class="achvimg" src="${p.img}" alt="${esc(p.judul)}">` : ''}
  ${(p.more || []).length ? `<div class="moregrid">${p.more.map(x => `<figure class="mpic"><img src="${x.src}" alt="${esc(x.cap || p.judul)}" loading="lazy">${x.cap ? `<figcaption>${esc(x.cap)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
  ${w.length ? `<h3 class="fsec">Awarded to</h3><p class="fnote" style="margin:-2px 0 12px">Select a student to see a short profile.</p><div class="stugrid">${w.map(card).join('')}</div>` : '<p class="fnote" style="margin-top:12px">The winners will be shown here once they are added.</p>'}`);
}
const nameKey = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
const keyOf = x => nameKey(x.full || x.name);
let albumStu = [];
/* every named winner once, with all of their achievements */
function directory() {
  const map = new Map();
  [...db.prestasi].sort((a, b) => String(b.tahun).localeCompare(String(a.tahun))).forEach(q => (q.winners || []).forEach(x => {
    const k = keyOf(x); if (!k) return;
    const s = map.get(k) || {key: k, info: {}, list: []};
    Object.entries(x).forEach(([f, v]) => { if (v && !s.info[f]) s.info[f] = v; }); // newest record wins
    if (!s.list.includes(q)) s.list.push(q);
    map.set(k, s);
  }));
  return [...map.values()];
}
const stuCard = (x, attrs, extra) => { const show = x.name || x.full || 'Student';
  return `<button class="stu win" ${attrs} aria-label="View profile: ${esc(show)}"><img src="${x.src}" alt="" loading="lazy"><span class="cap"><b>${esc(show)}</b>${extra}${roleLines(x)}</span></button>`; };
function showProfile(x, list, back, batch) {
  const show = x.name || x.full || 'Student';
  const note = rolesOf(x).map(m => `<p class="osis"><b>★ Student Council (OSIS)</b> ${esc(roleText(m))}</p>`).join('');
  openModal(`${back}<div class="profile">${x.src ? `<img class="pimg" src="${x.src}" alt="${esc(show)}">` : `<span class="pimg noface">${esc(show[0])}</span>`}
   <div class="pinfo"><h2 class="title" style="font-size:1.7rem">${esc(show)}</h2>
    ${x.full && x.name && x.full !== x.name ? `<p class="pline"><b>Full name:</b> ${esc(x.full)}</p>` : ''}
    ${x.cls ? `<p class="pline"><b>Class:</b> ${esc(x.cls)}</p>` : x.role ? `<p class="pline">${esc(x.role)}</p>` : ''}
    ${note}
    <div id="plinks"></div>
    ${x.status ? `<span class="sbadge ${x.status === 'alumni' ? 'alumni' : 'current'}">${x.status === 'alumni' ? 'Alumni' : 'Current student'}</span>` : ''}
    ${x.motto ? `<p class="pbio"><em>“${esc(x.motto)}”</em></p>` : ''}
    ${x.bio ? `<p class="pbio">${esc(x.bio).replace(/\n/g, '<br>')}</p>` : ''}</div></div>
  <h3 class="fsec">Achievements at school (${list.length})</h3>
  ${list.length ? `<ul class="alist">${list.map(q => `<li><button class="linkbtn" data-act="achv" data-id="${q.id}">${esc(q.judul)}</button><span>${esc(q.tahun)}</span></li>`).join('')}</ul>` : '<p class="fnote">No achievements recorded yet.</p>'}`);
  linkBatches(keyOf(x));
}
const backBtn = (attrs, label) => `<button class="back" ${attrs}>← Back to ${esc(label)}</button>`;
/* ---- student council (OSIS) structure ---- */
/* Which positions a structure has. gen '' is the council serving now. Saved in council/cfg (or cfg_g<gen>). */
const BASE = {pres: 'Student Council President', vp: 'Student Council Vice President', sec: 'Secretary', tre: 'Treasurer'};
const DEFAULT_SLOTS = ['pres','vp','sec1','sec2','tre1','tre2','div1','div2','div3'];
const cfgId = gen => 'cfg' + (gen ? '_g' + gen : '');
const slotOf = pos => pos.replace(/^(lead|mem)/, 'div'); // leader and members belong to their division
const layout = gen => {
  const saved = (db.council.find(m => m.id === cfgId(gen)) || {}).slots || DEFAULT_SLOTS;
  const used = db.council.filter(m => m.pos && genOf(m) === gen).map(m => slotOf(m.pos)); // never hide someone who is still listed
  return [...new Set([...saved, ...used])].sort((a, b) => parseInt(a.replace(/\D/g, '') || 0, 10) - parseInt(b.replace(/\D/g, '') || 0, 10));
};
const ofType = (gen, t) => layout(gen).filter(k => k.replace(/\d+$/, '') === t);
const divName = (n, gen) => (db.council.find(m => m.id === 'div' + n + (gen ? '_g' + gen : '')) || {}).judul || 'Division ' + n;
const posName = (p, gen) => {
  const d = /^(lead|mem)(\d+)$/.exec(p); if (d) return `${divName(d[2], gen)} ${d[1] === 'lead' ? 'Leader' : 'Member'}`;
  const m = /^([a-z]+?)(\d*)$/.exec(p) || [], n = m[2];
  return (BASE[m[1]] || '') + (n && (ofType(gen, m[1]).length > 1 || n !== '1') ? ' ' + n : '');
};
const genOf = m => m.serving === 'no' ? m.gen || '' : '';
const rolesOf = x => { const k = keyOf(x); return k ? db.council.filter(m => m.pos && nameKey(m.name) === k).sort((a, b) => String(a.period).localeCompare(String(b.period))) : []; };
const roleText = m => `${m.serving === 'no' && !m.period ? 'Former ' : ''}${posName(m.pos, genOf(m))}${m.period ? ' ' + m.period : ''}`;
const roleLines = x => rolesOf(x).map(m => `<span class="srole">★ ${esc(roleText(m))}</span>`).join('');
const faceOf = m => m.src ? `<img src="${m.src}" alt="" loading="lazy">` : `<span class="noface">${esc((m.name || '?')[0])}</span>`;
const councilCard = (m, title) => `<div class="cslot"><button class="stu win" data-act="member" data-id="${m.id}">${faceOf(m)}<span class="cap"><em>${esc(title)}</em><b>${esc(m.name)}</b>${m.cls ? `<span class="scls">Class ${esc(m.cls)}</span>` : ''}${m.period ? `<span class="scls">${esc(m.period)}</span>` : ''}</span></button>
  <div class="adm"><button data-act="editc" data-id="${m.id}">Edit</button><button class="del" data-act="del" data-t="council" data-id="${m.id}">Delete</button></div></div>`;
const addC = (pos, gen, label) => `<div class="adm"><button data-act="addc" data-pos="${pos}" data-gen="${esc(gen)}">${esc(label)}</button></div>`;
let showPast = false, genSel = null; // null = no generation chosen yet
/* one structure: gen '' is the council serving now */
const rmC = (slot, gen, label) => `<button class="del" data-act="rmpos" data-id="${slot}" data-gen="${esc(gen)}">${label}</button>`;
const addPos = (type, gen, label) => `<button data-act="addpos" data-id="${type}" data-gen="${esc(gen)}">${label}</button>`;
function council(list, gen) {
  const slot = p => { const l = list.filter(m => m.pos === p);
    const card = l.length ? l.map(m => councilCard(m, posName(p, gen))).join('') : `<div class="cslot"><div class="stu"><span class="noface">?</span><span class="cap"><em>${esc(posName(p, gen))}</em><b>Not filled yet</b></span></div>${addC(p, gen, '+ Add person')}</div>`;
    return /^lead/.test(p) ? card : `<div class="cwrap">${card}<div class="adm">${rmC(p, gen, 'Remove position')}</div></div>`; };
  const row = p => p.length ? `<div class="crow">${p.map(slot).join('')}</div>` : '';
  const divs = ofType(gen, 'div').map(k => k.slice(3)).map(n => `<div class="cdiv"><h3>${esc(divName(n, gen))}</h3><div class="adm"><button data-act="rendiv" data-id="${n}" data-gen="${esc(gen)}">Rename</button>${rmC('div' + n, gen, 'Delete division')}</div>${row(['lead' + n])}
    <div class="crow">${list.filter(m => m.pos === 'mem' + n).map(m => councilCard(m, 'Member')).join('') || '<p class="empty">No members yet.</p>'}</div>${addC('mem' + n, gen, '+ Add member')}</div>`).join('');
  const adds = (ofType(gen, 'pres').length ? '' : addPos('pres', gen, '+ President')) + (ofType(gen, 'vp').length ? '' : addPos('vp', gen, '+ Vice President'))
    + addPos('sec', gen, '+ Secretary') + addPos('tre', gen, '+ Treasurer') + addPos('div', gen, '+ Division');
  return row([...ofType(gen, 'pres'), ...ofType(gen, 'vp')]) + row([...ofType(gen, 'sec'), ...ofType(gen, 'tre')]) + `<div class="cdivs">${divs}</div><div class="adm addrow">${adds}</div>`;
}
function drawCouncil() {
  const people = db.council.filter(m => m.pos), old = people.filter(m => m.serving === 'no');
  const gens = [...new Set([...old.map(m => m.gen || ''), ...db.council.filter(m => !m.pos && m.gen).map(m => m.gen)])].sort((a, b) => (+a || 999) - (+b || 999));
  if (!gens.includes(genSel)) genSel = null;
  const years = g => [...new Set(old.filter(m => (m.gen || '') === g && m.period).map(m => m.period))].join(', ');
  let past = '';
  if (showPast) {
    past = `${gens.length ? '<p class="genhint">Choose a generation</p>' : ''}<div class="crow">${gens.map(g => `<button class="gbtn${g === genSel ? ' on' : ''}" aria-pressed="${g === genSel}" data-act="gen" data-id="${esc(g)}">${g ? 'Generation ' + esc(g) : 'Generation not set'}${years(g) ? `<small>${esc(years(g))}</small>` : ''}</button>`).join('') || '<p class="empty">No previous councils have been added yet.</p>'}</div><div class="adm"><button data-act="addgen">+ Add generation</button></div>`;
    if (genSel !== null) past += `<h3 class="seth">${genSel ? 'Student Council Generation ' + esc(genSel) : 'Generation not set'}</h3><div class="adm addrow"><button class="del" data-act="delgen" data-id="${esc(genSel)}">Delete this generation</button></div>` + council(old.filter(m => (m.gen || '') === genSel), genSel);
  }
  $('#council').innerHTML = council(people.filter(m => m.serving !== 'no'), '')
    + `<div class="crow"><button class="gbtn" data-act="past" aria-expanded="${showPast}">${showPast ? 'Hide previous councils' : 'Previous Student Councils'}</button></div>${past}`;
}
/* batch albums that include this person, added to an open profile */
let stuCache = {};
async function linkBatches(k) {
  const box = $('#plinks'); if (!box || !k) return;
  const found = await Promise.all(Object.values(db.batches).map(async b => {
    const l = await (stuCache[b.id] ||= getStudents(b.id).catch(() => []));
    const x = l.find(y => nameKey(y.name) === k); return x && {b, x};
  }));
  if (!box.isConnected) return;
  box.innerHTML = found.filter(Boolean).map(({b, x}) => `<p class="pline"><b>Batch Memories:</b> <button class="linkbtn" data-act="batch" data-id="${b.id}">${esc(b.judul)}</button>${x.motto ? ` <em>“${esc(x.motto)}”</em>` : ''}</p>`).join('');
}
function openCouncilForm(id, pos, gen) {
  const m = db.council.find(x => x.id === id) || {pos: pos || 'pres', gen: gen || '', serving: gen ? 'no' : 'yes', status: gen ? 'alumni' : 'current', period: (db.council.find(x => gen && x.pos && x.gen === gen) || {}).period || ''};
  pendingImg = m.src || '';
  const names = [...new Set([...directory().map(s => s.info.full || s.info.name), ...db.council.map(x => x.name)].filter(Boolean))];
  const opt = (v, cur, label) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
  const inp = (k, label, extra = '') => `<label for="c_${k}">${label}</label><input id="c_${k}" value="${esc(m[k])}" ${extra}>`;
  openModal(`<h2 class="title" style="font-size:1.6rem">${id ? 'Edit' : 'Add'} council member</h2>
  <label for="c_pos">Position</label><select id="c_pos">${[...new Set([...layout(genOf(m)).flatMap(k => /^div/.test(k) ? ['lead' + k.slice(3), 'mem' + k.slice(3)] : [k]), m.pos])].map(p => opt(p, m.pos, posName(p, genOf(m)))).join('')}</select>
  ${inp('name', 'Full name', 'maxlength="80" list="cnames"')}<datalist id="cnames">${names.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
  ${inp('cls', 'Class', 'maxlength="30"')}${inp('gen', 'Council generation (number, e.g. 1)', 'type="number" min="1"')}${inp('period', 'Term (e.g. 2021-2023)', 'maxlength="20"')}
  <label for="c_status">School status</label><select id="c_status">${opt('current', m.status, 'Current student')}${opt('alumni', m.status, 'Alumni')}</select>
  <label for="c_serving">Council status</label><select id="c_serving">${opt('yes', m.serving, 'Serving now (shown in the structure)')}${opt('no', m.serving, 'Former member')}</select>
  <label for="c_bio">Short bio (optional)</label><textarea id="c_bio" maxlength="300">${esc(m.bio)}</textarea>
  <label for="c_img">Photo</label><input id="c_img" type="file" accept="image/*"><p id="prev">${pendingImg ? `<img src="${pendingImg}" style="max-height:120px">` : ''}</p>
  <button class="btn" data-act="savec" data-id="${id || ''}">Save</button>`);
  $('#c_img').onchange = async e => { const f = e.target.files[0]; if (!f) return; pendingImg = await toSquare(f, 240); $('#prev').innerHTML = `<img src="${pendingImg}" style="max-height:120px">`; };
}
function openMember(id) {
  const m = db.council.find(x => x.id === id); if (!m) return;
  const s = directory().find(s => s.key === nameKey(m.name));
  showProfile({...(s ? s.info : {}), full: m.name, name: m.name, cls: m.cls, status: m.status, bio: m.bio, src: m.src || (s && s.info.src) || ''}, s ? s.list : [], '');
}
function openProfile(aid, i) {
  const p = db.prestasi.find(x => x.id === aid), x = p && (p.winners || [])[i]; if (!x) return;
  const found = directory().find(s => s.key === keyOf(x));
  showProfile(x, found ? found.list : [p], backBtn(`data-act="achv" data-id="${aid}"`, p.judul));
}
function openPerson(key) {
  const s = directory().find(s => s.key === key); if (s) showProfile(s.info, s.list, '');
}
function openBatchStudent(bid, i) {
  const x = albumStu[i], b = db.batches[bid]; if (!x || !b) return;
  const k = nameKey(x.name), found = k && directory().find(s => s.key === k || nameKey(s.info.name) === k && !s.info.full);
  const info = {...(found ? found.info : {}), src: x.src, motto: x.motto, status: b.kat === 'current' ? 'current' : 'alumni'};
  if (!found) info.name = x.name;
  showProfile(info, found ? found.list : [], backBtn(`data-act="batch" data-id="${bid}"`, b.judul), b);
}
function drawMore() {
  $('#mores').innerHTML = moreP.map((x, i) => `<div class="phrow"><img src="${x.src}" alt=""><input data-mc="${i}" value="${esc(x.cap)}" placeholder="Caption (optional)" maxlength="80"><button class="x2" data-act="rmmore" data-id="${i}" aria-label="Remove photo">×</button></div>`).join('') || '<p class="empty">No extra photos yet.</p>';
}
const moreBlock = () => `<h3 class="fsec">More photos (optional)</h3><p class="fnote">Add extra photos of this achievement, for example the award ceremony or the whole team. Up to 6 photos.</p>
  <input id="mp" type="file" multiple accept="image/*"><p id="mstat" style="margin-top:8px;font-weight:600"></p><div id="mores"></div>`;
function bindMore() {
  drawMore();
  $('#mp').onchange = async ev => {
    const files = [...ev.target.files], st = $('#mstat');
    for (let n = 0; n < files.length; n++) {
      if (moreP.length >= 6) { alert('Maximum 6 extra photos per achievement.'); break; }
      st.textContent = `Processing photo ${n + 1} of ${files.length}…`;
      moreP.push({src: await toData(files[n]), cap: ''});
    }
    ev.target.value = ''; st.textContent = ''; drawMore();
  };
}
function drawWin() {
  $('#wins').innerHTML = winners.map((x, i) => `<div class="phrow"><img src="${x.src}" alt=""><div class="sfields wfields">
    <input data-wn="${i}" value="${esc(x.name)}" placeholder="Student name" maxlength="40" aria-label="Student name">
    <input data-wf="${i}" value="${esc(x.full)}" placeholder="Full name" maxlength="80" aria-label="Full name">
    <input data-wc="${i}" value="${esc(x.cls)}" placeholder="Class (e.g. XI-A)" maxlength="30" aria-label="Class">
    <select data-ws="${i}" aria-label="Status"><option value="current" ${x.status === 'alumni' ? '' : 'selected'}>Current student</option><option value="alumni" ${x.status === 'alumni' ? 'selected' : ''}>Alumni</option></select>
    <textarea class="wbio" data-wb="${i}" maxlength="200" placeholder="Short bio (optional), for example interests or role in the team" aria-label="Short bio">${esc(x.bio)}</textarea></div>
    <button class="x2" data-act="rmwin" data-id="${i}" aria-label="Remove winner">×</button></div>`).join('') || '<p class="empty">No winners added yet.</p>';
}
const winBlock = () => `<h3 class="fsec">Student winners (optional)</h3><p class="fnote">Add one photo per winner, as many as you need (up to 30). For each student fill in the name, full name, and class, and choose Current student or Alumni. Select several photos at once, or come back and add more later.</p>
  <input id="wp" type="file" multiple accept="image/*"><p id="wstat" style="margin-top:8px;font-weight:600"></p><div id="wins"></div>`;
function bindWin() {
  drawWin();
  $('#wp').onchange = async ev => {
    const files = [...ev.target.files], st = $('#wstat');
    for (let n = 0; n < files.length; n++) {
      if (winners.length >= 30) { alert('Maximum 30 winners per achievement.'); break; }
      st.textContent = `Processing winner ${n + 1} of ${files.length}…`;
      { const fn = nameFrom(files[n]); winners.push({src: await toSquare(files[n], 200), name: fn.split(' ')[0] || '', full: fn, cls: '', status: 'current', bio: ''}); }
    }
    ev.target.value = ''; st.textContent = ''; drawWin();
  };
}
function openForm(t, id) {
  const it = id ? db[t].find(x => x.id === id) : {};
  const f = FIELDS[t].map(([k, lb, ty, op]) => {
    const v = esc(it[k] || (k === 'kat' ? kat : ''));
    const inp = ty === 'select' ? `<select id="f_${k}">${op.map(o => `<option value="${o[0]}" ${o[0] === v ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>`
      : ty === 'textarea' ? `<textarea id="f_${k}">${v}</textarea>` : `<input id="f_${k}" type="${ty || 'text'}" value="${v}">`;
    return `<label for="f_${k}">${lb}</label>${inp}`; }).join('');
  pendingImg = it.img || '';
  winners = (it.winners || []).map(x => ({name: '', full: '', cls: '', status: 'current', bio: '', ...x}));
  moreP = (it.more || []).map(x => ({...x}));
  openModal(`<h2 class="title" style="font-size:1.6rem">${id ? 'Edit' : 'Add'} ${NAMES[t]}</h2>${f}
  <label for="f_img">Poster / image (choose from your gallery or computer)</label><input id="f_img" type="file" accept="image/*">
  <p id="prev">${pendingImg ? `<img src="${pendingImg}" style="max-height:160px;border-radius:10px;margin-top:8px">` : ''}</p>
  ${t === 'prestasi' ? moreBlock() + winBlock() : ''}<button class="btn" data-act="saveItem" data-t="${t}" data-id="${id || ''}">Save</button>`);
  $('#f_img').onchange = e => shrink(e.target.files[0]);
  if (t === 'prestasi') { bindMore(); bindWin(); }
}
function shrink(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => {
    const s = Math.min(1, 800 / im.width), c = document.createElement('canvas');
    c.width = im.width * s; c.height = im.height * s; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    pendingImg = c.toDataURL('image/jpeg', .78);
    $('#prev').innerHTML = `<img src="${pendingImg}" style="max-height:160px;border-radius:10px;margin-top:8px">`; };
    im.src = r.result; };
  r.readAsDataURL(file);
}

function csv(rows, name) {
  const t = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], {type:'text/csv'})); a.download = name; a.click();
}
function showData() {
  openModal(`<h2 class="title" style="font-size:1.6rem">Opinions (${db.aspirasi.length})</h2>
  <table><tr><th>Time</th><th>Category</th><th>From</th><th>Message</th></tr>${db.aspirasi.map(a => `<tr><td>${esc(a.waktu)}</td><td>${esc(a.kat)}</td><td>${esc(a.nama)}</td><td>${esc(a.isi)}</td></tr>`).join('')}</table>
  <h2 class="title" style="font-size:1.6rem">Competition registrations (${db.daftar.length})</h2>
  <table><tr><th>Competition</th><th>Name</th><th>Class</th><th>Phone</th></tr>${db.daftar.map(d => `<tr><td>${esc(d.lomba)}</td><td>${esc(d.nama)}</td><td>${esc(d.kelas)}</td><td>${esc(d.telp)}</td></tr>`).join('')}</table>
  <button class="btn s" data-act="csvA">Download opinions (CSV)</button> <button class="btn s" data-act="csvD">Download registrations (CSV)</button>`);
}

const today = () => new Date().toLocaleDateString('en-CA');
const toData = file => new Promise(res => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => {
  const s = Math.min(1, 640 / im.width), c = document.createElement('canvas'); c.width = im.width * s; c.height = im.height * s;
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .7)); }; im.onerror = () => res(null); im.src = r.result; }; r.readAsDataURL(file); });
function drawPh() {
  if (coverIdx >= recapPhotos.length) coverIdx = 0;
  $('#phs').innerHTML = recapPhotos.map((p, i) => `<div class="phrow"><img src="${p.src}" alt=""><input data-cap="${i}" value="${esc(p.cap)}" placeholder="Caption (optional)" maxlength="80"><label class="cv"><input type="radio" name="cover" value="${i}" ${i === coverIdx ? 'checked' : ''}> Cover</label><button class="x2" data-act="rmph" data-id="${i}" aria-label="Remove photo">×</button></div>`).join('') || '<p class="empty">No photos yet.</p>';
}
const toSquare = (file, max = 280) => new Promise(res => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => {
  const side = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = Math.min(max, side);
  c.getContext('2d').drawImage(im, (im.width - side) / 2, (im.height - side) * 0.2, side, side, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .72)); }; im.src = r.result; }; r.readAsDataURL(file); });
const nameFrom = f => { const n = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim(); return /^(img|dsc|image|photo|whatsapp|pxl|screenshot|\d)/i.test(n) ? '' : n; };
function drawStuds() {
  $('#studs').innerHTML = studs.map((x, i) => `<div class="phrow"><img src="${x.src}" alt=""><div class="sfields"><input data-sn="${i}" value="${esc(x.name)}" placeholder="Full name" maxlength="80" list="wnames"><input data-sm="${i}" value="${esc(x.motto)}" placeholder="Motto (optional)" maxlength="120"></div><button class="x2" data-act="rmstud" data-id="${i}" aria-label="Remove student">×</button></div>`).join('') || '<p class="empty">No students added yet.</p>';
}
const studBlock = () => `<h3 class="fsec">Student portraits (optional)</h3><p class="fnote">Add one photo per student. The name and the motto are optional. Up to 150 students. To show a student’s achievements on their profile, use the same full name as in Student Success.</p>
  <datalist id="wnames">${directory().map(s => `<option value="${esc(s.info.full || s.info.name)}"></option>`).join('')}</datalist>
  <input id="sp" type="file" multiple accept="image/*"><p id="sstat" style="margin-top:8px;font-weight:600"></p><div id="studs"></div>`;
function bindStuds() {
  drawStuds();
  $('#sp').onchange = async ev => {
    const files = [...ev.target.files], st = $('#sstat');
    for (let n = 0; n < files.length; n++) {
      if (studs.length >= 150) { alert('Maximum 150 students per album.'); break; }
      st.textContent = `Processing student ${n + 1} of ${files.length}…`;
      studs.push({src: await toSquare(files[n]), name: nameFrom(files[n]), motto: ''});
    }
    ev.target.value = ''; st.textContent = ''; drawStuds();
  };
}
const photoBlock = () => `<label for="rp">Photos (up to 25). You can select several at once, or add more later. Choose the cover with the “Cover” option</label><input id="rp" type="file" multiple accept="image/*">
  <p id="phstat" style="margin-top:8px;font-weight:600"></p><div id="phs"></div>`;
function bindPhotos() {
  drawPh();
  $('#rp').onchange = async ev => {
    const files = [...ev.target.files], st = $('#phstat');
    for (let n = 0; n < files.length; n++) {
      if (recapPhotos.length >= 25) { alert('Maximum 25 photos per album.'); break; }
      st.textContent = `Processing photo ${n + 1} of ${files.length}…`;
      const src = await toData(files[n]);
      if (src) recapPhotos.push({src, cap: ''}); else alert(`“${files[n].name}” could not be read. Please use a JPG or PNG photo.`);
    }
    ev.target.value = ''; st.textContent = ''; drawPh();
  };
}
async function openRecapForm(id) {
  const e = db.event.find(x => x.id === id) || {}, r = e.recap || {}; // no id: a new recap, event details included
  const evFields = id ? '' : `<label for="rn">Event name</label><input id="rn" maxlength="80">
  <label for="rd">Event date</label><input id="rd" type="date" max="${today()}">
  <label for="rv">Location</label><input id="rv" maxlength="80">`;
  coverIdx = r.ci || 0;
  try { recapPhotos = (e.recap ? await getPhotos('recaps', id) : []).map(p => ({...p})); } catch (err) { console.error(err); return alert('Could not load the photos. Please try again.'); }
  openModal(`<h2 class="title" style="font-size:1.5rem">${id ? 'Recap: ' + esc(e.judul) : 'New event recap'}</h2>${evFields}
  <label for="rh">Headline</label><input id="rh" maxlength="90" placeholder="e.g. A successful Arts Night" value="${esc(r.headline)}">
  <label for="rs">Story (press Enter for a new paragraph)</label><textarea id="rs">${esc(r.story)}</textarea>
  <label for="rq">Pull quote (optional)</label><input id="rq" maxlength="100" value="${esc(r.quote)}">
  ${photoBlock()}<button class="btn" data-act="saveRecap" data-id="${id || ''}">Publish recap</button>`);
  bindPhotos();
}
async function openBatchForm(id) {
  const b = id ? db.batches[id] : null, r = b || {};
  coverIdx = r.ci || 0;
  try { recapPhotos = (b ? await getPhotos('batches', id) : []).map(p => ({...p})); studs = (b ? await getStudents(id) : []).map(x => ({...x})); } catch (err) { console.error(err); return alert('Could not load this album. If the problem continues, check that the Firestore rules include batchStudents (see firestore.rules).'); }
  openModal(`<h2 class="title" style="font-size:1.5rem">${b ? 'Edit' : 'Add'} batch album</h2>
  <label for="bt">Album title</label><input id="bt" maxlength="80" placeholder="e.g. Batch of 2025" value="${esc(r.judul)}">
  <label for="by">Year or label</label><input id="by" maxlength="20" placeholder="e.g. 2025" value="${esc(r.tahun)}">
  <label for="bk">Group</label><select id="bk"><option value="current" ${r.kat === 'current' ? 'selected' : ''}>Current students</option><option value="alumni" ${r.kat === 'current' ? '' : 'selected'}>Alumni</option></select>
  <label for="bd">Description (press Enter for a new paragraph)</label><textarea id="bd">${esc(r.desc)}</textarea>
  ${photoBlock()}${studBlock()}<button class="btn" data-act="saveBatch" data-id="${id || ''}">Publish album</button>`);
  bindPhotos(); bindStuds();
}
async function openBatch(id) {
  const b = db.batches[id]; if (!b) return;
  openModal('<p class="empty" style="margin:70px 24px">Loading album…</p>', 'wide');
  const soft = f => f.catch(err => { console.error(err); return []; });
  let [ph, st] = await Promise.all([soft(getPhotos('batches', id)), soft(getStudents(id))]);
  if (!$('#modal').classList.contains('on')) return;
  const cv = pick(ph, b), cur = b.kat === 'current';
  const paras = (b.desc || '').split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  const pols = ph.map(p => `<figure class="pol"><img src="${p.src}" alt="${esc(p.cap || b.judul)}" loading="lazy">${p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`).join('') || (st.length ? '' : '<p class="empty">Photos will be added soon.</p>');
  albumStu = st;
  const stuHtml = st.length ? `<section class="zpage"><h3>The Students</h3><p class="fnote" style="margin-bottom:14px">Select a student to see their profile and achievements.</p><div class="stugrid">${st.map((x, i) => stuCard(x, `data-act="bstu" data-id="${b.id}" data-i="${i}"`, x.motto ? `<em>“${esc(x.motto)}”</em>` : '')).join('')}</div></section>` : '';
  openModal(`<article class="zine"><header class="zcover" style="--c:${cur ? 'var(--green)' : colorOf(b.id)}"><div class="mast">FOCUS</div><p class="mtag">Batch Memories · ${cur ? 'Current Students' : 'Alumni'}</p>
  ${cv ? `<div class="zpic"><img src="${cv}" alt="${esc(b.judul)}"></div>` : ''}<h2 style="margin-top:20px">${esc(b.judul)}</h2><div class="stk">${esc(b.tahun)}</div></header>
  ${paras ? `<section class="zpage"><div class="zstory">${paras}</div></section>` : ''}
  ${stuHtml}${pols ? `${st.length ? '<section class="zpage" style="padding-bottom:0"><h3>Memories</h3></section>' : ''}<section class="zgrid">${pols}</section>` : ''}
  <footer class="zend">Every batch leaves a story behind.</footer></article>`, 'wide');
}
let cdTimer = null;
const fmtLeft = ms => { const t = Math.ceil(ms / 1000), d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), x = t % 60, z = n => String(n).padStart(2, '0'); return `${d}d ${z(h)}h ${z(m)}m ${z(x)}s`; };
async function refreshCooldown() {
  clearInterval(cdTimer);
  let left = 0; try { left = admin ? 0 : await getCooldown(); } catch (e) { console.error(e); }
  const f = $('#aspForm'), btn = f.querySelector('[data-act=sendAsp]');
  f.classList.toggle('locked', left > 0);
  f.querySelectorAll('input,textarea,button').forEach(el => el.disabled = left > 0);
  if (left > 0) {
    const end = Date.now() + left;
    const tick = () => { const r = end - Date.now(); if (r <= 0) { clearInterval(cdTimer); refreshCooldown(); return; } btn.textContent = 'Cooldown ' + fmtLeft(r); };
    tick(); cdTimer = setInterval(tick, 1000);
  } else btn.textContent = 'Submit opinion';
  $('#aspLock').innerHTML = left > 0 ? `<div class="ok bad" style="margin:0 0 16px">Thank you for your recent submission. You can share your next opinion on ${new Date(Date.now() + left).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'})}.</div>` : '';
}
/* event recap as a magazine: one page at a time */
let magPage = 0;
function turnMag(step) {
  const pages = document.querySelectorAll('.mpage'); if (!pages.length) return;
  const n = Math.max(0, Math.min(pages.length - 1, magPage + step));
  pages.forEach((p, i) => { p.classList.toggle('on', i === n); p.classList.toggle('flipback', i === n && step < 0); });
  magPage = n;
  $('#magNo').textContent = `${n + 1} / ${pages.length}`;
  $('[data-act=magprev]').disabled = n === 0; $('[data-act=magnext]').disabled = n === pages.length - 1;
}
async function openMag(id) {
  const e = db.event.find(x => x.id === id), r = e && e.recap; if (!r) return;
  openModal('<p class="empty" style="margin:70px 24px">Loading recap…</p>', 'wide');
  let ph = []; try { ph = await getPhotos('recaps', id); } catch (err) { console.error(err); }
  if (!$('#modal').classList.contains('on')) return;
  const cv = pick(ph, r);
  const chunks = []; let len = 0; // about 650 characters of story per page
  (r.story || '').split(/\n+/).filter(Boolean).forEach(p => { if (!chunks.length || len + p.length > 650) { chunks.push([]); len = 0; } chunks[chunks.length - 1].push(p); len += p.length; });
  const pages = [`<div class="mcover" style="--c:${colorOf(e.id)}">${cv ? `<img src="${cv}" alt="">` : ''}<span class="mast">FOCUS</span><div class="mtitle"><small>Event Recap · ${fmt(e.tanggal)}</small><h2>${esc(e.judul)}</h2>${e.tempat ? `<p>${esc(e.tempat)}</p>` : ''}</div></div>`];
  chunks.forEach((c, i) => pages.push(`<div class="mtext">${i ? '' : `<h3>${esc(r.headline || e.judul)}</h3>`}${c.map(p => `<p>${esc(p)}</p>`).join('')}</div>`));
  if (r.quote) pages.push(`<div class="mquote"><blockquote>“${esc(r.quote)}”</blockquote></div>`);
  for (let i = 0; i < ph.length; i += 2) pages.push(`<div class="mphotos">${ph.slice(i, i + 2).map(p => `<figure class="pol"><img src="${p.src}" alt="${esc(p.cap || e.judul)}">${p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`).join('')}</div>`);
  pages.push(`<div class="mend"><span class="mast">FOCUS</span><p>Thank you to everyone who took part. We look forward to seeing you at the next event.</p></div>`);
  openModal(`<div class="mbook">${pages.map(p => `<section class="mpage">${p}</section>`).join('')}</div>
  <div class="mnav"><button class="btn s" data-act="magprev">← Back</button><span id="magNo" aria-live="polite"></span><button class="btn s" data-act="magnext">Next →</button></div>`, 'mag-modal');
  magPage = 0; turnMag(0);
}
let touchX = null;
document.addEventListener('touchstart', e => { touchX = e.target.closest('.mbook') ? e.touches[0].clientX : null; }, {passive: true});
document.addEventListener('touchend', e => { if (touchX === null) return; const d = e.changedTouches[0].clientX - touchX; if (Math.abs(d) > 50) turnMag(d < 0 ? 1 : -1); touchX = null; }, {passive: true});
document.addEventListener('keydown', e => { if ($('#modal').classList.contains('on') && $('#lb').hidden && $('.mbook')) { if (e.key === 'ArrowRight') turnMag(1); if (e.key === 'ArrowLeft') turnMag(-1); } });
document.addEventListener('input', e => {
  const d = e.target.dataset;
  if (d.cap !== undefined) recapPhotos[+d.cap].cap = e.target.value;
  if (d.sn !== undefined) studs[+d.sn].name = e.target.value;
  if (d.sm !== undefined) studs[+d.sm].motto = e.target.value;
  if (d.mc !== undefined) moreP[+d.mc].cap = e.target.value;
  if (d.wn !== undefined) winners[+d.wn].name = e.target.value;
  if (d.wf !== undefined) winners[+d.wf].full = e.target.value;
  if (d.wc !== undefined) winners[+d.wc].cls = e.target.value;
  if (d.wb !== undefined) winners[+d.wb].bio = e.target.value;
});
document.addEventListener('change', e => { if (e.target.name === 'cover') coverIdx = +e.target.value; if (e.target.dataset.ws !== undefined) winners[+e.target.dataset.ws].status = e.target.value; });
document.addEventListener('click', async e => {
  if (e.target.closest('#lb')) { $('#lb').hidden = true; return; }
  const im = e.target.closest('.pol img, .stu:not(.win) img, .achvimg, .mpic img'); if (im) { $('#lb img').src = im.src; $('#lb').hidden = false; return; }
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const k = e.target.closest('[data-k]'); if (k) { aspKat = k.dataset.k; return render(); }
  const ev = e.target.closest('[data-ev]'); if (ev) { document.querySelectorAll('[data-ev]').forEach(x => { x.classList.toggle('on', x === ev); x.setAttribute('aria-pressed', x === ev); }); $('#evUp').hidden = ev.dataset.ev !== 'up'; $('#evRecap').hidden = ev.dataset.ev !== 'recap'; return; }
  const tb = e.target.closest('[data-kat]'); if (tb) { kat = tb.dataset.kat; document.querySelectorAll('[data-kat]').forEach(x => x.classList.toggle('on', x === tb)); return render(); }
  if (e.target.id === 'modal') return closeModal();
  const b = e.target.closest('[data-act]'); if (!b) return;
  const {act, t, id} = b.dataset;
  if (act === 'mag') openMag(id);
  else if (act === 'recap') openRecapForm(id);
  else if (act === 'newrecap') openRecapForm('');
  else if (act === 'magprev') turnMag(-1);
  else if (act === 'magnext') turnMag(1);
  else if (act === 'batch') openBatch(id);
  else if (act === 'addbatch') openBatchForm();
  else if (act === 'editbatch') openBatchForm(id);
  else if (act === 'delbatch') { if (confirm('Delete this album and all of its photos?')) await run(() => removeAlbum('batches', id)); }
  else if (act === 'saveBatch') {
    const judul = $('#bt').value.trim(); if (!judul) return alert('An album title is required.');
    const bid = id || uid(), rec = {id: bid, judul, tahun: $('#by').value.trim(), kat: $('#bk').value, desc: $('#bd').value.trim(), photos: recapPhotos, ci: coverIdx, students: studs};
    b.disabled = true; b.textContent = 'Publishing…';
    if (await run(() => putAlbum('batches', bid, rec))) closeModal(); else { b.disabled = false; b.textContent = 'Publish album'; }
  }
  else if (act === 'rmph') { recapPhotos.splice(+id, 1); if (+id < coverIdx) coverIdx--; else if (+id === coverIdx) coverIdx = 0; drawPh(); }
  else if (act === 'rmstud') { studs.splice(+id, 1); drawStuds(); }
  else if (act === 'delrecap') { if (confirm('Delete this recap?')) await run(() => removeAlbum('recaps', id)); }
  else if (act === 'saveRecap') {
    const headline = $('#rh').value.trim();
    if (!headline && !recapPhotos.length) return alert('Add a headline or at least one photo.');
    const rec = {headline, story: $('#rs').value.trim(), quote: $('#rq').value.trim(), photos: recapPhotos, ci: coverIdx};
    let ev = null;
    if (!id) {
      ev = {id: b.dataset.newid ||= uid(), judul: $('#rn').value.trim(), tanggal: $('#rd').value, tempat: $('#rv').value.trim(), desc: ''};
      if (!ev.judul || !ev.tanggal) return alert('Enter the event name and date.');
      if (ev.tanggal > today()) return alert('A recap is for an event that has already taken place.');
    }
    b.disabled = true; b.textContent = 'Publishing…';
    if (await run(async () => { if (ev) await put('event', ev); await putAlbum('recaps', ev ? ev.id : id, rec); })) closeModal(); else { b.disabled = false; b.textContent = 'Publish recap'; }
  }
  else if (act === 'close') closeModal();
  else if (act === 'open') openLomba(id);
  else if (act === 'add') openForm(t);
  else if (act === 'edit') openForm(t, id);
  else if (act === 'del') { if (confirm('Delete this item?')) await run(async () => { await remove(t, id); if (t === 'event' && db.recaps[id]) await removeAlbum('recaps', id); }); }
  else if (act === 'saveItem') {
    const o = id ? {...db[t].find(x => x.id === id)} : {id: uid(), ts: Date.now()};
    FIELDS[t].forEach(([key]) => o[key] = $('#f_' + key).value.trim());
    if (!o.judul) return alert('A title is required.');
    o.img = pendingImg || '';
    if (t === 'prestasi') { o.winners = winners; o.more = moreP; }
    if (JSON.stringify(o).length > 900000) return alert('This entry is too large. Use smaller images or fewer winners.');
    if (await run(() => put(t, o))) closeModal();
  }
  else if (act === 'sendAsp') {
    const isi = $('#ap').value.trim(); if (!isi) return $('#aspOk').innerHTML = '<div class="ok bad">Please write your opinion before submitting.</div>';
    if (!admin && await getCooldown().catch(() => 0) > 0) return refreshCooldown();
    try { await sendOpinion({waktu: new Date().toLocaleString('en-GB'), ts: Date.now(), kat: aspKat, nama: $('#an').value.trim() || 'Anonymous', isi}); }
    catch (err) {
      console.error(err); await refreshCooldown();
      if (err.code === 'no-auth') return alert('Opinion submission is temporarily unavailable. Please try again later.');
      if (err.code === 'permission-denied') return alert($('#aspForm').classList.contains('locked') ? 'Only one opinion can be submitted every two weeks. Your next opinion can be sent when the countdown ends.' : 'Your opinion could not be accepted. Please reload the page and try again.');
      return alert('Something went wrong. Please check your connection and try again.');
    }
    $('#ap').value = ''; $('#an').value = ''; $('#aspOk').innerHTML = '<div class="ok">Thank you. Your opinion has been received by the Student Council.</div>';
    refreshCooldown();
  }
  else if (act === 'reg') {
    const n = $('#rn').value.trim(), kl = $('#rk').value.trim(), tp = $('#rt').value.trim();
    if (!n || !kl || !/^[0-9+\-\s]{8,16}$/.test(tp)) return $('#regOk').innerHTML = '<div class="ok bad">Please complete your name, class, and a valid phone number.</div>';
    const l = db.lomba.find(x => x.id === id);
    if (!(await run(() => addRec('daftar', {lomba: l.judul, nama: n, kelas: kl, telp: tp, waktu: new Date().toLocaleString('en-GB'), ts: Date.now()})))) return;
    $('#regOk').innerHTML = `<div class="ok">Registration received. Thank you, ${esc(n)}. You are registered for ${esc(l.judul)}.</div>`;
  }
  else if (act === 'logout') await run(signOutAll);
  else if (act === 'students') openStudents();
  else if (act === 'achv') openAchv(id);
  else if (act === 'profile') openProfile(id, +b.dataset.i);
  else if (act === 'person') openPerson(b.dataset.key);
  else if (act === 'bstu') openBatchStudent(id, +b.dataset.i);
  else if (act === 'member') openMember(id);
  else if (act === 'addc') openCouncilForm('', b.dataset.pos, b.dataset.gen);
  else if (act === 'editc') openCouncilForm(id);
  else if (act === 'past') { showPast = !showPast; genSel = null; drawCouncil(); }
  else if (act === 'gen') { genSel = genSel === id ? null : id; drawCouncil(); }
  else if (act === 'addgen') { const n = parseInt(prompt('Generation number (e.g. 1)'), 10); if (n > 0 && await run(() => put('council', {id: 'gen' + n, gen: String(n)}))) { genSel = String(n); drawCouncil(); } }
  else if (act === 'addpos') {
    const g = b.dataset.gen, slots = layout(g); let k = id;
    if (!['pres', 'vp'].includes(id)) { let n = 1; while (slots.includes(id + n)) n++; k = id + n; }
    await run(() => put('council', {id: cfgId(g), slots: [...slots, k]}));
  }
  else if (act === 'rmpos') {
    const g = b.dataset.gen, div = /^div(\d+)$/.exec(id);
    const people = db.council.filter(m => m.pos && genOf(m) === g && slotOf(m.pos) === id);
    const name = div ? divName(div[1], g) : posName(id, g);
    if (!confirm(`Remove “${name}” from the structure?${people.length ? '\n\nThis also deletes: ' + people.map(m => m.name).join(', ') : ''}`)) return;
    const slots = layout(g).filter(k => k !== id);
    await run(async () => {
      await put('council', {id: cfgId(g), slots});
      for (const m of people) await remove('council', m.id);
      if (div) await remove('council', 'div' + div[1] + (g ? '_g' + g : ''));
    });
  }
  else if (act === 'delgen') {
    const g = id;
    const docs = db.council.filter(m => m.pos ? m.serving === 'no' && (m.gen || '') === g
      : g && (m.gen === g || m.id === cfgId(g) || (/^div/.test(m.id) && m.id.endsWith('_g' + g))));
    const n = docs.filter(m => m.pos).length;
    if (!confirm(`Delete ${g ? 'Generation ' + g : 'all members without a generation'}?\n\n${n} member record(s) will be deleted. This cannot be undone.`)) return;
    genSel = null;
    await run(async () => { for (const m of docs) await remove('council', m.id); });
    drawCouncil();
  }
  else if (act === 'rendiv') { const g = b.dataset.gen, n = prompt('Division name', divName(id, g)); if (n && n.trim()) await run(() => put('council', {id: 'div' + id + (g ? '_g' + g : ''), judul: n.trim().slice(0, 40)})); }
  else if (act === 'savec') {
    const o = {id: id || uid(), src: pendingImg || ''};
    ['pos','name','cls','gen','period','status','serving','bio'].forEach(k => o[k] = $('#c_' + k).value.trim());
    if (!o.name) return alert('A name is required.');
    if (o.serving === 'no' && !o.gen) return alert('Enter the council generation for a former member.');
    const taken = !/^mem/.test(o.pos) && db.council.some(m => m.id !== o.id && m.pos === o.pos && (m.serving === 'no') === (o.serving === 'no') && genOf(m) === genOf(o));
    if (taken) return alert('This position is already filled. Edit that person first.');
    if (await run(() => put('council', o))) closeModal();
  }
  else if (act === 'rmmore') { moreP.splice(+id, 1); drawMore(); }
  else if (act === 'rmwin') { winners.splice(+id, 1); drawWin(); }
  else if (act === 'scrollAnn') $('#announce').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  else if (act === 'rmStudent') { if (confirm('Remove this student? They will no longer be able to log in.')) { await run(() => removeStudent(id)); drawStuList(); } }
  else if (act === 'doImport') {
    const {rows, bad} = parseRoster($('#impTxt').value), out = $('#impOut');
    if (!rows.length) return out.innerHTML = `<div class="ok bad">No valid lines found. Use: Full name, username, password (at least 6 characters).${bad.length ? ' Lines with problems: ' + bad.length + '.' : ''}</div>`;
    b.disabled = true; let res;
    try { res = await importStudents(rows, (i, n) => out.innerHTML = `<div class="ok">Creating account ${i} of ${n}…</div>`); }
    catch (err) { console.error(err); b.disabled = false; return out.innerHTML = '<div class="ok bad">The import stopped because of an error. Please check your connection and your Firestore rules, then try again.</div>'; }
    b.disabled = false; drawStuList();
    const left = [...res.failed, ...(res.remaining || [])];
    $('#impTxt').value = left.map(r => `${r.name}, ${r.username}, ${r.password}`).join('\n');
    out.innerHTML = `<div class="ok${left.length || bad.length ? ' bad' : ''}">Created: ${res.created}. Already existed: ${res.existing}.${res.stopped ? ' Firebase limits how many new accounts can be created per hour (about 100). Wait an hour, then press the button again. Accounts that already exist are skipped.' : ''}${res.failed.length ? ` Failed: ${res.failed.length} (username already used with another password, or an error). They stay in the box so you can fix them.` : ''}${bad.length ? ` Skipped ${bad.length} invalid line(s).` : ''}</div>`;
  }
  else if (act === 'data') showData();
  else if (act === 'csvA') csv([['Time','Category','Name','Message'], ...db.aspirasi.map(a => [a.waktu, a.kat, a.nama, a.isi])], 'opinions.csv');
  else if (act === 'csvD') csv([['Competition','Name','Class','Phone','Time'], ...db.daftar.map(d => [d.lomba, d.nama, d.kelas, d.telp, d.waktu])], 'registrations.csv');
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'lp' || e.target.id === 'le')) { const lb = document.querySelector('[data-act=doLogin]'); if (lb) lb.click(); } if (e.key === 'Escape') { closeModal(); $('#lb').hidden = true; } });
if (LOCAL) { setMe(JSON.parse(sessionStorage.getItem('focus_me') || 'null')); document.body.classList.remove('booting'); }
rebuild();

/* ---- Firebase (shared, real-time) ---- */
if (!LOCAL) {
  const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [{initializeApp}, F, A] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-firestore.js'), import(V + 'firebase-auth.js')]);
  const app = initializeApp(FIREBASE_CONFIG), fs = F.getFirestore(app), auth = A.getAuth(app);
  put = (c, o) => { const {recap, ...d} = o; return F.setDoc(F.doc(fs, c, d.id), d); };
  remove = (c, id) => F.deleteDoc(F.doc(fs, c, id));
  // Recap photos live in their own documents (recapPhotos), so a recap can hold up to 25 photos.
  const thumb = src => new Promise(res => { const im = new Image(); im.onload = () => { const k = Math.min(1, 360 / im.width), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .65)); }; im.src = src; });
  const ALB = {recaps: 'recapPhotos', batches: 'batchPhotos'};
  const photoDocs = async (c, rid) => (await F.getDocs(F.query(F.collection(fs, ALB[c]), F.where('rid', '==', rid)))).docs;
  getPhotos = async (c, rid) => { const l = (await photoDocs(c, rid)).map(d => d.data()).sort((a, b) => a.i - b.i); return l.length ? l : ((db[c][rid] || {}).photos || []); };
  const studentDocs = async rid => (await F.getDocs(F.query(F.collection(fs, 'batchStudents'), F.where('rid', '==', rid)))).docs;
  getStudents = async rid => { const l = (await studentDocs(rid)).map(d => d.data()).sort((a, b) => a.i - b.i); return l.length ? l : ((db.batches[rid] || {}).students || []); };
  putAlbum = async (c, id, r) => {
    const old = await photoDocs(c, id), b = F.writeBatch(fs), {photos, students = [], ...meta} = r, cp = photos[r.ci || 0] || photos[0];
    old.forEach(d => b.delete(d.ref));
    photos.forEach((p, i) => b.set(F.doc(fs, ALB[c], id + '_' + i), {rid: id, i, src: p.src, cap: p.cap || ''}));
    if (c === 'batches') {
      (await studentDocs(id).catch(() => [])).forEach(d => b.delete(d.ref));
      students.forEach((x, i) => b.set(F.doc(fs, 'batchStudents', id + '_' + i), {rid: id, i, src: x.src, name: x.name || '', motto: x.motto || ''}));
    }
    b.set(F.doc(fs, c, id), {...meta, cover: cp ? await thumb(cp.src) : '', n: photos.length, ns: students.length});
    await b.commit();
  };
  removeAlbum = async (c, id) => { const b = F.writeBatch(fs); (await photoDocs(c, id)).forEach(d => b.delete(d.ref)); if (c === 'batches') (await studentDocs(id).catch(() => [])).forEach(d => b.delete(d.ref)); b.delete(F.doc(fs, c, id)); await b.commit(); };
  addRec = (c, o) => F.addDoc(F.collection(fs, c), o);
  // ---- student accounts, login gate, opinion cooldown ----
  // A second app instance creates accounts, so the admin stays logged in during an import.
  const auth2 = A.getAuth(initializeApp(FIREBASE_CONFIG, 'enroll'));
  const cdoc = () => F.doc(fs, 'cooldowns', auth.currentUser.uid);
  getCooldown = async () => {
    if (!auth.currentUser) return 0;
    const d = await F.getDoc(cdoc());
    return d.exists() && d.data().at ? Math.max(0, d.data().at.toMillis() + CD - Date.now()) : 0;
  };
  sendOpinion = async o => {
    if (!auth.currentUser) throw {code: 'no-auth'};
    const b = F.writeBatch(fs);
    b.set(cdoc(), {at: F.serverTimestamp()});
    b.set(F.doc(F.collection(fs, 'aspirasi')), o);
    await b.commit();
  };
  loginStudent = (u, p) => A.signInWithEmailAndPassword(auth, toEmail(u), p);
  loginAdmin = (em, p) => A.signInWithEmailAndPassword(auth, em.trim(), p);
  signOutAll = () => A.signOut(auth);
  removeStudent = id => F.deleteDoc(F.doc(fs, 'students', id));
  importStudents = async (rows, step) => {
    const res = {created: 0, existing: 0, failed: []};
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]; step(i + 1, rows.length);
      try {
        let cred;
        try { cred = await A.createUserWithEmailAndPassword(auth2, toEmail(r.username), r.password); res.created++; }
        catch (e) { if (e.code !== 'auth/email-already-in-use') throw e; cred = await A.signInWithEmailAndPassword(auth2, toEmail(r.username), r.password); res.existing++; }
        await F.setDoc(F.doc(fs, 'students', cred.user.uid), {name: r.name, username: r.username});
        await A.signOut(auth2);
      } catch (e) {
        console.error(e);
        if (e.code === 'auth/too-many-requests' || e.code === 'auth/quota-exceeded') { res.stopped = true; res.remaining = rows.slice(i); break; }
        res.failed.push({...r, code: e.code || 'error'});
      }
    }
    return res;
  };
  let unsubs = [];
  const warned = new Set();
  const watch = (c, done) => unsubs.push(F.onSnapshot(F.collection(fs, c), snap => { done(snap.docs.map(d => ({...d.data(), id: d.id}))); ready = true; rebuild(); }, e => {
    console.error(c, e); ready = true; render();
    if (admin && !warned.has(c)) { warned.add(c); alert(`Could not load “${c}”. Please make sure your Firestore rules include this collection (see firestore.rules) and click Publish.`); }
  }));
  const startData = () => {
    watch('lomba', r => db.lomba = r); watch('notices', r => db.notices = r); watch('council', r => db.council = r); watch('prestasi', r => db.prestasi = r); watch('event', r => db.event = r);
    watch('recaps', r => { db.recaps = {}; r.forEach(x => db.recaps[x.id] = x); });
    watch('batches', r => { db.batches = {}; r.forEach(x => db.batches[x.id] = x); });
    if (admin) {
      ['aspirasi', 'daftar'].forEach(c => unsubs.push(F.onSnapshot(F.collection(fs, c), snap => { db[c] = snap.docs.map(d => d.data()).sort((a, b) => (b.ts || 0) - (a.ts || 0)); }, e => console.error(c, e))));
      watch('students', r => { db.students = r.sort((a, b) => String(a.name).localeCompare(String(b.name))); drawStuList(); });
    }
  };
  const stopData = () => {
    unsubs.forEach(f => f()); unsubs = [];
    Object.assign(db, {lomba: [], prestasi: [], event: [], recaps: {}, batches: {}, aspirasi: [], daftar: [], students: [], notices: [], council: []}); ready = false;
  };
  A.onAuthStateChanged(auth, async u => {
    stopData();
    if (!u) { setMe(null); document.body.classList.remove('booting'); return; }
    try {
      if ((u.email || '').endsWith(STUDENT_DOMAIN)) {
        const d = await F.getDoc(F.doc(fs, 'students', u.uid));
        if (!d.exists()) { await A.signOut(auth); return gateMsg('This account is not active. Please contact the Student Council.'); }
        setMe({role: 'student', uid: u.uid, name: d.data().name});
      } else {
        await F.getDocs(F.query(F.collection(fs, 'daftar'), F.limit(1))); // only the admin may read this
        setMe({role: 'admin', uid: u.uid, name: 'Admin'});
      }
    } catch (e) { console.error(e); await A.signOut(auth); return gateMsg('This account does not have access.'); }
    document.body.classList.remove('booting');
    startData();
  });
}