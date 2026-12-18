/* SimuTAC · Pasos 10–11: visor de imágenes (estilo estación de trabajo), PACS y cierre */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim; const PX = () => ST.physics, PH = () => ST.phantom;

  SIM.reconTypes = { mpr_cor: 'MPR coronal', mpr_sag: 'MPR sagital', mip: 'MIP (proyección de máxima intensidad)', minip: 'MinIP (proyección de mínima intensidad)', vr: 'Volume Rendering (3D)', bone: 'Reconstrucción con filtro óseo (Bone)', lung: 'Reconstrucción con filtro de pulmón (Lung)', mar: 'Reconstrucción con Smart MAR', thin: 'Cortes finos 0,625 mm para posprocesado' };

  // Lista de series visibles: adquiridas + reconstrucciones retrospectivas
  SIM.viewList = function (run) {
    const A = run.s.acq, v = run.s.view; v.derived = v.derived || [];
    const base = A.series.map((r, i) => ({ r, i, kernel: r.se.kernel, thick: r.se.thick, mar: r.se.mar, label: `${r.se.name} · ${r.se.phase}` }));
    return base.concat(v.derived.map((d) => Object.assign({ r: A.series[d.i] }, d)));
  };

  SIM.steps.imagenes = {
    render(stage, run) {
      const s = run.s, A = s.acq, v = s.view, c = run.case, P = c.patient;
      if (!A || !A.series.length) { SIM.put(stage, h('div', { class: 'alert warn' }, 'No se ha adquirido ninguna serie.')); return; }
      const st = (SIM._vs = { si: 0, li: 0, ww: 400, wl: 40, mode: 'wl', zoom: 1, cache: new Map(), rois: [], view: 'ax', plane: 'cor', slab: 0, pos: { cor: 25, sag: 0, ax: null }, vr: { angle: 0, preset: 'hueso' }, vols: new Map(), stacks: new Map(), busy: null, gen: 0 });
      const head = SIM.regionOf(A.series[0].se) === 'head';
      if (head) { st.ww = 100; st.wl = 50; st.pos.cor = 0; }
      const cv = h('canvas', { width: 512, height: 512, class: 'viewer' });
      const list = h('div', { class: 'serlist' }), meas = h('div', { class: 'meas' }), tasks = h('div', { class: 'tasks' });
      const cur = () => SIM.viewList(run)[st.si];
      const stackOf = (it) => { const k = it.i + '|' + it.thick; if (!st.stacks.has(k)) st.stacks.set(k, SIM.stack(run, it.r, it.thick)); return st.stacks.get(k); };
      const imgKey = (it, lv) => `${it.i}|${lv.id}|${it.kernel}|${it.thick}|${it.mar}`;
      const img = (li = st.li) => {
        const it = cur(); const lv = stackOf(it)[li]; if (!lv) return null;
        const key = imgKey(it, lv);
        if (!st.cache.has(key)) { st.cache.set(key, SIM.image(run, it.r.se, lv.id, lv.t, { kernel: it.kernel, thick: it.thick, mar: it.mar })); if (st.cache.size > 36) st.cache.delete(st.cache.keys().next().value); }
        return { hu: st.cache.get(key), it, lv };
      };
      // precálculo de los cortes vecinos mientras el usuario mira la imagen
      let preT = null;
      const prefetch = () => {
        clearTimeout(preT);
        preT = setTimeout(() => {
          if (st.view !== 'ax' || !document.body.contains(cv)) return;
          const it = cur(), stk = stackOf(it);
          for (const d of [1, -1, 2, -2]) { const j = st.li + d; if (j >= 0 && j < stk.length && !st.cache.has(imgKey(it, stk[j]))) { img(j); prefetch(); return; } }
        }, 120);
      };
      const txt = (lines, x, y, align, dy = 15) => { const ctx = cv.getContext('2d'); ctx.font = '12px Consolas, monospace'; ctx.fillStyle = '#e8e8a0'; ctx.textAlign = align; lines.forEach((t, i) => ctx.fillText(t, x, y + i * dy)); ctx.textAlign = 'left'; };
      const orient = (l, r, t, b) => { const ctx = cv.getContext('2d'), W = cv.width; ctx.fillStyle = '#9fd0ff'; ctx.font = 'bold 14px Segoe UI'; ctx.textAlign = 'left'; ctx.fillText(l, 6, W / 2); ctx.textAlign = 'right'; ctx.fillText(r, W - 6, W / 2); ctx.textAlign = 'center'; if (t) ctx.fillText(t, W / 2, 76); if (b) ctx.fillText(b, W / 2, W - 52); ctx.textAlign = 'left'; };
      const patientLines = () => [`${P.ap1.toUpperCase()} ${P.ap2.toUpperCase()}, ${P.nombre}`, `ID: ${P.nhc}`, `${ST.age(P.fnac)} AÑOS ${P.sexo}`, `Acc: ${c.request.acc}`];
      const paintAx = () => {
        const o = img(); if (!o) return; const { hu, it, lv } = o;
        PH().draw(cv, hu, st.ww, st.wl, { zoom: st.zoom });
        const W = cv.width, se = it.r.se, d = it.r.dose || SIM.seriesDose(run, se), step = it.thick || se.interval || se.thick;
        txt(patientLines(), 8, 16, 'left');
        txt([`Ex: 1`, `Se: ${st.si + 1}  Im: ${Math.round(Math.abs(lv.z - se.from) / step) + 1}/${Math.ceil(Math.abs(se.to - se.from) / step) + 1}`, it.label, `DFOV ${ST.fmt(hu.fovUsed / 10, 1)} cm`, `${(ST.kernels[it.kernel] || it.kernel).toUpperCase()}${it.mar ? ' · MAR' : ''}`], W - 8, 16, 'right');
        txt([`kV ${se.kv}   mA ${Math.round(d.ma)}`, `${String(it.thick).replace('.', ',')} mm  ${String(se.rot).replace('.', ',')} s`, `W:${Math.round(st.ww)} L:${Math.round(st.wl)}`], 8, W - 38, 'left');
        txt([ST.date(Date.now()), SIM.loc(run, lv.z), lv.t == null ? 'Sin contraste' : `T ${ST.fmt(lv.t, 1)} s`], W - 8, W - 38, 'right');
        orient('R', 'L', 'A', 'P');
        const ctx = cv.getContext('2d');
        for (const r of st.rois.filter((x) => x.si === st.si && Math.abs(x.z - lv.z) < 0.01)) {
          const p = toCanvas(r.x, r.y), rad = (r.r / PH().GRID) * W * st.zoom;
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, 7); ctx.stroke();
          ctx.fillStyle = '#ffd23f'; ctx.font = '12px Consolas, monospace'; ctx.fillText(`${r.n}: ${Math.round(r.mean)} ± ${Math.round(r.sd)} UH`, p.x + rad + 4, p.y + 4);
        }
        prefetch();
      };
      // ---- reconstrucciones (MPR, MIP, MinIP, VR) a partir del volumen de la serie ----
      const RV = { cor: 'MPR coronal', sag: 'MPR sagital', mip: 'MIP', minip: 'MinIP', vr: 'VR 3D' };
      const reconKey = { cor: 'mpr_cor', sag: 'mpr_sag', mip: 'mip', minip: 'minip', vr: 'vr' };
      const paintBusy = () => {
        const ctx = cv.getContext('2d'), W = cv.width; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, W);
        ctx.fillStyle = '#e8e8a0'; ctx.font = '14px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText('Reconstruyendo el volumen 3D de la serie…', W / 2, W / 2 - 18);
        ctx.strokeStyle = '#5a7088'; ctx.strokeRect(W / 2 - 150, W / 2, 300, 14); ctx.fillStyle = '#2f8fd8'; ctx.fillRect(W / 2 - 149, W / 2 + 1, 298 * (st.busy || 0), 12);
        ctx.fillStyle = '#9aaabb'; ctx.font = '12px Segoe UI'; ctx.fillText(`${Math.round((st.busy || 0) * 100)} %`, W / 2, W / 2 + 32); ctx.textAlign = 'left';
      };
      const volOf = (it) => {
        if (st.vols.has(it.i)) return Promise.resolve(st.vols.get(it.i));
        if (st.pending && st.pending.i === it.i) return st.pending.p;
        const p = buildVol(it).finally(() => { if (st.pending && st.pending.p === p) st.pending = null; });
        st.pending = { i: it.i, p }; return p;
      };
      const buildVol = async (it) => {
        const r = it.r, se = r.se, headR = SIM.regionOf(se) === 'head', range = Math.abs(se.to - se.from), stk = stackOf(it);
        const fov = Math.min(se.dfov || PH().scenes[stk[0].id].fov, headR ? 300 : 500);
        const N = range > 700 ? 192 : 256, dz = headR ? 1.25 : range > 700 ? 3 : 2, anyT = SIM.tAtZ(r, se.from) != null;
        const gen = ++st.gen; st.busy = 0; paintBusy();
        const V = await PH().buildVolume({ z0: se.from, z1: se.to, hs: SIM.hs(run), fov, N, dz, variant: SIM.variant(run), sim: anyT ? SIM.sim(run) : null, tAt: (z) => SIM.tAtZ(r, z), kv: se.kv, oral: s.oral, rectal: s.rectal, colonCollapsed: c.id === 'colono' && !s.co2, fecalTag: s.oral === 'tagging', injSide: SIM.injSide(run),
          onProgress: (f) => { st.busy = f; if (gen === st.gen) paintBusy(); }, isCancelled: () => gen !== st.gen || !document.body.contains(cv) });
        st.busy = null;
        if (V) { st.vols.set(it.i, V); if (st.vols.size > 2) st.vols.delete(st.vols.keys().next().value); }
        return V;
      };
      const planeOf = () => (st.view === 'cor' || st.view === 'sag' ? st.view : st.view === 'vr' ? null : st.plane);
      const paintRecon = async () => {
        const it = cur(), se = it.r.se, si = st.si;
        const V = st.vols.get(it.i) || (await volOf(it));
        if (!V || st.si !== si || st.view === 'ax' || st.busy != null) return;
        const W = cv.width;
        if (st.view === 'vr') {
          PH().renderVR(cv, V, st.vr);
          txt(patientLines(), 8, 16, 'left');
          txt([`Se: ${st.si + 1}`, it.label, `VR 3D · ${{ hueso: 'Hueso', vascular: 'Vascular', piel: 'Piel' }[st.vr.preset]}`, `Rotación ${((st.vr.angle % 360) + 360) % 360}°`], W - 8, 16, 'right');
          txt(['Rueda o arrastre: girar'], 8, W - 12, 'left');
          return;
        }
        const plane = planeOf(), mode = st.view === 'mip' ? 'mip' : st.view === 'minip' ? 'minip' : 'avg';
        if (plane === 'ax' && st.pos.ax == null) st.pos.ax = (V.z0 + V.z1) / 2;
        const slab = mode === 'avg' ? st.slab : Math.max(st.slab, 5);
        const sigma = SIM.seriesSigma(run, se, it.kernel, it.thick);
        const Pl = PH().reformatPlane(V, { plane, pos: st.pos[plane], slab, mode, sigma, seed: run.seed + 7, kernel: it.kernel, asir: se.asir, thickness: it.thick });
        if (plane === 'ax') PH().draw(cv, { hu: upsample(Pl) }, st.ww, st.wl, { zoom: st.zoom }); else PH().drawPlane(cv, Pl, st.ww, st.wl, { zoom: st.zoom });
        const posTxt = plane === 'cor' ? `Plano coronal: ${st.pos.cor < 0 ? 'A' : 'P'} ${ST.fmt(Math.abs(st.pos.cor), 0)} mm` : plane === 'sag' ? `Plano sagital: ${st.pos.sag < 0 ? 'R' : 'L'} ${ST.fmt(Math.abs(st.pos.sag), 0)} mm` : `Centro de la placa: ${SIM.loc(run, st.pos.ax)}`;
        txt(patientLines(), 8, 16, 'left');
        txt([`Se: ${st.si + 1}`, it.label, `${RV[st.view]}${mode === 'avg' ? '' : ' ' + { cor: 'coronal', sag: 'sagital', ax: 'axial' }[plane]}`, `Grosor ${slab ? ST.fmt(slab, 0) + ' mm' : 'fino'}`, posTxt], W - 8, 16, 'right');
        txt([`W:${Math.round(st.ww)} L:${Math.round(st.wl)}`, 'Rueda: desplazar el plano'], 8, W - 23, 'left');
        if (plane === 'cor') orient('R', 'L', 'S', 'I'); else if (plane === 'sag') orient('A', 'P', 'S', 'I'); else orient('R', 'L', 'A', 'P');
      };
      /** amplía una placa axial del volumen (N×N) a la matriz de visualización */
      const upsample = (Pl) => { const G = PH().GRID, out = new Float32Array(G * G), f = Pl.W / G; for (let y = 0; y < G; y++) { const sy = Math.min(Pl.H - 1, y * f), y0 = Math.floor(sy), y1 = Math.min(Pl.H - 1, y0 + 1), fy = sy - y0; for (let x = 0; x < G; x++) { const sx = Math.min(Pl.W - 1, x * f), x0 = Math.floor(sx), x1 = Math.min(Pl.W - 1, x0 + 1), fx = sx - x0; out[y * G + x] = (Pl.hu[y0 * Pl.W + x0] * (1 - fx) + Pl.hu[y0 * Pl.W + x1] * fx) * (1 - fy) + (Pl.hu[y1 * Pl.W + x0] * (1 - fx) + Pl.hu[y1 * Pl.W + x1] * fx) * fy; } } return out; };
      const paint = () => (st.view === 'ax' ? paintAx() : paintRecon());
      const toGrid = (e) => { const r = cv.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * cv.width, y = ((e.clientY - r.top) / r.height) * cv.height; const Wz = cv.width * st.zoom, off = (cv.width - Wz) / 2; return { x: ((x - off) / Wz) * PH().GRID, y: ((y - off) / Wz) * PH().GRID }; };
      const toCanvas = (gx, gy) => { const Wz = cv.width * st.zoom, off = (cv.width - Wz) / 2; return { x: off + (gx / PH().GRID) * Wz, y: off + (gy / PH().GRID) * Wz }; };
      let wheelT = null;
      cv.addEventListener('wheel', (e) => {
        e.preventDefault(); const dir = e.deltaY > 0 ? 1 : -1;
        if (st.view === 'ax') { const n = stackOf(cur()).length; st.li = ST.clamp(st.li + dir, 0, n - 1); paint(); return; }
        if (st.busy != null) return;
        const V = st.vols.get(cur().i); if (!V) return;
        if (st.view === 'vr') st.vr.angle += dir * 15;
        else { const pl = planeOf(); if (pl === 'ax') st.pos.ax = ST.clamp((st.pos.ax == null ? (V.z0 + V.z1) / 2 : st.pos.ax) + dir * V.dz * 2, V.z0, V.z1); else st.pos[pl] = ST.clamp(st.pos[pl] + dir * 3, -V.fov / 2 + 5, V.fov / 2 - 5); }
        clearTimeout(wheelT); wheelT = setTimeout(paint, st.view === 'vr' ? 60 : 10);
      }, { passive: false });
      let drag = null;
      cv.addEventListener('mousedown', (e) => {
        if (st.view === 'vr') { drag = { x: e.clientX, angle: st.vr.angle, vr: true }; return; }
        if (st.mode === 'roi') {
          if (st.view !== 'ax') { ST.toast('Las densidades (ROI) se miden en los cortes axiales.', 'warn'); return; }
          const g = toGrid(e); const o = img(); const rr = 5 * PH().GRID / 256, m = PH().roi(o.hu, g.x, g.y, rr); const tg = PH().tagAt(o.hu, g.x, g.y);
          const r = { si: st.si, li: st.li, z: o.lv.z, x: g.x, y: g.y, r: rr, mean: m.mean, sd: m.sd, n: st.rois.length + 1, tag: tg.tag, tissue: tg.tissue, scene: o.lv.id, phase: o.it.r.se.phase, t: o.lv.t };
          st.rois.push(r); v.measures.push({ tag: r.tag, tissue: r.tissue, mean: Math.round(r.mean), sd: Math.round(r.sd), scene: r.scene, phase: r.phase, t: r.t });
          paint(); paintMeas(); return;
        }
        if (st.mode === 'zoom') { st.zoom = e.shiftKey ? Math.max(1, st.zoom / 1.4) : Math.min(3.5, st.zoom * 1.4); paint(); return; }
        drag = { x: e.clientX, y: e.clientY, ww: st.ww, wl: st.wl };
      });
      let dragT = null;
      window.addEventListener('mousemove', (SIM._vMove = (e) => {
        if (!drag) return;
        if (drag.vr) { st.vr.angle = Math.round(drag.angle + (e.clientX - drag.x) * 0.6); return; }
        st.ww = Math.max(1, drag.ww + (e.clientX - drag.x) * 4); st.wl = drag.wl + (e.clientY - drag.y) * 2;
        if (st.view === 'ax') paint(); else { clearTimeout(dragT); dragT = setTimeout(paint, 30); }
      }));
      window.addEventListener('mouseup', () => {
        if (drag && drag.vr) { drag = null; paint(); return; }
        if (drag && (Math.abs(st.ww - drag.ww) > 2 || Math.abs(st.wl - drag.wl) > 2)) { if (!v.windowsUsed.includes('manual')) v.windowsUsed.push('manual'); }
        drag = null;
      });
      const paintList = () => {
        SIM.put(clear(list), ...SIM.viewList(run).map((it, i) => h('div', { class: 'ser' + (i === st.si ? ' sel' : ''), onclick: () => { st.si = i; st.li = Math.min(st.li, stackOf(it).length - 1); paintList(); paint(); } },
          h('b', null, `Se ${i + 1}`), h('span', null, it.label), h('small', null, `${stackOf(it).length} img · ${ST.kernels[it.kernel] || it.kernel} · ${String(it.thick).replace('.', ',')} mm${it.mar ? ' · MAR' : ''}`))));
      };
      const paintMeas = () => { SIM.put(clear(meas), st.rois.length ? h('table', { class: 'tbl small' }, h('tr', null, ['#', 'Serie', 'Media', 'DE'].map((x) => h('th', null, x))), st.rois.map((r) => h('tr', null, h('td', null, r.n), h('td', null, `Se ${r.si + 1} · Im ${r.li + 1}`), h('td', null, Math.round(r.mean) + ' UH'), h('td', null, Math.round(r.sd))))) : h('p', { class: 'muted small' }, 'Usa la herramienta ROI sobre la imagen para medir densidades (UH).')); };
      const wins = h('div', { class: 'wins' }, Object.entries(PX().windows).map(([k, w]) => h('button', { class: 'btn small', title: `W ${w.ww} / L ${w.wl}`, onclick: () => { st.ww = w.ww; st.wl = w.wl; if (!v.windowsUsed.includes(k)) v.windowsUsed.push(k); paint(); } }, w.label)));
      const tools = h('div', { class: 'tools' }, [['wl', 'Ventana (arrastrar)'], ['roi', 'ROI (UH)'], ['zoom', 'Zoom (clic / Mayús+clic)']].map(([k, t]) => h('button', { class: 'btn small tool' + (st.mode === k ? ' sel' : ''), onclick: (e) => { st.mode = k; tools.querySelectorAll('.tool').forEach((b) => b.classList.remove('sel')); e.target.classList.add('sel'); } }, t)),
        h('button', { class: 'btn small', onclick: () => { st.zoom = 1; paint(); } }, 'Reset'), h('button', { class: 'btn small', onclick: () => { if (st.view !== 'ax') return; st.li = Math.max(0, st.li - 1); paint(); } }, '▲ Img'), h('button', { class: 'btn small', onclick: () => { if (st.view !== 'ax') return; st.li = Math.min(stackOf(cur()).length - 1, st.li + 1); paint(); } }, '▼ Img'));
      // Barra de vistas de la estación de posprocesado
      const views = h('div', { class: 'tools views' }), vopts = h('div', { class: 'tools vopts' });
      const paintViews = () => {
        SIM.put(clear(views), h('span', { class: 'muted small' }, 'Vista:'), ...[['ax', 'Axial'], ['cor', 'MPR coronal'], ['sag', 'MPR sagital'], ['mip', 'MIP'], ['minip', 'MinIP'], ['vr', 'VR 3D']].map(([k, t]) => h('button', { class: 'btn small tool' + (st.view === k ? ' sel' : ''), onclick: () => { st.view = k; if ((k === 'mip' || k === 'minip') && st.slab < 5) st.slab = k === 'minip' ? 10 : 20; if (k === 'cor' || k === 'sag') st.slab = Math.min(st.slab, 5); paintViews(); paint(); } }, t)));
        const sel = (opts, val, on) => SIM.sel(opts, val, (x) => { on(x); paintViews(); paint(); });
        const extra = [];
        if (st.view === 'mip' || st.view === 'minip') extra.push(h('span', { class: 'small' }, 'Plano'), sel({ cor: 'Coronal', sag: 'Sagital', ax: 'Axial' }, st.plane, (x) => (st.plane = x)));
        if (st.view !== 'ax' && st.view !== 'vr') extra.push(h('span', { class: 'small' }, 'Grosor'), sel(st.view === 'cor' || st.view === 'sag' ? { 0: 'Fino', 3: '3 mm', 5: '5 mm' } : { 5: '5 mm', 10: '10 mm', 20: '20 mm', 40: '40 mm' }, String(st.slab), (x) => (st.slab = +x)));
        if (st.view === 'vr') extra.push(h('span', { class: 'small' }, 'Preajuste'), sel({ hueso: 'Hueso', vascular: 'Vascular', piel: 'Piel' }, st.vr.preset, (x) => (st.vr.preset = x)),
          h('button', { class: 'btn small', onclick: () => { st.vr.angle -= 30; paint(); } }, '⟲'), h('button', { class: 'btn small', onclick: () => { st.vr.angle += 30; paint(); } }, '⟳'),
          h('button', { class: 'btn small', onclick: () => { st.vr.angle = 0; paint(); } }, 'AP'), h('button', { class: 'btn small', onclick: () => { st.vr.angle = 90; paint(); } }, 'Lateral'));
        if (st.view !== 'ax') extra.push(h('button', { class: 'btn small primary', onclick: () => { const k = reconKey[st.view]; if (!v.recons.includes(k)) v.recons.push(k); SIM.note(run, `Reconstrucción guardada como serie: ${SIM.reconTypes[k]}.`); ST.toast(`Guardada como serie: ${SIM.reconTypes[k]}`, 'ok'); paintTasks(); } }, 'Guardar como serie'));
        SIM.put(clear(vopts), ...extra);
      };
      // Retro Recon
      const rr = { kernel: 'standard', thick: 1.25, mar: false };
      const retro = SIM.panel('Retro Recon (reconstrucción retrospectiva)', h('div', { class: 'grid3 dense' }, SIM.field('Kernel', SIM.sel(ST.kernels, rr.kernel, (x) => (rr.kernel = x))), SIM.field('Grosor (mm)', SIM.sel({ 0.625: '0,625', 1.25: '1,25', 2.5: '2,5', 5: '5' }, rr.thick, (x) => (rr.thick = +x))), h('div', { class: 'fld' }, h('span', null, ' '), SIM.chk('Smart MAR', rr.mar, (x) => (rr.mar = x)))),
        h('button', { class: 'btn', onclick: () => { const base = SIM.viewList(run)[st.si]; const i = base.i; v.derived.push({ i, kernel: rr.kernel, thick: rr.thick, mar: rr.mar, label: `${base.r.se.name} · ${ST.kernels[rr.kernel]} ${String(rr.thick).replace('.', ',')} mm${rr.mar ? ' MAR' : ''}`, retro: true }); SIM.note(run, `Reconstrucción retrospectiva: ${ST.kernels[rr.kernel]} ${rr.thick} mm${rr.mar ? ' con Smart MAR' : ''}.`); st.si = SIM.viewList(run).length - 1; paintList(); paint(); paintTasks(); } }, 'Reconstruir a partir de la serie seleccionada'));
      // Tareas
      const paintTasks = () => {
        clear(tasks);
        if (c.sandbox) { tasks.append(SIM.libreTasks(run)); return; }
        const ex = c.expect;
        if (ex.phaseSeries != null && ex.series[ex.phaseSeries]) { const es = ex.series[ex.phaseSeries]; tasks.append(SIM.panel('1 · Identifica la fase', h('div', { class: 'q' }, `Observa la serie adquirida como «${es.phase}» (aorta, porta, hígado, riñones…). ¿En qué fase de realce está realmente?`), SIM.sel(Object.assign({ '': '— Selecciona —' }, Object.fromEntries(ST.phaseLabels.filter((x) => ST.phaseIds[x]).map((x) => [x, x]))), v.phaseAns || '', (x) => (v.phaseAns = x || null)))); }
        const artBox = h('div');
        const paintArt = () => {
          SIM.put(clear(artBox), ...Object.entries(SIM.artifactTypes).map(([k, t]) => SIM.chk(t, v.artAns.includes(k), (on) => { const a = new Set(v.artAns); on ? a.add(k) : a.delete(k); if (k === 'ninguno' && on) a.clear(), a.add('ninguno'); else a.delete('ninguno'); v.artAns = [...a]; paintArt(); })));
          const fixOpts = Object.assign({ '': '— Medida correctora —' }, Object.fromEntries(Object.entries(SIM.artifactFix).map(([k, t]) => [k, t])));
          v.fixAns = v.fixAns && !Array.isArray(v.fixAns) ? v.fixAns : {};
          for (const k of v.artAns.filter((x) => x !== 'ninguno')) artBox.append(SIM.field('Corrección para: ' + SIM.artifactTypes[k], SIM.sel(fixOpts, v.fixAns[k] || '', (x) => (v.fixAns[k] = x))));
        };
        paintArt();
        tasks.append(SIM.panel('2 · Artefactos', h('div', { class: 'q' }, 'Revisa todas las series. ¿Qué artefactos aparecen?'), artBox));
        tasks.append(SIM.panel('3 · Hallazgo urgente', h('div', { class: 'q' }, '¿Observas algún hallazgo que requiera comunicación inmediata al radiólogo?'),
          SIM.radio('urg', { si: 'Sí', no: 'No' }, v.urgent, (x) => { v.urgent = x; paintTasks(); }),
          v.urgent === 'si' ? h('button', { class: 'btn warn', onclick: (e) => { v.alerted = true; e.target.textContent = '✔ Radiólogo avisado'; SIM.note(run, 'Se avisa al radiólogo de un posible hallazgo urgente antes de que el paciente salga de la sala.', 'warn'); } }, v.alerted ? '✔ Radiólogo avisado' : 'Avisar al radiólogo ahora') : null));
        tasks.append(SIM.panel('4 · Posprocesado', h('div', { class: 'q' }, 'Prepara las reconstrucciones para el radiólogo: genera cada una en el visor (barra «Vista») y pulsa «Guardar como serie», o márcala aquí.'), Object.entries(SIM.reconTypes).map(([k, t]) => SIM.chk(t, v.recons.includes(k), (on) => { const a = new Set(v.recons); on ? a.add(k) : a.delete(k); v.recons = [...a]; paintTasks(); }))));
        const items = SIM.viewList(run).map((it, i) => ['se' + i, `Se ${i + 1} · ${it.label}`]).concat(v.recons.map((k) => ['rc_' + k, SIM.reconTypes[k]]), [['dose', 'Informe de dosis (Dose Report)'], ['scout', 'Topograma']]);
        tasks.append(SIM.panel('5 · Envío a PACS', items.map(([k, t]) => SIM.chk(t, v.pacs.includes(k), (on) => { const a = new Set(v.pacs); on ? a.add(k) : a.delete(k); v.pacs = [...a]; })),
          h('button', { class: 'btn primary', onclick: () => { if (!v.pacs.length) return ST.toast('Selecciona lo que vas a enviar.', 'warn'); v.pacsSent = true; SIM.note(run, `Enviado a PACS: ${v.pacs.length} elemento(s).`); ST.toast('Estudio enviado al PACS.', 'ok'); } }, 'Enviar a PACS')));
      };
      paintList(); paintMeas(); paintTasks(); paintViews(); paint();
      const dlpBox = h('div', { class: 'kvs' }, h('div', { class: 'kv' }, h('span', null, 'CTDIvol máx.'), h('b', null, ST.fmt(A.ctdiMax, 2) + ' mGy')), h('div', { class: 'kv' }, h('span', null, 'DLP total'), h('b', null, ST.fmt(A.dlpTotal, 1) + ' mGy·cm')), h('div', { class: 'kv' }, h('span', null, 'Incluye topograma + monitorización'), h('b', null, ST.fmt((A.scoutDLP || 0) + (A.monDLP || 0), 1) + ' mGy·cm')));
      SIM.put(stage, h('p', { class: 'lead howto' }, 'Revisa la calidad de las imágenes antes de que el paciente salga: ventanas, densidades, artefactos y fase. Después prepara las reconstrucciones y envía el estudio al PACS.'),
        h('div', { class: 'viewgrid' },
          h('div', null, SIM.panel('Series', list), SIM.panel('Informe de dosis', dlpBox), retro),
          h('div', null, h('div', { class: 'vbar' }, views), h('div', { class: 'vbar' }, tools, vopts), cv, h('div', { class: 'vbar' }, wins), SIM.panel('Medidas', meas)),
          h('div', null, tasks)));
    },
    ready(run) {
      if (run.case.sandbox) return null;
      const v = run.s.view; const ex = run.case.expect;
      if (ex.phaseSeries != null && !v.phaseAns) return 'Responde la identificación de la fase.';
      if (!v.artAns.length) return 'Indica los artefactos (o «Ninguno relevante»).';
      if (!v.urgent) return 'Indica si hay un hallazgo urgente.';
      if (!v.pacsSent) return 'Envía el estudio al PACS.';
      return null;
    },
    evaluate(run) {
      const c = run.case, s = run.s, v = s.view, ex = c.expect, A = s.acq;
      window.removeEventListener('mousemove', SIM._vMove);
      // Ventanas
      if (ex.windows) { const miss = ex.windows.filter((k) => !v.windowsUsed.includes(k)); SIM.add(run, 'imagenes', 'RA4', 'd', (ex.windows.length - miss.length) / ex.windows.length, 'Ventanas adecuadas a la región', { fb: miss.length ? 'No revisaste con: ' + miss.map((k) => PX().windows[k].label).join(', ') + '.' : 'Correcto.', ref: 'U4' }); }
      // Medidas UH
      if (ex.measure) for (const m of ex.measure) {
        const hit = v.measures.find((x) => x.tag === m || x.tissue === m);
        SIM.add(run, 'imagenes', 'RA4', 'c', !!hit, `Medida de densidad (UH): ${({ aorta: 'aorta', liver: 'parénquima hepático', hemorrhage: 'hematoma / hemorragia', mpa: 'tronco de la arteria pulmonar', aortaDesc: 'aorta descendente', hcc: 'nódulo hepático', utumor: 'lesión urotelial', rcc: 'masa renal', pancreas: 'páncreas', blush: 'extravasación de contraste' })[m] || m}`, { fb: hit ? `Correcto: ${hit.mean} UH (DE ${hit.sd}).` : 'No mediste esta estructura con una ROI.', ref: 'U4' });
      }
      // Fase
      if (ex.phaseSeries != null && ex.series[ex.phaseSeries]) {
        const es = ex.series[ex.phaseSeries]; const labels = [es.phase].concat(es.alt || []);
        const r = A.series.find((x) => labels.includes(x.se.phase));
        if (r) {
          const mid = r.levels.length ? r.levels[Math.floor(r.levels.length / 2)].t : null; const ph = PX().classifyPhase(r.start == null ? null : SIM.sim(run), mid);
          const ok = !!(v.phaseAns && (ST.phaseIds[v.phaseAns] || []).includes(ph.id));
          SIM.add(run, 'imagenes', 'RA4', 'b', ok, 'Identificación de la fase de realce', { fb: `La serie se adquirió a ${mid == null ? '—' : Math.round(mid) + ' s'}: ${ph.label}. Tu respuesta: ${v.phaseAns || '—'}.`, ref: 'U2, U4' });
        }
      }
      // Artefactos
      const present = SIM.artifactsPresent(run); const ans = new Set(v.artAns.filter((x) => x !== 'ninguno'));
      const all = new Set([...present, ...ans]); let good = 0; const fbA = [];
      for (const k of all) { if (present.has(k) && ans.has(k)) good++; else fbA.push(present.has(k) ? 'No identificaste: ' + SIM.artifactTypes[k] : 'No había: ' + SIM.artifactTypes[k]); }
      const artOk = all.size ? good / all.size : v.artAns.includes('ninguno') ? 1 : 0;
      SIM.add(run, 'imagenes', 'RA4', 'f', artOk, 'Identificación de artefactos', { fb: (present.size ? 'Presentes: ' + [...present].map((k) => SIM.artifactTypes[k]).join(', ') + '. ' : 'No había artefactos relevantes. ') + fbA.join(' · '), ref: 'U4' });
      const fixes = [...present].filter((k) => ans.has(k));
      if (fixes.length) { const ok = fixes.filter((k) => v.fixAns[k] === k).length / fixes.length; SIM.add(run, 'imagenes', 'RA4', 'f', ok, 'Medidas correctoras de los artefactos', { fb: fixes.map((k) => `${SIM.artifactTypes[k]} → ${SIM.artifactFix[k]}`).join(' · '), ref: 'U4' }); }
      // Hallazgo urgente
      const urgOk = (v.urgent === 'si') === !!ex.urgent && (!ex.urgent || v.alerted);
      SIM.add(run, 'imagenes', 'RA1', 'i', urgOk, 'Comunicación de hallazgos urgentes', { fb: ex.urgent ? (urgOk ? 'Correcto: hallazgo crítico comunicado al radiólogo antes de que el paciente abandone la sala.' : 'Había un hallazgo urgente: el técnico no diagnostica, pero debe avisar inmediatamente al radiólogo.') : urgOk ? 'Correcto.' : 'No había hallazgos que requirieran aviso inmediato.', ref: 'U3', critical: !!ex.urgent && !urgOk });
      // Reconstrucciones
      if (ex.recons) { const missR = ex.recons.filter((k) => !v.recons.includes(k)); const extra = v.recons.filter((k) => !ex.recons.includes(k) && !['thin'].includes(k)); SIM.add(run, 'imagenes', 'RA4', 'e', Math.max(0, (ex.recons.length - missR.length) / ex.recons.length - extra.length * 0.15), 'Reconstrucciones y posprocesado', { fb: (missR.length ? 'Faltan: ' + missR.map((k) => SIM.reconTypes[k]).join(', ') + '. ' : '') + (extra.length ? 'No necesarias: ' + extra.map((k) => SIM.reconTypes[k]).join(', ') + '.' : '') || 'Correcto.', ref: 'U4' }); }
      // PACS
      const allSe = SIM.viewList(run).map((_, i) => 'se' + i).filter((k, i) => !SIM.viewList(run)[i].retro);
      const missP = allSe.filter((k) => !v.pacs.includes(k)); const dose = v.pacs.includes('dose');
      SIM.add(run, 'imagenes', 'RA4', 'h', (missP.length ? 0.5 : 1) * (dose ? 1 : 0.5), 'Archivo en PACS', { fb: [missP.length ? 'No enviaste todas las series adquiridas.' : '', dose ? '' : 'Envía siempre el informe de dosis (obligatorio para el registro dosimétrico del paciente).'].join(' ').trim() || 'Correcto.', ref: 'U4' });
    },
  };

  // ───────────── 11. Cierre ─────────────
  const CARE = [
    { id: 'obs', t: 'Mantener al paciente en observación 20–30 min con la vía puesta', iv: true },
    { id: 'hidrat', t: 'Recomendar hidratación abundante en las horas siguientes', iv: true },
    { id: 'retirar', t: 'Retirar el catéter al final de la observación y comprimir el punto de punción', iv: true },
    { id: 'tardia', t: 'Informar de posibles reacciones tardías (erupción cutánea en 1–7 días) y de a quién acudir', iv: true },
    { id: 'metf', t: 'Indicar la suspensión de la metformina 48 h hasta comprobar la función renal', when: (c) => c.expect.metformina },
    { id: 'creat', t: 'Solicitar control de la función renal a las 48–72 h', when: (c) => c.expect.creatControl },
    { id: 'sonda', t: 'Retirar la sonda rectal y explicar que las molestias por el gas desaparecen pronto', when: (c) => c.id === 'colono' },
    { id: 'acomp', t: 'Ayudar al paciente a incorporarse y bajar de la mesa con seguridad y comprobar que se encuentra bien', always: true },
    { id: 'ayuno', t: 'Mantener al paciente en ayunas 6 h tras la prueba', bad: true },
    { id: 'alta', t: 'Dar el alta inmediatamente sin observación ni información', bad: true },
    { id: 'lactancia', t: 'Indicar a toda paciente que suspenda la lactancia 48 h', bad: true },
  ];
  SIM.steps.cierre = {
    render(stage, run) {
      const s = run.s, c = run.case, f = s.close.ficha, A = s.acq || {}, inj = s.inj && s.inj.iv ? s.inj : null;
      if (!f.tecnico) Object.assign(f, { tecnico: ST.userName(), fecha: new Date().toISOString().slice(0, 10), producto: inj ? ST.products[inj.product].label.split(' (')[0] : 'Sin contraste IV', volumen: inj ? inj.vol : 0, flujo: inj ? inj.flow : 0, lote: '', ctdi: null, dlp: null, incidencias: '', via: s.iv.sites.map((k) => ST.ivSites[k]).join(' + ') + (s.iv.gauge ? ' · ' + s.iv.gauge : '') });
      const inp = (k, attrs = {}) => { const i = h('input', Object.assign({ value: f[k] == null ? '' : f[k] }, attrs)); i.addEventListener('input', () => (f[k] = attrs.type === 'number' ? (i.value === '' ? null : parseFloat(i.value.replace(',', '.'))) : i.value)); return i; };
      const ta = h('textarea', { rows: 4, placeholder: 'Incidencias durante la exploración (reacciones, extravasación, repeticiones, colaboración…). Escribe «Sin incidencias» si no las hubo.' }, f.incidencias); ta.addEventListener('input', () => (f.incidencias = ta.value));
      SIM.put(stage, h('p', { class: 'lead howto' }, 'Atiende al paciente tras la exploración y completa la ficha técnica del estudio (registro de la exploración y de la dosis).'),
        h('div', { class: 'cols2' },
          SIM.panel('Cuidados tras la exploración', h('div', { class: 'q' }, 'Selecciona las actuaciones adecuadas para este paciente.'), ST.shuffle(CARE, PH().rng(run.seed + 9)).map((x) => SIM.chk(x.t, s.close.care.includes(x.id), (on) => { const a = new Set(s.close.care); on ? a.add(x.id) : a.delete(x.id); s.close.care = [...a]; }))),
          SIM.panel('Ficha técnica del estudio',
            h('div', { class: 'grid2 dense' }, SIM.field('Técnico', inp('tecnico')), SIM.field('Fecha', inp('fecha', { type: 'date' })), SIM.field('Vía y calibre', inp('via')), SIM.field('Contraste', inp('producto')),
              SIM.field('Volumen (ml)', inp('volumen', { type: 'number' })), SIM.field('Flujo (ml/s)', inp('flujo', { type: 'number' })), SIM.field('Lote del contraste', inp('lote', { placeholder: 'p. ej. L2318A' })), h('span'),
              SIM.field('CTDIvol (mGy)', inp('ctdi', { type: 'number' }), 'Cópialo del informe de dosis'), SIM.field('DLP total (mGy·cm)', inp('dlp', { type: 'number' }), 'Cópialo del informe de dosis')),
            SIM.field('Incidencias', ta),
            h('details', null, h('summary', null, 'Ver informe de dosis (Dose Report)'), h('table', { class: 'tbl small' }, h('tr', null, ['Serie', 'Tipo', 'CTDIvol', 'DLP'].map((x) => h('th', null, x))),
              (A.series || []).map((r) => h('tr', null, h('td', null, r.se.name), h('td', null, r.se.type === 'axial' ? 'Axial' : 'Helicoidal'), h('td', null, ST.fmt(r.dose.ctdi, 2)), h('td', null, ST.fmt(r.dose.dlp, 1)))),
              h('tr', null, h('td', null, 'Topograma + monitorización'), h('td', null, '—'), h('td', null, '—'), h('td', null, ST.fmt((A.scoutDLP || 0) + (A.monDLP || 0), 1))),
              h('tr', null, h('th', null, 'Total'), h('td', null, ''), h('th', null, ST.fmt(A.ctdiMax, 2)), h('th', null, ST.fmt(A.dlpTotal, 1))))))));
    },
    ready(run) { const f = run.s.close.ficha; if (!run.s.close.care.length) return 'Selecciona los cuidados tras la exploración.'; if (f.dlp == null || f.ctdi == null) return 'Registra el CTDIvol y el DLP en la ficha.'; return null; },
    evaluate(run) {
      const c = run.case, s = run.s, f = s.close.ficha, A = s.acq || {}, iv = !!(s.inj && s.inj.iv);
      const good = CARE.filter((x) => !x.bad && (x.always || (x.iv ? iv : x.when ? x.when(c) : false))).map((x) => x.id);
      const sel = new Set(s.close.care); let ok = 0; const fb = [];
      for (const x of CARE) { const should = good.includes(x.id); if (should === sel.has(x.id)) ok++; else fb.push((should ? 'Faltó: ' : 'No procede: ') + x.t); }
      SIM.add(run, 'cierre', 'RA2', 'i', ok / CARE.length, 'Cuidados y recomendaciones tras la exploración', { fb: fb.join(' · ') || 'Correcto.', ref: 'U2' });
      const near = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.max(0.6, b * 0.05);
      SIM.add(run, 'cierre', 'RA3', 'h', (near(f.ctdi, A.ctdiMax) ? 0.5 : 0) + (near(f.dlp, A.dlpTotal) ? 0.5 : 0), 'Registro de la dosis en la ficha', { fb: `Valores del informe: CTDIvol ${ST.fmt(A.ctdiMax, 2)} mGy y DLP ${ST.fmt(A.dlpTotal, 1)} mGy·cm (incluye topograma y monitorización).`, ref: 'U1, U3' });
      const hadInc = run.log.some((l) => l.type === 'bad' || l.type === 'warn');
      const incOk = (f.incidencias || '').trim().length > (hadInc ? 15 : 3);
      const fichaOk = (f.tecnico || '').trim() && (!iv || ((f.lote || '').trim() && f.volumen));
      SIM.add(run, 'cierre', 'RA3', 'h', (fichaOk ? 0.5 : 0) + (incOk ? 0.5 : 0), 'Ficha técnica completa', { fb: [fichaOk ? '' : iv ? 'Registra el contraste, el volumen y el lote (trazabilidad).' : 'Registra el técnico responsable.', incOk ? '' : hadInc ? 'Hubo incidencias en la exploración: deben quedar descritas en la ficha.' : 'Indica «Sin incidencias».'].join(' ').trim() || 'Correcto.', ref: 'U1' });
    },
  };
})();
