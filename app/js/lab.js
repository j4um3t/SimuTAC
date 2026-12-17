/* SimuTAC · Laboratorio: prácticas cortas por conceptos (ventanas/UH, curvas de realce, cálculo de contraste, parámetros y dosis, artefactos) */
(function () {
  const ST = window.ST; const { h, clear } = ST; const PX = () => ST.physics, PH = () => ST.phantom;
  const LAB = (ST.lab = {});
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b, step = 1) => Math.round((a + Math.random() * (b - a)) / step) * step;
  const field = (l, i, hint) => h('label', { class: 'fld' }, h('span', null, l), i, hint ? h('small', { class: 'muted' }, hint) : null);
  const numIn = (w = 90) => h('input', { type: 'number', step: 'any', style: `width:${w}px` });
  const val = (i) => (i.value === '' ? null : parseFloat(String(i.value).replace(',', '.')));
  const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;
  const save = (lab, score, n, detail) => { ST.record('labs', { lab, score: Math.round(score * 10) / 10, n, detail }); ST.toast(`Resultado guardado: ${ST.fmt(score, 1)}/10`, score >= 5 ? 'ok' : 'warn'); };

  LAB.list = [
    { id: 'ventanas', t: 'Ventanas y unidades Hounsfield', d: 'Ajusta ancho y nivel de ventana, mide densidades y razona qué gris tendrá cada tejido.', u: 'U4' },
    { id: 'realce', t: 'Curvas de realce y fases', d: 'Modifica flujo, volumen, concentración, peso y función renal y observa la fase obtenida.', u: 'U2' },
    { id: 'calculo', t: 'Cálculo de la dosis de contraste', d: 'Volumen por peso, gramos de yodo, duración de la inyección y volumen programado.', u: 'U2' },
    { id: 'parametros', t: 'Parámetros técnicos y dosis', d: 'kV, mA, rotación, pitch, colimación, grosor e iterativa: efecto sobre dosis, ruido y tiempo.', u: 'U3' },
    { id: 'artefactos', t: 'Identificación de artefactos', d: 'Reconoce el artefacto y elige la medida correctora.', u: 'U4' },
  ];

  LAB.render = function (root, id) {
    const it = LAB.list.find((x) => x.id === id);
    if (!it) {
      root.append(h('div', { class: 'page' }, h('h1', null, 'Laboratorio'), h('p', { class: 'lead' }, 'Prácticas cortas para entender cada concepto antes de enfrentarte a los supuestos completos. Cada práctica genera ejercicios nuevos y guarda tu resultado.'),
        h('div', { class: 'cards' }, LAB.list.map((x) => h('a', { class: 'card', href: '#laboratorio/' + x.id }, h('h3', null, x.t), h('p', null, x.d), h('small', { class: 'tag' }, 'Libro: ' + x.u))))));
      return;
    }
    const body = h('div');
    root.append(h('div', { class: 'page' }, h('div', { class: 'row' }, h('a', { class: 'btn ghost', href: '#laboratorio' }, '⟵ Laboratorio'), h('h1', null, it.t)), h('p', { class: 'lead' }, it.d), body));
    LAB[id](body);
  };

  // ───────── 1. Ventanas y UH ─────────
  const HU_TISSUES = [['Aire', -1000], ['Pulmón', -850], ['Grasa', -100], ['Agua / LCR', 0], ['Sustancia blanca', 28], ['Sustancia gris', 40], ['Sangre no coagulada', 40], ['Hematoma agudo', 70], ['Hígado sin contraste', 60], ['Aorta en fase arterial', 350], ['Hueso cortical', 1000]];
  LAB.ventanas = function (root) {
    const scenes = { ab_liver: 'Abdomen · hígado', tx_heart: 'Tórax · corazón', hd_ganglia: 'Cráneo · ganglios basales', ab_kidneys_low: 'Abdomen · riñones', tx_base: 'Tórax · bases' };
    const st = { scene: 'ab_liver', ww: 400, wl: 40, t: 70 };
    const sim = PX().simulate({ weight: 70, gfr: 90 }, { conc: 350, vol: 100, flow: 3, saline: 40, site: 'mano_der', dilution: 1 });
    const cv = h('canvas', { width: 420, height: 420, class: 'viewer' }), info = h('div', { class: 'kvs' }), roiOut = h('div', { class: 'small' });
    let hu = null;
    const comp = () => { hu = PH().computeHU({ scene: st.scene, fov: PH().scenes[st.scene].fov, sim, t: st.t, kv: 120, sigma: 9, kernel: 'standard', seed: 3 }); };
    const paint = () => { PH().draw(cv, hu, st.ww, st.wl); clear(info).append(...[['Ancho (WW)', st.ww], ['Nivel (WL)', st.wl], ['Negro por debajo de', Math.round(st.wl - st.ww / 2) + ' UH'], ['Blanco por encima de', Math.round(st.wl + st.ww / 2) + ' UH']].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))); };
    const ww = h('input', { type: 'range', min: 1, max: 3000, value: st.ww }), wl = h('input', { type: 'range', min: -1000, max: 1000, value: st.wl });
    ww.oninput = () => { st.ww = +ww.value; paint(); }; wl.oninput = () => { st.wl = +wl.value; paint(); };
    cv.addEventListener('click', (e) => { const r = cv.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * PH().GRID, y = ((e.clientY - r.top) / r.height) * PH().GRID; const m = PH().roi(hu, x, y, 4 * PH().GRID / 256); const tg = PH().tagAt(hu, x, y); roiOut.textContent = `ROI: ${Math.round(m.mean)} UH (DE ${Math.round(m.sd)}) · estructura: ${tg.tissue}`; });
    const sel = h('select', null, Object.entries(scenes).map(([k, v]) => h('option', { value: k }, v))); sel.onchange = () => { st.scene = sel.value; comp(); paint(); };
    const presets = h('div', { class: 'wins' }, Object.values(PX().windows).map((w) => h('button', { class: 'btn small', onclick: () => { st.ww = w.ww; st.wl = w.wl; ww.value = w.ww; wl.value = w.wl; paint(); } }, `${w.label} (${w.ww}/${w.wl})`)));
    comp(); paint();
    // ejercicios
    const quiz = h('div');
    const gen = () => {
      const qs = [];
      for (let i = 0; i < 4; i++) { const [tn, tv] = pick(HU_TISSUES); const w = pick(Object.values(PX().windows)); const lo = w.wl - w.ww / 2, hi = w.wl + w.ww / 2; qs.push({ q: `Con la ventana «${w.label}» (WW ${w.ww} / WL ${w.wl}), ¿cómo se verá ${tn.toLowerCase()} (≈${tv} UH)?`, opts: ['Negro', 'Gris', 'Blanco'], a: tv <= lo ? 0 : tv >= hi ? 2 : 1, fb: `Rango visible: ${lo} a ${hi} UH. Por debajo, negro; por encima, blanco.` }); }
      for (let i = 0; i < 3; i++) { const [tn, tv] = pick(HU_TISSUES.slice(0, 9)); const opts = ST.shuffle([...new Set([tv, ...ST.shuffle(HU_TISSUES.map((x) => x[1]).filter((x) => x !== tv)).slice(0, 3)])]); qs.push({ q: `Densidad aproximada de: ${tn}`, opts: opts.map((x) => x + ' UH'), a: opts.indexOf(tv), fb: `${tn}: ≈${tv} UH.` }); }
      const regs = [['parénquima pulmonar', 'pulmon'], ['un hematoma subdural fino', 'subdural'], ['una fractura vertebral', 'hueso'], ['el parénquima cerebral', 'cerebro'], ['lesiones hepáticas hipodensas sutiles', 'higado']];
      for (let i = 0; i < 3; i++) { const [rn, rk] = pick(regs); const keys = ST.shuffle(Object.keys(PX().windows).filter((k) => k !== 'estandar')).filter((k) => k !== rk).slice(0, 3).concat(rk); const o = ST.shuffle(keys); qs.push({ q: `¿Qué ventana usarías para valorar ${rn}?`, opts: o.map((k) => `${PX().windows[k].label} (${PX().windows[k].ww}/${PX().windows[k].wl})`), a: o.indexOf(rk), fb: `Ventana de ${PX().windows[rk].label.toLowerCase()}.` }); }
      LAB.quizUI(quiz, qs, 'ventanas');
    };
    gen();
    root.append(h('div', { class: 'cols2' }, h('div', null, field('Corte', sel), cv, roiOut, h('div', { class: 'muted small' }, 'Haz clic en la imagen para medir con una ROI.')), h('div', null, field('Ancho de ventana (WW)', ww), field('Nivel de ventana (WL)', wl), info, h('h3', null, 'Ventanas predefinidas'), presets)),
      h('h2', null, 'Ejercicios'), quiz, h('button', { class: 'btn', onclick: gen }, 'Nuevos ejercicios'));
  };

  /** Cuestionario genérico de opción única con corrección y registro */
  LAB.quizUI = function (root, qs, labId) {
    clear(root); const ans = {};
    const list = h('ol', { class: 'quiz' }, qs.map((q, i) => h('li', null, h('div', { class: 'q' }, q.q), h('div', { class: 'opts' }, q.opts.map((o, j) => { const r = h('input', { type: 'radio', name: labId + '_' + i }); r.onchange = () => (ans[i] = j); return h('label', { class: 'opt' }, r, h('span', null, o)); })), h('div', { class: 'fb', id: `fb_${labId}_${i}` }))));
    const btn = h('button', { class: 'btn primary', onclick: () => {
      let ok = 0; qs.forEach((q, i) => { const g = ans[i] === q.a; if (g) ok++; const el = root.querySelector('#fb_' + labId + '_' + i); el.className = 'fb ' + (g ? 'ok' : 'bad'); el.textContent = (g ? '✔ ' : '✘ Correcta: ' + q.opts[q.a] + '. ') + q.fb; });
      btn.disabled = true; save(labId, (ok / qs.length) * 10, qs.length, `${ok}/${qs.length}`);
    } }, 'Corregir');
    root.append(list, btn);
  };

  // ───────── 2. Curvas de realce ─────────
  LAB.realce = function (root) {
    const st = { weight: 70, gfr: 90, conc: 350, vol: 90, flow: 3.5, saline: 40, t: 70, scene: 'ab_kidneys_low' };
    const plot = h('canvas', { width: 620, height: 300, class: 'plot' }), img = h('canvas', { width: 300, height: 300, class: 'viewer' }), out = h('div', { class: 'phase-out' });
    const curves = [['aorta', 'Aorta', '#ff5d5d'], ['pv', 'Vena porta', '#5da9ff'], ['liver', 'Hígado', '#c48a3a'], ['cortex', 'Corteza renal', '#3fd18a'], ['medulla', 'Médula renal', '#9be06a'], ['pelvisRenal', 'Pelvis renal (orina)', '#ffd23f']];
    let sim;
    const paint = () => {
      sim = PX().simulate({ weight: st.weight, gfr: st.gfr }, { conc: st.conc, vol: st.vol, flow: st.flow, saline: st.saline, site: 'mano_der', dilution: 1 });
      const ctx = plot.getContext('2d'), W = plot.width, H = plot.height, tmax = 300, hmax = 500; ctx.fillStyle = '#0a0f14'; ctx.fillRect(0, 0, W, H);
      ctx.font = '11px Segoe UI'; ctx.strokeStyle = '#22303c';
      for (let u = 0; u <= hmax; u += 100) { const y = H - 20 - (u / hmax) * (H - 30); ctx.beginPath(); ctx.moveTo(34, y); ctx.lineTo(W, y); ctx.stroke(); ctx.fillStyle = '#6b7c8c'; ctx.fillText(u, 4, y + 4); }
      for (let s = 0; s <= tmax; s += 30) { const x = 34 + (s / tmax) * (W - 40); ctx.fillStyle = '#6b7c8c'; ctx.fillText(s + ' s', x - 8, H - 4); }
      curves.forEach(([k, lab, col], i) => { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); for (let s = 0; s <= tmax; s += 1) { const v = Math.min(hmax, PX().at(sim.curves[k], s)); const x = 34 + (s / tmax) * (W - 40), y = H - 20 - (v / hmax) * (H - 30); s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); ctx.fillStyle = col; ctx.fillText('— ' + lab, W - 140, 14 + i * 14); });
      const x = 34 + (st.t / tmax) * (W - 40); ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H - 20); ctx.stroke(); ctx.setLineDash([]);
      const ph = PX().classifyPhase(sim, st.t);
      const dur = st.vol / st.flow;
      clear(out).append(h('div', { class: 'big' }, ph.label), h('div', { class: 'small muted' }, `Realce (sobre la basal) a ${st.t} s: aorta ${Math.round(PX().at(sim.curves.aorta, st.t))} UH · porta ${Math.round(PX().at(sim.curves.pv, st.t))} · hígado ${Math.round(PX().at(sim.curves.liver, st.t))} UH. Duración de la inyección: ${ST.fmt(dur, 1)} s · yodo ${ST.fmt((st.vol * st.conc) / 1000, 1)} g · flujo de yodo ${ST.fmt((st.flow * st.conc) / 1000, 2)} gI/s.`));
      PH().draw(img, PH().computeHU({ scene: st.scene, fov: PH().scenes[st.scene].fov, sim, t: st.t, kv: 120, sigma: 8, kernel: 'standard', seed: 5 }), 400, 40);
    };
    const ctrl = (k, l, min, max, step) => { const i = h('input', { type: 'range', min, max, step, value: st[k] }); const o = h('b', null, st[k]); i.oninput = () => { st[k] = +i.value; o.textContent = st[k]; paint(); }; return h('div', { class: 'fld' }, h('span', null, l, ' ', o), i); };
    const sceneSel = h('select', null, [['ab_kidneys_low', 'Riñones'], ['ab_liver', 'Hígado'], ['ab_pancreas', 'Páncreas'], ['tx_pa', 'Arterias pulmonares'], ['tx_heart', 'Corazón']].map(([k, v]) => h('option', { value: k }, v))); sceneSel.onchange = () => { st.scene = sceneSel.value; paint(); };
    // reto
    const goal = h('div', { class: 'alert' });
    let target;
    const newGoal = () => { target = pick([['arterial_precoz', 'Arterial precoz (angioTC)'], ['arterial_tardia', 'Arterial tardía (hepática / pancreática)'], ['portal', 'Portal'], ['nefrografica', 'Nefrográfica'], ['excretora', 'Excretora']]); goal.textContent = `Reto: elige el retardo (deslizador «Tiempo») para obtener la fase ${target[1]} con los parámetros actuales, y pulsa «Comprobar».`; };
    newGoal();
    const results = [];
    root.append(h('div', { class: 'cols2' }, h('div', null, plot, out), h('div', null, field('Corte de vista previa', sceneSel), img)),
      h('div', { class: 'grid3' }, ctrl('t', 'Tiempo desde el inicio de la inyección (s):', 0, 400, 1), ctrl('flow', 'Flujo (ml/s):', 1, 6, 0.5), ctrl('vol', 'Volumen (ml):', 30, 150, 5), ctrl('conc', 'Concentración (mgI/ml):', 240, 400, 10), ctrl('saline', 'Suero de arrastre (ml):', 0, 60, 5), ctrl('weight', 'Peso (kg):', 20, 150, 1), ctrl('gfr', 'FG (ml/min):', 10, 120, 5)),
      goal, h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { const ok = PX().classifyPhase(sim, st.t).id === target[0]; results.push(ok); ST.toast(ok ? '¡Correcto!' : 'No: a ese tiempo la fase es ' + PX().classifyPhase(sim, st.t).label.toLowerCase(), ok ? 'ok' : 'warn'); if (results.length >= 5) { save('realce', (results.filter(Boolean).length / results.length) * 10, results.length); results.length = 0; } newGoal(); } }, 'Comprobar'), h('span', { class: 'muted small' }, 'Cada 5 retos se guarda tu resultado.')));
    paint();
  };

  // ───────── 3. Cálculo de contraste ─────────
  LAB.calculo = function (root) {
    const box = h('div');
    const gen = () => {
      clear(box);
      const probs = Array.from({ length: 4 }, () => { const w = rnd(45, 110), mlkg = pick([1, 1.2, 1.5, 1.8, 2]), conc = pick([300, 320, 350, 370]), flow = pick([2, 2.5, 3, 3.5, 4, 5]), sal = pick([20, 30, 40, 50]); const vol = w * mlkg; return { w, mlkg, conc, flow, sal, vol, g: (vol * conc) / 1000, t: vol / flow, tot: vol + sal }; });
      const rows = probs.map((p, i) => { const ins = { vol: numIn(), g: numIn(), t: numIn(), tot: numIn() }; const fb = h('div', { class: 'fb' }); return { p, ins, fb, el: h('div', { class: 'pnl' }, h('div', { class: 'pnl-b' }, h('div', { class: 'q' }, `${i + 1}. Paciente de ${p.w} kg. Protocolo: ${p.mlkg} ml/kg de contraste de ${p.conc} mgI/ml a ${p.flow} ml/s, seguido de ${p.sal} ml de suero.`), h('div', { class: 'row wrap' }, field('Volumen de contraste (ml)', ins.vol), field('Yodo total (g)', ins.g), field('Duración inyección contraste (s)', ins.t), field('Volumen total programado (ml)', ins.tot)), fb)) }; });
      const btn = h('button', { class: 'btn primary', onclick: () => {
        let ok = 0, n = 0;
        for (const r of rows) { const p = r.p, c = [[val(r.ins.vol), p.vol, 1, 'Volumen = ' + p.mlkg + ' × ' + p.w + ' = ' + ST.fmt(p.vol, 1) + ' ml'], [val(r.ins.g), p.g, 0.3, 'Yodo = ' + ST.fmt(p.vol, 1) + ' ml × ' + p.conc + ' mg/ml = ' + ST.fmt(p.g, 1) + ' g'], [val(r.ins.t), p.t, 0.6, 'Duración = ' + ST.fmt(p.vol, 1) + ' / ' + p.flow + ' = ' + ST.fmt(p.t, 1) + ' s'], [val(r.ins.tot), p.tot, 1, 'Total = ' + ST.fmt(p.vol, 1) + ' + ' + p.sal + ' = ' + ST.fmt(p.tot, 1) + ' ml']];
          const g = c.map(([a, b, t]) => near(a, b, t)); ok += g.filter(Boolean).length; n += g.length; r.fb.className = 'fb ' + (g.every(Boolean) ? 'ok' : 'bad'); r.fb.innerHTML = c.map((x, k) => (g[k] ? '✔ ' : '✘ ') + x[3]).join('<br>'); }
        btn.disabled = true; save('calculo', (ok / n) * 10, n, `${ok}/${n}`);
      } }, 'Corregir');
      box.append(h('div', { class: 'alert' }, 'Método: volumen = dosis (ml/kg) × peso; yodo (g) = volumen × concentración / 1000; duración = volumen / flujo; volumen programado = contraste + suero.'), ...rows.map((r) => r.el), btn, h('button', { class: 'btn', onclick: gen }, 'Nuevos problemas'));
    };
    gen(); root.append(box);
  };

  // ───────── 4. Parámetros y dosis ─────────
  LAB.parametros = function (root) {
    const p = { kv: 120, ma: 250, rot: 0.5, pitch: 0.984, coll: '64x0.625', thick: 5, asir: 0, kernel: 'standard', len: 450, region: 'abdomen', diam: 300, type: 'helical' };
    const out = h('div', { class: 'kvs' }); let base = null; const goal = h('div', { class: 'alert' });
    const calc = () => { const pp = Object.assign({}, p, { _mas: p.ma * p.rot }); const d = PX().dose(pp, p.region, p.len); const reg = p.region === 'head' ? 'head' : 'body'; const sig = PX().noiseSigma(pp, { diam: p.diam }, reg, null, { kernel: p.kernel, thick: p.thick }); const t = PX().scanTime(pp, p.len); return { d, sig, t, sp: p.type === 'axial' ? null : PX().tableSpeed({ pitch: p.pitch, collimation: p.coll, rotation: p.rot }), mas: p.ma * p.rot }; };
    const paint = () => { const r = calc(); clear(out).append(...[['mAs por rotación', Math.round(r.mas)], ['mAs efectivo (mAs/pitch)', Math.round(r.mas / (p.type === 'axial' ? 1 : p.pitch))], ['CTDIvol', ST.fmt(r.d.ctdi, 2) + ' mGy'], ['DLP', Math.round(r.d.dlp) + ' mGy·cm'], ['Dosis efectiva', ST.fmt(r.d.eff, 1) + ' mSv'], ['Ruido (σ)', ST.fmt(r.sig, 1) + ' UH'], ['Tiempo', ST.fmt(r.t, 1) + ' s'], ['Velocidad de mesa', r.sp ? ST.fmt(r.sp, 1) + ' mm/s' : '—']].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))); };
    const sel = (k, opts, l, conv = (x) => x) => { const s = h('select', null, Object.entries(opts).map(([a, b]) => h('option', { value: a }, b))); s.value = p[k]; s.onchange = () => { p[k] = conv(s.value); paint(); }; return field(l, s); };
    const rng = (k, l, min, max, step) => { const i = h('input', { type: 'range', min, max, step, value: p[k] }); const o = h('b', null, p[k]); i.oninput = () => { p[k] = +i.value; o.textContent = p[k]; paint(); }; return h('div', { class: 'fld' }, h('span', null, l, ' ', o), i); };
    const reto = () => { base = calc(); goal.textContent = `Reto: reduce el CTDIvol al menos un 30 % (desde ${ST.fmt(base.d.ctdi, 1)} mGy) sin que el ruido supere ${ST.fmt(base.sig * 1.05, 1)} UH ni el tiempo los ${ST.fmt(Math.max(base.t, 8), 1)} s. Pista: piensa en kV, iterativa y grosor de reconstrucción.`; };
    reto();
    root.append(h('div', { class: 'cols2' }, h('div', { class: 'grid2' },
      sel('kv', { 80: '80 kV', 100: '100 kV', 120: '120 kV', 140: '140 kV' }, 'Tensión (kV)', Number), rng('ma', 'Intensidad (mA):', 50, 800, 10), sel('rot', Object.fromEntries(ST.rotations.map((r) => [r, r + ' s'])), 'Rotación', Number), sel('pitch', Object.fromEntries(ST.pitches.map((r) => [r, r + ':1'])), 'Pitch', Number),
      sel('coll', { '16x0.625': '16 × 0,625', '32x0.625': '32 × 0,625', '64x0.625': '64 × 0,625' }, 'Colimación'), sel('thick', { 0.625: '0,625 mm', 1.25: '1,25 mm', 2.5: '2,5 mm', 5: '5 mm' }, 'Grosor de reconstrucción', Number),
      sel('asir', Object.fromEntries([0, 20, 40, 60, 80].map((x) => [x, x + ' %'])), 'Iterativa (ASiR-V)', Number), sel('kernel', ST.kernels, 'Kernel'),
      rng('len', 'Longitud (mm):', 100, 1200, 10), rng('diam', 'Diámetro del paciente (mm):', 180, 450, 10), sel('region', { head: 'Cabeza', thorax: 'Tórax', abdomen: 'Abdomen' }, 'Región')),
      h('div', null, out, goal, h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { const r = calc(); const ok = r.d.ctdi <= base.d.ctdi * 0.7 && r.sig <= base.sig * 1.05 && r.t <= Math.max(base.t, 8); ST.toast(ok ? '¡Conseguido!' : 'Aún no: revisa CTDIvol, ruido y tiempo.', ok ? 'ok' : 'warn'); if (ok) save('parametros', 10, 1); } }, 'Comprobar reto'), h('button', { class: 'btn', onclick: reto }, 'Fijar los valores actuales como punto de partida')))));
    paint();
  };

  // ───────── 5. Artefactos ─────────
  LAB.artefactos = function (root) {
    const SIM = ST.sim; const box = h('div');
    const make = (type) => {
      const scene = { metal: 'pv_bladder', contraste: 'tx_apex', fotones: 'ab_liver', movimiento: 'ab_liver', anillos: 'hd_ganglia', truncamiento: 'ab_appendix', ruido: 'ab_kidneys_low', ninguno: 'ab_pancreas' }[type];
      const sc = PH().scenes[scene]; const A = { streakSources: [] }; const o = { scene, fov: sc.fov, kv: 120, sigma: 9, kernel: sc.region === 'head' ? 'soft' : 'standard', seed: rnd(1, 999), artifacts: A, variant: {} };
      if (type === 'metal') { o.variant = { hipProsthesis: true, extras: [{ scene, shapes: [PH().shape.E(-98, 10, 16, 18, 'metal')] }] }; A.streakSources.push({ x: -98, y: 10, strength: 160, range: 130, seed: 7 }); }
      if (type === 'contraste') A.streakSources.push({ x: 26, y: -30, strength: 150, range: 100, seed: 33 });
      if (type === 'fotones') { A.darkBand = [[-200, 8], [200, 8], 60]; A.photonStarvation = 24; o.variant = { armsDown: true }; }
      if (type === 'movimiento') A.motion = 3.5;
      if (type === 'anillos') A.ring = 45;
      if (type === 'truncamiento') { o.variant = { scale: 1.25 }; o.sfov = 360; o.fov = 400; }
      if (type === 'ruido') o.sigma = 42;
      return PH().computeHU(o);
    };
    const gen = () => {
      clear(box);
      const types = ST.shuffle(Object.keys(SIM.artifactTypes).filter((k) => k !== 'lateralidad')).slice(0, 5);
      const items = types.map((tp, i) => { const cv = h('canvas', { width: 260, height: 260, class: 'viewer' }); const hu = make(tp); const head = PH().scenes[{ anillos: 'hd_ganglia' }[tp] || 'ab_liver'].region === 'head'; PH().draw(cv, hu, head ? 100 : 400, head ? 40 : 40); const s1 = h('select', null, h('option', { value: '' }, '— Artefacto —'), Object.entries(SIM.artifactTypes).filter(([k]) => k !== 'lateralidad').map(([k, v]) => h('option', { value: k }, v))); const s2 = h('select', null, h('option', { value: '' }, '— Medida correctora —'), h('option', { value: 'nada' }, 'No requiere corrección'), Object.entries(SIM.artifactFix).filter(([k]) => k !== 'lateralidad').map(([k, v]) => h('option', { value: k }, v))); const fb = h('div', { class: 'fb' }); return { tp, s1, s2, fb, el: h('div', { class: 'pnl' }, h('div', { class: 'pnl-b' }, h('b', null, `Imagen ${i + 1}`), cv, s1, s2, fb)) }; });
      const btn = h('button', { class: 'btn primary', onclick: () => {
        let ok = 0; for (const it of items) { const a = it.s1.value === it.tp, b = it.tp === 'ninguno' ? it.s2.value === 'nada' : it.s2.value === it.tp; ok += (a ? 0.6 : 0) + (b ? 0.4 : 0); it.fb.className = 'fb ' + (a && b ? 'ok' : 'bad'); it.fb.textContent = `${SIM.artifactTypes[it.tp]}${it.tp !== 'ninguno' ? ' → ' + SIM.artifactFix[it.tp] : ''}`; }
        btn.disabled = true; save('artefactos', (ok / items.length) * 10, items.length);
      } }, 'Corregir');
      box.append(h('div', { class: 'cards' }, items.map((x) => x.el)), btn, h('button', { class: 'btn', onclick: gen }, 'Nuevas imágenes'));
    };
    gen(); root.append(box);
  };
})();
