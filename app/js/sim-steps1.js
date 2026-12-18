/* SimuTAC · Pasos 1–4: equipo, paciente, preparación y vía venosa */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim;

  SIM.progress = function (el, ms, label) {
    return new Promise((res) => {
      const bar = h('div', { class: 'prog' }, h('i'), h('span', null, label)); SIM.put(clear(el), bar);
      const t0 = Date.now(); const iv = setInterval(() => { const f = Math.min(1, (Date.now() - t0) / ms); bar.firstChild.style.width = f * 100 + '%'; if (f >= 1) { clearInterval(iv); res(); } }, 60);
    });
  };

  // ───────────── 1. Equipo (inicio de jornada) ─────────────
  const MATERIAL = [
    { id: 'inyector', t: 'Inyector operativo: jeringas, alargaderas y fungible preparados', ok: true, ra: 'RA1', ce: 'b' },
    { id: 'contraste', t: 'Contraste: caducidad comprobada, almacenado a 20–25 °C protegido de la luz y calentador a 37 °C', ok: true, ra: 'RA2', ce: 'd' },
    { id: 'carro', t: 'Carro de paradas revisado, oxígeno y aspiración operativos', ok: true, ra: 'RA2', ce: 'h' },
    { id: 'prot', t: 'Delantales plomados y protectores disponibles y en buen estado', ok: true, ra: 'RA1', ce: 'j' },
    { id: 'worklist', t: 'Lista de trabajo (worklist) actualizada desde el RIS', ok: true, ra: 'RA1', ce: 'b' },
    { id: 'puerta', t: 'Dejar la puerta de la sala abierta durante el calentamiento para ventilar', ok: false, ra: 'RA1', ce: 'j' },
  ];
  SIM.steps.equipo = {
    render(stage, run) {
      const sh = ST.shift(); const e = (run.s.eq = run.s.eq || { room: false, mat: [], did: [] });
      const status = h('div', { class: 'eqstatus' });
      const work = h('div', { class: 'eqwork' });
      const paint = () => {
        SIM.put(clear(status), 
          h('div', { class: 'kv' }, h('span', null, 'Sistema'), h('b', { class: sh.on ? 'ok' : 'bad' }, sh.on ? 'Encendido' : 'Apagado')),
          h('div', { class: 'kv' }, h('span', null, 'Tubo'), h('b', { class: sh.cold ? 'bad' : 'ok' }, sh.cold ? (sh.warm ? 'Frío (más de 2 h sin uso)' : 'Frío (sin calentar hoy)') : 'Caliente · ' + (sh.warmAt ? 'calentado a las ' + new Date(sh.warmAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''))),
          h('div', { class: 'kv' }, h('span', null, 'Calibración de aire (Fast Cal)'), h('b', { class: sh.cal ? 'ok' : 'bad' }, sh.cal ? 'Realizada hoy' : 'Pendiente')));
      };
      const act = async (what) => {
        if (what === 'on') { await SIM.progress(work, 1800, 'Arrancando el sistema (llave y botón de encendido; gantry y ordenador)…'); sh.on = true; ST.sound.powerOn(); e.did.push('on'); SIM.note(run, 'Sistema encendido.'); }
        if (what === 'warm') {
          if (!sh.on) return ST.toast('Primero enciende el sistema.', 'warn');
          if (!e.room) { e.did.push('warm_noroom'); SIM.note(run, 'Calentamiento lanzado sin comprobar que la sala está vacía.', 'bad'); }
          ST.sound.gantryOn(0.5); ST.sound.xrayOn();
          await SIM.progress(work, 3500, 'Tube Warm-up: exposiciones sin paciente para calentar el ánodo…'); SIM.xray(false); ST.sound.xrayOff(); ST.sound.gantryOff(1200);
          sh.warm = true; sh.warmAt = Date.now(); e.did.push('warm'); SIM.note(run, 'Calentamiento del tubo realizado.');
        }
        if (what === 'cal') {
          if (!sh.on) return ST.toast('Primero enciende el sistema.', 'warn');
          if (!e.did.includes('warm') && sh.cold) { e.did.push('cal_cold'); SIM.note(run, 'Calibración realizada con el tubo frío (antes del calentamiento).', 'warn'); }
          if (!e.room) e.did.push('cal_noroom');
          ST.sound.gantryOn(0.5); ST.sound.xrayOn();
          await SIM.progress(work, 2500, 'Fast Cal: calibración de aire con el gantry vacío…'); ST.sound.xrayOff(); ST.sound.gantryOff(1200); sh.cal = true; sh.noCal = false; e.did.push('cal'); SIM.note(run, 'Calibración de aire realizada.');
        }
        ST.save(); ST.shift(); paint(); SIM.tick(run); SIM.put(clear(work), h('div', { class: 'muted small' }, 'Listo.'));
      };
      paint();
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Antes del primer paciente (o si el tubo lleva tiempo sin usarse) prepara el equipo como en el «Daily Prep» de la consola. El orden importa.'),
        h('div', { class: 'cols2' },
          SIM.panel('Estado del equipo', status,
            SIM.chk('He comprobado que la sala está vacía y la puerta cerrada', e.room, (v) => (e.room = v)),
            h('div', { class: 'row wrap' },
              h('button', { class: 'btn', onclick: () => act('on') }, '⏻ Encender sistema'),
              h('button', { class: 'btn', onclick: () => act('warm') }, 'Tube Warm-up (calentamiento)'),
              h('button', { class: 'btn', onclick: () => act('cal') }, 'Fast Cal (calibración)')), work),
          SIM.panel('Comprobaciones antes de empezar', h('p', { class: 'muted small' }, 'Marca solo lo que debe hacerse.'),
            ST.shuffle(MATERIAL, PRNG(run.seed)).map((m) => SIM.chk(m.t, e.mat.includes(m.id), (v) => { const a = new Set(e.mat); v ? a.add(m.id) : a.delete(m.id); e.mat = [...a]; })))));
    },
    ready(run) { return ST.shift().on ? null : 'El sistema está apagado: enciéndelo antes de continuar.'; },
    evaluate(run) {
      const sh = ST.shift(), e = run.s.eq;
      const didWarm = e.did.includes('warm'), didCal = e.did.includes('cal');
      if (!didWarm) SIM.add(run, 'equipo', 'RA1', 'a', !sh.cold, 'Calentamiento del tubo', { fb: sh.cold ? 'El tubo estaba frío y no lo calentaste: el equipo limita la intensidad (mA) para proteger el tubo y las imágenes tendrán más ruido.' : 'El tubo ya estaba caliente en esta jornada.', ref: 'U1' });
      else SIM.add(run, 'equipo', 'RA1', 'a', true, 'Calentamiento del tubo', { fb: 'Correcto: se calienta al inicio del turno o cuando el tubo se ha enfriado.', ref: 'U1' });
      if (!didCal) SIM.add(run, 'equipo', 'RA1', 'a', !!sh.cal, 'Calibración de aire', { fb: sh.cal ? 'Ya estaba realizada hoy.' : 'Sin calibración aparecen artefactos en anillo (por la diferente respuesta de los detectores).', ref: 'U1, U4' });
      else SIM.add(run, 'equipo', 'RA1', 'a', !e.did.includes('cal_cold'), 'Orden: calentamiento antes de la calibración', { fb: e.did.includes('cal_cold') ? 'La calibración debe hacerse con el tubo ya caliente.' : 'Correcto.', ref: 'U1' });
      if (didWarm || didCal) SIM.add(run, 'equipo', 'RA1', 'j', e.room && !e.did.includes('warm_noroom'), 'Sala vacía y puerta cerrada antes de emitir radiación', { fb: e.room ? 'Correcto.' : 'Antes de cualquier exposición sin paciente (calentamiento, calibración) hay que comprobar que nadie queda en la sala.', ref: 'U1' });
      let good = 0; const miss = [];
      for (const m of MATERIAL) { const sel = e.mat.includes(m.id); if (sel === m.ok) good++; else miss.push((m.ok ? 'Faltó: ' : 'No debe hacerse: ') + m.t); }
      SIM.add(run, 'equipo', 'RA1', 'b', good / MATERIAL.length, 'Comprobación de material, contraste y equipo de urgencia', { fb: miss.join(' · ') || 'Correcto.', ref: 'U1, U2' });
      sh.noCal = !sh.cal; ST.save();
    },
    // consecuencia técnica (también en la sala libre, donde no se corrige): sin calibración aparecen anillos
    after() { const sh = ST.shift(); sh.noCal = !sh.cal; ST.save(); },
  };
  function PRNG(seed) { return ST.phantom.rng(seed); }

  // ───────────── 2. Paciente: petición, identificación y protocolo ─────────────
  SIM.steps.paciente = {
    render(stage, run) {
      const c = run.case, P = c.patient, s = run.s;
      const talk = h('div', { class: 'talk' });
      const ask = () => {
        const a = c.answers.identidad || (P.unknown ? 'No responde con claridad.' : `Me llamo ${P.nombre} ${P.ap1} ${P.ap2} y nací el ${ST.fdate(P.fnac)}.`);
        talk.append(h('div', { class: 'say me' }, '¿Me dice su nombre completo y su fecha de nacimiento?'), h('div', { class: 'say pt' }, a)); s.askedId = true;
      };
      const wrist = h('div', { class: 'wristband' }, h('div', { class: 'wb-bar' }), h('div', null, h('b', null, `${P.ap1} ${P.ap2}, ${P.nombre}`), h('div', null, `F. nac.: ${ST.fdate(P.fnac)} · NHC ${P.nhc}`), h('div', { class: 'small' }, `${P.sexo === 'F' ? 'Mujer' : 'Varón'} · ${c.request.servicio}`)));
      const wl = h('table', { class: 'tbl' }, h('tr', null, ['Hora', 'ID', 'Paciente', 'F. nac.', 'Procedimiento', 'Acc.'].map((x) => h('th', null, x))),
        h('tr', null, h('td', null, new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })), h('td', null, c.request.nhc || P.nhc), h('td', null, `${P.ap1} ${P.ap2}, ${P.nombre}`), h('td', null, ST.fdate(c.request.fnac || P.fnac)), h('td', null, c.request.prueba), h('td', null, c.request.acc)));
      const verif = SIM.radio('verif', { ok: 'La petición está completa y los datos coinciden con la pulsera', identity: 'Hay discrepancia de identificación: detengo el proceso y lo comunico al servicio peticionario', missing: 'La petición está incompleta: solicito que se completen los datos' }, s.verif, (v) => (s.verif = v));
      const reg = s.reg;
      const regForm = h('div', { class: 'grid3' },
        SIM.field('ID paciente (NHC)', (() => { const i = h('input', { value: reg.nhc }); i.oninput = () => (reg.nhc = i.value.trim()); return i; })()),
        SIM.field('Apellidos, nombre', (() => { const i = h('input', { value: reg.nombre }); i.oninput = () => (reg.nombre = i.value); return i; })()),
        SIM.field('F. nacimiento', (() => { const i = h('input', { type: 'date', value: reg.fnac }); i.oninput = () => (reg.fnac = i.value); return i; })()),
        SIM.field('Sexo', SIM.sel({ M: 'Varón', F: 'Mujer', O: 'Otro' }, reg.sexo, (v) => (reg.sexo = v))),
        SIM.field('Peso (kg)', SIM.num(reg.peso, (v) => (reg.peso = v))), SIM.field('Talla (cm)', SIM.num(reg.talla, (v) => (reg.talla = v))));
      // Árbol de protocolos
      const tree = h('div', { class: 'ptree' });
      const groups = {};
      for (const p of Object.values(ST.protocols)) { const k = p.tree.join(' › '); (groups[k] = groups[k] || []).push(p); }
      const paintTree = () => {
        clear(tree);
        for (const [g, list] of Object.entries(groups)) tree.append(h('div', { class: 'pt-g' }, h('div', { class: 'pt-h' }, g), list.map((p) => h('div', { class: 'pt-i' + (s.protocolId === p.id ? ' sel' : ''), onclick: () => { s.protocolId = p.id; paintTree(); } }, h('span', null, p.name), p.iv ? h('small', { class: 'tag' }, 'CIV') : h('small', { class: 'tag dim' }, 'sin CIV')))));
      };
      paintTree();
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Comprueba la petición (volante, a la derecha), la pulsera y la lista de trabajo. Registra al paciente y selecciona el protocolo.'),
        h('div', { class: 'cols2' },
          h('div', null, SIM.panel('Pulsera identificativa', wrist), SIM.panel('Lista de trabajo (DICOM worklist)', wl), SIM.panel('Identificación activa', h('button', { class: 'btn', onclick: ask }, 'Preguntar nombre y fecha de nacimiento'), talk), SIM.panel('Verificación de la petición', verif),
            c.decisions.filter((d) => d.step === 'request').map((d) => SIM.decisionWidget(run, d))),
          h('div', null, SIM.panel('Registro del paciente («New Patient»)', h('p', { class: 'muted small' }, 'Datos importados de la lista de trabajo. Corrígelos si no coinciden con la identidad verificada.'), regForm),
            SIM.panel('Selección de protocolo', tree))));
    },
    ready(run) {
      if (!run.s.verif) return 'Indica el resultado de la verificación de la petición.';
      if (!run.s.protocolId) return 'Selecciona un protocolo.';
      return null;
    },
    evaluate(run) {
      const c = run.case, s = run.s, P = c.patient, issue = c.requestIssue;
      const expected = issue ? issue.type : 'ok';
      SIM.add(run, 'paciente', 'RA3', 'a', s.verif === expected, 'Interpretación y verificación de la petición', { fb: s.verif === expected ? 'Correcto.' : issue ? issue.detail + ' Ante cualquier discrepancia no se explora hasta resolverla.' : 'La petición estaba completa y los datos coincidían.', ref: 'U1, U3', critical: !!issue && s.verif === 'ok' });
      if (!P.unknown && !P.aphasic) SIM.add(run, 'paciente', 'RA1', 'i', !!s.askedId, 'Identificación activa del paciente (preguntar, no afirmar)', { fb: s.askedId ? 'Correcto.' : 'Pide al paciente que diga su nombre y fecha de nacimiento; no le preguntes «¿Es usted…?».', ref: 'U1' });
      const regOk = String(s.reg.nhc).trim() === P.nhc && s.reg.fnac === P.fnac;
      SIM.add(run, 'paciente', 'RA3', 'h', regOk, 'Registro del paciente en la consola con datos verificados', { fb: regOk ? 'Correcto.' : `Los datos registrados (NHC ${s.reg.nhc}, ${s.reg.fnac ? ST.fdate(s.reg.fnac) : '—'}) no coinciden con la identidad del paciente (NHC ${P.nhc}, ${ST.fdate(P.fnac)}). El estudio quedaría asociado a otra historia.`, critical: !regOk, ref: 'U1' });
      const pOk = s.protocolId === c.protocol;
      SIM.add(run, 'paciente', 'RA3', 'f', pOk, 'Selección del protocolo adecuado a la petición', { fb: pOk ? 'Correcto.' : `Protocolo elegido: «${ST.protocols[s.protocolId].name}». Adecuado: «${ST.protocols[c.protocol].name}».`, ref: 'U3' });
      SIM.evalDecisions(run, 'request');
    },
    async after(run) {
      const c = run.case, s = run.s;
      if (c.requestIssue && s.verif === c.requestIssue.type) {
        await ST.modal('Petición corregida', `<p>Llamas a <b>${c.request.servicio}</b>: confirman el error de transcripción y envían una petición nueva con los datos correctos.</p>`, [{ t: 'Continuar', v: true, cls: 'btn primary' }]);
        s.request.fnac = c.patient.fnac; s.request.nhc = c.patient.nhc; SIM.renderReq(run); SIM.note(run, 'Discrepancia de identificación detectada y corregida por el servicio peticionario.', 'warn');
      }
      const pr = ST.protocols[s.protocolId];
      s.landmarkDefault = pr.landmark;
      // Series del protocolo (rangos por defecto para un adulto medio: hay que ajustarlos al paciente)
      s.series = pr.series.map((x) => Object.assign(JSON.parse(JSON.stringify(x)), { from: SIM.zDefault(x.from), to: SIM.zDefault(x.to) }));
      s.scout = Object.assign(s.scout, { plane: pr.scout.plane, kv: pr.scout.kv, ma: pr.scout.ma });
      s.scoutDefault = [SIM.zDefault(pr.scout.from), SIM.zDefault(pr.scout.to)];
      SIM.note(run, `Paciente registrado. Protocolo: ${pr.name}.`);
    },
  };

  // ───────────── 3. Preparación ─────────────
  SIM.requiredQuestions = function (c) {
    const P = c.patient, age = ST.age(P.fnac), req = ['metal'];
    if (c.needsIV) req.push('alergias', 'reaccion', 'renal', 'diabetes', 'medicacion', 'peso');
    else req.push('alergias');
    if (P.sexo === 'F' && age >= 12 && age <= 55) req.push('embarazo');
    if (c.expect.oral) req.push('ayuno');
    if (P.aphasic || P.unknown) return req.filter((k) => ['alergias', 'reaccion'].includes(k));
    return req;
  };
  SIM.steps.prep = {
    render(stage, run) {
      const c = run.case, s = run.s, P = c.patient;
      const talk = h('div', { class: 'talk tall' });
      const paintTalk = () => {
        clear(talk);
        if (!s.interview.length) talk.append(h('div', { class: 'muted small' }, 'Selecciona las preguntas que harías al paciente.'));
        for (const k of s.interview) { const q = ST.interviewBank.find((x) => x.key === k); let a = c.answers[k] || q.def; if (k === 'peso' && !a) a = `${P.peso} kg y ${P.talla} cm.`; if (k === 'identidad' && !c.answers.identidad) a = `${P.nombre} ${P.ap1} ${P.ap2}, ${ST.fdate(P.fnac)}.`; talk.append(h('div', { class: 'say me' }, q.q), h('div', { class: 'say pt' }, a)); }
        talk.scrollTop = talk.scrollHeight;
      };
      const qs = h('div', { class: 'qbtns' }, ST.interviewBank.map((q) => h('button', { class: 'btn small' + (s.interview.includes(q.key) ? ' used' : ''), onclick: (e) => { if (!s.interview.includes(q.key)) s.interview.push(q.key); e.target.classList.add('used'); paintTalk(); } }, q.q)));
      paintTalk();
      const consentTxt = { firmado: 'Consentimiento informado para contraste IV: FIRMADO ✔', pendiente: 'Consentimiento informado para contraste IV: PENDIENTE DE FIRMA', urgencia: 'Paciente de urgencia vital: no hay consentimiento escrito', tutor: 'Paciente menor: consentimiento pendiente (padres/tutor presentes)', noaplica: 'Exploración sin contraste' }[c.consent];
      const hasConsentDecision = c.decisions.some((d) => /consent/.test(d.id) && d.step === 'prep');
      let consentW = null;
      if (!hasConsentDecision && (c.consent === 'pendiente' || c.consent === 'urgencia')) {
        const opts = c.consent === 'pendiente' ? { firma: 'Informar de la prueba y sus riesgos, resolver dudas y obtener la firma antes de canalizar', despues: 'Hacer la prueba y que firme después', nada: 'No es necesario para el contraste IV' } : { urg: 'Urgencia vital: no demorar; informar en lo posible y dejar constancia en la historia', esperar: 'Esperar a que un familiar firme', nada: 'No informar de nada' };
        consentW = SIM.radio('consent', opts, s.consentGen, (v) => (s.consentGen = v));
      }
      const metal = c.metalItems.length ? h('div', null, c.metalItems.map((m) => SIM.chk(m.keep ? m.label : 'Retirar: ' + m.label, m.keep ? !s.metalRemoved.includes(m.id) : s.metalRemoved.includes(m.id), (v) => { const a = new Set(s.metalRemoved); (m.keep ? !v : v) ? a.add(m.id) : a.delete(m.id); s.metalRemoved = [...a]; }))) : h('div', { class: 'muted small' }, 'El paciente no lleva objetos metálicos (compruébalo en la entrevista).');
      const oralOpts = { none: 'Ninguno', water: 'Agua (contraste neutro) 1–1,5 L en la hora previa', positive: 'Contraste oral positivo yodado diluido (~1 L en 1 h)', iodinated: 'Contraste yodado hidrosoluble diluido (tipo Gastrografín ≈3 %)', tagging: 'Marcaje fecal (contraste oral tomado el día previo)', bario: 'Sulfato de bario' };
      const co2 = c.id === 'colono' ? SIM.panel('Distensión del colon',
        h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: (e) => { s.co2 = true; e.target.textContent = 'Insuflación de CO₂ en curso ✔ (≈2,5 L, 20 mmHg)'; SIM.note(run, 'Insuflación de CO₂ con sonda rectal iniciada.'); } }, s.co2 ? 'Insuflación de CO₂ en curso ✔' : 'Colocar sonda rectal e iniciar insuflación de CO₂')),
        SIM.chk('Administrar espasmolítico (butilescopolamina) tras descartar contraindicaciones', s.spasmo, (v) => (s.spasmo = v))) : null;
      SIM.put(stage, 
        h('p', { class: 'lead howto' }, 'Entrevista al paciente, comprueba la documentación y prepara al paciente para la exploración.'),
        h('div', { class: 'cols2' },
          h('div', null, SIM.panel('Entrevista (anamnesis)', qs), SIM.panel('Conversación', talk)),
          h('div', null,
            SIM.panel('Documentación', h('div', { class: 'doc ' + (c.consent === 'firmado' ? 'ok' : c.consent === 'noaplica' ? '' : 'warn') }, consentTxt), consentW,
              h('div', { class: 'small muted' }, `Analítica: ${P.creat == null ? 'no disponible' : `creatinina ${ST.fmt(P.creat, 2)} mg/dl · FG ${P.fg} ml/min/1,73 m²`}`)),
            SIM.panel('Objetos metálicos y ropa', metal),
            c.expect.oral ? SIM.panel('Contraste oral', SIM.sel(oralOpts, s.oral, (v) => (s.oral = v))) : null,
            co2,
            c.decisions.filter((d) => d.step === 'prep').map((d) => SIM.decisionWidget(run, d)))));
    },
    evaluate(run) {
      const c = run.case, s = run.s;
      const req = SIM.requiredQuestions(c); const miss = req.filter((k) => !s.interview.includes(k));
      const names = (ks) => ks.map((k) => ST.interviewBank.find((q) => q.key === k).q).join(' · ');
      SIM.add(run, 'prep', 'RA1', 'c', req.length ? (req.length - miss.length) / req.length : 1, 'Recogida de datos preceptivos (anamnesis)', { fb: miss.length ? 'Te faltó preguntar: ' + names(miss) : 'Correcto: has recogido todos los datos necesarios.', ref: 'U1, U2' });
      if (c.answers.ansiedad) SIM.add(run, 'prep', 'RA1', 'g', s.interview.includes('ansiedad') ? 1 : 0.5, 'Atención al estado emocional del paciente', { fb: s.interview.includes('ansiedad') ? 'Correcto.' : 'Pregunta cómo se encuentra y qué le preocupa: ayuda a detectar y reducir la ansiedad.', ref: 'U1' });
      if (!c.decisions.some((d) => /consent/.test(d.id) && d.step === 'prep') && (c.consent === 'pendiente' || c.consent === 'urgencia')) {
        const ok = s.consentGen === 'firma' || s.consentGen === 'urg';
        SIM.add(run, 'prep', 'RA1', 'f', ok, 'Consentimiento informado', { fb: ok ? 'Correcto.' : c.consent === 'pendiente' ? 'La información y la firma deben obtenerse antes del procedimiento (Ley 41/2002).' : 'En una urgencia vital no se demora la exploración; se informa en lo posible y se registra.', ref: 'U1' });
      }
      if (c.metalItems.length) {
        const field = c.metalItems.filter((m) => !m.keep && m.scenes.length), keep = c.metalItems.filter((m) => m.keep);
        const missM = field.filter((m) => !s.metalRemoved.includes(m.id)), badK = keep.filter((m) => s.metalRemoved.includes(m.id));
        const others = c.metalItems.filter((m) => !m.keep && !m.scenes.length && !s.metalRemoved.includes(m.id));
        SIM.add(run, 'prep', 'RA1', 'd', missM.length || badK.length ? 0 : others.length ? 0.8 : 1, 'Retirada de objetos metálicos del campo de exploración', { fb: [missM.length ? 'Quedan en el campo: ' + missM.map((m) => m.label).join(', ') + ' (provocarán artefactos).' : '', badK.length ? 'No retires: ' + badK.map((m) => m.label).join(', ') + '.' : '', others.length && !missM.length ? 'Conviene retirar también: ' + others.map((m) => m.label).join(', ') + '.' : ''].join(' ').trim() || 'Correcto.', ref: 'U1' });
      }
      if (c.expect.oral) {
        const ok = c.expect.oral.includes(s.oral);
        SIM.add(run, 'prep', 'RA2', 'b', ok, 'Contraste oral / preparación del tubo digestivo', { fb: ok ? 'Correcto.' : s.oral === 'bario' ? 'El bario no se usa así en TC (artefactos) y está contraindicado si se sospecha perforación.' : `Opciones adecuadas para este caso: ${c.expect.oral.map((o) => ({ none: 'ninguno', water: 'agua', positive: 'positivo diluido', iodinated: 'yodado hidrosoluble', tagging: 'marcaje fecal' }[o])).join(', ')}.`, ref: 'U2' });
      }
      if (c.id === 'colono') SIM.add(run, 'prep', 'RA2', 'g', !!s.co2, 'Distensión del colon con CO₂ antes del topograma', { fb: s.co2 ? 'Correcto.' : 'Sin distensión el colon aparece colapsado y no es valorable.', ref: 'U2, U3' });
      SIM.evalDecisions(run, 'prep');
    },
  };

  // ───────────── 4. Vía venosa ─────────────
  const VSTEPS = [
    { id: 'manos', t: 'Higiene de manos y colocación de guantes' }, { id: 'info', t: 'Identificar al paciente y explicarle la venopunción' },
    { id: 'compresor', t: 'Colocar el compresor 5–15 cm por encima del punto de punción' }, { id: 'desinf', t: 'Desinfectar la zona y dejar secar el antiséptico' },
    { id: 'puncion', t: 'Puncionar con el bisel hacia arriba con un ángulo de 15–30°' }, { id: 'reflujo', t: 'Comprobar el reflujo de sangre, avanzar el catéter y retirar el compresor' },
    { id: 'fijar', t: 'Fijar el catéter y conectar la alargadera purgada' }, { id: 'permeab', t: 'Comprobar la permeabilidad con suero fisiológico' },
  ];
  const VDIST = [{ id: 'x_debajo', t: 'Colocar el compresor por debajo del punto de punción' }, { id: 'x_aire', t: 'Inyectar 5 ml de aire para comprobar la vía' }];
  SIM.steps.via = {
    render(stage, run) {
      const c = run.case, s = run.s, iv = s.iv;
      const body = h('div');
      const paint = () => {
        clear(body);
        if (c.preIV) {
          SIM.put(body, SIM.panel('Vía ya canalizada', h('p', null, `El paciente llega con una vía ${c.preIV.gauge} en ${ST.ivSites[c.preIV.site].toLowerCase()} colocada en Urgencias.`),
            SIM.radio('preiv', { usar: 'Comprobar su permeabilidad con suero fisiológico y utilizarla', nueva: 'Canalizar una vía nueva igualmente' }, iv.pre, (v) => { iv.pre = v; if (v === 'usar') { iv.sites = [c.preIV.site]; iv.gauge = c.preIV.gauge; iv.patency = true; iv.order = VSTEPS.map((x) => x.id); } else { iv.sites = []; iv.gauge = null; iv.order = []; iv.patency = false; } paint(); })));
          if (iv.pre === 'usar' || !iv.pre) return;
        }
        SIM.put(body, SIM.panel('¿Canalizar vía venosa?', SIM.radio('ivnone', { si: 'Sí, canalizar una vía periférica', no: 'No canalizar: esta exploración no precisa contraste IV' }, iv.none ? 'no' : iv.decided ? 'si' : null, (v) => { iv.none = v === 'no'; iv.decided = true; paint(); })));
        if (iv.none || !iv.decided) return;
        const bilat = c.expect.bilateral;
        // Esquema de brazos (paciente de frente: su derecha a la izquierda del dibujo)
        const svg = `<svg viewBox="0 0 420 230" class="arms">
          <text x="70" y="16" class="lbl">Brazo DERECHO</text><text x="270" y="16" class="lbl">Brazo IZQUIERDO</text>
          <path d="M60 30 C40 70 40 120 55 160 L70 215 L110 215 L100 160 C95 120 100 70 120 30 Z" class="limb"/>
          <path d="M360 30 C380 70 380 120 365 160 L350 215 L310 215 L320 160 C325 120 320 70 300 30 Z" class="limb"/>
          ${[['flexura_der', 88, 92], ['antebrazo_der', 80, 150], ['mano_der', 90, 200], ['flexura_izq', 332, 92], ['antebrazo_izq', 340, 150], ['mano_izq', 330, 200]].map(([k, x, y]) => `<g class="site ${iv.sites.includes(k) ? 'sel' : ''}" data-k="${k}"><circle cx="${x}" cy="${y}" r="13"/><text x="${x}" y="${y + 4}">${iv.sites.indexOf(k) >= 0 ? iv.sites.indexOf(k) + 1 : '+'}</text></g>`).join('')}
          <g class="site ${iv.sites.includes('pie') ? 'sel' : ''}" data-k="pie"><circle cx="210" cy="200" r="13"/><text x="210" y="204">${iv.sites.includes('pie') ? '1' : '+'}</text></g><text x="210" y="225" class="lbl">Pie</text></svg>`;
        const arm = h('div', { html: svg });
        arm.querySelectorAll('.site').forEach((g) => g.addEventListener('click', () => {
          const k = g.dataset.k; const a = iv.sites.slice(); const i = a.indexOf(k);
          if (i >= 0) a.splice(i, 1); else if (bilat || iv.double) { a.push(k); if (a.length > 2) a.shift(); } else { a.length = 0; a.push(k); }
          iv.sites = a; paint();
        }));
        const gauges = h('div', { class: 'gauges' }, Object.entries(ST.physics.catheters).map(([g, d]) => h('button', { class: 'gauge g' + g + (iv.gauge === g ? ' sel' : ''), onclick: () => { iv.gauge = g; paint(); } }, h('b', null, g), h('small', null, `${d.color} · máx ${ST.fmt(d.max, 1)} ml/s`))));
        const avail = ST.shuffle(VSTEPS.concat(VDIST), ST.phantom.rng(run.seed + 3)).filter((x) => !iv.order.includes(x.id));
        const order = h('div', { class: 'order' },
          h('div', { class: 'ord-l' }, h('div', { class: 'muted small' }, 'Pasos disponibles (haz clic en el orden en que los realizarías):'), avail.map((x) => h('button', { class: 'btn small block', onclick: () => { iv.order.push(x.id); paint(); } }, x.t))),
          h('div', { class: 'ord-r' }, h('div', { class: 'muted small' }, 'Tu secuencia:'), h('ol', null, iv.order.map((id) => h('li', null, (VSTEPS.concat(VDIST)).find((x) => x.id === id).t))), iv.order.length ? h('button', { class: 'btn tiny', onclick: () => { iv.order = []; paint(); } }, 'Reiniciar secuencia') : null));
        SIM.put(body, 
          SIM.panel('Punto de punción' + (bilat ? ' (esta exploración requiere doble vía)' : ''), arm, h('div', { class: 'small' }, 'Seleccionado: ' + (iv.sites.map((k) => ST.ivSites[k]).join(' + ') || '—')), bilat ? null : SIM.chk('Doble vía (inyección bilateral)', iv.double, (v) => { iv.double = v; paint(); })),
          SIM.panel('Calibre del catéter', gauges),
          SIM.panel('Técnica de venopunción', order));
      };
      paint();
      SIM.put(stage, h('p', { class: 'lead howto' }, 'La canalización es una función delegada: se realiza con la autorización del radiólogo y siguiendo el protocolo del servicio.'), body,
        c.decisions.filter((d) => d.step === 'iv').map((d) => SIM.decisionWidget(run, d)));
    },
    ready(run) {
      const iv = run.s.iv, c = run.case;
      if (c.preIV && iv.pre === 'usar') return null;
      if (c.preIV && !iv.pre) return 'Decide qué haces con la vía que trae el paciente.';
      if (!iv.decided) return 'Indica si canalizas o no una vía venosa.';
      if (iv.none) return null;
      if (!iv.sites.length) return 'Selecciona el punto de punción.';
      if (!iv.gauge) return 'Selecciona el calibre del catéter.';
      if (iv.order.length < 4) return 'Ordena los pasos de la técnica de venopunción.';
      return null;
    },
    evaluate(run) {
      const c = run.case, iv = run.s.iv, ex = c.expect;
      if (!c.needsIV) { SIM.add(run, 'via', 'RA2', 'c', !!iv.none, 'Indicación de la vía venosa', { fb: iv.none ? 'Correcto: no se canaliza sin indicación.' : 'Esta exploración no lleva contraste IV: la venopunción es innecesaria.', ref: 'U2' }); SIM.evalDecisions(run, 'iv'); return; }
      if (iv.none) { SIM.add(run, 'via', 'RA2', 'b', false, 'Vía venosa', { fb: 'La exploración requiere contraste IV: sin vía no puede realizarse correctamente.', critical: true, ref: 'U2' }); SIM.evalDecisions(run, 'iv'); return; }
      if (c.preIV && iv.pre === 'usar') { SIM.add(run, 'via', 'RA2', 'b', true, 'Uso de la vía de urgencias tras comprobar su permeabilidad', { fb: 'Correcto: una vía de calibre grueso permeable es adecuada; evita retrasos.', ref: 'U2' }); SIM.evalDecisions(run, 'iv'); return; }
      const sites = iv.sites; const forb = sites.filter((k) => (ex.ivForbidden || []).includes(k)), pen = sites.filter((k) => (ex.ivPenalty || []).includes(k));
      let ok = sites.every((k) => (ex.ivSites || []).includes(k)) ? 1 : sites.every((k) => (ex.ivSites || []).concat(ex.ivOkSites || []).includes(k)) ? 0.6 : 0.2;
      if (ex.bilateral && sites.length < 2) ok = Math.min(ok, 0.3);
      if (pen.length) ok = Math.min(ok, 0.3);
      if (forb.length) ok = 0;
      let fb = ok === 1 ? 'Correcto.' : '';
      if (forb.length) fb = 'No se canaliza en el brazo del lado de la mastectomía con linfadenectomía (riesgo de linfedema e infección).';
      else if (pen.length) fb = 'Mejor el brazo derecho: el contraste denso en la vena braquiocefálica izquierda produce artefactos en el origen de los troncos supraaórticos.';
      else if (ex.bilateral && sites.length < 2) fb = 'La flebografía de MMSS requiere inyección bilateral (dorso de ambas manos).';
      else if (sites.some((k) => /flexura/.test(k))) fb = 'La flexura del codo se acoda con los brazos elevados (riesgo de extravasación); se prefiere el antebrazo o el dorso de la mano.';
      else if (ok < 1) fb = 'Puntos recomendados: ' + (ex.ivSites || []).map((k) => ST.ivSites[k]).join(', ') + '.';
      SIM.add(run, 'via', 'RA2', 'b', ok, 'Elección del punto de punción', { fb, critical: forb.length > 0, ref: 'U2' });
      const gOk = (ex.gauge || ['20G']).includes(iv.gauge);
      SIM.add(run, 'via', 'RA2', 'g', gOk, 'Calibre del catéter adecuado al flujo previsto', { fb: gOk ? 'Correcto.' : `Calibres adecuados: ${(ex.gauge || []).join(', ')}. El calibre limita el flujo máximo seguro.`, ref: 'U2' });
      // secuencia
      const ord = iv.order, dist = ord.filter((id) => id.startsWith('x_'));
      const seq = ord.filter((id) => !id.startsWith('x_')).map((id) => VSTEPS.findIndex((x) => x.id === id));
      let pairs = 0, good = 0; for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) { pairs++; if (seq[i] < seq[j]) good++; }
      const cover = seq.length / VSTEPS.length; const sc = Math.max(0, (pairs ? good / pairs : 0) * cover - dist.length * 0.3);
      iv.patency = ord.includes('permeab');
      SIM.add(run, 'via', 'RA2', 'b', Math.round(sc * 100) / 100, 'Técnica de venopunción (secuencia)', { fb: sc >= 0.99 ? 'Correcto.' : 'Secuencia correcta: ' + VSTEPS.map((x, i) => `${i + 1}) ${x.t}`).join(' ') + (dist.length ? ' · Incluiste pasos incorrectos.' : ''), ref: 'U2' });
      SIM.evalDecisions(run, 'iv');
      SIM.note(run, `Vía venosa: ${sites.map((k) => ST.ivSites[k]).join(' + ')}, ${iv.gauge}.`);
    },
    // consecuencia técnica (también en la sala libre): una vía no comprobada con suero puede extravasar
    after(run) { const c = run.case, iv = run.s.iv; if (!(c.preIV && iv.pre === 'usar') && !iv.none) iv.patency = iv.order.includes('permeab'); },
  };
})();
