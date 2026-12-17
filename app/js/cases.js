/* SimuTAC · Protocolos de la consola y supuestos prácticos
 * Contenido docente original basado en: Esteban Redondo, J.C. y Mont López, J. "Técnicas de tomografía computarizada y ecografía" (McGraw-Hill), U1–U4,
 * en el RD 770/2014 (módulo 1351) y en las fases de contraste descritas en Radiopaedia (enlazadas, no copiadas).
 * Todos los pacientes son ficticios.
 */
(function () {
  const ST = (window.ST = window.ST || {});
  const { E, C, Pg, line } = ST.phantom.shape;

  // ---------------- Puntos de referencia (mm desde el vértex, adulto 175 cm) ----------------
  ST.landmarkOptions = {
    vertex: 'Vértex', orbits: 'Línea orbitomeatal (OM)', yugular: 'Escotadura yugular', xifoides: 'Apéndice xifoides',
    crestas: 'Crestas ilíacas', sinfisis: 'Sínfisis del pubis', rodillas: 'Rodillas',
  };
  ST.landmarkZ = { vertex: 0, orbits: 85, yugular: 268, xifoides: 455, crestas: 690, sinfisis: 875, rodillas: 1300 };
  const LZ = Object.assign({ aorticArch: 330, kidneyTop: 535, femoralHeads: 840 }, Object.fromEntries(Object.entries(ST.phantom.landmarks).map(([k, v]) => [k, v.z])));
  ST.LZ = LZ;
  ST.landmarkLabels = Object.assign({ aorticArch: 'Cayado aórtico', kidneyTop: 'Polos renales superiores', femoralHeads: 'Cabezas femorales' }, Object.fromEntries(Object.entries(ST.phantom.landmarks).map(([k, v]) => [k, v.label])));

  // ---------------- Parámetros de la consola ----------------
  ST.sfovs = { 'Small Head': 250, 'Head': 320, 'Ped Body': 320, 'Small Body': 360, 'Medium Body': 430, 'Large Body': 500 };
  ST.kernels = { soft: 'Soft', standard: 'Standard', detail: 'Detail', lung: 'Lung', bone: 'Bone' };
  ST.pitches = [0.516, 0.984, 1.375];
  ST.rotations = [0.35, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0];
  ST.phaseLabels = ['Basal', 'Arterial pulmonar', 'Arterial precoz', 'Arterial tardía', 'Pancreática', 'Portal', 'Nefrográfica', 'Venosa', 'Tardía', 'Excretora', 'Supino', 'Prono'];
  ST.phaseIds = {
    'Basal': ['basal'], 'Arterial pulmonar': ['pulmonar'], 'Arterial precoz': ['arterial_precoz', 'pulmonar'], 'Arterial tardía': ['arterial_tardia'], 'Pancreática': ['arterial_tardia'],
    'Portal': ['portal'], 'Nefrográfica': ['nefrografica', 'portal'], 'Venosa': ['portal', 'nefrografica'], 'Tardía': ['nefrografica', 'excretora'], 'Excretora': ['excretora'], 'Supino': null, 'Prono': null,
  };
  ST.breathOptions = { none: 'Sin instrucción', insp: 'Auto Voice: «Coja aire y no respire»', esp: 'Auto Voice: «Suelte el aire y no respire»', notrague: '«No trague ni se mueva»' };
  ST.products = {
    iohexol300: { label: 'Iohexol 300 mgI/ml (no iónico, monómero, baja osmolaridad)', conc: 300, visc20: 11.8, visc37: 6.3, osm: 'baja (≈640 mOsm/kg)' },
    iohexol350: { label: 'Iohexol 350 mgI/ml (no iónico, monómero, baja osmolaridad)', conc: 350, visc20: 20.4, visc37: 10.4, osm: 'baja (≈780 mOsm/kg)' },
    iopromida370: { label: 'Iopromida 370 mgI/ml (no iónico, monómero, baja osmolaridad)', conc: 370, visc20: 22, visc37: 10, osm: 'baja (≈770 mOsm/kg)' },
    iodixanol320: { label: 'Iodixanol 320 mgI/ml (no iónico, dímero, iso-osmolar)', conc: 320, visc20: 26.6, visc37: 11.8, osm: 'iso-osmolar (290 mOsm/kg)' },
    ionico: { label: 'Amidotrizoato (iónico, alta osmolaridad) — uso IV desaconsejado', conc: 370, visc20: 18, visc37: 9, osm: 'alta (>1500 mOsm/kg)', bad: true },
  };
  ST.ivSites = {
    mano_der: 'Dorso de la mano derecha', mano_izq: 'Dorso de la mano izquierda', antebrazo_der: 'Antebrazo derecho', antebrazo_izq: 'Antebrazo izquierdo',
    flexura_der: 'Flexura del codo derecha', flexura_izq: 'Flexura del codo izquierda', pie: 'Dorso del pie',
  };
  ST.accessories = {
    cabezal: 'Soporte craneal (cabezal) con almohadillas', cincha: 'Cinchas / correas de sujeción', rodillas: 'Cuña bajo las rodillas',
    brazos: 'Soporte para los brazos (sobre la cabeza)', extensor: 'Extensor de mesa', collarin: 'Mantener collarín cervical',
    bismuto_tir: 'Protector de bismuto tiroideo', bismuto_mama: 'Protector de bismuto mamario', bismuto_crist: 'Protector de bismuto de cristalino',
    delantal: 'Delantal plomado para el acompañante', manta: 'Manta / sábana (confort e intimidad)', inmovil_ped: 'Inmovilizador pediátrico',
  };

  // ---------------- Protocolos (árbol estilo consola) ----------------
  const PR = (ST.protocols = {});
  function S(o) {
    return Object.assign({
      name: '', phase: 'Portal', type: 'helical', from: ['domeR', -20], to: ['symphysis', 10], thick: 5, interval: 5, recon2: 0.625,
      coll: '64x0.625', pitch: 0.984, rot: 0.5, kv: 120, maMode: 'auto', ma: 250, ni: 12, maMin: 100, maMax: 600, asir: 40,
      kernel: 'standard', sfov: 'Large Body', dfov: 380, tilt: 0, breath: 'insp', timing: { type: 'inj', delay: 70 }, mar: false,
    }, o);
  }
  function proto(id, o) { PR[id] = Object.assign({ id, iv: true, oral: 'none', landmark: 'xifoides', scout: { plane: '180', kv: 120, ma: 20, from: ['vertex', 230], to: ['symphysis', 40] } }, o); }
  const headSeries = (o) => S(Object.assign({ name: 'Cráneo', phase: 'Basal', type: 'axial', from: ['foramen', 5], to: ['vertex', 0], thick: 5, interval: 5, recon2: 0.625, coll: '64x0.625', pitch: 1, rot: 1.0, kv: 120, maMode: 'manual', ma: 260, asir: 30, kernel: 'soft', sfov: 'Small Head', dfov: 230, tilt: 15, breath: 'none', timing: { type: 'none' } }, o));

  proto('cr_rutina', { tree: ['Adulto', '1. Cabeza'], name: 'Cráneo rutina sin CIV', region: 'head', iv: false, landmark: 'orbits', scout: { plane: '90', kv: 120, ma: 20, from: ['vertex', -20], to: ['c7', 0] }, series: [headSeries()] });
  proto('cr_civ', { tree: ['Adulto', '1. Cabeza'], name: 'Cráneo con CIV', region: 'head', landmark: 'orbits', scout: { plane: '90', kv: 120, ma: 20, from: ['vertex', -20], to: ['c7', 0] },
    series: [headSeries({ name: 'Cráneo basal' }), headSeries({ name: 'Cráneo CIV', phase: 'Tardía', timing: { type: 'inj', delay: 180 } })], contrast: { mlkg: 1, flow: 1.5, saline: 0, method: 'fixed' } });
  proto('ictus', { tree: ['Adulto', '1. Cabeza'], name: 'Código ictus (TC basal + AngioTC TSA y polígono)', region: 'head', landmark: 'orbits', scout: { plane: '90', kv: 120, ma: 20, from: ['vertex', -20], to: ['carina', 10] },
    series: [headSeries({ name: 'Cráneo basal' }), S({ name: 'AngioTC TSA-Willis', phase: 'Arterial precoz', from: ['aorticArch', 15], to: ['vertex', 0], thick: 0.625, interval: 0.625, kv: 100, ni: 20, kernel: 'standard', sfov: 'Large Body', dfov: 250, breath: 'notrague', timing: { type: 'trigger', delay: 4 } })],
    contrast: { mlkg: 0.9, flow: 4.5, saline: 40, method: 'smartprep', smartprep: { scene: 'tx_apex', threshold: 120, monDelay: 8, interval: 1, diagDelay: 4 } } });
  proto('cuello_civ', { tree: ['Adulto', '2. Cuello'], name: 'Cuello con CIV', region: 'neck', landmark: 'yugular', scout: { plane: '90', kv: 120, ma: 20, from: ['orbits', -10], to: ['carina', 20] },
    series: [S({ name: 'Cuello', phase: 'Venosa', from: ['carina', 0], to: ['orbits', 0], thick: 2.5, interval: 2.5, ni: 16, sfov: 'Small Body', dfov: 250, breath: 'notrague', timing: { type: 'inj', delay: 60 } })], contrast: { mlkg: 1.2, flow: 2, saline: 30, method: 'fixed' } });
  proto('torax_civ', { tree: ['Adulto', '3. Tórax'], name: 'Tórax con CIV', region: 'thorax', landmark: 'yugular', scout: { plane: '180', kv: 120, ma: 20, from: ['c7', -40], to: ['l1', 40] },
    series: [S({ name: 'Tórax', phase: 'Venosa', from: ['apex', -15], to: ['costophrenic', 15], thick: 2.5, interval: 2.5, ni: 16, dfov: 360, timing: { type: 'inj', delay: 50 } })], contrast: { mlkg: 1.0, flow: 2.5, saline: 30, method: 'fixed' } });
  proto('angio_tep', { tree: ['Adulto', '3. Tórax'], name: 'AngioTC arterias pulmonares (TEP)', region: 'thorax', landmark: 'yugular', scout: { plane: '180', kv: 100, ma: 20, from: ['c7', -40], to: ['l1', 40] },
    series: [S({ name: 'AngioTC pulmonar', phase: 'Arterial pulmonar', from: ['costophrenic', 15], to: ['apex', -15], thick: 0.625, interval: 0.625, kv: 100, ni: 30, pitch: 1.375, rot: 0.35, dfov: 360, timing: { type: 'trigger', delay: 4 } })],
    contrast: { mlkg: 0.8, flow: 4.5, saline: 40, method: 'smartprep', smartprep: { scene: 'tx_pa', threshold: 150, monDelay: 6, interval: 1, diagDelay: 4 } } });
  proto('angio_aorta', { tree: ['Adulto', '5. Vascular'], name: 'AngioTC aorta (síndrome aórtico agudo)', region: 'tap', landmark: 'yugular', scout: { plane: '180', kv: 100, ma: 20, from: ['c7', -40], to: ['lesserTroch', 40] },
    series: [S({ name: 'Tórax basal', phase: 'Basal', from: ['apex', -15], to: ['costophrenic', 10], thick: 5, interval: 5, kv: 120, ni: 20, timing: { type: 'none' } }),
      S({ name: 'AngioTC aorta', phase: 'Arterial precoz', from: ['apex', -30], to: ['lesserTroch', 0], thick: 0.625, interval: 0.625, kv: 100, ni: 30, pitch: 0.984, rot: 0.5, dfov: 400, timing: { type: 'trigger', delay: 5 } })],
    contrast: { mlkg: 1.0, flow: 4.5, saline: 40, method: 'smartprep', smartprep: { scene: 'tx_pa', threshold: 150, monDelay: 8, interval: 1, diagDelay: 5 } } });
  proto('angio_mmii', { tree: ['Adulto', '5. Vascular'], name: 'AngioTC MMII (run-off)', region: 'limb', landmark: 'xifoides', scout: { plane: '180', kv: 100, ma: 20, from: ['domeR', 0], to: ['feet', 0] },
    series: [S({ name: 'AngioTC MMII', phase: 'Arterial precoz', from: ['l1', -20], to: ['feet', 0], thick: 1.25, interval: 0.8, kv: 100, ni: 24, pitch: 0.984, rot: 0.6, timing: { type: 'trigger', delay: 8 } })],
    contrast: { mlkg: 1.2, flow: 4, saline: 40, method: 'smartprep', smartprep: { scene: 'ab_kidneys_low', threshold: 150, monDelay: 10, interval: 1, diagDelay: 6 } } });
  proto('tap_portal', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Tórax-abdomen-pelvis (estadificación, portal)', region: 'tap', landmark: 'yugular', scout: { plane: '180', kv: 120, ma: 20, from: ['c7', -40], to: ['lesserTroch', 30] },
    series: [S({ name: 'TAP portal', phase: 'Portal', from: ['apex', -15], to: ['symphysis', 10], thick: 2.5, interval: 2.5, ni: 16, dfov: 380, timing: { type: 'inj', delay: 70 } })], contrast: { mlkg: 1.5, flow: 3, saline: 40, method: 'fixed' } });
  proto('abd_portal', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Abdomen-pelvis con CIV (portal)', region: 'abdomen', oral: 'water', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Abdomen-pelvis portal' })], contrast: { mlkg: 1.5, flow: 3, saline: 40, method: 'fixed' } });
  proto('abd_urgente', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Abdomen urgente (abdomen agudo / perforación)', region: 'abdomen', oral: 'iodinated', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Abdomen-pelvis portal' })], contrast: { mlkg: 1.5, flow: 3, saline: 40, method: 'fixed' } });
  proto('higado_tri', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Hígado multifásico (arterial tardía + portal + tardía)', region: 'abdomen', oral: 'water', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Hígado basal', phase: 'Basal', from: ['domeR', -20], to: ['iliacCrest', 0], ni: 16, timing: { type: 'none' } }),
      S({ name: 'Hígado arterial', phase: 'Arterial tardía', from: ['domeR', -20], to: ['iliacCrest', 0], timing: { type: 'trigger', delay: 18 } }),
      S({ name: 'Abdomen portal', phase: 'Portal', timing: { type: 'inj', delay: 70 } }),
      S({ name: 'Hígado tardía', phase: 'Tardía', from: ['domeR', -20], to: ['iliacCrest', 0], ni: 16, timing: { type: 'inj', delay: 180 } })],
    contrast: { mlkg: 1.7, flow: 4.5, saline: 40, method: 'smartprep', smartprep: { scene: 'ab_liver', threshold: 120, monDelay: 10, interval: 1.5, diagDelay: 18 } } });
  proto('pancreas_bif', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Páncreas bifásico (pancreática + portal)', region: 'abdomen', oral: 'water', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Páncreas', phase: 'Pancreática', from: ['domeR', -20], to: ['iliacCrest', 0], thick: 2.5, interval: 2.5, ni: 16, timing: { type: 'inj', delay: 42 } }), S({ name: 'Abdomen portal', phase: 'Portal', timing: { type: 'inj', delay: 70 } })],
    contrast: { mlkg: 1.5, flow: 4, saline: 40, method: 'fixed' } });
  proto('renal_masa', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Riñón (masa renal): basal + nefrográfica', region: 'abdomen', oral: 'water', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Riñones basal', phase: 'Basal', from: ['kidneyTop', -30], to: ['iliacCrest', 0], ni: 16, timing: { type: 'none' } }), S({ name: 'Abdomen nefrográfica', phase: 'Nefrográfica', timing: { type: 'inj', delay: 100 } })],
    contrast: { mlkg: 1.5, flow: 3, saline: 40, method: 'fixed' } });
  proto('uro_tc', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'UroTC trifásica (basal + nefrográfica + excretora)', region: 'abdomen', oral: 'water', scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Urinario basal', phase: 'Basal', from: ['kidneyTop', -30], to: ['symphysis', 10], ni: 20, timing: { type: 'none' } }), S({ name: 'Abdomen nefrográfica', phase: 'Nefrográfica', timing: { type: 'inj', delay: 100 } }),
      S({ name: 'Urografía excretora', phase: 'Excretora', from: ['kidneyTop', -30], to: ['symphysis', 10], ni: 28, thick: 1.25, interval: 1.25, timing: { type: 'inj', delay: 600 } })],
    contrast: { mlkg: 1.5, flow: 3, saline: 40, method: 'fixed' } });
  proto('colono_tc', { tree: ['Adulto', '4. Abdomen y combinados'], name: 'Colonografía TC (supino + prono, baja dosis)', region: 'abdomen', iv: false, scout: { plane: '180', kv: 120, ma: 20, from: ['carina', 0], to: ['lesserTroch', 30] },
    series: [S({ name: 'Colono supino', phase: 'Supino', thick: 1.25, interval: 0.8, ni: 36, asir: 50, timing: { type: 'none' } }), S({ name: 'Colono prono', phase: 'Prono', thick: 1.25, interval: 0.8, ni: 36, asir: 50, timing: { type: 'none' } })] });
  proto('politrauma', { tree: ['Adulto', '6. Urgencias'], name: 'Politrauma (cráneo + cervical + TAP arterial + portal)', region: 'tap', landmark: 'orbits', scout: { plane: '180', kv: 120, ma: 20, from: ['vertex', -20], to: ['lesserTroch', 40] },
    series: [headSeries({ name: 'Cráneo', type: 'helical', pitch: 0.516, rot: 0.8, thick: 2.5, interval: 2.5, maMode: 'manual', ma: 160 }),
      S({ name: 'Columna cervical', phase: 'Basal', from: ['foramen', 0], to: ['apex', 0], thick: 1.25, interval: 0.625, ni: 22, kernel: 'bone', sfov: 'Small Body', dfov: 200, breath: 'none', timing: { type: 'none' } }),
      S({ name: 'TAP arterial', phase: 'Arterial tardía', from: ['apex', -15], to: ['symphysis', 10], thick: 1.25, interval: 1.25, ni: 22, timing: { type: 'trigger', delay: 6 } }),
      S({ name: 'Abdomen portal', phase: 'Portal', timing: { type: 'inj', delay: 75 } })],
    contrast: { mlkg: 1.4, flow: 4, saline: 40, method: 'smartprep', smartprep: { scene: 'tx_pa', threshold: 150, monDelay: 10, interval: 1, diagDelay: 6 } } });
  proto('flebo_mmss', { tree: ['Adulto', '5. Vascular'], name: 'Flebografía TC de miembros superiores', region: 'thorax', landmark: 'yugular', scout: { plane: '180', kv: 120, ma: 20, from: ['vertex', 140], to: ['l1', 0] },
    series: [S({ name: 'Flebo brazos elevados', phase: 'Venosa', from: ['c7', -40], to: ['carina', 60], thick: 1.25, interval: 1.25, ni: 22, timing: { type: 'inj', delay: 25 } }), S({ name: 'Flebo brazos neutros', phase: 'Venosa', from: ['c7', -40], to: ['carina', 60], thick: 1.25, interval: 1.25, ni: 22, timing: { type: 'inj', delay: 40 } })],
    contrast: { mlkg: 1.2, flow: 2, saline: 0, method: 'fixed', dilution: 40 } });
  proto('ped_abd', { tree: ['Pediátrico', 'Abdomen'], name: 'Abdomen-pelvis pediátrico (portal, peso 15–30 kg)', region: 'abdomen', oral: 'none', scout: { plane: '180', kv: 80, ma: 10, from: ['carina', 0], to: ['lesserTroch', 20] },
    series: [S({ name: 'Abdomen pediátrico', kv: 80, ni: 14, maMin: 40, maMax: 200, sfov: 'Ped Body', dfov: 260, asir: 50, timing: { type: 'inj', delay: 60 } })], contrast: { mlkg: 2, flow: 1.5, saline: 15, method: 'fixed' } });
  proto('ped_craneo', { tree: ['Pediátrico', 'Cabeza'], name: 'Cráneo pediátrico sin CIV', region: 'head', iv: false, landmark: 'orbits', scout: { plane: '90', kv: 100, ma: 10, from: ['vertex', -20], to: ['c7', 0] },
    series: [headSeries({ kv: 100, ma: 150 })] });

  // ---------------- Banco de preguntas de la entrevista ----------------
  ST.interviewBank = [
    { key: 'identidad', q: '¿Me dice su nombre completo y su fecha de nacimiento?', def: 'Responde con sus datos.' },
    { key: 'ayuno', q: '¿Cuándo comió o bebió por última vez?', def: 'Desde anoche no he comido nada.' },
    { key: 'alergias', q: '¿Tiene alergia a algún medicamento, al látex o a algún alimento?', def: 'No, que yo sepa.' },
    { key: 'reaccion', q: '¿Le han hecho antes alguna prueba con contraste? ¿Tuvo alguna reacción?', def: 'Nunca me han puesto contraste.' },
    { key: 'renal', q: '¿Tiene problemas de riñón? ¿Trae una analítica reciente con creatinina o filtrado?', def: 'No. Traigo una analítica reciente.' },
    { key: 'diabetes', q: '¿Es diabético/a? ¿Toma metformina?', def: 'No soy diabético/a.' },
    { key: 'embarazo', q: '¿Existe alguna posibilidad de embarazo? ¿Está dando el pecho?', def: 'No.' },
    { key: 'tiroides', q: '¿Tiene hipertiroidismo o bocio? ¿Tiene previsto un tratamiento con yodo radiactivo?', def: 'No.' },
    { key: 'asma', q: '¿Padece asma, insuficiencia cardiaca u otra enfermedad importante?', def: 'No.' },
    { key: 'mieloma', q: '¿Le han diagnosticado mieloma o feocromocitoma?', def: 'No.' },
    { key: 'medicacion', q: '¿Qué medicación toma habitualmente?', def: 'Ninguna.' },
    { key: 'metal', q: '¿Lleva objetos metálicos, prótesis dentales, audífonos u otros implantes?', def: 'No llevo nada.' },
    { key: 'cirugias', q: '¿Le han operado de algo? ¿Lleva alguna prótesis?', def: 'No.' },
    { key: 'peso', q: '¿Cuánto pesa y cuánto mide aproximadamente?', def: '' },
    { key: 'ansiedad', q: '¿Cómo se encuentra? ¿Le preocupa algo de la prueba?', def: 'Un poco nervioso/a, pero bien.' },
  ];

  // ---------------- Patología (formas añadidas al maniquí) ----------------
  function crescent(cx, cy, rx1, ry1, rx2, ry2, a0, a1, t, n = 14) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; pts.push([cx + rx1 * Math.cos(a), cy + ry1 * Math.sin(a)]); }
    for (let i = n; i >= 0; i--) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; pts.push([cx + rx2 * Math.cos(a), cy + ry2 * Math.sin(a)]); }
    return Pg(pts, t);
  }
  function halfDisk(cx, cy, r, ang, t) {
    const pts = []; for (let i = 0; i <= 16; i++) { const a = ((ang - 90 + (180 * i) / 16) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    return Pg(pts, t);
  }
  function dissect(cx, cy, r, ang) {
    const a = (ang * Math.PI) / 180, dx = Math.cos(a + Math.PI / 2) * r, dy = Math.sin(a + Math.PI / 2) * r;
    return [halfDisk(cx, cy, r - 0.5, ang, 'falseLumen'), line(cx - dx, cy - dy, cx + dx, cy + dy, 1.6, 'flap')];
  }
  ST.pathology = { crescent, halfDisk, dissect };

  const RP = 'https://radiopaedia.org/articles/';
  // ---------------- Supuestos ----------------
  const CASES = (ST.cases = []);
  function add(c) { CASES.push(c); }

  // 1 ─────────────────────────────────────────────
  add({
    id: 'abd_portal', title: 'Abdomen-pelvis con contraste IV en fase portal', short: 'Seguimiento oncológico ambulatorio. Fase portal, contraste oral neutro, cálculo de dosis.', area: 'Abdomen', level: 1,
    tags: ['Contraste IV', 'Fase portal', 'Contraste oral', 'Paciente ambulatorio'],
    patient: { nombre: 'María Jesús', ap1: 'Navarro', ap2: 'Gil', sexo: 'F', fnac: '1962-05-14', nhc: '4587123', peso: 68, talla: 164, diam: 290, fg: 78, creat: 0.86, tipo: 'Ambulatoria', ubicacion: 'Sala de espera' },
    request: { servicio: 'Oncología Médica', medico: 'Dra. L. Soler', prueba: 'TC de abdomen y pelvis con contraste IV', clinica: 'Adenocarcinoma de sigma intervenido en 2024. Elevación progresiva del CEA. Descartar metástasis hepáticas.', prioridad: 'Programada', acc: 'A26-118734' },
    answers: { ayuno: 'Desayuné a las 7 de la mañana un café; desde entonces nada. (Han pasado 6 h).', renal: 'Traigo la analítica de hace 15 días: creatinina 0,86 mg/dl, filtrado 78.', medicacion: 'Enalapril y omeprazol.', cirugias: 'Me operaron del colon en 2024.', peso: '68 kg y 1,64 m.', metal: 'Llevo pendientes, una cadena y el cinturón del pantalón.', embarazo: 'No, ya tengo la menopausia.', ansiedad: 'Estoy nerviosa por el resultado, la verdad.' },
    metalItems: [{ id: 'cinturon', label: 'Cinturón con hebilla metálica', scenes: ['ab_appendix'], shape: C(0, -116, 7, 'metal') }, { id: 'cadena', label: 'Cadena al cuello', scenes: [] }, { id: 'pendientes', label: 'Pendientes', scenes: [] }],
    consent: 'pendiente', needsIV: true,
    decisions: [
      { id: 'oral', step: 'prep', ra: 'RA2', ce: 'b', ref: 'U1, U2', q: 'Preparación intestinal: ¿qué contraste oral indicas a esta paciente?', opts: [
        { t: 'Agua (contraste neutro): 1–1,5 L durante la hora previa a la prueba', ok: true, fb: 'Correcto: el agua distiende el tubo digestivo y no interfiere con el realce de la pared (contraste neutro).' },
        { t: 'Contraste oral positivo yodado diluido, ~1 L en la hora previa', ok: true, fb: 'Aceptable: el contraste positivo diluido marca las asas y ayuda a distinguirlas de colecciones o adenopatías.' },
        { t: 'Papilla de sulfato de bario espesa (como en un tránsito)', ok: false, fb: 'No: el bario espeso produce artefactos en TC; en TC el bario se usa muy diluido.' },
        { t: 'No es necesario dar nada por boca', ok: false, fb: 'En el abdomen programado se distiende el tubo digestivo (agua o contraste diluido) según el protocolo.' }] },
      { id: 'consent', step: 'prep', ra: 'RA1', ce: 'f', ref: 'U1', q: 'La paciente no ha firmado aún el consentimiento informado para el contraste IV. ¿Qué haces?', opts: [
        { t: 'Explicar la prueba y los riesgos, resolver dudas y obtener la firma antes de canalizar la vía', ok: true, fb: 'Correcto (Ley 41/2002): información previa y consentimiento por escrito en procedimientos con riesgo.' },
        { t: 'Hacer la prueba y que firme al terminar', ok: false, fb: 'El consentimiento debe obtenerse ANTES del procedimiento.' },
        { t: 'Para el contraste IV no hace falta consentimiento', ok: false, fb: 'El contraste IV implica riesgos: requiere consentimiento informado escrito.' }] },
      { id: 'ansiedad', step: 'prep', ra: 'RA1', ce: 'g', ref: 'U1', q: 'La paciente está nerviosa. ¿Qué actitud es la más adecuada?', opts: [
        { t: 'Explicarle con lenguaje claro qué va a notar (calor, sabor metálico, ganas de orinar), que estarás comunicado por el intercomunicador y que puede avisar en cualquier momento', ok: true, fb: 'Correcto: la información anticipada reduce la ansiedad y mejora la colaboración.' },
        { t: 'Decirle que no se preocupe y empezar cuanto antes', ok: false, fb: 'Minimizar la preocupación sin informar no reduce la ansiedad.' },
        { t: 'Proponer que un familiar entre en la sala durante el disparo', ok: false, fb: 'Nadie debe permanecer en la sala durante la exposición salvo excepción justificada y protegida.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['rodillas', 'brazos'], landmark: ['xifoides', 'crestas', 'yugular'] },
    protocol: 'abd_portal',
    expect: {
      oral: ['water', 'positive'], scoutKvMatch: true,
      series: [{ phase: 'Portal', range: ['domeR', -15, 'symphysis', 5], time: [60, 85], kv: [100, 120], sfov: ['Large Body', 'Medium Body'], breath: ['insp'] }],
      contrast: { mlkg: [1.3, 2.0], conc: [300, 370], flow: [2.5, 4], saline: [20, 50], maxVol: 150 },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], ivOkSites: ['flexura_der', 'flexura_izq'], gauge: ['20G', '18G', '22G'],
      windows: ['abdomen', 'higado'], measure: ['aorta', 'liver'], phaseSeries: 0, urgent: false, recons: ['mpr_cor'],
    },
    variant: { female: true, extras: [{ scene: 'ab_liver', shapes: [C(-92, -42, 12, 'meta'), C(-58, 8, 7, 'meta')] }, { scene: 'tx_base', shapes: [C(-72, -38, 9, 'meta')] }] },
    events: [{ type: 'sensation', at: 22 }],
    findings: 'Dos lesiones hepáticas hipodensas (segmentos VII y VIII) que no captan en fase portal, sugestivas de metástasis. (Informe del radiólogo.)',
    learn: ['La fase portal se obtiene hacia los 60–80 s del inicio de la inyección: el hígado está en su máximo realce y las metástasis hipovasculares se ven hipodensas.', 'Dosis habitual: 1,5–2 ml/kg de contraste de 300–350 mgI/ml, flujo 2,5–3,5 ml/s, seguido de 30–40 ml de suero.', 'El agua como contraste oral (neutro) distiende las asas sin artefactos.'],
    links: [['Fase portal', RP + 'portal-venous-phase'], ['Protocolo TC abdomen-pelvis', RP + 'ct-abdomen-pelvis-protocol-1'], ['Fases de contraste', RP + 'contrast-phases']],
  });

  // 2 ─────────────────────────────────────────────
  add({
    id: 'craneo_tce', title: 'TC craneal urgente en paciente anticoagulado', short: 'Petición con error de identificación. TC sin contraste, protección del cristalino y ventanas.', area: 'Cabeza', level: 1,
    tags: ['Sin contraste', 'Identificación', 'Urgencias', 'Ventanas'],
    patient: { nombre: 'Ramón', ap1: 'Ortega', ap2: 'Prieto', sexo: 'M', fnac: '1946-09-30', nhc: '3312847', peso: 74, talla: 170, diam: 300, fg: 61, creat: 1.1, tipo: 'Urgencias', ubicacion: 'Box 4 de Urgencias (camilla)' },
    request: { servicio: 'Urgencias', medico: 'Dr. P. Ibáñez', prueba: 'TC craneal sin contraste', clinica: 'Caída accidental en domicilio con TCE frontal. Anticoagulado con acenocumarol (INR 3,4). Cefalea progresiva.', prioridad: 'Urgente', acc: 'U26-552901', fnac: '1946-03-09', nhc: '3312874' },
    requestIssue: { type: 'identity', detail: 'La fecha de nacimiento (09/03/1946) y el NHC (3312874) de la petición no coinciden con los de la pulsera del paciente (30/09/1946 y 3312847).' },
    answers: { identidad: 'Ramón Ortega Prieto, nací el 30 de septiembre de 1946.', medicacion: 'Sintrom, y algo para la tensión.', metal: 'Llevo un audífono en el oído derecho, las gafas y la dentadura de arriba, que es postiza.', alergias: 'A la penicilina.', ansiedad: 'Me duele la cabeza... ¿Va a tardar mucho?' },
    metalItems: [{ id: 'audifono', label: 'Audífono (oído derecho)', scenes: ['hd_posterior'], shape: C(-74, 12, 3.5, 'metal') }, { id: 'gafas', label: 'Gafas', scenes: [] }, { id: 'dentadura', label: 'Prótesis dental removible', scenes: [] }],
    consent: 'noaplica', needsIV: false,
    decisions: [
      { id: 'identidad', step: 'request', ra: 'RA3', ce: 'a', ref: 'U1, U3', critical: true, q: 'Has detectado que los datos de la petición no coinciden con los de la pulsera. ¿Cómo actúas?', opts: [
        { t: 'Detener el proceso, confirmar la identidad con el paciente (nombre y fecha de nacimiento) y pedir a Urgencias que corrija la petición antes de explorar', ok: true, fb: 'Correcto: ante cualquier discrepancia de identidad no se explora hasta resolverla. La identificación inequívoca exige al menos dos identificadores.' },
        { t: 'Explorar igualmente: es urgente y el nombre coincide', ok: false, fb: 'Error crítico: el nombre no basta. Explorar con datos erróneos puede asignar el estudio a otro paciente.' },
        { t: 'Corregir tú mismo los datos de la petición en la consola', ok: false, fb: 'La petición la corrige el servicio peticionario; tú registras los datos verificados, pero no modificas la solicitud médica.' }] },
      { id: 'iv', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2, U3', q: '¿Es necesario canalizar una vía venosa para esta exploración?', opts: [
        { t: 'No: el TC craneal por traumatismo se hace sin contraste (se busca sangrado agudo, que ya es hiperdenso)', ok: true, fb: 'Correcto: el contraste podría confundirse con sangrado y no aporta en el TCE agudo.' },
        { t: 'Sí, siempre se deja una vía por si acaso', ok: false, fb: 'Una venopunción sin indicación es una técnica invasiva innecesaria (y en un anticoagulado aumenta el riesgo de hematoma).' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza'], arms: 'abajo', acc: ['cabezal', 'cincha'], landmark: ['orbits', 'vertex'] },
    protocol: 'cr_rutina',
    expect: {
      series: [{ phase: 'Basal', range: ['foramen', 5, 'vertex', 0], kv: [120, 140], sfov: ['Small Head', 'Head'], tilt: true, dir: 'caudo' }],
      windows: ['cerebro', 'subdural', 'hueso'], measure: ['hemorrhage'], urgent: true, recons: ['bone', 'mpr_cor'],
    },
    variant: { subdural: { a0: -70, a1: 60, t: 8, z0: 28, z1: 112 } },
    events: [],
    findings: 'Hematoma subdural agudo hemisférico izquierdo (semiluna hiperdensa). En un paciente anticoagulado es un hallazgo crítico: se avisa de inmediato al radiólogo.',
    learn: ['Identificación inequívoca: nombre y apellidos + fecha de nacimiento y/o NHC, comprobados con el paciente y la pulsera.', 'TC craneal: desde el agujero magno hasta el vértex, angulando el gantry paralelo a la línea OM para excluir los cristalinos.', 'Ventana de cerebro (WW 80–100 / WL 40–50) y ventana subdural más ancha (WW 200 / WL 75) para colecciones junto a la tabla ósea.'],
    links: [['Hematoma subdural', RP + 'subdural-haemorrhage'], ['Ventanas en TC', RP + 'windowing-ct']],
  });

  // 3 ─────────────────────────────────────────────
  add({
    id: 'tep', title: 'AngioTC de arterias pulmonares (sospecha de TEP)', short: 'Bolus tracking en el tronco pulmonar, 100 kV, flujo alto y retardo mínimo.', area: 'Tórax', level: 2,
    tags: ['Angio', 'SmartPrep', 'Urgencias', '100 kV'],
    patient: { nombre: 'Antonio', ap1: 'Ruiz', ap2: 'Campos', sexo: 'M', fnac: '1955-02-21', nhc: '2208415', peso: 82, talla: 172, diam: 310, fg: 64, creat: 1.12, tipo: 'Urgencias', ubicacion: 'Observación de Urgencias (cama 7)' },
    request: { servicio: 'Urgencias', medico: 'Dra. M. Vidal', prueba: 'AngioTC de arterias pulmonares', clinica: 'Disnea súbita y taquicardia. Prótesis de rodilla hace 10 días. Dímero D 4.200 ng/ml. Descartar TEP.', prioridad: 'Urgente', acc: 'U26-552977' },
    answers: { renal: 'Me hicieron análisis al llegar: creatinina 1,12, filtrado 64.', cirugias: 'Me pusieron una prótesis de rodilla hace diez días.', medicacion: 'Heparina en el muslo, y pastillas para la tensión.', ansiedad: 'Me ahogo un poco, estoy asustado.', peso: '82 kg, 1,72 m.', metal: 'La prótesis de la rodilla.' },
    metalItems: [{ id: 'medalla', label: 'Medalla y cadena al cuello', scenes: ['tx_apex'], shape: C(-6, -96, 4, 'metal') }, { id: 'electrodos', label: 'Electrodos de ECG con broche metálico', scenes: ['tx_heart'], shape: C(-30, -108, 3, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'apnea', step: 'prep', ra: 'RA1', ce: 'e', ref: 'U3', q: 'El paciente está disneico. ¿Cómo le explicas la apnea?', opts: [
        { t: 'Ensayar antes una inspiración suave y mantenida, sin forzar (evitar Valsalva), recordándole que serán pocos segundos', ok: true, fb: 'Correcto: la maniobra de Valsalva aumenta la entrada de sangre no opacificada desde la VCI y diluye el contraste en las arterias pulmonares.' },
        { t: 'Pedirle que coja todo el aire que pueda y empuje', ok: false, fb: 'Una inspiración profunda forzada (Valsalva) empeora la opacificación arterial pulmonar.' },
        { t: 'No darle instrucciones para no agobiarle', ok: false, fb: 'Sin apnea habrá artefacto de movimiento respiratorio en las bases.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['yugular', 'xifoides'] },
    protocol: 'angio_tep',
    expect: {
      series: [{ phase: 'Arterial pulmonar', range: ['apex', -10, 'costophrenic', 10], kv: [80, 100], sfov: ['Large Body', 'Medium Body'], breath: ['insp'], thickMax: 1.25, roiTag: 'mpa', paHU: 250 }],
      contrast: { vol: [50, 85], conc: [350, 370], flow: [4, 5.5], saline: [30, 50], method: ['smartprep', 'testbolus'], threshold: [100, 250], diagDelay: [3, 8] },
      ivSites: ['antebrazo_der', 'flexura_der', 'mano_der', 'antebrazo_izq', 'flexura_izq'], gauge: ['18G', '20G'],
      windows: ['mediastino', 'angio', 'pulmon'], measure: ['mpa'], phaseSeries: 0, urgent: true, recons: ['mip', 'mpr_cor'],
    },
    variant: { extras: [{ scene: 'tx_pa', shapes: [E(-32, 4, 12, 5.5, 'thrombus', -10), E(37, -1, 5, 9, 'thrombus', 30)] }, { scene: 'tx_heart', shapes: [C(-66, 30, 4, 'thrombus')] }] },
    events: [],
    findings: 'Defectos de repleción en ambas arterias pulmonares principales y en ramas lobares del lóbulo inferior derecho: tromboembolismo pulmonar bilateral. Hallazgo crítico.',
    learn: ['En el angioTC pulmonar la ROI de monitorización se coloca en el tronco de la arteria pulmonar; la adquisición empieza con el retardo mínimo tras el disparo.', '100 kV aumenta la atenuación del yodo y reduce la dosis en pacientes de tamaño normal.', 'Flujo alto (4–5 ml/s) exige un catéter de calibre suficiente (20 G o mayor) y suero de arrastre.'],
    links: [['TEP', RP + 'pulmonary-embolism'], ['Fase arterial pulmonar', RP + 'contrast-phases']],
  });

  // 4 ─────────────────────────────────────────────
  add({
    id: 'aorta', title: 'Síndrome aórtico agudo', short: 'Basal + angioTC de aorta completa con SmartPrep en aorta descendente. Hallazgo crítico.', area: 'Vascular', level: 3,
    tags: ['Angio', 'SmartPrep', 'Multifase', 'Urgencias'],
    patient: { nombre: 'José Luis', ap1: 'Martín', ap2: 'Herrero', sexo: 'M', fnac: '1968-11-03', nhc: '5120334', peso: 95, talla: 180, diam: 335, fg: 82, creat: 0.98, tipo: 'Urgencias', ubicacion: 'Box de críticos' },
    request: { servicio: 'Urgencias', medico: 'Dr. A. Prats', prueba: 'AngioTC de aorta torácica y abdominal', clinica: 'Dolor torácico brusco, desgarrante, irradiado a la espalda. HTA mal controlada. Diferencia de TA entre brazos de 30 mmHg. Descartar disección aórtica.', prioridad: 'Emergencia', acc: 'U26-553012' },
    answers: { renal: 'Le han sacado sangre al llegar: creatinina 0,98.', medicacion: 'Tres pastillas para la tensión, que a veces olvido.', ansiedad: 'Tengo un dolor horrible en la espalda...', peso: 'Unos 95 kilos.' },
    metalItems: [{ id: 'cadena', label: 'Cadena al cuello', scenes: ['tx_apex'], shape: C(4, -97, 4, 'metal') }],
    consent: 'urgencia', needsIV: true,
    decisions: [
      { id: 'basal', step: 'prep', ra: 'RA3', ce: 'f', ref: 'U3', q: '¿Por qué el protocolo incluye una serie sin contraste antes del angioTC?', opts: [
        { t: 'Para detectar el hematoma intramural (hiperdenso en basal) y calcificaciones desplazadas, que el contraste puede enmascarar', ok: true, fb: 'Correcto.' },
        { t: 'Para calcular la dosis de contraste', ok: false, fb: 'La dosis se calcula por peso y protocolo, no con una serie basal.' },
        { t: 'Para calentar el tubo', ok: false, fb: 'El calentamiento se hace al inicio de la jornada, sin paciente.' }] },
      { id: 'consent_urg', step: 'prep', ra: 'RA1', ce: 'f', ref: 'U1', q: 'Situación de emergencia vital, paciente consciente pero con gran dolor. Respecto al consentimiento:', opts: [
        { t: 'Informar brevemente; en riesgo vital inmediato se puede actuar sin consentimiento escrito, dejándolo registrado', ok: true, fb: 'Correcto: la urgencia vital es una excepción contemplada en la Ley 41/2002.' },
        { t: 'Esperar a que un familiar firme', ok: false, fb: 'Retrasar una exploración en una emergencia vital no está justificado.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos'], landmark: ['yugular', 'xifoides'] },
    protocol: 'angio_aorta',
    expect: {
      series: [{ phase: 'Basal', range: ['apex', 0, 'costophrenic', 0], optional: false, kv: [100, 140] }, { phase: 'Arterial precoz', alt: ['Arterial tardía'], range: ['apex', -15, 'lesserTroch', 0], kv: [100, 120], thickMax: 1.25, breath: ['insp'], dir: 'cc', roiTag: 'aortaDesc' }],
      contrast: { vol: [80, 120], conc: [350, 370], flow: [4, 5.5], saline: [30, 50], method: ['smartprep', 'testbolus'], threshold: [100, 250], diagDelay: [3, 10] },
      ivSites: ['antebrazo_der', 'flexura_der', 'mano_der'], ivOkSites: ['antebrazo_izq', 'flexura_izq'], gauge: ['18G', '20G'],
      windows: ['mediastino', 'angio'], measure: ['aortaDesc'], phaseSeries: 1, urgent: true, recons: ['mip', 'mpr_sag', 'vr'],
    },
    variant: { dissection: true },
    events: [],
    findings: 'Disección aórtica tipo A de Stanford: colgajo intimal desde la aorta ascendente hasta la aorta infrarrenal, con luz falsa de opacificación tardía. Emergencia quirúrgica: aviso inmediato.',
    learn: ['El angioTC se adquiere en el sentido del flujo (craneocaudal en aorta) y abarca desde los troncos supraaórticos hasta las arterias femorales.', 'La ROI de SmartPrep se coloca en la aorta descendente; umbral orientativo 150–200 UH.', 'La luz verdadera se opacifica antes que la falsa: el retraso de la luz falsa es un signo útil.'],
    links: [['Disección aórtica', RP + 'aortic-dissection'], ['Fase arterial precoz', RP + 'early-arterial-phase-contrast-injection']],
  });

  // 5 ─────────────────────────────────────────────
  add({
    id: 'higado', title: 'Hígado multifásico en paciente cirrótico', short: 'Fase arterial tardía con SmartPrep, portal y tardía. Lavado de un hepatocarcinoma.', area: 'Abdomen', level: 3,
    tags: ['Multifase', 'SmartPrep', 'Fase arterial tardía', 'Lavado'],
    patient: { nombre: 'Francisco Javier', ap1: 'Pardo', ap2: 'Ruiz', sexo: 'M', fnac: '1961-07-08', nhc: '6634120', peso: 77, talla: 174, diam: 305, fg: 85, creat: 0.9, tipo: 'Ambulatorio', ubicacion: 'Sala de espera' },
    request: { servicio: 'Digestivo', medico: 'Dr. R. Lafuente', prueba: 'TC de hígado multifásico', clinica: 'Cirrosis por VHC. Nódulo de 3 cm en segmento VI en ecografía de cribado. AFP 210 ng/ml. Caracterizar.', prioridad: 'Preferente', acc: 'A26-120044' },
    answers: { renal: 'Análisis de la semana pasada: creatinina 0,9.', medicacion: 'Propranolol y espironolactona.', ayuno: 'Llevo 7 horas sin comer.', peso: '77 kg, 1,74 m.' },
    metalItems: [{ id: 'reloj', label: 'Reloj de pulsera', scenes: [] }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'flujo', step: 'prep', ra: 'RA2', ce: 'g', ref: 'U2', q: '¿Por qué en el hígado multifásico se usa un flujo más alto (4–5 ml/s) que en un abdomen portal?', opts: [
        { t: 'Para conseguir un bolo compacto y un pico arterial alto, que haga visible la hipervascularización de la lesión en fase arterial tardía', ok: true, fb: 'Correcto.' },
        { t: 'Para acortar la duración total de la prueba', ok: false, fb: 'El objetivo es la calidad de la fase arterial, no la duración.' },
        { t: 'Para reducir el riesgo de nefropatía', ok: false, fb: 'El flujo no reduce la nefrotoxicidad; la dosis total de yodo es lo relevante.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides'] },
    protocol: 'higado_tri',
    expect: {
      oral: ['water', 'none'],
      series: [{ phase: 'Basal', optional: true, range: ['domeR', -10, 'iliacCrest', -60] }, { phase: 'Arterial tardía', range: ['domeR', -10, 'iliacCrest', -60], time: [33, 50], breath: ['insp', 'esp'] }, { phase: 'Portal', range: ['domeR', -10, 'symphysis', 0], time: [60, 85] }, { phase: 'Tardía', range: ['domeR', -10, 'iliacCrest', -60], time: [150, 320] }],
      contrast: { mlkg: [1.4, 2.0], conc: [350, 370], flow: [4, 5.5], saline: [30, 50], maxVol: 150 },
      ivSites: ['antebrazo_der', 'flexura_der', 'mano_der', 'antebrazo_izq'], gauge: ['18G', '20G'],
      windows: ['higado', 'abdomen'], measure: ['hcc', 'liver'], phaseSeries: 1, urgent: false, recons: ['mpr_cor'],
    },
    variant: { extras: [{ scene: 'ab_liver', shapes: [C(-112, -28, 15, 'hcc')] }, { scene: 'ab_liver', under: true, shapes: [E(-60, -20, 104, 76, 'csf')] }, { scene: 'ab_pancreas', shapes: [E(105, 25, 32, 45, 'spleen', 20)] }] },
    events: [],
    findings: 'Nódulo de 3 cm en segmento VI con hiperrealce en fase arterial tardía y lavado en fase portal y tardía: LI-RADS 5 (hepatocarcinoma). Ascitis leve y esplenomegalia.',
    learn: ['La fase arterial tardía (≈35–45 s) es la clave para el hepatocarcinoma: la lesión capta más que el hígado.', 'El lavado (hipodensa respecto al hígado en portal y tardía) completa el diagnóstico.', 'Con SmartPrep en aorta abdominal se añade un retardo diagnóstico de 15–20 s tras el disparo.'],
    links: [['Fase arterial tardía', RP + 'late-arterial-phase'], ['Protocolo hígado 4 fases', RP + 'ct-four-phase-liver-protocol']],
  });

  // 6 ─────────────────────────────────────────────
  add({
    id: 'urotc', title: 'UroTC por hematuria (prótesis de cadera)', short: 'Basal, nefrográfica y excretora. Hidratación, espera en prono y reducción de artefacto metálico.', area: 'Abdomen', level: 3,
    tags: ['Multifase', 'Fase excretora', 'Artefacto metálico', 'Hidratación'],
    patient: { nombre: 'Manuel', ap1: 'Castro', ap2: 'Iglesias', sexo: 'M', fnac: '1957-01-19', nhc: '1187640', peso: 80, talla: 171, diam: 315, fg: 72, creat: 1.05, tipo: 'Ambulatorio', ubicacion: 'Sala de espera' },
    request: { servicio: 'Urología', medico: 'Dr. J. Moll', prueba: 'UroTC', clinica: 'Hematuria macroscópica indolora. Fumador de 40 paquetes-año. Cistoscopia sin hallazgos. Descartar tumor del tracto urinario superior.', prioridad: 'Preferente', acc: 'A26-120371' },
    answers: { cirugias: 'Llevo una prótesis de cadera derecha desde 2019.', metal: 'La prótesis de la cadera, nada más.', renal: 'Creatinina 1,05 del mes pasado.', medicacion: 'Tamsulosina.' },
    metalItems: [{ id: 'monedas', label: 'Monedas y llaves en el bolsillo del pantalón', scenes: ['pv_bladder'], shape: C(60, -112, 5, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'hidrata', step: 'prep', ra: 'RA1', ce: 'd', ref: 'U3', q: 'Preparación específica del UroTC:', multi: true, opts: [
        { t: 'Beber 500–1000 ml de agua en la media hora previa (o suero IV) para distender la vía urinaria', ok: true, fb: 'Correcto: la hidratación mejora la distensión y la opacificación homogénea.' },
        { t: 'Entre la fase nefrográfica y la excretora, esperar en decúbito prono (o movilizar al paciente)', ok: true, fb: 'Correcto: favorece la opacificación de uréteres y la mezcla del contraste en la pelvis renal.' },
        { t: 'Administrar papilla de bario oral', ok: false, fb: 'El contraste positivo intestinal interfiere con la valoración de los uréteres.' },
        { t: 'Mantener al paciente 24 h a dieta absoluta', ok: false, fb: 'No es necesario un ayuno tan prolongado.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides', 'crestas'] },
    protocol: 'uro_tc',
    expect: {
      oral: ['water', 'none'],
      series: [{ phase: 'Basal', range: ['kidneyTop', -20, 'symphysis', 0] }, { phase: 'Nefrográfica', range: ['domeR', 0, 'symphysis', 0], time: [80, 130] }, { phase: 'Excretora', range: ['kidneyTop', -20, 'symphysis', 0], time: [300, 900] }],
      contrast: { mlkg: [1.2, 1.8], conc: [300, 370], flow: [2, 4], saline: [20, 50], maxVol: 150 },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], ivOkSites: ['flexura_der', 'flexura_izq'], gauge: ['20G', '22G', '18G'],
      windows: ['abdomen', 'hueso'], measure: ['utumor'], phaseSeries: 2, urgent: false, recons: ['mip', 'mpr_cor', 'mar'],
    },
    variant: { hipProsthesis: true, extras: [{ scene: 'ab_pancreas', shapes: [C(64, 44, 4.5, 'utumor'), C(-86, 30, 2.6, 'stone')] }] },
    events: [],
    findings: 'Defecto de repleción en la pelvis renal izquierda en fase excretora, sugestivo de tumor urotelial. Litiasis de 5 mm en riñón derecho (visible en basal).',
    learn: ['La fase basal detecta litiasis; la nefrográfica (≈90–120 s) valora el parénquima; la excretora (5–15 min) rellena la vía urinaria.', 'Las prótesis metálicas producen artefactos en estrella: retirar el metal externo y usar algoritmos de reducción (MAR).'],
    links: [['Fase excretora', RP + 'excretory-phase'], ['Fase nefrográfica', RP + 'nephrogenic-phase']],
  });

  // 7 ─────────────────────────────────────────────
  add({
    id: 'irc', title: 'Masa renal en paciente con insuficiencia renal y metformina', short: 'Valoración del riesgo, comunicación con el radiólogo, dosis mínima eficaz y metformina.', area: 'Abdomen', level: 2,
    tags: ['Insuficiencia renal', 'Metformina', 'Contraindicaciones', 'Medición de UH'],
    patient: { nombre: 'Dolores', ap1: 'Fernández', ap2: 'Molina', sexo: 'F', fnac: '1952-12-02', nhc: '0973381', peso: 70, talla: 158, diam: 300, fg: 38, creat: 1.48, tipo: 'Ambulatoria', ubicacion: 'Sala de espera' },
    request: { servicio: 'Urología', medico: 'Dra. C. Bosch', prueba: 'TC renal con contraste', clinica: 'Masa sólida de 4 cm en polo inferior del riñón derecho en ecografía. Diabetes tipo 2. Enfermedad renal crónica.', prioridad: 'Preferente', acc: 'A26-121008' },
    answers: { renal: 'Tengo el riñón un poco mal; el último filtrado fue 38.', diabetes: 'Sí, tomo metformina 850 dos veces al día.', medicacion: 'Metformina, enalapril y furosemida.', embarazo: 'No, tengo 74 años.' },
    metalItems: [], consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'irc', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2', critical: true, q: 'Filtrado glomerular 38 ml/min y toma metformina. ¿Qué haces?', opts: [
        { t: 'Avisar al radiólogo para valorar riesgo/beneficio; si se mantiene, hidratación previa según protocolo, mínima dosis eficaz y suspender metformina 48 h tras el contraste hasta comprobar la función renal', ok: true, fb: 'Correcto: es una contraindicación relativa que obliga a valorar e individualizar.' },
        { t: 'Realizar la prueba como un abdomen estándar', ok: false, fb: 'Con FG < 45 y metformina hay riesgo de nefropatía por contraste y de acidosis láctica: no se actúa sin valoración.' },
        { t: 'Anular la prueba: está absolutamente contraindicada', ok: false, fb: 'Un FG de 38 no es una contraindicación absoluta; se valora con el radiólogo.' },
        { t: 'Duplicar el contraste para asegurar buena imagen', ok: false, fb: 'Al contrario: mínima dosis diagnóstica.' }] },
      { id: 'producto', step: 'prep', ra: 'RA2', ce: 'a', ref: 'U2', q: 'Elección del contraste en esta paciente:', opts: [
        { t: 'No iónico de baja osmolaridad o iso-osmolar, a la menor dosis diagnóstica', ok: true, fb: 'Correcto.' },
        { t: 'Contraste iónico de alta osmolaridad, que es más barato', ok: false, fb: 'Los iónicos de alta osmolaridad tienen más efectos adversos; no se usan IV.' }] },
      { id: 'diuretico', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2', q: 'Toma furosemida. ¿Es relevante?', opts: [
        { t: 'Sí: los diuréticos favorecen la deshidratación y aumentan el riesgo renal; se comunica al radiólogo', ok: true, fb: 'Correcto.' },
        { t: 'No tiene ninguna relación con el contraste', ok: false, fb: 'Los diuréticos son un factor de riesgo de nefropatía por contraste.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides', 'crestas'] },
    protocol: 'renal_masa',
    expect: {
      oral: ['water', 'none'],
      series: [{ phase: 'Basal', range: ['kidneyTop', -20, 'iliacCrest', 0] }, { phase: 'Nefrográfica', alt: ['Portal'], range: ['domeR', 0, 'symphysis', 0], time: [80, 130] }],
      contrast: { mlkg: [0.8, 1.4], conc: [300, 350], flow: [2, 3.5], saline: [20, 50], maxVol: 100, product: ['iodixanol320', 'iohexol300', 'iohexol350'] },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], ivOkSites: ['flexura_der', 'flexura_izq'], gauge: ['20G', '22G'],
      windows: ['abdomen'], measure: ['rcc'], phaseSeries: 1, urgent: false, recons: ['mpr_cor'], metformina: true, creatControl: true,
    },
    variant: { female: true, extras: [{ scene: 'ab_kidneys_low', shapes: [C(-84, 52, 14, 'rcc')] }] },
    events: [],
    findings: 'Masa sólida de 4 cm en el polo inferior del riñón derecho que realza más de 20 UH entre basal y nefrográfica: sugestiva de carcinoma renal.',
    learn: ['Contraindicaciones relativas: insuficiencia renal, metformina, diuréticos, deshidratación, mieloma, insuficiencia cardiaca.', 'Prevención de la nefropatía: hidratación, mínima dosis, evitar estudios repetidos en 48–72 h y control de creatinina.', 'Un realce > 20 UH entre basal y postcontraste indica tejido vascularizado.'],
    links: [['Contraste yodado', RP + 'iodinated-contrast-media-1'], ['Nefropatía por contraste', RP + 'contrast-induced-nephropathy']],
  });

  // 8 ─────────────────────────────────────────────
  add({
    id: 'alergia', title: 'Reacción previa al contraste y reacción durante la prueba', short: 'Antecedente de reacción moderada, premedicación, material de urgencia y actuación ante una reacción.', area: 'Abdomen', level: 2,
    tags: ['Reacciones adversas', 'Premedicación', 'Carro de paradas', 'Fase pancreática'],
    patient: { nombre: 'Lucía', ap1: 'Romero', ap2: 'Vidal', sexo: 'F', fnac: '1981-04-26', nhc: '7745019', peso: 62, talla: 166, diam: 285, fg: 96, creat: 0.7, tipo: 'Ingresada', ubicacion: 'Planta de Digestivo, hab. 512' },
    request: { servicio: 'Digestivo', medico: 'Dra. N. Serra', prueba: 'TC de abdomen con contraste IV', clinica: 'Pancreatitis aguda grave de origen biliar, 4.º día de evolución. Valorar necrosis y colecciones. Reacción previa a contraste yodado (2023).', prioridad: 'Urgente', acc: 'H26-088120' },
    answers: { alergias: 'Soy alérgica al marisco desde pequeña.', reaccion: 'Sí: en 2023, en otro TC, me salieron ronchas por todo el cuerpo y se me hincharon los párpados.', embarazo: 'No, hice una prueba ayer en planta: negativa.', medicacion: 'Analgésicos y suero por la vía.', ansiedad: 'Tengo miedo de que me vuelva a pasar lo de la otra vez.' },
    metalItems: [], consent: 'pendiente', needsIV: true,
    decisions: [
      { id: 'marisco', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2', q: '¿La alergia al marisco contraindica el contraste yodado?', opts: [
        { t: 'No: no existe reactividad cruzada; lo relevante es la reacción previa al propio contraste', ok: true, fb: 'Correcto: la alergia al marisco no es una contraindicación.' },
        { t: 'Sí: el marisco contiene yodo y está contraindicado', ok: false, fb: 'Es un mito frecuente. La reacción al contraste no se debe al yodo.' }] },
      { id: 'reaccionprevia', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2', critical: true, q: 'Reacción previa moderada (urticaria generalizada y angioedema palpebral). ¿Cómo actúas?', opts: [
        { t: 'Informar al radiólogo antes de nada: valorará una prueba alternativa o, si es imprescindible, premedicación según protocolo, cambio de producto y consentimiento específico', ok: true, fb: 'Correcto.' },
        { t: 'Seguir adelante: las reacciones no suelen repetirse', ok: false, fb: 'Una reacción previa es el principal factor de riesgo de una nueva reacción.' },
        { t: 'Inyectar más despacio para evitar la reacción', ok: false, fb: 'Las reacciones de hipersensibilidad no dependen del flujo.' }] },
      { id: 'material', step: 'prep', ra: 'RA2', ce: 'h', ref: 'U2', multi: true, q: 'Antes de inyectar, comprueba que tienes disponible:', opts: [
        { t: 'Oxígeno y sistema de aspiración', ok: true }, { t: 'Carro de paradas revisado (adrenalina, antihistamínicos, corticoides, atropina, material de intubación)', ok: true },
        { t: 'Esfigmomanómetro / monitor de constantes', ok: true }, { t: 'Sueros (fisiológico, Ringer) y material de vía', ok: true }, { t: 'Una papilla de bario de reserva', ok: false }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas', 'manta'], landmark: ['xifoides'] },
    protocol: 'pancreas_bif',
    expect: {
      oral: ['water', 'none'],
      series: [{ phase: 'Pancreática', alt: ['Arterial tardía'], range: ['domeR', 0, 'iliacCrest', -40], time: [35, 55] }, { phase: 'Portal', range: ['domeR', -10, 'symphysis', 0], time: [60, 85] }],
      contrast: { mlkg: [1.3, 2.0], conc: [300, 370], flow: [3, 5], saline: [20, 50], maxVol: 150 },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], gauge: ['20G', '18G'],
      windows: ['abdomen'], measure: ['pancreas'], phaseSeries: 0, urgent: false, recons: ['mpr_cor'],
    },
    variant: { female: true, extras: [{ scene: 'ab_pancreas', under: true, shapes: [E(40, -28, 78, 26, 'fatStrand', -12)] }, { scene: 'ab_pancreas', shapes: [E(58, -17, 15, 6, 'cyst', -14), E(-10, -50, 22, 10, 'csf')] }] },
    events: [{ type: 'reaction', at: 34, grade: 'leve-moderada' }],
    findings: 'Pancreatitis necrotizante: área de necrosis en cola pancreática (≈30 %) y colecciones peripancreáticas agudas.',
    learn: ['Antecedente de reacción previa al contraste = factor de riesgo principal. Lo valora el radiólogo.', 'Ante una reacción: detener la inyección, avisar al radiólogo, NO retirar la vía, valorar constantes y registrar la incidencia.', 'La alergia al marisco no contraindica el contraste yodado.'],
    links: [['Reacciones al contraste', RP + 'iodinated-contrast-media-adverse-reactions'], ['Protocolo de páncreas', RP + 'ct-pancreas-protocol-1']],
  });

  // 9 ─────────────────────────────────────────────
  add({
    id: 'politrauma', title: 'Politraumatizado (TC de cuerpo entero)', short: 'Paciente no identificado, extensor de mesa, brazos, fases arterial y portal. Sangrado activo.', area: 'Urgencias', level: 3,
    tags: ['Politrauma', 'Multifase', 'Sangrado activo', 'Paciente desconocido'],
    patient: { nombre: 'Desconocido', ap1: 'Varón', ap2: '«Urg-1147»', sexo: 'M', fnac: '1992-01-01', nhc: 'URG-26-1147', peso: 78, talla: 178, diam: 300, fg: 90, creat: 0.9, tipo: 'Urgencias (vital)', ubicacion: 'Box de críticos, con collarín cervical', unknown: true },
    request: { servicio: 'Urgencias', medico: 'Dr. E. Guerrero', prueba: 'TC politrauma (cráneo, cervical, tórax, abdomen y pelvis)', clinica: 'Accidente de moto a alta velocidad. GCS 14. FC 112, TA 98/60. Dolor en hipocondrio izquierdo. Sin documentación.', prioridad: 'Emergencia', acc: 'U26-553140' },
    answers: { identidad: 'No responde con claridad; dice llamarse «Dani».', alergias: 'No lo sabe.', ansiedad: 'Me duele mucho la barriga, en el lado izquierdo.', peso: 'Peso estimado por el equipo de urgencias: 78 kg.' },
    metalItems: [{ id: 'ropa', label: 'Ropa con cremalleras y hebillas (cortar con tijera)', scenes: ['ab_appendix'], shape: C(0, -116, 6, 'metal') }, { id: 'collar', label: 'Collarín cervical (NO retirar)', scenes: [], keep: true }],
    consent: 'urgencia', needsIV: true, preIV: { site: 'flexura_der', gauge: '18G' },
    decisions: [
      { id: 'desconocido', step: 'request', ra: 'RA3', ce: 'a', ref: 'U1', q: 'El paciente no está identificado. ¿Cómo lo registras?', opts: [
        { t: 'Con el identificador provisional de Urgencias (pulsera) y los datos «desconocido»; se actualiza cuando se identifique', ok: true, fb: 'Correcto: nunca se inventan datos ni se usa el nombre que dice.' },
        { t: 'Como «Dani», que es lo que ha dicho', ok: false, fb: 'Un nombre incompleto y sin verificar no es una identificación válida.' },
        { t: 'Esperar a que llegue la familia', ok: false, fb: 'En una emergencia vital no se retrasa la exploración.' }] },
      { id: 'brazos', step: 'pos', ra: 'RA3', ce: 'b', ref: 'U3', q: 'Brazos del politraumatizado (sin lesión aparente en miembros superiores):', opts: [
        { t: 'Junto al cuerpo para cráneo y cervical; después elevarlos (o sobre el tórax) para el TAP', ok: true, fb: 'Correcto: evita artefactos en cada región.' },
        { t: 'Abajo durante todo el estudio', ok: false, fb: 'Los brazos junto al abdomen provocan artefactos de endurecimiento del haz y más ruido.' },
        { t: 'Elevados durante todo el estudio', ok: false, fb: 'Con los brazos elevados junto a la cabeza aparecen artefactos en cráneo y cuello.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza'], arms: 'reposicionar', acc: ['collarin', 'extensor'], landmark: ['orbits', 'vertex'] },
    protocol: 'politrauma',
    expect: {
      series: [{ phase: 'Basal', range: ['foramen', 0, 'vertex', 0], kv: [120, 140] }, { phase: 'Basal', range: ['foramen', 0, 'apex', 0], optional: true }, { phase: 'Arterial tardía', alt: ['Arterial precoz'], range: ['apex', -10, 'symphysis', 0], time: [25, 50] }, { phase: 'Portal', range: ['domeR', -10, 'symphysis', 0], time: [60, 90] }],
      contrast: { mlkg: [1.2, 1.8], conc: [300, 370], flow: [3.5, 5], saline: [30, 50], maxVol: 150 },
      ivSites: ['flexura_der', 'antebrazo_der', 'mano_der', 'flexura_izq', 'antebrazo_izq'], gauge: ['18G', '20G'],
      windows: ['abdomen', 'pulmon', 'hueso', 'cerebro'], measure: ['blush'], phaseSeries: 2, urgent: true, recons: ['mpr_cor', 'mpr_sag', 'bone'],
    },
    variant: { extras: [{ scene: 'ab_liver', under: true, shapes: [E(110, 22, 44, 52, 'hematoma', 20)] }, { scene: 'ab_liver', shapes: [line(88, 20, 124, 40, 4, 'hematoma'), C(108, 30, 6, 'blush')] }, { scene: 'pv_bladder', under: true, shapes: [E(-40, -60, 30, 12, 'hematoma'), E(40, -60, 30, 12, 'hematoma')] }] },
    events: [],
    findings: 'Laceración esplénica con extravasación activa de contraste (aumenta en fase portal) y hemoperitoneo. Hallazgo crítico: aviso inmediato.',
    learn: ['El extensor de mesa permite cubrir de cráneo a pelvis en pacientes altos y facilita la transferencia.', 'Sangrado activo: foco de contraste que aparece en fase arterial y crece o cambia de forma en portal.', 'No se retira el collarín hasta descartar lesión cervical.'],
    links: [['Protocolo de politrauma', RP + 'trauma-ct-protocol'], ['Lesión esplénica', RP + 'splenic-injury']],
  });

  // 10 ────────────────────────────────────────────
  add({
    id: 'perforacion', title: 'Sospecha de perforación de víscera hueca', short: 'Contraste oral hidrosoluble (no bario), cálculo de la dilución y ventana de pulmón para aire libre.', area: 'Abdomen', level: 2,
    tags: ['Contraste oral', 'Gastrografín', 'Urgencias', 'Neumoperitoneo'],
    patient: { nombre: 'Andrés', ap1: 'Molina', ap2: 'Reyes', sexo: 'M', fnac: '1974-06-12', nhc: '8810462', peso: 84, talla: 176, diam: 315, fg: 88, creat: 0.95, tipo: 'Urgencias', ubicacion: 'Box 2 de Urgencias' },
    request: { servicio: 'Cirugía General (guardia)', medico: 'Dra. I. Pons', prueba: 'TC de abdomen con contraste oral e IV', clinica: 'Úlcera péptica conocida. Dolor epigástrico súbito e intenso, abdomen en tabla. Descartar perforación.', prioridad: 'Urgente', acc: 'U26-553177' },
    answers: { medicacion: 'Ibuprofeno a menudo, para la espalda.', ayuno: 'No he comido nada desde que empezó el dolor, hace 5 h.', ansiedad: 'Me duele muchísimo.' },
    metalItems: [{ id: 'cinturon', label: 'Cinturón con hebilla', scenes: ['ab_appendix'], shape: C(-4, -116, 7, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'oral', step: 'prep', ra: 'RA2', ce: 'a', ref: 'U2', critical: true, q: 'Contraste oral ante sospecha de perforación:', opts: [
        { t: 'Contraste yodado hidrosoluble diluido (tipo Gastrografín ≈ 3 %) por boca o por sonda', ok: true, fb: 'Correcto: si se fuga a la cavidad peritoneal se reabsorbe.' },
        { t: 'Sulfato de bario', ok: false, fb: 'Contraindicado: el bario en el peritoneo produce una peritonitis grave.' },
        { t: 'Agua', ok: false, fb: 'El agua no permite ver la fuga de contraste.' }] },
      { id: 'dilucion', step: 'prep', ra: 'RA2', ce: 'f', ref: 'U2', type: 'num', q: 'Tienes que preparar 300 ml de solución oral de Gastrografín al 3 %. ¿Cuántos ml de Gastrografín añades?', answer: 9, tol: 1.5, unit: 'ml', fb: '300 ml × 3 / 100 = 9 ml (en la práctica, unos 10 ml en 300 ml de agua ≈ 3,2 %).' },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['xifoides'] },
    protocol: 'abd_urgente',
    expect: {
      oral: ['iodinated'],
      series: [{ phase: 'Portal', range: ['domeR', -20, 'symphysis', 5], time: [60, 85] }],
      contrast: { mlkg: [1.3, 2.0], conc: [300, 370], flow: [2.5, 4], saline: [20, 50], maxVol: 150 },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], ivOkSites: ['flexura_der', 'flexura_izq'], gauge: ['20G', '18G'],
      windows: ['abdomen', 'pulmon'], measure: ['liver'], phaseSeries: 0, urgent: true, recons: ['mpr_cor', 'mpr_sag'],
    },
    variant: { freeAir: true, extras: [{ scene: 'ab_liver', shapes: [E(-30, -95, 34, 4, 'air'), E(30, -95, 16, 3, 'air')] }, { scene: 'ab_pancreas', shapes: [E(-28, -46, 9, 5, 'oralLeak'), C(-40, -40, 2.5, 'air')] }] },
    events: [],
    findings: 'Neumoperitoneo y fuga de contraste oral junto al bulbo duodenal: perforación de úlcera duodenal. Hallazgo crítico.',
    learn: ['Ante sospecha de perforación, contraste oral hidrosoluble yodado; nunca bario.', 'El aire libre se busca con ventana de pulmón (o intermedia) en el abdomen.', 'Dilución: ml de contraste = volumen final × porcentaje / 100.'],
    links: [['Neumoperitoneo', RP + 'pneumoperitoneum'], ['Sulfato de bario', RP + 'barium-sulfate-contrast-medium']],
  });

  // 11 ────────────────────────────────────────────
  add({
    id: 'colono', title: 'Colonografía TC tras colonoscopia incompleta', short: 'Preparación, contraindicaciones, distensión con CO₂, supino + prono y baja dosis.', area: 'Abdomen', level: 2,
    tags: ['Colonografía', 'CO₂', 'Baja dosis', 'Supino y prono'],
    patient: { nombre: 'Elena', ap1: 'Vázquez', ap2: 'Ramos', sexo: 'F', fnac: '1965-09-17', nhc: '4021987', peso: 65, talla: 162, diam: 285, fg: 90, creat: 0.75, tipo: 'Ambulatoria', ubicacion: 'Sala de espera' },
    request: { servicio: 'Digestivo', medico: 'Dr. F. Roig', prueba: 'Colonografía TC', clinica: 'Sangre oculta en heces positiva. Colonoscopia incompleta por dolicocolon (no se pasa del sigma). Sin biopsias.', prioridad: 'Preferente', acc: 'A26-121355' },
    answers: { ayuno: 'He hecho la dieta sin residuos tres días, ayer me tomé el laxante y el contraste que me dieron.', cirugias: 'No. Ni hernias, ni nada.', medicacion: 'Nada.', embarazo: 'No, menopausia hace años.', asma: 'No. Tampoco glaucoma ni problemas de corazón.' },
    metalItems: [{ id: 'piercing', label: 'Piercing en el ombligo', scenes: ['ab_kidneys_low'], shape: C(0, -114, 3, 'metal') }],
    consent: 'firmado', needsIV: false,
    decisions: [
      { id: 'contra', step: 'prep', ra: 'RA1', ce: 'c', ref: 'U2, U3', multi: true, q: 'Señala las situaciones que contraindican o hacen posponer la colonografía TC:', opts: [
        { t: 'Polipectomía o biopsia profunda reciente', ok: true }, { t: 'Enfermedad inflamatoria intestinal activa (Crohn, colitis)', ok: true }, { t: 'Hernia inguinal con asas de colon', ok: true },
        { t: 'Haber tomado el contraste oral de marcaje fecal', ok: false }, { t: 'Edad mayor de 60 años', ok: false }] },
      { id: 'distension', step: 'prep', ra: 'RA2', ce: 'g', ref: 'U2', q: 'Distensión del colon:', opts: [
        { t: 'CO₂ con insuflador automático a través de una sonda rectal fina (≈2–3 L, según tolerancia)', ok: true, fb: 'Correcto: el CO₂ se reabsorbe rápido y es mejor tolerado que el aire ambiente.' },
        { t: 'Enema de bario', ok: false, fb: 'No se usa bario en la colonografía TC.' },
        { t: '2 L de agua por vía rectal', ok: false, fb: 'La colonografía TC usa contraste negativo (gas).' }] },
    ],
    position: { pos: 'supino', orient: ['pies', 'cabeza'], arms: 'arriba', acc: ['brazos'], landmark: ['xifoides', 'crestas'] },
    protocol: 'colono_tc',
    expect: {
      oral: ['tagging'],
      series: [{ phase: 'Supino', range: ['domeR', -20, 'symphysis', 10], noContrast: true, ctdiMax: 6 }, { phase: 'Prono', range: ['domeR', -20, 'symphysis', 10], noContrast: true, ctdiMax: 6 }],
      windows: ['pulmon', 'abdomen'], measure: [], urgent: false, recons: ['vr', 'mpr_cor'],
    },
    variant: { female: true, colonGas: true, extras: [{ scene: 'ab_kidneys_low', shapes: [C(118, 0, 5, 'utumor')] }] },
    events: [],
    findings: 'Pólipo sésil de 10 mm en colon descendente, que no cambia de posición entre supino y prono (los restos fecales sí se desplazan).',
    learn: ['Preparación: dieta sin residuos, laxante y marcaje fecal con contraste oral.', 'Se adquieren dos series (supino y prono) con técnica de baja dosis: lo que se mueve entre ambas son restos; lo que permanece fijo, lesión.', 'Contraindicaciones: biopsia o polipectomía reciente, enfermedad inflamatoria activa, hernia con colon.'],
    links: [['Colonografía TC', RP + 'ct-colonography']],
  });

  // 12 ────────────────────────────────────────────
  add({
    id: 'pediatrico', title: 'Niño con sospecha de apendicitis', short: 'Justificación, 80 kV, SFOV pediátrico, dosis por peso y catéter fino.', area: 'Pediatría', level: 2,
    tags: ['Pediatría', '80 kV', 'Protección radiológica', 'Dosis por peso'],
    patient: { nombre: 'Lucas', ap1: 'Gómez', ap2: 'Serrano', sexo: 'M', fnac: '2019-03-03', nhc: '9902215', peso: 24, talla: 125, diam: 190, fg: 110, creat: 0.4, tipo: 'Urgencias pediátricas', ubicacion: 'Urgencias de Pediatría (con su madre)', child: true },
    request: { servicio: 'Cirugía Pediátrica', medico: 'Dra. A. Ferrer', prueba: 'TC de abdomen con contraste IV', clinica: 'Dolor en FID de 48 h y fiebre. Ecografía no concluyente (apéndice no visualizado). Descartar apendicitis complicada.', prioridad: 'Urgente', acc: 'U26-553201' },
    answers: { identidad: 'La madre confirma: Lucas Gómez Serrano, 3 de marzo de 2019.', alergias: 'La madre dice que no tiene alergias.', ayuno: 'No ha comido desde ayer por la noche.', peso: 'Pesa 24 kg (pesado hoy en urgencias).', ansiedad: 'El niño llora: «¿Me va a doler?»' },
    metalItems: [], consent: 'tutor', needsIV: true,
    decisions: [
      { id: 'justif', step: 'request', ra: 'RA3', ce: 'a', ref: 'U3', q: 'Justificación de la radiación en un niño:', opts: [
        { t: 'Está justificada: la ecografía (primera elección) no ha sido concluyente y el resultado cambia la actitud quirúrgica', ok: true, fb: 'Correcto: en pediatría la ecografía es la primera prueba; el TC se reserva cuando no es concluyente.' },
        { t: 'No importa: la dosis en niños es igual que en adultos', ok: false, fb: 'Los niños son más radiosensibles y tienen mayor esperanza de vida.' }] },
      { id: 'consent', step: 'prep', ra: 'RA1', ce: 'f', ref: 'U1', q: '¿Quién firma el consentimiento?', opts: [
        { t: 'Los padres o el tutor legal, tras recibir la información (y se informa también al niño según su madurez)', ok: true, fb: 'Correcto.' }, { t: 'El propio niño', ok: false, fb: 'Un menor de 7 años no puede consentir.' }] },
      { id: 'acomp', step: 'prep', ra: 'RA1', ce: 'j', ref: 'U1', q: 'La madre quiere quedarse en la sala para tranquilizarlo:', opts: [
        { t: 'Puede quedarse si es imprescindible, con delantal plomado, lejos del haz, sin posibilidad de embarazo y registrándolo', ok: true, fb: 'Correcto: el acompañante se protege y se limita su exposición.' },
        { t: 'Puede quedarse sin protección: la dosis dispersa es despreciable', ok: false, fb: 'El acompañante debe protegerse.' },
        { t: 'En ningún caso puede quedarse', ok: false, fb: 'Se permite de forma excepcional y protegida cuando ayuda a la inmovilización.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['inmovil_ped', 'delantal', 'brazos'], landmark: ['xifoides'] },
    protocol: 'ped_abd',
    expect: {
      oral: ['none', 'water'],
      series: [{ phase: 'Portal', range: ['domeR', -10, 'symphysis', 5], time: [50, 80], kv: [80, 100], sfov: ['Ped Body', 'Small Body'], ctdiMax: 6, breath: ['insp', 'none'] }],
      contrast: { mlkg: [1.5, 2.0], conc: [300, 350], flow: [1, 2.5], saline: [10, 20], maxVol: 60 },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], gauge: ['22G', '24G'],
      windows: ['abdomen'], measure: [], phaseSeries: 0, urgent: true, recons: ['mpr_cor'],
    },
    variant: { scale: 0.62, appendicitis: true, extras: [{ scene: 'ab_appendix', shapes: [C(-58, -14, 2.4, 'stone')] }] },
    events: [],
    findings: 'Apendicitis aguda con apendicolito y cambios inflamatorios periapendiculares, sin absceso. Se comunica a Cirugía Pediátrica.',
    learn: ['En pediatría: justificación estricta, una sola fase, 80–100 kV y protocolos por peso.', 'Catéter 22–24 G: flujos bajos (1–2 ml/s) y volumen 1,5–2 ml/kg.', 'Acompañante: protección con delantal y fuera del haz.'],
    links: [['Apendicitis', RP + 'acute-appendicitis']],
  });

  // 13 ────────────────────────────────────────────
  add({
    id: 'mastectomia', title: 'Estadificación en paciente con mastectomía izquierda', short: 'Elección del brazo contralateral para la vía, TAP portal y ventanas.', area: 'Tórax-abdomen', level: 1,
    tags: ['Venopunción', 'TAP', 'Ventanas'],
    patient: { nombre: 'Rosa María', ap1: 'Delgado', ap2: 'Fuentes', sexo: 'F', fnac: '1970-02-11', nhc: '3376104', peso: 66, talla: 163, diam: 285, fg: 92, creat: 0.72, tipo: 'Ambulatoria', ubicacion: 'Sala de espera' },
    request: { servicio: 'Oncología Médica', medico: 'Dr. S. Lluch', prueba: 'TC de tórax, abdomen y pelvis con contraste IV', clinica: 'Carcinoma de mama izquierda: mastectomía y linfadenectomía axilar izquierda (2022). Seguimiento anual.', prioridad: 'Programada', acc: 'A26-121400' },
    answers: { cirugias: 'Me quitaron el pecho izquierdo y los ganglios de la axila en 2022. Me dijeron que no me pincharan en ese brazo.', medicacion: 'Letrozol.', embarazo: 'No, tengo la menopausia por el tratamiento.', metal: 'El sujetador tiene aros.' },
    metalItems: [{ id: 'sujetador', label: 'Sujetador con aros', scenes: ['tx_heart', 'tx_pa'], shape: C(-64, -112, 3, 'metal') }, { id: 'cadena', label: 'Cadena al cuello', scenes: ['tx_apex'], shape: C(2, -96, 4, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos', 'rodillas'], landmark: ['yugular'] },
    protocol: 'tap_portal',
    expect: {
      oral: ['water', 'positive', 'none'],
      series: [{ phase: 'Portal', alt: ['Venosa'], range: ['apex', -15, 'symphysis', 5], time: [55, 85] }],
      contrast: { mlkg: [1.3, 2.0], conc: [300, 370], flow: [2.5, 4], saline: [20, 50], maxVol: 150 },
      ivSites: ['mano_der', 'antebrazo_der'], ivOkSites: ['flexura_der'], ivForbidden: ['mano_izq', 'antebrazo_izq', 'flexura_izq'], gauge: ['20G', '22G', '18G'],
      windows: ['mediastino', 'pulmon', 'abdomen', 'hueso'], measure: ['liver'], phaseSeries: 0, urgent: false, recons: ['mpr_cor'],
    },
    variant: { female: true, mastectomyL: true, extras: [{ scene: 'tx_heart', shapes: [C(84, -6, 4, 'nodule')] }] },
    events: [],
    findings: 'Nódulo pulmonar de 6 mm en el lóbulo inferior izquierdo, de nueva aparición. Sin otros hallazgos.',
    learn: ['Tras mastectomía con linfadenectomía axilar, la vía (y el manguito de tensión) en el brazo contralateral, por riesgo de linfedema.', 'El TAP de estadificación se documenta con ventanas de mediastino, pulmón, abdomen y hueso.'],
    links: [['Protocolo TAP', RP + 'ct-chest-abdomen-pelvis-protocol-2']],
  });

  // 14 ────────────────────────────────────────────
  add({
    id: 'obeso', title: 'Paciente con obesidad mórbida y dolor en FID', short: 'Límite de peso de la mesa, SFOV, kV y mA para mantener la calidad.', area: 'Abdomen', level: 2,
    tags: ['Obesidad', 'SFOV', 'Ruido', 'Calidad de imagen'],
    patient: { nombre: 'Javier', ap1: 'Benítez', ap2: 'Lozano', sexo: 'M', fnac: '1985-10-30', nhc: '5531870', peso: 148, talla: 178, diam: 420, fg: 95, creat: 0.9, tipo: 'Urgencias', ubicacion: 'Box 6 de Urgencias' },
    request: { servicio: 'Cirugía General (guardia)', medico: 'Dr. L. Cano', prueba: 'TC de abdomen y pelvis con contraste IV', clinica: 'Dolor en FID de 24 h, leucocitosis. Ecografía no valorable por hábito corporal. IMC 47.', prioridad: 'Urgente', acc: 'U26-553260' },
    answers: { peso: '148 kg y 1,78 m.', renal: 'Creatinina 0,9 hoy.', medicacion: 'Nada.' },
    metalItems: [{ id: 'cinturon', label: 'Cinturón con hebilla', scenes: ['ab_appendix'], shape: C(0, -146, 7, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'mesa', step: 'prep', ra: 'RA1', ce: 'h', ref: 'U3', q: 'Antes de pasar al paciente:', opts: [
        { t: 'Comprobar que el peso no supera el límite de la mesa (consultar la ficha del equipo) y que el perímetro cabe en el gantry', ok: true, fb: 'Correcto: superar el límite puede dañar la mesa y descalibrar el movimiento.' },
        { t: 'No es necesario comprobar nada', ok: false, fb: 'El límite de carga de la mesa es una comprobación obligatoria en obesidad mórbida.' }] },
      { id: 'tecnica', step: 'scan', ra: 'RA4', ce: 'g', ref: 'U3, U4', multi: true, q: '¿Qué ajustes ayudan a mantener la calidad de imagen en este paciente?', opts: [
        { t: 'SFOV Large Body para no truncar la anatomía', ok: true }, { t: 'Subir el kV (120–140) y/o el mA máximo', ok: true }, { t: 'Aumentar el tiempo de rotación (más mAs por vuelta)', ok: true },
        { t: 'Usar un SFOV pequeño para tener más resolución', ok: false }, { t: 'Bajar a 80 kV para mejorar el contraste', ok: false }] },
    ],
    position: { pos: 'supino', orient: ['cabeza', 'pies'], arms: 'arriba', acc: ['brazos'], landmark: ['xifoides'] },
    protocol: 'abd_portal',
    expect: {
      oral: ['water', 'positive', 'none'],
      series: [{ phase: 'Portal', range: ['domeR', -15, 'symphysis', 5], time: [60, 90], kv: [120, 140], sfov: ['Large Body'] }],
      contrast: { vol: [110, 150], conc: [300, 370], flow: [2.5, 4], saline: [20, 50] },
      ivSites: ['mano_der', 'mano_izq', 'antebrazo_der', 'antebrazo_izq'], ivOkSites: ['flexura_der', 'flexura_izq'], gauge: ['20G', '18G'],
      windows: ['abdomen'], measure: [], phaseSeries: 0, urgent: true, recons: ['mpr_cor'],
    },
    variant: { obese: true, appendicitis: true },
    events: [],
    findings: 'Apendicitis aguda no complicada.',
    learn: ['En obesidad: SFOV grande, más kV/mA, rotación más lenta y comprobación del límite de la mesa.', 'El volumen de contraste no aumenta linealmente con el peso: se limita (≈150 ml) o se calcula con el peso magro.'],
    links: [['Calidad de imagen en TC', RP + 'ct-image-quality']],
  });

  // 15 ────────────────────────────────────────────
  add({
    id: 'ictus', title: 'Código ictus', short: 'TC basal + angioTC de TSA y polígono de Willis, vía en el brazo derecho, sin esperar la creatinina.', area: 'Cabeza', level: 3,
    tags: ['Código ictus', 'Angio', 'SmartPrep', 'Urgencias'],
    patient: { nombre: 'Carmen', ap1: 'Díaz', ap2: 'Robles', sexo: 'F', fnac: '1947-05-05', nhc: '2245780', peso: 60, talla: 158, diam: 280, fg: null, creat: null, tipo: 'Urgencias (código ictus)', ubicacion: 'Llega en camilla con el equipo de ictus', aphasic: true },
    request: { servicio: 'Neurología (código ictus)', medico: 'Dr. M. Bonet', prueba: 'TC craneal + AngioTC de TSA y polígono de Willis', clinica: 'Hemiparesia derecha y afasia de 70 minutos de evolución. NIHSS 14. Candidata a reperfusión.', prioridad: 'Emergencia', acc: 'U26-553300' },
    answers: { identidad: 'La paciente no puede hablar (afasia). El hijo confirma la identidad y la pulsera coincide.', alergias: 'El hijo dice que no tiene alergias conocidas.', renal: 'No hay analítica todavía.', reaccion: 'El hijo cree que nunca le han puesto contraste.' },
    metalItems: [{ id: 'pendientes', label: 'Pendientes y horquillas del pelo', scenes: ['hd_ganglia'], shape: C(72, -40, 2.5, 'metal') }],
    consent: 'urgencia', needsIV: true,
    decisions: [
      { id: 'creat', step: 'prep', ra: 'RA2', ce: 'c', ref: 'U2', critical: true, q: 'No hay creatinina disponible. ¿Qué haces?', opts: [
        { t: 'No retrasar la exploración: en el código ictus el beneficio supera el riesgo; se hará la analítica después', ok: true, fb: 'Correcto: «tiempo es cerebro».' },
        { t: 'Esperar el resultado de la creatinina', ok: false, fb: 'Retrasar la angioTC en un código ictus no está justificado.' }] },
      { id: 'lado', step: 'iv', ra: 'RA2', ce: 'b', ref: 'U2', q: '¿Por qué se prefiere el brazo derecho para la angioTC de troncos supraaórticos?', opts: [
        { t: 'Porque la vena braquiocefálica izquierda cruza delante del cayado: con contraste denso produce artefactos sobre el origen de los troncos', ok: true, fb: 'Correcto.' },
        { t: 'Porque la paciente es diestra', ok: false, fb: 'No tiene relación.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza'], arms: 'abajo', acc: ['cabezal', 'cincha'], landmark: ['orbits', 'vertex'] },
    protocol: 'ictus',
    expect: {
      series: [{ phase: 'Basal', range: ['foramen', 5, 'vertex', 0], kv: [120, 140], sfov: ['Small Head', 'Head'] }, { phase: 'Arterial precoz', range: ['aorticArch', 0, 'vertex', 0], dir: 'caudo', kv: [80, 120], thickMax: 1.25, roiTag: 'aortaT' }],
      contrast: { vol: [40, 80], conc: [350, 370], flow: [4, 5.5], saline: [30, 50], method: ['smartprep', 'testbolus'], threshold: [80, 200], diagDelay: [2, 8] },
      ivSites: ['antebrazo_der', 'flexura_der', 'mano_der'], ivOkSites: [], ivPenalty: ['antebrazo_izq', 'flexura_izq', 'mano_izq'], gauge: ['18G', '20G'],
      windows: ['cerebro', 'angio'], measure: [], phaseSeries: 1, urgent: true, recons: ['mip', 'mpr_cor'],
    },
    variant: { occludeMCA: true, female: true, extras: [{ scene: 'hd_ganglia', shapes: [E(46, -4, 9, 15, 'infarct', -20)] }] },
    events: [],
    findings: 'Signo de la arteria cerebral media hiperdensa izquierda en el basal y oclusión del segmento M1 izquierdo en la angioTC. Sin hemorragia. Candidata a trombectomía: aviso inmediato.',
    learn: ['Código ictus: primero TC basal (descartar hemorragia), después angioTC caudocraneal del cayado al vértex.', 'Inyectar por el brazo derecho evita el artefacto de la vena braquiocefálica izquierda.', 'No se espera a la creatinina: el retraso empeora el pronóstico.'],
    links: [['Signo de la ACM hiperdensa', RP + 'hyperdense-mca-sign'], ['Ictus isquémico', RP + 'ischaemic-stroke']],
  });

  // 16 ────────────────────────────────────────────
  add({
    id: 'flebo', title: 'Flebografía TC de miembros superiores', short: 'Contraste diluido, inyección bilateral y dos adquisiciones (brazos elevados y neutros).', area: 'Vascular', level: 3,
    tags: ['Dilución', 'Venografía', 'Doble vía'],
    patient: { nombre: 'Isabel', ap1: 'Morales', ap2: 'Cano', sexo: 'F', fnac: '1978-08-08', nhc: '6098124', peso: 64, talla: 168, diam: 285, fg: 98, creat: 0.68, tipo: 'Ingresada', ubicacion: 'Planta de Medicina Interna' },
    request: { servicio: 'Cirugía Vascular', medico: 'Dra. B. Mir', prueba: 'Flebografía TC de miembros superiores', clinica: 'Edema y dolor del miembro superior izquierdo. Nadadora. Sospecha de síndrome del desfiladero torácico venoso / trombosis de subclavia izquierda.', prioridad: 'Preferente', acc: 'H26-088402' },
    answers: { embarazo: 'No, test negativo hoy en planta.', medicacion: 'Heparina desde ayer.', alergias: 'No.' },
    metalItems: [{ id: 'cadena', label: 'Cadena al cuello', scenes: ['tx_apex', 'nk_thyroid'], shape: C(-4, -96, 4, 'metal') }],
    consent: 'firmado', needsIV: true,
    decisions: [
      { id: 'dilucion', step: 'prep', ra: 'RA2', ce: 'f', ref: 'U2', type: 'num', q: 'Preparas 100 ml de solución por cada brazo al 40 % de contraste. ¿Cuántos ml de contraste lleva cada jeringa?', answer: 40, tol: 2, unit: 'ml', fb: '100 ml × 40 % = 40 ml de contraste + 60 ml de suero fisiológico.' },
      { id: 'adq', step: 'scan', ra: 'RA3', ce: 'e', ref: 'U2', q: '¿Por qué se realizan dos adquisiciones?', opts: [
        { t: 'Una con los brazos elevados y otra con los brazos junto al cuerpo, para demostrar la compresión dinámica de la vena en el desfiladero', ok: true, fb: 'Correcto.' },
        { t: 'Para tener una fase arterial y otra venosa', ok: false, fb: 'Ambas son venosas: cambia la posición de los brazos.' }] },
    ],
    position: { pos: 'supino', orient: ['cabeza'], arms: 'arriba', acc: ['brazos'], landmark: ['yugular'] },
    protocol: 'flebo_mmss',
    expect: {
      series: [{ phase: 'Venosa', range: ['c7', -20, 'carina', 40], time: [15, 60] }, { phase: 'Venosa', range: ['c7', -20, 'carina', 40], time: [15, 120] }],
      contrast: { vol: [60, 120], conc: [300, 350], flow: [1, 3], dilution: [30, 50], bilateral: true },
      ivSites: ['mano_der', 'mano_izq'], bilateral: true, gauge: ['20G', '22G'],
      windows: ['mediastino', 'angio'], measure: [], phaseSeries: 0, urgent: false, recons: ['mip', 'vr'],
    },
    variant: { female: true, injSide: 'B', extras: [{ scene: 'tx_apex', shapes: [E(28, -30, 8, 4, 'thrombus', -10)] }] },
    events: [],
    findings: 'Trombosis de la vena subclavia izquierda en el desfiladero costoclavicular, con circulación colateral. Compresión dinámica con los brazos elevados.',
    learn: ['En la flebografía TC el contraste se diluye (≈30–40 %) para evitar artefactos por contraste denso en las venas.', 'Inyección bilateral simultánea por el dorso de ambas manos y adquisición precoz.'],
    links: [['Síndrome del desfiladero torácico', RP + 'thoracic-outlet-syndrome']],
  });

  // Defaults auxiliares
  for (const c of CASES) {
    c.expect = Object.assign({ windows: [], measure: [], recons: [], urgent: false }, c.expect);
    c.decisions = c.decisions || [];
    c.metalItems = c.metalItems || [];
    c.variant = c.variant || {};
    if (c.variant.female == null) c.variant.female = c.patient.sexo === 'F';
  }

  // Niveles de referencia orientativos por tipo de estudio (DLP, mGy·cm) para estudios multifase o extensos
  const DRL = { cr_civ: 1600, ictus: 1700, higado_tri: 1300, pancreas_bif: 1000, renal_masa: 900, uro_tc: 1300, angio_aorta: 1300, angio_mmii: 1100, politrauma: 2600, flebo_mmss: 700, colono_tc: 700 };
  for (const [k, v] of Object.entries(DRL)) if (PR[k]) PR[k].drl = v;
  ST.caseById = (id) => CASES.find((c) => c.id === id);

  // RA y CE (RD 770/2014, módulo 1351, TC)
  ST.RA = {
    RA1: { t: 'Prepara la exploración', ce: { a: 'Puesta en marcha del equipo', b: 'Material necesario', c: 'Datos preceptivos y contraindicaciones', d: 'Preparación del paciente', e: 'Información al paciente', f: 'Consentimiento informado', g: 'Control de la ansiedad', h: 'Pacientes especiales', i: 'Actitud profesional', j: 'Protección radiológica' } },
    RA2: { t: 'Aplica técnicas de administración de contrastes', ce: { a: 'Clasificación de los contrastes', b: 'Vías de administración', c: 'Indicaciones y contraindicaciones', d: 'Almacenamiento y conservación', e: 'Finalidad, efectos adversos y consentimiento', f: 'Cálculo de la dosis', g: 'Bombas inyectoras: carga y programación', h: 'Material y fármacos de urgencia', i: 'Actuaciones postcontraste' } },
    RA3: { t: 'Realiza la exploración', ce: { a: 'Interpretación de la petición', b: 'Posicionamiento', c: 'Accesorios y comodidad', d: 'Gantry, centrado y mesa', e: 'Topograma y parámetros', f: 'Validación del protocolo', g: 'Presentación de la imagen', h: 'Registro de la exploración' } },
    RA4: { t: 'Obtiene imágenes de calidad', ce: { a: 'Características de la imagen', b: 'Lectura e identificación', c: 'Números TC (UH)', d: 'Ventanas', e: 'Reconstrucción y posprocesado', f: 'Artefactos y medidas correctoras', g: 'Parámetros de calidad', h: 'Archivo digital (PACS)', i: 'Copias impresas' } },
  };
})();
