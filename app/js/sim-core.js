/* SimuTAC · Simulador: estado del caso, puntuación, consola y utilidades compartidas por los pasos */
(function () {
  const ST = window.ST; const { h, $, clear } = ST;
  const SIM = (ST.sim = { steps: {}, });
  const PH = () => ST.phantom, PX = () => ST.physics;

  SIM.stepList = [
    { id: 'equipo', label: 'Equipo', sub: 'Inicio de jornada' },
    { id: 'paciente', label: 'Paciente', sub: 'Petición y protocolo' },
    { id: 'prep', label: 'Preparación', sub: 'Entrevista y consentimiento' },
    { id: 'via', label: 'Vía venosa', sub: 'Canalización' },
    { id: 'posicion', label: 'Posición', sub: 'Sala y centrado' },
    { id: 'scout', label: 'Topograma', sub: 'Scout' },
    { id: 'scanrx', label: 'Scan Rx', sub: 'Series y parámetros' },
    { id: 'contraste', label: 'Inyector', sub: 'Contraste y sincronización' },
    { id: 'adquisicion', label: 'Adquisición', sub: 'Start Scan' },
    { id: 'imagenes', label: 'Imágenes', sub: 'Visor y PACS' },
    { id: 'cierre', label: 'Cierre', sub: 'Ficha y cuidados' },
  ];

  // ---------------- Estado del caso ----------------
  SIM.newRun = function (caseId, mode) {
    const c = typeof caseId === 'object' ? caseId : ST.caseById(caseId);
    const P = c.patient;
    mode = c.sandbox ? 'libre' : mode || (ST.db.settings && ST.db.settings.mode) || 'guiado';
    const run = {
      caseId: c.id, case: c, mode, stepList: SIM.stepsFor(c, mode), started: Date.now(), step: 0, items: [], log: [], seed: (Date.now() % 100000) + 7,
      s: {
        request: Object.assign({}, c.request), interview: [], decisions: {}, metalRemoved: [], oral: 'none', rectal: 'none', co2: false,
        reg: { id: P.nhc, nombre: `${P.ap1} ${P.ap2}, ${P.nombre}`, fnac: c.request.fnac || P.fnac, nhc: c.request.nhc || P.nhc, sexo: P.sexo, peso: P.peso, talla: P.talla },
        protocolId: null, iv: { sites: [], gauge: null, order: [], none: false, patency: false },
        pos: { pos: null, orient: null, arms: null, acc: [], offset: -60 - (c.id.length % 4) * 10, landmark: null, landmarkSet: false, reg: null },
        scout: { plane: '180', kv: 120, ma: 20, from: null, to: null, done: false, n: 0 },
        series: [], inj: null, acq: null, view: { measures: [], windowsUsed: [], phaseAns: null, artAns: [], fixAns: [], urgent: null, recons: [], pacs: [], pacsSent: false, alerted: false },
        close: { care: [], ficha: {} },
      },
    };
    run.s.pos.offset = Math.max(-90, Math.min(-40, run.s.pos.offset));
    if (mode === 'autonomo') SIM.autoInit(run);
    return run;
  };
  /** Pasos de una sesión: los 11 del supuesto o, en la sala libre, solo los técnicos (y la puesta en marcha si el equipo no está listo) */
  SIM.stepsFor = function (c, mode) {
    if (!c.sandbox) return SIM.stepList;
    const sh = ST.shift(), ids = ['paciente', 'via', 'posicion', 'scout', 'scanrx', 'contraste', 'adquisicion', 'imagenes'];
    if (!sh.on || sh.cold || !sh.cal) ids.unshift('equipo');
    const sub = { paciente: ['Protocolo', 'Exploración y paciente'], imagenes: ['Imágenes', 'Visor y posprocesado'] };
    return ids.map((id) => { const b = SIM.stepList.find((x) => x.id === id); return sub[id] ? { id, label: sub[id][0], sub: sub[id][1] } : b; });
  };
  SIM.modeLabel = { guiado: 'Guiado (corrección por pasos)', examen: 'Examen (corrección al final)', autonomo: 'Autónomo (orden libre, corrección al final)', libre: 'Sala libre (sin nota)' };

  // ítems de evaluación: ok puede ser booleano o 0..1
  SIM.add = function (run, step, ra, ce, ok, text, opt = {}) {
    run.items.push({ step, ra, ce, ok: ok === true ? 1 : ok === false ? 0 : ok, w: opt.w || 1, text, fb: opt.fb || '', critical: !!opt.critical && !ok, ref: opt.ref || '' });
  };
  SIM.note = (run, text, type = 'info') => { run.log.push({ t: Date.now(), text, type }); SIM.renderLog && SIM.renderLog(run); };

  SIM.score = function (run) {
    const byRA = {}; let tot = 0, totW = 0;
    for (const it of run.items) { const r = (byRA[it.ra] = byRA[it.ra] || { s: 0, w: 0, n: 0 }); r.s += it.ok * it.w; r.w += it.w; r.n++; tot += it.ok * it.w; totW += it.w; }
    const ras = {}; for (const [k, v] of Object.entries(byRA)) ras[k] = Math.round((v.s / v.w) * 100) / 10;
    const crit = run.items.filter((i) => i.critical).length;
    let global = totW ? (tot / totW) * 10 : 0;
    if (crit) global = Math.min(global, 4.9); // un error crítico impide aprobar el caso
    return { global: Math.round(global * 10) / 10, ras, crit, n: run.items.length };
  };

  // ---------------- Geometría del paciente ----------------
  SIM.hs = (run) => run.case.patient.talla / 175;
  SIM.z = (run, name, off = 0) => ST.LZ[name] * SIM.hs(run) + off;
  SIM.zDefault = (ref) => ST.LZ[ref[0]] + ref[1]; // rango por defecto del protocolo (adulto medio)
  SIM.lmZ = (run) => (run.s.pos.landmark ? ST.landmarkZ[run.s.pos.landmark] * SIM.hs(run) : 0);
  SIM.loc = function (run, z) { const d = z - SIM.lmZ(run); return (d < 0 ? 'S' : 'I') + ST.fmt(Math.abs(d), 1); };
  SIM.scenesIn = function (run, a, b) {
    const hs = SIM.hs(run), lo = Math.min(a, b), hi = Math.max(a, b);
    const list = Object.entries(PH().scenes).filter(([, sc]) => sc.z * hs >= lo - 2 && sc.z * hs <= hi + 2).map(([id, sc]) => ({ id, z: sc.z * hs }));
    list.sort((x, y) => (a <= b ? x.z - y.z : y.z - x.z));
    return list;
  };
  SIM.regionOf = (s) => (s.sfov === 'Small Head' || s.sfov === 'Head' ? 'head' : 'body');
  SIM.doseRegion = (run) => { const r = (ST.protocols[run.s.protocolId] || {}).region || 'abdomen'; return r; };
  SIM.patientDiam = (run) => run.case.patient.diam;
  /** NRD orientativo del estudio, corregido por tamaño del paciente (los NRD se definen para un adulto estándar) */
  SIM.drlFor = function (run) {
    const pr = ST.protocols[run.s.protocolId] || {}, reg = SIM.doseRegion(run);
    const base = pr.drl || (PX().drl[reg] || PX().drl.abdomen).dlp;
    const f = reg === 'head' ? 1 : Math.max(1, Math.pow(SIM.patientDiam(run) / 300, 1.6));
    return { dlp: Math.round(base * f / 10) * 10, adj: f > 1.05 };
  };

  SIM.variant = function (run) {
    const c = run.case, s = run.s, v = Object.assign({}, c.variant);
    v.extras = (c.variant.extras || []).slice();
    for (const m of c.metalItems) if (m.shape && !m.keep && !s.metalRemoved.includes(m.id)) for (const sc of m.scenes) v.extras.push({ scene: sc, shapes: [m.shape] });
    if (s.pos.arms === 'abajo') v.armsDown = true;
    if (s.pos.pos === 'prono') v.prone = true;
    return v;
  };
  SIM.bodyWidth = function (run, sceneId, v) {
    const shapes = PH().buildShapes(sceneId, v || SIM.variant(run));
    let m = 0;
    for (const sh of shapes) {
      if (!['skin', 'muscle', 'bone', 'fat'].includes(sh.t)) continue;
      if (sh.k === 'e') m = Math.max(m, Math.abs(sh.cx) + Math.max(sh.rx, sh.ry)); else for (const [x] of sh.pts) m = Math.max(m, Math.abs(x));
    }
    return 2 * m;
  };

  // ---------------- Inyector ----------------
  SIM.gaugeK = { '18G': 3.2, '20G': 5, '22G': 7, '24G': 14 };
  SIM.pressure = function (inj, gauge) {
    const pr = ST.products[inj.product] || ST.products.iohexol350;
    let visc = inj.warm ? pr.visc37 : pr.visc20;
    const dil = (inj.dilution || 100) / 100; visc *= 0.25 + 0.75 * dil;
    const k = SIM.gaugeK[gauge] || 5;
    const psi = inj.flow * visc * k;
    const lim = inj.pLimit || 300;
    return { psi, limited: psi > lim, flowEff: psi > lim ? lim / (visc * k) : inj.flow };
  };
  SIM.injection = function (run) {
    const inj = run.s.inj; if (!inj || !inj.iv) return null;
    const p = SIM.pressure(inj, run.s.iv.gauge);
    const pr = ST.products[inj.product] || ST.products.iohexol350;
    let vol = inj.vol || 0;
    const acq = run.s.acq;
    if (acq && acq.extravasation != null) vol = Math.min(vol, p.flowEff * acq.extravasation);
    const sites = run.s.iv.sites; const site = sites[0] || 'mano_der';
    return { conc: pr.conc, vol, flow: p.flowEff, saline: inj.saline || 0, site, dilution: (inj.dilution || 100) / 100, psi: p.psi, limited: p.limited };
  };
  SIM.sim = function (run) {
    const i = SIM.injection(run); if (!i) return null;
    const key = JSON.stringify(i);
    if (run._simKey !== key) {
      const P = run.case.patient;
      run._sim = PX().simulate({ weight: P.peso, gfr: P.fg == null ? 80 : P.fg, coFactor: P.coFactor || (P.edad > 75 ? 0.9 : 1) }, i);
      run._simKey = key;
    }
    return run._sim;
  };
  SIM.injSide = function (run) {
    const s = run.s.iv.sites; if (s.length > 1) return 'B';
    return s[0] && /_izq$/.test(s[0]) ? 'L' : 'R';
  };

  // ---------------- Parámetros efectivos y artefactos por imagen ----------------
  SIM.seriesMas = function (run, se) {
    const reg = SIM.regionOf(se) === 'head' ? 'head' : (ST.protocols[run.s.protocolId] || {}).region || 'abdomen';
    const p = Object.assign({}, se, { scoutKv: run.s.scout.kv, scoutOffset: run.s.pos.offset });
    p._mas = null; const mas = PX().effectiveMas(p, { diam: SIM.patientDiam(run) }, reg === 'head' ? 'head' : 'body', ST.shift());
    return { mas, limited: p._limited, reg };
  };
  SIM.seriesDose = function (run, se) {
    const { mas } = SIM.seriesMas(run, se);
    const len = Math.abs(se.to - se.from);
    const d = PX().dose(Object.assign({}, se, { _mas: mas }), SIM.regionOf(se) === 'head' ? 'head' : SIM.doseRegion(run), len);
    const t = PX().scanTime(se, len);
    return Object.assign(d, { mas, len, t, imgs: Math.ceil(len / (se.interval || se.thick)) + 1, ma: mas / se.rot });
  };
  SIM.seriesSigma = function (run, se, kernel, thick) {
    const { mas, reg } = SIM.seriesMas(run, se);
    return PX().noiseSigma(Object.assign({}, se, { _mas: mas }), { diam: SIM.patientDiam(run) }, reg === 'head' ? 'head' : 'body', ST.shift(), { kernel, thick, offCenter: run.s.pos.offset, armsDown: run.s.pos.arms === 'abajo' && reg !== 'head' });
  };
  SIM.regMismatch = function (run) {
    const p = run.s.pos; if (!p.reg || !p.orient || !p.pos) return false;
    return p.reg !== SIM.posCode(p.orient, p.pos);
  };
  SIM.posCode = (orient, pos) => (orient === 'pies' ? 'FF' : 'HF') + ({ supino: 'S', prono: 'P', lat_d: 'DR', lat_i: 'DL' }[pos] || 'S');

  /** Artefactos de un corte (sin renderizar) */
  SIM.levelArt = function (run, se, sceneId, t) {
    const c = run.case, s = run.s, v = SIM.variant(run);
    const sc = PH().scenes[sceneId];
    const sim = t != null && t >= 0 ? SIM.sim(run) : null;
    const A = { streakSources: [] }; const flags = {};
    const mar = se.mar, shapes = PH().buildShapes(sceneId, v);
    // fuentes de estrías agrupadas: cada objeto metálico (o vena con contraste denso) es una sola fuente aunque el corte lo divida en varias formas
    const cluster = (list, gap) => { const out = []; for (const p of list) { const q = out.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < gap); if (q) { q.r = Math.max(q.r, p.r); } else out.push(Object.assign({}, p)); } return out; };
    const metals = cluster(shapes.filter((sh) => sh.t === 'metal').map((sh) => ({ x: sh.k === 'e' ? sh.cx : sh.pts[0][0], y: sh.k === 'e' ? sh.cy : sh.pts[0][1], r: sh.k === 'e' ? Math.max(sh.rx, sh.ry) : 4 })), 18);
    for (const m of metals) { flags.metal = true; A.streakSources.push({ x: m.x, y: m.y, strength: (mar ? 35 : 140) * Math.min(1.6, m.r / 6 + 0.5), range: 120, seed: Math.round(m.x * 7 + m.y) }); }
    if (sim && sc.z > 240 && sc.z < 420) {
      const svc = PX().at(sim.curves.svc, t) * PX().iodineKvFactor(se.kv);
      if (svc > 1000) {
        const st = Math.min(170, (svc - 900) / 8), side = SIM.injSide(run);
        const veins = cluster(shapes.filter((sh) => sh.k === 'e' && (sh.t === 'svc' || (sh.t === 'veinR' && side !== 'L') || (sh.t === 'veinL' && side !== 'R'))).map((sh) => ({ x: sh.cx, y: sh.cy, r: sh.rx })), 25);
        veins.forEach((p, i) => { A.streakSources.push({ x: p.x, y: p.y, strength: st * (p.x > 0 ? 1.2 : 1), range: 90, seed: 31 + i }); flags.svc = true; });
      }
    }
    const bodyReg = sc.region !== 'head' && sc.region !== 'neck';
    if (s.pos.arms === 'abajo' && bodyReg && sc.region !== 'limb') { A.darkBand = [[-200, 8], [200, 8], 55]; A.photonStarvation = 22; flags.arms = true; }
    if (sc.region === 'head' && Math.abs(sc.z - 120) < 14) A.darkBand = [[-46, 24], [46, 24], (se.kv >= 140 ? 14 : se.kv >= 120 ? 28 : 42) * (1 - Math.abs(sc.z - 120) / 14)];
    let motion = 0;
    if (bodyReg && sc.region !== 'limb' && se.breath === 'none') motion = 3;
    if (sc.region === 'neck' && se.breath === 'insp') motion = 1.5;
    if (sc.region === 'head' && c.patient.aphasic && !(s.pos.acc.includes('cabezal') && s.pos.acc.includes('cincha'))) motion = 3;
    if (c.patient.child && !s.pos.acc.includes('inmovil_ped')) motion = Math.max(motion, 2);
    if (motion) { A.motion = motion; flags.motion = true; }
    if (ST.shift().noCal) { A.ring = 38; flags.ring = true; }
    const sfov = ST.sfovs[se.sfov] || 500;
    const trunc = SIM.bodyWidth(run, sceneId, v) > sfov + 4;
    if (trunc) flags.trunc = true;
    if (SIM.regMismatch(run)) flags.mirror = true;
    return { A, motion, trunc, sfov, flags, v, sim };
  };

  /** Calcula la imagen (mapa UH) de un nivel de una serie adquirida. opts: {kernel, thick, mar} */
  SIM.image = function (run, se, sceneId, t, opts = {}) {
    const c = run.case, s = run.s;
    const sc = PH().scenes[sceneId];
    const kernel = opts.kernel || se.kernel, thick = opts.thick || se.thick;
    const L = SIM.levelArt(run, Object.assign({}, se, opts.mar ? { mar: true } : {}), sceneId, t);
    const fov = Math.min(se.dfov || sc.fov, L.sfov, sc.region === 'head' ? 300 : 500);
    const sigma = SIM.seriesSigma(run, se, kernel, thick);
    const hu = PH().computeHU({
      scene: sceneId, variant: L.v, fov, t: L.sim ? t : null, sim: L.sim, kv: se.kv, sigma, kernel, asir: se.asir, thickness: thick, seed: (run.seed + (PH().hashStr(sceneId) % 9973) + Math.round((t || 0) * 3)) | 0,
      artifacts: L.A, oral: s.oral, rectal: s.rectal, colonCollapsed: c.id === 'colono' && !s.co2, fecalTag: s.oral === 'tagging', injSide: SIM.injSide(run),
      sfov: L.trunc ? L.sfov : null, shiftY: Math.abs(s.pos.offset) > 15 ? -s.pos.offset * 0.5 : 0, offCenter: Math.abs(s.pos.offset) > 15, mirror: !!L.flags.mirror,
    });
    hu.flags = L.flags; hu.sigma = sigma; hu.fovUsed = fov;
    return hu;
  };

  /** Instante (s desde el inicio de la inyección) en que la serie adquirió la altura z (mm del paciente); null si no hubo contraste */
  SIM.tAtZ = function (r, z) {
    if (r.tt) { if (r.tt.t0 == null) return null; const t = r.tt.t0 + Math.abs(z - r.se.from) / r.tt.sp; return t < 0 ? null : t; }
    const L = (r.levels || []).filter((l) => l.t != null); if (!L.length) return null;
    if (L.length === 1) return L[0].t;
    const a = L[0], b = L[L.length - 1]; return a.t + ((b.t - a.t) * (z - a.z)) / (b.z - a.z || 1);
  };
  /** Pila axial continua de una serie: un corte cada max(grosor, 2,5 mm) en el sentido de adquisición, incluidos los niveles clave */
  SIM.stack = function (run, r, thick) {
    const se = r.se, hs = SIM.hs(run), step = Math.max(thick || se.thick || 5, 2.5), dir = se.to >= se.from ? 1 : -1, len = Math.abs(se.to - se.from);
    const zs = []; for (let d = 0; d <= len + 0.01; d += step) zs.push(se.from + dir * d);
    for (const l of r.levels || []) { let bi = 0, bd = 1e9; zs.forEach((z, i) => { const dd = Math.abs(z - l.z); if (dd < bd) { bd = dd; bi = i; } }); if (bd <= step / 2 + 0.01) zs[bi] = l.z; }
    return zs.map((z) => ({ z, id: PH().sliceId(z / hs), t: SIM.tAtZ(r, z) }));
  };

  /** Lista de artefactos presentes en las imágenes del caso (para evaluar la identificación) */
  SIM.artifactsPresent = function (run) {
    const set = new Set(); const acq = run.s.acq; if (!acq) return set;
    for (const r of acq.series) for (const lv of r.levels) {
      const im = lv.flags; if (!im) continue;
      if (im.metal) set.add('metal'); if (im.svc) set.add('contraste'); if (im.arms) set.add('fotones'); if (im.motion) set.add('movimiento');
      if (im.ring) set.add('anillos'); if (im.trunc) set.add('truncamiento'); if (im.noise) set.add('ruido'); if (im.mirror) set.add('lateralidad');
    }
    return set;
  };
  SIM.artifactTypes = {
    ninguno: 'Ninguno relevante', metal: 'Endurecimiento del haz / metal (estrías)', contraste: 'Estrías por contraste denso en la vena', fotones: 'Infrasaturación de fotones (brazos en el campo)',
    movimiento: 'Movimiento', anillos: 'Anillos', truncamiento: 'Fuera de campo (truncamiento)', ruido: 'Ruido cuántico excesivo', lateralidad: 'Orientación / lateralidad incorrecta',
  };
  SIM.artifactFix = {
    metal: 'Retirar objetos metálicos externos; algoritmo de reducción de metal (MAR)', contraste: 'Suero de arrastre e inyectar por el brazo adecuado (derecho)', fotones: 'Elevar los brazos fuera del campo',
    movimiento: 'Instrucciones de apnea (Auto Voice), inmovilización y explicación', anillos: 'Calibración (Fast Cal); si persiste, servicio técnico', truncamiento: 'Aumentar el SFOV y centrar al paciente',
    ruido: 'Calentar el tubo, ajustar mA/kV, NI o grosor; iterativa', lateralidad: 'Registrar correctamente la posición del paciente en la consola',
  };

  // ---------------- UI comunes ----------------
  SIM.put = (el, ...kids) => { el.append(...kids.flat(Infinity).filter((k) => k != null && k !== false)); return el; };
  SIM.field = (label, input, hint) => h('label', { class: 'fld' }, h('span', null, label), input, hint ? h('small', { class: 'muted' }, hint) : null);
  SIM.sel = (opts, val, on, attrs = {}) => { const s = h('select', attrs, Object.entries(opts).map(([k, v]) => h('option', { value: k }, v))); if (val != null) s.value = val; s.addEventListener('change', () => on(s.value)); return s; };
  SIM.num = (val, on, attrs = {}) => { const i = h('input', Object.assign({ type: 'number', value: val == null ? '' : val, step: 'any' }, attrs)); i.addEventListener('input', () => on(i.value === '' ? null : parseFloat(String(i.value).replace(',', '.')))); return i; };
  SIM.chk = (label, val, on, attrs = {}) => { const i = h('input', Object.assign({ type: 'checkbox', checked: !!val }, attrs)); i.addEventListener('change', () => on(i.checked)); return h('label', { class: 'chk' }, i, h('span', null, label)); };
  SIM.radio = (name, opts, val, on) => h('div', { class: 'radios' }, Object.entries(opts).map(([k, v]) => { const i = h('input', { type: 'radio', name, value: k, checked: val === k }); i.addEventListener('change', () => on(k)); return h('label', { class: 'rad' }, i, h('span', null, v)); }));
  SIM.panel = (title, ...kids) => h('section', { class: 'pnl' }, title ? h('div', { class: 'pnl-h' }, title) : null, h('div', { class: 'pnl-b' }, kids));
  SIM.decisionWidget = function (run, d) {
    const s = run.s; const cur = s.decisions[d.id];
    if (d.type === 'num') return SIM.panel(null, h('div', { class: 'q' }, d.q), h('div', { class: 'row' }, SIM.num(cur, (v) => (s.decisions[d.id] = v), { style: 'width:110px' }), h('span', null, d.unit || '')));
    const opts = h('div', { class: 'opts' });
    const order = run._optOrder = run._optOrder || {};
    if (!order[d.id]) order[d.id] = ST.shuffle(d.opts.map((_, i) => i));
    for (const i of order[d.id]) {
      const o = d.opts[i];
      const inp = h('input', { type: d.multi ? 'checkbox' : 'radio', name: 'd_' + d.id, checked: d.multi ? (cur || []).includes(i) : cur === i });
      inp.addEventListener('change', () => {
        if (d.multi) { const a = new Set(s.decisions[d.id] || []); inp.checked ? a.add(i) : a.delete(i); s.decisions[d.id] = [...a]; } else s.decisions[d.id] = i;
      });
      opts.append(h('label', { class: 'opt' }, inp, h('span', null, o.t)));
    }
    return SIM.panel(null, h('div', { class: 'q' }, d.q, d.multi ? h('small', { class: 'muted' }, ' (varias respuestas)') : null), opts);
  };
  SIM.evalDecisions = function (run, stepId) {
    for (const d of run.case.decisions.filter((x) => x.step === stepId)) {
      const a = run.s.decisions[d.id];
      if (d.type === 'num') { const ok = a != null && Math.abs(a - d.answer) <= (d.tol || 0); SIM.add(run, stepId, d.ra, d.ce, ok, d.q, { fb: (ok ? 'Correcto. ' : `Tu respuesta: ${a == null ? '—' : a} ${d.unit || ''}. `) + d.fb, ref: d.ref, critical: d.critical }); continue; }
      if (d.multi) {
        const sel = new Set(a || []); let good = 0, tot = 0; const wrong = [];
        d.opts.forEach((o, i) => { tot++; if (o.ok === sel.has(i)) good++; else wrong.push((o.ok ? 'Faltó: ' : 'Sobra: ') + o.t); });
        const ok = good === tot ? 1 : Math.max(0, (good - (tot - good)) / tot);
        SIM.add(run, stepId, d.ra, d.ce, ok, d.q, { fb: ok === 1 ? 'Correcto.' : wrong.join(' · '), ref: d.ref, critical: d.critical && ok < 0.5 });
      } else {
        const o = d.opts[a]; const ok = !!(o && o.ok);
        const right = d.opts.find((x) => x.ok);
        SIM.add(run, stepId, d.ra, d.ce, ok, d.q, { fb: o ? (o.fb || (ok ? 'Correcto.' : 'Incorrecto.')) + (ok ? '' : ` Respuesta adecuada: ${right.t}`) : `Sin responder. Respuesta adecuada: ${right.t}`, ref: d.ref, critical: d.critical });
      }
    }
  };

  // ---------------- Consola ----------------
  SIM.start = function (caseId, mode) {
    const run = SIM.newRun(caseId, mode);
    SIM.run = run;
    SIM.mount(run);
    const back = run.case.sandbox ? '#libre' : '#caso/' + run.caseId;
    const msg = run.case.sandbox ? 'Si sales ahora se perderá esta exploración. ¿Salir?' : 'Si sales ahora se perderá este caso (no se guardará la nota). ¿Salir?';
    ST.setLeaveGuard((to) => { if (SIM.run === run && !run.finished) { if (!confirm(msg)) { history.replaceState(null, '', back); return false; } } SIM.run = null; return true; });
  };

  SIM.mount = function (run) {
    ST.sound.stopAll();
    const root = clear($('#app'));
    const c = run.case, P = c.patient, u = ST.user();
    const banner = h('header', { class: 'pbar' },
      h('div', { class: 'pb-l' }, h('div', { class: 'pb-name' }, `${P.ap1.toUpperCase()} ${P.ap2.toUpperCase()}, ${P.nombre}`), h('div', { class: 'pb-sub' }, `ID ${P.nhc} · ${P.sexo === 'F' ? 'Mujer' : 'Varón'} · ${ST.age(P.fnac)} a · ${P.peso} kg · ${P.tipo}`)),
      h('div', { class: 'pb-c' }, h('div', null, h('b', null, c.request.prueba)), h('div', { class: 'pb-sub' }, `Acc. ${c.request.acc} · ${c.request.servicio} · Prioridad: ${c.request.prioridad}`)),
      h('div', { class: 'pb-r' }, h('div', { id: 'tubeheat', class: 'tube' }), h('div', { class: 'pb-sub' }, 'Técnico: ' + ST.userName(u)), h('div', { id: 'clock', class: 'clock' })));
    const modeTag = h('div', { class: 'wf-mode' }, h('small', null, 'Modo: '), h('b', null, SIM.modeLabel[run.mode] || run.mode));
    const wf = run.mode === 'autonomo' ? h('nav', { class: 'wf auto', id: 'autoseq' }, modeTag)
      : h('nav', { class: 'wf' }, run.stepList.map((st, i) => h('div', { class: 'wf-i', id: 'wf-' + st.id }, h('span', { class: 'n' }, i + 1), h('div', null, h('b', null, st.label), h('small', null, st.sub)))), modeTag);
    const stage = h('main', { class: 'stage', id: 'stage' });
    const side = h('aside', { class: 'side' }, h('div', { class: 'pnl' }, h('div', { class: 'pnl-h' }, 'Volante de petición'), h('div', { class: 'pnl-b', id: 'reqbox' })), h('div', { class: 'pnl' }, h('div', { class: 'pnl-h' }, 'Registro de incidencias'), h('div', { class: 'pnl-b log', id: 'logbox' })));
    const foot = h('footer', { class: 'ctrl' },
      h('div', { class: 'ctrl-l' }, h('button', { class: 'btn ghost', onclick: () => ST.go(c.sandbox ? 'libre' : 'supuestos') }, c.sandbox ? '⟵ Salir de la sala' : '⟵ Supuestos'), ST.sound.toggleButton(), h('span', { class: 'gantry', id: 'gantry' }, 'Gantry 0.0° · Mesa —')),
      h('div', { class: 'scanbox', id: 'scanbox' },
        h('button', { class: 'sb sb-move', id: 'sb-move', disabled: true }, 'Mover a scan'),
        h('button', { class: 'sb sb-start', id: 'sb-start', disabled: true }, 'Start Scan'),
        h('button', { class: 'sb sb-pause', id: 'sb-pause', disabled: true }, 'Pausa'),
        h('button', { class: 'sb sb-stop', id: 'sb-stop', disabled: true }, 'Stop'),
        h('span', { class: 'xray', id: 'xray' }, 'X-RAY')),
      h('div', { class: 'ctrl-r' }, h('button', { class: 'btn primary', id: 'nextbtn' }, 'Validar y continuar ⟶')));
    root.append(h('div', { class: 'console' + (run.mode === 'autonomo' ? ' mode-auto' : '') + (c.sandbox ? ' mode-libre' : '') }, banner, wf, stage, side, foot));
    SIM.renderReq(run); SIM.renderLog(run); SIM.tick(run);
    clearInterval(SIM._clk); SIM._clk = setInterval(() => SIM.tick(run), 1000);
    if (run.mode === 'autonomo') SIM.autoHome(run); else SIM.goStep(run, 0);
  };
  SIM.tick = function (run) {
    const c = $('#clock'); if (!c) { clearInterval(SIM._clk); return; }
    c.textContent = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const sh = ST.shift(); const t = $('#tubeheat');
    if (t) { const pct = sh.cold ? 4 : Math.min(85, 22 + (run.s.acq ? 25 : 0)); t.innerHTML = `<span>Tubo</span><i style="width:${pct}%" class="${sh.cold ? 'cold' : ''}"></i><em>${sh.cold ? 'frío' : pct + ' %'}</em>`; }
  };
  SIM.renderReq = function (run) {
    const b = $('#reqbox'); if (!b) return; clear(b);
    const r = run.s.request, P = run.case.patient;
    b.append(h('dl', { class: 'req' },
      h('dt', null, 'Paciente'), h('dd', null, `${P.nombre} ${P.ap1} ${P.ap2}`), h('dt', null, 'F. nacimiento'), h('dd', null, ST.fdate(r.fnac || P.fnac)), h('dt', null, 'NHC'), h('dd', null, r.nhc || P.nhc),
      h('dt', null, 'Servicio'), h('dd', null, `${r.servicio} · ${r.medico}`), h('dt', null, 'Prueba'), h('dd', null, r.prueba), h('dt', null, 'Datos clínicos'), h('dd', null, r.clinica), h('dt', null, 'Prioridad'), h('dd', null, r.prioridad),
      h('dt', null, 'Ubicación'), h('dd', null, P.ubicacion)));
  };
  SIM.renderLog = function (run) {
    const b = $('#logbox'); if (!b) return; clear(b);
    if (!run.log.length) b.append(h('div', { class: 'muted small' }, 'Sin incidencias.'));
    for (const l of run.log.slice(-40)) b.append(h('div', { class: 'logi ' + l.type }, h('time', null, new Date(l.t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })), ' ', l.text));
    b.scrollTop = b.scrollHeight;
  };
  SIM.setGantry = function (run, txt) { const g = $('#gantry'); if (g) g.textContent = txt; };
  SIM.scanButtons = function (cfg = {}) {
    for (const k of ['move', 'start', 'pause', 'stop']) { const b = $('#sb-' + k); if (!b) continue; const f = cfg[k]; b.disabled = !f; b.onclick = f || null; b.classList.toggle('blink', !!(cfg.blink === k)); }
  };
  SIM.xray = (on) => { const x = $('#xray'); if (x) x.classList.toggle('on', !!on); };

  SIM.goStep = function (run, i) {
    run.step = i; const L = run.stepList;
    L.forEach((st, j) => { const el = $('#wf-' + st.id); if (el) { el.classList.toggle('done', j < i); el.classList.toggle('cur', j === i); } });
    const st = L[i]; const stage = clear($('#stage'));
    SIM.scanButtons({}); SIM.xray(false);
    const nb = $('#nextbtn'); nb.disabled = false; nb.textContent = i === L.length - 1 ? (run.case.sandbox ? 'Terminar y ver el informe ✔' : 'Finalizar exploración ✔') : run.case.sandbox ? 'Continuar ⟶' : 'Validar y continuar ⟶';
    nb.onclick = async () => {
      const impl = SIM.steps[st.id];
      if (impl.ready) { const msg = await impl.ready(run); if (msg) { if (msg !== true) ST.toast(msg, 'warn'); return; } }
      const before = run.items.length;
      if (impl.evaluate && !run.case.sandbox) impl.evaluate(run);
      const newItems = run.items.slice(before);
      if (run.mode === 'guiado' && newItems.length) await SIM.feedback(run, st, newItems);
      if (impl.after) await impl.after(run);
      if (i < L.length - 1) SIM.goStep(run, i + 1); else SIM.finish(run);
    };
    stage.append(h('div', { class: 'stage-h' }, h('h2', null, `${i + 1}. ${st.label}`), h('span', { class: 'muted' }, st.sub)));
    SIM.steps[st.id].render(stage, run);
  };

  SIM.itemRow = (it) => h('div', { class: 'fbi ' + (it.ok >= 0.99 ? 'ok' : it.ok > 0 ? 'mid' : 'bad') + (it.critical ? ' crit' : '') },
    h('span', { class: 'mk' }, it.ok >= 0.99 ? '✔' : it.ok > 0 ? '◐' : '✘'),
    h('div', null, h('div', null, h('b', null, it.text), ' ', h('span', { class: 'tag' }, `${it.ra}.${it.ce}`), it.critical ? h('span', { class: 'tag bad' }, 'ERROR CRÍTICO') : null), it.fb ? h('div', { class: 'muted' }, it.fb) : null, it.ref ? h('small', { class: 'ref' }, 'Libro: ' + it.ref) : null));
  SIM.feedback = function (run, st, items) {
    const ok = items.filter((x) => x.ok >= 0.99).length;
    return ST.modal(`Corrección · ${st.label} (${ok}/${items.length})`, h('div', { class: 'fbl' }, items.map(SIM.itemRow)), [{ t: 'Continuar', v: true, cls: 'btn primary' }], { wide: true, noEsc: true });
  };

  SIM.finish = function (run) {
    run.finished = true; ST.sound.stopAll();
    if (run.exam) { ST.setLeaveGuard(null); clearInterval(SIM._clk); window.removeEventListener('mousemove', SIM._vMove); return ST.examFinish(run); }
    if (run.case.sandbox) { ST.setLeaveGuard(null); return SIM.libreFinish(run); }
    const sc = SIM.score(run);
    const c = run.case;
    const att = ST.record('attempts', {
      caseId: c.id, title: c.title, mode: run.mode, started: run.started, duration: Math.round((Date.now() - run.started) / 1000), score: sc.global, ras: sc.ras, crit: sc.crit,
      items: run.items.map((i) => ({ step: i.step, ra: i.ra, ce: i.ce, ok: i.ok, text: i.text, fb: i.fb, critical: i.critical })), log: run.log.map((l) => l.text),
      dose: run.s.acq ? { dlp: run.s.acq.dlpTotal, ctdi: run.s.acq.ctdiMax } : null, ficha: run.s.close.ficha,
    });
    ST.setLeaveGuard(null);
    SIM.results(run, att);
  };

  SIM.results = function (run, att) {
    clearInterval(SIM._clk);
    const sc = SIM.score(run); const c = run.case;
    const root = clear($('#app'));
    const raBars = h('div', { class: 'rabars' }, Object.keys(ST.RA).map((k) => { const v = sc.ras[k]; return h('div', { class: 'rab' }, h('div', { class: 'rab-l' }, h('b', null, k), ' ', ST.RA[k].t), h('div', { class: 'bar' }, h('i', { style: { width: (v == null ? 0 : v * 10) + '%' }, class: v == null ? '' : v >= 5 ? 'ok' : 'bad' })), h('span', { class: 'rab-v' }, v == null ? '—' : ST.fmt(v, 1))); }));
    const groups = [{ id: 'orden', label: 'Organización y orden del trabajo' }].concat(run.stepList);
    const bySteps = groups.map((st) => { const its = run.items.filter((i) => i.step === st.id); if (!its.length) return null; return h('details', { open: its.some((i) => i.ok < 1) }, h('summary', null, `${st.label} · ${its.filter((i) => i.ok >= 0.99).length}/${its.length}`), its.map(SIM.itemRow)); });
    const seq = run.mode === 'autonomo' ? h('div', null, h('h3', null, 'Tu secuencia de trabajo'), h('ol', { class: 'seqlist' }, run.auto.seq.map((id) => { const d = SIM.AUTO.distractors.find((x) => x.id === id); return h('li', { class: d ? 'bad' : '' }, d ? d.t : SIM.AUTO.label[id]); }))) : null;
    root.append(h('div', { class: 'page' },
      h('div', { class: 'res-h' }, h('div', null, h('h1', null, c.title), h('div', { class: 'muted' }, `Técnico: ${ST.userName()} · ${ST.dateTime(Date.now())} · Modo ${(SIM.modeLabel[run.mode] || run.mode).toLowerCase()}`)),
        h('div', { class: 'grade ' + (sc.global >= 5 ? 'ok' : 'bad') }, h('b', null, ST.fmt(sc.global, 1)), h('small', null, '/10'))),
      sc.crit ? h('div', { class: 'alert bad' }, `Has cometido ${sc.crit} error(es) crítico(s) de seguridad del paciente: la nota del caso se limita a 4,9.`) : null,
      h('div', { class: 'cols2' }, h('div', null, h('h3', null, 'Resultados de aprendizaje (RD 770/2014)'), raBars, h('h3', null, 'Hallazgos (informe del radiólogo)'), h('p', null, c.findings),
        h('h3', null, 'Ideas clave'), h('ul', null, c.learn.map((l) => h('li', null, l))), h('h3', null, 'Para saber más (Radiopaedia)'), h('ul', null, c.links.map(([t, u]) => h('li', null, h('a', { href: u, target: '_blank', rel: 'noopener' }, t))))),
        h('div', null, seq, h('h3', null, 'Corrección detallada'), bySteps)),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => SIM.start(c.id, run.mode) }, 'Repetir el caso'), h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir'), h('button', { class: 'btn primary', onclick: () => ST.go('supuestos') }, 'Volver a los supuestos'))));
  };
})();
