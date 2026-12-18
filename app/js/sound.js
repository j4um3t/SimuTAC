/* SimuTAC · Sonido de la sala de exploración, sintetizado en el propio equipo (Web Audio, sin archivos):
 * giro del gantry (motor y aire, con arranque y parada), tono y silbido de la exposición, motor de la mesa,
 * inyector, arranque del sistema y la voz «Auto Voice» (síntesis de voz en castellano, si el sistema la tiene).
 * Se activa o se silencia con el botón de altavoz de la consola. */
(function () {
  const ST = window.ST, DB = ST.db;
  let ctx = null, master = null, noise = null, gantry = null, xray = null, table = null, spinOff = null;
  const enabled = () => DB.settings.sound !== false;
  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const now = () => ctx.currentTime;
  const ramp = (param, v, t) => { const n = now(); param.cancelScheduledValues(n); param.setValueAtTime(param.value, n); param.linearRampToValueAtTime(v, n + t); };
  const stopLater = (nodes, ms) => setTimeout(() => nodes.forEach((x) => { try { x.stop(); } catch (e) { /* ya parado */ } }), ms);
  function noiseSrc() { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; return n; }

  /** Tono breve (avisos de la consola, inicio de exposición) */
  function beep(freq = 880, dur = 0.12, vol = 0.12, type = 'sine') {
    if (!enabled() || !ac()) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now();
    o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  /** Giro del gantry: zumbido del motor + soplo del aire modulado a la frecuencia de rotación */
  function gantryOn(rot = 0.5) {
    if (!enabled() || !ac()) return;
    clearTimeout(spinOff);
    const f = 1 / Math.max(0.28, rot || 0.5);
    if (gantry) { gantry.lfo.frequency.setTargetAtTime(f, now(), 0.4); ramp(gantry.g.gain, 1, 0.3); return; }
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const motor = ctx.createOscillator(); motor.type = 'sawtooth'; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; const gm = ctx.createGain(); gm.gain.value = 0.16;
    motor.connect(lp).connect(gm).connect(g);
    const air = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.6; const ga = ctx.createGain(); ga.gain.value = 0.22;
    air.connect(bp).connect(ga).connect(g);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lg.gain.value = 0.1; lfo.connect(lg).connect(ga.gain);
    const t = now();
    motor.frequency.setValueAtTime(18, t); motor.frequency.linearRampToValueAtTime(48, t + 1.6);
    bp.frequency.setValueAtTime(200, t); bp.frequency.linearRampToValueAtTime(650, t + 1.6);
    lfo.frequency.setValueAtTime(0.4, t); lfo.frequency.linearRampToValueAtTime(f, t + 1.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.0);
    [motor, air, lfo].forEach((x) => x.start(t));
    gantry = { g, motor, bp, lfo, nodes: [motor, air, lfo] };
  }
  function gantryOff(delay = 2500) {
    clearTimeout(spinOff);
    spinOff = setTimeout(() => {
      if (!gantry || !ctx) return; const G = gantry; gantry = null; const t = now();
      G.motor.frequency.setTargetAtTime(15, t, 0.6); G.bp.frequency.setTargetAtTime(180, t, 0.6); G.lfo.frequency.setTargetAtTime(0.3, t, 0.6);
      ramp(G.g.gain, 0, 2.2); stopLater(G.nodes, 2400);
    }, delay);
  }

  /** Exposición: tono de la consola y silbido agudo del generador mientras dura */
  function xrayOn() {
    if (!enabled() || !ac()) return;
    if (xray) return;
    beep(988, 0.09, 0.08); setTimeout(() => beep(1319, 0.12, 0.07), 110);
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2950; const go = ctx.createGain(); go.gain.value = 0.018; o.connect(go).connect(g);
    const n = noiseSrc(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500; const gn = ctx.createGain(); gn.gain.value = 0.035; n.connect(hp).connect(gn).connect(g);
    o.start(); n.start(); ramp(g.gain, 1, 0.15);
    xray = { g, nodes: [o, n] };
  }
  function xrayOff() { if (!xray || !ctx) return; const X = xray; xray = null; ramp(X.g.gain, 0, 0.12); stopLater(X.nodes, 300); }
  /** Exposición muy breve (imágenes de monitorización del SmartPrep) */
  function pulse() { if (!enabled() || !ac()) return; xrayOn(); setTimeout(xrayOff, 220); }

  /** Motor de la mesa */
  function tableStart() {
    if (!enabled() || !ac() || table) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 95; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const go = ctx.createGain(); go.gain.value = 0.05; o.connect(lp).connect(go).connect(g);
    const n = noiseSrc(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 1.2; const gn = ctx.createGain(); gn.gain.value = 0.08; n.connect(bp).connect(gn).connect(g);
    o.start(); n.start(); ramp(g.gain, 1, 0.2);
    table = { g, nodes: [o, n] };
  }
  function tableStop() { if (!table || !ctx) return; const T = table; table = null; ramp(T.g.gain, 0, 0.25); stopLater(T.nodes, 400); }
  function tableMove(sec = 0.9) { tableStart(); setTimeout(tableStop, sec * 1000); }

  /** Inyector: clic de inicio y la bomba durante un momento */
  function injector() {
    if (!enabled() || !ac()) return;
    beep(660, 0.06, 0.08, 'square');
    const g = ctx.createGain(); g.gain.value = 0; g.connect(master);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 140; const go = ctx.createGain(); go.gain.value = 0.04; o.connect(go).connect(g);
    o.start(); ramp(g.gain, 1, 0.2); setTimeout(() => { ramp(g.gain, 0, 0.4); stopLater([o], 500); }, 1400);
  }

  /** Arranque del sistema: secuencia de tonos y ventiladores */
  function powerOn() { if (!enabled() || !ac()) return; [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.18, 0.07), i * 160)); }

  /** Auto Voice: instrucciones de respiración con la voz del sistema (castellano si está disponible) */
  function say(text) {
    if (!enabled() || !window.speechSynthesis || !text) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices();
      u.lang = 'es-ES'; u.rate = 0.95; u.volume = 0.9;
      const v = voices.find((x) => /^es[-_]ES/i.test(x.lang)) || voices.find((x) => /^es/i.test(x.lang)); if (v) u.voice = v;
      speechSynthesis.speak(u);
    } catch (e) { /* sin síntesis de voz */ }
  }

  function stopAll() { clearTimeout(spinOff); xrayOff(); tableStop(); if (gantry) { const G = gantry; gantry = null; ramp(G.g.gain, 0, 0.3); stopLater(G.nodes, 400); } try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { /* nada */ } }

  ST.sound = { enabled, beep, gantryOn, gantryOff, xrayOn, xrayOff, pulse, tableStart, tableStop, tableMove, injector, powerOn, say, stopAll,
    set(on) { DB.settings.sound = !!on; ST.save(); if (!on) stopAll(); else ac(); },
    /** Botón de altavoz para la consola */
    toggleButton() {
      const b = ST.h('button', { class: 'btn ghost small soundbtn', title: 'Sonido de la sala (gantry, exposición, mesa y Auto Voice)' });
      const paint = () => { b.textContent = enabled() ? '🔊 Sonido' : '🔇 Silencio'; };
      b.onclick = () => { ST.sound.set(!enabled()); paint(); }; paint(); return b;
    },
  };
  // el navegador solo permite el audio tras una acción del usuario: se prepara con el primer clic
  window.addEventListener('pointerdown', () => { if (enabled()) ac(); }, { passive: true });
  // al salir de la consola se apaga todo
  window.addEventListener('hashchange', () => setTimeout(() => { if (!document.querySelector('.console')) stopAll(); }, 0));
})();
