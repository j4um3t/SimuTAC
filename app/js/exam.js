/* SimuTAC · Examen del profesor.
 * El profesor configura un examen (un supuesto de la colección o uno personalizado: exploración + paciente; parte
 * teórica, tiempo, ponderación) y obtiene un CÓDIGO. El alumno introduce el código, responde la teoría y resuelve el
 * supuesto (modo autónomo o por pasos) sin corrección; al terminar se genera un ARCHIVO FIRMADO con todo el detalle,
 * que el profesor importa en su vista para evaluar o conservar como registro de la nota. */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim, DB = ST.db;
  const UNITS = ['U1', 'U2', 'U3', 'U4'];
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford (sin I, L, O, U)
  const EXCLUDED = ['colono_tc', 'politrauma', 'flebo_mmss', 'ped_abd', 'ped_craneo']; // protocolos con pasos propios: solo en la colección
  const customProtocols = () => Object.values(ST.protocols).filter((p) => !EXCLUDED.includes(p.id));
  const fmt = ST.fmt;

  // ───────── Código del examen (bits → base32, con suma de control) ─────────
  function chk8(bits) { let s = 0; for (let i = 0; i < bits.length; i++) if (bits[i] === '1') s = (s + i * 7 + 3) % 251; return s; }
  const bin = (x, n) => Math.max(0, Math.min((1 << n) - 1, Math.round(x))).toString(2).padStart(n, '0');
  function encode(cfg) {
    let b = '';
    b += cfg.custom ? '1' : '0'; b += cfg.picked ? '1' : '0'; b += cfg.mode === 'pasos' ? '1' : '0';
    b += bin(cfg.nq, 6) + UNITS.map((u) => (cfg.units.includes(u) ? '1' : '0')).join('') + bin(cfg.minutes / 5, 6) + bin(cfg.wTheory / 10, 4) + (cfg.show ? '1' : '0') + bin(cfg.seed, 12);
    if (cfg.custom) { const p = cfg.patient; b += bin(customProtocols().findIndex((x) => x.id === cfg.protocol), 5) + (p.sexo === 'F' ? '1' : '0') + bin(p.edad, 7) + bin(p.peso, 8) + bin(p.talla - 130, 7) + bin(p.fg, 7) + (p.metformina ? '1' : '0') + (p.protesis ? '1' : '0'); }
    else b += bin(ST.cases.findIndex((c) => c.id === cfg.caseId), 5);
    if (cfg.picked) b += ST.questions.map((q) => (cfg.qids.includes(q.id) ? '1' : '0')).join('');
    b += bin(chk8(b), 8);
    let v = BigInt('0b1' + b), s = '';
    while (v > 0n) { s = B32[Number(v % 32n)] + s; v /= 32n; }
    return s.match(/.{1,5}/g).join('-');
  }
  function decode(code) {
    const clean = String(code).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (!clean || /[^0-9A-Z]/.test(clean)) throw new Error('El código contiene caracteres no válidos.');
    let v = 0n; for (const ch of clean) { const k = B32.indexOf(ch); if (k < 0) throw new Error('El código contiene caracteres no válidos.'); v = v * 32n + BigInt(k); }
    const all = v.toString(2); if (all[0] !== '1') throw new Error('Código no válido.');
    const b = all.slice(1), body = b.slice(0, -8);
    if (parseInt(b.slice(-8), 2) !== chk8(body)) throw new Error('El código no es correcto: revisa que lo has escrito bien.');
    let i = 0; const rd = (n) => { const x = parseInt(body.slice(i, i + n), 2); i += n; return x; };
    const cfg = { custom: rd(1) === 1, picked: rd(1) === 1, mode: rd(1) === 1 ? 'pasos' : 'autonomo' };
    cfg.nq = rd(6); cfg.units = UNITS.filter(() => rd(1) === 1); cfg.minutes = rd(6) * 5; cfg.wTheory = rd(4) * 10; cfg.show = rd(1) === 1; cfg.seed = rd(12);
    if (cfg.custom) { const pr = customProtocols()[rd(5)]; if (!pr) throw new Error('Código no válido.'); cfg.protocol = pr.id; cfg.patient = { sexo: rd(1) ? 'F' : 'M', edad: rd(7), peso: rd(8), talla: rd(7) + 130, fg: rd(7), metformina: rd(1) === 1, protesis: rd(1) === 1 }; }
    else { const c = ST.cases[rd(5)]; if (!c) throw new Error('Código no válido.'); cfg.caseId = c.id; }
    if (cfg.picked) { cfg.qids = ST.questions.filter(() => rd(1) === 1).map((q) => q.id); cfg.nq = cfg.qids.length; }
    cfg.code = clean.match(/.{1,5}/g).join('-');
    return cfg;
  }
  ST.examCode = { encode, decode };

  /** Preguntas del examen: las elegidas por el profesor o al azar (las mismas para todos con el mismo código) */
  function questionsFor(cfg) {
    const pool = cfg.picked ? ST.questions.filter((q) => cfg.qids.includes(q.id)) : ST.shuffle(ST.questions.filter((q) => cfg.units.includes(q.u)), ST.phantom.rng(cfg.seed * 7 + 13)).slice(0, cfg.nq);
    return pool.map((q, i) => Object.assign({}, q, { ord: ST.shuffle(q.o.map((_, j) => j), ST.phantom.rng(cfg.seed * 31 + i + 1)) }));
  }

  // ───────── Supuesto personalizado: el caso y su corrección se generan a partir del protocolo ─────────
  const POS = {
    head: { pos: 'supino', orient: ['cabeza'], arms: 'abajo', acc: ['cabezal', 'cincha'], landmark: ['orbits', 'vertex'] },
    neck: { pos: 'supino', orient: ['cabeza'], arms: 'abajo', acc: ['cabezal'], landmark: ['yugular', 'orbits'] },
    thorax: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['yugular', 'xifoides'] },
    tap: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['yugular', 'xifoides'] },
    abdomen: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides', 'crestas'] },
    limb: { pos: 'supino', orient: ['pies', 'cabeza'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides', 'crestas'] },
  };
  const WIN = { head: ['cerebro', 'hueso'], neck: ['mediastino'], thorax: ['mediastino', 'pulmon'], tap: ['mediastino', 'pulmon', 'abdomen'], abdomen: ['abdomen'], limb: ['angio'] };
  const SERVICE = { head: 'Neurología', neck: 'Otorrinolaringología', thorax: 'Neumología', tap: 'Oncología Médica', abdomen: 'Aparato Digestivo', limb: 'Cirugía Vascular' };
  const URGENT = { ictus: 'Urgencias (código ictus)', angio_tep: 'Urgencias', angio_aorta: 'Urgencias', abd_urgente: 'Urgencias' };
  const INDIC = {
    cr_rutina: 'Cefalea de reciente comienzo. Descartar lesión intracraneal.', cr_civ: 'Sospecha de lesión ocupante de espacio. Valorar captación de contraste.',
    ictus: 'Déficit neurológico agudo de 1 h de evolución. Activado el código ictus.', cuello_civ: 'Adenopatía laterocervical palpable. Estudio de extensión.',
    torax_civ: 'Nódulo pulmonar en la radiografía de tórax. Caracterizar.', angio_tep: 'Disnea súbita y dímero D elevado. Descartar tromboembolismo pulmonar.',
    angio_aorta: 'Dolor torácico transfixivo irradiado a la espalda. Descartar síndrome aórtico agudo.', angio_mmii: 'Claudicación intermitente. Valorar el árbol arterial de los miembros inferiores.',
    tap_portal: 'Estadificación de neoplasia de reciente diagnóstico.', abd_portal: 'Seguimiento oncológico.', abd_urgente: 'Dolor abdominal agudo con defensa.',
    higado_tri: 'Lesión hepática en la ecografía. Caracterizar.', pancreas_bif: 'Sospecha de masa pancreática.', renal_masa: 'Masa renal en la ecografía.', uro_tc: 'Hematuria macroscópica.',
  };
  const PHASE_WIN = { 'Arterial pulmonar': [6, 22], 'Arterial precoz': [12, 35], 'Arterial tardía': [28, 50], 'Pancreática': [30, 50], 'Portal': [55, 90], 'Venosa': [40, 95], 'Nefrográfica': [80, 140], 'Tardía': [150, 420], 'Excretora': [300, 900] };
  const NAMES = { F: [['Carmen', 'Ruiz', 'Ortega'], ['Pilar', 'Serrano', 'Molina'], ['Rosa', 'Vidal', 'Campos'], ['Elena', 'Castro', 'Pascual']], M: [['José', 'Herrera', 'Lozano'], ['Manuel', 'Prieto', 'Cano'], ['Antonio', 'Rubio', 'Marín'], ['Javier', 'Ibáñez', 'Soto']] };

  function customCase(cfg) {
    const p = cfg.patient, pr = ST.protocols[cfg.protocol], reg = pr.region, pc = pr.contrast || {};
    const bmi = p.peso / Math.pow(p.talla / 100, 2), [nombre, ap1, ap2] = NAMES[p.sexo][cfg.seed % 4];
    const angio = pr.series.some((s) => s.thick <= 1.25 && /Arterial/.test(s.phase));
    const series = pr.series.map((se) => {
      const es = { phase: se.phase, range: [se.from[0], se.from[1], se.to[0], se.to[1]], kv: se.thick <= 1.25 ? [70, 120] : [80, 140] };
      if (se.timing.type === 'inj') es.time = [Math.round(se.timing.delay * 0.8 - 5), Math.round(se.timing.delay * 1.25 + 8)];
      else if (se.timing.type === 'trigger' && PHASE_WIN[se.phase]) es.time = PHASE_WIN[se.phase];
      if (se.breath && se.breath !== 'none') es.breath = se.breath === 'insp' ? ['insp', 'esp'] : [se.breath];
      if (se.tilt) es.tilt = true;
      if (se.thick <= 1.25) es.thickMax = 1.25;
      return es;
    });
    const right = ['thorax', 'neck', 'tap'].includes(reg) && angio;
    const measure = !pr.iv ? [] : reg === 'abdomen' || cfg.protocol === 'tap_portal' ? ['aorta', 'liver'] : cfg.protocol === 'angio_tep' ? ['mpa'] : cfg.protocol === 'angio_aorta' ? ['aortaDesc'] : [];
    const recons = (angio ? ['mip', 'mpr_cor'] : ['mpr_cor']).concat(p.protesis && ['abdomen', 'tap', 'limb'].includes(reg) ? ['mar'] : []);
    const ci = pr.series.findIndex((s) => s.timing.type !== 'none');
    const c = {
      id: 'examen_' + cfg.protocol, title: 'Supuesto del profesor: ' + pr.name, short: '', area: 'Examen', level: 0, tags: [], custom: true, protocol: cfg.protocol,
      patient: { nombre, ap1, ap2, sexo: p.sexo, fnac: `${new Date().getFullYear() - p.edad}-0${1 + (cfg.seed % 9)}-1${cfg.seed % 9}`, edad: p.edad, nhc: String(3000000 + cfg.seed * 977).slice(0, 7), peso: p.peso, talla: p.talla, diam: Math.round(160 + 5.5 * bmi), fg: p.fg, creat: Math.round(0.95 * Math.pow(90 / Math.max(10, p.fg), 0.85) * 100) / 100, tipo: URGENT[cfg.protocol] ? 'Urgencias' : 'Ambulatorio', ubicacion: URGENT[cfg.protocol] ? 'Box de Urgencias' : 'Sala de espera' },
      request: { servicio: URGENT[cfg.protocol] || SERVICE[reg], medico: 'Dr./Dra. responsable', prueba: 'TC: ' + pr.name, clinica: INDIC[cfg.protocol] || 'Estudio solicitado.', prioridad: URGENT[cfg.protocol] ? 'Urgente' : 'Programada', acc: 'EX-' + cfg.code.slice(0, 5) },
      answers: {
        ayuno: pr.iv ? 'No he comido nada desde anoche.' : 'He desayunado esta mañana.', renal: `Traigo una analítica reciente: filtrado ${p.fg}.`,
        medicacion: p.metformina ? 'Tomo metformina para el azúcar y enalapril.' : 'Solo tomo omeprazol.', diabetes: p.metformina ? 'Sí, tengo diabetes tipo 2.' : 'No.',
        alergias: 'No tengo alergias conocidas.', reaccion: 'Nunca me han puesto contraste.', peso: `${p.peso} kg y ${p.talla} cm.`,
        metal: p.protesis ? 'Llevo una prótesis en la cadera derecha; nada más.' : 'No llevo nada metálico.', embarazo: p.sexo === 'F' && p.edad <= 55 ? 'No, no estoy embarazada.' : undefined,
      },
      metalItems: [], consent: pr.iv ? 'pendiente' : 'noaplica', needsIV: !!pr.iv, decisions: [],
      position: Object.assign({}, POS[reg], { landmark: [pr.landmark].concat(POS[reg].landmark.filter((x) => x !== pr.landmark)) }),
      expect: {
        oral: pr.oral === 'water' ? ['water', 'positive'] : pr.oral === 'iodinated' ? ['iodinated'] : pr.oral === 'positive' ? ['positive', 'water'] : undefined, scoutKvMatch: true, series,
        contrast: pr.iv ? { mlkg: [Math.round(pc.mlkg * 80) / 100, Math.round(Math.min(2.2, pc.mlkg * 1.35) * 100) / 100], conc: [300, 370], flow: [Math.max(1, pc.flow - 0.5), pc.flow + 1], saline: pc.saline ? [Math.max(0, pc.saline - 20), pc.saline + 20] : undefined, maxVol: 150,
          method: pc.method && pc.method !== 'fixed' ? ['smartprep', 'testbolus'] : undefined, threshold: pc.smartprep ? [pc.smartprep.threshold - 30, pc.smartprep.threshold + 50] : undefined,
          diagDelay: pc.smartprep && pc.smartprep.diagDelay != null ? [Math.max(0, pc.smartprep.diagDelay - 2), pc.smartprep.diagDelay + 6] : undefined, dilution: pc.dilution ? [pc.dilution - 10, pc.dilution + 10] : undefined } : {},
        ivSites: right ? ['antebrazo_der', 'mano_der'] : ['antebrazo_der', 'mano_der', 'antebrazo_izq', 'mano_izq'], ivOkSites: right ? ['antebrazo_izq', 'mano_izq', 'flexura_der'] : ['flexura_der', 'flexura_izq'],
        gauge: (pc.flow || 0) >= 4 ? ['18G', '20G'] : ['20G', '18G', '22G'], windows: WIN[reg].concat(angio && reg !== 'limb' ? ['angio'] : []), measure, phaseSeries: pr.iv && ci >= 0 ? ci : undefined, urgent: false, recons,
        metformina: !!p.metformina && !!pr.iv, creatControl: !!pr.iv && p.fg < 45,
      },
      variant: { female: p.sexo === 'F', obese: bmi >= 35, hipProsthesis: !!p.protesis }, events: pr.iv ? [{ type: 'sensation', at: 20 }] : [],
      findings: 'Sin hallazgos patológicos relevantes (paciente de examen sin patología).',
      learn: [`Protocolo «${pr.name}»: ${pr.series.map((s) => `${s.name} (${s.phase}${s.timing.type === 'inj' ? `, ${s.timing.delay} s` : s.timing.type === 'trigger' ? ', con SmartPrep' : ''})`).join(' · ')}.`].concat(pr.iv ? [`Contraste orientativo: ${pc.mlkg} ml/kg a ${pc.flow} ml/s${pc.saline ? ` y ${pc.saline} ml de suero` : ''}.`] : []),
      links: [],
    };
    if (c.answers.embarazo === undefined) delete c.answers.embarazo;
    return c;
  }
  ST.examCase = (cfg) => (cfg.custom ? customCase(cfg) : ST.caseById(cfg.caseId));
  const examTitle = (cfg) => (cfg.custom ? `Supuesto personalizado: ${ST.protocols[cfg.protocol].name}` : ST.caseById(cfg.caseId).title);
  const summary = (cfg) => [
    ['Parte práctica', `${examTitle(cfg)} · ${cfg.mode === 'pasos' ? 'por pasos, sin corrección' : 'modo autónomo (orden libre)'}`],
    cfg.custom ? ['Paciente', `${cfg.patient.sexo === 'F' ? 'Mujer' : 'Varón'}, ${cfg.patient.edad} años, ${cfg.patient.peso} kg, ${cfg.patient.talla} cm, FG ${cfg.patient.fg}${cfg.patient.metformina ? ', toma metformina' : ''}${cfg.patient.protesis ? ', prótesis de cadera' : ''}`] : null,
    ['Parte teórica', cfg.nq ? `${cfg.nq} preguntas tipo test ${cfg.picked ? '(elegidas por el profesor)' : `(${cfg.units.join(', ')})`}; acierto +0,12 · error −0,06` : 'Sin parte teórica'],
    ['Tiempo', cfg.minutes ? cfg.minutes + ' minutos' : 'Sin límite'],
    ['Ponderación', cfg.nq ? `Teoría ${cfg.wTheory} % · Práctica ${100 - cfg.wTheory} %` : 'Práctica 100 %'],
    ['Nota al terminar', cfg.show ? 'El alumno la ve al entregar' : 'Solo la ve el profesor'],
  ].filter(Boolean);

  // ───────── Profesor: crear el examen ─────────
  ST.examCreator = function () {
    const cfg = Object.assign({ custom: false, picked: false, mode: 'autonomo', caseId: ST.cases[0].id, protocol: 'abd_portal', patient: { sexo: 'F', edad: 58, peso: 72, talla: 165, fg: 85, metformina: false, protesis: false }, nq: 10, units: UNITS.slice(), qids: [], minutes: 60, wTheory: 30, show: false }, DB.settings.examDraft || {});
    const box = h('div'), out = h('div', { class: 'examcode' });
    const num = (obj, k, min, max, step = 1) => { const i = h('input', { type: 'number', value: obj[k], min, max, step }); i.addEventListener('input', () => { const v = parseFloat(i.value); if (!isNaN(v)) obj[k] = Math.max(min, Math.min(max, v)); }); return i; };
    const paint = () => {
      const prac = cfg.custom
        ? h('div', null, SIM.field('Exploración (protocolo)', SIM.sel(Object.fromEntries(customProtocols().map((p) => [p.id, `${p.name}${p.iv ? '' : ' (sin CIV)'}`])), cfg.protocol, (v) => (cfg.protocol = v))),
          h('div', { class: 'grid3' }, SIM.field('Sexo', SIM.sel({ F: 'Mujer', M: 'Varón' }, cfg.patient.sexo, (v) => (cfg.patient.sexo = v))), SIM.field('Edad', num(cfg.patient, 'edad', 18, 95)), SIM.field('Peso (kg)', num(cfg.patient, 'peso', 40, 200)),
            SIM.field('Talla (cm)', num(cfg.patient, 'talla', 140, 210)), SIM.field('FG (ml/min)', num(cfg.patient, 'fg', 10, 120))),
          SIM.chk('Diabético en tratamiento con metformina', cfg.patient.metformina, (v) => (cfg.patient.metformina = v)), SIM.chk('Portador de prótesis de cadera (metal)', cfg.patient.protesis, (v) => (cfg.patient.protesis = v)),
          h('p', { class: 'muted small' }, 'La corrección se genera a partir del protocolo: series y rangos, fases y retardos, contraste por kg, flujo, sincronización, posición, ventanas y reconstrucciones. El paciente no tiene patología.'))
        : SIM.field('Supuesto', SIM.sel(Object.fromEntries(ST.cases.map((c) => [c.id, `${c.area} · ${c.title}`])), cfg.caseId, (v) => (cfg.caseId = v)));
      const theory = cfg.picked
        ? h('div', null, h('p', { class: 'muted small' }, `Seleccionadas: ${cfg.qids.length}`), UNITS.map((u) => h('details', null, h('summary', null, `${u} · ${ST.questions.filter((q) => q.u === u).length} preguntas`),
          ST.questions.filter((q) => q.u === u).map((q) => SIM.chk(q.q, cfg.qids.includes(q.id), (v) => { const s = new Set(cfg.qids); v ? s.add(q.id) : s.delete(q.id); cfg.qids = [...s]; paint(); })))))
        : h('div', null, h('div', { class: 'row wrap' }, UNITS.map((u) => SIM.chk(u, cfg.units.includes(u), (v) => { const s = new Set(cfg.units); v ? s.add(u) : s.delete(u); cfg.units = UNITS.filter((x) => s.has(x)); }))), SIM.field('Número de preguntas (0 = sin teoría)', num(cfg, 'nq', 0, 40)));
      SIM.put(clear(box),
        h('div', { class: 'cols2' },
          SIM.panel('Parte práctica', SIM.radio('exsrc', { coleccion: 'Un supuesto de la colección', custom: 'Supuesto personalizado (elige exploración y paciente)' }, cfg.custom ? 'custom' : 'coleccion', (v) => { cfg.custom = v === 'custom'; paint(); }), prac,
            SIM.field('Modo de trabajo del alumno', SIM.sel({ autonomo: 'Autónomo: orden libre con acciones incorrectas mezcladas', pasos: 'Por pasos en orden, sin corrección' }, cfg.mode, (v) => (cfg.mode = v)))),
          h('div', null, SIM.panel('Parte teórica', SIM.radio('exq', { azar: 'Preguntas al azar de las unidades', picked: 'Elegir las preguntas una a una' }, cfg.picked ? 'picked' : 'azar', (v) => { cfg.picked = v === 'picked'; paint(); }), theory),
            SIM.panel('Condiciones', h('div', { class: 'grid3' }, SIM.field('Tiempo límite (min, 0 = sin límite)', num(cfg, 'minutes', 0, 315, 5)), SIM.field('Peso de la teoría (%)', num(cfg, 'wTheory', 0, 100, 10))),
              SIM.chk('El alumno ve su nota al entregar', cfg.show, (v) => (cfg.show = v)),
              SIM.field('Título para tu registro (opcional, no forma parte del código)', (() => { const i = h('input', { value: cfg.titulo || '', placeholder: 'p. ej. Parcial 2.º TSIDMN · grupo A' }); i.oninput = () => (cfg.titulo = i.value); return i; })())))),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: generate }, 'Generar el código del examen')), out);
    };
    const generate = () => {
      if (cfg.picked && !cfg.qids.length) return ST.toast('Elige al menos una pregunta o cambia a preguntas al azar.', 'warn');
      if (!cfg.picked && cfg.nq > 0 && !cfg.units.length) return ST.toast('Marca al menos una unidad para las preguntas.', 'warn');
      cfg.minutes = Math.round(cfg.minutes / 5) * 5; cfg.wTheory = Math.round(cfg.wTheory / 10) * 10; cfg.seed = Math.floor(Math.random() * 4096);
      const code = encode(cfg), dec = decode(code);
      DB.settings.examDraft = Object.assign({}, cfg); DB.examsCreated = DB.examsCreated || []; DB.examsCreated.unshift({ code, titulo: cfg.titulo || '', created: Date.now(), title: examTitle(dec) }); DB.examsCreated = DB.examsCreated.slice(0, 50); ST.save();
      SIM.put(clear(out), h('div', { class: 'alert ok' }, h('div', { class: 'small' }, 'Código del examen'), h('div', { class: 'bigcode' }, code),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => navigator.clipboard && navigator.clipboard.writeText(code).then(() => ST.toast('Código copiado.', 'ok')) }, 'Copiar el código'), h('button', { class: 'btn small', onclick: () => window.print() }, 'Imprimir')),
        h('p', { class: 'small' }, 'Instrucciones para el alumnado: abre SimuTAC → «Examen» → escribe el código → «Comenzar». Al terminar, entrega el archivo que se descarga.'),
        h('div', { class: 'kvs' }, summary(dec).map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v))))));
      paintList();
    };
    const list = h('div');
    const paintList = () => { const L = DB.examsCreated || []; SIM.put(clear(list), L.length ? h('details', null, h('summary', null, `Exámenes creados en este equipo (${L.length})`), h('table', { class: 'tbl small' }, h('tr', null, ['Fecha', 'Código', 'Título', 'Supuesto'].map((x) => h('th', null, x))), L.map((e) => h('tr', null, h('td', null, ST.dateTime(e.created)), h('td', null, h('code', null, e.code)), h('td', null, e.titulo || '—'), h('td', null, e.title))))) : null); };
    paint(); paintList();
    return h('section', null, h('h2', null, 'Crear un examen'), h('p', { class: 'muted' }, 'Configura la prueba y entrega el código a tus alumnos. Cada alumno generará un archivo firmado con su resultado para que lo importes aquí.'), box, list);
  };

  // ───────── Alumno: realizar el examen ─────────
  let timerIv = null;
  const timerEl = () => $('#examtimer') || document.body.appendChild(h('div', { id: 'examtimer', class: 'examtimer' }));
  function stopExamUi() { clearInterval(timerIv); const t = $('#examtimer'); if (t) t.remove(); document.body.classList.remove('exam-on'); }

  ST.route('examen', () => {
    const root = clear($('#app')); $('#topnav').classList.toggle('hidden', !ST.user());
    const u = ST.user(), act = DB.examActive;
    if (ST.exam && !ST.exam.done) return theoryPage(ST.exam); // ya en curso (p. ej. al volver a pulsar «Examen»)
    if (act && act.userId === u.id) { // examen interrumpido (recarga o cierre de la ventana)
      let cfg = null; try { cfg = decode(act.code); } catch (e) { /* código ilegible */ }
      DB.examActive = null; ST.save();
      if (cfg) { const sess = { cfg, attempt: act.attempt, started: act.started, ans: act.ans || {}, phase: act.phase || 'teoria' }; return finalize(sess, 'interrumpido'); }
    }
    const inp = h('input', { class: 'codein', placeholder: 'XXXXX-XXXXX', autocomplete: 'off', spellcheck: false });
    const info = h('div');
    const check = () => {
      try {
        const cfg = decode(inp.value), prev = (u.exams || []).filter((e) => e.code === cfg.code).length;
        SIM.put(clear(info), SIM.panel('Examen', h('div', { class: 'kvs' }, summary(cfg).map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))),
          prev ? h('div', { class: 'alert warn' }, `Ya has realizado este examen ${prev} vez/veces en este equipo: este será el intento nº ${prev + 1} y así constará en el archivo.`) : null,
          h('div', { class: 'alert' }, 'Durante el examen no se muestra la corrección. Si sales de la pantalla o cierras SimuTAC, el examen se entregará como «interrumpido».'),
          h('button', { class: 'btn primary', onclick: () => start(cfg, prev + 1) }, 'Comenzar el examen')));
      } catch (e) { SIM.put(clear(info), h('div', { class: 'alert bad' }, e.message)); }
    };
    root.append(h('div', { class: 'page' }, h('h1', null, 'Examen'), h('p', { class: 'lead' }, 'Introduce el código que te ha dado tu profesor. El examen combina preguntas de teoría y un supuesto práctico; al terminar se descarga un archivo firmado que debes entregar.'),
      h('div', { class: 'row' }, inp, h('button', { class: 'btn', onclick: check }, 'Ver el examen')), info, myExams(u)));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
  });

  function start(cfg, attempt) {
    const u = ST.user();
    const sess = (ST.exam = { cfg, attempt, started: Date.now(), ans: {}, phase: 'teoria', done: false });
    DB.examActive = { userId: u.id, code: cfg.code, started: sess.started, attempt, ans: sess.ans, phase: 'teoria' }; ST.save();
    document.body.classList.add('exam-on');
    const deadline = cfg.minutes ? sess.started + cfg.minutes * 60000 : null;
    clearInterval(timerIv);
    timerIv = setInterval(() => {
      if (sess.done) return clearInterval(timerIv);
      const el = timerEl(), left = deadline ? (deadline - Date.now()) / 1000 : null;
      el.textContent = `Examen ${cfg.code} · ${left == null ? '⏱ ' + ST.mmss((Date.now() - sess.started) / 1000) : '⏱ quedan ' + ST.mmss(left)}`;
      el.classList.toggle('late', left != null && left < 300);
      if (left != null && left <= 0) timeUp(sess);
    }, 500);
    ST.setLeaveGuard(() => { if (sess.done) return true; if (!confirm('Si sales ahora, el examen se entregará como «interrumpido». ¿Salir?')) { history.replaceState(null, '', '#examen'); return false; } finalize(sess, 'interrumpido', { quiet: true }); return true; });
    if (cfg.nq > 0) theoryPage(sess); else practical(sess);
  }

  function theoryPage(sess) {
    if (sess.phase !== 'teoria') return;
    const root = clear($('#app')), qs = questionsFor(sess.cfg);
    const list = h('ol', { class: 'quiz' }, qs.map((q, i) => h('li', null, h('div', { class: 'q' }, q.q), h('div', { class: 'opts' }, q.ord.map((j) => {
      const r = h('input', { type: 'radio', name: 'eq' + i, checked: sess.ans[i] === j });
      r.onchange = () => { sess.ans[i] = j; if (DB.examActive) { DB.examActive.ans = sess.ans; ST.save(); } };
      return h('label', { class: 'opt' }, r, h('span', null, q.o[j]));
    })))));
    root.append(h('div', { class: 'page' }, h('h1', null, 'Examen · parte teórica'), h('p', { class: 'lead' }, `${qs.length} preguntas. Cada acierto suma 0,12 y cada error resta 0,06; en blanco no puntúa. Después pasarás a la parte práctica.`), list,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => { const blank = qs.length - Object.keys(sess.ans).length; if (blank && !(await ST.confirm('Pasar a la práctica', `Has dejado ${blank} pregunta(s) en blanco. No podrás volver a la teoría. ¿Continuar?`))) return; if (!blank && !(await ST.confirm('Pasar a la práctica', 'No podrás volver a la parte teórica. ¿Continuar?'))) return; practical(sess); } }, 'Terminar la teoría y pasar a la práctica ⟶'))));
  }

  function practical(sess) {
    sess.phase = 'practica'; if (DB.examActive) { DB.examActive.phase = 'practica'; ST.save(); }
    ST.setLeaveGuard(null);
    SIM.start(ST.examCase(sess.cfg), sess.cfg.mode === 'pasos' ? 'examen' : 'autonomo');
    const run = SIM.run; run.exam = sess; sess.run = run;
    const back = document.querySelector('.ctrl-l .btn.ghost'); if (back) back.textContent = '⟵ Abandonar el examen';
    ST.setLeaveGuard(() => { if (sess.done) return true; if (!confirm('Si sales ahora, el examen se entregará como «interrumpido». ¿Salir?')) { history.replaceState(null, '', '#examen'); return false; } SIM.run = null; finalize(sess, 'interrumpido', { quiet: true }); return true; });
  }

  function timeUp(sess) {
    if (sess.done || sess.timingOut) return; sess.timingOut = true;
    document.querySelectorAll('.modal-back').forEach((m) => m.remove());
    ST.toast('Se ha agotado el tiempo del examen.', 'warn');
    if (sess.phase === 'teoria' || !sess.run) return finalize(sess, 'tiempo agotado');
    const run = sess.run;
    if (run.mode === 'autonomo') return SIM.autoFinish(run, true);
    // por pasos: los pasos no completados cuentan como no realizados
    for (let k = run.step; k < run.stepList.length; k++) { const id = run.stepList[k].id, o = SIM.AUTO.omit[id]; if (o) SIM.add(run, 'orden', o.ra, o.ce, false, 'Paso no completado (tiempo agotado): ' + run.stepList[k].label, { fb: o.fb, w: 3 }); }
    SIM.finish(run);
  }

  /** Llamada desde SIM.finish cuando la práctica forma parte de un examen */
  ST.examFinish = function (run) { const sess = run.exam; finalize(sess, sess.timingOut ? 'tiempo agotado' : 'entregado'); };

  function finalize(sess, status, opts = {}) {
    if (sess.done) return; sess.done = true; ST.exam = null; DB.examActive = null; stopExamUi(); ST.setLeaveGuard(null);
    const cfg = sess.cfg, u = ST.user(), qs = cfg.nq ? questionsFor(cfg) : [];
    let ok = 0, ko = 0;
    const tq = qs.map((q, i) => { const a = sess.ans[i]; if (a != null) { if (a === q.a) ok++; else ko++; } return { id: q.id, unidad: q.u, ra: `${q.ra}.${q.ce}`, pregunta: q.q, opciones: q.o, correcta: q.a, respuesta: a == null ? null : a, acierto: a === q.a, explicacion: q.e }; });
    const blank = qs.length - ok - ko, raw = ok * 0.12 - ko * 0.06, theory10 = qs.length ? Math.max(0, (raw / (qs.length * 0.12)) * 10) : null;
    const run = sess.run, c = ST.examCase(cfg);
    let practical;
    if (run) {
      const sc = SIM.score(run);
      practical = { caso: c.title, modo: run.mode, nota: sc.global, criticos: sc.crit, ras: sc.ras,
        secuencia: run.auto ? run.auto.seq.map((id) => { const d = SIM.AUTO.distractors.find((x) => x.id === id); return d ? '✘ ' + d.t : SIM.AUTO.label[id]; }) : run.stepList.slice(0, run.step + 1).map((s) => s.label),
        items: run.items.map((i) => ({ paso: i.step, ra: `${i.ra}.${i.ce}`, ok: i.ok, peso: i.w, texto: i.text, comentario: i.fb, critico: i.critical })), registro: run.log.map((l) => l.text),
        dosis: run.s.acq ? { dlp: Math.round(run.s.acq.dlpTotal || 0), ctdi: Math.round((run.s.acq.ctdiMax || 0) * 100) / 100 } : null };
    } else practical = { caso: c.title, modo: cfg.mode, nota: 0, criticos: 0, ras: {}, secuencia: [], items: [], registro: [], dosis: null, nota_sin_hacer: 'No se llegó a realizar la parte práctica.' };
    const wT = qs.length ? cfg.wTheory / 100 : 0;
    let final = (theory10 || 0) * wT + practical.nota * (1 - wT);
    const capped = practical.criticos > 0 && final > 4.9; if (capped) final = 4.9;
    final = Math.round(final * 10) / 10;
    const data = {
      app: 'SimuTAC', kind: 'examen', version: ST.version, code: cfg.code, examen: { titulo: examTitle(cfg), resumen: summary(cfg), config: cfg },
      user: { nombre: u.nombre, apellidos: u.apellidos, grupo: u.grupo, dni: u.dni }, intento: sess.attempt, estado: status,
      inicio: sess.started, fin: Date.now(), segundos: Math.round((Date.now() - sess.started) / 1000),
      teoria: qs.length ? { n: qs.length, aciertos: ok, errores: ko, blanco: blank, bruta: Math.round(raw * 100) / 100, nota: Math.round(theory10 * 10) / 10, preguntas: tq } : null,
      practica: practical, notaFinal: final, limitadaPorErrorCritico: capped,
    };
    const file = ST.signData(data), fname = `SimuTAC_Examen_${cfg.code}_${ST.fileSlug(u.apellidos)}_${ST.fileSlug(u.nombre)}_intento${sess.attempt}.json`;
    ST.record('exams', { code: cfg.code, title: data.examen.titulo, estado: status, intento: sess.attempt, final: cfg.show ? final : null, show: cfg.show, fname, file });
    if (opts.quiet) return;
    ST.download(fname, file);
    renderDelivered(data, fname, file);
  }

  function renderDelivered(data, fname, file) {
    const root = clear($('#app')); $('#topnav').classList.remove('hidden');
    const cfg = data.examen.config, show = cfg.show;
    root.append(h('div', { class: 'page' },
      h('div', { class: 'res-h' }, h('div', null, h('h1', null, data.estado === 'entregado' ? 'Examen entregado' : `Examen ${data.estado}`), h('div', { class: 'muted' }, `${data.examen.titulo} · código ${data.code} · intento ${data.intento} · ${ST.mmss(data.segundos)}`)),
        show ? h('div', { class: 'grade ' + (data.notaFinal >= 5 ? 'ok' : 'bad') }, h('b', null, fmt(data.notaFinal, 1)), h('small', null, '/10')) : null),
      h('div', { class: 'alert ok' }, h('b', null, 'Entrega este archivo a tu profesor: '), fname, '. Se ha descargado en tu carpeta de descargas; si no lo encuentras, descárgalo de nuevo.',
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => ST.download(fname, file) }, 'Descargar el archivo del examen'))),
      show ? examDetail(data) : h('p', { class: 'muted' }, 'Tu profesor te comunicará la nota.'),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#inicio' }, 'Inicio'))));
  }

  /** Detalle completo de un examen (lo usan el alumno, si puede ver la nota, y el profesor) */
  function examDetail(d) {
    const t = d.teoria, p = d.practica;
    const items = (p.items || []).map((i) => SIM.itemRow({ ok: i.ok, critical: i.critico, text: i.texto, fb: i.comentario, ra: i.ra.split('.')[0], ce: i.ra.split('.')[1] }));
    return h('div', null,
      h('div', { class: 'kvs wide' }, [['Teoría', t ? `${fmt(t.nota, 1)} (${t.aciertos} aciertos, ${t.errores} errores, ${t.blanco} en blanco)` : '—'], ['Práctica', `${fmt(p.nota, 1)}${p.criticos ? ` · ${p.criticos} error(es) crítico(s)` : ''}`], ['Nota final', fmt(d.notaFinal, 1) + (d.limitadaPorErrorCritico ? ' (limitada a 4,9 por error crítico)' : '')], ['Estado', d.estado], ['Dosis', p.dosis ? `DLP ${p.dosis.dlp} mGy·cm · CTDIvol ${fmt(p.dosis.ctdi, 2)} mGy` : '—']].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))),
      h('div', { class: 'cols2' },
        h('div', null, h('h3', null, 'Parte práctica · ' + p.caso), p.secuencia && p.secuencia.length ? h('details', null, h('summary', null, 'Secuencia de trabajo'), h('ol', { class: 'seqlist' }, p.secuencia.map((s) => h('li', { class: s.startsWith('✘') ? 'bad' : '' }, s)))) : null,
          h('div', { class: 'fbl' }, items.length ? items : h('p', { class: 'muted' }, p.nota_sin_hacer || 'Sin datos.'))),
        h('div', null, h('h3', null, 'Parte teórica'), t ? h('ol', { class: 'quiz' }, t.preguntas.map((q) => h('li', { class: q.acierto ? 'ok' : q.respuesta == null ? '' : 'bad' }, h('div', { class: 'q' }, q.pregunta), h('div', { class: 'small' }, `Respuesta: ${q.respuesta == null ? 'en blanco' : q.opciones[q.respuesta]} · Correcta: ${q.opciones[q.correcta]}`)))) : h('p', { class: 'muted' }, 'Sin parte teórica.'))));
  }

  function myExams(u) {
    const L = (u && u.exams) || [];
    if (!L.length) return null;
    return h('section', null, h('h3', null, 'Mis exámenes'), h('table', { class: 'tbl small' }, h('tr', null, ['Fecha', 'Código', 'Examen', 'Intento', 'Estado', 'Nota', ''].map((x) => h('th', null, x))),
      L.slice().reverse().map((e) => h('tr', null, h('td', null, ST.dateTime(e.date)), h('td', null, h('code', null, e.code)), h('td', null, e.title), h('td', null, e.intento), h('td', null, e.estado), h('td', null, e.show && e.final != null ? fmt(e.final, 1) : 'la comunica el profesor'),
        h('td', null, e.file ? h('button', { class: 'btn tiny', onclick: () => ST.download(e.fname, e.file) }, 'Descargar archivo') : null)))));
  }
  ST.myExams = myExams;

  // ───────── Profesor: resultados de exámenes importados ─────────
  const imported = (ST._examImported = ST._examImported || []);
  ST.examImport = function (r, fname) {
    const d = r.data, key = `${d.code}|${d.user.nombre}|${d.user.apellidos}|${d.user.grupo}|${d.intento}|${r.ok ? "ok" : "alterado"}`.toLowerCase(); // un archivo alterado no sustituye al válido
    const i = imported.findIndex((x) => x.key === key), item = { key, data: d, ok: r.ok, file: fname };
    if (i >= 0) imported[i] = item; else imported.push(item);
  };
  ST.examResultsPanel = function () {
    const wrap = h('section'), detail = h('div');
    const paint = () => {
      clear(wrap); if (!imported.length) return;
      const created = Object.fromEntries((DB.examsCreated || []).map((e) => [e.code, e.titulo]));
      wrap.append(h('h2', null, 'Exámenes importados'), h('table', { class: 'tbl small' }, h('tr', null, ['Alumno', 'Grupo', 'Código', 'Examen', 'Intento', 'Estado', 'Duración', 'Teoría', 'Práctica', 'Críticos', 'Nota final', 'Firma', ''].map((x) => h('th', null, x))),
        imported.map((x) => { const d = x.data; return h('tr', null, h('td', null, `${d.user.apellidos}, ${d.user.nombre}`), h('td', null, d.user.grupo), h('td', null, h('code', null, d.code)), h('td', null, (created[d.code] ? created[d.code] + ' · ' : '') + d.examen.titulo), h('td', null, d.intento),
          h('td', { class: d.estado === 'entregado' ? '' : 'bad' }, d.estado), h('td', null, ST.mmss(d.segundos)), h('td', null, d.teoria ? fmt(d.teoria.nota, 1) : '—'), h('td', null, fmt(d.practica.nota, 1)), h('td', null, d.practica.criticos),
          h('td', { class: d.notaFinal >= 5 ? 'ok' : 'bad' }, h('b', null, fmt(d.notaFinal, 1))), h('td', { class: x.ok ? 'ok' : 'bad' }, x.ok ? '✔ válida' : '✘ alterado'),
          h('td', null, h('button', { class: 'btn tiny', onclick: () => { clear(detail).append(h('h2', null, `${d.user.nombre} ${d.user.apellidos} · ${d.examen.titulo}`), examDetail(d)); detail.scrollIntoView({ behavior: 'smooth' }); } }, 'Ver'))); })),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: csv }, 'Exportar notas de exámenes (CSV)'), h('button', { class: 'btn ghost', onclick: () => { imported.length = 0; clear(detail); paint(); } }, 'Vaciar exámenes')), detail);
    };
    const csv = () => {
      const head = ['Apellidos', 'Nombre', 'Grupo', 'DNI', 'Codigo', 'Examen', 'Intento', 'Estado', 'Inicio', 'Duracion_min', 'Teoria', 'Practica', 'Criticos', 'NotaFinal', 'Firma'];
      const n = (v) => (v == null ? '' : String(Math.round(v * 10) / 10).replace('.', ','));
      const lines = [head.join(';')].concat(imported.map((x) => { const d = x.data, u = d.user; return [u.apellidos, u.nombre, u.grupo, u.dni || '', d.code, d.examen.titulo, d.intento, d.estado, ST.dateTime(d.inicio), n(d.segundos / 60), d.teoria ? n(d.teoria.nota) : '', n(d.practica.nota), d.practica.criticos, n(d.notaFinal), x.ok ? 'valida' : 'ALTERADO'].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'); }));
      ST.download('SimuTAC_examenes.csv', '﻿' + lines.join('\r\n'), 'text/csv');
    };
    wrap.repaint = paint; paint();
    return wrap;
  };
})();
