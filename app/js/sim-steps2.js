/* SimuTAC · Pasos 5–7: posicionamiento, topograma y Scan Rx */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim; const PX = () => ST.physics;

  // ───────────── 5. Posicionamiento en la sala ─────────────
  SIM.drawRoom = function (cv, run) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, p = run.s.pos, c = run.case;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#0d141b'; ctx.fillRect(0, 0, W, H);
    const isoY = 120, gx = 470;
    const apHalf = c.patient.diam * 0.36 * (c.patient.child ? 0.8 : 1) / 6; // escala px
    const tableTop = isoY + apHalf - p.offset / 6; // si offset <0 la mesa está baja
    // gantry
    ctx.fillStyle = '#c9d3dc'; ctx.fillRect(gx - 34, 18, 68, 224); ctx.fillStyle = '#0d141b'; ctx.beginPath(); ctx.ellipse(gx, isoY, 18, 78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa7b3'; ctx.font = '11px Segoe UI'; ctx.fillText('GANTRY', gx - 22, 14);
    // mesa
    ctx.fillStyle = '#56636f'; ctx.fillRect(40, tableTop, 560, 9); ctx.fillRect(120, tableTop + 9, 60, H - tableTop - 9);
    if (p.acc.includes('extensor')) { ctx.fillStyle = '#7b8996'; ctx.fillRect(600, tableTop, 40, 7); }
    // paciente
    const headRight = p.orient !== 'pies';
    const L = c.patient.child ? 260 : 400, x0 = headRight ? 520 - L : 120, bodyH = apHalf * 2;
    ctx.save(); ctx.fillStyle = '#d9a982'; ctx.strokeStyle = '#8a5f45';
    const yTop = tableTop - bodyH;
    if (p.pos) {
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 + (headRight ? 0 : 60), yTop, L - 60, bodyH, 14) : ctx.rect(x0, yTop, L - 60, bodyH); ctx.fill();
      const hx = headRight ? x0 + L - 34 : x0 + 30; ctx.beginPath(); ctx.ellipse(hx, tableTop - bodyH * 0.55, 30, bodyH * 0.55, 0, 0, Math.PI * 2); ctx.fill();
      if (p.pos === 'prono') { ctx.fillStyle = '#b98a68'; ctx.fillRect(x0 + (headRight ? 40 : 100), yTop + 2, L - 160, 6); }
      // brazos
      ctx.strokeStyle = '#c99872'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath();
      const sh = headRight ? x0 + L - 90 : x0 + 90;
      if (p.arms === 'arriba') { ctx.moveTo(sh, yTop + 8); ctx.lineTo(headRight ? sh + 130 : sh - 130, yTop - 6); }
      else if (p.arms === 'torax') { ctx.moveTo(sh, yTop + 8); ctx.lineTo(headRight ? sh - 90 : sh + 90, yTop - 4); }
      else { ctx.moveTo(sh, yTop + bodyH * 0.4); ctx.lineTo(headRight ? sh - 150 : sh + 150, yTop + bodyH * 0.45); }
      ctx.stroke();
      // línea media coronal
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + 20, tableTop - bodyH / 2); ctx.lineTo(x0 + L - 10, tableTop - bodyH / 2); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    // láseres
    ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(gx - 34, isoY); ctx.lineTo(40, isoY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx - 60, 30); ctx.lineTo(gx - 60, H - 20); ctx.stroke();
    ctx.fillStyle = '#ff6b6b'; ctx.font = '11px Segoe UI'; ctx.fillText('Láser lateral (isocentro)', 44, isoY - 6); ctx.fillText('Láser axial', gx - 120, 40);
    ctx.fillStyle = '#ffe08a'; ctx.fillText('Plano medio coronal', 44, H - 10);
  };
  SIM.steps.posicion = {
    render(stage, run) {
      const c = run.case, s = run.s, p = s.pos;
      if (!p.landmark) p.landmark = null;
      const cv = h('canvas', { width: 660, height: 260, class: 'room' });
      const tableH = h('b');
      const repaint = () => { SIM.drawRoom(cv, run); tableH.textContent = `${Math.round(880 + p.offset)} mm`; SIM.setGantry(run, `Gantry 0.0° · Mesa H ${Math.round(880 + p.offset)} · ${p.landmarkSet ? 'Referencia fijada (0,0)' : 'Sin referencia'}`); };
      const slider = h('input', { type: 'range', min: -120, max: 120, step: 1, value: p.offset, class: 'vslider' });
      slider.addEventListener('input', () => { p.offset = +slider.value; repaint(); });
      const up = (d) => { p.offset = ST.clamp(p.offset + d, -120, 120); slider.value = p.offset; repaint(); };
      const accs = h('div', { class: 'acc' }, Object.entries(ST.accessories).map(([k, v]) => SIM.chk(v, p.acc.includes(k), (on) => { const a = new Set(p.acc); on ? a.add(k) : a.delete(k); p.acc = [...a]; repaint(); })));
      const regIcons = { HFS: 'Cabeza primero · Supino', FFS: 'Pies primero · Supino', HFP: 'Cabeza primero · Prono', FFP: 'Pies primero · Prono', HFDR: 'Cabeza primero · Decúbito lat. dcho.', HFDL: 'Cabeza primero · Decúbito lat. izdo.' };
      const regBox = h('div', { class: 'regicons' });
      const paintReg = () => { SIM.put(clear(regBox), ...Object.entries(regIcons).map(([k, v]) => h('button', { class: 'regi' + (p.reg === k ? ' sel' : ''), onclick: () => { p.reg = k; paintReg(); } }, h('b', null, k), h('small', null, v)))); };
      paintReg();
      const lm = SIM.sel(Object.assign({ '': '— Selecciona —' }, ST.landmarkOptions), p.landmark || '', (v) => (p.landmark = v || null));
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Coloca al paciente, céntralo con los láseres y registra en la consola la posición real. Una posición mal registrada invierte la lateralidad de las imágenes.'),
        h('div', { class: 'cols2 w60' },
          h('div', null, SIM.panel('Sala de exploración (vista lateral)', cv, h('div', { class: 'row' }, h('span', null, 'Altura de mesa: '), tableH, h('button', { class: 'btn small', onclick: () => up(-5) }, '▼ Bajar'), h('button', { class: 'btn small', onclick: () => up(5) }, '▲ Subir'), slider),
            h('small', { class: 'muted' }, 'Sube o baja la mesa hasta que el láser lateral coincida con el plano medio coronal del paciente (isocentro).')),
            SIM.panel('Registro en consola: posición del paciente', regBox)),
          h('div', null,
            SIM.panel('Posición', SIM.field('Decúbito', SIM.sel({ '': '—', supino: 'Supino', prono: 'Prono', lat_d: 'Lateral derecho', lat_i: 'Lateral izquierdo' }, p.pos || '', (v) => { p.pos = v || null; repaint(); })),
              SIM.field('Entrada en el gantry', SIM.sel({ '': '—', cabeza: 'Cabeza primero', pies: 'Pies primero' }, p.orient || '', (v) => { p.orient = v || null; repaint(); })),
              SIM.field('Brazos', SIM.sel({ '': '—', arriba: 'Elevados por encima de la cabeza', abajo: 'Junto al cuerpo', torax: 'Cruzados sobre el tórax', reposicionar: 'Junto al cuerpo para cráneo-cuello y elevados para el tronco' }, p.arms || '', (v) => { p.arms = v || null; repaint(); }))),
            SIM.panel('Accesorios, inmovilización y protección', accs),
            SIM.panel('Referencia (Landmark)', SIM.field('Referencia anatómica bajo el láser axial', lm), h('button', { class: 'btn', onclick: () => { if (!p.landmark) return ST.toast('Elige la referencia anatómica.', 'warn'); p.landmarkSet = true; SIM.note(run, 'Referencia fijada en: ' + ST.landmarkOptions[p.landmark] + '.'); repaint(); } }, 'Fijar referencia (posición 0)')),
            c.decisions.filter((d) => d.step === 'pos').map((d) => SIM.decisionWidget(run, d)))));
      repaint();
    },
    ready(run) { const p = run.s.pos; if (!p.pos || !p.orient || !p.arms) return 'Completa decúbito, entrada y brazos.'; if (!p.reg) return 'Registra la posición del paciente en la consola.'; if (!p.landmarkSet) return 'Fija la referencia (landmark) con el láser.'; return null; },
    evaluate(run) {
      const c = run.case, p = run.s.pos, e = c.position;
      SIM.add(run, 'posicion', 'RA3', 'b', p.pos === e.pos, 'Decúbito', { fb: p.pos === e.pos ? 'Correcto.' : `Lo adecuado es decúbito ${e.pos}.`, ref: 'U3' });
      SIM.add(run, 'posicion', 'RA3', 'b', e.orient.includes(p.orient), 'Entrada en el gantry (cabeza/pies primero)', { fb: e.orient.includes(p.orient) ? 'Correcto.' : `Adecuado: ${e.orient.map((o) => o + ' primero').join(' o ')}.`, ref: 'U3' });
      const armTxt = { arriba: 'elevados por encima de la cabeza', abajo: 'junto al cuerpo', torax: 'sobre el tórax', reposicionar: 'junto al cuerpo para cráneo-cuello y elevados para el tronco' };
      SIM.add(run, 'posicion', 'RA3', 'b', p.arms === e.arms, 'Posición de los brazos', { fb: p.arms === e.arms ? 'Correcto.' : `Lo adecuado: brazos ${armTxt[e.arms]}. ${e.arms === 'arriba' ? 'En tórax y abdomen los brazos dentro del campo producen endurecimiento del haz y más ruido.' : e.arms === 'abajo' ? 'En cabeza y cuello los brazos van junto al cuerpo (y los hombros lo más bajos posible).' : ''}`, ref: 'U3' });
      const missA = e.acc.filter((a) => !p.acc.includes(a));
      SIM.add(run, 'posicion', 'RA3', 'c', e.acc.length ? (e.acc.length - missA.length) / e.acc.length : 1, 'Accesorios, comodidad e inmovilización', { fb: missA.length ? 'Faltó: ' + missA.map((a) => ST.accessories[a]).join(', ') + '.' : 'Correcto.', ref: 'U3' });
      const off = Math.abs(p.offset);
      SIM.add(run, 'posicion', 'RA3', 'd', off <= 15 ? 1 : off <= 30 ? 0.5 : 0, 'Centrado en el isocentro (altura de mesa)', { fb: off <= 15 ? 'Correcto.' : `El paciente queda ${Math.round(off)} mm ${p.offset < 0 ? 'por debajo' : 'por encima'} del isocentro: aumenta el ruido periférico, el filtro de forma no actúa bien y el mA automático se calcula mal.`, ref: 'U3' });
      SIM.add(run, 'posicion', 'RA3', 'd', e.landmark.includes(p.landmark) ? 1 : 0.6, 'Referencia anatómica (landmark)', { fb: e.landmark.includes(p.landmark) ? 'Correcto.' : 'Válido, aunque lo habitual es: ' + e.landmark.map((k) => ST.landmarkOptions[k]).join(' / ') + '.', ref: 'U3' });
      const realCode = SIM.posCode(p.orient, p.pos);
      SIM.add(run, 'posicion', 'RA3', 'f', p.reg === realCode, 'Registro de la orientación en la consola', { fb: p.reg === realCode ? 'Correcto.' : `Registrado ${p.reg} pero el paciente está en ${realCode}: las imágenes tendrán la lateralidad invertida (derecha/izquierda).`, critical: p.reg !== realCode, ref: 'U3' });
      SIM.evalDecisions(run, 'pos');
    },
  };

  // ───────────── 6. Topograma ─────────────
  SIM.drawSilhouette = function (cv, run, zf, zt, range) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, sc = H / (zt - zf), hs = SIM.hs(run), ws = run.case.patient.child ? 0.62 : 1;
    const Y = (z) => (z * hs - zf) * sc, X = (x) => W / 2 + x * sc * ws;
    ctx.fillStyle = '#0c1218'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2a3947';
    ctx.beginPath(); ctx.ellipse(X(0), Y(105), 78 * sc * ws, 110 * sc * hs, 0, 0, 7); ctx.fill();
    ctx.fillRect(X(-48), Y(190), 96 * sc * ws, 80 * sc * hs);
    ctx.beginPath(); ctx.moveTo(X(-60), Y(250)); ctx.quadraticCurveTo(X(-200), Y(270), X(-170), Y(420)); ctx.lineTo(X(-170), Y(900)); ctx.lineTo(X(170), Y(900)); ctx.lineTo(X(170), Y(420)); ctx.quadraticCurveTo(X(200), Y(270), X(60), Y(250)); ctx.fill();
    ctx.fillRect(X(-145), Y(880), 130 * sc * ws, 880 * sc * hs); ctx.fillRect(X(15), Y(880), 130 * sc * ws, 880 * sc * hs);
    if (range) { const [a, b] = range; ctx.fillStyle = 'rgba(63,160,255,0.18)'; ctx.fillRect(0, (Math.min(a, b) - zf) * sc, W, Math.abs(b - a) * sc); ctx.strokeStyle = '#3fa0ff'; ctx.lineWidth = 2; ctx.strokeRect(1, (Math.min(a, b) - zf) * sc, W - 2, Math.abs(b - a) * sc); }
    const lz = SIM.lmZ(run); ctx.strokeStyle = '#ff3b3b'; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(0, (lz - zf) * sc); ctx.lineTo(W, (lz - zf) * sc); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ff7b7b'; ctx.font = '11px Segoe UI'; ctx.fillText('Referencia 0', 4, (lz - zf) * sc - 4);
  };
  SIM.steps.scout = {
    render(stage, run) {
      const s = run.s, sc = s.scout, hsMax = 1800 * SIM.hs(run);
      if (sc.from == null) { sc.from = s.scoutDefault[0]; sc.to = s.scoutDefault[1]; }
      const lz = SIM.lmZ(run);
      const pre = h('canvas', { width: 220, height: 520, class: 'silh' });
      const img = h('canvas', { width: 300, height: 520, class: 'topo' });
      const info = h('div', { class: 'small muted' });
      const paint = () => { SIM.drawSilhouette(pre, run, -40, hsMax, [sc.from, sc.to]); info.textContent = `Longitud: ${Math.round(Math.abs(sc.to - sc.from))} mm · Inicio ${SIM.loc(run, sc.from)} · Fin ${SIM.loc(run, sc.to)}`; };
      const posIn = (key) => {
        const val = sc[key] - lz; const side = SIM.sel({ S: 'S (superior)', I: 'I (inferior)' }, val < 0 ? 'S' : 'I', (v) => { const mm = Math.abs(sc[key] - lz); sc[key] = lz + (v === 'S' ? -mm : mm); paint(); });
        const n = SIM.num(Math.round(Math.abs(val)), (v) => { if (v == null) return; sc[key] = lz + (side.value === 'S' ? -v : v); paint(); }, { style: 'width:80px', min: 0 });
        return h('div', { class: 'row' }, side, n, h('span', null, 'mm'));
      };
      const doScout = async () => {
        SIM.scanButtons({}); SIM.setGantry(run, 'Moviendo la mesa a la posición de inicio…'); ST.sound.tableMove(0.7);
        await new Promise((r) => setTimeout(r, 700));
        SIM.scanButtons({ start: go, blink: 'start' }); SIM.setGantry(run, 'Preparado · pulsa Start Scan');
      };
      const go = async () => {
        SIM.scanButtons({}); SIM.xray(true); ST.sound.xrayOn(); ST.sound.tableStart();
        const ctx = img.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, img.width, img.height);
        const zf = Math.min(sc.from, sc.to), zt = Math.max(sc.from, sc.to);
        const lateral = sc.plane === '90', headR = zt < 270 * SIM.hs(run), needW = lateral ? (headR ? 240 : 320) : headR ? 210 : 420;
        const tmp = h('canvas', { width: Math.max(300, Math.min(520, Math.round((needW * 520) / (zt - zf)))), height: 520 }); // píxeles cuadrados: ancho según la anatomía
        img.width = tmp.width; ctx.fillRect(0, 0, img.width, img.height);
        const ok = await ST.phantom.topogram(tmp, { zFrom: zf, zTo: zt, hs: SIM.hs(run), variant: SIM.variant(run), lateral, kv: sc.kv, noise: sc.ma < 15 ? 30 : 14, seed: run.seed + sc.n,
          onProgress: () => ctx.drawImage(tmp, 0, 0), isCancelled: () => !document.body.contains(img) }).catch((e) => { console.error(e); return null; });
        if (ok === null) ST.phantom.drawTopogram(tmp, { zFrom: zf, zTo: zt, armsUp: run.s.pos.arms === 'arriba' || run.s.pos.arms === 'reposicionar', height: run.case.patient.talla, ws: run.case.patient.child ? 0.62 : run.case.variant.obese ? 1.25 : 1, hipProsthesis: run.case.variant.hipProsthesis, necklace: run.case.metalItems.some((m) => /cadena|medalla/i.test(m.label) && !s.metalRemoved.includes(m.id)), noise: sc.ma < 15 ? 30 : 14 }); // reserva: dibujo esquemático
        if (ok === false) { SIM.xray(false); ST.sound.xrayOff(); ST.sound.tableStop(); return; }
        ctx.drawImage(tmp, 0, 0);
        SIM.xray(false); ST.sound.xrayOff(); ST.sound.tableStop(); sc.done = true; sc.n++; sc.range = [zf, zt]; sc.img = tmp;
        ST.shift().lastScan = Date.now(); ST.save();
        SIM.note(run, `Topograma ${sc.n} adquirido (${sc.plane === '90' ? 'lateral' : sc.plane === '0+90' ? 'AP + lateral' : sc.plane === '0' ? 'AP' : 'PA'}, ${sc.kv} kV, ${sc.ma} mA, ${Math.round(zt - zf)} mm).`);
        btn.textContent = 'Repetir topograma'; SIM.setGantry(run, 'Topograma completado');
      };
      const btn = h('button', { class: 'btn primary', onclick: () => doScout() }, sc.done ? 'Repetir topograma' : 'Confirmar y preparar');
      if (sc.done && sc.img) { img.width = sc.img.width; img.getContext('2d').drawImage(sc.img, 0, 0); }
      paint();
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Programa el topograma (scout): plano, técnica y extensión. Debe abarcar toda la anatomía que vas a explorar, sin excederse.'),
        h('div', { class: 'cols3' },
          SIM.panel('Parámetros del topograma',
            SIM.field('Plano (posición del tubo)', SIM.sel({ '0': '0° · AP (tubo arriba)', '180': '180° · PA (tubo abajo)', '90': '90° · Lateral', '0+90': 'AP + lateral' }, sc.plane, (v) => (sc.plane = v))),
            SIM.field('kV', SIM.sel({ 80: '80', 100: '100', 120: '120', 140: '140' }, sc.kv, (v) => (sc.kv = +v))),
            SIM.field('mA', SIM.num(sc.ma, (v) => (sc.ma = v), { min: 10, max: 100 })),
            SIM.field('Inicio', posIn('from')), SIM.field('Fin', posIn('to')), info, h('div', { class: 'row' }, btn)),
          SIM.panel('Paciente (proyección del visor luminoso)', pre),
          SIM.panel('Topograma', img)));
      SIM.setGantry(run, 'Gantry 0.0° · Mesa en referencia 0');
    },
    ready(run) { return run.s.scout.done ? null : 'Adquiere el topograma (Confirmar → Start Scan).'; },
    evaluate(run) {
      const c = run.case, sc = run.s.scout, ex = c.expect;
      const need = ex.series.filter((x) => !x.optional).map((x) => [SIM.z(run, x.range[0], x.range[1]), SIM.z(run, x.range[2], x.range[3])]);
      const lo = Math.min(...need.flat()), hi = Math.max(...need.flat());
      const [a, b] = sc.range; const cover = a <= lo + 5 && b >= hi - 5; const excess = Math.max(0, lo - a) + Math.max(0, b - hi);
      SIM.add(run, 'scout', 'RA3', 'e', cover ? (excess > 250 ? 0.6 : 1) : 0.3, 'Extensión del topograma', { fb: cover ? (excess > 250 ? `Cubre la anatomía, pero sobran ${Math.round(excess)} mm de topograma.` : 'Correcto.') : 'El topograma no abarca toda la anatomía a explorar: no podrás planificar las series correctamente.', ref: 'U3' });
      const head = ST.protocols[run.s.protocolId].region === 'head';
      const pOk = head ? sc.plane === '90' || sc.plane === '0+90' : sc.plane !== '90';
      SIM.add(run, 'scout', 'RA3', 'e', pOk ? 1 : 0.5, 'Plano del topograma', { fb: pOk ? (sc.plane === '0' && !head ? 'Válido; la proyección PA (180°) reduce la dosis en mama y cristalino.' : 'Correcto.') : head ? 'En cráneo se usa el topograma lateral para planificar la angulación (línea OM).' : 'En tronco se usa el AP/PA (permite estimar el tamaño para el mA automático).', ref: 'U3' });
      if (sc.n > 1) SIM.add(run, 'scout', 'RA1', 'j', 0.5, 'Repetición del topograma', { fb: `Has repetido el topograma ${sc.n - 1} vez/veces: cada repetición añade dosis.`, ref: 'U3' });
    },
  };

  // ───────────── 7. Scan Rx ─────────────
  const COLS = { '16x0.625': '16 × 0,625 (10 mm)', '32x0.625': '32 × 0,625 (20 mm)', '64x0.625': '64 × 0,625 (40 mm)' };
  const COLORS = ['#3fa0ff', '#f2a93b', '#4cc38a', '#e06cff', '#ff6b6b', '#5fd3e6'];
  SIM.steps.scanrx = {
    render(stage, run) {
      const s = run.s; let sel = 0;
      const topo = h('canvas', { width: Math.round(((s.scout.img ? s.scout.img.width : 300) * 560) / 520), height: 560, class: 'topo rx' });
      const [zf, zt] = s.scout.range; const scl = topo.height / (zt - zf);
      const yz = (z) => (z - zf) * scl, zy = (y) => zf + y / scl;
      const table = h('div', { class: 'rxtable' }), editor = h('div', { class: 'rxedit' }), totals = h('div', { class: 'rxtot' });
      const paintTopo = () => {
        const ctx = topo.getContext('2d'); ctx.drawImage(s.scout.img, 0, 0, topo.width, topo.height);
        s.series.forEach((se, i) => {
          const y1 = yz(se.from), y2 = yz(se.to), col = COLORS[i % COLORS.length];
          ctx.fillStyle = col + (i === sel ? '33' : '14'); ctx.fillRect(18 + i * 3, Math.min(y1, y2), topo.width - 36 - i * 6, Math.abs(y2 - y1));
          ctx.strokeStyle = col; ctx.lineWidth = i === sel ? 2 : 1; ctx.strokeRect(18 + i * 3, Math.min(y1, y2), topo.width - 36 - i * 6, Math.abs(y2 - y1));
          ctx.fillStyle = col; ctx.font = '11px Segoe UI';
          ctx.fillText(`${i + 1} ▸ ${SIM.loc(run, se.from)}`, 22 + i * 3, y1 + (se.from < se.to ? 12 : -4));
          ctx.fillText(`${SIM.loc(run, se.to)}`, topo.width - 70 - i * 3, y2 + (se.from < se.to ? -4 : 12));
          // flecha de dirección
          const xm = topo.width - 28 - i * 6, dir = se.to > se.from ? 1 : -1, ym = (y1 + y2) / 2;
          ctx.beginPath(); ctx.moveTo(xm, ym - 10 * dir); ctx.lineTo(xm, ym + 10 * dir); ctx.lineTo(xm - 4, ym + 5 * dir); ctx.moveTo(xm, ym + 10 * dir); ctx.lineTo(xm + 4, ym + 5 * dir); ctx.stroke();
        });
      };
      let drag = null;
      topo.addEventListener('mousedown', (e) => {
        const r = topo.getBoundingClientRect(), y = ((e.clientY - r.top) * topo.height) / r.height, se = s.series[sel]; if (!se) return;
        const y1 = yz(se.from), y2 = yz(se.to);
        if (Math.abs(y - y1) < 8) drag = { k: 'from' }; else if (Math.abs(y - y2) < 8) drag = { k: 'to' }; else if (y > Math.min(y1, y2) && y < Math.max(y1, y2)) drag = { k: 'move', y0: y, f: se.from, t: se.to };
      });
      window.addEventListener('mousemove', SIM._rxMove = (e) => {
        if (!drag) return; const r = topo.getBoundingClientRect(), y = ST.clamp(((e.clientY - r.top) * topo.height) / r.height, 0, topo.height), se = s.series[sel];
        if (drag.k === 'move') { const d = (y - drag.y0) / scl; se.from = drag.f + d; se.to = drag.t + d; } else se[drag.k] = zy(y);
        paintTopo(); paintTable(); paintTotals();
      });
      window.addEventListener('mouseup', () => { if (drag) { drag = null; paintEditor(); } });
      const paintTable = () => {
        SIM.put(clear(table), h('table', { class: 'tbl rx' }, h('tr', null, ['#', 'Serie / fase', 'Tipo', 'Inicio', 'Fin', 'mm', 'kV', 'mA', 'Sinc.', 'CTDIvol', 'DLP'].map((x) => h('th', null, x))),
          s.series.map((se, i) => { const d = SIM.seriesDose(run, se); return h('tr', { class: i === sel ? 'sel' : '', onclick: () => { sel = i; paintAll(); } }, h('td', null, h('i', { class: 'dot', style: { background: COLORS[i % COLORS.length] } }), i + 1), h('td', null, `${se.name} · ${se.phase}`), h('td', null, se.type === 'axial' ? 'Axial' : 'Helic.'), h('td', null, SIM.loc(run, se.from)), h('td', null, SIM.loc(run, se.to)), h('td', null, se.thick), h('td', null, se.kv), h('td', null, se.maMode === 'auto' ? `Auto (${Math.round(d.ma)})` : se.ma), h('td', null, se.timing.type === 'none' ? 'Sin CIV' : se.timing.type === 'trigger' ? `Disparo +${se.timing.delay} s` : `${se.timing.delay} s`), h('td', null, ST.fmt(d.ctdi, 1)), h('td', null, Math.round(d.dlp))); })),
          h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { const cp = JSON.parse(JSON.stringify(s.series[sel] || s.series[0])); cp.name = cp.name + ' (copia)'; s.series.splice(sel + 1, 0, cp); sel++; paintAll(); } }, '+ Duplicar serie'),
            h('button', { class: 'btn small', onclick: () => { if (s.series.length < 2) return ST.toast('Debe quedar al menos una serie.', 'warn'); s.series.splice(sel, 1); sel = Math.max(0, sel - 1); paintAll(); } }, '− Eliminar'),
            h('button', { class: 'btn small', onclick: () => { if (sel > 0) { [s.series[sel - 1], s.series[sel]] = [s.series[sel], s.series[sel - 1]]; sel--; paintAll(); } } }, '↑'), h('button', { class: 'btn small', onclick: () => { if (sel < s.series.length - 1) { [s.series[sel + 1], s.series[sel]] = [s.series[sel], s.series[sel + 1]]; sel++; paintAll(); } } }, '↓'),
            h('button', { class: 'btn small', onclick: () => { const se = s.series[sel]; [se.from, se.to] = [se.to, se.from]; paintAll(); } }, '⇅ Invertir dirección')));
      };
      const paintEditor = () => {
        const se = s.series[sel]; if (!se) return; clear(editor);
        const set = (k, conv = (x) => x) => (v) => { se[k] = conv(v); paintTopo(); paintTable(); paintTotals(); paintOut(); };
        const out = h('div', { class: 'rxout' });
        const paintOut = () => {
          const d = SIM.seriesDose(run, se), sig = SIM.seriesSigma(run, se, se.kernel, se.thick); const lim = SIM.seriesMas(run, se).limited;
          const warn = [];
          if (lim === 'max') warn.push('mA en el máximo: el ruido superará el NI prescrito.'); if (lim === 'frio') warn.push('Tubo frío: el sistema limita el mA.');
          if (se.dfov > (ST.sfovs[se.sfov] || 500)) warn.push('DFOV mayor que el SFOV: no permitido.');
          if (se.breath !== 'none' && d.t > 25) warn.push('Apnea muy larga (> 25 s).');
          const dc = PX().doseCheck[SIM.regionOf(se) === 'head' ? 'head' : 'abdomen'].ctdi; if (d.ctdi > dc) warn.push(`Dose Check: CTDIvol ${ST.fmt(d.ctdi, 1)} mGy supera el valor de notificación (${dc} mGy).`);
          SIM.put(clear(out), h('div', { class: 'kvs' }, [['Longitud', Math.round(d.len) + ' mm'], ['Tiempo', ST.fmt(d.t, 1) + ' s'], ['Velocidad mesa', se.type === 'axial' ? '—' : ST.fmt(PX().tableSpeed({ pitch: se.pitch, collimation: se.coll, rotation: se.rot }), 1) + ' mm/s'], ['Imágenes', d.imgs], ['mA medio', Math.round(d.ma)], ['mAs efectivo', Math.round(d.mas / (se.type === 'axial' ? 1 : se.pitch))], ['Ruido (σ)', ST.fmt(sig, 1) + ' UH'], ['CTDIvol', ST.fmt(d.ctdi, 2) + ' mGy'], ['DLP', Math.round(d.dlp) + ' mGy·cm']].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))), warn.map((w) => h('div', { class: 'alert warn small' }, w)));
        };
        editor.append(h('div', { class: 'pnl-h' }, `Serie ${sel + 1}: ${se.name}`), h('div', { class: 'grid3 dense' },
          SIM.field('Nombre', (() => { const i = h('input', { value: se.name }); i.oninput = () => { se.name = i.value; paintTable(); }; return i; })()),
          SIM.field('Fase (etiqueta)', SIM.sel(Object.fromEntries(ST.phaseLabels.map((x) => [x, x])), se.phase, set('phase'))),
          SIM.field('Tipo de adquisición', SIM.sel({ helical: 'Helicoidal', axial: 'Axial (secuencial)' }, se.type, set('type'))),
          SIM.field('Grosor (mm)', SIM.sel({ 0.625: '0,625', 1.25: '1,25', 2.5: '2,5', 3.75: '3,75', 5: '5' }, se.thick, set('thick', Number))),
          SIM.field('Intervalo (mm)', SIM.num(se.interval, set('interval'), { min: 0.3 })),
          SIM.field('Colimación', SIM.sel(COLS, se.coll, set('coll'))),
          SIM.field('Pitch', SIM.sel(Object.fromEntries(ST.pitches.map((p) => [p, p + ':1'])), se.pitch, set('pitch', Number), se.type === 'axial' ? { disabled: true } : {})),
          SIM.field('Rotación (s)', SIM.sel(Object.fromEntries(ST.rotations.map((r) => [r, String(r).replace('.', ',')])), se.rot, set('rot', Number))),
          SIM.field('kV', SIM.sel({ 80: '80', 100: '100', 120: '120', 140: '140' }, se.kv, set('kv', Number))),
          SIM.field('Modo mA', SIM.sel({ auto: 'Auto mA + Smart mA (NI)', manual: 'mA manual' }, se.maMode, (v) => { se.maMode = v; paintEditor(); paintTable(); paintTotals(); })),
          se.maMode === 'manual' ? SIM.field('mA', SIM.num(se.ma, set('ma'), { min: 10, max: 800 })) : SIM.field('Índice de ruido (NI)', SIM.num(se.ni, set('ni'), { min: 2, max: 40 })),
          se.maMode === 'auto' ? SIM.field('mA mín / máx', h('div', { class: 'row' }, SIM.num(se.maMin, set('maMin'), { style: 'width:64px' }), SIM.num(se.maMax, set('maMax'), { style: 'width:64px' }))) : h('span'),
          SIM.field('Iterativa (ASiR-V %)', SIM.sel(Object.fromEntries([0, 10, 20, 30, 40, 50, 60, 70, 80].map((x) => [x, x + ' %'])), se.asir, set('asir', Number))),
          SIM.field('Kernel', SIM.sel(ST.kernels, se.kernel, set('kernel'))),
          SIM.field('SFOV', SIM.sel(Object.fromEntries(Object.entries(ST.sfovs).map(([k, v]) => [k, `${k} (${v / 10} cm)`])), se.sfov, set('sfov'))),
          SIM.field('DFOV (mm)', SIM.num(se.dfov, set('dfov'), { min: 100, max: 500 })),
          SIM.field('Inclinación gantry (°)', SIM.num(se.tilt, set('tilt'), se.type === 'axial' ? { min: -30, max: 30 } : { disabled: true })),
          SIM.field('Respiración (Auto Voice)', SIM.sel(ST.breathOptions, se.breath, set('breath'))),
          SIM.field('Sincronización', SIM.sel({ none: 'Sin contraste IV (antes de inyectar)', inj: 'Retardo desde el inicio de la inyección', trigger: 'SmartPrep: tras el disparo' }, se.timing.type, (v) => { se.timing.type = v; if (v !== 'none' && se.timing.delay == null) se.timing.delay = v === 'trigger' ? 5 : 70; paintEditor(); paintTable(); })),
          se.timing.type !== 'none' ? SIM.field(se.timing.type === 'trigger' ? 'Retardo tras el disparo (s)' : 'Retardo (s)', SIM.num(se.timing.delay, (v) => { se.timing.delay = v; paintTable(); }, { min: 0 })) : h('span'),
          SIM.field('Recon. fina adicional', SIM.sel({ 0: 'No', 0.625: '0,625 mm', 1.25: '1,25 mm' }, se.recon2 || 0, set('recon2', Number))),
          h('div', { class: 'fld' }, h('span', null, 'Reducción de metal'), SIM.chk('Smart MAR', se.mar, set('mar')))), out);
        paintOut();
      };
      const paintTotals = () => {
        let dlp = 0; for (const se of s.series) dlp += SIM.seriesDose(run, se).dlp;
        const reg = SIM.doseRegion(run), drl = SIM.drlFor(run); const k = { head: 0.0021, neck: 0.0059, thorax: 0.014, abdomen: 0.015, tap: 0.015, limb: 0.0008 }[reg] || 0.015;
        SIM.put(clear(totals), h('div', { class: 'kvs' }, h('div', { class: 'kv' }, h('span', null, 'DLP total previsto'), h('b', { class: dlp > drl.dlp ? 'bad' : 'ok' }, Math.round(dlp) + ' mGy·cm')), h('div', { class: 'kv' }, h('span', null, 'NRD orientativo (DLP)' + (drl.adj ? ' · ajustado a la talla' : '')), h('b', null, drl.dlp + ' mGy·cm')), h('div', { class: 'kv' }, h('span', null, 'Dosis efectiva estimada'), h('b', null, ST.fmt(dlp * k, 1) + ' mSv'))));
      };
      const paintAll = () => { paintTopo(); paintTable(); paintEditor(); paintTotals(); };
      SIM.put(stage, h('p', { class: 'lead' }, 'Selecciona cada serie en la tabla y ajusta su rango arrastrando sus líneas sobre el topograma (o la caja entera). Revisa los parámetros y la dosis antes de confirmar.'),
        h('div', { class: 'rxgrid' }, SIM.panel('Topograma · planificación gráfica', topo), h('div', null, SIM.panel('Series programadas', table), SIM.panel(null, editor), SIM.panel('Dosis prevista del estudio', totals),
          run.case.decisions.filter((d) => d.step === 'scan').map((d) => SIM.decisionWidget(run, d)))));
      paintAll();
    },
    async ready(run) {
      const s = run.s;
      if (s.series.some((x) => x.dfov > (ST.sfovs[x.sfov] || 500))) return 'Hay series con DFOV mayor que el SFOV: corrígelo.';
      const over = s.series.map((se) => ({ se, d: SIM.seriesDose(run, se), lim: PX().doseCheck[SIM.regionOf(se) === 'head' ? 'head' : 'abdomen'].ctdi })).filter((x) => x.d.ctdi > x.lim);
      if (over.length) {
        const ok = await ST.confirm('Dose Check · notificación', `<p>El CTDIvol estimado supera el valor de notificación en: <b>${over.map((x) => `${x.se.name} (${ST.fmt(x.d.ctdi, 1)} mGy &gt; ${x.lim})`).join(', ')}</b>.</p><p>¿Confirmas que la técnica está justificada? (Quedará registrado.)</p>`, 'Confirmar y continuar', 'Revisar parámetros');
        if (!ok) return true;
        SIM.note(run, 'Dose Check: valor de notificación superado y confirmado por el técnico.', 'warn');
      }
      return null;
    },
    evaluate(run) {
      const c = run.case, s = run.s, ex = c.expect;
      window.removeEventListener('mousemove', SIM._rxMove);
      const used = new Set();
      ex.series.forEach((es, k) => {
        const labels = [es.phase].concat(es.alt || []);
        let idx = s.series.findIndex((x, i) => !used.has(i) && labels.includes(x.phase));
        if (idx < 0) { if (!es.optional) SIM.add(run, 'scanrx', 'RA3', 'f', false, `Serie ${es.phase}`, { fb: `Falta la serie «${es.phase}», necesaria en este protocolo.`, ref: 'U3' }); return; }
        used.add(idx); const se = s.series[idx];
        const zA = SIM.z(run, es.range[0], es.range[1]), zB = SIM.z(run, es.range[2], es.range[3]); const A = Math.min(zA, zB), B = Math.max(zA, zB); const topName = zA <= zB ? es.range[0] : es.range[2], botName = zA <= zB ? es.range[2] : es.range[0];
        const lo = Math.min(se.from, se.to), hi = Math.max(se.from, se.to);
        const missTop = Math.max(0, lo - A), missBot = Math.max(0, B - hi), exc = Math.max(0, A - lo) + Math.max(0, hi - B);
        const lab = (n) => (ST.landmarkLabels[n] || n).toLowerCase();
        let ok = 1, fb = 'Correcto: cubre desde ' + lab(topName) + ' hasta ' + lab(botName) + '.';
        if (missTop > 10 || missBot > 10) { ok = 0; fb = `No cubre toda la anatomía: faltan ${Math.round(missTop)} mm por arriba (${lab(topName)}) y ${Math.round(missBot)} mm por abajo (${lab(botName)}). «Ni un corte de más ni de menos».`; }
        else if (exc > 40) { ok = 0.6; fb = `Cubre la anatomía, pero irradias ${Math.round(exc)} mm de más.`; }
        SIM.add(run, 'scanrx', 'RA3', 'e', ok, `Rango de la serie ${se.phase}`, { fb, ref: 'U3' });
        if (es.dir) { const cc = se.to > se.from; const okd = es.dir === 'cc' ? cc : !cc; SIM.add(run, 'scanrx', 'RA3', 'e', okd, `Dirección de adquisición (${se.phase})`, { fb: okd ? 'Correcto.' : es.dir === 'cc' ? 'En la aorta se adquiere en sentido craneocaudal (sentido del flujo).' : 'Debe adquirirse en sentido caudocraneal (del agujero magno / cayado hacia el vértex).', ref: 'U3' }); }
        if (es.kv) SIM.add(run, 'scanrx', 'RA4', 'g', ST.inRange(se.kv, es.kv), `kV (${se.phase})`, { fb: ST.inRange(se.kv, es.kv) ? 'Correcto.' : `Adecuado: ${es.kv[0]}–${es.kv[1]} kV. ${es.kv[1] <= 100 ? 'El kV bajo aumenta la atenuación del yodo y reduce la dosis.' : ''}`, ref: 'U3' });
        const width = Math.max(...SIM.scenesIn(run, se.from, se.to).map((x) => SIM.bodyWidth(run, x.id)), 0);
        const sfovOk = (es.sfov ? es.sfov.includes(se.sfov) : true) && (ST.sfovs[se.sfov] || 500) >= width - 4;
        SIM.add(run, 'scanrx', 'RA4', 'g', sfovOk, `SFOV (${se.phase})`, { fb: sfovOk ? 'Correcto.' : (ST.sfovs[se.sfov] || 500) < width - 4 ? `El SFOV ${se.sfov} es menor que el paciente (${Math.round(width)} mm): artefacto de truncamiento. No se puede cambiar tras adquirir.` : `SFOV adecuado: ${es.sfov.join(' o ')}.`, ref: 'U3, U4' });
        if (es.thickMax) SIM.add(run, 'scanrx', 'RA4', 'e', se.thick <= es.thickMax || (se.recon2 && se.recon2 <= es.thickMax), `Grosor de corte (${se.phase})`, { fb: se.thick <= es.thickMax || (se.recon2 && se.recon2 <= es.thickMax) ? 'Correcto.' : `Para angioTC y reconstrucciones se necesitan cortes finos (≤ ${es.thickMax} mm).`, ref: 'U3' });
        if (es.breath) SIM.add(run, 'scanrx', 'RA1', 'e', es.breath.includes(se.breath), `Instrucciones de respiración (${se.phase})`, { fb: es.breath.includes(se.breath) ? 'Correcto.' : 'Sin apnea aparecerán artefactos de movimiento respiratorio: activa Auto Voice («Coja aire y no respire»).', ref: 'U3' });
        if (es.tilt) SIM.add(run, 'scanrx', 'RA1', 'j', se.type === 'axial' && Math.abs(se.tilt) >= 8, 'Angulación del gantry (protección del cristalino)', { fb: se.type === 'axial' && Math.abs(se.tilt) >= 8 ? 'Correcto.' : 'Angula el gantry paralelo a la línea orbitomeatal para excluir los cristalinos del haz.', ref: 'U3' });
        if (es.ctdiMax) { const d = SIM.seriesDose(run, se); SIM.add(run, 'scanrx', 'RA1', 'j', d.ctdi <= es.ctdiMax, `Dosis de la serie ${se.phase}`, { fb: d.ctdi <= es.ctdiMax ? `Correcto (CTDIvol ${ST.fmt(d.ctdi, 1)} mGy).` : `CTDIvol ${ST.fmt(d.ctdi, 1)} mGy: excesivo para este estudio (objetivo ≤ ${es.ctdiMax} mGy). Ajusta kV, NI o mA.`, ref: 'U3' }); }
        if (es.noContrast && se.timing.type !== 'none') SIM.add(run, 'scanrx', 'RA2', 'c', false, 'Sincronización', { fb: 'Esta serie no lleva contraste IV.' });
        if (labels.includes('Basal') && se.timing.type !== 'none') SIM.add(run, 'scanrx', 'RA3', 'f', false, 'Serie basal', { fb: 'Una serie basal debe adquirirse antes de inyectar (sincronización «Sin contraste»).' });
      });
      const extra = s.series.filter((_, i) => !used.has(i));
      if (extra.length) SIM.add(run, 'scanrx', 'RA1', 'j', 0, 'Series no justificadas', { fb: 'Has programado series que este estudio no requiere (' + extra.map((x) => `${x.name} · ${x.phase}`).join(', ') + '): dosis innecesaria.', ref: 'U3' });
      const auto = s.series.filter((x) => x.maMode === 'auto');
      if (auto.length) { const ok = auto.every((x) => x.kv === s.scout.kv); SIM.add(run, 'scanrx', 'RA4', 'g', ok, 'kV del topograma igual al de las series con mA automático', { fb: ok ? 'Correcto.' : `Topograma a ${s.scout.kv} kV y serie a ${auto.map((x) => x.kv).join('/')} kV: el mA automático estima mal la atenuación.`, ref: 'U3' }); }
      const bad = s.series.filter((x) => x.dfov > (ST.sfovs[x.sfov] || 500));
      if (bad.length) SIM.add(run, 'scanrx', 'RA4', 'e', false, 'DFOV ≤ SFOV', { fb: 'El campo de visualización no puede ser mayor que el de medida.', ref: 'U3' });
      let dlp = 0; for (const se of s.series) dlp += SIM.seriesDose(run, se).dlp;
      const drl = SIM.drlFor(run);
      SIM.add(run, 'scanrx', 'RA1', 'j', dlp <= drl.dlp ? 1 : dlp <= drl.dlp * 1.3 ? 0.5 : 0, 'Dosis total frente a niveles de referencia', { fb: `DLP previsto ${Math.round(dlp)} mGy·cm (NRD orientativo ${drl.dlp}).`, ref: 'U3' });
      SIM.evalDecisions(run, 'scan');
    },
  };
})();
