/* SimuTAC · Núcleo: utilidades DOM, almacenamiento por alumno, router, modales */
(function () {
  const ST = (window.ST = window.ST || {});
  ST.version = '1.1.0';

  // ---------------- DOM ----------------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  }
  Object.assign(ST, { $, $$, h });
  ST.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  ST.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  ST.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  ST.fmt = (x, d = 1) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
  ST.mmss = (s) => { s = Math.max(0, Math.round(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  ST.date = (d) => new Date(d).toLocaleDateString('es-ES');
  ST.dateTime = (d) => new Date(d).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
  ST.age = (fnac) => { const b = new Date(fnac), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };
  ST.fdate = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  ST.shuffle = (arr, r = Math.random) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  ST.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  ST.inRange = (x, r) => r && x >= r[0] - 1e-9 && x <= r[1] + 1e-9;

  // Firma sencilla para detectar ediciones manuales del archivo exportado (no es cifrado)
  ST.hash = function (str) {
    let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  };
  const SALT = 'SimuTAC·TSIDMN·1351';

  // ---------------- Almacenamiento (por técnico/alumno) ----------------
  const KEY = 'simutac.v1';
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.users) return d; } catch (e) { /* vacío */ }
    return { users: {}, current: null, shift: null, settings: { mode: 'guiado' } };
  }
  const DB = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { ST.toast('No se pudo guardar el progreso (almacenamiento lleno o bloqueado).', 'bad'); } }
  ST.db = DB; ST.save = save;
  ST.user = () => (DB.current && DB.users[DB.current]) || null;
  ST.userName = (u = ST.user()) => (u ? `${u.nombre} ${u.apellidos}`.trim() : '');
  ST.login = function ({ nombre, apellidos, grupo, dni }) {
    const norm = (s) => s.trim().replace(/\s+/g, ' ');
    nombre = norm(nombre); apellidos = norm(apellidos); grupo = norm(grupo || ''); dni = norm(dni || '');
    const id = (nombre + '|' + apellidos + '|' + grupo).toLowerCase();
    let u = Object.values(DB.users).find((x) => x.key === id);
    if (!u) { u = { id: ST.uid(), key: id, nombre, apellidos, grupo, dni, created: Date.now(), attempts: [], quizzes: [], labs: [], sessions: [] }; DB.users[u.id] = u; }
    u.sessions.push(Date.now()); if (u.sessions.length > 200) u.sessions.shift();
    DB.current = u.id; save(); return u;
  };
  ST.logout = () => { DB.current = null; save(); };
  ST.record = function (kind, entry) {
    const u = ST.user(); if (!u) return;
    entry = Object.assign({ id: ST.uid(), date: Date.now() }, entry);
    (u[kind] = u[kind] || []).push(entry); save(); return entry;
  };
  /** Archivo firmado: el profesor puede comprobar que no se ha modificado */
  ST.signData = (data) => JSON.stringify({ data, sig: ST.hash(SALT + JSON.stringify(data)) }, null, 1);
  ST.exportUser = function (u = ST.user()) {
    const exams = (u.exams || []).map((e) => ({ date: e.date, code: e.code, title: e.title, estado: e.estado, intento: e.intento }));
    const payload = { app: 'SimuTAC', version: ST.version, exported: Date.now(), user: { nombre: u.nombre, apellidos: u.apellidos, grupo: u.grupo, dni: u.dni, created: u.created }, attempts: u.attempts, quizzes: u.quizzes, labs: u.labs, libre: u.libre || [], exams, sessions: u.sessions };
    return ST.signData(payload);
  };
  ST.verifyImport = function (text) {
    const o = JSON.parse(text);
    if (!o || !o.data || o.data.app !== 'SimuTAC') throw new Error('No es un archivo de SimuTAC');
    const ok = ST.hash(SALT + JSON.stringify(o.data)) === o.sig;
    return { data: o.data, ok };
  };
  ST.download = function (filename, text, type = 'application/json') {
    const blob = new Blob([text], { type }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  ST.fileSlug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

  // ---------------- Turno (inicio de jornada del equipo) ----------------
  ST.shift = function () {
    const today = new Date().toISOString().slice(0, 10);
    if (!DB.shift || DB.shift.date !== today) DB.shift = { date: today, on: false, warm: false, cal: false, checks: {}, lastScan: null, warmAt: null };
    const s = DB.shift;
    // el tubo se enfría si pasan más de 2 h sin disparar
    const ref = Math.max(s.lastScan || 0, s.warmAt || 0);
    s.cold = !s.warm || (ref && Date.now() - ref > 2 * 3600 * 1000);
    return s;
  };

  // ---------------- Router ----------------
  const routes = {};
  ST.route = (name, fn) => (routes[name] = fn);
  ST.go = (hash) => { if (location.hash === '#' + hash) render(); else location.hash = hash; };
  let leaveGuard = null;
  ST.setLeaveGuard = (fn) => (leaveGuard = fn);
  async function render() {
    const raw = location.hash.slice(1) || 'inicio';
    const [name, ...args] = raw.split('/');
    if (leaveGuard) { const g = leaveGuard; leaveGuard = null; if (g(name) === false) return; }
    if (!ST.user() && name !== 'profesor' && name !== 'acerca') { routes.login(); return; }
    const fn = routes[name] || routes.inicio;
    $$('.nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === name));
    window.scrollTo(0, 0);
    fn(...args.map(decodeURIComponent));
  }
  ST.render = render;
  window.addEventListener('hashchange', render);

  // ---------------- Modal y avisos ----------------
  ST.modal = function (title, content, buttons = [{ t: 'Cerrar', v: null, cls: 'btn' }], opts = {}) {
    return new Promise((resolve) => {
      const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape' && !opts.noEsc) close(null); };
      const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : '') + (opts.cls ? ' ' + opts.cls : '') },
        h('div', { class: 'modal-h' }, title),
        h('div', { class: 'modal-b' }, typeof content === 'string' ? h('div', { html: content }) : content),
        h('div', { class: 'modal-f' }, buttons.map((b) => h('button', { class: b.cls || 'btn', onclick: () => { if (b.check && !b.check()) return; close(typeof b.v === 'function' ? b.v() : b.v); } }, b.t))));
      const back = h('div', { class: 'modal-back' }, box);
      document.body.append(back); document.addEventListener('keydown', onKey);
      const f = box.querySelector('input,select,textarea,button.primary'); if (f) setTimeout(() => f.focus(), 30);
    });
  };
  ST.confirm = (title, text, yes = 'Aceptar', no = 'Cancelar') => ST.modal(title, text, [{ t: no, v: false }, { t: yes, v: true, cls: 'btn primary' }]);
  ST.toast = function (msg, type = 'info', ms = 3800) {
    let wrap = $('#toasts'); if (!wrap) { wrap = h('div', { id: 'toasts' }); document.body.append(wrap); }
    const t = h('div', { class: 'toast ' + type }, msg); wrap.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  };

  // ---------------- Pantalla de identificación del técnico ----------------
  ST.route('login', () => {
    const root = ST.clear($('#app'));
    $('#topnav').classList.add('hidden');
    const known = Object.values(DB.users).sort((a, b) => (b.sessions.slice(-1)[0] || 0) - (a.sessions.slice(-1)[0] || 0));
    const f = { nombre: h('input', { placeholder: 'Nombre', autocomplete: 'given-name' }), apellidos: h('input', { placeholder: 'Apellidos', autocomplete: 'family-name' }), grupo: h('input', { placeholder: 'p. ej. 2.º TSIDMN · Grupo A' }), dni: h('input', { placeholder: 'Opcional' }) };
    const err = h('div', { class: 'err' });
    const go = () => {
      if (f.nombre.value.trim().length < 2 || f.apellidos.value.trim().length < 2) { err.textContent = 'Escribe tu nombre y tus apellidos: tus resultados se guardan a tu nombre para la evaluación.'; return; }
      if (!f.grupo.value.trim()) { err.textContent = 'Indica tu grupo o curso.'; return; }
      ST.login({ nombre: f.nombre.value, apellidos: f.apellidos.value, grupo: f.grupo.value, dni: f.dni.value });
      $('#topnav').classList.remove('hidden'); ST.updateUserBadge(); ST.go('inicio');
    };
    Object.values(f).forEach((i) => i.addEventListener('keydown', (e) => e.key === 'Enter' && go()));
    root.append(h('div', { class: 'login' },
      h('div', { class: 'login-card' },
        h('div', { class: 'login-logo' }, h('span', { class: 'ring' }), h('div', null, h('b', null, 'SimuTAC'), h('small', null, 'Simulador de consola de TC para Técnicos Superiores en Imagen para el Diagnóstico'))),
        h('h2', null, 'Identificación del técnico'),
        h('p', { class: 'muted' }, 'Como en la consola real, cada exploración queda registrada con el técnico responsable. Tus casos, prácticas y autoevaluaciones se guardan a tu nombre y podrás exportarlos para que tu profesor los evalúe.'),
        h('div', { class: 'grid2' }, h('label', null, 'Nombre', f.nombre), h('label', null, 'Apellidos', f.apellidos), h('label', null, 'Grupo / curso', f.grupo), h('label', null, 'DNI o n.º de expediente', f.dni)),
        err,
        h('div', { class: 'row end' }, h('button', { class: 'btn primary big', onclick: go }, 'Iniciar sesión')),
        known.length ? h('div', { class: 'known' }, h('div', { class: 'muted small' }, 'Técnicos registrados en este equipo:'),
          known.slice(0, 12).map((u) => h('button', { class: 'chip', onclick: () => { DB.current = u.id; u.sessions.push(Date.now()); save(); $('#topnav').classList.remove('hidden'); ST.updateUserBadge(); ST.go('inicio'); } }, `${u.nombre} ${u.apellidos} · ${u.grupo}`))) : null,
        h('div', { class: 'row between small muted' }, h('a', { href: '#profesor' }, 'Modo profesor (importar y evaluar)'), h('a', { href: '#acerca' }, 'Acerca de SimuTAC')))));
    setTimeout(() => f.nombre.focus(), 50);
  });

  ST.updateUserBadge = function () {
    const u = ST.user(); const b = $('#userbadge'); if (!b) return;
    ST.clear(b);
    if (u) b.append(h('span', { class: 'who' }, h('i', null, 'Técnico: '), `${u.nombre} ${u.apellidos}`, h('small', null, u.grupo)), h('button', { class: 'btn tiny', title: 'Cambiar de técnico', onclick: async () => { if (await ST.confirm('Cerrar sesión', 'Tu progreso queda guardado en este equipo. ¿Cambiar de técnico?')) { ST.logout(); ST.go('login'); } } }, 'Salir'));
  };
})();
