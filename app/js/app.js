/* SimuTAC · Vistas: inicio, supuestos, laboratorio, teoría, autoevaluación, progreso, profesor y acerca de */
(function () {
  const ST = window.ST; const { h, $, clear } = ST; const DB = ST.db;
  const page = (...kids) => { const root = clear($('#app')); $('#topnav').classList.toggle('hidden', !ST.user()); const p = h('div', { class: 'page' }, ...kids); root.append(p); return p; };
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const AREAS = ['Cabeza', 'Tórax', 'Vascular', 'Abdomen', 'Tórax-abdomen', 'Urgencias', 'Pediatría'];
  const DISCLAIMER = 'Interfaz inspirada en el flujo de trabajo de consolas GE; no afiliado a GE HealthCare. Uso docente.';

  /** Estadísticas de un usuario (local o importado) */
  ST.stats = function (u) {
    const att = u.attempts || [], ex = att.filter((a) => a.mode === 'examen'), au = att.filter((a) => a.mode === 'autonomo');
    const ra = {}; for (const a of att) for (const it of a.items || []) { const r = (ra[it.ra] = ra[it.ra] || { s: 0, n: 0 }); r.s += it.ok; r.n++; }
    const ras = Object.fromEntries(Object.entries(ra).map(([k, v]) => [k, Math.round((v.s / v.n) * 100) / 10]));
    const best = {}; for (const a of att) best[a.caseId] = Math.max(best[a.caseId] || 0, a.score);
    return { n: att.length, nEx: ex.length, nAuto: au.length, mean: avg(att.map((a) => a.score)), meanEx: avg(ex.map((a) => a.score)), meanAuto: avg(au.map((a) => a.score)), nLibre: (u.libre || []).length, best, ras, crit: att.reduce((s, a) => s + (a.crit || 0), 0),
      quiz: avg((u.quizzes || []).map((q) => q.score10)), nQuiz: (u.quizzes || []).length, lab: avg((u.labs || []).map((l) => l.score)), nLab: (u.labs || []).length };
  };

  // ───────── Inicio ─────────
  ST.route('inicio', () => {
    const u = ST.user(), st = ST.stats(u), sh = ST.shift();
    page(h('div', { class: 'hero' }, h('div', null, h('h1', null, `Hola, ${u.nombre}`), h('p', { class: 'lead' }, 'Practica la TC como en la consola: desde el encendido del equipo hasta el envío al PACS, con contraste, inyector, sincronización, dosis e imagen. Cada supuesto está ligado a los resultados de aprendizaje del módulo.')),
      h('div', { class: 'eqcard ' + (sh.cold ? 'warn' : 'ok') }, h('b', null, 'Estado del equipo hoy'), h('div', null, sh.on ? 'Sistema encendido' : 'Sistema apagado'), h('div', null, sh.cold ? 'Tubo frío: realiza el calentamiento' : 'Tubo caliente'), h('div', null, sh.cal ? 'Calibración realizada' : 'Calibración pendiente'))),
      h('div', { class: 'cards' },
        [['#supuestos', 'Supuestos prácticos', `${ST.cases.length} pacientes simulados con todo el flujo de trabajo en la consola.`, '▶'], ['#libre', 'Sala libre', 'Un paciente de prácticas para hacer la exploración y la técnica que quieras, con informe de resultados.', '◎'], ['#examen', 'Examen', 'Introduce el código que te dé tu profesor: teoría y supuesto práctico con archivo de resultados.', '✔'], ['#laboratorio', 'Laboratorio', 'Ventanas y UH, curvas de realce, cálculo de contraste, parámetros y dosis, artefactos.', '⚗'],
          ['#teoria', 'Teoría', 'Resumen de las unidades del libro, glosario y enlaces a Radiopaedia.', '📖'], ['#autoevaluacion', 'Autoevaluación', `${ST.questions.length} preguntas tipo test con el formato del examen.`, '✎'], ['#progreso', 'Mi progreso', 'Resultados, resultados de aprendizaje y exportación para tu profesor.', '📈']]
          .map(([href, t, d, ic]) => h('a', { class: 'card', href }, h('div', { class: 'ic' }, ic), h('h3', null, t), h('p', null, d)))),
      h('div', { class: 'kvs wide' }, [['Supuestos realizados', st.n], ['Nota media', st.mean == null ? '—' : ST.fmt(st.mean, 1)], ['Prácticas de laboratorio', st.nLab], ['Tests', st.nQuiz]].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))),
      h('p', { class: 'disclaimer' }, DISCLAIMER));
  });

  // ───────── Supuestos ─────────
  ST.route('supuestos', () => {
    const u = ST.user(), st = ST.stats(u);
    const mode = h('div', { class: 'modesel' }, h('b', null, 'Modo: '), ...[['guiado', 'Guiado (corrección tras cada paso)'], ['examen', 'Examen (corrección al final)'], ['autonomo', 'Autónomo (sin pasos: tú eliges qué hacer y en qué orden)']].map(([k, t]) => { const r = h('input', { type: 'radio', name: 'mode', checked: DB.settings.mode === k }); r.onchange = () => { DB.settings.mode = k; ST.save(); }; return h('label', { class: 'rad' }, r, h('span', null, t)); }));
    const byArea = {}; for (const c of ST.cases) (byArea[c.area] = byArea[c.area] || []).push(c);
    const areas = Object.keys(byArea).sort((a, b) => (AREAS.indexOf(a) + 99) % 99 - (AREAS.indexOf(b) + 99) % 99);
    page(h('h1', null, 'Supuestos prácticos'), h('p', { class: 'lead' }, 'Cada supuesto es un paciente distinto. Trabaja como en la sala: identifica, prepara, canaliza, posiciona, planifica, inyecta, adquiere, revisa y archiva. Los errores de seguridad del paciente son críticos y limitan la nota del caso.'), mode,
      areas.map((a) => h('section', null, h('h2', null, a), h('div', { class: 'cases' }, byArea[a].sort((x, y) => x.level - y.level).map((c) => h('div', { class: 'case' },
        h('div', { class: 'case-h' }, h('b', null, c.title), h('span', { class: 'lvl' }, '★'.repeat(c.level) + '☆'.repeat(3 - c.level))),
        h('p', null, c.short), h('div', { class: 'row between' }, h('span', { class: 'muted small' }, st.best[c.id] != null ? `Mejor nota: ${ST.fmt(st.best[c.id], 1)}` : 'Sin intentos'), h('a', { class: 'btn primary', href: '#caso/' + c.id }, 'Iniciar'))))))));
  });
  ST.route('caso', (id) => { if (!ST.caseById(id)) return ST.go('supuestos'); $('#topnav').classList.remove('hidden'); ST.sim.start(id, DB.settings.mode); });

  // ───────── Laboratorio y teoría ─────────
  ST.route('laboratorio', (id) => { const root = clear($('#app')); ST.lab.render(root, id); });
  ST.route('teoria', (u) => {
    const T = ST.theory, cur = T.find((x) => x.u === u);
    if (!cur) {
      page(h('h1', null, 'Teoría'), h('p', { class: 'lead' }, 'Resumen de los contenidos de cada unidad (con palabras propias; consulta el libro para el desarrollo completo) y enlaces de ampliación.'),
        h('div', { class: 'cards' }, T.map((t) => h('a', { class: 'card', href: '#teoria/' + t.u }, h('h3', null, `${t.u} · ${t.t}`), h('p', null, t.sections.map((s) => s.h).join(' · ')), h('small', { class: 'tag' }, t.ra + ' · ' + ST.RA[t.ra].t)))),
        h('h2', null, 'Glosario'), h('dl', { class: 'gloss' }, ST.glossary.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
      return;
    }
    page(h('a', { class: 'btn ghost', href: '#teoria' }, '⟵ Teoría'), h('h1', null, `${cur.u} · ${cur.t}`), h('div', { class: 'tag' }, `${cur.ra}: ${ST.RA[cur.ra].t}`),
      cur.sections.map((s) => h('section', { class: 'theory' }, h('h2', null, s.h), s.p.map((p) => h('p', null, p)))),
      h('h3', null, 'Para saber más (Radiopaedia, CC BY-NC-SA)'), h('ul', null, cur.links.map(([t, url]) => h('li', null, h('a', { href: url, target: '_blank', rel: 'noopener' }, t)))),
      h('h3', null, 'Criterios de evaluación'), h('ul', null, Object.entries(ST.RA[cur.ra].ce).map(([k, v]) => h('li', null, `${k}) ${v}`))));
  });

  // ───────── Autoevaluación ─────────
  ST.route('autoevaluacion', () => {
    const cfg = { n: 20, units: ['U1', 'U2', 'U3', 'U4'], mode: 'practica' };
    const body = h('div');
    const setup = () => {
      clear(body).append(h('div', { class: 'pnl' }, h('div', { class: 'pnl-b' },
        h('div', { class: 'row wrap' }, h('b', null, 'Unidades: '), ['U1', 'U2', 'U3', 'U4'].map((k) => { const c = h('input', { type: 'checkbox', checked: cfg.units.includes(k) }); c.onchange = () => { const s = new Set(cfg.units); c.checked ? s.add(k) : s.delete(k); cfg.units = [...s]; }; return h('label', { class: 'chk' }, c, h('span', null, k + ' · ' + ST.theory.find((t) => t.u === k).t)); })),
        h('div', { class: 'row wrap' }, h('b', null, 'Preguntas: '), ...[10, 20, 30, 50].map((n) => { const r = h('input', { type: 'radio', name: 'qn', checked: cfg.n === n }); r.onchange = () => (cfg.n = n); return h('label', { class: 'rad' }, r, h('span', null, n)); })),
        h('div', { class: 'row wrap' }, h('b', null, 'Modo: '), ...[['practica', 'Práctica (corrección inmediata)'], ['examen', 'Examen (cronometrado, +0,12 / −0,06, sin corrección hasta el final)']].map(([k, t]) => { const r = h('input', { type: 'radio', name: 'qm', checked: cfg.mode === k }); r.onchange = () => (cfg.mode = k); return h('label', { class: 'rad' }, r, h('span', null, t)); })),
        h('button', { class: 'btn primary big', onclick: start }, 'Comenzar'))));
    };
    const start = () => {
      const pool = ST.shuffle(ST.questions.filter((q) => cfg.units.includes(q.u))); if (!pool.length) return ST.toast('Elige al menos una unidad.', 'warn');
      const qs = pool.slice(0, cfg.n).map((q) => { const ord = ST.shuffle(q.o.map((_, i) => i)); return Object.assign({}, q, { ord }); });
      const ans = {}; const t0 = Date.now(), limit = Math.round(qs.length * 1.8 * 60);
      const timer = h('b', { class: 'timer' });
      const list = h('ol', { class: 'quiz' }, qs.map((q, i) => { const fb = h('div', { class: 'fb' }); return h('li', null, h('div', { class: 'q' }, q.q, ' ', h('small', { class: 'tag' }, `${q.u} · ${q.ra}.${q.ce}`)), h('div', { class: 'opts' }, q.ord.map((j) => { const r = h('input', { type: 'radio', name: 'aq' + i }); r.onchange = () => { ans[i] = j; if (cfg.mode === 'practica') { fb.className = 'fb ' + (j === q.a ? 'ok' : 'bad'); fb.textContent = (j === q.a ? '✔ ' : '✘ Correcta: ' + q.o[q.a] + '. ') + q.e; } }; return h('label', { class: 'opt' }, r, h('span', null, q.o[j])); })), fb); }));
      let iv;
      const finish = () => {
        clearInterval(iv); let ok = 0, ko = 0; const byRA = {};
        qs.forEach((q, i) => { const r = (byRA[q.ra] = byRA[q.ra] || { ok: 0, n: 0 }); r.n++; if (ans[i] == null) return; if (ans[i] === q.a) { ok++; r.ok++; } else ko++; });
        const blank = qs.length - ok - ko, raw = ok * 0.12 - ko * 0.06, max = qs.length * 0.12, score10 = Math.max(0, (raw / max) * 10);
        ST.record('quizzes', { mode: cfg.mode, n: qs.length, ok, ko, blank, raw: Math.round(raw * 100) / 100, score10: Math.round(score10 * 10) / 10, units: cfg.units, byRA, secs: Math.round((Date.now() - t0) / 1000) });
        clear(body).append(h('div', { class: 'res-h' }, h('div', null, h('h2', null, 'Resultado'), h('p', null, `Aciertos ${ok} · Errores ${ko} · En blanco ${blank}. Puntuación con penalización: ${ST.fmt(raw, 2)} de ${ST.fmt(max, 2)}.`)), h('div', { class: 'grade ' + (score10 >= 5 ? 'ok' : 'bad') }, h('b', null, ST.fmt(score10, 1)), h('small', null, '/10'))),
          h('ol', { class: 'quiz' }, qs.map((q, i) => h('li', { class: ans[i] === q.a ? 'ok' : ans[i] == null ? '' : 'bad' }, h('div', { class: 'q' }, q.q), h('div', { class: 'small' }, `Tu respuesta: ${ans[i] == null ? 'en blanco' : q.o[ans[i]]} · Correcta: ${q.o[q.a]}`), h('div', { class: 'muted small' }, q.e)))),
          h('button', { class: 'btn primary', onclick: setup }, 'Nuevo test'));
        window.scrollTo(0, 0);
      };
      clear(body).append(h('div', { class: 'row between sticky' }, h('span', null, `${qs.length} preguntas · ${cfg.mode === 'examen' ? 'Examen' : 'Práctica'}`), cfg.mode === 'examen' ? timer : h('span'), h('button', { class: 'btn primary', onclick: async () => { if (Object.keys(ans).length < qs.length && !(await ST.confirm('Entregar', `Has dejado ${qs.length - Object.keys(ans).length} preguntas en blanco. ¿Entregar igualmente?`))) return; finish(); } }, 'Entregar')), list);
      if (cfg.mode === 'examen') { iv = setInterval(() => { if (!document.body.contains(timer)) return clearInterval(iv); const left = limit - (Date.now() - t0) / 1000; timer.textContent = '⏱ ' + ST.mmss(left); if (left <= 0) finish(); }, 500); }
    };
    page(h('h1', null, 'Autoevaluación'), h('p', { class: 'lead' }, 'Preguntas tipo test originales sobre los contenidos del módulo. En modo examen cada acierto suma 0,12 y cada error resta 0,06, como en el simulacro.'), body);
    setup();
  });

  // ───────── Progreso del alumno ─────────
  const raTable = (ras) => h('div', { class: 'rabars' }, Object.keys(ST.RA).map((k) => { const v = ras[k]; return h('div', { class: 'rab' }, h('div', { class: 'rab-l' }, h('b', null, k), ' ', ST.RA[k].t), h('div', { class: 'bar' }, h('i', { style: { width: (v == null ? 0 : v * 10) + '%' }, class: v == null ? '' : v >= 5 ? 'ok' : 'bad' })), h('span', { class: 'rab-v' }, v == null ? '—' : ST.fmt(v, 1))); }));
  ST.userReport = function (u) {
    const st = ST.stats(u);
    return h('div', null,
      h('div', { class: 'kvs wide' }, [['Supuestos', st.n], ['Nota media', st.mean == null ? '—' : ST.fmt(st.mean, 1)], ['Media en modo examen', st.meanEx == null ? '—' : ST.fmt(st.meanEx, 1)], ['Media en modo autónomo', st.meanAuto == null ? '—' : ST.fmt(st.meanAuto, 1)], ['Errores críticos', st.crit], ['Sala libre', st.nLibre + ' exploraciones'], ['Media de tests', st.quiz == null ? '—' : ST.fmt(st.quiz, 1)], ['Media de laboratorio', st.lab == null ? '—' : ST.fmt(st.lab, 1)]].map(([k, v]) => h('div', { class: 'kv' }, h('span', null, k), h('b', null, v)))),
      h('h3', null, 'Resultados de aprendizaje (todos los supuestos)'), raTable(st.ras),
      h('h3', null, 'Supuestos'), (u.attempts || []).length ? h('table', { class: 'tbl' }, h('tr', null, ['Fecha', 'Supuesto', 'Modo', 'Duración', 'Nota', 'Críticos', 'DLP'].map((x) => h('th', null, x))),
        u.attempts.slice().reverse().map((a) => h('tr', null, h('td', null, ST.dateTime(a.date)), h('td', null, a.title), h('td', null, a.mode), h('td', null, ST.mmss(a.duration)), h('td', { class: a.score >= 5 ? 'ok' : 'bad' }, ST.fmt(a.score, 1)), h('td', null, a.crit || 0), h('td', null, a.dose ? Math.round(a.dose.dlp) : '—')))) : h('p', { class: 'muted' }, 'Sin supuestos realizados.'),
      h('h3', null, 'Sala libre'), (u.libre || []).length ? h('table', { class: 'tbl' }, h('tr', null, ['Fecha', 'Protocolo', 'Paciente', 'Series (fase lograda)', 'Contraste', 'DLP / NRD'].map((x) => h('th', null, x))),
        u.libre.slice().reverse().map((l) => h('tr', null, h('td', null, ST.dateTime(l.date)), h('td', null, l.protocol), h('td', null, `${l.patient.sexo} · ${l.patient.edad} a · ${l.patient.peso} kg · FG ${l.patient.fg}`),
          h('td', null, l.series.map((x) => `${x.name}: ${ST.physics.phaseNames[x.achieved] || x.achieved}${x.t != null ? ' (' + x.t + ' s)' : ''}`).join(' · ') || '—'),
          h('td', null, l.contrast ? `${l.contrast.vol} ml · ${ST.fmt(l.contrast.flow, 1)} ml/s · ${ST.fmt(l.contrast.gI, 1)} gI` : 'Sin contraste IV'),
          h('td', { class: l.dlp <= l.drl ? 'ok' : 'bad' }, `${Math.round(l.dlp)} / ${l.drl}`)))) : h('p', { class: 'muted' }, 'Sin exploraciones en la sala libre.'),
      h('h3', null, 'Tests'), (u.quizzes || []).length ? h('table', { class: 'tbl' }, h('tr', null, ['Fecha', 'Modo', 'Preguntas', 'Aciertos', 'Errores', 'Nota /10'].map((x) => h('th', null, x))), u.quizzes.slice().reverse().map((q) => h('tr', null, h('td', null, ST.dateTime(q.date)), h('td', null, q.mode), h('td', null, q.n), h('td', null, q.ok), h('td', null, q.ko), h('td', null, ST.fmt(q.score10, 1))))) : h('p', { class: 'muted' }, 'Sin tests.'),
      h('h3', null, 'Laboratorio'), (u.labs || []).length ? h('table', { class: 'tbl' }, h('tr', null, ['Fecha', 'Práctica', 'Nota'].map((x) => h('th', null, x))), u.labs.slice().reverse().map((l) => h('tr', null, h('td', null, ST.dateTime(l.date)), h('td', null, (ST.lab.list.find((x) => x.id === l.lab) || { t: l.lab }).t), h('td', null, ST.fmt(l.score, 1))))) : h('p', { class: 'muted' }, 'Sin prácticas.'));
  };
  ST.route('progreso', () => {
    const u = ST.user();
    page(h('div', { class: 'res-h' }, h('div', null, h('h1', null, 'Mi progreso'), h('div', { class: 'muted' }, `${u.nombre} ${u.apellidos} · ${u.grupo}${u.dni ? ' · ' + u.dni : ''}`)),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { ST.download(`SimuTAC_${ST.fileSlug(u.apellidos)}_${ST.fileSlug(u.nombre)}.json`, ST.exportUser(u)); ST.toast('Archivo exportado. Entrégalo a tu profesor (campus virtual o correo).', 'ok'); } }, '⭳ Exportar para el profesor'), h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir informe'))),
      h('div', { class: 'alert' }, 'Tus resultados se guardan en este equipo. Para que tu profesor te evalúe, exporta el archivo y entrégalo. El archivo lleva una firma que permite detectar si se ha modificado.'),
      ST.userReport(u), ST.myExams(u));
  });

  // ───────── Modo profesor ─────────
  ST.route('profesor', () => {
    const imported = (ST._imported = ST._imported || []);
    const table = h('div'), detail = h('div');
    const paint = () => {
      clear(table);
      if (!imported.length) { table.append(h('p', { class: 'muted' }, 'Aún no has importado archivos.')); return; }
      const rows = imported.map((x) => ({ x, st: ST.stats(x.data) }));
      table.append(h('table', { class: 'tbl' }, h('tr', null, ['Alumno', 'Grupo', 'Firma', 'Supuestos', 'Media', 'Media examen', 'Críticos', 'RA1', 'RA2', 'RA3', 'RA4', 'Tests', 'Lab.', ''].map((t) => h('th', null, t))),
        rows.map(({ x, st }, i) => h('tr', null, h('td', null, `${x.data.user.apellidos}, ${x.data.user.nombre}`), h('td', null, x.data.user.grupo), h('td', { class: x.ok ? 'ok' : 'bad' }, x.ok ? '✔ válida' : '✘ alterado'), h('td', null, st.n), h('td', null, st.mean == null ? '—' : ST.fmt(st.mean, 1)), h('td', null, st.meanEx == null ? '—' : ST.fmt(st.meanEx, 1)), h('td', null, st.crit),
          ...['RA1', 'RA2', 'RA3', 'RA4'].map((k) => h('td', null, st.ras[k] == null ? '—' : ST.fmt(st.ras[k], 1))), h('td', null, st.quiz == null ? '—' : ST.fmt(st.quiz, 1)), h('td', null, st.lab == null ? '—' : ST.fmt(st.lab, 1)),
          h('td', null, h('button', { class: 'btn tiny', onclick: () => { clear(detail).append(h('h2', null, `${x.data.user.nombre} ${x.data.user.apellidos}`), ST.userReport(x.data)); detail.scrollIntoView({ behavior: 'smooth' }); } }, 'Ver'))))));
    };
    const file = h('input', { type: 'file', accept: '.json,application/json', multiple: true });
    file.onchange = async () => {
      for (const f of file.files) {
        try { const r = ST.verifyImport(await f.text()); if (r.data.kind === 'examen') { ST.examImport(r, f.name); continue; } const key = `${r.data.user.nombre}|${r.data.user.apellidos}|${r.data.user.grupo}`.toLowerCase(); const i = imported.findIndex((y) => y.key === key); const item = { key, data: r.data, ok: r.ok, file: f.name }; if (i >= 0) imported[i] = item; else imported.push(item); }
        catch (e) { ST.toast(`${f.name}: ${e.message}`, 'bad'); }
      }
      file.value = ''; paint(); exams.repaint();
    };
    const csv = () => {
      const head = ['Apellidos', 'Nombre', 'Grupo', 'DNI', 'Firma', 'Supuestos', 'Media', 'MediaExamen', 'Criticos', 'RA1', 'RA2', 'RA3', 'RA4', 'Tests', 'Laboratorio'].concat(ST.cases.map((c) => 'Mejor_' + c.id));
      const lines = [head.join(';')].concat(imported.map((x) => { const st = ST.stats(x.data), u = x.data.user; const n = (v) => (v == null ? '' : String(Math.round(v * 10) / 10).replace('.', ',')); return [u.apellidos, u.nombre, u.grupo, u.dni || '', x.ok ? 'valida' : 'ALTERADO', st.n, n(st.mean), n(st.meanEx), st.crit, n(st.ras.RA1), n(st.ras.RA2), n(st.ras.RA3), n(st.ras.RA4), n(st.quiz), n(st.lab)].concat(ST.cases.map((c) => n(st.best[c.id]))).map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'); }));
      ST.download('SimuTAC_calificaciones.csv', '﻿' + lines.join('\r\n'), 'text/csv');
    };
    const guide = h('details', null, h('summary', null, 'Guía docente: supuestos y contenidos que trabajan'), h('table', { class: 'tbl small' }, h('tr', null, ['Supuesto', 'Área', 'Nivel', 'Ideas clave'].map((t) => h('th', null, t))), ST.cases.map((c) => h('tr', null, h('td', null, h('b', null, c.title), h('div', { class: 'muted' }, c.short)), h('td', null, c.area), h('td', null, '★'.repeat(c.level)), h('td', null, h('ul', null, c.learn.map((l) => h('li', null, l))))))));
    const exams = ST.examResultsPanel();
    page(h('h1', null, 'Modo profesor'), h('p', { class: 'lead' }, 'Importa los archivos que te entreguen los alumnos: el de su progreso (Mi progreso → Exportar) o el de un examen. Se comprueba la firma de cada archivo. Los datos importados no se guardan en este equipo.'),
      h('div', { class: 'row wrap' }, h('label', { class: 'btn primary' }, 'Importar archivos .json', file), h('button', { class: 'btn', onclick: csv }, 'Exportar calificaciones (CSV)'), h('button', { class: 'btn ghost', onclick: () => { imported.length = 0; clear(detail); paint(); } }, 'Vaciar'), !ST.user() ? h('a', { class: 'btn ghost', href: '#login' }, '⟵ Identificación') : null),
      exams, table, detail, ST.examCreator(), guide);
    paint();
  });

  // ───────── Acerca de ─────────
  ST.route('acerca', () => {
    page(h('h1', null, 'Acerca de SimuTAC'), h('p', { class: 'lead' }, `Versión ${ST.version}. Simulador docente de la sala de control de un TC para el ciclo de Técnico Superior en Imagen para el Diagnóstico y Medicina Nuclear (RD 770/2014, módulo de Técnicas de imagen por tomografía computarizada).`),
      h('div', { class: 'alert warn' }, DISCLAIMER + ' Los pacientes, nombres y datos son ficticios. Los valores físicos (realce, ruido, dosis) proceden de un modelo simplificado con fines didácticos y no deben usarse para la práctica clínica.'),
      h('h3', null, 'Imágenes'), h('p', null, 'Todas las imágenes se generan en el propio equipo a partir de un paciente virtual 3D (esqueleto, órganos, vasos y vía aérea modelados por ordenador): no proceden de ningún paciente real. Cada serie es una pila axial continua con el realce del momento en que la mesa pasó por cada corte, y desde ella se reconstruyen MPR coronal y sagital, MIP, MinIP y VR 3D, como en la estación de posprocesado.'),
      h('h3', null, 'Bibliografía'), h('ul', null, h('li', null, 'Libro de texto del módulo «Técnicas de tomografía computarizada y ecografía» (contenidos de las unidades 1 a 4), en el que se basa la secuencia de trabajo y la evaluación. Los textos del simulador son resúmenes propios.'), h('li', null, 'Real Decreto 770/2014, de 12 de septiembre (título y enseñanzas mínimas).'), h('li', null, 'Radiopaedia.org — artículos enlazados con licencia CC BY-NC-SA 3.0; no se reproduce su contenido, solo se enlaza.')),
      h('h3', null, 'Privacidad'), h('p', null, 'Los datos del técnico y sus resultados se guardan solo en este equipo (almacenamiento local de la aplicación). No se envía nada a internet. El alumno decide cuándo exportar su archivo.'),
      ST.user() ? null : h('a', { class: 'btn', href: '#login' }, '⟵ Identificación'));
  });

  // ───────── Arranque ─────────
  window.addEventListener('DOMContentLoaded', () => { ST.updateUserBadge(); $('#footer-note').textContent = DISCLAIMER; ST.render(); });
})();
