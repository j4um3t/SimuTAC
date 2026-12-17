/* SimuTAC · Motor de imagen del paciente virtual
 * Corta el cuerpo 3D procedural (body3d.js) a cualquier altura, asigna unidades Hounsfield con textura por tejido,
 * aplica realce por tiempo, ruido, filtros de reconstrucción y artefactos, y los muestra con ventana (WW/WL).
 * También construye el volumen de una serie para el posprocesado: MPR coronal/sagital, MIP, MinIP y VR.
 * Ninguna imagen procede de pacientes reales: toda la anatomía es sintética.
 * Convención radiológica: la izquierda de la imagen es la derecha del paciente (visto desde los pies).
 */
(function () {
  const ST = (window.ST = window.ST || {});
  const PH = (ST.phantom = {});
  const GRID = 512; // matriz de reconstrucción 512 × 512, como en la consola
  const PXS = GRID / 256; // factor para constantes expresadas en píxeles de 256
  PH.GRID = GRID;

  // ---------------- Tejidos ----------------
  // hu: valor basal · c: curva de realce · k: factor · tex: textura (UH)
  const T = {
    air: { hu: -1000 }, mattress: { hu: -880, tex: 40 }, table: { hu: 380, tex: 30 },
    skin: { hu: 30, tex: 4 }, fat: { hu: -100, tex: 7 }, fatStrand: { hu: -35, tex: 18, c: 'interstitial', k: 0.3 },
    muscle: { hu: 52, c: 'muscle', tex: 5 }, bone: { hu: 1150, tex: 80 }, marrow: { hu: 260, tex: 70 }, densebone: { hu: 1750, tex: 90 },
    lung: { hu: -860, c: 'lungPar', tex: 22 }, lungVessel: { hu: 40, c: 'pa', k: 0.8 }, bronchWall: { hu: 30 },
    liver: { hu: 58, c: 'liver', tex: 3 }, spleen: { hu: 48, c: 'spleen', tex: 3 },
    kcortex: { hu: 33, c: 'cortex', tex: 3 }, kmed: { hu: 30, c: 'medulla', tex: 3 }, urine: { hu: 8, c: 'pelvisRenal' },
    bladder: { hu: 8, c: 'bladder' }, gb: { hu: 12 },
    aortaT: { hu: 42, c: 'aorta' }, aortaAbd: { hu: 42, c: 'aortaAbd' }, carotid: { hu: 42, c: 'carotid' }, iliacA: { hu: 42, c: 'iliac' },
    femoralA: { hu: 42, c: 'femoral' }, poplitealA: { hu: 42, c: 'popliteal' }, cerebralA: { hu: 42, c: 'cerebral' },
    pa: { hu: 40, c: 'pa' }, rheart: { hu: 40, c: 'rheart' }, lheart: { hu: 40, c: 'lheart' }, myocard: { hu: 45, c: 'myocard', tex: 3 },
    svc: { hu: 40, c: 'svc' }, veinR: { hu: 40, c: 'veinR' }, veinL: { hu: 40, c: 'veinL' },
    ivcSup: { hu: 40, c: 'ivcSup' }, ivcInf: { hu: 40, c: 'ivcInf' }, pv: { hu: 40, c: 'pv', k: 0.68 }, hv: { hu: 40, c: 'hv', k: 0.72 }, iliacV: { hu: 40, c: 'ivcInf' },
    sinus: { hu: 42, c: 'sinus' }, jugular: { hu: 40, c: 'sinus', k: 0.9 },
    pancreas: { hu: 42, c: 'pancreas', tex: 7 }, bowelWall: { hu: 38, c: 'bowelWall' }, bowelLumen: { hu: 15 }, stomachLumen: { hu: 12 },
    colonWall: { hu: 38, c: 'bowelWall' }, colonLumen: { hu: -950, tex: 30 }, feces: { hu: -40, tex: 120 },
    pelvicOrgan: { hu: 45, c: 'bowelWall', k: 0.8, tex: 4 }, thyroid: { hu: 100, c: 'bowelWall', k: 1.3, tex: 6 }, breast: { hu: 25, tex: 15 },
    gray: { hu: 38, c: 'brain', tex: 2 }, white: { hu: 28, c: 'brain', k: 0.7, tex: 2 }, csf: { hu: 6 }, falx: { hu: 70 }, cord: { hu: 35 },
    thrombus: { hu: 45 }, falseLumen: { hu: 42, c: 'falseLumen' }, flap: { hu: 45, c: 'myocard', k: 0.5 },
    hemorrhage: { hu: 68, tex: 4 }, infarct: { hu: 24, c: 'brain', k: 0.3, tex: 2 }, hematoma: { hu: 55, tex: 6 },
    hcc: { hu: 45, c: 'hcc', lesion: 1 }, meta: { hu: 42, c: 'meta', lesion: 1 }, cyst: { hu: 6, lesion: 1 }, hemangioma: { hu: 36, c: 'hemangioma', lesion: 1, special: 'hemangioma' },
    rcc: { hu: 36, c: 'rcc', lesion: 1 }, utumor: { hu: 40, c: 'bowelWall', k: 0.6, lesion: 1 }, nodule: { hu: 38, c: 'aorta', k: 0.12, lesion: 1 },
    stone: { hu: 950, lesion: 1 }, blush: { hu: 55, c: 'blush', special: 'blush' }, appendix: { hu: 40, c: 'bowelWall', k: 1.4 },
    cerebrum: { hu: 38, c: 'brain', special: 'cerebrum' }, diploe: { hu: 420, tex: 60 }, mesA: { hu: 40, c: 'aortaAbd', k: 0.85 }, mesV: { hu: 40, c: 'pv', k: 0.6 },
    eye: { hu: 12, tex: 3 }, lens: { hu: 95 }, teeth: { hu: 2200, tex: 60 }, disc: { hu: 85, tex: 8 }, cart: { hu: 135, tex: 14 },
    metal: { hu: 3000 }, extravasado: { hu: 40, c: 'aorta', k: 1.2 }, oralLeak: { hu: 20, special: 'oral' },
  };
  PH.tissues = T;

  // -------------- utilidades de escena --------------
  const E = (cx, cy, rx, ry, t, rot = 0, extra) => Object.assign({ k: 'e', cx, cy, rx, ry, rot, t }, extra || {});
  const C = (cx, cy, r, t, extra) => E(cx, cy, r, r, t, 0, extra);
  const Pg = (pts, t, extra) => Object.assign({ k: 'p', pts, t }, extra || {});
  function line(x1, y1, x2, y2, w, t, extra) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2;
    return Pg([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], t, extra);
  }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  PH.rng = rng;
  // -------------- Escenas --------------
  // Cortes con nombre del paciente virtual 3D: {label, region, fov, z (mm desde el vértex en un adulto de 175 cm), shapes(v)}; v = variante del caso.
  // Las formas salen del modelo anatómico continuo (ST.body3d): cualquier altura z da un corte coherente con los vecinos.
  const B3 = ST.body3d;
  const S = {};
  [
    ['hd_ganglia', 'Cráneo · ganglios basales', 'head', 250, 70], ['hd_willis', 'Cráneo · polígono de Willis', 'head', 250, 95], ['hd_posterior', 'Cráneo · fosa posterior y peñascos', 'head', 250, 120],
    ['nk_thyroid', 'Cuello · tiroides', 'neck', 250, 220], ['tx_apex', 'Tórax · vértices y troncos supraaórticos', 'thorax', 500, 280], ['tx_pa', 'Tórax · bifurcación de la arteria pulmonar', 'thorax', 500, 375],
    ['tx_heart', 'Tórax · cavidades cardiacas', 'thorax', 500, 430], ['tx_base', 'Tórax · bases pulmonares y cúpula hepática', 'thorax', 500, 480], ['ab_liver', 'Abdomen · hígado y bazo', 'abdomen', 500, 510],
    ['ab_pancreas', 'Abdomen · páncreas y riñones (hilio)', 'abdomen', 500, 570], ['ab_kidneys_low', 'Abdomen · polos renales inferiores (L3)', 'abdomen', 500, 625], ['ab_appendix', 'Abdomen · fosa ilíaca (ciego y apéndice)', 'abdomen', 500, 730],
    ['pv_bladder', 'Pelvis · vejiga y cabezas femorales', 'abdomen', 500, 830], ['ll_thigh', 'Muslos · arterias femorales superficiales', 'limb', 500, 1050], ['ll_knee', 'Rodillas · arterias poplíteas', 'limb', 500, 1300],
  ].forEach(([id, label, region, fov, z]) => (S[id] = { label, region, fov, z, shapes: (v) => B3.slice(z, v) }));
  const NAMED = Object.keys(S);
  const vcache = new Map();
  /** Corte virtual a cualquier altura: identificador «z:<mm de referencia>» */
  function virtualScene(id) {
    let sc = vcache.get(id); if (sc) return sc;
    const z = parseFloat(id.slice(2)), region = B3.region(z);
    let near = null, nd = 1e9; for (const k of NAMED) { const d = Math.abs(S[k].z - z); if (d < nd) { nd = d; near = k; } }
    sc = { label: 'Corte axial', region, fov: region === 'head' || region === 'neck' ? 250 : 500, z, virtual: true, near: nd <= 30 ? near : null, nearD: nd, shapes: (v) => B3.slice(z, v) };
    vcache.set(id, sc); if (vcache.size > 800) vcache.delete(vcache.keys().next().value);
    return sc;
  }
  const scn = (id) => (typeof id === 'string' && id.startsWith('z:') ? virtualScene(id) : S[id]);
  PH.scene = scn;
  PH.scenes = new Proxy(S, { get: (t, p) => (typeof p === 'string' && p.startsWith('z:') ? virtualScene(p) : t[p]) });
  PH.named = NAMED;
  /** Identificador del corte a la altura de referencia zRef (mm, adulto de 175 cm): la escena con nombre si coincide, si no un corte virtual */
  PH.sliceId = (zRef) => { for (const k of NAMED) if (Math.abs(S[k].z - zRef) < 0.6) return k; return 'z:' + Math.round(zRef * 10) / 10; };

  // Puntos anatómicos de referencia (mm desde el vértex, adulto de 175 cm)
  PH.landmarks = {
    vertex: { z: 0, label: 'Vértex craneal' }, orbits: { z: 85, label: 'Órbitas' }, foramen: { z: 125, label: 'Agujero magno / base del cráneo' },
    mentum: { z: 160, label: 'Mentón' }, c7: { z: 250, label: 'C7' }, apex: { z: 262, label: 'Vértices pulmonares' }, carina: { z: 360, label: 'Carina' },
    domeR: { z: 470, label: 'Cúpula diafragmática' }, costophrenic: { z: 545, label: 'Senos costofrénicos' }, l1: { z: 560, label: 'L1' },
    iliacCrest: { z: 690, label: 'Crestas ilíacas' }, symphysis: { z: 875, label: 'Sínfisis del pubis' }, lesserTroch: { z: 930, label: 'Trocánter menor' },
    knee: { z: 1300, label: 'Rodillas' }, feet: { z: 1750, label: 'Pies' },
  };

  // -------------- Rasterizado --------------
  const labelIds = Object.keys(T);
  const labelIndex = {}; labelIds.forEach((k, i) => (labelIndex[k] = i));
  PH.labelIds = labelIds; PH.labelIndex = labelIndex;
  const cache = new Map();
  const tagNames = [undefined], tagIndex = {};
  const tagId = (tg) => { if (tg == null) return 0; if (!(tg in tagIndex)) { tagIndex[tg] = tagNames.length; tagNames.push(tg); } return tagIndex[tg]; };
  const hashStr = (s) => { let hh = 2166136261; for (let i = 0; i < s.length; i++) hh = Math.imul(hh ^ s.charCodeAt(i), 16777619); return hh >>> 0; };
  PH.hashStr = hashStr;

  /** Campo suave (ruido de baja frecuencia) generado en una malla gruesa e interpolado */
  function smoothField(seed, sigmaPx, wrap) {
    const f = 4, w = GRID / f, r = rng(seed), a = new Float32Array(w * w);
    for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1;
    const b = blur(a, w, Math.max(0.6, sigmaPx / f), null, wrap);
    let s2 = 0; for (let i = 0; i < b.length; i++) s2 += b[i] * b[i]; const k = 1 / Math.sqrt(s2 / b.length || 1);
    const out = new Float32Array(GRID * GRID);
    for (let y = 0; y < GRID; y++) {
      const gy = wrap ? y / f : Math.min(w - 1.001, y / f), y0 = gy | 0, fy = gy - y0, y1 = wrap ? (y0 + 1) % w : y0 + 1;
      for (let x = 0; x < GRID; x++) {
        const gx = wrap ? x / f : Math.min(w - 1.001, x / f), x0 = gx | 0, fx = gx - x0, x1 = wrap ? (x0 + 1) % w : x0 + 1;
        out[y * GRID + x] = k * ((b[y0 * w + x0] * (1 - fx) + b[y0 * w + x1] * fx) * (1 - fy) + (b[y1 * w + x0] * (1 - fx) + b[y1 * w + x1] * fx) * fy);
      }
    }
    return out;
  }

  /** Deformación orgánica 3D, analítica y continua en x, y, z (suma de ondas separables): los contornos dejan de ser geométricos sin romper la coherencia entre cortes */
  const WARP = (() => {
    const r = rng(777), comps = [];
    for (let k = 0; k < 16; k++) {
      const big = k < 8, lam = big ? 90 + r() * 90 : 32 + r() * 22, kk = (2 * Math.PI) / lam;
      comps.push({ big, ax: kk * (0.55 + r() * 0.9), ay: kk * (0.55 + r() * 0.9), az: kk * (0.45 + r() * 0.7), px: r() * 6.283, py: r() * 6.283, pz: r() * 6.283, cx: r() * 2 - 1, cy: r() * 2 - 1 });
    }
    for (const big of [true, false]) {
      const g = comps.filter((c) => c.big === big), vx = g.reduce((a, c) => a + c.cx * c.cx, 0) / 8, vy = g.reduce((a, c) => a + c.cy * c.cy, 0) / 8;
      g.forEach((c) => { c.cx /= Math.sqrt(vx); c.cy /= Math.sqrt(vy); });
    }
    return comps;
  })();
  const warpAmp = (z) => { const b = smooth(140, 200, z); return [0.8 + 1.8 * b, 0.25 + 0.4 * b]; }; // DE (mm) de la deformación grande y fina
  /** Desplazamientos (mm) para la ventana de píxeles [r0..r1]×[c0..c1] de un corte a la altura z */
  function warpWin(z, mmpp, N, win) {
    const [Ab, As] = warpAmp(z), bw = win.c1 - win.c0 + 1, bh = win.r1 - win.r0 + 1;
    const wx = new Float32Array(bw * bh), wy = new Float32Array(bw * bh), sx = new Float32Array(bw), sy = new Float32Array(bh);
    for (const c of WARP) {
      const A = (c.big ? Ab : As) * Math.sin(c.az * z + c.pz), ax = A * c.cx, ay = A * c.cy;
      for (let x = 0; x < bw; x++) sx[x] = Math.sin(c.ax * ((win.c0 + x + 0.5 - N / 2) * mmpp) + c.px);
      for (let y = 0; y < bh; y++) sy[y] = Math.sin(c.ay * ((win.r0 + y + 0.5 - N / 2) * mmpp) + c.py);
      for (let y = 0; y < bh; y++) { const fy = sy[y], o = y * bw; for (let x = 0; x < bw; x++) { const p = sx[x] * fy; wx[o + x] += ax * p; wy[o + x] += ay * p; } }
    }
    return { wx, wy };
  }

  /**
   * Rasteriza un corte en una matriz N×N (512 por defecto) o solo en una ventana de filas y columnas (reformateos).
   * Devuelve por píxel: tejido (lab), distancia normalizada al centro de la forma (par), posición vertical local (ly), forma (sid) y etiqueta clínica (tags).
   */
  function raster(sceneId, variant, fov, win, N) {
    N = N || GRID;
    const full = !win; win = win || { r0: 0, r1: N - 1, c0: 0, c1: N - 1 };
    const key = full && N === GRID ? sceneId + '|' + JSON.stringify(variant) + '|' + fov : null;
    if (key && cache.has(key)) return cache.get(key);
    const sc = scn(sceneId), z = sc.z, v = variant || {};
    const shapes = buildShapes(sceneId, v);
    const bw = win.c1 - win.c0 + 1, bh = win.r1 - win.r0 + 1, n = bw * bh;
    const lab = new Uint8Array(n).fill(labelIndex.air), par = new Uint8Array(n), ly = new Int8Array(n), sid = new Uint16Array(n), tags = new Uint8Array(n);
    const mmpp = fov / N, toPx = (mm) => mm / mmpp + N / 2;
    const W = warpWin(z, mmpp, N, win), padPx = Math.ceil(9 / mmpp) + 1;
    // mesa de exploración y colchoneta (bajo el paciente); cabezal para cabeza y cuello
    let tableY = B3.tableY(z, v);
    if (v.scale) tableY = Math.round(tableY * v.scale) + 3;
    const pre = [];
    if (sc.region !== 'head' && sc.region !== 'neck') {
      const band = (d0, d1, tt, half = 230) => { const a = [], b = []; for (let x = -half; x <= half; x += 10) { a.push([x, tableY + d0 - 0.00045 * x * x]); b.push([x, tableY + d1 - 0.00045 * x * x]); } return Pg(a.concat(b.reverse()), tt, { rigid: 1 }); };
      pre.push(band(2, 26, 'table'), band(4.5, 23.5, 'mattress', 222));
      const mt = [], mb = []; for (let x = -200; x <= 200; x += 10) { mt.push([x, tableY - 6 - 0.00045 * x * x]); mb.push([x, tableY + 2 - 0.00045 * x * x]); }
      pre.push(Pg(mt.concat(mb.reverse()), 'mattress', { rigid: 1 }));
    } else pre.push(E(0, tableY - 4, 90, 18, 'table', 0, { rigid: 1 }), E(0, tableY - 8, 84, 14, 'mattress', 0, { rigid: 1 }));
    const all = pre.concat(shapes);
    all.forEach((sh, si) => {
      const li = labelIndex[sh.t];
      if (li == null) return;
      const rigid = !!sh.rigid, ti = tagId(sh.tag), pad = rigid ? 0 : 9;
      let bx0, bx1, by0, by1;
      if (sh.k === 'e') { const r = Math.max(sh.rx, sh.ry) + pad; bx0 = sh.cx - r; bx1 = sh.cx + r; by0 = sh.cy - r; by1 = sh.cy + r; }
      else { bx0 = by0 = 1e9; bx1 = by1 = -1e9; for (const [x, y] of sh.pts) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } bx0 -= pad; by0 -= pad; bx1 += pad; by1 += pad; }
      const x0 = Math.max(win.c0, Math.floor(toPx(bx0))), x1 = Math.min(win.c1, Math.ceil(toPx(bx1)));
      const y0 = Math.max(win.r0, Math.floor(toPx(by0))), y1 = Math.min(win.r1, Math.ceil(toPx(by1)));
      if (x0 > x1 || y0 > y1) return;
      if (sh.k === 'e') {
        const a = (-(sh.rot || 0) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), irx = 1 / (sh.rx * sh.rx), iry = 1 / (sh.ry * sh.ry);
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const i = (py - win.r0) * bw + (px - win.c0);
          const X = (px + 0.5 - N / 2) * mmpp + (rigid ? 0 : W.wx[i]) - sh.cx, Y = (py + 0.5 - N / 2) * mmpp + (rigid ? 0 : W.wy[i]) - sh.cy;
          const u = X * ca - Y * sa, w = X * sa + Y * ca;
          const d = u * u * irx + w * w * iry;
          if (d <= 1) {
            lab[i] = li; sid[i] = si; tags[i] = ti;
            par[i] = Math.round(255 * (sh.t === 'bladder' ? Math.max(0, Math.min(1, (Y + sh.ry) / (2 * sh.ry))) : Math.sqrt(d)));
            ly[i] = Math.max(-127, Math.min(127, Math.round((127 * Y) / sh.ry)));
          }
        }
      } else {
        // relleno por líneas de barrido (sin deformar) de la parte necesaria y muestreo en la posición deformada
        const pts = sh.pts.map(([x, y]) => [toPx(x), toPx(y)]), ymid = (by0 + by1) / 2, yh = Math.max(1, (by1 - by0 - 2 * pad) / 2);
        const mr0 = Math.max(Math.floor(toPx(by0 + pad)) - 1, y0 - padPx), mr1 = Math.min(Math.ceil(toPx(by1 - pad)) + 1, y1 + padPx);
        const mc0 = Math.max(Math.floor(toPx(bx0 + pad)) - 1, x0 - padPx), mc1 = Math.min(Math.ceil(toPx(bx1 - pad)) + 1, x1 + padPx);
        if (mr0 > mr1 || mc0 > mc1) return;
        const mw = mc1 - mc0 + 1, mh = mr1 - mr0 + 1, mask = new Uint8Array(mw * mh), xs = [];
        for (let r = 0; r < mh; r++) {
          const yc = mr0 + r + 0.5; xs.length = 0;
          for (let k = 0, j = pts.length - 1; k < pts.length; j = k++) { const yi = pts[k][1], yj = pts[j][1]; if (yi > yc !== yj > yc) xs.push(pts[k][0] + ((yc - yi) * (pts[j][0] - pts[k][0])) / (yj - yi)); }
          xs.sort((p, q) => p - q);
          for (let q = 0; q + 1 < xs.length; q += 2) { const c0 = Math.max(0, Math.ceil(xs[q] - 0.5 - mc0)), c1 = Math.min(mw - 1, Math.floor(xs[q + 1] - 0.5 - mc0)); for (let c = c0; c <= c1; c++) mask[r * mw + c] = 1; }
        }
        for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
          const i = (py - win.r0) * bw + (px - win.c0), dx = rigid ? 0 : W.wx[i], dy = rigid ? 0 : W.wy[i];
          const c = Math.floor(px + 0.5 + dx / mmpp) - mc0, r = Math.floor(py + 0.5 + dy / mmpp) - mr0;
          if (c < 0 || r < 0 || c >= mw || r >= mh || !mask[r * mw + c]) continue;
          const y = (py + 0.5 - N / 2) * mmpp + dy;
          lab[i] = li; par[i] = 0; sid[i] = si; tags[i] = ti; ly[i] = Math.max(-127, Math.min(127, Math.round((127 * (y - ymid)) / yh)));
        }
      }
    });
    const out = { lab, par, ly, sid, tags, mmpp, region: sc.region, tableY, shapes: all, win, bw, bh, N, z };
    if (key) { cache.set(key, out); if (cache.size > 24) cache.delete(cache.keys().next().value); }
    return out;
  }
  PH.raster = raster;

  // -------------- Patología y elementos del caso en 3D --------------
  // variant.extras = [{scene, shapes, under, hz}]: formas 2D definidas en un corte con nombre que se extienden en z (hz = semialtura en mm).
  const BIG = new Set(['csf', 'hematoma', 'fatStrand', 'air', 'oralLeak', 'infarct', 'spleen', 'hemorrhage']);
  function hzOf(sh) {
    if (sh.hz) return sh.hz;
    const ext = sh.k === 'e' ? [Math.min(sh.rx, sh.ry), Math.max(sh.rx, sh.ry)] : (() => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of sh.pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [Math.min(b - a, d - c) / 2, Math.max(b - a, d - c) / 2]; })();
    if (sh.t === 'thrombus') return 10;
    if (sh.t === 'blush') return 8;
    if (sh.t === 'bone') return 2.5;
    if (sh.t === 'metal') return Math.max(3, ext[1]);
    if (BIG.has(sh.t)) return Math.max(15, Math.min(45, 0.6 * ext[1]));
    return Math.max(2, ext[0]);
  }
  function scaleShape(sh, f) {
    if (sh.k === 'e') return Object.assign({}, sh, { rx: sh.rx * f, ry: sh.ry * f });
    let cx = 0, cy = 0; for (const [x, y] of sh.pts) { cx += x; cy += y; } cx /= sh.pts.length; cy /= sh.pts.length;
    return Object.assign({}, sh, { pts: sh.pts.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]) });
  }
  function sceneExtras(z, v, under) {
    const out = [];
    if (!v || !v.extras) return out;
    for (const x of v.extras) {
      if (!!x.under !== !!under) continue;
      const sc = S[x.scene]; if (!sc) continue;
      const dz = z - sc.z;
      for (const sh of x.shapes) {
        const hz = x.hz || hzOf(sh); if (Math.abs(dz) >= hz) continue;
        const f = Math.sqrt(1 - (dz / hz) ** 2), ff = BIG.has(sh.t) ? Math.sqrt(f) : f;
        out.push(ff > 0.995 ? sh : scaleShape(sh, ff));
      }
    }
    return out;
  }
  /** Suavizado de Chaikin: redondea las esquinas de los polígonos de órganos */
  function chaikin(pts, it = 2) { let p = pts; for (let k = 0; k < it; k++) { const q = []; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; q.push([0.75 * x1 + 0.25 * x2, 0.75 * y1 + 0.25 * y2], [0.25 * x1 + 0.75 * x2, 0.25 * y1 + 0.75 * y2]); } p = q; } return p; }
  const shapeCache = new Map();
  function buildShapes(sceneId, v) {
    v = v || {};
    const ck = sceneId + '|' + JSON.stringify(v);
    if (shapeCache.has(ck)) return shapeCache.get(ck);
    const sc = scn(sceneId), base = sc.shapes(v);
    const under = sceneExtras(sc.z, v, true);
    let shapes = base.slice(0, 4).concat(under, base.slice(4), sceneExtras(sc.z, v, false));
    shapes = shapes.map((sh) => (sh.k === 'p' && sh.pts.length >= 5 && sh.pts.length < 40 && !sh.sharp ? Object.assign({}, sh, { pts: chaikin(sh.pts) }) : sh));
    if (v.occludeMCA) shapes = shapes.map((sh) => (sh.tag === 'mcaL' ? Object.assign({}, sh, { t: 'thrombus', tag: 'mcaOcc' }) : sh));
    const s = v.scale || 1, flip = v.prone ? -1 : 1;
    if (s !== 1 || flip !== 1) {
      shapes = shapes.map((sh) => sh.k === 'e'
        ? Object.assign({}, sh, { cx: sh.cx * s * flip, cy: sh.cy * s * flip, rx: sh.rx * s, ry: sh.ry * s })
        : Object.assign({}, sh, { pts: sh.pts.map(([x, y]) => [x * s * flip, y * s * flip]) }));
    }
    shapeCache.set(ck, shapes); if (shapeCache.size > 60) shapeCache.delete(shapeCache.keys().next().value);
    return shapes;
  }
  PH.buildShapes = buildShapes;
  PH.shape = { E, C, Pg, line };

  function blur(src, W, sigma, sigmaY, wrap) {
    const sy = sigmaY == null ? sigma : sigmaY;
    const kern = (sg) => { if (sg <= 0.05) return null; const rad = Math.ceil(sg * 2.5), k = []; let sum = 0; for (let i = -rad; i <= rad; i++) { const v = Math.exp(-(i * i) / (2 * sg * sg)); k.push(v); sum += v; } return { rad, k: k.map((v) => v / sum) }; };
    const kx = kern(sigma), ky = kern(sy);
    if (!kx && !ky) return Float32Array.from(src);
    const H = src.length / W; let cur = src;
    if (kx) {
      const out = new Float32Array(src.length), { rad, k } = kx;
      for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { let s = 0; for (let i = -rad; i <= rad; i++) { const xx = wrap ? (x + i + W) % W : x + i < 0 ? 0 : x + i >= W ? W - 1 : x + i; s += cur[o + xx] * k[i + rad]; } out[o + x] = s; } }
      cur = out;
    }
    if (ky) {
      const out = new Float32Array(src.length), { rad, k } = ky;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let i = -rad; i <= rad; i++) { const yy = wrap ? (y + i + H) % H : y + i < 0 ? 0 : y + i >= H ? H - 1 : y + i; s += cur[yy * W + x] * k[i + rad]; } out[y * W + x] = s; }
      cur = out;
    }
    return cur === src ? Float32Array.from(src) : cur;
  }
  PH.blur = blur;

  function gaussWhite(seed) {
    const r = rng(seed), a = new Float32Array(GRID * GRID);
    for (let i = 0; i < a.length; i += 2) { const u = Math.max(1e-9, r()), w = r(), m = Math.sqrt(-2 * Math.log(u)); a[i] = m * Math.cos(2 * Math.PI * w); a[i + 1] = m * Math.sin(2 * Math.PI * w); }
    return a;
  }
  function unit(b) { let m = 0; for (let i = 0; i < b.length; i++) m += b[i]; m /= b.length; let s = 0; for (let i = 0; i < b.length; i++) { b[i] -= m; s += b[i] * b[i]; } const k = 1 / Math.sqrt(s / b.length || 1); for (let i = 0; i < b.length; i++) b[i] *= k; return b; }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /** Campos de textura tisular (desviación típica 1) en una malla periódica: baja frecuencia, media, fina y bases de las crestas (septos, trabéculas, surcos) */
  let TX = null;
  function tex() {
    if (TX) return TX;
    TX = {
      low: unit(smoothField(404, 22 * PXS, true)), mid: unit(blur(gaussWhite(101), GRID, 0.6 * PXS, null, true)), m2: unit(blur(gaussWhite(202), GRID, 2.6 * PXS, null, true)),
      m3: unit(blur(gaussWhite(303), GRID, 0.95 * PXS, null, true)), mg: unit(blur(gaussWhite(505), GRID, 4.5 * PXS, null, true)),
    };
    return TX;
  }
  // distancia (mm) en la que cada textura se renueva a lo largo de z: la textura es continua entre cortes vecinos (y en los reformateos)
  const TXD = { low: 40, mid: 1.6, m2: 5, m3: 2.4, mg: 7 };
  const texOff = (name, k) => { const h = hashStr(name + ':' + k); return [h & (GRID - 1), (h >>> 11) & (GRID - 1)]; };
  /** Textura de la ventana de un corte a la altura z: mezcla continua (cos/sen) de dos realizaciones desplazadas */
  function texWin(z, win, N) {
    const X = tex(), bw = win.c1 - win.c0 + 1, bh = win.r1 - win.r0 + 1, n = bw * bh, M = GRID - 1, sc = GRID / N, out = {};
    for (const name of Object.keys(TXD)) {
      const u = z / TXD[name], k = Math.floor(u), f = u - k, w0 = Math.cos((f * Math.PI) / 2), w1 = Math.sin((f * Math.PI) / 2);
      const [ax, ay] = texOff(name, k), [bx, by] = texOff(name, k + 1), F = X[name], a = new Float32Array(n);
      for (let y = 0; y < bh; y++) {
        const yy = Math.floor((win.r0 + y) * sc), ra = ((yy + ay) & M) * GRID, rb = ((yy + by) & M) * GRID, o = y * bw;
        for (let x = 0; x < bw; x++) { const xx = Math.floor((win.c0 + x) * sc); a[o + x] = w0 * F[ra + ((xx + ax) & M)] + w1 * F[rb + ((xx + bx) & M)]; }
      }
      out[name] = a;
    }
    return out;
  }


  /** Ruido cuántico con la textura del TC: espectro (NPS) de banda media que depende del filtro y de ASiR-V, y rayado horizontal tenue */
  const noiseCache = new Map();
  function noiseField(seed, kern, asir) {
    const k = ((seed % 6) + 6) % 6, ab = Math.round((asir || 0) / 20), key = k + '|' + kern + '|' + ab;
    if (noiseCache.has(key)) return noiseCache.get(key);
    const g = ({ soft: 1.45, standard: 1.1, detail: 0.95, bone: 0.62, lung: 0.68 }[kern] || 1.1) * (1 + ab * 0.16);
    const w = gaussWhite(9000 + k * 17), a = blur(w, GRID, g, null, true), b = blur(w, GRID, g * 3.2, null, true);
    const hz = unit(blur(gaussWhite(7000 + k * 13), GRID, 4.5 * g, 0.55 * g, true));
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = a[i] - 0.72 * b[i];
    unit(out); for (let i = 0; i < out.length; i++) out[i] += 0.3 * hz[i]; unit(out);
    noiseCache.set(key, out); if (noiseCache.size > 30) noiseCache.delete(noiseCache.keys().next().value);
    return out;
  }

  /**
   * UH de cada píxel de un raster (sin filtro, artefactos ni ruido) en el instante t (s desde el inicio de la inyección o null).
   * o: {sim, kv, oral, rectal, colonCollapsed, fecalTag, injSide, variant, thickness}
   */
  function tissueHU(R, o, t) {
    const { lab, par, ly, sid, tags } = R, n = lab.length, hu = new Float32Array(n);
    const Tx = texWin(R.z, R.win, R.N), sc = GRID / R.N;
    const sim = o.sim;
    const kvf = ST.physics.iodineKvFactor(o.kv || 120);
    const at = (name) => (sim && t != null && t >= 0 ? ST.physics.at(sim.curves[name], t) : 0);
    const cv = {};
    for (const k of labelIds) {
      const tt = T[k]; let e = 0;
      if (tt.c && sim) {
        if (tt.c === 'spleen') e = 0; // especial
        else if (tt.c === 'veinR') e = at(o.injSide === 'R' || o.injSide === 'B' ? 'svc' : 'ivcSup');
        else if (tt.c === 'veinL') e = at(o.injSide === 'L' || o.injSide === 'B' ? 'svc' : 'ivcSup');
        else e = at(tt.c) * (tt.k || 1);
      }
      cv[k] = e * kvf;
    }
    const spF = at('spleenFast') * kvf, spS = at('spleenSlow') * kvf;
    const oral = o.oral || 'none';
    const oralHU = oral === 'positive' ? 260 : oral === 'water' ? 5 : oral === 'iodinated' ? 300 : null;
    const pvF = Math.min(1, ((o.variant && o.variant.lesionSize) || 15) / (1.5 * Math.max(0.6, o.thickness || 5)));
    const thinF = Math.sqrt(Math.min(2.5, 2.5 / Math.max(0.625, o.thickness || 5))); // la textura fina se ve más en cortes finos
    const shR = (si) => { const sh = R.shapes[si], u = sh && sh.uid != null ? sh.uid : si; let a = Math.imul(u + 1, 2654435761) ^ 0x5bd1e995; a = Math.imul(a ^ (a >>> 15), 2246822519); return ((a ^ (a >>> 13)) >>> 0) / 4294967296; };
    const z = R.z;
    for (let i = 0; i < n; i++) {
      const name = labelIds[lab[i]], tt = T[name];
      const x = (R.win.c0 + (i % R.bw)) * sc, y = (R.win.r0 + ((i / R.bw) | 0)) * sc;
      const lo = Tx.low[i], mi = Tx.mid[i] * thinF;
      let v = tt.hu + cv[name];
      switch (name) {
        case 'fat': v += 4 * lo - 3 + Math.pow(Math.max(0, 1 - Math.abs(Tx.m2[i]) / 1.2), 16) * 85; break; // septos fibrosos y vasos finos
        case 'muscle': v += 3 * lo + 2.5 * mi - Math.pow(Math.max(0, 1 - Math.abs(Tx.m3[i]) / 1.2), 22) * 70; break; // estrías de grasa intramuscular
        case 'liver': case 'kcortex': case 'kmed': case 'myocard': v += 2.5 * lo + 1.5 * mi; break;
        case 'pancreas': v += 3 * lo + 2 * mi - Math.pow(Math.max(0, 1 - Math.abs(Tx.m3[i]) / 1.2), 9) * 55; break; // lobulación grasa
        case 'lung': v += 30 * (ly[i] / 127 + 1) + 14 * mi; break; // gradiente gravitacional (zonas declives más densas)
        case 'bone': case 'teeth': v += 110 * mi + 60 * lo; break;
        case 'densebone': v += 120 * mi; break;
        case 'marrow': case 'diploe': v = (name === 'diploe' ? 300 : 150) + 560 * smooth(0.5, 0.92, Math.max(0, 1 - Math.abs(Tx.m3[i]) / 1.2)) + 30 * mi; break; // trabéculas
        case 'cerebrum': {
          const d = par[i] / 255, sh = R.shapes[sid[i]], wm = sh.wm || 0.9;
          const g = sh.folia ? Math.abs(Tx.m2[i]) : Math.abs(Tx.mg[i]), zone = sh.folia ? 0.2 : 0.7, deep = Math.max(0, Math.min(1, (d - zone) / (0.97 - zone)));
          if (d > 0.975 || (d > zone && g < (sh.folia ? 0.17 : 0.14) * (0.35 + 0.65 * deep))) v = T.csf.hu + 2 * mi; // surcos con LCR
          else if (d > 0.94 || (d > zone - 0.05 && g < (sh.folia ? 0.45 : 0.38)) || d > wm + 0.05 * lo) v = T.gray.hu + cv.gray + 1.5 * lo + 1.2 * mi; // corteza
          else v = T.white.hu + cv.white + 1.2 * lo + 1.2 * mi; // sustancia blanca
          break;
        }
        case 'spleen': { const pat = 0.5 + 0.5 * Math.sin((x / PXS) * 0.55 + Math.sin((y / PXS) * 0.35 + z * 0.12) * 2.2 + z * 0.2); v = tt.hu + spS + (spF - spS) * pat * 1.6 + 2.5 * lo; break; }
        case 'bladder': { const d = par[i] / 255; v = tt.hu + cv.bladder * Math.min(2.2, Math.pow(Math.max(0, d), 2.2) * 3) + 2 * mi; break; }
        case 'stomachLumen': case 'bowelLumen': {
          const sh = R.shapes[sid[i]], yl = ly[i] / 127;
          v = (oralHU != null && (name === 'stomachLumen' || tags[i])) ? oralHU + 6 * mi : 14 + 4 * mi;
          const lvl = name === 'stomachLumen' ? -0.45 : sh.gas ? -0.2 + shR(sid[i]) * 0.35 : -9;
          if (yl < lvl) v = -985 + 8 * mi; // nivel hidroaéreo
          break;
        }
        case 'colonLumen': {
          if (o.rectal === 'positive') v = 300 + 8 * mi;
          else if (o.colonCollapsed) v = 12 + 4 * mi;
          else { v = -975 + 10 * mi; if (ly[i] / 127 > 0.62 + 0.3 * shR(sid[i])) v = o.fecalTag ? 380 + 10 * mi : 14 + 4 * mi; } // restos líquidos declives
          break;
        }
        case 'feces': { const base = o.fecalTag ? 380 : 28; v = base + 10 * mi + (-930 - base) * smooth(0.95, 1.45, Tx.mid[i]); break; } // heces con burbujas de gas
        case 'oralLeak': v = oralHU != null && oral !== 'water' ? oralHU : 20; break;
        case 'hemangioma': {
          const fill = Math.pow(ST.physics.smoothstep(18, 420, t == null ? -1 : t), 0.7), ang = Math.atan2(y, x);
          const filled = sim && t != null && par[i] / 255 > 1 - fill * (0.85 + 0.15 * Math.sin(ang * 40));
          v = tt.hu + (filled ? Math.max(at('hemangioma'), 0.85 * at('aortaAbd') * (1 - ST.physics.smoothstep(60, 200, t))) * kvf : 0);
          break;
        }
        case 'blush': { const grow = sim && t != null ? ST.physics.smoothstep(15, 120, t) : 0; v = par[i] / 255 < 0.35 + 0.65 * grow ? tt.hu + cv.blush : 55; break; }
        default: if (tt.tex) v += mi * tt.tex * 0.25;
      }
      if (tt.lesion) { const host = 50; v = host + (v - host) * pvF; }
      hu[i] = v;
    }
    return hu;
  }

  /**
   * Calcula el mapa de UH de un corte axial.
   * opts: {scene, variant, fov, t (s desde inicio de inyección o null), sim, kv, sigma, kernel, asir, thickness, seed, artifacts:{...}, oral, prone, sfov, shiftY}
   */
  PH.computeHU = function (o) {
    const sc = scn(o.scene);
    const fov = o.fov || sc.fov;
    const R = raster(o.scene, o.variant || {}, fov);
    const lab = R.lab, tags = R.tags, hu = tissueHU(R, o, o.t);
    const n = GRID * GRID, M = GRID - 1, mmpp = R.mmpp;
    // Filtro de reconstrucción (kernel): resolución espacial en mm y realce de bordes en hueso/pulmón
    const kern = o.kernel || 'standard';
    const kb = { soft: 0.95, standard: 0.62, detail: 0.5, bone: 0.3, lung: 0.36 }[kern] || 0.62;
    let img = blur(hu, GRID, Math.hypot(0.65, kb / mmpp));
    if (kern === 'bone' || kern === 'lung') { const b2 = blur(img, GRID, 1.1 / mmpp); for (let i = 0; i < n; i++) img[i] = img[i] + 0.9 * (img[i] - b2[i]); }

    // Artefactos
    const A = o.artifacts || {};
    const cx = GRID / 2, cy = GRID / 2 + (o.shiftY || 0) / mmpp;
    if (A.streakSources && A.streakSources.length) {
      for (const s of A.streakSources) {
        const sx = s.x / mmpp + GRID / 2, sy = s.y / mmpp + GRID / 2, r2 = rng(s.seed || 7), sw = 1.6 * PXS, srange = (s.range || 90) * PXS;
        const nb = 26, ang = []; for (let j = 0; j < nb; j++) ang.push([r2() * Math.PI, (r2() < 0.5 ? -1 : 1) * (0.5 + r2())]);
        for (let i = 0; i < n; i++) {
          const x = i % GRID, y = (i / GRID) | 0, dx = x - sx, dy = y - sy, d = Math.hypot(dx, dy);
          if (d < 2 * PXS) continue;
          const th = Math.atan2(dy, dx); let acc = 0;
          for (const [a0, sg] of ang) { const dd = Math.abs(Math.sin(th - a0)) * d; if (dd < sw) acc += sg * (1 - dd / sw); }
          img[i] += acc * s.strength * Math.exp(-d / srange);
        }
      }
    }
    if (A.darkBand) {
      const [p1, p2, st] = A.darkBand; const x1 = p1[0] / mmpp + GRID / 2, y1 = p1[1] / mmpp + GRID / 2, x2 = p2[0] / mmpp + GRID / 2, y2 = p2[1] / mmpp + GRID / 2;
      const L = Math.hypot(x2 - x1, y2 - y1);
      for (let i = 0; i < n; i++) {
        const x = i % GRID, y = (i / GRID) | 0; const tpar = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / (L * L);
        if (tpar < 0 || tpar > 1) continue; const px = x1 + tpar * (x2 - x1), py = y1 + tpar * (y2 - y1); const d = Math.hypot(x - px, y - py);
        if (d < 7 * PXS) img[i] -= st * (1 - d / (7 * PXS));
      }
    }
    if (A.photonStarvation) {
      const r3 = rng(99); const rows = new Float32Array(GRID); for (let y = 0; y < GRID; y++) rows[y] = (r3() * 2 - 1) * (y % 2 ? 1 : 0.8);
      const sm = blur(rows, GRID, 0.4 * PXS);
      for (let i = 0; i < n; i++) { const x = i % GRID, y = (i / GRID) | 0; if (img[i] < -700) continue; img[i] += sm[y] * A.photonStarvation * (0.5 + 0.5 * Math.cos(((x - GRID / 2) / GRID) * Math.PI)); }
    }
    if (A.ring) {
      const radii = [18, 33, 47, 71].map((r) => r * PXS);
      for (let i = 0; i < n; i++) { const x = i % GRID, y = (i / GRID) | 0, d = Math.hypot(x - GRID / 2, y - GRID / 2); for (const r of radii) { const dd = Math.abs(d - r); if (dd < 1.2 * PXS) img[i] += (Math.round(r / PXS) % 2 ? 1 : -1) * A.ring * (1 - dd / (1.2 * PXS)); } }
    }
    if (A.motion) {
      const sh = Math.round(A.motion * PXS), copy = Float32Array.from(img);
      for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const i = y * GRID + x; const yy = Math.min(GRID - 1, y + sh); img[i] = 0.55 * copy[i] + 0.45 * copy[yy * GRID + x]; }
      const r4 = rng(5); for (let k = 0; k < 6; k++) { const yy = (r4() * GRID) | 0; for (let x = 0; x < GRID; x++) img[yy * GRID + x] += (r4() - 0.5) * 120; }
    }
    // Ruido cuántico (textura dependiente del filtro y de ASiR-V)
    const sigma = o.sigma || 0;
    if (sigma > 0) {
      const nf = noiseField(o.seed || 1, kern, o.asir), sd = Math.abs(o.seed || 1), so = (sd * 131) & M, so2 = (sd * 71) & M;
      for (let i = 0; i < n; i++) { const x = i % GRID, y = (i / GRID) | 0; const per = o.offCenter ? 1 + 0.6 * (Math.hypot(x - cx, y - cy) / GRID) : 1; img[i] += nf[((y + so2) & M) * GRID + ((x + so) & M)] * sigma * per; }
    }
    // SFOV: fuera del campo de medida no hay datos; truncamiento
    if (o.sfov && o.sfov < fov) {
      const rr = o.sfov / 2 / mmpp; let truncated = false;
      for (let i = 0; i < n; i++) { const x = i % GRID, y = (i / GRID) | 0; const d = Math.hypot(x - GRID / 2, y - GRID / 2); if (d > rr) { if (hu[i] > -500) truncated = true; img[i] = -1000; } }
      if (truncated) for (let i = 0; i < n; i++) { const x = i % GRID, y = (i / GRID) | 0; const d = Math.hypot(x - GRID / 2, y - GRID / 2); if (d <= rr && d > rr - 10 * PXS && img[i] > -900) img[i] += 420 * (1 - (rr - d) / (10 * PXS)); }
    }
    // Desplazamiento vertical (paciente fuera del isocentro)
    if (o.shiftY) {
      const s = Math.round(o.shiftY / mmpp), copy = Float32Array.from(img);
      for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const yy = y - s; img[y * GRID + x] = yy >= 0 && yy < GRID ? copy[yy * GRID + x] : -1000; }
    }
    if (o.mirror) { const copy = Float32Array.from(img); for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) img[y * GRID + x] = copy[y * GRID + (GRID - 1 - x)]; }
    return { hu: img, mmpp, fov, labels: lab, tags, tagNames, raw: hu, z: sc.z };
  };

  // -------------- Reconstrucción volumétrica y posprocesado (MPR, MIP, MinIP, VR) --------------
  const VCLS = (() => { // clase de cada tejido para el render volumétrico: 1 hueso/metal, 2 vaso o vía excretora con contraste, 3 partes blandas, 0 transparente
    const c = new Uint8Array(labelIds.length).fill(3);
    labelIds.forEach((k, i) => {
      if (['air', 'mattress', 'table', 'colonLumen', 'lung'].includes(k)) c[i] = 0;
      else if (['bone', 'densebone', 'marrow', 'diploe', 'teeth', 'metal', 'stone'].includes(k)) c[i] = 1;
      else if (T[k].c && /aorta|carotid|iliac|femoral|popliteal|cerebral|^pa$|heart|svc|vein|ivc|^pv$|^hv$|sinus|pelvisRenal|bladder|blush|falseLumen/.test(T[k].c)) c[i] = 2;
      else if (['urine', 'bladder', 'lungVessel', 'mesA', 'mesV', 'jugular', 'iliacV', 'oralLeak', 'extravasado'].includes(k)) c[i] = 2;
    });
    return c;
  })();
  /**
   * Volumen del estudio (para reformateos y 3D): matriz N×N por corte, cortes cada dz mm (paciente) entre z0 y z1.
   * o: {z0, z1 (mm del paciente), hs (talla/175), fov, N, dz, variant, sim, tAt(zPaciente) → t, kv, oral, ...; onProgress(f), isCancelled()}
   */
  PH.buildVolume = async function (o) {
    const N = o.N || 256, fov = o.fov, dz = o.dz || 2, z0 = Math.min(o.z0, o.z1), z1 = Math.max(o.z0, o.z1);
    const nz = Math.max(2, Math.round((z1 - z0) / dz) + 1), nn = N * N;
    const hu = new Int16Array(nn * nz), lab = new Uint8Array(nn * nz);
    let last = Date.now();
    for (let k = 0; k < nz; k++) {
      const zP = z0 + k * dz, zr = zP / (o.hs || 1);
      const R = raster('z:' + Math.round(zr * 100) / 100, o.variant || {}, fov, null, N);
      const t = o.tAt ? o.tAt(zP) : null;
      const h = tissueHU(R, Object.assign({}, o, { thickness: Math.max(1.25, dz) }), t);
      for (let i = 0; i < nn; i++) { hu[k * nn + i] = Math.max(-1024, Math.min(3071, Math.round(h[i]))); lab[k * nn + i] = R.lab[i]; }
      if (Date.now() - last > 40) { if (o.onProgress) o.onProgress(k / nz); await new Promise((r) => setTimeout(r, 0)); last = Date.now(); if (o.isCancelled && o.isCancelled()) return null; }
    }
    if (o.onProgress) o.onProgress(1);
    return { hu, lab, N, nz, dz, z0, z1, fov, mmpp: fov / N, prone: !!(o.variant && o.variant.prone) };
  };
  /**
   * Plano reformateado del volumen. o: {plane: 'cor'|'sag', pos (mm: y del plano coronal, x del sagital), slab (mm), mode: 'avg'|'mip'|'minip', sigma, seed, kernel}
   * Devuelve {hu, W, H, pxW (mm por píxel en horizontal), pxH (mm por píxel en vertical)}
   */
  PH.reformatPlane = function (V, o) {
    const N = V.N, nn = N * N, mm = V.mmpp;
    if (o.plane === 'ax') { // placa axial (MIP/MinIP de pulmón y vía aérea): combina los cortes del volumen alrededor de z = pos
      const kc = Math.round((o.pos - V.z0) / V.dz), hk = Math.max(0, Math.round((o.slab || 0) / 2 / V.dz)), k0 = Math.max(0, kc - hk), k1 = Math.min(V.nz - 1, kc + hk), mode = o.mode || 'avg';
      const out = new Float32Array(nn);
      for (let i = 0; i < nn; i++) { let acc = mode === 'mip' ? -2000 : mode === 'minip' ? 5000 : 0; for (let k = k0; k <= k1; k++) { const v = V.hu[k * nn + i]; if (mode === 'mip') { if (v > acc) acc = v; } else if (mode === 'minip') { if (v < acc) acc = v; } else acc += v; } out[i] = mode === 'avg' ? acc / (k1 - k0 + 1) : acc; }
      if (o.sigma > 0) { const nf = noiseField(o.seed || 1, o.kernel || 'standard', o.asir), M = GRID - 1, sx = GRID / N, red = mode === 'avg' ? Math.sqrt(Math.max(1, ((k1 - k0 + 1) * V.dz) / Math.max(0.625, o.thickness || 1.25))) : 1.6; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] += (nf[(Math.floor(y * sx) & M) * GRID + (Math.floor(x * sx) & M)] * o.sigma) / red; }
      return { hu: out, W: N, H: N, pxW: mm, pxH: mm };
    }
    const H = V.nz, W = N;
    const c = Math.round(o.pos / mm + N / 2), half = Math.max(0, Math.round((o.slab || 0) / 2 / mm));
    const a = Math.max(0, c - half), b = Math.min(N - 1, c + half), mode = o.mode || 'avg';
    const out = new Float32Array(W * H);
    for (let k = 0; k < H; k++) {
      const base = k * nn;
      for (let u = 0; u < W; u++) {
        let acc = mode === 'mip' ? -2000 : mode === 'minip' ? 5000 : 0, cnt = 0;
        for (let s = a; s <= b; s++) {
          const v = o.plane === 'cor' ? V.hu[base + s * N + u] : V.hu[base + u * N + s];
          if (mode === 'mip') { if (v > acc) acc = v; } else if (mode === 'minip') { if (v < acc) acc = v; } else { acc += v; cnt++; }
        }
        out[k * W + u] = mode === 'avg' ? acc / Math.max(1, cnt) : acc;
      }
    }
    // ruido de la reconstrucción (correlacionado como en el corte axial; se reduce al promediar un grosor mayor)
    if (o.sigma > 0) {
      const nf = noiseField(o.seed || 1, o.kernel || 'standard', o.asir), M = GRID - 1, red = mode === 'avg' ? Math.sqrt(Math.max(1, (b - a + 1) * mm / Math.max(0.625, o.thickness || 1.25))) : 1.6;
      const sx = GRID / W;
      for (let k = 0; k < H; k++) { const rr = ((Math.round(k * V.dz / mm) + (o.seed || 1) * 37) & M) * GRID; for (let u = 0; u < W; u++) out[k * W + u] += (nf[rr + (Math.floor(u * sx) & M)] * o.sigma) / red; }
    }
    return { hu: out, W, H, pxW: mm, pxH: V.dz };
  };
  /** Pinta un plano reformateado (orientación: cabeza arriba) respetando la proporción en mm */
  PH.drawPlane = function (canvas, P, ww, wl, opts = {}) {
    const off = document.createElement('canvas'); off.width = P.W; off.height = P.H;
    const octx = off.getContext('2d'), id = octx.createImageData(P.W, P.H), lo = wl - ww / 2, sc = 255 / Math.max(1, ww);
    for (let i = 0; i < P.hu.length; i++) { let g = (P.hu[i] - lo) * sc; g = g < 0 ? 0 : g > 255 ? 255 : g; const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = g; id.data[j + 3] = 255; }
    octx.putImageData(id, 0, 0);
    const ctx = canvas.getContext('2d'), Wc = canvas.width, Hc = canvas.height, wmm = P.W * P.pxW, hmm = P.H * P.pxH, k = Math.min(Wc / wmm, Hc / hmm) * (opts.zoom || 1);
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, Wc, Hc); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, (Wc - wmm * k) / 2, (Hc - hmm * k) / 2, wmm * k, hmm * k); ctx.restore();
    return { x0: (Wc - wmm * k) / 2, y0: (Hc - hmm * k) / 2, k };
  };
  /**
   * Render volumétrico (VR) por trazado de rayos ortográfico con composición frontal y sombreado por gradiente.
   * o: {angle (grados; 0 = vista anterior), preset: 'hueso'|'vascular'|'piel'}
   */
  PH.renderVR = function (canvas, V, o = {}) {
    const N = V.N, nn = N * N, mm = V.mmpp, H = V.nz, W = N, th = ((o.angle || 0) * Math.PI) / 180;
    const dx = Math.sin(th), dy = Math.cos(th), ex = Math.cos(th), ey = -Math.sin(th);
    const img = new Uint8ClampedArray(W * H * 4), preset = o.preset || 'hueso';
    const cls = VCLS;
    const opac = (c, v) => {
      if (c === 0) return 0;
      if (preset === 'piel') return v > -350 ? 0.9 : 0;
      if (c === 1) return v < 170 ? 0 : Math.min(0.95, (v - 170) / 220) * (preset === 'vascular' ? 0.22 : 1);
      if (c === 2) return v < 150 ? 0 : Math.min(0.95, (v - 150) / 140);
      return 0;
    };
    const colr = (c, v) => (preset === 'piel' ? [0.86, 0.68, 0.58] : c === 1 ? (v > 2000 ? [0.85, 0.9, 1] : [0.93, 0.87, 0.74]) : [0.86, 0.22, 0.16]);
    const sample = (k, x, y) => { const ix = Math.round(x / mm + N / 2), iy = Math.round(y / mm + N / 2); if (ix < 0 || iy < 0 || ix >= N || iy >= N) return null; return k * nn + iy * N + ix; };
    const huAt = (k, ix, iy) => (ix < 0 || iy < 0 || ix >= N || iy >= N || k < 0 || k >= H ? -1000 : V.hu[k * nn + iy * N + ix]);
    const half = (N / 2) * mm * 1.42, step = mm * 0.9;
    for (let k = 0; k < H; k++) for (let u = 0; u < W; u++) {
      const us = (u + 0.5 - W / 2) * mm, sx = us * ex - half * dx, sy = us * ey - half * dy;
      let r = 0, g = 0, b = 0, A = 0;
      for (let s = 0; s < 2 * half && A < 0.96; s += step) {
        const x = sx + s * dx, y = sy + s * dy, idx = sample(k, x, y); if (idx == null) continue;
        const c = cls[V.lab[idx]]; if (!c) continue;
        const v = V.hu[idx], al = opac(c, v); if (al <= 0) continue;
        const ix = Math.round(x / mm + N / 2), iy = Math.round(y / mm + N / 2);
        let gx = huAt(k, ix + 1, iy) - huAt(k, ix - 1, iy), gy = huAt(k, ix, iy + 1) - huAt(k, ix, iy - 1), gz = (huAt(k - 1, ix, iy) - huAt(k + 1, ix, iy)) * (mm / V.dz);
        const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
        const nd = Math.abs(gx * dx + gy * dy), lam = nd * 0.75 + Math.max(0, gz) * 0.15, shade = 0.22 + 0.78 * lam, spec = Math.pow(nd, 24) * 0.22;
        const [cr, cg, cb] = colr(c, v), w = (1 - A) * al;
        r += w * (cr * shade + spec); g += w * (cg * shade + spec); b += w * (cb * shade + spec); A += w;
      }
      const j = (k * W + u) * 4; img[j] = r * 255; img[j + 1] = g * 255; img[j + 2] = b * 255; img[j + 3] = 255;
    }
    const off = document.createElement('canvas'); off.width = W; off.height = H; off.getContext('2d').putImageData(new ImageData(img, W, H), 0, 0);
    const ctx = canvas.getContext('2d'), Wc = canvas.width, Hc = canvas.height, wmm = W * mm, hmm = H * V.dz, kk = Math.min(Wc / wmm, Hc / hmm);
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, Wc, Hc); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, (Wc - wmm * kk) / 2, (Hc - hmm * kk) / 2, wmm * kk, hmm * kk); ctx.restore();
  };

  /** Pinta un mapa de UH en un canvas con ventana */
  PH.draw = function (canvas, huMap, ww, wl, opts = {}) {
    const off = PH._off || (PH._off = document.createElement('canvas'));
    off.width = GRID; off.height = GRID;
    const octx = off.getContext('2d'); const id = octx.createImageData(GRID, GRID);
    const lo = wl - ww / 2, hi = wl + ww / 2, sc = 255 / Math.max(1, hi - lo);
    const h = huMap.hu;
    for (let i = 0; i < h.length; i++) { let g = (h[i] - lo) * sc; g = g < 0 ? 0 : g > 255 ? 255 : g; const j = i * 4; id.data[j] = id.data[j + 1] = id.data[j + 2] = g; id.data[j + 3] = 255; }
    octx.putImageData(id, 0, 0);
    const ctx = canvas.getContext('2d');
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const z = opts.zoom || 1, W = canvas.width * z, H = canvas.height * z;
    ctx.drawImage(off, (canvas.width - W) / 2 + (opts.panX || 0), (canvas.height - H) / 2 + (opts.panY || 0), W, H);
    ctx.restore();
  };

  /** ROI circular: media y DE */
  PH.roi = function (huMap, px, py, rpx) {
    let s = 0, s2 = 0, c = 0;
    for (let y = Math.floor(py - rpx); y <= py + rpx; y++) for (let x = Math.floor(px - rpx); x <= px + rpx; x++) {
      if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue; if ((x - px) ** 2 + (y - py) ** 2 > rpx * rpx) continue;
      const v = huMap.hu[y * GRID + x]; s += v; s2 += v * v; c++;
    }
    const m = c ? s / c : 0; return { mean: m, sd: c ? Math.sqrt(Math.max(0, s2 / c - m * m)) : 0, n: c };
  };
  PH.tagAt = function (huMap, px, py) { const i = Math.floor(py) * GRID + Math.floor(px); return { tag: tagNames[huMap.tags[i]], tissue: labelIds[huMap.labels[i]] }; };
  PH.findTag = function (sceneId, variant, tag) {
    const sc = scn(sceneId); const shapes = buildShapes(sceneId, variant || {});
    const sh = shapes.find((s) => s.tag === tag || s.t === tag); if (!sh) return null;
    const mmpp = (arguments[3] || sc.fov) / GRID; const cx = sh.k === 'e' ? sh.cx : sh.pts.reduce((a, p) => a + p[0], 0) / sh.pts.length, cy = sh.k === 'e' ? sh.cy : sh.pts.reduce((a, p) => a + p[1], 0) / sh.pts.length;
    return { x: cx / mmpp + GRID / 2, y: cy / mmpp + GRID / 2, r: sh.k === 'e' ? Math.min(sh.rx, sh.ry) / mmpp : 4 };
  };

  // -------------- Topograma (escanograma AP) --------------
  /**
   * Topograma real: proyección (suma de la atenuación) del paciente virtual, AP o lateral, construida corte a corte.
   * o: {zFrom, zTo (mm del paciente), hs, variant, lateral, kv, noise, onProgress(f), isCancelled()}
   * Dibuja en canvas con la misma escala vertical y horizontal que drawTopogram (px/mm = alto / rango).
   */
  PH.topogram = async function (canvas, o) {
    const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    const zf = o.zFrom, zt = o.zTo, sc = H / (zt - zf), hs = o.hs || 1, half = W / 2 / sc;
    const fov = Math.max(2 * half + 20, 440), N = Math.max(96, Math.min(224, Math.round(fov / Math.max(1.6, 1 / sc))));
    const mm = fov / N, dzs = Math.max(2, (zt - zf) / 280), nS = Math.ceil((zt - zf) / dzs) + 1;
    const proj = new Float32Array(nS * N), done = new Uint8Array(nS), v = o.variant || {};
    const id = ctx.createImageData(W, H), rnd = rng((o.seed || 7) * 7919);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const den = (zt / hs < 270 ? 22 : 30) * (o.lateral ? 1.5 : 1); // escala de grises según el espesor esperado (cabeza / cuerpo, AP / lateral)
    const gray = (P) => { const u = (P - 3) / den; return u <= 0 ? 0 : 255 * Math.pow(Math.min(1.08, u), 1.1); }; // P: espesor equivalente de agua (cm)
    let rowDone = 0, last = Date.now();
    const paintRows = (upTo) => {
      for (let py = rowDone; py < upTo; py++) {
        const fz = ((py + 0.5) / sc) / dzs, k0 = Math.min(nS - 1, Math.floor(fz)), k1 = Math.min(nS - 1, k0 + 1), w = fz - k0;
        for (let px = 0; px < W; px++) {
          const u = ((px + 0.5 - W / 2) / sc) / mm + N / 2, j0 = Math.floor(u), f = u - j0;
          const at = (k) => (j0 < 0 || j0 >= N - 1 ? 0 : proj[k * N + j0] * (1 - f) + proj[k * N + j0 + 1] * f);
          let g = gray(at(k0) * (1 - w) + at(k1) * w) + (rnd() + rnd() + rnd() - 1.5) * (o.noise || 12) * 0.9;
          g = g < 0 ? 0 : g > 255 ? 255 : g;
          const i = (py * W + px) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = g; id.data[i + 3] = 255;
        }
      }
      if (upTo > rowDone) ctx.putImageData(id, 0, 0, 0, rowDone, W, upTo - rowDone);
      rowDone = Math.max(rowDone, upTo);
    };
    for (let k = 0; k < nS; k++) {
      const zP = zf + k * dzs, zr = zP / hs;
      const R = raster('z:' + Math.round(zr * 100) / 100, v, fov, null, N);
      const huS = tissueHU(R, { kv: o.kv || 120, thickness: 5, oral: o.oral, injSide: 'R' }, null);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const hu = huS[y * N + x], mu = hu <= -1000 ? 0 : (1 + hu / 1000) * (hu > 300 ? 1 + (hu - 300) / 2600 : 1); // el hueso atenúa algo más que su densidad electrónica
        if (o.lateral) proj[k * N + y] += (mu * mm) / 10; else proj[k * N + x] += (mu * mm) / 10;
      }
      done[k] = 1;
      if (Date.now() - last > 30 || k === nS - 1) {
        paintRows(Math.min(H, Math.floor((k * dzs) * sc)));
        if (o.onProgress) o.onProgress(k / (nS - 1));
        await new Promise((r) => setTimeout(r, 0)); last = Date.now();
        if (o.isCancelled && o.isCancelled()) return false;
      }
    }
    paintRows(H);
    return true;
  };
  PH.drawTopogram = function (canvas, o) {
    // o: {zFrom, zTo (mm visibles), armsUp, female, height, kv, noise, lateral}
    const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
    const zf = o.zFrom, zt = o.zTo, sc = H / (zt - zf), hs = (o.height || 175) / 175, ws = o.ws || 1;
    const Y = (z) => (z * hs - zf) * sc, X = (x) => W / 2 + x * sc * ws;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    const fill = (a) => (ctx.fillStyle = `rgba(235,235,235,${a})`);
    const ell = (x, z, rx, rz, a) => { fill(a); ctx.beginPath(); ctx.ellipse(X(x), Y(z), rx * sc * ws, rz * sc * hs, 0, 0, Math.PI * 2); ctx.fill(); };
    const rect = (x, z, w, h, a) => { fill(a); ctx.fillRect(X(x - w / 2), Y(z), w * sc * ws, h * sc * hs); };
    // partes blandas
    ell(0, 105, 78, 110, 0.32); rect(0, 170, 95, 90, 0.34);
    fill(0.36); ctx.beginPath(); ctx.moveTo(X(-60), Y(250)); ctx.quadraticCurveTo(X(-200), Y(270), X(-170), Y(420)); ctx.lineTo(X(-165), Y(700)); ctx.quadraticCurveTo(X(-185), Y(820), X(-170), Y(900)); ctx.lineTo(X(170), Y(900)); ctx.quadraticCurveTo(X(185), Y(820), X(165), Y(700)); ctx.lineTo(X(170), Y(420)); ctx.quadraticCurveTo(X(200), Y(270), X(60), Y(250)); ctx.closePath(); ctx.fill();
    rect(-80, 880, 130, 900, 0.36); rect(80, 880, 130, 900, 0.36);
    if (o.armsUp) { rect(-110, -260, 55, 520, 0.3); rect(110, -260, 55, 520, 0.3); }
    else { rect(-215, 280, 55, 520, 0.3); rect(215, 280, 55, 520, 0.3); }
    // pulmones (radiotransparentes)
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.beginPath(); ctx.ellipse(X(-75), Y(395), 62 * sc, 135 * sc * hs, 0.05, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(X(78), Y(405), 60 * sc, 140 * sc * hs, -0.05, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.ellipse(X(75), Y(505), 28 * sc, 18 * sc * hs, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(X(-8), Y(230), 16 * sc, 130 * sc * hs);
    ctx.globalCompositeOperation = 'source-over';
    // corazón e hígado
    ell(18, 440, 70, 55, 0.18); ell(-60, 520, 95, 55, 0.12);
    // diafragma
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X(-75), Y(530), 70 * sc, 60 * sc * hs, 0, Math.PI, 2 * Math.PI); ctx.stroke(); ctx.beginPath(); ctx.ellipse(X(78), Y(545), 66 * sc, 58 * sc * hs, 0, Math.PI, 2 * Math.PI); ctx.stroke();
    // huesos
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(2, 7 * sc); ctx.beginPath(); ctx.ellipse(X(0), Y(105), 72 * sc, 102 * sc * hs, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(1.5, 4 * sc); ctx.beginPath(); ctx.ellipse(X(0), Y(150), 45 * sc, 30 * sc * hs, 0, 0.1, Math.PI - 0.1); ctx.stroke();
    for (let z = 160; z < 880; z += z < 250 ? 18 : z < 540 ? 24 : 34) { const w = z < 250 ? 26 : z < 540 ? 34 : 46; rect(0, z, w, z < 250 ? 14 : z < 540 ? 19 : 28, 0.6); }
    ctx.lineWidth = Math.max(1, 3.5 * sc); ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 10; i++) { const z = 275 + i * 26; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(s * 14), Y(z)); ctx.quadraticCurveTo(X(s * 150), Y(z - 30 + i * 4), X(s * 135), Y(z + 50 + i * 3)); ctx.stroke(); } }
    ctx.lineWidth = Math.max(2, 6 * sc); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(s * 20), Y(262)); ctx.lineTo(X(s * 135), Y(250)); ctx.stroke(); }
    fill(0.55); ctx.beginPath(); ctx.moveTo(X(-40), Y(700)); ctx.quadraticCurveTo(X(-160), Y(690), X(-140), Y(790)); ctx.lineTo(X(-60), Y(830)); ctx.lineTo(X(-20), Y(800)); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X(40), Y(700)); ctx.quadraticCurveTo(X(160), Y(690), X(140), Y(790)); ctx.lineTo(X(60), Y(830)); ctx.lineTo(X(20), Y(800)); ctx.closePath(); ctx.fill();
    ell(-98, 840, 24, 24, 0.7); ell(98, 840, 24, 24, 0.7); rect(-30, 860, 40, 16, 0.55); rect(30, 860, 40, 16, 0.55);
    rect(-95, 860, 30, 450, 0.6); rect(95, 860, 30, 450, 0.6); rect(-90, 1320, 28, 330, 0.55); rect(90, 1320, 28, 330, 0.55);
    // gas intestinal
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,0.35)'; const r = rng(17);
    for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.ellipse(X(-110 + r() * 220), Y(590 + r() * 220), (8 + r() * 14) * sc, (6 + r() * 10) * sc, r() * 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    if (o.necklace) { ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, 3 * sc); ctx.beginPath(); ctx.ellipse(X(0), Y(250), 55 * sc, 45 * sc, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
    if (o.hipProsthesis) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(X(-98), Y(840), 22 * sc * ws, 22 * sc * hs, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(X(-106), Y(840), 16 * sc * ws, 180 * sc * hs); }
    ctx.restore();
    // grano
    const img = ctx.getImageData(0, 0, W, H), d = img.data, rn = rng(3), amp = o.noise || 14;
    for (let i = 0; i < d.length; i += 4) { const v = (rn() - 0.5) * amp; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
    ctx.putImageData(img, 0, 0);
    return { Y, X, sc, hs, ws };
  };

  // -------------- MIP coronal esquemática (reformateo) --------------
  PH.drawCoronalMIP = function (canvas, o) {
    // o: {sim, t, zFrom, zTo, height, kv}
    const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
    const zf = o.zFrom, zt = o.zTo, sc = H / (zt - zf), hs = (o.height || 175) / 175;
    const Y = (z) => (z * hs - zf) * sc, X = (x) => W / 2 + x * sc;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const kvf = ST.physics.iodineKvFactor(o.kv || 120);
    const v = (name, d = 0) => { const hu = 40 + (o.sim ? ST.physics.at(o.sim.curves[name], (o.t || 0) - d) : 0) * kvf; return Math.max(0, Math.min(1, (hu - 60) / 420)); };
    const stroke = (pts, w, a) => { ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = w * sc; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z)))); ctx.stroke(); };
    // hueso tenue
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; for (let z = 160; z < 880; z += 26) ctx.fillRect(X(-16), Y(z), 32 * sc, 18 * sc);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 6 * sc; ctx.beginPath(); ctx.ellipse(X(0), Y(105), 72 * sc, 100 * sc, 0, 0, 7); ctx.stroke();
    const a = v('aorta'), aa = v('aortaAbd'), il = v('iliac'), fe = v('femoral'), po = v('popliteal'), ca = v('carotid'), ce = v('cerebral'), pa = v('pa'), pv = v('pv'), ivc = v('ivcInf'), cx = v('cortex'), ex = v('pelvisRenal'), bl = v('bladder');
    stroke([[-12, 380], [-14, 330], [10, 318], [28, 340], [28, 400], [20, 470], [12, 560], [8, 700]], 24, a * 0.95 + 0.04);
    if (o.dissection) stroke([[16, 330], [26, 400], [18, 470], [10, 560]], 4, 0.1);
    stroke([[8, 700], [-35, 760], [-70, 830], [-75, 900], [-70, 1050], [-80, 1300]], 10, il * 0.9 + 0.03);
    stroke([[8, 700], [45, 760], [72, 830], [75, 900], [70, 1050], [80, 1300]], 10, il * 0.9 + 0.03);
    stroke([[-70, 1050], [-78, 1300], [-75, 1500]], 7, po * 0.9);
    stroke([[75, 1050], [80, 1300], [76, 1500]], 7, o.occludeLeftLeg ? 0 : po * 0.9);
    stroke([[-6, 330], [-25, 250], [-30, 150], [-25, 110]], 7, ca * 0.9 + 0.03); stroke([[6, 330], [25, 250], [30, 150], [25, 110]], 7, ca * 0.9 + 0.03);
    stroke([[-25, 105], [-50, 90], [-70, 85]], 4, ce * 0.9); stroke([[25, 105], [50, 90], [70, 85]], 4, o.occludeMCA ? 0.02 : ce * 0.9);
    stroke([[-20, 330], [-110, 300], [-170, 320]], 8, a * 0.8); stroke([[20, 330], [110, 300], [170, 320]], 8, a * 0.8);
    stroke([[0, 390], [-60, 390], [-110, 420]], 16, pa * 0.95); stroke([[0, 390], [60, 380], [110, 410]], 16, pa * 0.95);
    for (let i = 0; i < 6; i++) { stroke([[-60, 390], [-90 - i * 8, 330 + i * 35]], 5, pa * 0.7); stroke([[60, 380], [95 + i * 8, 330 + i * 35]], 5, pa * 0.7); }
    stroke([[10, 590], [-60, 600]], 6, aa * 0.85); stroke([[10, 590], [70, 600]], 6, aa * 0.85);
    stroke([[-25, 520], [-15, 700]], 18, ivc * 0.8); stroke([[-20, 560], [-70, 520], [-110, 500]], 12, pv * 0.8);
    ctx.fillStyle = `rgba(255,255,255,${0.15 + cx * 0.7})`; ctx.beginPath(); ctx.ellipse(X(-80), Y(600), 28 * sc, 55 * sc, 0.15, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(X(82), Y(590), 28 * sc, 55 * sc, -0.15, 0, 7); ctx.fill();
    stroke([[-70, 600], [-45, 700], [-35, 800], [-12, 845]], 4, ex * 0.95); stroke([[72, 595], [45, 700], [35, 800], [12, 845]], 4, ex * 0.95);
    ctx.fillStyle = `rgba(255,255,255,${0.1 + bl * 0.8})`; ctx.beginPath(); ctx.ellipse(X(0), Y(860), 45 * sc, 32 * sc, 0, 0, 7); ctx.fill();
  };
})();
