/* SimuTAC · Paciente virtual 3D (modelo anatómico paramétrico continuo)
 * Coordenadas en mm: x (negativo = derecha del paciente, izquierda de la imagen), y (negativo = anterior), z (desde el vértex, adulto de 175 cm).
 * ST.body3d.slice(z, v) devuelve las formas 2D (elipses y polígonos) del corte axial a la altura z, en orden de pintado.
 * Las estructuras se definen por fotogramas clave en z (interpolación de Catmull-Rom), elipsoides y tubos 3D (unión de esferas),
 * de modo que cualquier corte axial y cualquier reconstrucción (MPR, MIP, VR) sale del mismo volumen coherente.
 */
(function () {
  'use strict';
  const ST = (window.ST = window.ST || {});
  const B = (ST.body3d = {});

  const E = (cx, cy, rx, ry, t, rot = 0, extra) => Object.assign({ k: 'e', cx, cy, rx: Math.max(0.3, rx), ry: Math.max(0.3, ry), rot, t }, extra || {});
  const C = (cx, cy, r, t, extra) => E(cx, cy, r, r, t, 0, extra);
  const Pg = (pts, t, extra) => Object.assign({ k: 'p', pts, t }, extra || {});
  const line = (x1, y1, x2, y2, w, t, extra) => { const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2; return Pg([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], t, Object.assign({ sharp: 1 }, extra || {})); };
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  B.shape = { E, C, Pg, line };

  // ---------------- interpolación por fotogramas clave ----------------
  const cr = (p0, p1, p2, p3, f) => { const f2 = f * f, f3 = f2 * f; return 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3); };
  function key(keys, z) {
    const n = keys.length; if (z < keys[0][0] || z > keys[n - 1][0]) return null;
    let i = 0; while (i < n - 2 && z > keys[i + 1][0]) i++;
    const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1] || b, d = keys[Math.min(n - 1, i + 2)];
    const f = c[0] === b[0] ? 0 : (z - b[0]) / (c[0] - b[0]);
    const out = new Array(b.length - 1);
    for (let j = 1; j < b.length; j++) {
      if (Array.isArray(b[j])) out[j - 1] = b[j].map((p, q) => [cr(a[j][q][0], p[0], c[j][q][0], d[j][q][0], f), cr(a[j][q][1], p[1], c[j][q][1], d[j][q][1], f)]);
      else out[j - 1] = cr(a[j], b[j], c[j], d[j], f);
    }
    return out;
  }
  B.key = key;
  /** Normaliza un polígono: sentido común, inicio en el punto más a la derecha y remuestreo a n puntos (para poder interpolar entre cortes) */
  function normPoly(pts, n = 32) {
    let area = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
    let p = area < 0 ? pts.slice().reverse() : pts.slice();
    let k0 = 0; for (let i = 1; i < p.length; i++) if (p[i][0] > p[k0][0]) k0 = i;
    p = p.slice(k0).concat(p.slice(0, k0));
    const L = [0]; for (let i = 1; i <= p.length; i++) { const a = p[i - 1], b = p[i % p.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const tot = L[p.length], out = []; let s = 0;
    for (let k = 0; k < n; k++) { const d = (k / n) * tot; while (s < p.length - 1 && L[s + 1] < d) s++; const f = (d - L[s]) / (L[s + 1] - L[s] || 1), a = p[s], b = p[(s + 1) % p.length]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
    return out;
  }
  const ellP = (cx, cy, rx, ry, rot = 0, n = 32) => { const out = [], a = (rot * Math.PI) / 180; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, x = rx * Math.cos(t), y = ry * Math.sin(t); out.push([cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]); } return out; };
  const mirrorP = (pts) => pts.map(([x, y]) => [-x, y]);
  function shrinkP(pts, f) { let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x; cy += y; } cx /= pts.length; cy /= pts.length; return pts.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]); }
  function sEll(cx, cy, rx, ry, n = 72) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), pe = s > 0 ? 2.35 : 1.95; pts.push([cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / pe), cy + ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / pe)]); }
    return pts;
  }

  // ---------------- registro de estructuras (orden de pintado) ----------------
  const L = [], TUBES = [];
  const when = (o, v) => !o.when || o.when(v);
  /** blob: cortes elípticos por fotogramas [z, cx, cy, rx, ry, rot] */
  const blob = (t, keys, o = {}) => L.push({ k: 'blob', t, keys: keys.map((k) => (k.length < 6 ? k.concat([0]) : k)), o });
  /** poly: cortes poligonales por fotogramas [z, pts] (se remuestrean) */
  const poly = (t, keys, o = {}) => L.push({ k: 'poly', t, keys: keys.map(([z, p]) => [z, normPoly(p)]), o });
  /** elipsoide */
  const ell3 = (t, cx, cy, cz, rx, ry, rz, rot = 0, o = {}) => L.push({ k: 'ell', t, cx, cy, cz, rx, ry, rz, rot, o });
  /** tubo 3D por una polilínea de puntos [x, y, z, r] */
  const tube = (t, pts, o = {}) => { const id = TUBES.length; TUBES.push({ pts, t, o }); L.push({ k: 'tube', t, id, o }); return id; };
  /** estructura calculada */
  const fn = (z0, z1, f, o = {}) => L.push({ k: 'fn', z0, z1, f, o });
  const both = (f) => { f(-1); f(1); };

  // parrilla costal (centro y semiejes de la elipse que siguen las costillas)
  const CAGE = [[252, 0, 12, 58, 44], [265, 0, 12, 98, 64], [280, 0, 12, 114, 72], [330, 0, 10, 132, 88], [375, 0, 8, 138, 96], [430, 0, 10, 140, 98], [480, 0, 14, 144, 100], [510, 0, 6, 148, 101], [570, 0, 6, 152, 104], [610, 0, 6, 148, 100]];
  // ================= CONTORNO CORPORAL =================
  const OUT = [[0, 0, 0, 6, 8], [4, 0, 0, 30, 37], [12, 0, 1, 50, 61], [25, 0, 1, 64, 78], [45, 0, 0, 75, 92], [70, 0, 0, 79, 96], [95, 0, 0, 77, 93], [120, 0, -4, 75, 92], [140, 0, -6, 72, 90], [155, 0, -6, 66, 86], [170, 0, -8, 58, 80], [180, 0, -6, 58, 72],
    [190, 0, -2, 62, 62], [205, 0, 0, 68, 60], [220, 0, 0, 72, 62], [240, 0, 4, 90, 68], [255, 0, 6, 140, 86], [270, 0, 4, 170, 98], [285, 0, 0, 176, 102], [320, 0, 2, 168, 106], [375, 0, 0, 160, 110], [430, 0, 0, 162, 112], [480, 0, 0, 164, 114],
    [510, 0, 0, 165, 115], [570, 0, 0, 170, 118], [625, 0, 0, 172, 116], [690, 0, -2, 175, 114], [730, 0, 0, 175, 112], [790, 0, 0, 178, 113], [830, 0, 0, 178, 115], [870, 0, 2, 176, 112], [895, 0, 6, 164, 102], [912, 0, 10, 140, 88], [926, 0, 16, 96, 64], [936, 0, 22, 40, 34], [940, 0, 24, 8, 8]];
  const LEG = [[858, 72, 8, 34, 44], [872, 76, 6, 52, 62], [885, 80, 3, 66, 76], [900, 83, 0, 74, 82], [920, 84, 0, 76, 82], [1050, 80, 0, 72, 74], [1200, 80, 0, 62, 62], [1300, 80, 0, 58, 54], [1400, 80, 4, 52, 52], [1600, 80, 4, 40, 42], [1750, 80, 0, 34, 38]];
  const obeseF = (z, v) => (v.obese ? 1 + 0.06 * sm(300, 460, z) + 0.22 * sm(470, 520, z) : 1);
  B.outline = (z, v = {}) => { const o = key(OUT, z); if (!o) return null; const f = obeseF(z, v); return { cx: o[0], cy: o[1], rx: o[2] * f, ry: o[3] * f }; };
  fn(0, 1750, (z, v) => {
    const out = [], o = z <= 940 ? B.outline(z, v) : null, f = obeseF(z, v);
    if (o) {
      if (z < 160) out.push(E(o.cx, o.cy, o.rx, o.ry, 'skin'), E(o.cx, o.cy, o.rx - 2, o.ry - 2, 'fat'), E(o.cx, o.cy, o.rx - 2.2, o.ry - 2.2, 'fat'), E(o.cx, o.cy, o.rx - 2.4, o.ry - 2.4, 'fat'));
      else {
        const wall = z < 255 ? 4 : 9, sub = (f - 1) * Math.min(o.rx, o.ry) * 0.8, P = (d, t) => Pg(sEll(o.cx, o.cy, Math.max(4, o.rx - d), Math.max(4, o.ry - d * 0.92)), t, { sharp: 1 });
        out.push(P(0, 'skin'), P(2, 'fat'), P(12 + sub, 'muscle'), P(12 + sub + wall * 0.6, 'fat'));
      }
    }
    if (z >= 858) both((s) => { const k = key(LEG, z); if (!k) return; const [cx, cy, rx, ry] = k; if (z < 895) out.push(E(s * cx, cy + 2, Math.max(2, rx - 11), Math.max(2, ry - 11), 'muscle')); else out.push(E(s * cx, cy, rx, ry, 'skin'), E(s * cx, cy, rx - 2, ry - 2, 'fat'), E(s * cx, cy + 2, rx - 11, ry - 11, 'muscle')); });
    return out;
  });

  // anillo de músculos intercostales y serrato a la altura de la parrilla costal (las costillas van dentro)
  fn(256, 600, (z) => { const k = key(CAGE, Math.max(252, Math.min(610, z))), f = sm(256, 275, z) * (1 - sm(560, 600, z)); if (f < 0.05) return []; return [E(k[0], k[1], k[2] + 8 * f, k[3] + 7 * f, 'muscle'), E(k[0], k[1], Math.max(1, k[2] - 5 * f), Math.max(1, k[3] - 5 * f), 'fat')]; });
  // ================= MÚSCULOS Y PARTES BLANDAS =================
  blob('muscle', [[146, 0, 44, 36, 24], [165, 0, 40, 44, 30], [190, 0, 34, 50, 32], [220, 0, 30, 56, 34], [245, 0, 38, 66, 38], [262, 0, 50, 60, 30]]); // musculatura cervical posterior
  both((s) => ell3('muscle', s * 8, 2, 205, 6, 5, 45)); // largo del cuello
  both((s) => blob('muscle', [[140, s * 52, 18, 9, 16, s * -20], [180, s * 48, -6, 10, 20, s * 20], [220, s * 44, -22, 11, 22, s * -25], [255, s * 30, -50, 9, 14, s * -40], [266, s * 22, -64, 5, 6, 0]])); // ECM
  both((s) => blob('muscle', [[250, s * 30, 62, 22, 16], [300, s * 32, 84, 24, 16], [375, s * 34, 92, 26, 16], [480, s * 36, 96, 28, 18], [510, s * 40, 92, 26, 19], [570, s * 42, 90, 28, 20], [625, s * 44, 92, 28, 20], [700, s * 40, 90, 26, 18], [760, s * 30, 95, 18, 12], [790, s * 22, 100, 8, 6]])); // erectores
  both((s) => ell3('muscle', s * 70, -88, 360, 50, 14, 70, s * -10)); // pectorales
  both((s) => ell3('muscle', s * 100, 70, 400, 30, 16, 80, s * -50)); // dorsal ancho
  both((s) => blob('muscle', [[480, s * 25, -104, 22, 6], [570, s * 24, -106, 24, 6], [625, s * 24, -104, 24, 6], [730, s * 24, -100, 24, 6], [830, s * 20, -100, 18, 8], [870, s * 14, -98, 10, 5]])); // rectos
  both((s) => ell3('muscle', s * 80, 82, 620, 18, 13, 50)); // cuadrado lumbar
  both((s) => tube('muscle', [[s * 22, 52, 548, 5], [s * 28, 54, 570, 10], [s * 34, 48, 625, 16], [s * 40, 34, 700, 17], [s * 44, 26, 740, 16], [s * 58, 0, 800, 14], [s * 76, -10, 860, 12], [s * 96, 10, 930, 8]])); // psoas
  both((s) => ell3('muscle', s * 95, 25, 745, 32, 16, 42, s * -30)); // ilíaco
  both((s) => ell3('muscle', s * 80, 55, 830, 58, 38, 75, s * -10)); // glúteos
  both((s) => ell3('muscle', s * 112, 34, 760, 30, 20, 38, s * -35)); // glúteo medio
  both((s) => ell3('muscle', s * 48, 10, 850, 8, 26, 30)); // obturador interno
  both((s) => blob('breast', [[355, s * 60, -96, 20, 10], [380, s * 62, -96, 40, 22], [405, s * 62, -94, 46, 26], [430, s * 62, -96, 40, 22], [455, s * 64, -100, 18, 9]], { when: (v) => v.female && !(s > 0 && v.mastectomyL) }));
  // brazos a lo largo del cuerpo (mala colocación)
  both((s) => blob('muscle', [[255, s * 182, 6, 30, 32], [400, s * 190, 10, 27, 36], [560, s * 190, 10, 26, 38], [760, s * 186, 10, 22, 26]], { when: (v) => v.armsDown }));

  // ================= CABEZA (partes blandas de la cara) =================
  both((s) => ell3('muscle', s * 50, -20, 145, 10, 22, 25)); // maseteros
  ell3('muscle', 0, -40, 160, 26, 30, 18); // lengua

  // ================= PULMONES =================
  const RL = [[262, -40, 12, 10, 10, 0], [270, -52, 14, 30, 34, 0], [280, -60, 14, 46, 56, 0], [320, -68, 10, 58, 76, 0], [375, -70, 8, 64, 90, 0], [430, -72, 10, 64, 90, 0], [460, -72, 20, 60, 80, 0], [480, -74, 34, 58, 62, 0], [500, -90, 60, 48, 30, 22], [515, -98, 74, 38, 18, 22], [535, -100, 82, 20, 7, 22]];
  const LL = [[262, 40, 12, 10, 10, 0], [270, 52, 14, 30, 34, 0], [280, 60, 14, 46, 56, 0], [320, 68, 10, 58, 76, 0], [375, 72, 8, 62, 90, 0], [430, 74, 14, 60, 86, 0], [460, 74, 22, 58, 78, 0], [480, 76, 34, 56, 64, 0], [505, 94, 62, 46, 28, -22], [525, 100, 76, 36, 16, -22], [545, 102, 84, 18, 7, -22]];
  blob('lung', RL); blob('lung', LL);
  const inLung = (keys, kf = 0.8) => ([x, y, z]) => { const k = key(keys, z); if (!k) return false; const [cx, cy, rx, ry, rot] = k, a = (-rot * Math.PI) / 180, X = x - cx, Y = y - cy, u = X * Math.cos(a) - Y * Math.sin(a), w = X * Math.sin(a) + Y * Math.cos(a); return (u * u) / (rx * rx) + (w * w) / (ry * ry) < kf * kf; };
  B.inLung = (p) => inLung(RL, 1)(p) || inLung(LL, 1)(p);

  // ================= MEDIASTINO Y CORAZÓN =================
  blob('fat', [[290, 0, -10, 25, 30], [330, -2, -14, 45, 55], [375, -2, -18, 50, 70], [410, -4, -18, 64, 56, -25], [440, -4, -22, 66, 54, -25], [465, 6, -50, 50, 32, -25], [480, 8, -78, 34, 14]]);
  blob('myocard', [[382, 0, -10, 30, 25, -25], [400, -2, -14, 52, 42, -25], [430, -4, -18, 60, 48, -25], [455, 2, -40, 52, 36, -25], [470, 8, -68, 40, 20, 0], [479, 8, -80, 26, 10, 0]]);
  blob('rheart', [[392, -46, -4, 10, 9], [420, -48, -4, 20, 18], [445, -46, -8, 18, 16], [462, -40, -20, 8, 7]]); // aurícula derecha
  blob('rheart', [[398, -18, -38, 14, 10, -30], [430, -26, -42, 26, 18, -30], [455, -16, -55, 22, 12, -30], [470, -4, -70, 10, 5, 0]]); // ventrículo derecho
  blob('lheart', [[404, 20, -14, 10, 12], [430, 24, -20, 18, 20], [455, 24, -40, 16, 16], [471, 16, -66, 6, 6]]); // ventrículo izquierdo
  blob('lheart', [[394, 6, 16, 14, 8], [412, 6, 18, 24, 13], [430, 6, 16, 14, 8]]); // aurícula izquierda

  // ================= ABDOMEN Y PELVIS =================
  const LIV480 = [[-132, -18], [-120, -60], [-80, -80], [-30, -78], [10, -60], [20, -30], [0, 0], [-20, 30], [-60, 45], [-110, 30]];
  const LIV510 = [[-150, -20], [-140, -70], [-100, -95], [-40, -100], [10, -90], [30, -60], [20, -30], [-5, -10], [-20, 30], [-50, 55], [-90, 62], [-130, 45], [-150, 20]];
  const LIV570 = [[-150, -10], [-135, -60], [-95, -80], [-60, -70], [-55, -30], [-75, 10], [-110, 25], [-145, 20]];
  poly('liver', [[455, ellP(-70, 0, 22, 18)], [465, ellP(-58, -8, 62, 46)], [480, LIV480], [510, LIV510], [540, shrinkP(LIV510, 0.97)], [570, LIV570], [600, ellP(-112, 0, 40, 40)], [625, ellP(-118, 5, 22, 25)], [640, ellP(-120, 8, 6, 8)]]);
  ell3('gb', -62, -48, 565, 16, 22, 30, 30);
  poly('spleen', [[490, ellP(105, 25, 12, 16, 30)], [500, ellP(108, 25, 24, 30, 30)], [510, [[95, -10], [128, 15], [135, 45], [115, 62], [85, 55], [80, 30]]], [540, ellP(108, 38, 26, 32, 30)], [565, ellP(102, 45, 16, 20, 30)], [578, ellP(100, 48, 5, 6, 30)]]);
  const STK = [[466, 70, -30, 24, 18, 0], [480, 70, -30, 40, 32, 0], [510, 60, -55, 55, 38, 20], [540, 40, -70, 42, 26, 30], [560, 8, -76, 30, 16, 10], [572, -22, -64, 14, 10, -20], [580, -30, -56, 6, 5, 0]];
  blob('bowelWall', STK); blob('stomachLumen', STK.map(([z, x, y, rx, ry, r]) => [z, x, y, Math.max(1, rx - 4.5), Math.max(1, ry - 4.5), r]), { tag: 'stomach' });
  poly('pancreas', [[548, ellP(88, -8, 10, 7, 20)], [558, [[40, -28], [80, -18], [96, -9], [86, 0], [46, -12], [20, -18]]], [570, [[-32, -36], [0, -38], [40, -31], [80, -21], [96, -9], [86, 0], [46, -13], [6, -21], [-24, -18], [-38, -25]]], [585, ellP(-28, -24, 22, 16)], [600, ellP(-26, -16, 16, 12)], [612, ellP(-26, -12, 5, 4)]], { tag: 'pancreas' });
  // riñones (con grasa perirrenal, cortical, pirámides y pelvis)
  const kidneyAt = (z, cx, cy, zc, side, out) => {
    const u = (z - zc) / 55; if (Math.abs(u) >= 1) return;
    const k = Math.sqrt(1 - u * u), rot = side * 25;
    out.push(E(cx, cy, 30 * k + 5, 44 * k + 6, 'fat', rot), E(cx, cy, 26 * k, 40 * k, 'kcortex', rot));
    if (k > 0.45) out.push(E(cx - side * 4 * k, cy - 18 * k, 7 * k, 9 * k, 'kmed', rot), E(cx + side * 9 * k, cy - 4 * k, 7 * k, 9 * k, 'kmed', rot), E(cx - side * 3 * k, cy + 20 * k, 7 * k, 9 * k, 'kmed', rot));
    if (Math.abs(u) < 0.35) { const h = Math.sqrt(1 - (u / 0.35) ** 2); out.push(E(cx - side * 13, cy + 2, 10 * h, 15 * h, 'fat', rot), E(cx - side * 14, cy + 2, 6 * h, 10 * h, 'urine', rot, { tag: 'pelvis' + (side < 0 ? 'R' : 'L') })); }
  };
  fn(520, 640, (z) => { const out = []; kidneyAt(z, -80, 45, 580, -1, out); kidneyAt(z, 80, 40, 572, 1, out); return out; });
  both((s) => tube('urine', [[s * 64, 44, 586, 3], [s * 52, 40, 610, 3], [s * 46, 34, 630, 3], [s * 40, 20, 700, 2.8], [s * 50, 0, 780, 2.8], [s * 40, -8, 830, 2.6], [s * 14, -16, 852, 2.2]], { tag: s < 0 ? 'ureterR' : 'ureterL' }));
  // duodeno, intestino delgado, colon y apéndice
  const DUO = [[-30, -56, 576, 12], [-46, -30, 582, 13], [-46, -14, 600, 13], [-44, -10, 640, 12], [-20, -8, 656, 12], [20, -10, 656, 12], [35, -30, 646, 12], [50, -50, 630, 12]];
  tube('bowelWall', DUO); tube('bowelLumen', DUO.map(([x, y, z, r]) => [x, y, z, r - 2.6]), { tag: 'bowel' });
  function walk(seed, c, ext, n, start) {
    const r = rng(seed), pts = []; let p = start.slice(), d = [r() - 0.5, r() - 0.5, r() - 0.5];
    for (let i = 0; i < n; i++) {
      const nd = [d[0] + (r() - 0.5) * 0.9, d[1] + (r() - 0.5) * 0.9, d[2] + (r() - 0.5) * 0.9];
      for (let j = 0; j < 3; j++) { const off = (p[j] - c[j]) / ext[j]; if (Math.abs(off) > 0.75) nd[j] -= off * 0.8; }
      const L2 = Math.hypot(nd[0], nd[1], nd[2]) || 1; d = nd.map((x) => x / L2);
      p = [p[0] + d[0] * 9, p[1] + d[1] * 9, p[2] + d[2] * 9]; pts.push([p[0], p[1], p[2], 11.5]);
    }
    return pts;
  }
  [[11, [55, -62, 640], [55, 34, 55], [60, -50, 600]], [12, [-35, -58, 740], [60, 34, 45], [-20, -60, 700]], [13, [10, -70, 700], [70, 30, 50], [0, -70, 690]]].forEach(([seed, c, ext, st], i) => {
    const pts = walk(seed, c, ext, 70, st), gas = i === 1;
    tube('bowelWall', pts); tube('bowelLumen', pts.map(([x, y, z, r]) => [x, y, z, r - 2.4]), { tag: 'bowel', gas, gasLvl: -0.15 });
  });
  const COL = [
    { t: 'feces', p: [[-82, -34, 752, 24], [-100, -24, 715, 22], [-118, -10, 625, 20], [-116, -40, 575, 20], [-112, -55, 560, 20]] },
    { t: 'colonLumen', p: [[-112, -55, 560, 20], [-80, -85, 575, 19], [-30, -98, 585, 18], [30, -98, 585, 18], [80, -85, 560, 18], [105, -70, 520, 18], [118, -62, 510, 18], [122, -30, 550, 17]] },
    { t: 'feces', p: [[122, -30, 550, 17], [122, -20, 570, 17], [124, 4, 625, 16], [112, 0, 690, 16]] },
    { t: 'colonLumen', p: [[112, 0, 690, 16], [80, -15, 730, 16], [40, -30, 770, 16], [0, -10, 790, 15], [-10, 20, 805, 15], [0, 48, 820, 16]] },
    { t: 'feces', p: [[0, 48, 820, 16], [0, 56, 830, 17], [0, 60, 860, 14], [0, 55, 892, 7]] },
  ];
  COL.forEach((sg, i) => { tube('colonWall', sg.p, { gas: true }); tube(sg.t, sg.p.map(([x, y, z, r]) => [x, y, z, r - 2.6]), { lvl: 0.55 + 0.1 * i }); });
  fn(700, 800, (z, v) => (v.appendicitis ? [ (Math.abs(z - 740) < 25 ? E(-58, -8, 24 * Math.sqrt(1 - ((z - 740) / 25) ** 2), 20 * Math.sqrt(1 - ((z - 740) / 25) ** 2), 'fatStrand') : null) ].filter(Boolean) : []));
  tube('appendix', [[-70, -28, 722, 4], [-58, -8, 730, 4], [-52, -2, 760, 3.5]], { when: (v) => !v.appendicitis }); tube('appendix', [[-70, -28, 722, 7.5], [-58, -8, 730, 7.5], [-52, -2, 762, 6.5]], { when: (v) => v.appendicitis });
  tube('bowelLumen', [[-70, -28, 722, 1.5], [-58, -8, 730, 1.5], [-52, -2, 760, 1.2]], { when: (v) => !v.appendicitis }); tube('bowelLumen', [[-70, -28, 722, 3.5], [-58, -8, 730, 3.5], [-52, -2, 760, 3]], { when: (v) => v.appendicitis });
  // vejiga y órganos pélvicos
  ell3('bowelWall', 0, -28, 845, 46, 38, 32); ell3('bladder', 0, -28, 845, 43, 35, 29, 0, { tag: 'bladder' });
  ell3('pelvicOrgan', 0, 22, 845, 22, 12, 20, 0, { when: (v) => !v.female }); ell3('pelvicOrgan', 0, 20, 830, 30, 18, 30, 0, { when: (v) => v.female });

  // ================= VASOS (tubos 3D) =================
  const sym = (pts) => pts.map(([x, y, z, r]) => [-x, y, z, r]);
  // aorta
  tube('aortaT', [[-2, -8, 428, 14], [-10, -20, 400, 16], [-14, -24, 375, 17], [-12, -20, 350, 16], [-4, -6, 332, 15], [8, 12, 330, 14], [18, 30, 340, 13.5], [24, 44, 358, 13]]);
  const AD = [[24, 44, 358, 13], [26, 48, 375, 13], [26, 56, 430, 12], [20, 54, 470, 12], [16, 52, 480, 12]];
  tube('aortaT', AD, { tag: 'aortaDesc' });
  const AA = [[16, 52, 480, 12], [15, 46, 500, 12], [14, 40, 510, 12], [12, 30, 545, 11.5], [12, 24, 570, 11], [10, 24, 625, 10], [9, 22, 670, 9], [8, 20, 685, 8.5]];
  tube('aortaAbd', AA, { tag: 'aorta' });
  B.aortaPaths = [[[-2, -8, 428, 14], [-10, -20, 400, 16], [-14, -24, 375, 17], [-12, -20, 350, 16]], AD, AA];
  // troncos supraaórticos
  tube('aortaT', [[-6, -12, 332, 7], [-14, -18, 310, 7], [-22, -16, 285, 6.5]]);
  tube('aortaT', [[-22, -16, 285, 5], [-40, -8, 268, 5], [-75, -4, 262, 5], [-130, 0, 262, 4.5]]);
  tube('aortaT', [[12, -2, 334, 6], [28, -2, 300, 5.5], [40, -4, 272, 5], [75, -4, 262, 5], [130, 0, 262, 4.5]]);
  tube('carotid', [[-22, -16, 285, 5], [-24, -16, 260, 4.8], [-30, -10, 220, 5], [-30, -8, 192, 5]]);
  tube('carotid', [[2, -14, 332, 5], [16, -16, 300, 5], [24, -14, 270, 5], [30, -10, 220, 5], [30, -8, 192, 5]]);
  both((s) => { tube('carotid', [[s * 30, -8, 192, 4], [s * 28, 0, 170, 3.8], [s * 26, 6, 140, 3.5], [s * 20, 0, 126, 3]]); tube('carotid', [[s * 32, -14, 192, 2.8], [s * 38, -30, 160, 2.4], [s * 44, -36, 130, 2]]); });
  both((s) => tube('carotid', [[s * 40, -4, 272, 2.5], [s * 20, 16, 252, 2.5], [s * 15, 20, 230, 2.4], [s * 14, 18, 180, 2.4], [s * 14, 16, 150, 2.3], [s * 8, 6, 136, 2]]));
  // arterias intracraneales (polígono de Willis)
  both((s) => {
    const tg = s > 0 ? { tag: 'mcaL' } : {};
    tube('cerebralA', [[s * 20, 0, 126, 3], [s * 16, -8, 110, 2.8], [s * 14, -6, 100, 2.6]]);
    tube('cerebralA', [[s * 14, -6, 100, 2.6], [s * 28, -10, 97, 2.4], [s * 42, -12, 95, 2.2], [s * 52, -6, 86, 1.9], [s * 56, -9, 72, 1.7], [s * 54, 0, 50, 1.4], [s * 48, 4, 32, 1.1]], tg);
    tube('cerebralA', [[s * 52, -6, 86, 1.5], [s * 52, 2, 70, 1.3], [s * 50, 24, 55, 1.1]], tg);
    tube('cerebralA', [[s * 14, -6, 100, 2], [s * 5, -14, 97, 1.8], [s * 3, -35, 85, 1.6], [s * 3, -50, 70, 1.5], [s * 3, -45, 40, 1.3], [s * 3, -10, 18, 1.1]]);
    tube('cerebralA', [[0, -2, 100, 2], [s * 20, 8, 97, 1.8], [s * 34, 36, 90, 1.6], [s * 26, 70, 72, 1.2]]);
  });
  tube('cerebralA', [[0, 2, 136, 2.6], [0, -2, 120, 2.6], [0, -2, 100, 2.4]]);
  // venas y senos
  tube('sinus', [[0, 40, 12, 3], [0, 70, 30, 4], [0, 84, 60, 4.5], [0, 84, 90, 5], [0, 80, 108, 5]]);
  both((s) => { tube('sinus', [[0, 80, 108, 5], [s * 42, 78, 114, 4.5], [s * 56, 50, 122, 4.5], [s * 50, 30, 130, 5]]); tube('jugular', [[s * 50, 30, 130, 5.5], [s * 44, 10, 145, 6], [s * 40, -12, 200, 7], [s * 38, -14, 245, 7], [s * 45, -20, 262, 7]]); });
  tube('veinR', [[-150, -10, 260, 6], [-90, -18, 262, 7], [-55, -22, 266, 7], [-40, -28, 295, 8]]);
  tube('veinL', [[150, -10, 260, 6], [90, -18, 262, 7], [55, -22, 266, 7], [30, -32, 284, 7], [0, -34, 290, 7], [-38, -30, 296, 7]]);
  tube('svc', [[-40, -28, 295, 9], [-40, -30, 330, 10], [-40, -30, 375, 10], [-42, -22, 405, 11], [-44, -12, 418, 10]]);
  tube('ivcSup', [[-38, 30, 462, 13], [-30, 34, 490, 13], [-22, 36, 510, 13], [-24, 30, 545, 13], [-24, 26, 570, 12], [-20, 26, 610, 12]]);
  tube('ivcInf', [[-20, 26, 610, 12], [-18, 26, 625, 12], [-12, 22, 670, 11], [-10, 20, 690, 10]]);
  tube('ivcSup', [[-8, 52, 330, 3], [-6, 56, 450, 3], [-8, 46, 545, 3]]); // ácigos
  tube('ivcSup', [[-60, 42, 574, 5], [-40, 38, 574, 5.5], [-22, 32, 574, 6]]); tube('ivcSup', [[60, 38, 572, 5], [30, 22, 573, 5.5], [10, 8, 574, 5], [-14, 24, 575, 6]]); // venas renales
  // suprahepáticas, porta y esplenoportal
  tube('hv', [[-30, 30, 478, 6], [-70, 6, 486, 5], [-104, -6, 494, 3.5], [-128, -8, 502, 2]]);
  tube('hv', [[-36, 22, 478, 5.5], [-46, -12, 488, 4.5], [-56, -44, 498, 3], [-60, -66, 506, 1.8]]);
  tube('hv', [[-32, 24, 478, 5], [-14, -10, 485, 4], [0, -40, 492, 3], [12, -54, 497, 1.8]]);
  tube('pv', [[-6, -10, 575, 8], [-30, -10, 548, 8], [-52, -8, 512, 7]], { tag: 'pv' });
  tube('pv', [[-52, -8, 512, 7], [-80, -14, 506, 6], [-104, -26, 500, 4.5], [-124, -38, 494, 2.5]]);
  tube('pv', [[-52, -8, 512, 6], [-36, -34, 506, 5], [-18, -52, 500, 4], [2, -62, 497, 2.5]]);
  tube('pv', [[-6, -10, 575, 5], [30, -16, 572, 5], [70, -12, 566, 5], [100, 15, 555, 4.5]]);
  tube('pv', [[-6, -10, 575, 6], [-6, -22, 610, 5.5], [-4, -40, 680, 4.5]]);
  // ramas viscerales
  tube('aortaAbd', [[12, 30, 545, 4], [12, 10, 548, 4], [-20, -6, 552, 2.8], [-45, -6, 520, 2.4]]); tube('aortaAbd', [[12, 10, 548, 3.5], [60, -10, 552, 3], [100, 20, 558, 2.8]]);
  tube('aortaAbd', [[12, 24, 572, 4.5], [12, -6, 585, 4.5], [18, -30, 630, 4], [24, -55, 700, 3]]);
  tube('aortaAbd', [[10, 24, 577, 3.2], [-30, 34, 579, 3], [-62, 44, 581, 2.6]]); tube('aortaAbd', [[10, 24, 575, 3.2], [40, 30, 576, 3], [62, 40, 577, 2.6]]);
  // ilíacas y miembros inferiores
  both((s) => {
    tube('iliacA', sym([[-8, 20, 685, 8], [14, 14, 705, 7], [32, 4, 730, 6.5], [55, -20, 780, 6.5], [72, -36, 815, 7], [76, -40, 830, 7], [72, -36, 870, 6.5]]).map(([x, y, z, r]) => [s > 0 ? -x : x, y, z, r]));
    tube('aortaAbd', [[s * 55, -20, 780, 4], [s * 60, 10, 800, 3.5], [s * 50, 30, 830, 2.5]]);
    tube('femoralA', [[s * 72, -36, 870, 6], [s * 66, -30, 920, 5.5], [s * 62, -22, 1050, 4.5], [s * 66, 0, 1180, 4.5], [s * 78, 28, 1250, 4.5]], { tag: s < 0 ? 'sfaR' : 'sfaL' });
    tube('poplitealA', [[s * 78, 28, 1250, 4.5], [s * 80, 32, 1300, 4.5], [s * 82, 25, 1360, 4]], { tag: s < 0 ? 'popR' : 'popL' });
    tube('poplitealA', [[s * 82, 25, 1360, 2.5], [s * 72, -12, 1400, 2.2], [s * 76, -16, 1700, 1.6]]); tube('poplitealA', [[s * 82, 25, 1360, 2.4], [s * 86, 20, 1500, 2], [s * 84, 16, 1700, 1.6]]);
    tube('iliacV', [[-10 * -s * -1 * 0 + s * 10, 20, 690, 10], [s * 22, 10, 730, 8], [s * 45, -15, 780, 8], [s * 62, -38, 830, 8], [s * 58, -32, 870, 7.5], [s * 54, -18, 1050, 6], [s * 66, 18, 1200, 5.5], [s * 72, 34, 1300, 5]]);
  });
  // arterias pulmonares
  tube('pa', [[6, -44, 412, 12], [6, -36, 394, 14], [6, -29, 379, 15], [5, -24, 369, 12]], { tag: 'mpa' });
  tube('pa', [[5, -26, 374, 10], [-4, -6, 375, 10], [-20, 2, 376, 10], [-40, 6, 378, 9], [-55, 8, 382, 8]], { tag: 'rpa' });
  tube('pa', [[6, -26, 372, 9], [20, -14, 373, 9], [36, -2, 375, 9], [48, 8, 378, 8], [58, 14, 386, 7]], { tag: 'lpa' });
  tube('lungVessel', [[-55, 8, 382, 5], [-62, 20, 405, 4.6], [-66, 30, 430, 4.2], [-70, 40, 462, 3.2], [-74, 52, 490, 2]]); // arteria del lóbulo inferior derecho
  tube('lungVessel', [[58, 14, 386, 5], [64, 24, 410, 4.4], [68, 34, 440, 3.6], [72, 46, 475, 2.2]]);
  // árboles pulmonares 3D (arterias, venas y bronquios) y vasos intrahepáticos/mesentéricos
  function tree3(seed, start, dir, len, r, gens, t, inside, o = {}) {
    const R = rng(seed);
    const norm = (d) => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return d.map((x) => x / l); };
    const grow = (p, d, ln, rr, g) => {
      let q = [p[0] + d[0] * ln, p[1] + d[1] * ln, p[2] + d[2] * ln];
      if (!inside(q)) { q = [p[0] + d[0] * ln * 0.5, p[1] + d[1] * ln * 0.5, p[2] + d[2] * ln * 0.5]; if (!inside(q)) return; }
      const mid = [(p[0] + q[0]) / 2 + (R() - 0.5) * ln * 0.15, (p[1] + q[1]) / 2 + (R() - 0.5) * ln * 0.15, (p[2] + q[2]) / 2 + (R() - 0.5) * ln * 0.15];
      tube(t, [[...p, rr], [...mid, rr * 0.93], [...q, rr * 0.86]], o);
      if (o.lumen && rr > 1.6) tube(o.lumen, [[...p, rr - 1.2], [...mid, rr * 0.93 - 1.2], [...q, rr * 0.86 - 1.2]]);
      if (g >= gens) return;
      const nb = R() < 0.3 ? 3 : 2;
      for (let k = 0; k < nb; k++) grow(q, norm([d[0] + (R() - 0.5) * 1.3, d[1] + (R() - 0.5) * 1.3, d[2] + (R() - 0.5) * 1.3]), ln * (0.7 + R() * 0.15), Math.max(0.55, rr * 0.7), g + 1);
    };
    grow(start, norm(dir), len, r, 0);
  }
  const inR = inLung(RL, 0.82), inLn = inLung(LL, 0.82);
  [[[-0.3, 0, -1], 101], [[-0.5, -0.7, 0.5], 102], [[-0.3, 0.6, 0.8], 103], [[-0.8, 0.2, 0.1], 104]].forEach(([d, sd]) => tree3(sd, [-55, 6, 382], d, 30, 5.5, 5, 'lungVessel', inR));
  [[[0.3, 0, -1], 111], [[0.5, -0.7, 0.4], 112], [[0.3, 0.6, 0.8], 113], [[0.8, 0.2, 0.1], 114]].forEach(([d, sd]) => tree3(sd, [56, 12, 380], d, 30, 5, 5, 'lungVessel', inLn));
  [[[-0.6, 0.3, 0.3], 121], [[-0.5, 0.2, -0.4], 122]].forEach(([d, sd]) => tree3(sd, [-45, 24, 415], d, 28, 4.5, 4, 'lungVessel', inR));
  [[[0.6, 0.3, 0.3], 131], [[0.5, 0.2, -0.4], 132]].forEach(([d, sd]) => tree3(sd, [45, 24, 412], d, 28, 4.5, 4, 'lungVessel', inLn));
  tube('lheart', [[6, 16, 414, 4.5], [-45, 24, 415, 4]]); tube('lheart', [[6, 16, 412, 4.5], [45, 24, 412, 4]]);
  // vía aérea
  const TR = [[0, -22, 195, 7], [0, -22, 220, 9.5], [0, -14, 280, 10], [0, 0, 330, 10], [0, 14, 355, 9.5], [0, 18, 360, 8.5]];
  tube('bronchWall', TR); tube('air', TR.map(([x, y, z, r]) => [x, y, z, r - 2]));
  const RB = [[0, 18, 360, 8], [-18, 26, 368, 7.5], [-35, 24, 378, 6.5]], LB = [[0, 18, 360, 7.5], [20, 28, 370, 7], [40, 28, 385, 6]];
  tube('bronchWall', RB); tube('air', RB.map(([x, y, z, r]) => [x, y, z, r - 1.8])); tube('bronchWall', LB); tube('air', LB.map(([x, y, z, r]) => [x, y, z, r - 1.8]));
  [[[-0.3, 0.1, -1], 141], [[-0.4, -0.6, 0.6], 142], [[-0.3, 0.7, 0.7], 143]].forEach(([d, sd]) => tree3(sd, [-35, 24, 378], d, 26, 5, 2, 'bronchWall', inR, { lumen: 'air' }));
  [[[0.3, 0.1, -1], 151], [[0.4, -0.6, 0.5], 152], [[0.3, 0.7, 0.7], 153]].forEach(([d, sd]) => tree3(sd, [40, 28, 385], d, 26, 4.6, 2, 'bronchWall', inLn, { lumen: 'air' }));
  const PHX = [[0, -46, 112, 8], [0, -30, 140, 8], [0, -20, 165, 7], [0, -16, 185, 6], [0, -22, 195, 6]];
  tube('air', PHX);
  const ESO = [[0, -6, 190, 7], [3, -4, 220, 8], [4, 30, 300, 8], [6, 44, 375, 8], [8, 48, 430, 8], [14, 44, 470, 8], [30, 10, 492, 9], [45, -15, 500, 10]];
  tube('muscle', ESO); tube('air', ESO.map(([x, y, z]) => [x, y, z, 1.6]));
  // vasos intrahepáticos y mesentéricos finos
  const inLiver = (p) => { const s = ST.body3d._polyAt && ST.body3d._polyAt('liver', p[2]); return !!s && pip(s, p[0], p[1]); };
  [[-70, 6, 486], [-80, -14, 506], [-36, -34, 506], [-46, -12, 488]].forEach((p, i) => tree3(200 + i, p, [-0.6 + i * 0.3, -0.5, 0.3], 22, 2.4, 2, i % 2 ? 'pv' : 'hv', inLiver));
  const inMes = ([x, y, z]) => ((x - 10) / 90) ** 2 + ((y + 55) / 45) ** 2 + ((z - 690) / 90) ** 2 < 1;
  [[18, -30, 630], [24, -55, 700], [-4, -40, 680]].forEach((p, i) => tree3(300 + i, p, [i - 1, -0.6, 0.5], 26, 2.2, 3, i === 2 ? 'mesV' : 'mesA', inMes));

  // ================= HUESOS =================
  // columna: niveles vertebrales (z inicio y fin del cuerpo)
  const VL = [];
  [[136, 146], [149, 170], [173, 186], [189, 202], [205, 218], [221, 234], [237, 247]].forEach(([a, b], i) => VL.push({ a, b, name: 'C' + (i + 1), neck: true }));
  for (let i = 0; i < 12; i++) { const a = 249 + i * 23.8; VL.push({ a, b: a + 19.5, name: 'T' + (i + 1) }); }
  for (let i = 0; i < 5; i++) { const a = 537 + i * 34; VL.push({ a, b: a + 26, name: 'L' + (i + 1) }); }
  B.vertebrae = VL;
  const SP = [[130, 0, 8, 0.55], [160, 0, 14, 0.6], [220, 0, 18, 0.62], [250, 0, 28, 0.72], [280, 0, 40, 0.82], [330, 0, 56, 0.88], [375, 0, 60, 0.9], [430, 0, 64, 0.92], [480, 0, 64, 0.95], [510, 0, 62, 1], [570, 0, 58, 1.04], [625, 0, 58, 1.08], [690, 0, 56, 1.1], [710, 0, 56, 1.1]];
  B.spineAt = (z) => key(SP, Math.max(130, Math.min(710, z)));
  fn(135, 705, (z) => {
    const out = [], [cx, cy, s] = B.spineAt(z), lv = VL.find((l) => z >= l.a - 0.01 && z <= l.b + 0.01);
    const neck = z < 247, arch = (sc) => [[cx - 13 * sc, cy + 14 * sc], [cx - 19 * sc, cy + 30 * sc], [cx - 13 * sc, cy + 42 * sc], [cx, cy + 48 * sc], [cx + 13 * sc, cy + 42 * sc], [cx + 19 * sc, cy + 30 * sc], [cx + 13 * sc, cy + 14 * sc]];
    if (lv) {
      const u = (z - lv.a) / (lv.b - lv.a), end = 0.86 + 0.14 * Math.sin(Math.PI * u); // platillos algo más estrechos
      out.push(E(cx, cy, 24 * s * end, 19 * s * end, 'bone'), E(cx, cy, 22 * s * end - 0.6, 17 * s * end - 0.6, 'marrow'));
      out.push(Pg(arch(s), 'bone'), Pg(arch(s * 0.72).map(([x, y]) => [x, y + 8 * s]), 'marrow'));
      if (!neck) {
        const sp = Math.min(1, 0.5 + u);
        out.push(line(cx, cy + 46 * s, cx, cy + (48 + 10 * sp) * s, 7 * s, 'bone'), line(cx - 16 * s, cy + 28 * s, cx - 36 * s, cy + 22 * s, 8 * s, 'bone'), line(cx + 16 * s, cy + 28 * s, cx + 36 * s, cy + 22 * s, 8 * s, 'bone'));
        out.push(line(cx - 19 * s, cy + 27 * s, cx - 33 * s, cy + 23 * s, 4 * s, 'marrow'), line(cx + 19 * s, cy + 27 * s, cx + 33 * s, cy + 23 * s, 4 * s, 'marrow'));
      } else out.push(E(cx - 24 * s, cy + 6 * s, 9 * s, 7 * s, 'bone'), E(cx + 24 * s, cy + 6 * s, 9 * s, 7 * s, 'bone'), C(cx - 24 * s, cy + 6 * s, 4 * s, 'carotid'), C(cx + 24 * s, cy + 6 * s, 4 * s, 'carotid'));
    } else {
      out.push(E(cx, cy, 23 * s, 18 * s, 'disc'), E(cx - 15 * s, cy + 30 * s, 6 * s, 5 * s, 'bone'), E(cx + 15 * s, cy + 30 * s, 6 * s, 5 * s, 'bone'));
    }
    out.push(E(cx, cy + 30 * s, 11 * s, 9.5 * s, 'fat'));
    return out;
  });
  // saco dural y médula
  const CAN = []; for (let z = 140; z <= 760; z += 15) { const [cx, cy, s] = B.spineAt(z); CAN.push([cx, cy + 30 * s, z, 5 + 4 * s]); }
  tube('csf', CAN.map(([x, y, z, r]) => [x, y, z, z > 700 ? r * Math.max(0.25, 1 - (z - 700) / 70) : r]));
  tube('cord', CAN.filter((p) => p[2] <= 560).map(([x, y, z, r]) => [x, y - 1, z, z < 250 ? 4.5 : 4]));
  // sacro y coxis
  blob('bone', [[700, 0, 58, 30, 18], [710, 0, 60, 40, 24], [730, 0, 62, 34, 22], [780, 0, 72, 30, 18], [830, 0, 88, 20, 12], [865, 0, 98, 8, 6]]);
  blob('marrow', [[702, 0, 58, 24, 13], [712, 0, 60, 35, 19], [730, 0, 62, 28, 16], [780, 0, 72, 24, 13], [830, 0, 88, 14, 8], [860, 0, 97, 4, 3]]);
  // pelvis: alas ilíacas, acetábulos, ramas púbicas e isquion
  /** placa ósea: polígono de grosor variable a lo largo de una curva (alas ilíacas, acetábulo) */
  function plate(curve, th) { const a = [], b = []; for (let j = 0; j < curve.length; j++) { const p = curve[Math.max(0, j - 1)], q = curve[Math.min(curve.length - 1, j + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, t = th[j] / 2; a.push([curve[j][0] + nx * t, curve[j][1] + ny * t]); b.push([curve[j][0] - nx * t, curve[j][1] - ny * t]); } return a.concat(b.reverse()); }
  // alas ilíacas (desde la articulación sacroilíaca hasta la espina ilíaca anterosuperior) y acetábulo
  const ILI = [
    [686, [[-96, 30], [-118, 14], [-134, -2]], [3, 5, 3]],
    [700, [[-56, 58], [-82, 42], [-114, 14], [-138, -12]], [10, 8, 7, 6]],
    [730, [[-50, 62], [-76, 44], [-110, 10], [-130, -22]], [16, 9, 6, 7]],
    [780, [[-47, 66], [-70, 46], [-98, 12], [-112, -26]], [22, 12, 8, 9]],
    [810, [[-52, 60], [-72, 40], [-88, 12], [-98, -20]], [24, 18, 14, 12]],
    [832, [[-62, 48], [-72, 30], [-74, 4], [-70, -24]], [18, 16, 14, 12]],
    [852, [[-70, 42], [-76, 26], [-76, 6], [-72, -10]], [14, 12, 10, 8]],
    [866, [[-72, 36], [-74, 24], [-74, 12], [-72, 2]], [6, 6, 5, 4]],
  ];
  both((s) => { const m = (p) => (s > 0 ? mirrorP(p) : p); poly('bone', ILI.map(([z, c, th]) => [z, m(plate(c, th))])); poly('marrow', ILI.map(([z, c, th]) => [z, m(plate(c, th.map((x) => Math.max(1, x - 6))))])); });
  both((s) => { const P = [[-100, -25], [-55, -62], [-14, -88], [-6, -80], [-50, -52], [-92, -12]], Q = s > 0 ? mirrorP(P) : P; poly('bone', [[842, shrinkP(Q, 0.3)], [852, Q], [868, Q], [878, shrinkP(Q, 0.4)]]); ell3('bone', s * 62, 42, 885, 16, 26, 30); ell3('marrow', s * 62, 42, 885, 11, 20, 26); });
  // fémures, rótulas, tibias y peronés
  both((s) => {
    ell3('bone', s * 90, 10, 836, 23, 23, 23); ell3('marrow', s * 90, 10, 836, 20, 20, 20);
    const NK = [[s * 92, 11, 840, 14], [s * 106, 15, 852, 14], [s * 120, 20, 866, 15]]; tube('bone', NK); tube('marrow', NK.map(([x, y, z, r]) => [x, y, z, r - 3.5]));
    ell3('bone', s * 128, 24, 864, 15, 19, 20); ell3('marrow', s * 128, 24, 864, 12, 16, 17); // trocánter mayor
    ell3('bone', s * 104, 30, 892, 8, 8, 9); // trocánter menor
    const SH = [[s * 118, 22, 870, 16], [s * 108, 18, 930, 15], [s * 88, 12, 1050, 14.5], [s * 80, 5, 1200, 15], [s * 80, -4, 1280, 16]];
    tube('bone', SH); tube('marrow', SH.map(([x, y, z, r]) => [x, y, z, r - 6]));
    ell3('bone', s * 80, -6, 1300, 38, 30, 22); ell3('marrow', s * 80, -6, 1300, 34, 26, 20); ell3('bone', s * 80, -46, 1292, 18, 8, 20);
    ell3('bone', s * 80, -10, 1332, 34, 26, 20); ell3('marrow', s * 80, -10, 1332, 30, 22, 18);
    const TB = [[s * 80, -14, 1345, 13], [s * 82, -20, 1700, 11]]; tube('bone', TB); tube('marrow', TB.map(([x, y, z, r]) => [x, y, z, r - 4.5]));
    tube('bone', [[s * 104, 8, 1340, 6], [s * 100, 6, 1700, 5.5]]);
  });
  // costillas (tubos que descienden hacia delante; cartílago costal anterior)
  const DROP = [22, 48, 66, 80, 90, 96, 100, 100, 94, 84, 62, 44], THM = [150, 160, 165, 168, 170, 170, 170, 165, 150, 135, 112, 96];
  for (let i = 0; i < 12; i++) {
    const zp = (VL[7 + i].a + VL[7 + i].b) / 2;
    both((s) => {
      const bone = [], cart = [];
      const sp = B.spineAt(zp), rr = i === 0 ? 3.8 : 4.4;
      bone.push([s * 16 * sp[2], sp[1] + 2, zp - 3, rr * 0.9], [s * 34 * sp[2], sp[1] + 20, zp, rr]); // cabeza y cuello costal hasta la apófisis transversa
      for (let u = 0.04; u <= 1.0001; u += 0.04) {
        const th = ((30 + u * (THM[i] - 30)) * Math.PI) / 180, z = zp + DROP[i] * (0.3 * u + 0.7 * Math.pow(u, 1.6)), k = key(CAGE, Math.min(610, Math.max(252, z)));
        const p = [s * k[2] * Math.sin(th), k[1] + k[3] * Math.cos(th), z, rr];
        if (THM[i] * u > 135 && i < 10) cart.push(p); else bone.push(p);
      }
      if (cart.length && bone.length) cart.unshift(bone[bone.length - 1]);
      tube('bone', bone); tube('marrow', bone.map(([x, y, z, r]) => [x, y, z, r - 1.8]));
      if (cart.length > 1) tube('cart', cart.map(([x, y, z, r]) => [x, y, z, r - 0.5]));
    });
  }
  blob('bone', [[270, 0, -90, 22, 9], [300, 0, -94, 20, 8], [330, 0, -96, 15, 7], [420, 0, -98, 14, 7], [460, 0, -98, 10, 5], [476, 0, -96, 4, 3]]);
  blob('marrow', [[272, 0, -90, 18, 6], [300, 0, -94, 16, 5], [330, 0, -96, 11, 4.5], [420, 0, -98, 10, 4.5], [458, 0, -98, 6, 3]]);
  both((s) => { const CL = [[s * 20, -84, 268, 8], [s * 70, -74, 258, 7], [s * 130, -40, 252, 7]]; tube('bone', CL); tube('marrow', CL.map(([x, y, z, r]) => [x, y, z, r - 3])); });
  both((s) => blob('bone', [[258, s * 100, 40, 36, 7, s * 40], [290, s * 108, 50, 46, 4.5, s * 38], [330, s * 112, 60, 40, 3.2, s * 35], [380, s * 110, 70, 30, 5, s * 40], [412, s * 104, 76, 12, 4, s * 45]]));
  both((s) => { ell3('bone', s * 168, 0, 258, 24, 24, 22, 0, { when: (v) => v.armsDown }); const H = [[s * 180, 6, 270, 13], [s * 190, 10, 550, 12]]; tube('bone', H, { when: (v) => v.armsDown }); tube('marrow', H.map(([x, y, z, r]) => [x, y, z, r - 5]), { when: (v) => v.armsDown }); tube('bone', [[s * 186, 4, 570, 8], [s * 180, 0, 760, 7]], { when: (v) => v.armsDown }); tube('bone', [[s * 196, 18, 570, 8], [s * 192, 20, 760, 7]], { when: (v) => v.armsDown }); });
  // prótesis de cadera derecha
  ell3('metal', -98, 10, 834, 22, 22, 22, 0, { tag: 'prosthesis', when: (v) => v.hipProsthesis });
  tube('metal', [[-98, 10, 840, 7], [-112, 22, 862, 7], [-104, 18, 930, 6.5], [-94, 16, 1000, 5]], { tag: 'prosthesis', when: (v) => v.hipProsthesis });
  fn(262, 280, (z, v) => (v.necklace ? [C(-10, -96, 3, 'metal'), C(8, -97, 3, 'metal')] : []));

  // ================= CRÁNEO Y ENCÉFALO =================
  // cavidad craneal (tabla interna); bóveda: tabla externa, díploe y tabla interna
  const CAV = [[6, 0, 0, 18, 22], [12, 0, 1, 38, 47], [22, 0, 1, 53, 66], [40, 0, 0, 64, 80], [60, 0, 0, 67, 84], [75, 0, 1, 67, 84], [82, 0, 4, 66, 80], [88, 0, 9, 64, 75], [96, 0, 14, 62, 68], [104, 0, 16, 60, 62], [112, 0, 18, 59, 58], [120, 0, 20, 57, 54], [130, 0, 28, 50, 46], [138, 0, 34, 38, 34], [144, 0, 38, 22, 18], [148, 0, 40, 8, 7]];
  B.cavity = (z) => key(CAV, z);
  fn(6, 148, (z) => { const k = key(CAV, z); if (!k) return []; const [cx, cy, rx, ry] = k; return [E(cx, cy, rx + 6.6, ry + 6.6, 'bone'), E(cx, cy, rx + 5, ry + 5, 'diploe'), E(cx, cy, rx + 3, ry + 3, 'bone'), E(cx, cy, rx + 1.2, ry + 1.2, 'csf')]; });
  // hemisferios cerebrales (la corteza, la sustancia blanca y los surcos se generan en la textura)
  const CB = [[8, 0, 0, 16, 20], [12, 0, 1, 35.5, 44.5], [22, 0, 1, 50.8, 63.8], [40, 0, 0, 62, 78], [60, 0, 0, 65, 82], [75, 0, 1, 65, 82], [82, 0, 4, 64, 77], [88, 0, 10, 61, 70], [96, 0, 16, 56, 62], [102, 0, 22, 48, 52], [108, 0, 32, 34, 34], [112, 0, 42, 18, 16]];
  blob('cerebrum', CB, { wm: 0.86 });
  both((s) => ell3('cerebrum', s * 40, -12, 111, 17, 22, 15, 0, { wm: 0.5 })); // lóbulos temporales (fosa media)
  both((s) => ell3('cerebrum', s * 30, 48, 126, 28, 24, 20, 0, { wm: 0.45, folia: 1 })); // hemisferios cerebelosos
  ell3('cerebrum', 0, 52, 124, 9, 20, 16, 0, { wm: 0.4, folia: 1 }); // vermis
  tube('cerebrum', [[0, 16, 88, 13], [0, 18, 100, 14], [0, 20, 112, 15], [0, 22, 125, 13], [0, 24, 138, 9], [0, 26, 150, 6]], { wm: 0.55 }); // mesencéfalo, protuberancia y bulbo
  ell3('csf', 0, -6, 97, 11, 8, 4); // cisterna supraselar
  // sistema ventricular
  both((s) => { ell3('csf', s * 12, -2, 50, 7, 26, 14, s * 8); ell3('csf', s * 9, -27, 66, 6, 15, 10, s * 15); ell3('csf', s * 18, 44, 68, 5, 12, 12, s * -15); ell3('csf', s * 38, -12, 104, 3, 9, 6); });
  ell3('white', 0, -2, 46, 8, 42, 4); // cuerpo calloso
  ell3('csf', 0, 6, 75, 2.5, 10, 12); ell3('csf', 0, 36, 125, 5, 4, 8);
  // núcleos de la base, tálamos, cápsula interna, ínsula y cisuras de Silvio
  const LENT = [[-23, -16], [-34, -9], [-37, 6], [-31, 17], [-24, 8], [-21, -4]];
  both((s) => { const P = s > 0 ? mirrorP(LENT) : LENT; poly('gray', [[58, shrinkP(P, 0.4)], [64, P], [76, P], [82, shrinkP(P, 0.5)]]); });
  both((s) => { ell3('gray', s * 14, -22, 64, 6, 8, 12, s * 20); ell3('gray', s * 10, 14, 74, 8, 12, 12, s * 8); ell3('white', s * 15, 2, 70, 5, 18, 12, s * 12); ell3('gray', s * 46, -4, 70, 2.5, 20, 14, s * 12); ell3('csf', s * 58, -6, 72, 3, 18, 14, s * 20); });
  fn(8, 92, (z) => { const k = key(CB, z); if (!k) return []; const [, cy, , ry] = k; return [line(0, cy - ry * 1.02, 0, cy - ry * 0.42, 2, 'falx'), line(0, cy + ry * 0.35, 0, cy + ry * 1.02, 2, 'falx')]; });
  // hematoma subdural (variante): semiluna pegada a la tabla interna
  fn(20, 120, (z, v) => {
    const sd = v.subdural; if (!sd) return [];
    const u = (z - sd.z0) / (sd.z1 - sd.z0); if (u <= 0 || u >= 1) return [];
    const k = key(CAV, z); if (!k) return [];
    const [cx, cy, rx, ry] = k, tz = sd.t * Math.pow(Math.sin(Math.PI * u), 0.6), pts = [], n = 20;
    for (let i = 0; i <= n; i++) { const a = ((sd.a0 + ((sd.a1 - sd.a0) * i) / n) * Math.PI) / 180; pts.push([cx + (rx + 0.6) * Math.cos(a), cy + (ry + 0.6) * Math.sin(a)]); }
    for (let i = n; i >= 0; i--) { const f = i / n, a = ((sd.a0 + (sd.a1 - sd.a0) * f) * Math.PI) / 180, th = tz * Math.pow(Math.sin(Math.PI * f), 0.7); pts.push([cx + (rx - th) * Math.cos(a), cy + (ry - th) * Math.sin(a)]); }
    return [Pg(pts, 'hemorrhage', { sharp: 1 })];
  });
  // órbitas, globos oculares y nervios ópticos
  both((s) => { ell3('bone', s * 32, -62, 88, 18, 23, 16); ell3('fat', s * 32, -63, 88, 16.4, 21.4, 14.6); ell3('muscle', s * 45, -56, 88, 3, 13, 4); ell3('muscle', s * 19, -56, 88, 3, 13, 4); ell3('eye', s * 32, -74, 88, 12, 12, 12); ell3('lens', s * 32, -85, 88, 4, 2, 3.5); tube('white', [[s * 32, -62, 88, 2], [s * 12, -30, 96, 2]]); });
  ell3('bone', 0, -64, 92, 12, 20, 15); for (const ax of [-5, 5]) for (const ay of [-76, -66, -56]) ell3('air', ax, ay, 92, 3.6, 4.2, 12); // celdas etmoidales
  ell3('bone', 0, -24, 113, 17, 15, 11); ell3('air', 0, -24, 113, 15, 13, 9.5); // seno esfenoidal
  ell3('bone', 0, 0, 124, 9, 12, 20); // clivus
  // macizo facial: senos maxilares, fosas nasales, paladar, nariz y pabellones auriculares
  both((s) => { ell3('bone', s * 33, -58, 120, 19, 21, 17); ell3('air', s * 33, -58, 120, 17.4, 19.4, 15.6); });
  ell3('bone', 0, -70, 118, 13, 25, 24); ell3('air', -6, -70, 118, 5, 22, 22); ell3('air', 6, -70, 118, 5, 22, 22);
  ell3('bone', 0, -56, 138, 26, 26, 3);
  ell3('skin', 0, -94, 122, 11, 14, 22); both((s) => ell3('air', s * 5, -100, 136, 3, 4, 4));
  both((s) => { ell3('skin', s * 80, 10, 112, 6, 14, 24); ell3('bone', s * 56, 26, 120, 14, 14, 14); ell3('air', s * 56, 26, 120, 10, 10, 11); ell3('air', s * 44, 12, 116, 3, 3, 3); });
  // peñascos (hueso denso) entre la fosa media y la posterior
  both((s) => { const P = [[-14, 0], [-40, 12], [-62, 30], [-56, 38], [-30, 26], [-10, 12]], Q = s > 0 ? mirrorP(P) : P; poly('densebone', [[110, shrinkP(Q, 0.4)], [118, Q], [126, Q], [134, shrinkP(Q, 0.4)]]); });
  // mandíbula, dientes, lengua y glándulas
  both((s) => { const MD = [[s * 48, 10, 120, 6], [s * 50, -10, 150, 6], [s * 45, -40, 166, 6], [s * 28, -66, 172, 6], [0, -76, 175, 6]]; tube('bone', MD); tube('marrow', MD.map(([x, y, z, r]) => [x, y, z, r - 2.5])); tube('teeth', [[s * 28, -50, 146, 4], [s * 18, -66, 146, 4], [0, -72, 146, 4]]); tube('teeth', [[s * 26, -50, 153, 4], [s * 16, -64, 153, 4], [0, -70, 153, 4]]); ell3('muscle', s * 34, -30, 172, 10, 12, 10); });
  // laringe
  ell3('cart', 0, -26, 192, 15, 13, 9); ell3('air', 0, -24, 192, 8, 7, 10);
  // tiroides
  both((s) => ell3('thyroid', s * 18, -20, 222, 11, 17, 22)); ell3('thyroid', 0, -30, 225, 10, 5, 8);

  // ================= DISECCIÓN AÓRTICA (variante) =================
  B.vesselCenters = function (pts, z) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1, z1, r1] = pts[i], [x2, y2, z2, r2] = pts[i + 1];
      if (z < Math.min(z1, z2) || z > Math.max(z1, z2) || Math.abs(z2 - z1) < 0.6 * Math.hypot(x2 - x1, y2 - y1)) continue;
      const f = (z - z1) / (z2 - z1 || 1); out.push([x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, r1 + (r2 - r1) * f]);
    }
    return out;
  };
  fn(345, 670, (z, v) => {
    if (!v.dissection) return [];
    const out = [];
    for (const path of B.aortaPaths) for (const [cx, cy, r] of B.vesselCenters(path, z)) {
      const ang = cy < 0 ? 30 : -40 + (z - 375) * 0.1, a = (ang * Math.PI) / 180, dx = Math.cos(a + Math.PI / 2) * r, dy = Math.sin(a + Math.PI / 2) * r, pts = [];
      for (let i = 0; i <= 16; i++) { const t = ((ang - 90 + (180 * i) / 16) * Math.PI) / 180; pts.push([cx + (r - 0.5) * Math.cos(t), cy + (r - 0.5) * Math.sin(t)]); }
      out.push(Pg(pts, 'falseLumen', { sharp: 1 }), line(cx - dx, cy - dy, cx + dx, cy + dy, 1.6, 'flap'));
    }
    return out;
  });

  // ================= MUESTREO DE TUBOS =================
  let SZ, SX, SY, SR, SI, RMAX = 0;
  function buildSamples() {
    const S = [];
    TUBES.forEach((tb, id) => {
      const p = tb.pts;
      for (let i = 0; i < p.length - 1; i++) {
        const [x1, y1, z1, r1] = p[i], [x2, y2, z2, r2] = p[i + 1];
        const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1), step = Math.max(0.3, Math.min(1.5, Math.min(r1, r2) * 0.6)), n = Math.max(1, Math.ceil(len / step));
        for (let k = i === 0 ? 0 : 1; k <= n; k++) { const f = k / n, r = Math.max(0.3, r1 + (r2 - r1) * f); S.push([z1 + (z2 - z1) * f, x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, r, id]); RMAX = Math.max(RMAX, r); }
      }
    });
    S.sort((a, b) => a[0] - b[0]);
    const n = S.length; SZ = new Float32Array(n); SX = new Float32Array(n); SY = new Float32Array(n); SR = new Float32Array(n); SI = new Int32Array(n);
    S.forEach((s, i) => { SZ[i] = s[0]; SX[i] = s[1]; SY[i] = s[2]; SR[i] = s[3]; SI[i] = s[4]; });
    B.nSamples = n;
  }
  function tubeCircles(z) {
    if (!SZ) buildSamples();
    let lo = 0, hi = SZ.length; const z0 = z - RMAX;
    while (lo < hi) { const m = (lo + hi) >> 1; if (SZ[m] < z0) lo = m + 1; else hi = m; }
    const groups = new Map();
    for (let i = lo; i < SZ.length && SZ[i] <= z + RMAX; i++) {
      const dz = z - SZ[i], r = SR[i]; if (Math.abs(dz) >= r) continue;
      const re = Math.sqrt(r * r - dz * dz); if (re < 0.25) continue;
      let g = groups.get(SI[i]); if (!g) groups.set(SI[i], (g = []));
      g.push([SX[i], SY[i], re]);
    }
    for (const [id, g] of groups) {
      g.sort((a, b) => b[2] - a[2]);
      const keep = [];
      for (const c of g) { if (!keep.some((k) => Math.hypot(c[0] - k[0], c[1] - k[1]) + c[2] <= k[2] + 0.25)) keep.push(c); }
      groups.set(id, keep);
    }
    return groups;
  }

  // ================= CORTE AXIAL =================
  const polyCache = {};
  function pip(pts, x, y) { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) ins = !ins; } return ins; }
  B._polyAt = (t, z) => { const s = L.find((x) => x.k === 'poly' && x.t === t); const k = s && key(s.keys, z); return k && k[0]; };
  B.slice = function (z, v = {}) {
    const out = [], groups = tubeCircles(z);
    for (let j = 0; j < L.length; j++) {
      const s = L[j];
      if (!when(s.o, v)) continue;
      const ex = s.o.tag || s.o.wm || s.o.folia || s.o.gas || s.o.lvl ? { uid: j, tag: s.o.tag, wm: s.o.wm, folia: s.o.folia, gas: s.o.gas, gasLvl: s.o.gasLvl, lvl: s.o.lvl } : { uid: j };
      if (s.k === 'blob') { const k = key(s.keys, z); if (k) out.push(E(k[0], k[1], k[2], k[3], s.t, k[4], ex)); }
      else if (s.k === 'poly') { const k = key(s.keys, z); if (k) out.push(Pg(k[0], s.t, ex)); }
      else if (s.k === 'ell') { const d = (z - s.cz) / s.rz; if (Math.abs(d) < 1) { const f = Math.sqrt(1 - d * d); out.push(E(s.cx, s.cy, s.rx * f, s.ry * f, s.t, s.rot, ex)); } }
      else if (s.k === 'tube') { const g = groups.get(s.id); if (g) for (const [x, y, r] of g) out.push(C(x, y, r, s.t, ex)); }
      else if (s.k === 'fn') { if (z >= s.z0 && z <= s.z1) for (const sh of s.f(z, v)) out.push(sh); }
    }
    const dy = B.legDrop(z);
    if (dy > 0.05) for (const sh of out) { if (sh.k === 'e') sh.cy += dy; else sh.pts = sh.pts.map(([x, y]) => [x, y + dy]); }
    return out;
  };
  B.region = (z) => (z < 158 ? 'head' : z < 252 ? 'neck' : z < 490 ? 'thorax' : z < 900 ? 'abdomen' : 'limb');
  B.tableY = (z, v = {}) => { let y = z < 150 ? 104 : z < 255 ? 104 + (18 * (z - 150)) / 105 : 122; if (v.obese) y += 30 * sm(470, 520, z) * (1 - sm(880, 960, z)); return y; };
  /** descenso de las piernas hasta apoyar en la mesa (las piernas se modelan centradas en y = 0) */
  B.legDrop = (z) => { if (z <= 870) return 0; const k = key(LEG, Math.max(885, Math.min(1750, z))); return (114 - k[3]) * sm(870, 940, z); };
})();
