/* SimuTAC · Sala libre: un paciente de prácticas sin patología con el que el técnico hace la exploración que quiera
 * (cualquier protocolo, técnica y contraste). No hay nota: al terminar recibe un informe con los resultados de lo que
 * ha hecho (dosis frente al NRD, ruido, realce en UH por estructura, fase lograda, yodo administrado, artefactos). */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim, DB = ST.db;
  const PX = () => ST.physics, PH = () => ST.phantom;

  const DEF = { sexo: 'F', edad: 45, peso: 70, talla: 170, fg: 90 };
  const params = () => Object.assign({}, DEF, DB.settings.libre || {});
  const bmiOf = (p) => p.peso / Math.pow(p.talla / 100, 2);

  /** Caso «en blanco» con el formato de un supuesto, para reutilizar los pasos de la consola */
  ST.libreCase = function (p) {
    const bmi = bmiOf(p), year = new Date().getFullYear() - p.edad, fnac = `${year}-03-15`;
    const nombre = p.sexo === 'F' ? 'Lucía' : 'Daniel';
    return {
      id: 'libre', sandbox: true, title: 'Sala libre', short: '', area: 'Sala libre', level: 0, tags: [],
      patient: { nombre, ap1: 'Prácticas', ap2: 'Simulador', sexo: p.sexo, fnac, edad: p.edad, nhc: 'PR-' + String(1000 + (p.edad * 7 + p.peso) % 9000), peso: p.peso, talla: p.talla, diam: Math.round(160 + 5.5 * bmi), fg: p.fg, creat: null, tipo: 'Paciente de prácticas', ubicacion: 'Sala de espera' },
      request: { servicio: 'Docencia', medico: 'Profesor/a', prueba: 'Exploración libre: elige el protocolo y la técnica', clinica: 'Paciente de prácticas sin patología. Realiza la exploración que quieras y analiza los resultados.', prioridad: 'Prácticas', acc: 'LIBRE' },
      answers: {}, metalItems: [], consent: 'firmado', needsIV: false, decisions: [], protocol: null,
      expect: { windows: [], measure: [], recons: [], urgent: false, series: [], contrast: {} },
      variant: { female: p.sexo === 'F', obese: bmi >= 35 }, events: [], findings: '', learn: [], links: [],
    };
  };

  // ───────── Pantalla de entrada: el paciente de prácticas ─────────
  ST.route('libre', () => {
    const root = clear($('#app')); $('#topnav').classList.toggle('hidden', !ST.user());
    const p = params(), out = h('div', { class: 'kvs' });
    const paint = () => {
      const bmi = bmiOf(p), c = ST.libreCase(p);
      SIM.put(clear(out), [['IMC', ST.fmt(bmi, 1) + ' kg/m²'], ['Diámetro efectivo estimado', c.patient.diam + ' mm'], ['Hábito', bmi >= 35 ? 'Obesidad (mayor ruido y dosis)' : bmi < 18.5 ? 'Bajo peso' : 'Normal'], ['Función renal', p.fg < 30 ? 'FG < 30: contraste IV muy restringido' : p.fg < 45 ? 'FG 30–44: valorar riesgo y prevención' : 'Normal o levemente reducida']]
        .map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v))));
    };
    const num = (k, min, max) => { const i = h('input', { type: 'number', value: p[k], min, max, step: 1 }); i.addEventListener('input', () => { const v = parseFloat(i.value); if (!isNaN(v)) { p[k] = Math.max(min, Math.min(max, v)); paint(); } }); return i; };
    paint();
    const go = () => { DB.settings.libre = p; ST.save(); $('#topnav').classList.remove('hidden'); SIM.start(ST.libreCase(p), 'libre'); };
    root.append(h('div', { class: 'page' },
      h('h1', null, 'Sala libre'),
      h('p', { class: 'lead' }, 'Un paciente de prácticas sin patología para que hagas la exploración que quieras: cualquier protocolo, técnica, contraste y sincronización. No hay nota: al terminar verás un informe con los resultados de lo que has hecho.'),
      h('div', { class: 'cols2' },
        SIM.panel('Paciente de prácticas', h('div', { class: 'grid3' },
          SIM.field('Sexo', SIM.sel({ F: 'Mujer', M: 'Varón' }, p.sexo, (v) => { p.sexo = v; paint(); })),
          SIM.field('Edad (años)', num('edad', 16, 95)), SIM.field('Peso (kg)', num('peso', 40, 180)),
          SIM.field('Talla (cm)', num('talla', 140, 205)), SIM.field('FG (ml/min/1,73 m²)', num('fg', 10, 130))),
          h('p', { class: 'muted small' }, 'El peso, la talla y el filtrado glomerular cambian el ruido, la dosis, el realce y el riesgo del contraste.')),
        SIM.panel('Resumen', out, h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: go }, 'Entrar en la sala ⟶'), h('button', { class: 'btn', onclick: () => { DB.settings.libre = Object.assign({}, DEF); ST.save(); ST.go('libre'); } }, 'Valores por defecto'))))));
  });

  // ───────── Paso «Protocolo» de la sala libre (sustituye a la verificación de la petición) ─────────
  const pac = SIM.steps.paciente, pacRender = pac.render, pacReady = pac.ready;
  pac.render = function (stage, run) {
    if (!run.case.sandbox) return pacRender.call(this, stage, run);
    const c = run.case, P = c.patient, s = run.s;
    const tree = h('div', { class: 'ptree' }), groups = {};
    for (const pr of Object.values(ST.protocols)) { const k = pr.tree.join(' › '); (groups[k] = groups[k] || []).push(pr); }
    const paintTree = () => {
      clear(tree);
      for (const [g, list] of Object.entries(groups)) tree.append(h('div', { class: 'pt-g' }, h('div', { class: 'pt-h' }, g), list.map((pr) => h('div', { class: 'pt-i' + (s.protocolId === pr.id ? ' sel' : ''), onclick: () => { s.protocolId = pr.id; c.needsIV = !!pr.iv; paintTree(); } }, h('span', null, pr.name), pr.iv ? h('small', { class: 'tag' }, 'CIV') : h('small', { class: 'tag dim' }, 'sin CIV')))));
    };
    paintTree();
    const oralOpts = { none: 'Ninguno', water: 'Agua (contraste neutro) 1–1,5 L en la hora previa', positive: 'Contraste oral positivo yodado diluido (~1 L en 1 h)', iodinated: 'Contraste yodado hidrosoluble diluido (≈3 %)', tagging: 'Marcaje fecal (el día previo)' };
    SIM.put(stage, h('p', { class: 'lead howto' }, 'Elige la exploración que quieres hacer. El protocolo carga sus series y parámetros por defecto; después podrás cambiarlos todos.'),
      h('div', { class: 'cols2' },
        h('div', null, SIM.panel('Paciente de prácticas', h('div', { class: 'kvs' }, [['Sexo', P.sexo === 'F' ? 'Mujer' : 'Varón'], ['Edad', P.edad + ' años'], ['Peso / talla', `${P.peso} kg · ${P.talla} cm`], ['Diámetro efectivo', P.diam + ' mm'], ['FG', P.fg + ' ml/min/1,73 m²'], ['Alergias', 'No conocidas']].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v))))),
          SIM.panel('Contraste oral (opcional)', SIM.sel(oralOpts, s.oral, (v) => (s.oral = v)), h('p', { class: 'muted small' }, 'Solo se nota en las series que incluyen el abdomen y la pelvis.'))),
        SIM.panel('Selección de protocolo', tree)));
  };
  pac.ready = function (run) {
    if (!run.case.sandbox) return pacReady.call(this, run);
    return run.s.protocolId ? null : 'Elige el protocolo de la exploración.';
  };

  /** Panel de la derecha del visor en la sala libre */
  SIM.libreTasks = function (run) {
    return SIM.panel('Sala libre', h('p', null, 'Revisa tus series con las ventanas, mide densidades con la ROI y prueba el posprocesado (MPR, MIP, MinIP, VR).'),
      h('p', { class: 'muted small' }, 'Cuando termines, pulsa «Terminar y ver el informe» (abajo a la derecha): verás la dosis, el ruido, el realce y la fase que has conseguido en cada serie.'));
  };

  // ───────── Informe de resultados ─────────
  const STRUCT = [
    { k: 'carotid', n: 'Carótida', z: [120, 255], b: 40 }, { k: 'pa', n: 'A. pulmonar', z: [360, 420], b: 40 }, { k: 'aorta', n: 'Aorta', z: [265, 700], b: 40 },
    { k: 'pv', n: 'Porta', z: [520, 600], b: 40 }, { k: 'liver', n: 'Hígado', z: [455, 620], b: 55 }, { k: 'cortex', n: 'Cortical renal', z: [545, 650], b: 35 },
  ];
  const mark = (ok, warn) => h('span', { class: ok ? 'ok' : 'bad' }, ok ? '✔ ' : '⚠ ', warn || '');
  const fmt = ST.fmt;

  function seriesResult(run, r) {
    const se = r.se, sim = SIM.sim(run), hs = SIM.hs(run), d = SIM.seriesDose(run, se);
    const zMid = (se.from + se.to) / 2, tMid = SIM.tAtZ(r, zMid), withC = r.start != null && sim && tMid != null;
    const ph = PX().classifyPhase(withC ? sim : null, withC ? tMid : null);
    const lo = Math.min(se.from, se.to) / hs, hi = Math.max(se.from, se.to) / hs, kvf = PX().iodineKvFactor(se.kv);
    const hu = STRUCT.filter((x) => hi >= x.z[0] && lo <= x.z[1]).map((x) => ({ n: x.n, v: Math.round(x.b + (withC ? PX().at(sim.curves[x.k], SIM.tAtZ(r, Math.max(lo, Math.min(hi, (x.z[0] + x.z[1]) / 2)) * hs)) * kvf : 0)) }));
    const sigma = SIM.seriesSigma(run, se, se.kernel, se.thick), target = se.maMode === 'auto' ? se.ni : null;
    const want = ST.phaseIds[se.phase];
    return { se, d, tMid: withC ? tMid : null, ph, hu, sigma, target, phaseOk: want == null ? null : want.includes(ph.id) };
  }

  SIM.libreFinish = function (run) {
    clearInterval(SIM._clk); window.removeEventListener('mousemove', SIM._vMove);
    const c = run.case, P = c.patient, s = run.s, A = s.acq || { series: [] }, pr = ST.protocols[s.protocolId] || {};
    const inj = s.inj && s.inj.iv ? s.inj : null, I = SIM.injection(run), prd = inj ? ST.products[inj.product] : null;
    const res = A.series.map((r) => seriesResult(run, r));
    const reg = SIM.doseRegion(run), drl = SIM.drlFor(run);
    const kEff = { head: 0.0021, neck: 0.0059, thorax: 0.014, abdomen: 0.015, tap: 0.015, limb: 0.0008 }[reg] || 0.015;
    const eff = res.reduce((a, x) => a + x.d.eff, 0) + ((A.scoutDLP || 0) + (A.monDLP || 0)) * kEff;
    const gI = inj ? (inj.vol * prd.conc * ((inj.dilution || 100) / 100)) / 1000 : 0;
    const gmax = inj ? (PX().catheters[s.iv.gauge] || {}).max : null;
    const arts = [...SIM.artifactsPresent(run)];
    // registro en el progreso del alumno
    ST.record('libre', {
      protocol: pr.name || '—', patient: { sexo: P.sexo, edad: P.edad, peso: P.peso, talla: P.talla, fg: P.fg }, duration: Math.round((Date.now() - run.started) / 1000),
      dlp: A.dlpTotal || 0, ctdi: A.ctdiMax || 0, eff: Math.round(eff * 100) / 100, drl: drl.dlp,
      contrast: inj ? { product: inj.product, vol: inj.vol, flow: inj.flow, gI: Math.round(gI * 10) / 10, method: inj.method } : null,
      series: res.map((x) => ({ name: x.se.name, phase: x.se.phase, achieved: x.ph.id, t: x.tMid == null ? null : Math.round(x.tMid), ctdi: Math.round(x.d.ctdi * 100) / 100, dlp: Math.round(x.d.dlp), sigma: Math.round(x.sigma * 10) / 10 })),
      artifacts: arts,
    });
    const root = clear($('#app'));
    const imgs = h('div', { class: 'keyimgs' });
    const tbl = h('table', { class: 'tbl small' },
      h('tr', null, ['Serie', 'Fase programada', 'Instante (s)', 'Fase lograda', 'Realce (UH)', 'kV · mA', 'Ruido σ (UH)', 'CTDIvol', 'DLP'].map((x) => h('th', null, x))),
      res.map((x) => h('tr', null,
        h('td', null, x.se.name), h('td', null, x.se.phase), h('td', null, x.tMid == null ? 'sin contraste' : fmt(x.tMid, 0)),
        h('td', null, x.phaseOk == null ? x.ph.label : mark(x.phaseOk, x.ph.label)),
        h('td', null, x.hu.length ? x.hu.map((u) => `${u.n} ${u.v}`).join(' · ') : '—'),
        h('td', null, `${x.se.kv} · ${Math.round(x.d.ma)}${x.se.maMode === 'auto' ? ' (AutomA)' : ''}`),
        h('td', null, x.target == null ? fmt(x.sigma, 1) : mark(x.sigma <= x.target * 1.3, `${fmt(x.sigma, 1)} (NI ${x.target})`)),
        h('td', null, fmt(x.d.ctdi, 2) + ' mGy'), h('td', null, Math.round(x.d.dlp) + ' mGy·cm'))));
    const contrast = inj ? h('div', { class: 'kvs' },
      [['Producto', prd.label], ['Volumen', `${inj.vol} ml (${fmt(inj.vol / P.peso, 2)} ml/kg)`], ['Yodo administrado', `${fmt(gI, 1)} g (${fmt(gI / P.peso, 2)} gI/kg)`],
        ['Flujo', `${fmt(inj.flow, 1)} ml/s${I && I.limited ? ` → limitado por presión a ${fmt(I.flow, 1)} ml/s` : ''}`], ['Vía', `${s.iv.sites.map((k) => ST.ivSites[k]).join(' + ')} · ${s.iv.gauge} (máx. ${gmax} ml/s)`],
        ['Suero de arrastre', `${inj.saline || 0} ml`], ['Sincronización', { fixed: 'Retardo fijo', smartprep: `SmartPrep (umbral ${inj.sp.threshold} UH)${A.trigger != null ? `, disparo a ${fmt(A.trigger, 1)} s` : ''}`, testbolus: 'Bolo de prueba' }[inj.method]]]
        .map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))) : h('p', null, 'Exploración sin contraste intravenoso.');
    const checks = [
      [!!A.dlpTotal && A.dlpTotal <= drl.dlp, `DLP total ${Math.round(A.dlpTotal || 0)} mGy·cm frente a un NRD orientativo de ${drl.dlp} mGy·cm${drl.adj ? ' (corregido por el tamaño del paciente)' : ''}.`],
      ...(inj ? [
        [inj.flow <= (gmax || 99) * 1.02, `Flujo programado ${fmt(inj.flow, 1)} ml/s con un catéter ${s.iv.gauge} (máximo ${gmax} ml/s).`],
        [!(I && I.limited), I && I.limited ? 'La presión superó el límite del inyector: el flujo real fue menor que el programado.' : 'Presión de inyección dentro del límite.'],
        [gI / P.fg < 1, `Cociente yodo (g) / FG = ${fmt(gI / P.fg, 2)} (orientativo: menor que 1 para reducir el riesgo renal).`],
        [inj.vol / P.peso <= 2.2, `Volumen ${fmt(inj.vol / P.peso, 2)} ml/kg (habitual 1–2 ml/kg según el estudio).`],
        [!!inj.warm, inj.warm ? 'Contraste atemperado a 37 °C (menor viscosidad y presión).' : 'El contraste no se atemperó a 37 °C.'],
        [A.extravasation == null, A.extravasation == null ? 'Sin extravasación.' : 'Hubo extravasación del contraste durante la inyección.'],
      ] : []),
      [!arts.length, arts.length ? 'Artefactos: ' + arts.map((k) => `${SIM.artifactTypes[k]} (corrección: ${SIM.artifactFix[k]})`).join(' · ') : 'Sin artefactos relevantes.'],
    ];
    root.append(h('div', { class: 'page' },
      h('div', { class: 'res-h' }, h('div', null, h('h1', null, 'Sala libre · informe de la exploración'), h('div', { class: 'muted' }, `Técnico: ${ST.userName()} · ${ST.dateTime(Date.now())} · ${pr.name || 'Sin protocolo'}`))),
      h('div', { class: 'cols2' },
        h('div', null,
          h('h3', null, 'Paciente'), h('p', null, `${P.sexo === 'F' ? 'Mujer' : 'Varón'}, ${P.edad} años, ${P.peso} kg, ${P.talla} cm (IMC ${fmt(bmiOf(P), 1)}), diámetro efectivo ${P.diam} mm, FG ${P.fg}.`),
          h('h3', null, 'Contraste'), contrast,
          h('h3', null, 'Dosis'), h('div', { class: 'kvs' }, [['CTDIvol máximo', fmt(A.ctdiMax || 0, 2) + ' mGy'], ['DLP total', `${fmt(A.dlpTotal || 0, 0)} mGy·cm`], ['Incluye topograma y monitorización', `${fmt((A.scoutDLP || 0) + (A.monDLP || 0), 1)} mGy·cm`], ['Dosis efectiva estimada', `${fmt(eff, 1)} mSv`], ['NRD orientativo', `${drl.dlp} mGy·cm`]].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v))))),
        h('div', null, h('h3', null, 'Indicadores'), h('ul', { class: 'checks' }, checks.map(([ok, t]) => h('li', null, mark(ok), t))))),
      h('h3', null, 'Series adquiridas'), res.length ? tbl : h('p', null, 'No se adquirió ninguna serie.'),
      h('p', { class: 'muted small' }, 'Realce: UH estimadas en el centro de cada estructura incluida en la serie, en el momento en que la mesa pasó por ella. Ruido: desviación típica esperada en agua con el filtro y el grosor de la serie.'),
      res.length ? h('h3', null, 'Imagen central de cada serie') : null, imgs,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => SIM.start(ST.libreCase(params()), 'libre') }, 'Nueva exploración con este paciente'), h('button', { class: 'btn', onclick: () => ST.go('libre') }, 'Cambiar el paciente'), h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir'), h('button', { class: 'btn', onclick: () => ST.go('inicio') }, 'Inicio'))));
    // imágenes clave (se calculan después de mostrar la página)
    A.series.forEach((r, i) => setTimeout(() => {
      if (!document.body.contains(imgs)) return;
      const stk = SIM.stack(run, r, r.se.thick), lv = stk[Math.floor(stk.length / 2)]; if (!lv) return;
      const hu = SIM.image(run, r.se, lv.id, lv.t, {}), head = SIM.regionOf(r.se) === 'head', cv = h('canvas', { width: 256, height: 256 });
      PH().draw(cv, hu, head ? 100 : 400, head ? 40 : 40);
      imgs.append(h('figure', null, cv, h('figcaption', null, `${r.se.name} · ${SIM.loc(run, lv.z)}`)));
    }, 60 + i * 40));
  };
})();
