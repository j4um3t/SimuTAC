/* SimuTAC · Motor físico simplificado
 * Modelo docente (no clínico) de:
 *  - farmacocinética del contraste yodado (primer paso + recirculación + espacio intersticial + excreción renal)
 *  - realce por compartimentos (UH) en función del tiempo desde el inicio de la inyección
 *  - ruido, dosis (CTDIvol, DLP, dosis efectiva) y velocidad de mesa
 * Valores orientativos alineados con el libro de texto del módulo y con Radiopaedia (fases de contraste).
 */
(function () {
  const ST = (window.ST = window.ST || {});
  const P = (ST.physics = {});

  const DT = 0.5; // s
  const TMAX = 1200; // s (20 min)
  const N = Math.round(TMAX / DT) + 1;
  P.DT = DT;
  P.TMAX = TMAX;

  const HU_PER_MGI = 26; // UH por mgI/ml a 120 kV (aprox.)

  // Factores de kV
  P.iodineKvFactor = (kv) => ({ 80: 1.45, 100: 1.22, 120: 1.0, 140: 0.86 }[kv] || 1);
  P.noiseKvFactor = (kv) => ({ 80: 1.9, 100: 1.35, 120: 1.0, 140: 0.82 }[kv] || 1);

  // Catéteres: flujo máximo recomendado (ml/s)
  P.catheters = {
    '24G': { color: 'Amarillo', max: 1.5 },
    '22G': { color: 'Azul', max: 3 },
    '20G': { color: 'Rosa', max: 5 },
    '18G': { color: 'Verde', max: 7 },
  };

  // Retardo venoso (s) desde el punto de inyección a la aurícula derecha
  P.venousDelay = {
    mano_der: 6, mano_izq: 7.5, antebrazo_der: 5, antebrazo_izq: 6.5,
    flexura_der: 4.5, flexura_izq: 6, pie: 12, central: 2,
  };

  function lowpass(src, tau) {
    // filtro de primer orden (dispersión)
    const out = new Float32Array(src.length);
    if (tau <= 0) { out.set(src); return out; }
    const a = DT / (tau + DT);
    let y = 0;
    for (let i = 0; i < src.length; i++) { y += a * (src[i] - y); out[i] = y; }
    return out;
  }
  function delay(src, d) {
    const out = new Float32Array(src.length);
    const k = Math.round(d / DT);
    for (let i = 0; i < src.length; i++) out[i] = i - k >= 0 ? src[i - k] : 0;
    return out;
  }
  function comb(...terms) {
    // terms: [factor, array]
    const out = new Float32Array(N);
    for (const [f, arr] of terms) for (let i = 0; i < N; i++) out[i] += f * arr[i];
    return out;
  }
  function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  P.smoothstep = smoothstep;

  /**
   * Simula la llegada del contraste.
   * patient: {weight, coFactor (1 normal, <1 gasto bajo), gfr}
   * inj: {conc mgI/ml, vol ml, flow ml/s, saline ml, site, dilution (0-1, 1 = sin diluir)}
   * Devuelve curvas de incremento de UH (a 120 kV) indexadas cada DT.
   */
  P.simulate = function (patient, inj) {
    const w = patient.weight || 70;
    const co = 95 * Math.pow(w / 70, 0.75) * (patient.coFactor || 1); // ml/s
    const gfr = patient.gfr == null ? 90 : patient.gfr; // ml/min
    const conc = (inj.conc || 350) * (inj.dilution || 1);
    const flow = Math.max(0.1, inj.flow || 0);
    const chaser = (inj.saline || 0) >= 20;
    const vol = Math.max(0, (inj.vol || 0) - (chaser ? 0 : 12)); // espacio muerto sin suero
    const dur = vol / flow;
    const tv = (P.venousDelay[inj.site] || 6) / (patient.coFactor || 1);
    const tp = 7 / (patient.coFactor || 1);

    // tasa de yodo inyectada (mgI/s)
    const r = new Float32Array(N);
    for (let i = 0; i < N; i++) { const t = i * DT; r[i] = t < dur ? flow * conc : 0; }

    // primer paso: concentración en corazón derecho (mgI/ml)
    const rh = lowpass(delay(r, tv), chaser ? 1.5 : 4);
    const cRH = new Float32Array(N);
    for (let i = 0; i < N; i++) cRH[i] = rh[i] / co;

    // Recirculación: modelo bicompartimental (sangre / intersticio) + aclaramiento renal
    const vb = 70 * w, ve = 150 * w;
    const kt = 1 / 180 / (1 + vb / ve);
    const cl = (gfr / 60) * 0.55; // ml/s de sangre aclarados (plasma)
    const rin = delay(r, tv + tp + 9);
    const cb = new Float32Array(N), ce = new Float32Array(N);
    let b = 0, e = 0;
    for (let i = 0; i < N; i++) {
      const db = (rin[i] - kt * vb * (b - e) - cl * b) / vb;
      const de = (kt * vb * (b - e)) / ve;
      b += db * DT; e += de * DT; cb[i] = b; ce[i] = e;
    }

    // Arterias (aorta torácica como referencia)
    const firstA = lowpass(delay(cRH, tp), 2.5);
    const A = new Float32Array(N), PA = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      A[i] = HU_PER_MGI * (0.92 * firstA[i] + cb[i]);
      PA[i] = HU_PER_MGI * (cRH[i] + cb[i]);
    }
    const Aabd = delay(A, 2);
    const E = new Float32Array(N); for (let i = 0; i < N; i++) E[i] = HU_PER_MGI * ce[i];
    const B = new Float32Array(N); for (let i = 0; i < N; i++) B[i] = HU_PER_MGI * cb[i];

    const PV = comb([0.85, lowpass(lowpass(delay(Aabd, 10), 8), 8)]);
    const HV = comb([0.9, lowpass(delay(comb([0.3, Aabd], [0.7, PV]), 6), 8)]);
    const IVCinf = comb([0.75, lowpass(delay(Aabd, 22), 16)]);
    const IVCsup = comb([0.5, IVCinf], [0.5, lowpass(delay(Aabd, 8), 6)]);

    // Vena cava superior / vena de inyección: contraste sin diluir durante la inyección
    const SVC = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const t = i * DT;
      const during = t > tv - 2 && t < tv + dur + (chaser ? 2 : 25);
      const fade = chaser ? 1 : Math.max(0.15, 1 - Math.max(0, t - (tv + dur)) / 30);
      SVC[i] = during ? HU_PER_MGI * conc * 0.12 * fade : PA[i] * 0.9;
    }

    const lpA4 = lowpass(Aabd, 4);
    const liver = comb([0.07, lowpass(Aabd, 6)], [0.24, lowpass(delay(PV, 4), 14)], [0.25, E]);
    const spleenFast = comb([0.42, lpA4], [0.2, E]);
    const spleenSlow = comb([0.42, lowpass(delay(Aabd, 6), 14)], [0.2, E]);
    const pancreas = comb([0.32, lpA4], [0.18, E]);
    const cortex = comb([0.5, lowpass(Aabd, 3)], [0.3, lowpass(B, 25)], [0.2, E]);
    const medulla = comb([0.55, lowpass(lowpass(delay(Aabd, 25), 30), 25)], [0.3, E]);
    const myocard = comb([0.25, lowpass(A, 4)], [0.2, E]);
    const muscle = comb([0.1, lowpass(Aabd, 10)], [0.15, E]);
    const bowelWall = comb([0.35, lowpass(Aabd, 5)], [0.25, E]);
    const brain = comb([0.012, A], [0.01, B]);
    const sinus = comb([0.9, lowpass(delay(A, 5), 5)]);
    const lungPar = comb([0.02, PA]);
    const femoral = delay(lowpass(A, 3), 7);
    const popliteal = delay(lowpass(A, 4), 11);

    // Excreción renal (sistema colector y vejiga)
    const exF = new Float32Array(N), bladder = new Float32Array(N);
    const gfrF = Math.min(1.3, gfr / 90);
    const cbDel = delay(cb, 90);
    for (let i = 0; i < N; i++) {
      const t = i * DT;
      exF[i] = HU_PER_MGI * Math.min(45, 14 * cbDel[i] * gfrF) * smoothstep(150 / Math.max(gfrF, 0.25), 420 / Math.max(gfrF, 0.25), t);
      bladder[i] = HU_PER_MGI * Math.min(28, 7 * cbDel[i] * gfrF) * smoothstep(200 / Math.max(gfrF, 0.25), 900 / Math.max(gfrF, 0.25), t);
    }

    // Lesiones tipo
    const hcc = new Float32Array(N), rcc = new Float32Array(N), meta = new Float32Array(N), falseLumen = new Float32Array(N), blush = new Float32Array(N);
    const lpA3 = lowpass(Aabd, 3);
    const fl = lowpass(delay(Aabd, 7), 12);
    for (let i = 0; i < N; i++) {
      const t = i * DT;
      hcc[i] = 0.6 * lpA3[i] * Math.exp(-Math.max(0, t - 40) / 25) + 0.15 * E[i];
      rcc[i] = 0.7 * lpA3[i] * Math.exp(-Math.max(0, t - 45) / 40) + 0.12 * E[i];
      meta[i] = 0.3 * liver[i];
      falseLumen[i] = 0.85 * fl[i];
    }
    for (let i = 0; i < N; i++) {
      const t = i * DT;
      // extravasación activa: aparece en arterial y aumenta/persiste (se acumula) en portal
      blush[i] = Math.max(0.9 * lpA4[i] * smoothstep(15, 35, t), 0.8 * lpA4[Math.max(0, i - 40)] * smoothstep(30, 80, t), 0.7 * B[i] * smoothstep(40, 120, t) * 2.2);
    }

    return {
      dur, tv, tp, co, chaser, conc, flow,
      curves: {
        aorta: A, aortaAbd: Aabd, pa: PA, rheart: PA, lheart: A, pv: PV, hv: HV, ivcInf: IVCinf, ivcSup: IVCsup, svc: SVC,
        liver, spleenFast, spleenSlow, pancreas, cortex, medulla, myocard, muscle, bowelWall, brain, sinus, lungPar,
        femoral, popliteal, carotid: delay(A, 1.5), cerebral: delay(A, 2.5), iliac: delay(lowpass(A, 3), 4),
        pelvisRenal: exF, bladder, blood: B, interstitial: E,
        hcc, rcc, meta, falseLumen, blush,
        hemangioma: lowpass(B, 30),
      },
    };
  };

  P.at = function (curve, t) {
    if (!curve || t == null || t < 0) return 0;
    const x = t / DT; const i = Math.floor(x);
    if (i >= curve.length - 1) return curve[curve.length - 1];
    const f = x - i; return curve[i] * (1 - f) + curve[i + 1] * f;
  };

  /** Clasifica la fase obtenida a un tiempo t (s desde el inicio de la inyección) */
  P.classifyPhase = function (sim, t) {
    if (!sim || t == null) return { id: 'basal', label: 'Sin contraste (basal)' };
    const c = sim.curves;
    if (!sim._peaks) { const pk = (x) => { let m = 0; for (let i = 0; i < x.length; i++) if (x[i] > m) m = x[i]; return m || 1; }; sim._peaks = { liver: pk(c.liver), pv: pk(c.pv) }; }
    const a = P.at(c.aortaAbd, t), pv = P.at(c.pv, t), liv = P.at(c.liver, t), cx = P.at(c.cortex, t), md = P.at(c.medulla, t), pel = P.at(c.pelvisRenal, t), pa = P.at(c.pa, t);
    const L = liv / sim._peaks.liver;
    if (a < 40 && pa < 60) return { id: 'basal', label: 'Sin realce (el contraste aún no ha llegado)' };
    if (pel > 150) return { id: 'excretora', label: 'Fase excretora (tardía)' };
    if (pa > 1.8 * a && pa > 150) return { id: 'pulmonar', label: 'Fase arterial pulmonar' };
    if (a > 150 && pv < 0.3 * a && L < 0.45) return { id: 'arterial_precoz', label: 'Fase arterial precoz' };
    if (a > 120 && L < 0.8 && md < 0.75 * cx) return { id: 'arterial_tardia', label: 'Fase arterial tardía (corticomedular)' };
    if (md < 0.9 * cx) return { id: 'portal', label: 'Fase portal (venosa)' };
    return { id: 'nefrografica', label: 'Fase nefrográfica / venosa tardía' };
  };

  P.phaseNames = {
    basal: 'Sin contraste', pulmonar: 'Arterial pulmonar', arterial_precoz: 'Arterial precoz', arterial_tardia: 'Arterial tardía',
    portal: 'Portal', nefrografica: 'Nefrográfica / tardía', excretora: 'Excretora',
  };

  // ---------- Ruido, velocidad y dosis ----------
  P.detectorConfigs = { '16x0.625': 10, '32x0.625': 20, '64x0.625': 40 };

  P.tableSpeed = (p) => (p.pitch * (P.detectorConfigs[p.collimation] || 40)) / p.rotation; // mm/s

  P.sizeFactor = (region, diam) => Math.pow((region === 'head' ? 180 : region === 'neck' ? 200 : diam || 300) / 300, 1.6);
  P.kernelNoise = { soft: 0.75, standard: 1, detail: 1.45, lung: 2.1, bone: 2.4 };
  P.iterFactor = (asir) => Math.max(0.35, 1 - 0.008 * (asir || 0));

  /** mAs por rotación. Con mA automático (AutomA/SmartmA) el sistema busca el índice de ruido (NI) prescrito,
   *  usando el tamaño estimado en el topograma, dentro de los límites de mA. */
  P.effectiveMas = function (p, patient, region, shift) {
    const rot = p.rot || p.rotation || 0.5;
    let mas, limited = null;
    if (p.maMode === 'auto' || p.autoMa) {
      const ni = p.ni || 12, thk = Math.max(0.5, p.thick || p.thickness || 5);
      let sF = P.sizeFactor(region, patient.diam);
      if (p.scoutKv && p.scoutKv !== p.kv) sF *= p.scoutKv > p.kv ? 0.8 : 1.25; // estimación errónea por kV distinto en el topograma
      if (p.scoutOffset) sF *= 1 + p.scoutOffset / 400; // paciente fuera del isocentro: el topograma magnifica o reduce
      mas = 200 * Math.pow((11 * P.noiseKvFactor(p.kv) * sF * Math.sqrt(5 / thk)) / ni, 2);
      const lo = (p.maMin || 80) * rot, hi = (p.maMax || 600) * rot;
      if (mas > hi) { mas = hi; limited = 'max'; } else if (mas < lo) { mas = lo; limited = 'min'; }
    } else mas = (p.ma || 200) * rot;
    if (shift && shift.cold) { const cap = 150 * rot; if (mas > cap) { mas = cap; limited = 'frio'; } }
    p._limited = limited;
    return mas;
  };

  P.noiseSigma = function (p, patient, region, shift, extra = {}) {
    const mas = p._mas || P.effectiveMas(p, patient, region, shift);
    const sF = P.sizeFactor(region, patient.diam);
    const thk = Math.max(0.5, extra.thick || p.thick || p.thickness || 5);
    let s = 11 * Math.sqrt(200 / mas) * Math.sqrt(5 / thk) * P.noiseKvFactor(p.kv) * sF * (P.kernelNoise[extra.kernel || p.kernel] || 1) * P.iterFactor(p.asir);
    if (extra.offCenter) s *= 1 + Math.min(0.6, Math.abs(extra.offCenter) / 80);
    if (extra.armsDown) s *= 1.35;
    return s;
  };

  /** Dosis: CTDIvol (mGy), DLP (mGy·cm) incluido el sobrerrango helicoidal, y dosis efectiva (mSv) */
  P.dose = function (p, region, lengthMm) {
    const mas = p._mas || (p.ma || 200) * (p.rot || 0.5);
    const c = region === 'head' ? 16 : 6.8; // mGy por 100 mAs a 120 kV (maniquí de 16 / 32 cm)
    const pitch = p.type === 'axial' ? 1 : Math.max(0.3, p.pitch || 1);
    const ctdi = ((c * mas) / 100) * Math.pow(p.kv / 120, 2.5) / pitch;
    const over = p.type === 'axial' ? 0 : (P.detectorConfigs[p.coll] || 40) * 0.8;
    const dlp = ctdi * ((Math.abs(lengthMm) + over) / 10);
    const k = { head: 0.0021, neck: 0.0059, thorax: 0.014, abdomen: 0.015, tap: 0.015, limb: 0.0008, pelvis: 0.015 }[region] || 0.015;
    return { ctdi, dlp, eff: dlp * k };
  };
  P.scanTime = function (p, lengthMm) {
    const cov = P.detectorConfigs[p.coll] || 40;
    if (p.type === 'axial') { const n = Math.ceil(Math.abs(lengthMm) / cov); return n * (p.rot || 1) + (n - 1) * 0.6; }
    return Math.abs(lengthMm) / P.tableSpeed({ pitch: p.pitch, collimation: p.coll, rotation: p.rot });
  };
  // Dosis Check (notificación por serie, valores orientativos)
  P.doseCheck = { head: { ctdi: 80 }, neck: { ctdi: 50 }, thorax: { ctdi: 50 }, abdomen: { ctdi: 50 }, tap: { ctdi: 50 }, limb: { ctdi: 50 } };

  P.drl = { head: { ctdi: 60, dlp: 1000 }, neck: { ctdi: 25, dlp: 600 }, thorax: { ctdi: 12, dlp: 400 }, abdomen: { ctdi: 15, dlp: 700 }, tap: { ctdi: 15, dlp: 1000 }, limb: { ctdi: 15, dlp: 300 } };

  P.windows = {
    cerebro: { label: 'Cerebro', ww: 100, wl: 50 },
    subdural: { label: 'Subdural', ww: 200, wl: 75 },
    mediastino: { label: 'Mediastino / partes blandas', ww: 500, wl: 50 },
    abdomen: { label: 'Abdomen', ww: 400, wl: 40 },
    higado: { label: 'Hígado', ww: 150, wl: 70 },
    pulmon: { label: 'Pulmón', ww: 1500, wl: -400 },
    hueso: { label: 'Hueso', ww: 3000, wl: 800 },
    angio: { label: 'Angio', ww: 700, wl: 200 },
    estandar: { label: 'Estándar', ww: 500, wl: 50 },
  };
})();
