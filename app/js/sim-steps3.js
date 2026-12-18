/* SimuTAC · Pasos 8–9: inyector / sincronización y adquisición en tiempo real */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim; const PX = () => ST.physics, PH = () => ST.phantom;

  const ARTERIAL = ['aortaT', 'aortaAbd', 'pa', 'carotid', 'iliacA', 'femoralA', 'lheart'];
  SIM.roiInfo = function (run) {
    const sp = run.s.inj && run.s.inj.sp; if (!sp || !sp.roi) return null;
    const v = SIM.variant(run); const hu = PH().computeHU({ scene: sp.scene, variant: v, fov: PH().scenes[sp.scene].fov, kv: 120, sigma: 0 });
    return PH().tagAt(hu, sp.roi.x, sp.roi.y);
  };
  SIM.monSeries = (run) => ({ type: 'axial', thick: 5, interval: 5, coll: '64x0.625', rot: 0.5, kv: 120, maMode: 'manual', ma: 40, asir: 40, kernel: 'standard', sfov: 'Large Body', dfov: 400, breath: 'none', pitch: 1 });

  // ───────────── 8. Inyector y sincronización ─────────────
  SIM.steps.contraste = {
    render(stage, run) {
      const s = run.s, c = run.case, pr = ST.protocols[s.protocolId] || {}, pc = pr.contrast || {};
      const hasIV = s.iv.sites.length > 0 && !s.iv.none;
      const contrastSeries = s.series.filter((x) => x.timing.type !== 'none');
      if (!s.inj) {
        const trig = s.series.find((x) => x.timing.type === 'trigger');
        const lvl = trig ? (SIM.scenesIn(run, trig.from, trig.to).find((x) => x.id === (pc.smartprep || {}).scene) || SIM.scenesIn(run, trig.from, trig.to)[0] || {}).id : null;
        s.inj = { iv: hasIV, product: pc.conc === 300 ? 'iohexol300' : 'iohexol350', mlkg: null, vol: null, iodine: null, time: null, flow: pc.flow || 3, saline: pc.saline == null ? 40 : pc.saline, dilution: pc.dilution || 100, pLimit: 300,
          warm: false, checked: false, loaded: false, purged: false, airCheck: false, armed: false, method: trig ? pc.method === 'testbolus' ? 'testbolus' : 'smartprep' : 'fixed',
          sp: { scene: lvl, roi: null, threshold: (pc.smartprep || {}).threshold || 150, monDelay: (pc.smartprep || {}).monDelay || 8, interval: (pc.smartprep || {}).interval || 1 } };
      }
      const inj = s.inj; inj.iv = hasIV;
      if (!hasIV) {
        SIM.put(stage, SIM.panel('Contraste intravenoso', h('p', null, 'No hay vía venosa canalizada: la exploración se realizará sin contraste IV.'), contrastSeries.length ? h('div', { class: 'alert warn' }, `Atención: tienes ${contrastSeries.length} serie(s) programadas con contraste.`) : null,
          s.oral !== 'none' ? h('p', null, 'Contraste oral administrado según la preparación.') : null));
        return;
      }
      const g = s.iv.gauge, gmax = (PX().catheters[g] || {}).max;
      const out = h('div', { class: 'injout' });
      const P = run.case.patient;
      const paintOut = () => {
        const pres = SIM.pressure(inj, g); const prd = ST.products[inj.product];
        SIM.put(clear(out), h('div', { class: 'kvs' },
          h('div', { class: 'kv' }, h('span', null, 'Peso registrado'), h('b', null, s.reg.peso + ' kg')),
          h('div', { class: 'kv' }, h('span', null, 'Catéter'), h('b', null, `${g || '—'} · máx ${gmax ? ST.fmt(gmax, 1) : '—'} ml/s`)),
          h('div', { class: 'kv' }, h('span', null, 'Presión estimada'), h('b', { class: pres.limited ? 'bad' : 'ok' }, Math.round(pres.psi) + ' psi')),
          h('div', { class: 'kv' }, h('span', null, 'Osmolaridad'), h('b', null, prd.osm))),
          inj.flow > gmax ? h('div', { class: 'alert bad small' }, `El flujo (${ST.fmt(inj.flow, 1)} ml/s) supera el máximo recomendado para un catéter ${g}: riesgo de extravasación.`) : null,
          pres.limited ? h('div', { class: 'alert warn small' }, `La presión superaría el límite (${inj.pLimit} psi): el inyector reducirá el flujo a ${ST.fmt(pres.flowEff, 1)} ml/s. ${inj.warm ? '' : 'Calentar el contraste a 37 °C reduce su viscosidad.'}`) : null);
      };
      const seqBtns = h('div', { class: 'injseq' });
      const paintSeq = () => {
        SIM.put(clear(seqBtns), 
          h('button', { class: 'btn' + (inj.loaded ? ' done' : ''), onclick: () => { inj.loaded = true; SIM.note(run, 'Jeringas cargadas (A: contraste · B: suero fisiológico).'); paintSeq(); } }, (inj.loaded ? '✔ ' : '') + 'Cargar jeringas'),
          h('button', { class: 'btn' + (inj.purged ? ' done' : ''), onclick: () => { if (!inj.loaded) return ST.toast('Primero carga las jeringas.', 'warn'); inj.purged = true; SIM.note(run, 'Sistema purgado (aire eliminado).'); paintSeq(); } }, (inj.purged ? '✔ ' : '') + 'Purgar el aire'),
          SIM.chk('Comprobación visual: sin burbujas en jeringas ni alargadera', inj.airCheck, (v) => (inj.airCheck = v)),
          h('button', { class: 'btn primary' + (inj.armed ? ' done' : ''), onclick: () => { if (!inj.loaded) return ST.toast('Carga las jeringas.', 'warn'); inj.armed = true; inj.armedSafe = inj.purged && inj.airCheck; SIM.note(run, 'Inyector armado.' + (inj.armedSafe ? '' : ' (sin purga / comprobación de aire completa)'), inj.armedSafe ? 'info' : 'bad'); paintSeq(); } }, inj.armed ? '✔ Armado' : 'Armar inyector'));
      };
      const n = (k, attrs) => SIM.num(inj[k], (v) => { inj[k] = v; paintOut(); }, attrs);
      // SmartPrep
      const sp = inj.sp; const spBox = h('div');
      const paintSP = () => {
        clear(spBox);
        if (inj.method === 'fixed') { spBox.append(h('p', { class: 'small muted' }, 'Cada serie se adquirirá con el retardo fijo programado en Scan Rx desde el inicio de la inyección: ' + contrastSeries.map((x) => `${x.name} ${x.timing.delay} s`).join(' · '))); return; }
        const trig = s.series.find((x) => x.timing.type === 'trigger') || contrastSeries[0];
        const lv = trig ? SIM.scenesIn(run, trig.from, trig.to) : [];
        const cv = h('canvas', { width: 300, height: 300, class: 'roiimg' });
        const draw = () => {
          if (!sp.scene) return; const se = SIM.monSeries(run);
          const hu = SIM.image(run, se, sp.scene, null); PH().draw(cv, hu, 400, 40);
          if (sp.roi) { const ctx = cv.getContext('2d'), k = cv.width / PH().GRID; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sp.roi.x * k, sp.roi.y * k, 4 * k * PH().GRID / 256, 0, 7); ctx.stroke(); ctx.fillStyle = '#ffd23f'; ctx.font = '12px Segoe UI'; ctx.fillText('ROI', sp.roi.x * k + 14, sp.roi.y * k); }
        };
        cv.addEventListener('click', (e) => { const r = cv.getBoundingClientRect(); sp.roi = { x: ((e.clientX - r.left) / r.width) * PH().GRID, y: ((e.clientY - r.top) / r.height) * PH().GRID }; draw(); });
        spBox.append(h('div', { class: 'cols2' }, h('div', null,
          SIM.field('Nivel de monitorización', SIM.sel(Object.fromEntries(lv.map((x) => [x.id, PH().scenes[x.id].label + ' · ' + SIM.loc(run, x.z)])), sp.scene, (v) => { sp.scene = v; sp.roi = null; draw(); })),
          inj.method === 'smartprep' ? [SIM.field('Umbral de disparo (UH)', SIM.num(sp.threshold, (v) => (sp.threshold = v), { min: 50, max: 400 })), SIM.field('Retardo de monitorización (s)', SIM.num(sp.monDelay, (v) => (sp.monDelay = v), { min: 0 })), SIM.field('Intervalo entre imágenes (s)', SIM.num(sp.interval, (v) => (sp.interval = v), { min: 0.5, max: 5 })),
            SIM.field('Retardo diagnóstico tras el disparo (s)', SIM.num(trig ? trig.timing.delay : 5, (v) => { if (trig) trig.timing.delay = v; }, { min: 0 }), 'Tiempo para la instrucción de apnea y el desplazamiento de la mesa.')]
            : h('p', { class: 'small' }, 'Bolo de prueba: se inyectarán 20 ml de contraste + 20 ml de suero al mismo flujo y se monitorizará la ROI para medir el tiempo al pico. Después programarás el retardo de la serie diagnóstica.')),
        h('div', null, h('div', { class: 'small muted' }, 'Haz clic sobre la imagen basal para colocar la ROI de monitorización.'), cv)));
        draw();
      };
      paintOut(); paintSeq(); paintSP();
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Programa el inyector de doble cabezal (A: contraste · B: suero). Calcula tú la dosis: el sistema comprobará tus cálculos.'),
        h('div', { class: 'cols2' },
          h('div', null,
            SIM.panel('Producto', SIM.field('Contraste', SIM.sel(Object.fromEntries(Object.entries(ST.products).map(([k, v]) => [k, v.label])), inj.product, (v) => { inj.product = v; paintOut(); })),
              SIM.chk('Comprobados producto, concentración, lote y caducidad; envase íntegro', inj.checked, (v) => (inj.checked = v)), SIM.chk('Contraste atemperado a 37 °C (calentador)', inj.warm, (v) => { inj.warm = v; paintOut(); })),
            SIM.panel('Cálculo de la dosis',
              h('div', { class: 'grid2 dense' },
                SIM.field('Dosis indicada (ml/kg)', n('mlkg', { min: 0, max: 4 })), SIM.field('Volumen de contraste (ml)', n('vol', { min: 0, max: 250 })),
                SIM.field('Yodo total (g)', n('iodine', { min: 0 })), SIM.field('Flujo (ml/s)', n('flow', { min: 0.5, max: 8 })),
                SIM.field('Duración de la inyección (s)', n('time', { min: 0 })), SIM.field('Suero de arrastre (ml)', n('saline', { min: 0, max: 100 })),
                SIM.field('Dilución del contraste (%)', n('dilution', { min: 10, max: 100 }), '100 % = sin diluir'), SIM.field('Límite de presión (psi)', SIM.sel({ 200: '200', 250: '250', 300: '300', 325: '325' }, inj.pLimit, (v) => { inj.pLimit = +v; paintOut(); })))),
            SIM.panel('Inyector', out, seqBtns)),
          SIM.panel('Sincronización del contraste', SIM.radio('meth', { fixed: 'Retardo fijo', smartprep: 'SmartPrep (bolus tracking)', testbolus: 'Bolo de prueba (test bolus)' }, inj.method, (v) => { inj.method = v; paintSP(); }), spBox)));
    },
    ready(run) {
      const inj = run.s.inj; if (!inj || !inj.iv) return null;
      if (!inj.vol) return 'Indica el volumen de contraste.';
      if (!inj.armed) return 'Arma el inyector antes de continuar.';
      if (inj.method !== 'fixed' && !inj.sp.roi) return 'Coloca la ROI de monitorización.';
      return null;
    },
    evaluate(run) {
      const c = run.case, s = run.s, inj = s.inj, ex = c.expect.contrast;
      if (!inj || !inj.iv) { if (c.needsIV) SIM.add(run, 'contraste', 'RA2', 'g', false, 'Administración de contraste IV', { fb: 'El estudio requería contraste IV.', ref: 'U2' }); return; }
      const prd = ST.products[inj.product], W = s.reg.peso || c.patient.peso;
      SIM.add(run, 'contraste', 'RA2', 'a', !prd.bad && (!ex.product || ex.product.includes(inj.product)), 'Elección del contraste', { fb: prd.bad ? 'Los contrastes iónicos de alta osmolaridad no se usan por vía IV: más reacciones adversas.' : ex.product && !ex.product.includes(inj.product) ? 'En este paciente conviene un contraste de baja osmolaridad / iso-osmolar a la menor dosis.' : 'Correcto: no iónico de baja osmolaridad.', ref: 'U2' });
      if (ex.conc) SIM.add(run, 'contraste', 'RA2', 'a', ST.inRange(prd.conc, ex.conc), 'Concentración de yodo', { fb: ST.inRange(prd.conc, ex.conc) ? 'Correcto.' : `Adecuado: ${ex.conc[0]}–${ex.conc[1]} mgI/ml.`, ref: 'U2' });
      SIM.add(run, 'contraste', 'RA2', 'd', (inj.checked ? 0.5 : 0) + (inj.warm ? 0.5 : 0), 'Comprobación del producto y temperatura', { fb: (inj.checked ? '' : 'Comprueba siempre producto, lote y caducidad. ') + (inj.warm ? '' : 'Atempera el contraste a 37 °C: baja la viscosidad y mejora la tolerancia.') || 'Correcto.', ref: 'U2' });
      let lo, hi;
      if (ex.mlkg) { lo = ex.mlkg[0] * W; hi = Math.min(ex.maxVol || 999, ex.mlkg[1] * W); if (ex.maxVol && lo > ex.maxVol) lo = ex.maxVol * 0.8; } else if (ex.vol) [lo, hi] = ex.vol;
      if (lo != null) SIM.add(run, 'contraste', 'RA2', 'f', inj.vol >= lo * 0.95 && inj.vol <= hi * 1.05, 'Volumen de contraste adecuado', { fb: `Has programado ${ST.fmt(inj.vol, 1)} ml. Rango adecuado para ${W} kg: ${Math.round(lo)}–${Math.round(hi)} ml${ex.mlkg ? ` (${ST.fmt(ex.mlkg[0], 1)}–${ST.fmt(ex.mlkg[1], 1)} ml/kg${ex.maxVol ? `, máx. ${ex.maxVol} ml` : ''})` : ''}.`, ref: 'U2' });
      const chk = (val, exp, tol) => val != null && Math.abs(val - exp) <= Math.max(tol, Math.abs(exp) * 0.03);
      const calc = [];
      if (inj.mlkg) calc.push(['Volumen = ml/kg × peso', chk(inj.vol, inj.mlkg * W, 2), `${ST.fmt(inj.mlkg, 2)} × ${W} = ${ST.fmt(inj.mlkg * W, 1)} ml`]);
      calc.push(['Yodo total = volumen × concentración', chk(inj.iodine, (inj.vol * prd.conc * (inj.dilution || 100) / 100) / 1000, 0.5), `${ST.fmt(inj.vol, 1)} ml × ${prd.conc} mg/ml${inj.dilution < 100 ? ` × ${inj.dilution} %` : ''} = ${ST.fmt((inj.vol * prd.conc * (inj.dilution || 100) / 100) / 1000, 1)} g`]);
      calc.push(['Duración = volumen / flujo', chk(inj.time, inj.vol / inj.flow, 1), `${ST.fmt(inj.vol, 1)} / ${ST.fmt(inj.flow, 1)} = ${ST.fmt(inj.vol / inj.flow, 1)} s`]);
      const cOk = calc.filter((x) => x[1]).length / calc.length;
      SIM.add(run, 'contraste', 'RA2', 'f', cOk, 'Cálculos de dosis', { fb: calc.map((x) => (x[1] ? '✔ ' : '✘ ') + x[0] + ': ' + x[2]).join(' · '), ref: 'U2' });
      const gmax = (PX().catheters[s.iv.gauge] || {}).max || 5;
      if (ex.flow) SIM.add(run, 'contraste', 'RA2', 'g', ST.inRange(inj.flow, ex.flow) && inj.flow <= gmax, 'Flujo de inyección', { fb: inj.flow > gmax ? `${ST.fmt(inj.flow, 1)} ml/s supera el máximo del catéter ${s.iv.gauge} (${gmax} ml/s).` : ST.inRange(inj.flow, ex.flow) ? 'Correcto.' : `Flujo adecuado: ${ex.flow[0]}–${ex.flow[1]} ml/s.`, ref: 'U2' });
      if (ex.saline) SIM.add(run, 'contraste', 'RA2', 'g', ST.inRange(inj.saline, ex.saline), 'Suero de arrastre', { fb: ST.inRange(inj.saline, ex.saline) ? 'Correcto: empuja el bolo, aprovecha el contraste de la alargadera y reduce artefactos en la vena.' : `Adecuado: ${ex.saline[0]}–${ex.saline[1]} ml de suero a continuación.`, ref: 'U2' });
      if (ex.dilution) SIM.add(run, 'contraste', 'RA2', 'f', ST.inRange(inj.dilution, ex.dilution), 'Dilución del contraste', { fb: ST.inRange(inj.dilution, ex.dilution) ? 'Correcto.' : `En la flebografía se diluye al ${ex.dilution[0]}–${ex.dilution[1]} % para evitar artefactos por contraste denso.`, ref: 'U2' });
      SIM.add(run, 'contraste', 'RA2', 'g', inj.purged && inj.airCheck ? 1 : 0, 'Purga y comprobación de aire antes de armar', { fb: inj.purged && inj.airCheck ? 'Correcto.' : 'Armar el inyector sin purgar ni comprobar el aire expone al paciente a una embolia gaseosa.', critical: !inj.purged, ref: 'U2' });
      // sincronización
      if (ex.method) SIM.add(run, 'contraste', 'RA2', 'g', ex.method.includes(inj.method), 'Método de sincronización', { fb: ex.method.includes(inj.method) ? 'Correcto.' : 'En los estudios angiográficos se individualiza el retardo con bolus tracking (SmartPrep) o bolo de prueba.', ref: 'U2' });
      if (inj.method !== 'fixed') {
        const info = SIM.roiInfo(run) || {}; const es = c.expect.series.find((x) => x.roiTag);
        let ok = ARTERIAL.includes(info.tissue) ? 1 : 0;
        if (es && ok) ok = info.tag === es.roiTag || info.tissue === es.roiTag ? 1 : 0.6;
        SIM.add(run, 'contraste', 'RA3', 'e', ok, 'Colocación de la ROI de monitorización', { fb: ok === 1 ? 'Correcto.' : ok ? 'La ROI está en un vaso arterial, pero no en el de referencia para este estudio.' : `La ROI está sobre ${(info.tissue || 'una zona sin vaso')}: no alcanzará el umbral. Debe ir en la luz del vaso de referencia.`, ref: 'U2' });
        if (inj.method === 'smartprep' && ex.threshold) SIM.add(run, 'contraste', 'RA2', 'g', ST.inRange(inj.sp.threshold, ex.threshold), 'Umbral de disparo', { fb: ST.inRange(inj.sp.threshold, ex.threshold) ? 'Correcto.' : `Umbral orientativo: ${ex.threshold[0]}–${ex.threshold[1]} UH.`, ref: 'U2' });
        const trig = s.series.find((x) => x.timing.type === 'trigger');
        if (inj.method === 'smartprep' && ex.diagDelay && trig) SIM.add(run, 'contraste', 'RA2', 'g', ST.inRange(trig.timing.delay, ex.diagDelay), 'Retardo diagnóstico tras el disparo', { fb: ST.inRange(trig.timing.delay, ex.diagDelay) ? 'Correcto.' : `Adecuado: ${ex.diagDelay[0]}–${ex.diagDelay[1]} s (tiempo mínimo para la apnea y el movimiento de la mesa).`, ref: 'U2' });
      }
    },
  };

  // ───────────── 9. Adquisición ─────────────
  SIM.steps.adquisicion = {
    render(stage, run) {
      const s = run.s, c = run.case, inj = s.inj && s.inj.iv ? s.inj : null;
      const A = (s.acq = { t: 0, injStart: null, running: false, speed: 1, series: [], mon: [], trigger: null, done: false, events: [], eventsDone: {}, extravasation: null, nMon: 0, curSeries: -1, msgs: [], tb: null });
      // planificación
      const plan = s.series.map((se, i) => ({ i, se, type: se.timing.type, start: null, end: null, levels: [], status: 'pend' }));
      const pre = []; let firstContrast = plan.findIndex((p) => p.type !== 'none');
      if (firstContrast < 0) firstContrast = plan.length;
      plan.forEach((p, i) => { if (i < firstContrast) pre.push(p); });
      // eventos
      const events = (c.events || []).map((e) => Object.assign({}, e));
      if (inj) {
        const gmax = (PX().catheters[s.iv.gauge] || {}).max || 5; const pres = SIM.pressure(inj, s.iv.gauge);
        const risk = inj.flow > gmax * 1.05 || (s.iv.sites.some((k) => /flexura/.test(k)) && s.pos.arms === 'arriba' && inj.flow >= 4) || (!s.iv.patency && !c.preIV) || pres.psi > inj.pLimit * 1.4;
        if (risk) events.push({ type: 'extravasation', at: 9 });
      }
      events.sort((a, b) => a.at - b.at);
      // UI
      const clock = h('div', { class: 'acq-clock' }, '—');
      const injBox = h('div', { class: 'acq-inj' });
      const prog = h('div', { class: 'acq-series' });
      const monCv = h('canvas', { width: 256, height: 256, class: 'roiimg' });
      const plot = h('canvas', { width: 360, height: 180, class: 'plot' });
      const msg = h('div', { class: 'talk acq-talk' });
      const ctrls = h('div', { class: 'row wrap' });
      const say = (t, who = 'sys') => { msg.append(h('div', { class: 'say ' + (who === 'pt' ? 'pt' : who === 'me' ? 'me' : 'sys') }, t)); msg.scrollTop = msg.scrollHeight; const av = /^Auto Voice: «(.+?)»/.exec(t); if (av) ST.sound.say(av[1].replace(/…/g, ', ')); };
      const sim = () => (A.injStart != null ? SIM.sim(run) : null);
      const tInj = () => (A.injStart == null ? null : A.t - A.injStart);
      const paintSeries = () => SIM.put(clear(prog), plan.map((p) => h('div', { class: 'acq-s ' + p.status }, h('b', null, `${p.i + 1}. ${p.se.name}`), h('span', null, p.status === 'done' ? `✔ ${p.start != null && A.injStart != null && p.start >= A.injStart ? ST.fmt(p.start - A.injStart, 1) + ' s' : 'sin contraste'}` : p.status === 'run' ? 'adquiriendo…' : p.status === 'wait' ? `programada ${p.sched != null ? ST.fmt(p.sched, 0) + ' s' : ''}` : p.type === 'none' ? 'pulsa Start Scan' : p.type === 'trigger' ? 'espera disparo' : `retardo ${p.se.timing.delay} s`))));
      const paintInj = () => {
        const t = tInj(); const i = SIM.injection(run);
        if (!inj) { SIM.put(clear(injBox), h('div', { class: 'muted' }, 'Sin contraste IV.')); return; }
        let cml = 0, sml = 0; if (t != null) { const dur = i.vol / i.flow; cml = Math.min(i.vol, Math.max(0, t) * i.flow); sml = Math.min(inj.saline, Math.max(0, t - dur) * i.flow); }
        SIM.put(clear(injBox), h('div', { class: 'kvs' },
          h('div', { class: 'kv' }, h('span', null, 'A · contraste'), h('b', null, `${Math.round(cml)} / ${inj.vol} ml`)), h('div', { class: 'kv' }, h('span', null, 'B · suero'), h('b', null, `${Math.round(sml)} / ${inj.saline} ml`)),
          h('div', { class: 'kv' }, h('span', null, 'Flujo'), h('b', null, ST.fmt(i.flow, 1) + ' ml/s')), h('div', { class: 'kv' }, h('span', null, 'Presión'), h('b', { class: i.limited ? 'bad' : '' }, (t != null && t < i.vol / i.flow + inj.saline / i.flow ? Math.round(Math.min(i.psi, inj.pLimit)) : 0) + ' psi'))));
      };
      const paintPlot = () => {
        const ctx = plot.getContext('2d'), W = plot.width, H = plot.height; ctx.fillStyle = '#0a0f14'; ctx.fillRect(0, 0, W, H);
        const tmax = Math.max(40, (A.mon.length ? A.mon[A.mon.length - 1].t : 0) + 5), hmax = 500;
        ctx.strokeStyle = '#22303c'; ctx.lineWidth = 1; for (let u = 0; u <= hmax; u += 100) { const y = H - 16 - (u / hmax) * (H - 26); ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(W, y); ctx.stroke(); ctx.fillStyle = '#6b7c8c'; ctx.font = '10px Segoe UI'; ctx.fillText(u, 2, y + 3); }
        if (inj && inj.method === 'smartprep') { const y = H - 16 - (inj.sp.threshold / hmax) * (H - 26); ctx.strokeStyle = '#ff6b6b'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ff6b6b'; ctx.fillText('umbral', W - 40, y - 3); }
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath();
        A.mon.forEach((m, k) => { const x = 30 + (m.t / tmax) * (W - 36), y = H - 16 - (Math.max(-50, m.hu) / hmax) * (H - 26); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
        ctx.stroke(); A.mon.forEach((m) => { const x = 30 + (m.t / tmax) * (W - 36), y = H - 16 - (Math.max(-50, m.hu) / hmax) * (H - 26); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 2, y - 2, 4, 4); });
        ctx.fillStyle = '#6b7c8c'; ctx.fillText('t (s)', W - 30, H - 3); ctx.fillText('UH en la ROI', 34, 12);
      };
      const roiHU = (t) => {
        const info = SIM.roiInfo(run); if (!info) return 0; const T = PH().tissues[info.tissue] || { hu: 0 };
        const sm = SIM.sim(run); const e = T.c && sm ? PX().at(sm.curves[T.c] || sm.curves.aorta, t) * (T.k || 1) : 0;
        return T.hu + e * PX().iodineKvFactor(120) + (Math.random() - 0.5) * 12;
      };
      const speedOf = (se) => (se.type === 'axial' ? (PX().detectorConfigs[se.coll] || 40) / (se.rot + 0.6) : PX().tableSpeed({ pitch: se.pitch, collimation: se.coll, rotation: se.rot }));
      const levelsFor = (p, t0) => {
        const se = p.se, sp = speedOf(se);
        return SIM.scenesIn(run, se.from, se.to).map((x) => ({ scene: x.id, z: x.z, t: t0 + Math.abs(x.z - se.from) / sp }));
      };
      const finishSeries = (p) => {
        p.status = 'done'; const tI = tInj();
        p.levels = levelsFor(p, p.start - (A.injStart == null ? A.t + 1e6 : A.injStart));
        if (A.injStart == null) p.levels.forEach((l) => (l.t = null));
        p.tt = { t0: A.injStart == null ? null : p.start - A.injStart, sp: speedOf(p.se) }; // tiempo de cada altura: t0 + |z − inicio| / velocidad de la mesa
        const sigStd = SIM.seriesSigma(run, p.se, 'standard', p.se.thick), head = SIM.regionOf(p.se) === 'head';
        const noisy = p.se.maMode === 'auto' ? sigStd > p.se.ni * 1.3 : sigStd > (head ? 6 : 22) * Math.sqrt(5 / p.se.thick);
        p.levels.forEach((l) => { l.flags = SIM.levelArt(run, p.se, l.scene, l.t).flags; if (noisy) l.flags.noise = true; });
        SIM.xray(false); ST.sound.xrayOff(); ST.sound.gantryOff(2500); ST.shift().lastScan = Date.now(); ST.save();
        if (p.se.breath === 'insp' || p.se.breath === 'esp') say('Auto Voice: «Ya puede respirar».');
        SIM.note(run, `Serie ${p.i + 1} (${p.se.name}) adquirida${tI != null && p.start >= A.injStart ? ` a ${ST.fmt(p.start - A.injStart, 1)} s del inicio de la inyección` : ''}.`);
        paintSeries();
      };
      const startSeries = (p) => {
        p.status = 'run'; p.start = A.t; const d = SIM.seriesDose(run, p.se); p.dur = d.t; p.end = A.t + d.t; SIM.xray(true); ST.sound.gantryOn(p.se.rot); ST.sound.xrayOn();
        if (p.se.breath === 'insp') say('Auto Voice: «Coja aire… no respire, no se mueva».'); else if (p.se.breath === 'esp') say('Auto Voice: «Suelte el aire… no respire».'); else if (p.se.breath === 'notrague') say('«No trague saliva ni se mueva».');
        paintSeries();
      };
      // eventos interactivos
      const handleEvent = async (ev) => {
        A.running = false; SIM.xray(false); ST.sound.xrayOff();
        const defs = {
          sensation: { title: 'El paciente habla por el intercomunicador', text: '«¡Noto muchísimo calor por todo el cuerpo y como si me estuviera orinando!»', multi: false, opts: [
            { t: 'Tranquilizarle: es una sensación normal y pasajera del contraste; seguimos', ok: true }, { t: 'Detener la inyección inmediatamente', ok: false }, { t: 'No contestar para que no se mueva', ok: false }], ra: 'RA1', ce: 'g' },
          reaction: { title: 'Reacción adversa', text: 'La paciente refiere picor intenso; aparecen habones en cuello y tórax y tiene tos seca. Constantes: TA 118/72, FC 98, SatO₂ 96 %.', multi: true, opts: [
            { t: 'Detener la inyección (si continúa) y entrar en la sala', ok: true }, { t: 'Avisar inmediatamente al radiólogo', ok: true }, { t: 'Mantener la vía venosa (no retirarla)', ok: true }, { t: 'Vigilar constantes y vía aérea; preparar oxígeno y carro de paradas', ok: true },
            { t: 'Registrar la reacción en la ficha y notificarla', ok: true }, { t: 'Retirar la vía para que no entre más contraste', ok: false }, { t: 'Administrar tú mismo adrenalina sin indicación médica', ok: false }, { t: 'Continuar la exploración sin decir nada', ok: false }], ra: 'RA2', ce: 'h' },
          extravasation: { title: 'Alarma del inyector', text: 'El inyector detecta un aumento brusco de presión. El paciente se queja de dolor y ves tumefacción en el punto de punción.', multi: true, opts: [
            { t: 'Detener la inyección inmediatamente', ok: true }, { t: 'Avisar al radiólogo', ok: true }, { t: 'Retirar el catéter, elevar el miembro y aplicar frío local', ok: true }, { t: 'Registrar el volumen extravasado y vigilar la zona (dolor, perfusión, ampollas)', ok: true },
            { t: 'Aumentar el flujo para terminar antes', ok: false }, { t: 'Masajear enérgicamente la zona', ok: false }, { t: 'Ignorarlo y terminar el estudio', ok: false }], ra: 'RA2', ce: 'e' },
        };
        const d = defs[ev.type]; const sel = new Set(); let single = null;
        const body = h('div', null, h('p', { class: 'lead' }, d.text), h('div', { class: 'opts' }, ST.shuffle(d.opts).map((o) => { const i = h('input', { type: d.multi ? 'checkbox' : 'radio', name: 'ev' }); i.addEventListener('change', () => { if (d.multi) i.checked ? sel.add(o) : sel.delete(o); else single = o; }); return h('label', { class: 'opt' }, i, h('span', null, o.t)); })));
        await ST.modal(d.title, body, [{ t: 'Actuar', v: true, cls: 'btn primary' }], { noEsc: true });
        let ok, fb;
        if (d.multi) { const good = d.opts.filter((o) => o.ok === sel.has(o)).length; ok = Math.max(0, (good - (d.opts.length - good)) / d.opts.length); fb = 'Actuación correcta: ' + d.opts.filter((o) => o.ok).map((o) => o.t.toLowerCase()).join('; ') + '.'; }
        else { ok = !!(single && single.ok); fb = ok ? 'Correcto: informar de las sensaciones normales reduce la ansiedad.' : 'Son sensaciones fisiológicas (calor, sabor metálico, ganas de orinar): se tranquiliza al paciente.'; }
        SIM.add(run, 'adquisicion', d.ra, d.ce, ok, d.title, { fb, ref: 'U2', critical: ev.type !== 'sensation' && ok < 0.4 });
        SIM.note(run, `${d.title}: ${d.text}`, ev.type === 'sensation' ? 'info' : 'bad');
        if (ev.type === 'extravasation' || ev.type === 'reaction') { const ti = tInj(); const i = SIM.injection(run); if (ti < i.vol / i.flow) { if (ev.type === 'extravasation' || sel.size) { A.extravasation = ti; run._simKey = null; SIM.note(run, `Inyección detenida a los ${ST.fmt(ti, 1)} s (${Math.round(ti * i.flow)} ml administrados).`, 'warn'); } } }
        A.running = true; loop();
      };
      // bucle temporal
      let timer = null;
      const loop = () => { clearTimeout(timer); if (!A.running) return; timer = setTimeout(step, 100); };
      const step = async () => {
        if (!$('#stage') || (run.stepList[run.step] || {}).id !== 'adquisicion' || !document.body.contains(clock)) return;
        A.t += 0.1 * A.speed; const t = tInj();
        clock.textContent = t == null ? 'Antes de la inyección' : `T + ${ST.fmt(t, 1)} s`;
        // series en curso
        const cur = plan.find((p) => p.status === 'run'); if (cur && A.t >= cur.end) finishSeries(cur);
        if (t != null) {
          // eventos
          const ev = events.find((e) => !A.eventsDone[e.type] && t >= e.at); if (ev) { A.eventsDone[ev.type] = true; paintInj(); return handleEvent(ev); }
          // monitorización SmartPrep / bolo de prueba
          if (inj && inj.method !== 'fixed' && A.trigger == null && t >= inj.sp.monDelay) {
            const last = A.mon.length ? A.mon[A.mon.length - 1].t : -1e9;
            if (t - last >= inj.sp.interval) {
              const hu = roiHU(t); A.mon.push({ t, hu }); A.nMon++; SIM.xray(true); ST.sound.gantryOn(0.5); ST.sound.pulse(); ST.sound.gantryOff(4000); setTimeout(() => SIM.xray(plan.some((p) => p.status === 'run')), 150);
              const im = SIM.image(run, SIM.monSeries(run), inj.sp.scene, t); PH().draw(monCv, im, 400, 40);
              const ctx = monCv.getContext('2d'), k = monCv.width / PH().GRID; ctx.strokeStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(inj.sp.roi.x * k, inj.sp.roi.y * k, 4 * k * PH().GRID / 256, 0, 7); ctx.stroke(); ctx.fillStyle = '#ffd23f'; ctx.fillText(Math.round(hu) + ' UH', inj.sp.roi.x * k + 12, inj.sp.roi.y * k);
              paintPlot();
              if (inj.method === 'smartprep' && hu >= inj.sp.threshold) doTrigger('auto');
              if (t > inj.sp.monDelay + 45 && !A.warned) { A.warned = true; say('La curva no alcanza el umbral. Revisa la ROI; puedes disparar manualmente.'); }
              if (t > inj.sp.monDelay + 75 && A.trigger == null) { doTrigger('tiempo'); A.lateTrigger = true; SIM.note(run, 'Monitorización prolongada sin alcanzar el umbral: disparo tardío. El bolo ya ha pasado.', 'bad'); }
            }
          }
          // series programadas
          if (!cur) {
            const nxt = plan.find((p) => p.status === 'pend' || p.status === 'wait');
            if (nxt) {
              if (nxt.type === 'none' && A.injStart != null) { nxt.late = true; startSeries(nxt); }
              else if (nxt.type === 'inj' || (nxt.type === 'trigger' && A.tbDelay != null)) { const due = nxt.type === 'trigger' ? A.tbDelay : nxt.se.timing.delay; const prevEnd = Math.max(...plan.filter((p) => p.status === 'done').map((p) => p.end - A.injStart), -1e9); nxt.sched = Math.max(due, prevEnd + 4); nxt.status = 'wait'; if (t >= nxt.sched) startSeries(nxt); }
              else if (nxt.type === 'trigger' && A.trigger != null) { const prevEnd = Math.max(...plan.filter((p) => p.status === 'done').map((p) => p.end - A.injStart), A.trigger); nxt.sched = Math.max(A.trigger + (nxt.se.timing.delay || 0), prevEnd + 4); nxt.status = 'wait'; if (t >= nxt.sched) startSeries(nxt); }
            } else if (!plan.some((p) => p.status === 'run')) { A.running = false; return endExam(); }
          }
        }
        paintInj();
        loop();
      };
      const doTrigger = (how) => {
        if (A.trigger != null) return; A.trigger = tInj(); SIM.note(run, `SmartPrep: disparo ${how === 'auto' ? 'automático' : how === 'tiempo' ? 'forzado por tiempo' : 'manual'} a ${ST.fmt(A.trigger, 1)} s (${Math.round(A.mon.length ? A.mon[A.mon.length - 1].hu : 0)} UH en la ROI).`);
        say(`Disparo ${how === 'auto' ? 'automático (umbral alcanzado)' : how === 'tiempo' ? 'forzado: la monitorización ha superado el tiempo máximo' : 'manual'}. Moviendo la mesa a la posición de inicio…`); ST.sound.tableMove(1.0);
      };
      const startInjection = async () => {
        if (A.injStart != null) return;
        A.injStart = A.t; A.running = true; ST.sound.injector(); say('Inyector en marcha. Temporizador iniciado.'); SIM.note(run, 'Inicio de la inyección.');
        if (inj && inj.method === 'testbolus') { await testBolus(); }
        loop(); paintCtrls();
      };
      const testBolus = async () => {
        A.running = false;
        const P = run.case.patient; const i = SIM.injection(run);
        const tb = PX().simulate({ weight: P.peso, gfr: P.fg || 80 }, Object.assign({}, i, { vol: 20, saline: 20 }));
        const info = SIM.roiInfo(run) || {}; const T = PH().tissues[info.tissue] || { hu: 0 };
        const pts = []; for (let t = 4; t <= 40; t += 2) pts.push({ t, hu: T.hu + (T.c ? PX().at(tb.curves[T.c] || tb.curves.aorta, t) * (T.k || 1) : 0) + (Math.random() - 0.5) * 8 });
        A.mon = pts; A.nMon += pts.length; paintPlot();
        let tpk = pts.reduce((a, b) => (b.hu > a.hu ? b : a), pts[0]).t;
        const inp = h('input', { type: 'number', value: '', style: 'width:90px' });
        await ST.modal('Bolo de prueba', h('div', null, h('p', null, 'Observa la curva de realce del bolo de prueba en la gráfica (UH en la ROI frente a tiempo).'), h('p', null, `Pico de realce a los ${tpk} s (${Math.round(Math.max(...pts.map((p) => p.hu)))} UH).`), SIM.field('Retardo de la serie diagnóstica (s desde el inicio de la inyección principal)', inp)), [{ t: 'Programar', v: true, cls: 'btn primary' }], { noEsc: true });
        A.tbDelay = parseFloat(inp.value) || tpk + 4; A.tb = { tpk, delay: A.tbDelay };
        SIM.note(run, `Bolo de prueba: pico a ${tpk} s; retardo programado ${A.tbDelay} s.`);
        A.mon = []; A.injStart = A.t; say('Inyección diagnóstica en marcha.'); A.running = true;
      };
      const endExam = () => {
        A.done = true; SIM.xray(false); ST.sound.xrayOff(); ST.sound.gantryOff(1200); clearTimeout(timer);
        A.series = plan.filter((p) => p.status === 'done').map((p) => ({ i: p.i, se: p.se, start: A.injStart == null || p.start < A.injStart ? null : p.start - A.injStart, levels: p.levels, tt: p.tt, late: p.late }));
        let dlp = 0, cmax = 0; for (const p of A.series) { const d = SIM.seriesDose(run, p.se); dlp += d.dlp; cmax = Math.max(cmax, d.ctdi); p.dose = d; }
        const mon = A.nMon * 0.68, scout = (Math.abs(s.scout.range[1] - s.scout.range[0]) / 10) * 0.05 * (s.scout.ma / 20) * s.scout.n;
        A.dlpTotal = dlp + mon + scout; A.ctdiMax = cmax; A.monDLP = mon; A.scoutDLP = scout;
        say('Exploración finalizada. Imágenes en reconstrucción.'); SIM.note(run, `Fin de la adquisición. DLP total ${Math.round(A.dlpTotal)} mGy·cm.`);
        paintCtrls(); SIM.scanButtons({});
      };
      const speedSel = SIM.sel({ 1: '×1 (tiempo real)', 2: '×2', 5: '×5', 10: '×10' }, 1, (v) => (A.speed = +v));
      const paintCtrls = () => {
        clear(ctrls);
        const preLeft = plan.find((p) => p.status === 'pend' && p.type === 'none' && A.injStart == null);
        if (A.done) { SIM.put(ctrls, h('div', { class: 'alert ok' }, 'Adquisición completada. Pulsa «Validar y continuar» para revisar las imágenes.')); return; }
        if (preLeft) { SIM.put(ctrls, h('span', null, `Serie ${preLeft.i + 1} (${preLeft.se.name}) sin contraste: `)); SIM.scanButtons({ start: () => { startSeries(preLeft); const tick = () => { A.t += 0.1; if (A.t >= preLeft.end) { finishSeries(preLeft); paintCtrls(); } else setTimeout(tick, 100); }; tick(); SIM.scanButtons({}); }, blink: 'start' }); return; }
        if (A.injStart == null) {
          if (!plan.some((p) => p.status === 'pend')) { endExam(); return; }
          if (!inj) { SIM.put(ctrls, h('button', { class: 'btn primary', onclick: () => { A.injStart = A.t; A.running = true; loop(); paintCtrls(); } }, 'Start Scan (series restantes)')); return; }
          SIM.put(ctrls, h('button', { class: 'btn primary big', onclick: startInjection }, inj.method === 'testbolus' ? '▶ Iniciar bolo de prueba' : '▶ Iniciar inyección y Start Scan'));
          return;
        }
        SIM.put(ctrls, h('span', null, 'Velocidad: '), speedSel,
          h('button', { class: 'btn', onclick: () => { const nx = plan.find((p) => p.status === 'wait'); if (nx && nx.sched != null) A.t = Math.max(A.t, A.injStart + nx.sched - 0.2); } }, '⏩ Avanzar a la siguiente serie'),
          inj && inj.method === 'smartprep' && A.trigger == null ? h('button', { class: 'btn warn', onclick: () => doTrigger('manual') }, 'Disparo manual') : null);
        SIM.scanButtons({ pause: () => { A.running = !A.running; if (A.running) loop(); }, stop: () => { if (confirm('¿Detener la exploración (rayos e inyector)?')) { A.running = false; endExam(); } } });
      };
      paintSeries(); paintInj(); paintPlot(); paintCtrls();
      if (inj && inj.method !== 'fixed') { const im = SIM.image(run, SIM.monSeries(run), inj.sp.scene, null); PH().draw(monCv, im, 400, 40); }
      SIM.put(stage, h('p', { class: 'lead howto' }, 'Adquiere las series. Las series con contraste se lanzan con el retardo programado o tras el disparo del SmartPrep. Atiende al paciente si te habla.'),
        h('div', { class: 'acqgrid' },
          h('div', null, SIM.panel('Tiempo', clock, ctrls), SIM.panel('Series', prog), SIM.panel('Inyector', injBox)),
          h('div', null, SIM.panel(inj && inj.method !== 'fixed' ? 'Monitorización (ROI)' : 'Monitorización', monCv, plot)),
          SIM.panel('Intercomunicador y mensajes', msg)));
      say(inj ? 'Paciente en posición. Recuerda: el paciente debe oír las instrucciones de apnea.' : 'Paciente en posición.');
    },
    ready(run) { return run.s.acq && run.s.acq.done ? null : 'Completa la adquisición.'; },
    evaluate(run) {
      const c = run.case, s = run.s, A = s.acq; const sim = SIM.sim(run);
      const used = new Set();
      c.expect.series.forEach((es) => {
        const labels = [es.phase].concat(es.alt || []);
        const k = A.series.findIndex((x, i) => !used.has(i) && labels.includes(x.se.phase)); if (k < 0) return; used.add(k);
        const r = A.series[k];
        const mid = r.levels.length ? r.levels[Math.floor(r.levels.length / 2)].t : r.start;
        if (es.time) { const ok = r.start != null && ST.inRange(mid, es.time); SIM.add(run, 'adquisicion', 'RA2', 'g', ok, `Momento de adquisición (${r.se.phase})`, { fb: r.start == null ? 'Se adquirió sin contraste.' : ok ? `Correcto (≈${Math.round(mid)} s).` : `Adquirida a ≈${Math.round(mid)} s; para la fase ${es.phase.toLowerCase()} lo adecuado es ${es.time[0]}–${es.time[1]} s.`, ref: 'U2' }); }
        if (es.paHU && sim && r.start != null) { const v = 40 + PX().at(sim.curves.pa, mid) * PX().iodineKvFactor(r.se.kv); SIM.add(run, 'adquisicion', 'RA4', 'g', v >= es.paHU ? 1 : v >= es.paHU * 0.7 ? 0.5 : 0, 'Opacificación de la arteria pulmonar', { fb: `≈${Math.round(v)} UH en el tronco pulmonar (objetivo ≥ ${es.paHU} UH).`, ref: 'U2' }); }
        if (labels.includes('Basal') && r.start != null) SIM.add(run, 'adquisicion', 'RA3', 'f', false, 'Serie basal adquirida tras el contraste', { fb: 'La serie basal se adquirió con contraste: ya no es basal.' });
      });
      if (A.tb) { const ok = A.tb.delay >= A.tb.tpk + 1 && A.tb.delay <= A.tb.tpk + 9; SIM.add(run, 'adquisicion', 'RA2', 'g', ok, 'Retardo calculado a partir del bolo de prueba', { fb: `Pico a ${A.tb.tpk} s; programaste ${A.tb.delay} s. Lo habitual: tiempo al pico + 3–6 s.`, ref: 'U2' }); }
    },
  };
})();
