/**
 * Examen de cierre de un tema: un repaso de todo el tema para darlo por terminado y pasar al siguiente.
 * 30 preguntas de todo el tema (primero tus errores pendientes y las típicas), con penalización.
 * Con un 7 o más, el tema pasa a «Estudiado».
 */
const CIERRE_N = 30,
  CIERRE_MIN = 10,
  CIERRE_NOTA = 7;
const lunesDe = (ref) => {
  const d = new Date(ref);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dkey(d);
};
const cierreRes = (tid) => S.res.filter((r) => r.testId === 'cierre-' + tid);
// Cerrado = examen de cierre aprobado (marcarlo a mano como «Estudiado» no basta)
const cerrado = (tid) => cierreRes(tid).some((r) => nota(r) >= CIERRE_NOTA && r.total >= CIERRE_MIN);
const errTema = (tid) => errList().filter((e) => e.tema === tid);
const puedeCierre = (tid) => bank(tid).length >= CIERRE_MIN;

// Temas que ya deberían estar cerrados: su semana pasó y no están estudiados
function cierresPendientes(ref) {
  const lun = lunesDe(ref || new Date());
  return S.temas
    .filter((t) => t.semana && t.semana < lun && !cerrado(t.id) && puedeCierre(t.id))
    .sort((a, b) => a.semana.localeCompare(b.semana) || ordT(a, b));
}
function tareaCierre(t, atrasado) {
  return {
    k: 'z-' + t.id,
    tipo: 'cierre',
    tema: t.id,
    txt: `🏁 Examen de cierre del tema ${t.codigo}`,
    sub: atrasado
      ? `${CIERRE_N} preguntas de todo el tema · con un ${CIERRE_NOTA} lo cierras y pasas al siguiente`
      : `fin de semana: ${CIERRE_N} preguntas de todo el tema · con un ${CIERRE_NOTA} lo das por cerrado`,
    go: 'cierre',
  };
}
// Añade al plan de hoy (aunque ya estuviera guardado) los cierres que falten
function conCierres(H) {
  if (!H || H.descanso) return H;
  const tareas = (H.tareas || []).filter((x) => x.tipo !== 'cierre' || !cerrado(x.tema));
  const ya = new Set(tareas.filter((x) => x.tipo === 'cierre').map((x) => x.tema));
  const nuevas = cierresPendientes(new Date())
    .filter((t) => !ya.has(t.id))
    .map((t) => tareaCierre(t, true));
  return Object.assign({}, H, { tareas: nuevas.concat(tareas) });
}

// Tarjetas del tema: sabidas (en «Por tema» o con más del 85 % de recuerdo en «A tu ritmo») y sin ver
function cartasTema(tid) {
  const cs = S.cards[tid] || [],
    p = S.piles[tid] || {},
    m = memItems(),
    now = Date.now();
  let sabe = 0,
    sinVer = 0;
  cs.forEach((c) => {
    const it = m[c.id];
    if (!it && !p[c.id]) sinVer++;
    if (p[c.id] === 3 || (it && it.s && memR((now - it.l) / MEM_DIA, it.s) >= 0.85)) sabe++;
  });
  return { sabe, sinVer };
}
// Semáforo: ¿estás lista para el examen de cierre?
function cierreChecks(tid) {
  const t = S.temas.find((x) => x.id === tid) || {};
  const out = [];
  const cs = S.cards[tid] || [];
  if (cs.length) {
    const k = cartasTema(tid),
      p = k.sabe / cs.length;
    out.push({
      n: p >= 0.8 ? 'ok' : p >= 0.5 ? 'med' : 'ko',
      t: 'Tarjetas que recuerdas',
      d: `${k.sabe} de ${cs.length} (${Math.round(p * 100)} %)${k.sinVer ? ` · ${k.sinVer} sin ver` : ''}`,
      h: p >= 0.8 ? 'Bien.' : 'Lo ideal es pasar del 80 % antes del cierre.',
    });
  }
  const ne = errTema(tid).length;
  out.push({
    n: ne === 0 ? 'ok' : ne <= 5 ? 'med' : 'ko',
    t: 'Errores pendientes del tema',
    d: ne ? `${ne} preguntas` : 'ninguno',
    h: ne ? 'Salen hasta que las aciertas 2 veces seguidas.' : 'Bien.',
  });
  const rs = S.res.filter((r) => r.tema === tid && r.total >= 5).slice(-3);
  if (rs.length) {
    const m = rs.reduce((a, r) => a + nota(r), 0) / rs.length;
    out.push({
      n: m >= CIERRE_NOTA ? 'ok' : m >= 5 ? 'med' : 'ko',
      t: 'Nota media de tus últimos tests',
      d: `${n1(m)} en ${rs.length} test${rs.length > 1 ? 's' : ''}`,
      h: m >= CIERRE_NOTA ? 'Bien.' : `Para cerrar hace falta un ${CIERRE_NOTA}.`,
    });
  } else
    out.push({ n: 'med', t: 'Tests del tema', d: 'todavía ninguno', h: 'Haz al menos uno de 10 preguntas antes.' });
  if (t.pags && leeApuntes()) {
    const ini = t.pagIni || 1,
      tot = Math.max(1, t.pags - ini + 1),
      l = Math.min(tot, Math.max(0, ((S.lectura || {})[tid] || ini - 1) - ini + 1));
    out.push({
      n: l >= tot ? 'ok' : l / tot >= 0.7 ? 'med' : 'ko',
      t: 'Apuntes leídos',
      d: `${l} de ${tot} páginas`,
      h: l >= tot ? 'Bien.' : 'Te falta terminar de leerlo.',
    });
  }
  return out;
}
function cierreConsejo(ch) {
  const ko = ch.filter((c) => c.n === 'ko').length,
    med = ch.filter((c) => c.n === 'med').length;
  if (!ko && !med) return '💪 Lo tienes. Haz el examen de cierre.';
  if (!ko) return '🙂 Casi. Puedes intentarlo ya: si no llegas al 7, los fallos irán a «Mis errores» y lo repites otro día.';
  return '📚 Mejor repasa un poco antes (lo que sale en rojo). Aun así, puedes hacer el examen para ver dónde estás.';
}
const SEM = { ok: '🟢', med: '🟡', ko: '🔴' };
function vCierre(tid) {
  const t = S.temas.find((x) => x.id === tid);
  if (!t) return '';
  const ch = cierreChecks(tid),
    rs = cierreRes(tid),
    ne = errTema(tid).length,
    nq = bank(tid).length;
  const sig = S.temas
    .slice()
    .sort(ordT)
    .find((x) => ordT(x, t) > 0);
  return `<div class="card cierre" id="cierre"><h3>🏁 Cerrar el tema ${esc(t.codigo)}<button class="mini ghost" data-act="cierreclose" style="margin-left:auto" aria-label="Cerrar este panel">✕</button></h3>
  <p class="sub">${esc(t.titulo)}</p>
  ${cerrado(tid) ? `<p class="hoyok">✅ <b>Tema cerrado.</b>${sig ? ` Ya puedes centrarte en el ${esc(sig.codigo)}.` : ''} Sus tarjetas seguirán saliendo en «A tu ritmo» para que no se olviden.</p>` : ''}
  <p>Examen de <b>${Math.min(CIERRE_N, nq)} preguntas de todo el tema</b>: primero tus errores pendientes y las típicas de examen, luego el resto. Con penalización (−1/3), como el real. <b>Con un ${CIERRE_NOTA} o más</b> el tema queda cerrado y pasas al siguiente.</p>
  <h4>¿Estás lista?</h4><div class="list">${ch
    .map(
      (c) =>
        `<div class="row"><span aria-hidden="true">${SEM[c.n]}</span><div class="t"><b>${esc(c.t)}: ${esc(c.d)}</b><small>${esc(c.h)}</small></div></div>`,
    )
    .join('')}</div>
  <p class="fine" style="margin-top:10px">${cierreConsejo(ch)}</p>
  <div class="acts" style="margin-top:12px"><button class="btn" data-act="cierrego" data-id="${esc(tid)}"${nq >= CIERRE_MIN ? '' : ' disabled'}>Empezar el examen de cierre</button>${ne ? `<button class="btn ghost" data-act="cierreerr" data-id="${esc(tid)}">Repasar mis errores del tema (${ne})</button>` : ''}<button class="btn ghost" data-act="goCards" data-id="${esc(tid)}">Tarjetas</button>${S.esq[tid] ? `<button class="btn ghost" data-act="esq" data-id="${esc(tid)}">🗺️ Esquema</button>` : ''}</div>
  ${rs.length ? `<h4 style="margin-top:16px">Intentos</h4><div class="list">${rs
    .slice(-5)
    .reverse()
    .map(
      (r) =>
        `<div class="row"><span aria-hidden="true">${nota(r) >= CIERRE_NOTA ? '✅' : '↻'}</span><div class="t"><b>${n1(nota(r))}</b><small>${esc(fmtD(String(r.fecha).slice(0, 10)))} · ${r.aciertos} aciertos, ${r.fallos} fallos, ${r.blanco} en blanco</small></div></div>`,
    )
    .join('')}</div>` : ''}</div>`;
}
function examenCierre(tid) {
  const t = S.temas.find((x) => x.id === tid);
  const all = bank(tid);
  const byId = new Map(all.map((q) => [q.id, q]));
  const elegidas = [],
    usadas = new Set();
  const meter = (q) => {
    if (q && !usadas.has(q.id) && elegidas.length < CIERRE_N) {
      usadas.add(q.id);
      elegidas.push(q);
    }
  };
  // 1) errores pendientes del tema (hasta un tercio), 2) típicas, 3) el resto
  shuffle(errTema(tid))
    .slice(0, Math.ceil(CIERRE_N / 3))
    .forEach((e) => meter(byId.get(e.id) || Object.assign({}, e, { tema: tid })));
  shuffle(all.filter((q) => q.tipico)).slice(0, Math.ceil(CIERRE_N / 2)).forEach(meter);
  shuffle(all).forEach(meter);
  startRun('🏁 Examen de cierre · Tema ' + (t ? t.codigo : tid), tid, shuffle(elegidas), 'cierre-' + tid);
}
// Se llama al terminar cualquier test: si era un cierre aprobado, cierra el tema
function trasCierre(T) {
  const m = /^cierre-(.+)$/.exec(T.t.id || '');
  if (!m || !T.r) return;
  const tid = m[1];
  T.cierre = { tid, ok: nota(T.r) >= CIERRE_NOTA && T.r.total >= CIERRE_MIN };
  if (T.cierre.ok) {
    S.estados = Object.assign({}, S.estados, { [tid]: 'estudiado' });
    const tt = S.temas.find((x) => x.id === tid);
    if (tt) tt.estado = 'estudiado';
    kvSet('estados');
  }
  S.diario = S.diario || {};
  marcarTarea('z-' + tid, T.cierre.ok);
}
function vCierreFin(T) {
  if (!T.cierre) return '';
  const t = S.temas.find((x) => x.id === T.cierre.tid) || {};
  const falta = Math.max(0, CIERRE_NOTA - nota(T.r));
  return T.cierre.ok
    ? `<p class="hoyok">🎉 <b>¡Tema ${esc(t.codigo || '')} cerrado!</b> Lo marco como estudiado y el plan pasa al siguiente. Sus tarjetas seguirán saliendo de vez en cuando en «A tu ritmo».</p>`
    : `<div class="warn"><span>Te ha faltado <b>${n1(falta)}</b> para el ${CIERRE_NOTA}. Los fallos ya están en «Mis errores»: repásalos (y las tarjetas de lo que has fallado) y vuelve a intentarlo otro día. Cada intento sale con preguntas distintas.</span></div>`;
}
