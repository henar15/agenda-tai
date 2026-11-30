/**
 * Sesión guiada de hoy, comprobación de tarjetas con test y selector visual de temas.
 */

/* ---------- selector visual de temas: pestañas de bloque + fichas ---------- */
const BLOQUES = ['I', 'II', 'III', 'IV'];
const tituloCorto = (t) => {
  const s = t.titulo.split(/[:.(]/)[0].trim();
  return s.length > 46 ? s.slice(0, 44) + '…' : s;
};
function progTema(id) {
  const cs = S.cards[id] || [];
  if (!cs.length) return 0;
  const p = S.piles[id] || {};
  return Math.round((cs.filter((c) => p[c.id] === 3).length / cs.length) * 100);
}
/**
 * k: qué selector es (mazo, scope, gscope…) · sel: tema elegido · ids: temas que se pueden elegir
 * todo: texto de la opción «todo» (o null) · bloques: si se pueden elegir bloques enteros
 */
function vTemaPicker({ k, sel, ids, todo, bloques }) {
  ui.tpb = ui.tpb || {};
  const ok = new Set(ids);
  const selT = S.temas.find((t) => t.id === sel);
  let bl = ui.tpb[k] || (selT ? selT.bloque : sel && sel.startsWith('B:') ? sel.slice(2) : 'I');
  const tab = (b) => {
    const hay = S.temas.some((t) => t.bloque === b && ok.has(t.id));
    const on = bl === b;
    return `<button role="tab" aria-selected="${on}" class="tp-tab${on ? ' on' : ''}" style="--c:${BL[b].c}" data-act="tpb" data-k="${k}" data-v="${b}"${hay ? '' : ' disabled'}>Bloque ${b}</button>`;
  };
  const fichas = S.temas
    .filter((t) => t.bloque === bl)
    .sort(ordT)
    .map((t) => {
      const can = ok.has(t.id),
        on = sel === t.id,
        pr = progTema(t.id);
      return `<button class="tp-f${on ? ' on' : ''}" style="--c:${BL[t.bloque].c}" data-act="tpick" data-k="${k}" data-v="${esc(t.id)}" aria-pressed="${on}"${can ? '' : ' disabled title="Aún no tiene contenido"'}><b>${esc(t.codigo)}</b><span>${esc(tituloCorto(t))}</span>${can ? `<i class="tp-bar"><i style="width:${pr}%"></i></i>` : '<small>pronto</small>'}</button>`;
    })
    .join('');
  const extra = [];
  if (todo)
    extra.push(
      `<button class="chip2${!sel ? ' on' : ''}" data-act="tpick" data-k="${k}" data-v="">${esc(todo)}</button>`,
    );
  if (bloques)
    extra.push(
      `<button class="chip2${sel === 'B:' + bl ? ' on' : ''}" data-act="tpick" data-k="${k}" data-v="B:${bl}">Todo el Bloque ${bl}</button>`,
    );
  return `<div class="tpick"><div class="tp-tabs" role="tablist" aria-label="Bloque">${BLOQUES.map(tab).join('')}</div>${extra.length ? `<div class="chips">${extra.join('')}</div>` : ''}<div class="tp-grid">${fichas}</div></div>`;
}
function tpElegir(k, v) {
  if (k === 'mazo') {
    ui.mazo = v;
    ui.idx = 0;
    ui.flip = false;
    ui.mzck = null;
  } else if (k === 'scope') ui.scope = v;
  else if (k === 'gscope') {
    setGScope(v);
    return;
  }
  render();
}

/* ---------- comprobar una tarjeta: «me la sé» → test rápido; si fallas, ves la respuesta ---------- */
// Respuestas falsas que se PARECEN a la buena: mismos textos con otro número (art. 13.2 → 13.1, 23.2…)
function variantesNum(m) {
  const out = new Set();
  if (/\//.test(m)) {
    const [x, y] = m.split('/');
    out
      .add(+x + 1 + '/' + y)
      .add(Math.max(1, +x - 1) + '/' + y)
      .add(x + '/' + (+y + 1))
      .add(x + '/' + (+y - 1));
  } else if (/^\d+[.,]\d+$/.test(m)) {
    const [x, y] = m.split(/[.,]/);
    const sep = m.includes(',') ? ',' : '.';
    out
      .add(x + sep + (+y + 1))
      .add(+y > 1 ? x + sep + (+y - 1) : x + sep + (+y + 2))
      .add(+x + 10 + sep + y)
      .add(x + y);
  } else {
    const n = +m;
    if (n >= 1900 && n <= 2100) [n - 1, n + 1, n - 2, n + 3].forEach((v) => out.add(String(v)));
    else if (n <= 12) [n + 1, n - 1, n + 2, n * 2].filter((v) => v >= 0).forEach((v) => out.add(String(v)));
    else
      [n + 1, n - 1, n + 10, Math.round(n * 1.5), n - 10]
        .filter((v) => v > 0)
        .forEach((v) => out.add(String(v)));
  }
  out.delete(m);
  return [...out];
}
// Arregla la concordancia tras cambiar un número o una palabra («2 año» → «2 años», «del Cortes» → «de las Cortes»)
const UNIDADES = {
  año: 'años',
  mes: 'meses',
  día: 'días',
  hora: 'horas',
  vez: 'veces',
  semana: 'semanas',
  diputado: 'diputados',
  senador: 'senadores',
  miembro: 'miembros',
};
function concordar(t) {
  Object.entries(UNIDADES).forEach(([sg, pl]) => {
    t = t.replace(
      new RegExp('(^|[^\\d.,/])(\\d+)(\\**\\s+)(' + sg + '|' + pl + ')\\b', 'g'),
      (all, pre, n, sp) => pre + n + sp + (n === '1' ? sg : pl),
    );
  });
  return t
    .replace(/\bdel (\**)(Cortes|Comunidades|comunidades|entidades)/g, 'de las $1$2')
    .replace(
      /\bdel (\**)(Unión|Administración|Comisión|Delegación|Agencia|ley|capa|firma|cola|pila|lista|primera|segunda|tercera|forma|función)/g,
      'de la $1$2',
    )
    .replace(/\bel (\**)(Cortes|Comunidades)/g, 'las $1$2')
    .replace(/\bla (\**)(Congreso|Senado|Rey|Gobierno|Tribunal|Consejo|Defensor|Ministerio)/g, 'el $1$2')
    .replace(/\b([Ll])a (\**)(decreto)/g, (m, l, b, d) => (l === 'L' ? 'El ' : 'el ') + b + d)
    .replace(/\b([Ee])l (\**)(ley)\b/g, (m, l, b, d) => (l === 'E' ? 'La ' : 'la ') + b + d);
}
function mutaciones(a) {
  const re = /\d+(?:[.,/]\d+)?/g;
  const ms = [...String(a).matchAll(re)];
  if (!ms.length) return [];
  const res = new Set();
  // se cambia un solo número cada vez, para que se parezca mucho a la buena
  shuffle(ms).forEach((m) => {
    const tras = a.slice(m.index + m[0].length);
    // un día del mes tiene que seguir siendo un día válido
    const esDia =
      /^\**\s*de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i.test(
        tras,
      );
    const vs = esDia
      ? [+m[0] + 1, +m[0] - 1, +m[0] + 7, +m[0] - 7].filter((v) => v >= 1 && v <= 28).map(String)
      : variantesNum(m[0]);
    vs.filter((v) => v !== '0').forEach((v) => res.add(concordar(a.slice(0, m.index) + v + tras)));
  });
  res.delete(a);
  return shuffle([...res]);
}
// Parejas que se confunden en el examen: cambiar una por otra da una respuesta falsa muy creíble
const CONFUSIONES = [
  ['Congreso', 'Senado', 'Cortes Generales'],
  ['ley orgánica', 'ley ordinaria', 'decreto-ley', 'decreto legislativo'],
  ['Rey', 'Presidente del Gobierno', 'Presidente del Congreso', 'Gobierno'],
  ['Tribunal Constitucional', 'Tribunal Supremo', 'Consejo General del Poder Judicial', 'Consejo de Estado'],
  ['Defensor del Pueblo', 'Ministerio Fiscal', 'Tribunal de Cuentas'],
  ['mayoría absoluta', 'mayoría simple', 'mayoría de tres quintos', 'mayoría de dos tercios'],
  ['judicial', 'administrativa', 'gubernativa', 'parlamentaria'],
  [
    'Consejo de Ministros',
    'Comisión General de Secretarios de Estado y Subsecretarios',
    'Comisiones Delegadas del Gobierno',
  ],
  ['estado de alarma', 'estado de excepción', 'estado de sitio'],
  ['inviolable', 'inmune', 'irresponsable'],
  ['días', 'meses', 'años', 'horas'],
  ['hábiles', 'naturales'],
  ['nulidad', 'anulabilidad'],
  ['recurso de alzada', 'recurso potestativo de reposición', 'recurso extraordinario de revisión'],
  ['funcionario de carrera', 'funcionario interino', 'personal laboral', 'personal eventual'],
  ['comunidades autónomas', 'entidades locales', 'Administración General del Estado'],
  ['Unión Europea', 'Consejo de Europa', 'Naciones Unidas'],
  ['firma electrónica avanzada', 'firma electrónica cualificada', 'firma electrónica simple'],
  ['sello electrónico', 'firma electrónica', 'sello de tiempo'],
  ['CAdES', 'XAdES', 'PAdES'],
  ['RGPD', 'LOPDGDD', 'LSSI'],
  ['responsable del tratamiento', 'encargado del tratamiento', 'delegado de protección de datos'],
  ['TCP', 'UDP', 'IP', 'ICMP'],
  [
    'capa de red',
    'capa de transporte',
    'capa de enlace',
    'capa de aplicación',
    'capa de sesión',
    'capa de presentación',
  ],
  ['RAM', 'ROM', 'caché', 'registro'],
  ['pila', 'cola', 'lista', 'árbol'],
  ['primera forma normal', 'segunda forma normal', 'tercera forma normal', 'forma normal de Boyce-Codd'],
  ['DDL', 'DML', 'DCL', 'TCL'],
  ['herencia', 'polimorfismo', 'encapsulación', 'abstracción'],
  ['cifrado simétrico', 'cifrado asimétrico', 'función hash'],
  ['RAID 0', 'RAID 1', 'RAID 5', 'RAID 10'],
  ['switch', 'router', 'hub', 'bridge'],
  ['kernel', 'shell', 'BIOS', 'firmware'],
];
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Cambia UNA expresión de la respuesta por otra del mismo grupo de confusión
function cambiosConfusion(a) {
  const out = [];
  CONFUSIONES.forEach((g) =>
    g.forEach((w) => {
      const re = new RegExp('(^|[^\\p{L}])(' + escRe(w) + ')(?=$|[^\\p{L}])', 'iu');
      const m = a.match(re);
      if (!m) return;
      g.filter((o) => o.toLowerCase() !== w.toLowerCase()).forEach((o) => {
        const orig = m[2];
        const rep =
          orig[0] === orig[0].toUpperCase()
            ? o[0].toUpperCase() + o.slice(1)
            : o[0].toLowerCase() + o.slice(1);
        out.push(concordar(a.replace(re, (all, pre) => pre + rep)));
      });
    }),
  );
  return shuffle(out);
}
function opcionesTarjeta(c, tema) {
  const base = plain(c.a);
  const dist = [];
  const add = (a) => {
    if (dist.length < 3 && plain(a) !== base && !dist.some((d) => plain(d) === plain(a))) dist.push(a);
  };
  // 1) números cambiados (art. 13.2 → 13.1), 2) conceptos que se confunden (Congreso ↔ Senado),
  // así las falsas tienen la misma forma que la buena.
  // (se descartan los «1 meses», «1 días»… que delatan la falsa)
  const bien = (x) => !/(^|\D)1 (meses|días|años|horas|veces|semanas)\b/.test(plain(x));
  const mut = mutaciones(c.a).filter(bien),
    conf = cambiosConfusion(c.a);
  // se mezclan los tipos para que no se note un patrón
  [mut[0], conf[0], mut[1], conf[1], mut[2], conf[2]].filter(Boolean).forEach(add);
  mut.concat(conf).forEach(add);
  // 3) solo si no hay nada mejor: respuestas de tarjetas del tema que se parecen
  if (dist.length < 3) {
    // misma «forma» que la buena: si la correcta no tiene número ni es una referencia legal
    // (art./título/ley/capítulo), una falsa con eso se delata a la legua.
    const esRef = (x) => /\b(art(?:\.|í?culo)?s?\.?|t[ií]tulo|cap[ií]tulo|ley)\b/i.test(x);
    const esNum = (x) => /\d/.test(x);
    const forma = (x) => (esNum(x) ? 'num' : esRef(x) ? 'ref' : 'desc');
    const formaBuena = forma(c.a);
    const mio = new Set(toks(c.q + ' ' + c.a).filter((w) => w.length > 3 && !STOP.has(w)));
    const len = base.length;
    const candidatas = (S.cards[tema] || [])
      .filter((x) => x.id !== c.id && plain(x.a).length < 180)
      .map((x) => ({
        x,
        mismaForma: forma(x.a) === formaBuena,
        p:
          toks(x.q + ' ' + x.a).filter((w) => mio.has(w)).length * 2 -
          Math.abs(plain(x.a).length - len) / 25 +
          Math.random(),
      }))
      .sort((a, b) => b.p - a.p);
    // primero solo las de la misma forma; si no llegan a 3, se completa con el resto
    candidatas.filter((c) => c.mismaForma).forEach(({ x }) => add(x.a));
    candidatas.forEach(({ x }) => add(x.a));
  }
  return shuffle([{ a: c.a, ok: true }].concat(dist.map((a) => ({ a, ok: false }))));
}

/* ---------- sesión guiada de hoy ---------- */
function sesHoy() {
  let s = ui.ses;
  if (!s || s.fecha !== today()) {
    s = lsGet('ses');
    if (!s || s.fecha !== today()) s = null;
  }
  return (ui.ses = s);
}
function sesGuardar() {
  lsSet('ses', ui.ses);
}
function crearSesion() {
  const H = planHoy();
  const tareas = H.tareas || [];
  const pasos = [];
  const temasHoy = [];
  tareas
    .filter((t) => t.tipo === 'lect')
    .forEach((t) => {
      pasos.push({ tipo: 'leer', tema: t.tema, a: t.a, b: t.b, k: t.k, txt: t.txt });
      temasHoy.push(t.tema);
    });
  // tarjetas nuevas: las siguientes sin estudiar de cada tema de hoy (van en el orden de los apuntes)
  const nuevas = [];
  tareas
    .filter((t) => t.tipo === 'cards')
    .forEach((t) => {
      const p = S.piles[t.tema] || {};
      temaCards(t.tema)
        .filter((c) => !p[c.id] && !memItems()[c.id])
        .slice(0, t.n || 20)
        .forEach((c) => nuevas.push({ id: c.id, k: 'c', t: t.tema, nueva: true }));
      if (!temasHoy.includes(t.tema)) temasHoy.push(t.tema);
    });
  if (nuevas.length)
    pasos.push({
      tipo: 'nuevas',
      cola: nuevas.slice(0, 25),
      k: (tareas.find((t) => t.tipo === 'cards') || {}).k,
    });
  // test de lo de hoy: preguntas del tema que hablan de lo mismo que las tarjetas nuevas
  if (nuevas.length) {
    const txt = toks(
      nuevas
        .map((x) => {
          const c = memFind(x.id, 'c', x.t);
          return c ? c.q + ' ' + c.a : '';
        })
        .join(' '),
    ).filter((w) => w.length > 4);
    const bolsa = new Set(txt);
    const qs = temasHoy
      .flatMap((t) => bank(t).map((q) => ({ q, t })))
      .map((o) => ({ o, n: toks(o.q.q + ' ' + o.q.opts[o.q.c]).filter((w) => bolsa.has(w)).length }))
      .filter((x) => x.n >= 2)
      .sort((a, b) => b.n - a.n)
      .slice(0, 8)
      .map((x) => ({ id: x.o.q.id || hash(x.o.q.q), k: 'q', t: x.o.t }));
    if (qs.length >= 3) pasos.push({ tipo: 'test', cola: shuffle(qs) });
  }
  const usados = new Set(nuevas.map((x) => x.id));
  const rep = memDue()
    .filter((it) => !usados.has(it.id))
    .slice(0, 20)
    .map((it) => ({ id: it.id, k: it.k, t: it.t }));
  if (rep.length)
    pasos.push({ tipo: 'repaso', cola: rep, k: (tareas.find((t) => t.tipo === 'rep') || {}).k });
  pasos.push({ tipo: 'juego', tema: temasHoy[0] || '' });
  pasos.push({ tipo: 'fin' });
  ui.ses = { fecha: today(), i: 0, pasos, hechos: {} };
  sesGuardar();
}
const PASO = {
  leer: { e: '📖', t: 'Lee y subraya' },
  nuevas: { e: '🃏', t: 'Tarjetas nuevas' },
  test: { e: '📝', t: 'Test de lo de hoy' },
  repaso: { e: '🔁', t: 'Repaso' },
  juego: { e: '🎮', t: 'Un juego para cerrar' },
  fin: { e: '✅', t: 'Resumen' },
};
function sesAvanzar() {
  const s = ui.ses;
  s.hechos[s.i] = 1;
  const p = s.pasos[s.i];
  if (p && p.k) marcarTarea(p.k, true);
  s.i = Math.min(s.pasos.length - 1, s.i + 1);
  sesGuardar();
}
function vSesStepper(s) {
  return `<ol class="ses-steps">${s.pasos
    .map(
      (p, i) =>
        `<li class="${i === s.i ? 'on' : s.hechos[i] ? 'ok' : ''}" title="${esc(PASO[p.tipo].t)}"><span>${s.hechos[i] ? '✓' : PASO[p.tipo].e}</span></li>`,
    )
    .join('')}</ol>`;
}
function vSesion() {
  if (ui.rit && ui.rit.ses) return vRitmoSesion();
  const s = sesHoy();
  if (!s)
    return `<div class="ses-ini card"><h2>▶ Tu sesión de hoy</h2><p>Te llevo paso a paso: leer, tarjetas nuevas de lo leído, un test de eso mismo, el repaso que toca y un juego para cerrar. Tú solo dale a «Siguiente».</p><button class="btn" data-act="sesgo">Empezar</button></div>`;
  const p = s.pasos[s.i];
  const tit = (n) =>
    `<p class="ses-n">Paso ${s.i + 1} de ${s.pasos.length}</p><h2>${PASO[p.tipo].e} ${PASO[p.tipo].t}</h2>`;
  const seguir = (txt) =>
    `<div class="acts"><button class="btn" data-act="sesnext">${txt || 'Hecho, siguiente →'}</button><button class="mini ghost" data-act="sesskip">Saltar este paso</button></div>`;
  let cuerpo = '';
  if (p.tipo === 'leer') {
    const t = S.temas.find((x) => x.id === p.tema) || {};
    cuerpo = `${tit()}<p class="ses-big">Tema <b>${esc(t.codigo || '')}</b> · págs. <b>${p.a}–${p.b}</b></p><p class="sub">${esc(t.titulo || '')}</p><p>Léelo con calma y subraya lo importante. Si te ayuda, pon un pomodoro de 25 minutos.</p><div class="acts"><button class="btn ghost" data-act="pomo">🍅 Pomodoro 25 min</button>${S.esq[p.tema] ? `<button class="btn ghost" data-act="esq" data-id="${esc(p.tema)}">🗺️ Ver esquema</button>` : ''}</div>${seguir('Ya lo he leído →')}<button class="mini ghost" data-act="leer" data-v="0">No leo los apuntes: quitar este paso siempre</button>`;
  } else if (p.tipo === 'nuevas' || p.tipo === 'test' || p.tipo === 'repaso') {
    const n = p.cola.length;
    const expl = {
      nuevas: `Son las <b>${n}</b> tarjetas siguientes de lo que estás estudiando. Si dices «me la sé», te pongo un test rápido para comprobarlo; si no, ves la respuesta.`,
      test: `<b>${n}</b> preguntas tipo examen sobre lo mismo que acabas de estudiar.`,
      repaso: `<b>${n}</b> conceptos que estás a punto de olvidar o que fallaste otros días.`,
    }[p.tipo];
    cuerpo = `${tit()}<p>${expl}</p><div class="acts"><button class="btn" data-act="sesrit">Empezar</button><button class="mini ghost" data-act="sesskip">Saltar este paso</button></div>`;
  } else if (p.tipo === 'juego') {
    const t = S.temas.find((x) => x.id === p.tema);
    cuerpo = `${tit()}<p>Una partida rápida${t ? ` con el tema <b>${esc(t.codigo)}</b>` : ''} para acabar con buen sabor de boca.</p><div class="acts"><button class="btn" data-act="sesjuego" data-k="vf">⚡ Verdadero o falso (1 min)</button><button class="btn ghost" data-act="sesjuego" data-k="cf">✍️ Completa la frase</button></div>${seguir('Ya he jugado →')}`;
  } else {
    const st = ((S.diario || {})[today()] || {})._s || {};
    cuerpo = `<h2>🎉 ¡Sesión terminada!</h2><div class="kpis"><div class="kpi"><b>${st.c || 0}</b><span>tarjetas</span></div><div class="kpi"><b>${st.q || 0}</b><span>preguntas</span></div><div class="kpi"><b>${st.p || 0}</b><span>páginas</span></div></div>${s.ritmo ? `<p class="rit-fbk ${s.ritmo === 'sube' ? 'ok' : 'mid'}">${s.ritmo === 'sube' ? '🚀 Te las sabías casi todas: a partir de mañana te pongo más tarjetas nuevas cada día.' : '🐢 Hoy ha costado: mañana te pongo algunas menos para que se asienten.'}</p>` : ''}<p>${esc(mascName())} está orgulloso. ¿Te ha sabido a poco?</p>${vExtras()}<div class="acts"><a class="btn ghost" href="#inicio">Volver al inicio</a></div>`;
  }
  const reset = `<button class="mini ghost ses-reset" data-act="sesreset">${ui.sesReset ? '¿Seguro? Pulsa otra vez' : '↺ Empezar el día de hoy de 0'}</button>`;
  return `<div class="ses">${vSesStepper(s)}<div class="card ses-card">${cuerpo}</div>${reset}</div>`;
}
function vSesBoton() {
  const s = sesHoy();
  if (s && s.pasos[s.i].tipo === 'fin' && s.hechos[s.i - 1])
    return `<a class="ses-cta done" href="#sesion"><b>✅ Sesión de hoy hecha</b><span>Ver resumen</span></a><div class="card extras-home"><b>¿Te ha sabido a poco?</b>${vExtras()}</div><button class="mini ghost ses-reset" data-act="sesreset">${ui.sesReset ? '¿Seguro? Pulsa otra vez' : '↺ Empezar el día de hoy de 0'}</button>`;
  if (s) {
    const p = s.pasos[s.i];
    return `<a class="ses-cta" href="#sesion"><b>▶ Seguir con mi sesión</b><span>Paso ${s.i + 1} de ${s.pasos.length}: ${esc(PASO[p.tipo].t)}</span></a><button class="mini ghost ses-reset" data-act="sesreset">${ui.sesReset ? '¿Seguro? Pulsa otra vez' : '↺ Empezar el día de hoy de 0'}</button>`;
  }
  return `<a class="ses-cta" href="#sesion" data-act="sesgo"><b>▶ Empezar mi sesión de hoy</b><span>Te llevo paso a paso · 1–2 horas</span></a>`;
}

// «Empezar el día de hoy de 0»: quita lo marcado hoy y rehace la sesión desde el primer paso
function reiniciarSesion() {
  reiniciarHoy();
  ui.rit = null;
  ui.ses = null;
  lsSet('ses', null);
  crearSesion();
}

/* ---------- más estudio cuando la sesión se queda corta ---------- */
// Tarjetas que has estudiado (por tema)
function tarjetasVistas() {
  const v = {};
  const add = (t, id) => (v[t] = v[t] || new Set()).add(id);
  Object.entries(memItems()).forEach(([id, it]) => it.k === 'c' && it.t && add(it.t, id));
  Object.entries(S.piles || {}).forEach(([t, p]) => Object.keys(p || {}).forEach((id) => add(t, id)));
  return v;
}
// Temas que ya llevas: has estudiado al menos la mitad de sus tarjetas
function temasEmpezados() {
  const v = tarjetasVistas();
  return S.temas
    .filter((t) => v[t.id] && v[t.id].size >= Math.max(5, (S.cards[t.id] || []).length * 0.5))
    .sort(ordT);
}
// Preguntas que se pueden contestar con las tarjetas que YA has estudiado:
// la respuesta buena y parte de la pregunta tienen que aparecer en esas tarjetas
function preguntasCubiertas(fuente) {
  const v = tarjetasVistas();
  const vocab = {};
  Object.entries(v).forEach(([t, ids]) => {
    const set = new Set();
    (S.cards[t] || []).forEach(
      (c) =>
        ids.has(c.id) &&
        toks(c.q + ' ' + c.a + ' ' + (c.h || '')).forEach((w) => w.length > 3 && !STOP.has(w) && set.add(w)),
    );
    vocab[t] = set;
  });
  return (
    fuente
      // solo temas de los que has visto al menos un 30 % de las tarjetas
      .filter(
        (q) =>
          q.tema &&
          vocab[q.tema] &&
          v[q.tema].size >= (S.cards[q.tema] || []).length * 0.3 &&
          q.opts &&
          q.opts[q.c] != null,
      )
      .map((q) => {
        const V = vocab[q.tema];
        const resp = toks(q.opts[q.c]).filter((w) => (w.length > 3 && !STOP.has(w)) || /^\d/.test(w));
        const preg = toks(q.q).filter((w) => w.length > 3 && !STOP.has(w));
        const r = resp.length ? resp.filter((w) => V.has(w)).length / resp.length : 0;
        const pq = preg.length ? preg.filter((w) => V.has(w)).length / preg.length : 0;
        return { q, sc: r * 2 + pq, ok: r >= 0.5 && pq >= 0.25 };
      })
      .filter((x) => x.ok)
      .sort((a, b) => b.sc - a.sc)
      .map((x) => x.q)
  );
}
// Tema(s) que tocan ahora según el plan (o, si no hay, el último que has estudiado)
function temasActuales() {
  const ts = temasEnCurso(new Date()).filter((t) => (S.cards[t.id] || []).length);
  if (ts.length) return ts;
  const emp = temasEmpezados();
  return emp.length ? [emp[emp.length - 1]] : [];
}
// Siguientes tarjetas sin ver, SOLO de los temas que tocan ahora (no se salta al tema siguiente)
function siguientesNuevas(n) {
  const out = [];
  for (const t of temasActuales()) {
    const p = S.piles[t.id] || {};
    for (const c of temaCards(t.id)) {
      if (out.length >= n) return out;
      if (!p[c.id] && !memItems()[c.id]) out.push({ id: c.id, k: 'c', t: t.id, nueva: true });
    }
  }
  return out;
}
// Tarjetas de los temas actuales que no te sabes bien (fallos, dudas o poco asentadas)
function flojas() {
  const out = [];
  temasActuales().forEach((t) => {
    const p = S.piles[t.id] || {};
    temaCards(t.id).forEach((c) => {
      const it = memItems()[c.id];
      if (p[c.id] === 1 || p[c.id] === 2 || (it && (it.s < 3 || it.x > 0)))
        out.push({ id: c.id, k: 'c', t: t.id });
    });
  });
  return out;
}
function todasActuales() {
  return temasActuales().flatMap((t) => temaCards(t.id).map((c) => ({ id: c.id, k: 'c', t: t.id })));
}
function vExtras() {
  const sig = siguientesNuevas(25);
  const act = temasActuales();
  const nom = act.map((t) => t.codigo).join(', ');
  const okOfi = preguntasCubiertas(ofiQs(true));
  const okWeb = preguntasCubiertas(Object.keys(S.cards).flatMap((t) => bank(t)));
  const nq = okOfi.length + okWeb.length;
  const temas = [...new Set(okOfi.concat(okWeb).map((q) => q.tema))]
    .map((id) => S.temas.find((t) => t.id === id))
    .filter(Boolean)
    .sort(ordT);
  const fl = flojas(),
    todas = todasActuales();
  // Si aún quedan tarjetas sin ver del tema de ahora: adelantar. Si ya están todas: repasar.
  const primero = sig.length
    ? `<button class="mode" data-act="exadel"><b>➕ Adelantar ${sig.length} tarjetas</b><span>Las siguientes del tema ${esc(nom)}. El plan se recoloca solo.</span></button>`
    : `<button class="mode" data-act="exflojas"${fl.length ? '' : ' disabled'}><b>🔁 Repasa las que no te sabes (${fl.length})</b><span>${fl.length ? `Las que fallaste, dudaste o están poco asentadas del tema ${esc(nom)}.` : `¡Te sabes todo el tema ${esc(nom)}!`}</span></button>
  <button class="mode" data-act="extodas"${todas.length ? '' : ' disabled'}><b>🔄 Vuelve a comprobarlas todas (${todas.length})</b><span>Pasa otra vez todas las tarjetas del tema ${esc(nom)}, con su test.</span></button>`;
  return `<div class="modes extras">
  ${primero}
  <button class="mode" data-act="exsabes"${nq >= 5 ? '' : ' disabled'}><b>📝 Test de lo que ya sabes</b><span>${nq >= 5 ? `${Math.min(15, nq)} preguntas (oficiales y de la web) que se contestan con las tarjetas que ya has estudiado${temas.length ? ` · ${esc(temas.map((t) => t.codigo).join(', '))}` : ''}.` : 'Cuando estudies más tarjetas, aquí saldrán preguntas sobre ellas.'}</span></button>
  <button class="mode" data-act="exexpres"${nq >= 10 ? '' : ' disabled'}><b>⏱️ Examen exprés de lo que llevas</b><span>${nq >= 10 ? `${Math.min(20, nq)} preguntas (primero las oficiales) a 1,2 minutos cada una, como el real. Corrige al final.` : `Hacen falta al menos 10 preguntas de lo que has estudiado (ahora hay ${nq}).`}</span></button></div>`;
}
function startCola(cola) {
  if (!cola.length) return;
  ui.rit = {
    cola: shuffle(cola),
    i: 0,
    paso: 'q',
    ok: 0,
    n: 0,
    reint: {},
    hc: 0,
    ini: cola.length,
    extra: 1,
  };
  ui.ttab = 'ritmo';
  location.hash = 'tarjetas';
  render();
}
function startAdelantar() {
  const cola = siguientesNuevas(25);
  if (!cola.length) return;
  ui.rit = { cola, i: 0, paso: 'q', ok: 0, n: 0, reint: {}, hc: 0, ini: cola.length, extra: 1 };
  location.hash = 'tarjetas';
  ui.ttab = 'ritmo';
  render();
}
function startSabes() {
  const ofi = shuffle(preguntasCubiertas(ofiQs(true)));
  const web = shuffle(preguntasCubiertas(Object.keys(S.cards).flatMap((t) => bank(t))));
  const qs = ofi.slice(0, 10).concat(web).slice(0, 15);
  if (!qs.length) return;
  startExam({
    kind: 'gen',
    titulo: 'Test de lo que ya sabes',
    qs: shuffle(qs),
    modo: 'momento',
    tiempo: 'libre',
    pistas: 'no',
  });
}
function startExpres() {
  const qs = shuffle(
    shuffle(preguntasCubiertas(ofiQs(true)))
      .concat(shuffle(preguntasCubiertas(Object.keys(S.cards).flatMap((t) => bank(t)))))
      .slice(0, 20),
  );
  if (!qs.length) return;
  startExam({
    kind: 'gen',
    titulo: 'Examen exprés de lo que llevas',
    qs,
    modo: 'final',
    tiempo: 'oficial',
    pistas: 'no',
  });
}
