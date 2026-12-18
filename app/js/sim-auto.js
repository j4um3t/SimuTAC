/* SimuTAC · Modo autónomo: el técnico decide qué hace y en qué orden.
 * En lugar de la barra de pasos hay un panel de acciones (las del flujo de trabajo y otras incorrectas, mezcladas).
 * La consola solo impide lo técnicamente imposible (p. ej. planificar sin topograma); el orden, las omisiones y las
 * acciones incorrectas se corrigen al final, junto con la corrección de cada acción realizada. */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const SIM = ST.sim;

  const AUTO = (SIM.AUTO = {
    label: {
      equipo: 'Puesta en marcha del equipo (Daily Prep)',
      paciente: 'Verificar la petición, identificar y registrar al paciente; elegir el protocolo',
      prep: 'Entrevista, consentimiento y preparación del paciente',
      via: 'Canalizar una vía venosa periférica',
      posicion: 'Colocar y centrar al paciente en la mesa',
      scout: 'Adquirir el topograma (scout)',
      scanrx: 'Planificar las series (Scan Rx)',
      contraste: 'Cargar y programar el inyector',
      adquisicion: 'Adquirir las series (Start Scan)',
      imagenes: 'Revisar las imágenes, posprocesar y enviar al PACS',
      cierre: 'Atención tras la prueba y ficha técnica',
    },
    // requisitos técnicos: la consola no deja hacer la acción sin ellos (como el equipo real)
    prereq: { posicion: ['paciente'], scout: ['posicion'], scanrx: ['scout'], contraste: ['scanrx'], adquisicion: ['scanrx'], imagenes: ['adquisicion'], cierre: ['adquisicion'] },
    needsOn: ['paciente', 'scout', 'scanrx', 'adquisicion', 'imagenes'],
    blockMsg: {
      posicion: 'no hay ningún paciente registrado ni protocolo seleccionado en la consola.',
      scout: 'el topograma necesita al paciente colocado y centrado en la mesa.',
      scanrx: 'no se pueden planificar series sin un topograma.',
      contraste: 'el inyector se sincroniza con las series de Scan Rx y aún no hay series planificadas.',
      adquisicion: 'no hay series planificadas en Scan Rx.',
      imagenes: 'todavía no se ha adquirido ninguna serie.',
      cierre: 'la exploración aún no se ha realizado.',
    },
    omit: {
      equipo: { ra: 'RA1', ce: 'a', fb: 'El equipo no estaba listo (tubo frío o sin calibrar). Sin calentamiento ni calibración aumenta el ruido y aparecen artefactos en anillo.' },
      paciente: { ra: 'RA1', ce: 'i', critical: () => true, fb: 'Sin verificar la petición ni identificar al paciente no se puede explorar: riesgo de error de paciente.' },
      prep: { ra: 'RA1', ce: 'c', critical: (c) => !!c.needsIV, fb: 'No hiciste la entrevista: alergias, función renal, embarazo, medicación y objetos metálicos son datos preceptivos, más aún con contraste IV.' },
      via: { ra: 'RA2', ce: 'b', fb: 'La exploración requería contraste IV y no se canalizó ninguna vía.' },
      posicion: { ra: 'RA3', ce: 'b', fb: 'Sin colocar ni centrar al paciente no se puede realizar la exploración.' },
      scout: { ra: 'RA3', ce: 'e', fb: 'Sin topograma no se puede planificar la exploración.' },
      scanrx: { ra: 'RA3', ce: 'f', fb: 'Sin planificar las series no se puede adquirir la exploración.' },
      contraste: { ra: 'RA2', ce: 'g', fb: 'No programaste el inyector: las series con contraste se adquirieron sin él.' },
      adquisicion: { ra: 'RA3', ce: 'f', fb: 'No se llegó a adquirir la exploración.' },
      imagenes: { ra: 'RA4', ce: 'a', fb: 'No revisaste las imágenes ni las enviaste al PACS antes de terminar.' },
      cierre: { ra: 'RA2', ce: 'i', fb: 'No atendiste al paciente tras la prueba ni completaste la ficha técnica (registro de la dosis).' },
    },
    // orden: se corrige si se han hecho las dos acciones
    order: [
      { a: 'equipo', b: 'paciente', ra: 'RA1', ce: 'a', when: (c, run) => run.auto.equipoNeeded, t: 'Puesta en marcha del equipo antes de recibir al primer paciente', fb: 'El Daily Prep (calentamiento y calibración) se hace antes de empezar, con la sala vacía.' },
      { a: 'paciente', b: 'prep', ra: 'RA1', ce: 'i', t: 'Identificar al paciente antes de entrevistarlo y prepararlo', fb: 'Lo primero es verificar la petición e identificar activamente al paciente.' },
      { a: 'paciente', b: 'via', ra: 'RA1', ce: 'i', critical: true, t: 'Identificar al paciente antes de canalizar la vía', fb: 'Nunca se hace un procedimiento invasivo sin haber identificado antes al paciente.' },
      { a: 'prep', b: 'via', ra: 'RA2', ce: 'c', when: (c) => c.needsIV, t: 'Entrevista (alergias, función renal, consentimiento) antes de canalizar', fb: 'Antes de canalizar para el contraste hay que descartar contraindicaciones y tener el consentimiento.' },
      { a: 'prep', b: 'posicion', ra: 'RA1', ce: 'd', t: 'Preparar al paciente (ropa, objetos metálicos) antes de colocarlo en la mesa', fb: 'La retirada de objetos metálicos y la preparación se hacen antes de tumbar al paciente.' },
      { a: 'via', b: 'adquisicion', ra: 'RA2', ce: 'b', when: (c) => c.needsIV, t: 'Vía venosa canalizada y comprobada antes de iniciar la adquisición', fb: 'La vía se canaliza y se comprueba antes de empezar a adquirir.' },
      { a: 'contraste', b: 'adquisicion', ra: 'RA2', ce: 'g', when: (c) => c.needsIV, t: 'Inyector programado y armado antes de iniciar la adquisición', fb: 'El inyector se programa y se arma antes de la adquisición con contraste.' },
      { a: 'imagenes', b: 'cierre', ra: 'RA4', ce: 'a', t: 'Revisar las imágenes antes de que el paciente salga de la sala', fb: 'Si hay que repetir una serie o hay un hallazgo urgente, el paciente aún está en la sala.' },
    ],
    // acciones incorrectas (se ofrecen mezcladas con las correctas)
    distractors: [
      { id: 'd_premed', s: 'Premedicación por protocolo', t: 'Administrar premedicación (corticoide y antihistamínico) a todos los pacientes antes del contraste', ra: 'RA2', ce: 'c', when: (c) => c.needsIV, fb: 'La premedicación no se da de rutina: solo si hay antecedente de reacción y la pauta el médico.' },
      { id: 'd_probar', s: 'Probar la vía con contraste', t: 'Comprobar la vía inyectando a mano 10 ml de contraste', ra: 'RA2', ce: 'b', when: (c) => c.needsIV, fb: 'La permeabilidad de la vía se comprueba con suero fisiológico, no con contraste.' },
      { id: 'd_familiar', s: 'Familiar en la sala', t: 'Pedir a un familiar que se quede en la sala sujetando al paciente durante la adquisición', ra: 'RA1', ce: 'j', when: (c) => !c.patient.child, fb: 'Nadie permanece en la sala durante la exposición salvo excepción justificada y con protección; se inmoviliza con accesorios.' },
      { id: 'd_retopo', s: 'Repetir topograma', t: 'Repetir el topograma por rutina para asegurar el centrado', ra: 'RA1', ce: 'j', fb: 'Cada topograma añade dosis: solo se repite si es necesario.' },
      { id: 'd_mamax', s: 'mA al máximo', t: 'Subir el mA al máximo para obtener la mejor imagen posible', ra: 'RA1', ce: 'j', fb: 'Principio ALARA: la técnica se ajusta (AutomA y Noise Index) a la calidad diagnóstica necesaria, no a la máxima.' },
      { id: 'd_dosecheck', s: 'Desactivar Dose Check', t: 'Desactivar el Dose Check para que no interrumpa la exploración', ra: 'RA1', ce: 'j', fb: 'Dose Check es una salvaguarda: si avisa, se revisan los parámetros; no se desactiva.' },
      { id: 'd_plomo', s: 'Plomo en el campo', t: 'Colocar el protector plomado sobre la zona que se va a explorar', ra: 'RA1', ce: 'j', fb: 'El plomo dentro del campo produce artefactos y altera el control automático de exposición: se coloca fuera del volumen explorado.' },
      { id: 'd_firma', s: 'Firmar por el paciente', t: 'Firmar el consentimiento en nombre del paciente para no retrasar la prueba', ra: 'RA1', ce: 'f', critical: true, when: (c) => c.needsIV, fb: 'El consentimiento lo da el paciente o su representante: firmarlo por él es una falta grave.' },
      { id: 'd_retirar', s: 'Retirar la vía al acabar', t: 'Retirar la vía venosa nada más terminar la adquisición', ra: 'RA2', ce: 'i', when: (c) => c.needsIV, fb: 'La vía se mantiene unos 30 minutos de observación por si aparece una reacción tardía.' },
      { id: 'd_respira', s: 'Respirar normal', t: 'Indicar al paciente que respire con normalidad durante la adquisición', ra: 'RA3', ce: 'c', when: (c) => (ST.protocols[c.protocol] || {}).region !== 'head', fb: 'En tórax y abdomen se adquiere en apnea (Auto Voice) para evitar artefactos de movimiento.' },
      { id: 'd_diluir', s: 'Diluir con agua', t: 'Diluir el contraste con agua para reducir su viscosidad', ra: 'RA2', ce: 'd', when: (c) => c.needsIV, fb: 'Para reducir la viscosidad el contraste se calienta a 37 °C; no se diluye con agua.' },
      { id: 'd_puerta', s: 'Puerta abierta', t: 'Dejar la puerta de la sala abierta durante la adquisición para vigilar al paciente', ra: 'RA1', ce: 'j', fb: 'La puerta permanece cerrada durante la exposición; se vigila por la ventana y el intercomunicador.' },
    ],
  });

  SIM.autoInit = function (run) {
    const sh = ST.shift(), c = run.case, rnd = ST.phantom.rng(run.seed + 11);
    const pool = AUTO.distractors.filter((d) => !d.when || d.when(c));
    const picked = ST.shuffle(pool, rnd).slice(0, 7).map((d) => d.id);
    run.auto = { seq: [], blocked: [], offered: picked, equipoNeeded: !sh.on || sh.cold || !sh.cal, menu: ST.shuffle(SIM.stepList.map((x) => x.id).concat(picked), ST.phantom.rng(run.seed + 5)) };
  };
  SIM.autoRequired = function (run) {
    const c = run.case, req = ['paciente', 'prep', 'posicion', 'scout', 'scanrx', 'adquisicion', 'imagenes', 'cierre'];
    if (run.auto.equipoNeeded) req.unshift('equipo');
    if (c.needsIV) req.push('via', 'contraste');
    return req;
  };
  const shortOf = (id) => { const d = AUTO.distractors.find((x) => x.id === id); return d ? d.s : (SIM.stepList.find((x) => x.id === id) || {}).label || id; };
  SIM.paintAutoSeq = function (run) {
    const bar = $('#autoseq'); if (!bar) return;
    const mode = bar.querySelector('.wf-mode');
    clear(bar).append(h('span', { class: 'seq-h' }, 'Tu secuencia:'), ...(run.auto.seq.length ? run.auto.seq.map((id, i) => h('span', { class: 'seqchip' }, h('b', null, i + 1), ' ', shortOf(id))) : [h('span', { class: 'muted small' }, 'aún no has hecho nada')]), mode);
  };

  SIM.autoHome = function (run) {
    SIM.paintAutoSeq(run); SIM.scanButtons({}); SIM.xray(false);
    const stage = clear($('#stage'));
    const nb = $('#nextbtn'); nb.disabled = false; nb.textContent = 'Finalizar exploración ✔'; nb.onclick = () => SIM.autoFinish(run);
    const cards = run.auto.menu.map((id) => {
      const done = run.auto.seq.includes(id), d = AUTO.distractors.find((x) => x.id === id);
      return h('button', { class: 'act' + (done ? ' done' : ''), disabled: done, onclick: () => (d ? SIM.autoDistractor(run, d) : SIM.openAction(run, id)) }, h('span', null, d ? d.t : AUTO.label[id]), done ? h('small', null, '✔ hecho') : null);
    });
    stage.append(h('div', { class: 'stage-h' }, h('h2', null, 'Panel de acciones'), h('span', { class: 'muted' }, 'Modo autónomo')),
      h('p', { class: 'muted small' }, 'Elige qué haces y en qué orden, como en la sala. No todas las acciones son correctas. Cuando hayas terminado, pulsa «Finalizar exploración»: la corrección se muestra al final.'),
      h('div', { class: 'actgrid' }, cards));
  };

  SIM.autoBlock = function (run, id, miss, why) {
    run.auto.blocked.push({ id, miss });
    SIM.note(run, `La consola no permite «${AUTO.label[id]}»: ${why}`, 'warn');
    ST.toast('La consola no lo permite: ' + why, 'warn');
  };

  SIM.openAction = function (run, id) {
    if (AUTO.needsOn.includes(id) && !ST.shift().on) return SIM.autoBlock(run, id, 'equipo', 'el sistema está apagado.');
    const miss = (AUTO.prereq[id] || []).find((x) => !run.auto.seq.includes(x));
    if (miss) return SIM.autoBlock(run, id, miss, AUTO.blockMsg[id]);
    const i = run.stepList.findIndex((x) => x.id === id), st = run.stepList[i]; run.step = i;
    const stage = clear($('#stage')); SIM.scanButtons({}); SIM.xray(false);
    const nb = $('#nextbtn'); nb.disabled = false; nb.textContent = 'Terminar esta acción ⟶';
    nb.onclick = async () => {
      const impl = SIM.steps[id];
      if (impl.ready) { const msg = await impl.ready(run); if (msg) { if (msg !== true) ST.toast(msg, 'warn'); return; } }
      if (impl.evaluate) impl.evaluate(run);
      if (impl.after) await impl.after(run);
      run.auto.seq.push(id); SIM.note(run, 'Acción realizada: ' + AUTO.label[id] + '.');
      SIM.autoHome(run);
    };
    stage.append(h('div', { class: 'stage-h' }, h('h2', null, AUTO.label[id]), h('span', { class: 'muted' }, st.sub)));
    SIM.steps[id].render(stage, run);
  };

  SIM.autoDistractor = function (run, d) {
    run.auto.seq.push(d.id);
    SIM.note(run, 'Acción realizada: ' + d.t + '.');
    SIM.autoHome(run);
  };

  SIM.autoFinish = async function (run, force) {
    if (run.finished) return;
    const left = SIM.autoRequired(run).filter((id) => !run.auto.seq.includes(id));
    if (!force) {
      const ok = await ST.modal('Finalizar la exploración', left.length ? `<p>Las acciones que no has realizado contarán como omitidas.</p><p>¿Seguro que has terminado?</p>` : '<p>¿Seguro que has terminado?</p>', [{ t: 'Seguir trabajando', v: false, cls: 'btn' }, { t: 'Finalizar', v: true, cls: 'btn primary' }]);
      if (!ok) return;
    }
    const c = run.case, A = run.auto, idx = (id) => A.seq.indexOf(id);
    for (const id of left) { const o = AUTO.omit[id]; SIM.add(run, 'orden', o.ra, o.ce, false, 'Acción omitida: ' + AUTO.label[id], { fb: o.fb, critical: !!(o.critical && o.critical(c)), w: 3 }); }
    for (const o of AUTO.order) {
      if (o.when && !o.when(c, run)) continue;
      const a = idx(o.a), b = idx(o.b); if (a < 0 || b < 0) continue;
      SIM.add(run, 'orden', o.ra, o.ce, a < b, o.t, { fb: a < b ? 'Correcto.' : o.fb, critical: !!o.critical });
    }
    const pairs = [...new Set(A.blocked.map((x) => x.id + '>' + x.miss))];
    if (pairs.length) SIM.add(run, 'orden', 'RA3', 'f', Math.max(0, 1 - 0.25 * pairs.length), 'Secuencia de trabajo en la consola', { fb: 'Intentaste: ' + pairs.map((p) => { const [x, y] = p.split('>'); return `«${AUTO.label[x]}» antes de «${AUTO.label[y]}»`; }).join(' · ') + '.' });
    const chosen = A.offered.filter((id) => idx(id) >= 0);
    SIM.add(run, 'orden', 'RA1', 'i', A.offered.length ? 1 - chosen.length / A.offered.length : 1, 'Descartar las acciones incorrectas', { fb: chosen.length ? `Realizaste ${chosen.length} acción(es) incorrecta(s): se detallan abajo.` : 'Correcto: no realizaste ninguna acción incorrecta.' });
    for (const id of chosen) { const d = AUTO.distractors.find((x) => x.id === id); SIM.add(run, 'orden', d.ra, d.ce, false, 'Acción incorrecta: ' + d.t, { fb: d.fb, critical: !!d.critical }); }
    SIM.finish(run);
  };
})();
