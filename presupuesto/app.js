/* Presupuesto: todo vive en este navegador (localStorage). Nada se envía a ningún servidor.
 * Modelo: varios presupuestos → cada uno con varios meses → cada mes con ingresos, conceptos (variable + fijo), cuentas y porcentajes. */
(function () {
  'use strict';
  var KEY = 'presupuesto_demo_v2';
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var CATS = { P: 'Primario', R: 'Prescindible', A: 'Ahorro' };
  var CAT_ORDER = ['P', 'R', 'A'];
  var uid = function () { return Math.random().toString(36).slice(2, 9); };
  var $app = document.getElementById('app'), $dlg = document.getElementById('dlg'), $toast = document.getElementById('toast');
  var PRIV = location.hash !== '#prueba', API = '/.netlify/functions/presupuesto', TK = 'presupuesto_tk', REV = 0, bloqueado = false;
  var D, undo = [], redo = [], ordenMonto = false, dragId = null, saveT = null;

  // ---------- Plantillas ----------
  var RUBROS = [['CAR Y LOI', 'P', 10000, 40000], ['FUNERARIA', 'P', 0, 20000], ['CELULAR', 'P', 0, 12000], ['comidas fuera', 'R', 10000, 30000], ['Casa', 'P', 15000, 170000], ['fiestas y compromisos', 'R', 10000, 40000], ['MEDICINAS', 'P', 0, 20000], ['Adisa', 'P', 0, 5000], ['BPopular', 'P', 0, 40000], ['PASES', 'P', 5000, 25000], ['NETFLIX', 'R', 0, 10000]];
  var CUENTAS = [['coopemep', 6000], ['Monedas 100', 30000], ['cuenta 1', 21000], ['Cuenta 2', 220000], ['Efectivo c $', 18000], ['APORTE M Y D', 100000]];
  function mesVacio(conRubros, conMontos) {
    return {
      ingresos: conRubros ? [{ id: uid(), nombre: 'PENSION', monto: conMontos ? 500000 : 0 }, { id: uid(), nombre: 'OTROS', monto: 0 }] : [{ id: uid(), nombre: 'Ingreso 1', monto: 0 }],
      conceptos: conRubros ? RUBROS.map(function (r) { return { id: uid(), nombre: r[0], cat: r[1], variable: conMontos ? r[2] : 0, fijo: conMontos ? r[3] : 0, ok: false }; }) : [],
      cuentas: conRubros ? CUENTAS.map(function (n) { return { id: uid(), nombre: n[0], monto: conMontos ? n[1] : 0 }; }) : [],
      egManual: null, pct: { P: 50, R: 30, A: 20 }
    };
  }
  function keyDe(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function datosIniciales() {
    var k = keyDe(new Date()), a = uid(), b = uid(), m1 = {}, m2 = {};
    m1[k] = mesVacio(true, !PRIV); m2[k] = mesVacio(false);
    return { v: 1, moneda: '₡', activo: a, orden: [a, b], p: (function () { var o = {}; o[a] = { nombre: 'Presupuesto', meses: m1, mes: k }; o[b] = { nombre: 'Presupuesto 2', meses: m2, mes: k }; return o; })() };
  }
  function cargar() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1 && s.p && s.orden && s.orden.length) return s; } catch (e) {}
    return datosIniciales();
  }
  function guardarYa() {
    if (PRIV) { if (bloqueado) return; fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem(TK) }, body: JSON.stringify({ accion: 'guardar', data: D, rev: REV }) }).then(function (r) { return r.json().then(function (j) { return [r.status, j]; }); }).then(function (x) {
      if (x[0] === 200) { REV = x[1].rev; } else if (x[0] === 409) { bloqueado = true; aviso(x[1].error); } else if (x[0] === 401) { bloqueado = true; aviso('Tu sesión venció. Recarga la página y entra con Google.'); } else aviso('No se pudo guardar en el servidor. Revisa tu conexión.');
    }).catch(function () { aviso('No se pudo guardar en el servidor. Revisa tu conexión.'); }); return; }
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { aviso('No se pudo guardar en este navegador. Descarga un respaldo.'); } }
  function guardar() { clearTimeout(saveT); saveT = setTimeout(guardarYa, 250); }

  // ---------- Utilidades ----------
  var P = function () { return D.p[D.activo]; };
  var M = function () { var b = P(); return b.meses[b.mes]; };
  var sum = function (a) { return a.reduce(function (s, x) { return s + (Number(x) || 0); }, 0); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function grupos(n) { return Math.abs(Math.round(n)).toLocaleString('es-CR').replace(/\s| /g, '.'); }
  function plata(n) { n = Math.round(n || 0); return (n < 0 ? '-' : '') + D.moneda + grupos(n); }
  function nombreMes(k) { var p = k.split('-'); return MESES[Number(p[1]) - 1] + ' ' + p[0]; }
  function mesesOrdenados() { return Object.keys(P().meses).sort(); }
  function clonar(o) { return JSON.parse(JSON.stringify(o)); }
  function aviso(txt, accion, fn) {
    $toast.innerHTML = '<span>' + esc(txt) + '</span>' + (accion ? '<button id="tact">' + esc(accion) + '</button>' : ''); $toast.hidden = false;
    if (accion) document.getElementById('tact').onclick = function () { fn(); $toast.hidden = true; };
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { $toast.hidden = true; }, accion ? 7000 : 3500);
  }
  // Acepta «12000», «12.000», «12k», «1,5m», «5000+3000», «(2500*4)»… sin usar eval.
  function leerMonto(txt) {
    var s = String(txt).toLowerCase().replace(/[₡$€\s]/g, '');
    if (s === '') return 0;
    s = s.replace(/(\d)[.,](?=\d{3}(\D|$))/g, '$1').replace(',', '.');
    var i = 0;
    function num() { var m = /^(\d+\.?\d*|\.\d+)([km])?/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; var v = parseFloat(m[1]); if (m[2] === 'k') v *= 1e3; if (m[2] === 'm') v *= 1e6; return v; }
    function fac() { if (s[i] === '-') { i++; return -fac(); } if (s[i] === '+') { i++; return fac(); } if (s[i] === '(') { i++; var v = ex(); if (s[i] !== ')') throw 0; i++; return v; } return num(); }
    function te() { var v = fac(); while (s[i] === '*' || s[i] === '/' || s[i] === 'x') { var o = s[i++], r = fac(); v = o === '/' ? v / r : v * r; } return v; }
    function ex() { var v = te(); while (s[i] === '+' || s[i] === '-') { var o = s[i++], r = te(); v = o === '+' ? v + r : v - r; } return v; }
    try { var v = ex(); if (i !== s.length || !isFinite(v)) return null; return Math.round(v); } catch (e) { return null; }
  }
  function calc(m) {
    var ing = sum(m.ingresos.map(function (x) { return x.monto; })), fijos = sum(m.conceptos.map(function (c) { return c.fijo; })), vars = sum(m.conceptos.map(function (c) { return c.variable; }));
    var cuentas = sum(m.cuentas.map(function (x) { return x.monto; })), eg = m.egManual == null ? vars : m.egManual;
    var cat = { P: 0, R: 0, A: 0 }, pagado = 0;
    m.conceptos.forEach(function (c) { var t = (c.fijo || 0) + (c.variable || 0); cat[c.cat] = (cat[c.cat] || 0) + t; if (c.ok) pagado += t; });
    return { ing: ing, fijos: fijos, vars: vars, gastos: fijos + vars, saldoMensual: ing - fijos, despues: ing - fijos - vars, cuentas: cuentas, eg: eg, saldoCuentas: cuentas - eg, cat: cat, pagado: pagado };
  }

  // ---------- Cambios con deshacer ----------
  function snap() { undo.push(JSON.stringify(D)); if (undo.length > 80) undo.shift(); redo = []; }
  function mut(fn, rehacer) { snap(); fn(); guardar(); if (rehacer === false) refrescar(); else pintar(); }
  function deshacer() { if (!undo.length) return; redo.push(JSON.stringify(D)); D = JSON.parse(undo.pop()); guardar(); pintar(); }
  function rehacerCambio() { if (!redo.length) return; undo.push(JSON.stringify(D)); D = JSON.parse(redo.pop()); guardar(); pintar(); }

  // ---------- Pintar ----------
  function filaMini(x, lista) {
    return '<div class="row" data-lista="' + lista + '" data-id="' + x.id + '"><input class="nm" data-f="nombre" value="' + esc(x.nombre) + '" aria-label="Nombre"><input class="num' + (x.monto ? '' : ' zero') + '" data-f="monto" value="' + grupos(x.monto || 0) + '" inputmode="decimal" aria-label="Monto"><button class="x" data-act="del" title="Quitar" aria-label="Quitar">✕</button></div>';
  }
  function filaConcepto(c) {
    var t = (c.fijo || 0) + (c.variable || 0);
    return '<tr data-id="' + c.id + '" class="' + (c.ok ? 'done' : '') + '" draggable="false"><td><span class="drag" data-act="drag" title="Arrastra para ordenar">⠿</span></td>' +
      '<td><input type="checkbox" data-f="ok"' + (c.ok ? ' checked' : '') + ' title="Marcar como pagado" aria-label="Pagado"></td>' +
      '<td class="nmc"><input class="nm" data-f="nombre" value="' + esc(c.nombre) + '" style="width:100%;border:1px solid transparent;border-radius:7px;padding:6px 8px;background:transparent" aria-label="Concepto"></td>' +
      '<td><button class="cat ' + c.cat + '" data-act="cat" title="Cambiar categoría">' + CATS[c.cat] + '</button></td>' +
      '<td class="n"><input class="num' + (c.variable ? '' : ' zero') + '" data-f="variable" value="' + grupos(c.variable || 0) + '" inputmode="decimal" aria-label="Variable"></td>' +
      '<td class="n"><input class="num' + (c.fijo ? '' : ' zero') + '" data-f="fijo" value="' + grupos(c.fijo || 0) + '" inputmode="decimal" aria-label="Fijo"></td>' +
      '<td class="n t" data-k="rt:' + c.id + '">' + plata(t) + '</td><td><button class="x" data-act="del" title="Quitar concepto" aria-label="Quitar">✕</button></td></tr>';
  }
  function pintar() {
    var b = P(), m = M(), meses = mesesOrdenados(), i = meses.indexOf(b.mes);
    var tabs = D.orden.map(function (id) { return '<button class="tab' + (id === D.activo ? ' on' : '') + '" data-act="bud" data-id="' + id + '">' + esc(D.p[id].nombre) + '</button>'; }).join('');
    var lista = m.conceptos.slice(); if (ordenMonto) lista.sort(function (a, c) { return ((c.fijo || 0) + (c.variable || 0)) - ((a.fijo || 0) + (a.variable || 0)); });
    $app.innerHTML =
      '<div class="top"><span class="logo">Presupuesto</span><div class="tabs">' + tabs + '<button class="tab add" data-act="nbud">+ Nuevo</button></div><span class="sp"></span>' +
      '<button class="tbtn" data-act="undo" title="Ctrl+Z">Deshacer</button><button class="tbtn" data-act="csv">Exportar mes (CSV)</button><button class="tbtn" data-act="exp">Respaldo</button><button class="tbtn" data-act="imp" title="Respaldo (.json) o Excel (.xlsx) con el formato del presupuesto">Importar</button><button class="tbtn" data-act="print">Imprimir</button>' + (PRIV ? '<button class="tbtn" data-act="salir">Salir</button>' : '<button class="tbtn" data-act="entrar">Entrar a mi cuenta</button>') + '</div>' +
      '<div class="wrap"><div class="mesbar"><button class="nav" data-act="prev" ' + (i <= 0 ? 'disabled' : '') + ' aria-label="Mes anterior">‹</button><h1 class="serif">' + nombreMes(b.mes) + '</h1><button class="nav" data-act="next" ' + (i >= meses.length - 1 ? 'disabled' : '') + ' aria-label="Mes siguiente">›</button>' +
      '<select class="sel" data-act="mes" aria-label="Ir al mes">' + meses.slice().reverse().map(function (k) { return '<option value="' + k + '"' + (k === b.mes ? ' selected' : '') + '>' + nombreMes(k) + '</option>'; }).join('') + '</select>' +
      '<button class="btn" data-act="nmes">+ Nuevo mes</button><span class="sp"></span><button class="btn ghost sm" data-act="ren">Renombrar presupuesto</button><button class="btn ghost sm" data-act="delmes">Eliminar este mes</button></div>' +
      '<div class="kpis" id="kpis"></div>' +
      '<div class="grid"><div class="left">' +
        '<div class="card"><h2>Ingresos fijos</h2><div id="ing">' + m.ingresos.map(function (x) { return filaMini(x, 'ingresos'); }).join('') + '</div><button class="addrow" data-act="add" data-lista="ingresos">+ Agregar ingreso</button>' +
        '<div class="tot"><span>Egresos fijos</span><span class="neg" data-k="egfijos"></span></div><div class="tot" style="border-top:0;margin-top:2px;padding-top:2px"><span>SALDO MENSUAL</span><span class="big" data-k="saldoMensual"></span></div><div class="hint" style="margin-top:6px">Ingresos menos los gastos fijos de la tabla.</div></div>' +
        '<div class="card"><h2>Dinero disponible <small>cuentas y efectivo</small></h2><div id="cta">' + m.cuentas.map(function (x) { return filaMini(x, 'cuentas'); }).join('') + '</div><button class="addrow" data-act="add" data-lista="cuentas">+ Agregar cuenta</button>' +
        '<div class="tot"><span>Total disponible</span><span data-k="cuentas"></span></div>' +
        '<div class="row" style="margin-top:6px"><span style="flex:1">Gastos variables por pagar</span><input class="num" data-f="egManual" id="egm" inputmode="decimal" aria-label="Egresos"></div><div class="hint" id="egh"></div>' +
        '<div class="tot" style="border-top:0;margin-top:2px;padding-top:2px"><span>Saldo</span><span class="big" data-k="saldoCuentas"></span></div></div>' +
      '</div><div class="mid"><div class="card"><h2>Gastos del mes <small>Variable: lo que se va gastando · Fijo: lo que se paga todos los meses</small></h2>' +
        (m.conceptos.length ? '<table><thead><tr><th></th><th></th><th class="l">Concepto</th><th class="l">Categoría</th><th>Variable</th><th>Fijo</th><th><button data-act="orden" title="Ordenar por monto">' + (ordenMonto ? 'Total ▾' : 'Total') + '</button></th><th></th></tr></thead><tbody id="tb">' + lista.map(filaConcepto).join('') + '</tbody>' +
        '<tfoot><tr class="sumrow"><td colspan="4" class="lbl">SALDO PARCIAL</td><td class="n" data-k="vars"></td><td class="n" data-k="fijos"></td><td class="n t" data-k="gastos"></td><td></td></tr>' +
        '<tr class="sumrow"><td colspan="4" class="lbl">SALDO TOTAL <span class="hint">(variable + fijo)</span></td><td colspan="2"></td><td class="n t" data-k="gastos2"></td><td></td></tr></tfoot></table>' : '<div class="empty">Agrega tu primer concepto de gasto.</div>') +
        '<button class="addrow" data-act="add" data-lista="conceptos">+ Agregar concepto</button></div>' +
        '<div class="card"><h2>A dónde se va el dinero <small>de mayor a menor</small></h2><div class="bars" id="dest"></div></div></div>' +
      '<div class="right"><div class="card"><h2>Regla 50 / 30 / 20 <small>porcentajes recomendados</small></h2>' +
        '<div class="pct">' + CAT_ORDER.map(function (k) { return '<label>' + (k === 'P' ? 'Gastos primarios' : k === 'R' ? 'Prescindibles' : 'Ahorro') + '<input data-f="pct" data-k2="' + k + '" value="' + m.pct[k] + '%" inputmode="numeric"></label>'; }).join('') + '</div><div id="pctwarn"></div>' +
        '<div class="lg">Recomendado</div><div class="stack" id="stRec"></div><div class="lg">Tu mes (sobre tus ingresos)</div><div class="stack" id="stReal"></div><div class="cmp" id="cmp"></div><div class="note">Cada concepto tiene una categoría (toca la etiqueta para cambiarla). Lo que te sobra del mes cuenta como ahorro.</div></div>' +
        '<div class="card"><h2>Mes a mes <small>' + esc(b.nombre) + '</small></h2><div id="evo"></div></div>' +
      '</div></div></div>';
    refrescar();
  }
  // Solo recalcula cifras y gráficos; no toca los campos donde se está escribiendo.
  function refrescar() {
    var m = M(), t = calc(m), q = function (k) { return document.querySelector('[data-k="' + k + '"]'); };
    function set(k, v, signo) { var e = q(k); if (!e) return; e.textContent = plata(v); if (signo) e.className = (e.className.replace(/\b(neg|pos)\b/g, '') + (v < 0 ? ' neg' : ' pos')).trim(); }
    set('egfijos', -t.fijos); set('saldoMensual', t.saldoMensual, true); set('cuentas', t.cuentas); set('saldoCuentas', t.saldoCuentas, true);
    set('vars', t.vars); set('fijos', t.fijos); set('gastos', t.gastos); set('gastos2', t.gastos);
    m.conceptos.forEach(function (c) { var e = q('rt:' + c.id); if (e) e.textContent = plata((c.fijo || 0) + (c.variable || 0)); });
    var egm = document.getElementById('egm'); if (egm && document.activeElement !== egm) egm.value = m.egManual == null ? grupos(t.vars) : grupos(m.egManual);
    var egh = document.getElementById('egh'); if (egh) egh.innerHTML = m.egManual == null ? 'Automático: suma de los gastos variables. Escribe otro monto para cambiarlo.' : 'Monto manual. <a href="#" data-act="egauto">Volver a automático</a>';
    var pp = t.gastos ? Math.round(t.pagado / t.gastos * 100) : 0;
    document.getElementById('kpis').innerHTML =
      '<div class="kpi main"><div class="l">Saldo mensual (ingresos − gastos fijos)</div><div class="v ' + (t.saldoMensual < 0 ? 'neg' : 'pos') + '">' + plata(t.saldoMensual) + '</div><div class="sub">Después de gastos variables: <b class="' + (t.despues < 0 ? 'neg' : 'pos') + '">' + plata(t.despues) + '</b></div></div>' +
      '<div class="kpi"><div class="l">Ingresos</div><div class="v">' + plata(t.ing) + '</div></div><div class="kpi"><div class="l">Gastos fijos</div><div class="v">' + plata(t.fijos) + '</div></div><div class="kpi"><div class="l">Gastos variables</div><div class="v">' + plata(t.vars) + '</div></div>' +
      '<div class="kpi"><div class="l">Pagado</div><div class="v">' + pp + '%</div><div class="prog"><i style="width:' + pp + '%"></i></div><div class="hint" style="margin-top:5px">' + plata(t.pagado) + ' de ' + plata(t.gastos) + '</div></div>';
    // regla 50/30/20
    var pc = m.pct, tp = (pc.P || 0) + (pc.R || 0) + (pc.A || 0), base = t.ing;
    document.getElementById('pctwarn').innerHTML = tp === 100 ? '' : '<div class="warn" style="margin:-4px 0 8px;font-size:.82rem">Los tres porcentajes suman ' + tp + '%, deberían sumar 100%.</div>';
    var real = { P: t.cat.P, R: t.cat.R, A: t.cat.A + Math.max(0, t.ing - t.gastos) };
    var rp = function (k) { return base > 0 ? real[k] / base * 100 : 0; }, over = t.gastos > t.ing && t.ing > 0;
    document.getElementById('stRec').innerHTML = CAT_ORDER.map(function (k) { return '<i class="' + k + '" style="width:' + (pc[k] || 0) + '%" title="' + CATS[k] + ' ' + pc[k] + '%"></i>'; }).join('');
    var rsum = rp('P') + rp('R') + rp('A'), esc100 = rsum > 100 ? 100 / rsum : 1;
    document.getElementById('stReal').innerHTML = CAT_ORDER.map(function (k) { return '<i class="' + k + '" style="width:' + (rp(k) * esc100).toFixed(1) + '%" title="' + CATS[k] + ' ' + rp(k).toFixed(0) + '%"></i>'; }).join('');
    document.getElementById('cmp').innerHTML = '<span class="h"></span><span class="h">Recomendado</span><span class="h">Tu mes</span>' + CAT_ORDER.map(function (k) {
      var rec = base * (pc[k] || 0) / 100, dif = k === 'A' ? real[k] - rec : rec - real[k], bien = dif >= 0;
      return '<span><b class="dot" style="background:var(--' + k + ')"></b>' + (k === 'P' ? 'Primarios' : k === 'R' ? 'Prescindibles' : 'Ahorro') + '</span><span class="r">' + plata(rec) + ' <span class="hint">(' + (pc[k] || 0) + '%)</span></span><span class="r ' + (bien ? 'pos' : 'neg') + '"><b>' + plata(real[k]) + '</b> <span class="hint">(' + rp(k).toFixed(0) + '%)</span></span>';
    }).join('') + (over ? '<span class="warn" style="grid-column:1/-1;margin-top:6px">Tus gastos superan tus ingresos por ' + plata(t.gastos - t.ing) + '.</span>' : '');
    // a dónde se va
    var arr = m.conceptos.map(function (c) { return { n: c.nombre, v: (c.fijo || 0) + (c.variable || 0), cat: c.cat }; }).filter(function (x) { return x.v > 0; }).sort(function (a, c) { return c.v - a.v; }), mx = arr.length ? arr[0].v : 1;
    document.getElementById('dest').innerHTML = arr.length ? arr.map(function (x) { return '<div class="b"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + esc(x.n) + '">' + esc(x.n) + '</span><span class="t"><i style="width:' + (x.v / mx * 100) + '%;background:var(--' + x.cat + ')"></i></span><span>' + plata(x.v) + '</span></div>'; }).join('') : '<div class="empty">Aún no hay montos.</div>';
    // evolución
    var ks = mesesOrdenados().slice(-8), datos = ks.map(function (k) { var c = calc(P().meses[k]); return { k: k, ing: c.ing, g: c.gastos, s: c.ing - c.gastos }; }), top = Math.max(1, Math.max.apply(null, datos.map(function (d) { return Math.max(d.ing, d.g); })));
    document.getElementById('evo').innerHTML = datos.length < 2 ? '<div class="empty">Cuando tengas más de un mes, aquí verás cómo van tus ingresos, gastos y saldo.</div>' :
      '<div style="display:flex;gap:10px;align-items:flex-end;height:120px">' + datos.map(function (d) { return '<div style="flex:1;display:flex;gap:3px;align-items:flex-end;height:100%"><i title="Ingresos ' + plata(d.ing) + '" style="flex:1;background:var(--line);height:' + Math.max(2, d.ing / top * 100) + '%;border-radius:4px 4px 0 0"></i><i title="Gastos ' + plata(d.g) + '" style="flex:1;background:var(--brand);height:' + Math.max(2, d.g / top * 100) + '%;border-radius:4px 4px 0 0"></i></div>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:10px;margin-top:6px">' + datos.map(function (d) { return '<div style="flex:1;text-align:center;font-size:.74rem;font-weight:700">' + MESES[Number(d.k.split('-')[1]) - 1].slice(0, 3) + '<div class="' + (d.s < 0 ? 'neg' : 'pos') + '" style="font-weight:600">' + (d.s < 0 ? '-' : '') + grupos(Math.abs(d.s) / 1000) + 'k</div></div>'; }).join('') + '</div><div class="hint" style="margin-top:8px"><b style="color:#9aa8b2">■</b> Ingresos &nbsp; <b style="color:var(--brand)">■</b> Gastos &nbsp; Abajo: saldo del mes</div>';
  }

  // ---------- Eventos ----------
  function buscarLista(l) { var m = M(); return m[l]; }
  function buscar(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; return null; }
  $app.addEventListener('change', function (e) {
    var el = e.target, f = el.dataset.f, act = el.dataset.act; if (act === 'mes') { mut(function () { P().mes = el.value; }); return; }
    if (!f) return; var m = M(), fila = el.closest('[data-id]');
    if (f === 'pct') { var k = el.dataset.k2, v = leerMonto(el.value); if (v == null || v < 0 || v > 100) { el.value = m.pct[k] + '%'; return; } mut(function () { m.pct[k] = v; }, false); el.value = v + '%'; return; }
    if (f === 'egManual') { var txt = el.value.trim(); if (txt === '') { mut(function () { m.egManual = null; }, false); return; } var vv = leerMonto(txt); if (vv == null) { aviso('No entendí ese monto.'); refrescar(); return; } mut(function () { m.egManual = vv; }, false); el.value = grupos(vv); refrescar(); return; }
    if (!fila) return; var id = fila.dataset.id, lista = fila.dataset.lista || 'conceptos', item = buscar(m[lista], id); if (!item) return;
    if (f === 'ok') { mut(function () { item.ok = el.checked; }, false); fila.classList.toggle('done', el.checked); return; }
    if (f === 'nombre') { mut(function () { item.nombre = el.value.trim(); }, false); return; }
    var val = leerMonto(el.value); if (val == null) { aviso('No entendí ese monto. Puedes escribir 12000, 12k o 5000+3000.'); el.value = grupos(item[f] || 0); return; }
    mut(function () { item[f] = val; }, false); el.value = grupos(val); el.classList.toggle('zero', !val);
  });
  $app.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.matches('input.num, input.nm')) return;
    e.preventDefault(); e.target.blur();
    var f = e.target.dataset.f, fila = e.target.closest('[data-id]'), sig = fila && fila.nextElementSibling; if (sig) { var n = sig.querySelector('[data-f="' + f + '"]'); if (n) { n.focus(); n.select(); } }
  });
  $app.addEventListener('focusin', function (e) { if (e.target.matches('input.num, input[data-f="pct"]')) setTimeout(function () { e.target.select(); }, 0); });
  $app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return; var act = el.dataset.act, m = M(), b = P(); if (act === 'mes') return;
    if (act === 'bud') { D.activo = el.dataset.id; guardar(); pintar(); }
    else if (act === 'nbud') nuevoPresupuesto();
    else if (act === 'ren') renombrar();
    else if (act === 'undo') deshacer();
    else if (act === 'print') window.print();
    else if (act === 'entrar') { history.replaceState(null, '', location.pathname); location.reload(); }
    else if (act === 'salir') { localStorage.removeItem(TK); location.reload(); }
    else if (act === 'exp') respaldo();
    else if (act === 'imp') document.getElementById('fimp').click();
    else if (act === 'csv') csvMes();
    else if (act === 'prev' || act === 'next') { var ks = mesesOrdenados(), i = ks.indexOf(b.mes) + (act === 'next' ? 1 : -1); if (ks[i]) { b.mes = ks[i]; guardar(); pintar(); } }
    else if (act === 'nmes') nuevoMes();
    else if (act === 'delmes') eliminarMes();
    else if (act === 'orden') { ordenMonto = !ordenMonto; pintar(); }
    else if (act === 'egauto') { e.preventDefault(); mut(function () { m.egManual = null; }, false); refrescar(); }
    else if (act === 'add') {
      var l = el.dataset.lista, id = uid();
      mut(function () { m[l].push(l === 'conceptos' ? { id: id, nombre: '', cat: 'P', variable: 0, fijo: 0, ok: false } : { id: id, nombre: '', monto: 0 }); });
      var nu = document.querySelector('[data-id="' + id + '"] input.nm'); if (nu) nu.focus();
    } else if (act === 'del') {
      var fila = el.closest('[data-id]'), lista = fila.dataset.lista || 'conceptos', idx = m[lista].findIndex(function (x) { return x.id === fila.dataset.id; }); if (idx < 0) return;
      var nom = m[lista][idx].nombre || 'Fila'; mut(function () { m[lista].splice(idx, 1); });
      aviso('«' + nom + '» quitado.', 'Deshacer', deshacer);
    } else if (act === 'cat') {
      var f2 = el.closest('[data-id]'), it = buscar(m.conceptos, f2.dataset.id); mut(function () { it.cat = CAT_ORDER[(CAT_ORDER.indexOf(it.cat) + 1) % 3]; }, false);
      el.className = 'cat ' + it.cat; el.textContent = CATS[it.cat]; refrescar();
    }
  });
  // arrastrar para ordenar (solo desde el asa)
  $app.addEventListener('mousedown', function (e) { var h = e.target.closest('.drag'); if (h && !ordenMonto) h.closest('tr').draggable = true; });
  $app.addEventListener('dragstart', function (e) { var tr = e.target.closest && e.target.closest('tr[data-id]'); if (!tr) return; dragId = tr.dataset.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (x) {} });
  $app.addEventListener('dragover', function (e) { var tr = e.target.closest && e.target.closest('tr[data-id]'); if (!tr || !dragId) return; e.preventDefault(); Array.prototype.forEach.call(document.querySelectorAll('tr.over'), function (x) { x.classList.remove('over'); }); tr.classList.add('over'); });
  $app.addEventListener('drop', function (e) {
    var tr = e.target.closest && e.target.closest('tr[data-id]'); if (!tr || !dragId) return; e.preventDefault(); var dst = tr.dataset.id, src = dragId; dragId = null; if (src === dst) return pintar();
    var m = M(); mut(function () { var a = m.conceptos.findIndex(function (x) { return x.id === src; }), c = m.conceptos.splice(a, 1)[0], z = m.conceptos.findIndex(function (x) { return x.id === dst; }); m.conceptos.splice(z, 0, c); });
  });
  $app.addEventListener('dragend', function () { dragId = null; Array.prototype.forEach.call(document.querySelectorAll('tr.over'), function (x) { x.classList.remove('over'); }); });
  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.target.matches('input')) return;
    if (e.key === 'z') { e.preventDefault(); deshacer(); } else if (e.key === 'y') { e.preventDefault(); rehacerCambio(); }
  });

  // ---------- Diálogos ----------
  function dialogo(html, ok) {
    $dlg.innerHTML = html + '<div class="acts"><button class="btn ghost" value="cancel" id="dcancel">Cancelar</button><button class="btn" id="dok">Aceptar</button></div>';
    $dlg.showModal(); document.getElementById('dcancel').onclick = function () { $dlg.close(); };
    document.getElementById('dok').onclick = function () { if (ok() !== false) $dlg.close(); };
    var inp = $dlg.querySelector('input[type=text]'); if (inp) { inp.focus(); inp.select(); }
  }
  function nuevoMes() {
    var b = P(), ks = mesesOrdenados(), ult = ks[ks.length - 1], p = ult.split('-'), d = new Date(Number(p[0]), Number(p[1]), 1), k = keyDe(d);
    dialogo('<h3>Nuevo mes</h3><label class="f">Mes<select id="nm">' + (function () { var o = ''; for (var i = -1; i < 12; i++) { var dd = new Date(Number(p[0]), Number(p[1]) - 1 + i + 1, 1), kk = keyDe(dd); if (!b.meses[kk]) o += '<option value="' + kk + '"' + (kk === k ? ' selected' : '') + '>' + nombreMes(kk) + '</option>'; } return o; })() + '</select></label>' +
      '<label class="f" style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="nc" checked> Copiar rubros y montos de ' + nombreMes(b.mes) + ' (los pagados se desmarcan)</label>', function () {
      var kk = document.getElementById('nm').value, copiar = document.getElementById('nc').checked;
      mut(function () { var nuevo = copiar ? clonar(M()) : mesVacio(Object.keys(b.meses).length === 0); if (copiar) { nuevo.conceptos.forEach(function (c) { c.ok = false; }); } else { var base = clonar(M()); nuevo.ingresos = base.ingresos.map(function (x) { x.monto = 0; x.id = uid(); return x; }); nuevo.conceptos = base.conceptos.map(function (c) { c.variable = 0; c.fijo = 0; c.ok = false; c.id = uid(); return c; }); nuevo.cuentas = base.cuentas.map(function (x) { x.monto = 0; x.id = uid(); return x; }); } if (copiar) { ['ingresos', 'conceptos', 'cuentas'].forEach(function (l) { nuevo[l].forEach(function (x) { x.id = uid(); }); }); } nuevo.egManual = null; b.meses[kk] = nuevo; b.mes = kk; });
    });
  }
  function eliminarMes() {
    var b = P(), ks = mesesOrdenados(); if (ks.length <= 1) { aviso('Este es el único mes: no se puede eliminar.'); return; }
    dialogo('<h3>Eliminar ' + nombreMes(b.mes) + '</h3><p>Se borran los ingresos, gastos y cuentas de este mes. Puedes deshacerlo justo después.</p>', function () { var k = b.mes; mut(function () { delete b.meses[k]; b.mes = mesesOrdenados().pop(); }); aviso('Mes eliminado.', 'Deshacer', deshacer); });
  }
  function renombrar() { var b = P(); dialogo('<h3>Nombre del presupuesto</h3><label class="f">Nombre<input type="text" id="rn" value="' + esc(b.nombre) + '"></label>' + (D.orden.length > 1 ? '<p><a href="#" id="delb" style="color:var(--neg);font-weight:700">Eliminar este presupuesto</a></p>' : ''), function () { var v = document.getElementById('rn').value.trim(); if (!v) return false; mut(function () { b.nombre = v; }); });
    var db = document.getElementById('delb'); if (db) db.onclick = function (e) { e.preventDefault(); if (confirm('¿Eliminar «' + b.nombre + '» con todos sus meses?')) { var id = D.activo; $dlg.close(); mut(function () { D.orden = D.orden.filter(function (x) { return x !== id; }); delete D.p[id]; D.activo = D.orden[0]; }); aviso('Presupuesto eliminado.', 'Deshacer', deshacer); } }; }
  function nuevoPresupuesto() {
    dialogo('<h3>Nuevo presupuesto</h3><label class="f">Nombre<input type="text" id="np" value="Presupuesto ' + (D.orden.length + 1) + '"></label><label class="f">Empezar con<select id="nt"><option value="blanco">Todo en blanco</option><option value="copia">Los mismos rubros de «' + esc(P().nombre) + '» (sin montos)</option></select></label>', function () {
      var nom = document.getElementById('np').value.trim() || 'Presupuesto', tipo = document.getElementById('nt').value, id = uid(), k = keyDe(new Date()), mm;
      if (tipo === 'copia') { mm = clonar(M()); mm.ingresos.forEach(function (x) { x.id = uid(); x.monto = 0; }); mm.conceptos.forEach(function (c) { c.id = uid(); c.variable = 0; c.fijo = 0; c.ok = false; }); mm.cuentas.forEach(function (x) { x.id = uid(); x.monto = 0; }); mm.egManual = null; } else mm = mesVacio(false);
      mut(function () { var o = {}; o[k] = mm; D.p[id] = { nombre: nom, meses: o, mes: k }; D.orden.push(id); D.activo = id; });
    });
  }

  // ---------- Respaldo, importar, CSV ----------
  function descargar(nombre, tipo, contenido) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function respaldo() { descargar('presupuesto-respaldo-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json', JSON.stringify(D, null, 1)); aviso('Respaldo descargado. Guárdalo en un lugar seguro.'); }
  function csvMes() {
    var m = M(), t = calc(m), q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; }, L = [];
    L.push([q(P().nombre), q(nombreMes(P().mes))].join(','), '', 'INGRESOS FIJOS'); m.ingresos.forEach(function (x) { L.push([q(x.nombre), x.monto].join(',')); });
    L.push([q('Egresos fijos'), -t.fijos].join(','), [q('SALDO MENSUAL'), t.saldoMensual].join(','), '', ['Concepto', 'Categoría', 'Variable', 'Fijo', 'Total', 'Pagado'].map(q).join(','));
    m.conceptos.forEach(function (c) { L.push([q(c.nombre), q(CATS[c.cat]), c.variable, c.fijo, c.variable + c.fijo, c.ok ? 'Sí' : 'No'].join(',')); });
    L.push([q('SALDO PARCIAL'), '', t.vars, t.fijos, t.gastos, ''].join(','), '', 'DINERO DISPONIBLE'); m.cuentas.forEach(function (x) { L.push([q(x.nombre), x.monto].join(',')); });
    L.push([q('Total disponible'), t.cuentas].join(','), [q('Gastos variables por pagar'), -t.eg].join(','), [q('Saldo'), t.saldoCuentas].join(','));
    descargar('presupuesto-' + P().mes + '.csv', 'text/csv;charset=utf-8', '﻿' + L.join('\r\n')); aviso('Listo: se abre directo en Excel.');
  }
  // ---------- Importar Excel (.xlsx con el mismo formato del presupuesto) ----------
  function u16(v, o) { return v[o] | (v[o + 1] << 8); }
  function u32(v, o) { return (v[o] | (v[o + 1] << 8) | (v[o + 2] << 16) | (v[o + 3] << 24)) >>> 0; }
  async function zipLeer(buf) {
    var v = new Uint8Array(buf), e = -1, dec = new TextDecoder(), out = {};
    for (var i = v.length - 22; i >= 0 && i > v.length - 70000; i--) if (u32(v, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('zip');
    var n = u16(v, e + 10), p = u32(v, e + 16);
    for (var k = 0; k < n; k++) {
      var met = u16(v, p + 10), csz = u32(v, p + 20), nl = u16(v, p + 28), xl = u16(v, p + 30), cl = u16(v, p + 32), lo = u32(v, p + 42), nombre = dec.decode(v.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml|workbook\.xml)$/.test(nombre)) continue;
      var ds = lo + 30 + u16(v, lo + 26) + u16(v, lo + 28), datos = v.subarray(ds, ds + csz);
      if (met === 0) out[nombre] = dec.decode(datos);
      else if (met === 8) out[nombre] = await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    return out;
  }
  async function leerHoja(buf) {
    var z = await zipLeer(buf), hoja = z['xl/worksheets/sheet1.xml'] || z[Object.keys(z).filter(function (k) { return /worksheets/.test(k); }).sort()[0]];
    if (!hoja) throw new Error('sin hoja');
    var xml = function (t) { return new DOMParser().parseFromString(t, 'application/xml'); }, comp = [];
    if (z['xl/sharedStrings.xml']) Array.prototype.forEach.call(xml(z['xl/sharedStrings.xml']).getElementsByTagName('si'), function (si) { comp.push(Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent; }).join('')); });
    var cel = {};
    Array.prototype.forEach.call(xml(hoja).getElementsByTagName('c'), function (c) {
      var r = c.getAttribute('r'), t = c.getAttribute('t'), vv = c.getElementsByTagName('v')[0], val = null;
      if (t === 'inlineStr') val = (c.getElementsByTagName('t')[0] || {}).textContent; else if (vv) val = t === 's' ? comp[Number(vv.textContent)] : t === 'str' || t === 'e' ? vv.textContent : Number(vv.textContent);
      if (val !== null && val !== undefined && val !== '') cel[r] = val;
    });
    return cel;
  }
  function interpretarHoja(c) {
    var txt = function (a) { return c[a] == null ? '' : String(c[a]).trim(); }, up = function (a) { return txt(a).toUpperCase(); }, num = function (a) { var v = Number(c[a]); return isFinite(v) ? Math.round(v) : 0; };
    var filas = 0; Object.keys(c).forEach(function (k) { filas = Math.max(filas, Number(k.replace(/\D/g, ''))); }); filas = Math.max(filas, 30);
    var fe = 0, fs = 0, fp = 0, fh = 0, gi = 0, ge = 0, gp = 0;
    for (var r = 1; r <= filas + 5; r++) {
      var a = up('A' + r), g = up('G' + r);
      if (a === 'EGRESOS' && !fe) fe = r; if (a === 'SALDO MENSUAL' && !fs) fs = r; if (a === 'SALDO PARCIAL' && !fp) fp = r;
      if (up('B' + r) === 'INGRESOS FIJOS') fh = r;
      if (g === 'INGRESOS' && !gi) gi = r; if (g === 'EGRESOS' && !ge) ge = r; if (g === 'GASTOSPRIMARIOS' && !gp) gp = r;
    }
    var falta = []; if (!fe) falta.push('«EGRESOS» en la columna A'); if (!fs) falta.push('«SALDO MENSUAL» en la columna A'); if (!fp) falta.push('«SALDO PARCIAL» en la columna A'); if (!gi) falta.push('«Ingresos» en la columna G');
    if (falta.length) throw new Error('No encontré ' + falta.join(', ') + '.');
    var ing = [], con = [], cue = [], r2;
    for (r2 = (fh || 3) + 1; r2 < fe; r2++) if (txt('A' + r2)) ing.push({ id: uid(), nombre: txt('A' + r2), monto: num('B' + r2) });
    for (r2 = fs + 1; r2 < fp; r2++) if (txt('A' + r2)) con.push({ id: uid(), nombre: txt('A' + r2), cat: 'P', variable: num('D' + r2), fijo: num('E' + r2), ok: false });
    for (r2 = (fh || 3); r2 < gi; r2++) if (txt('G' + r2)) cue.push({ id: uid(), nombre: txt('G' + r2), monto: num('H' + r2) });
    var pct = { P: 50, R: 30, A: 20 };
    if (gp) { var pv = [num0(c['G' + (gp + 1)]), num0(c['H' + (gp + 1)]), num0(c['J' + (gp + 1)])]; if (pv.every(function (x) { return x != null; })) { pv = pv.map(function (x) { return Math.round(x <= 1 ? x * 100 : x); }); if (pv[0] + pv[1] + pv[2] === 100) pct = { P: pv[0], R: pv[1], A: pv[2] }; } }
    var mes = -1, nm = (txt('G1') + ' ' + txt('D2')).toLowerCase(); MESES.forEach(function (x, i) { if (mes < 0 && nm.indexOf(x.toLowerCase()) >= 0) mes = i; });
    return { m: { ingresos: ing, conceptos: con, cuentas: cue, egManual: ge && c['H' + ge] != null ? Math.abs(num('H' + ge)) : null, pct: pct }, mes: mes };
  }
  function num0(v) { v = Number(v); return v === v && v != null && isFinite(v) ? v : null; }
  async function importarExcel(f) {
    try {
      var h = interpretarHoja(await leerHoja(await f.arrayBuffer())), hoy = new Date(), n = h.m;
      if (!n.conceptos.length && !n.ingresos.length) throw new Error('El archivo no tiene conceptos ni ingresos.');
      if (n.egManual != null && n.egManual === calc(n).vars) n.egManual = null;
      dialogo('<h3>Importar «' + esc(f.name) + '»</h3><p>Encontré ' + n.ingresos.length + ' ingresos, ' + n.conceptos.length + ' conceptos y ' + n.cuentas.length + ' cuentas.</p>' +
        '<label class="f">Mes<select id="xm">' + MESES.map(function (x, i) { return '<option value="' + i + '"' + (i === (h.mes >= 0 ? h.mes : hoy.getMonth()) ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' +
        '<label class="f">Año<input type="text" id="xa" value="' + hoy.getFullYear() + '" inputmode="numeric"></label>' +
        '<label class="f">Guardar en<select id="xd"><option value="act">«' + esc(P().nombre) + '» (el que tienes abierto)</option><option value="nuevo">Un presupuesto nuevo</option></select></label>' +
        '<p class="hint">Si ese mes ya existe, se reemplaza (puedes deshacer). Las categorías (Primario / Prescindible / Ahorro) no vienen en el Excel: se toman de los conceptos que ya tengas con el mismo nombre; los demás quedan como Primario.</p>', function () {
        var y = parseInt(document.getElementById('xa').value, 10); if (!(y >= 2000 && y <= 2100)) { aviso('Escribe un año válido, por ejemplo ' + hoy.getFullYear() + '.'); return false; }
        var k = y + '-' + String(Number(document.getElementById('xm').value) + 1).padStart(2, '0'), nuevo = document.getElementById('xd').value === 'nuevo';
        mut(function () {
          var conocidas = {}; if (!nuevo) Object.keys(P().meses).forEach(function (kk) { P().meses[kk].conceptos.forEach(function (c) { conocidas[c.nombre.toLowerCase()] = c.cat; }); });
          n.conceptos.forEach(function (c) { c.cat = conocidas[c.nombre.toLowerCase()] || 'P'; });
          if (nuevo) { var id = uid(), o = {}; o[k] = n; D.p[id] = { nombre: f.name.replace(/\.xlsx$/i, '').slice(0, 40) || 'Importado', meses: o, mes: k }; D.orden.push(id); D.activo = id; }
          else { P().meses[k] = n; P().mes = k; }
        });
        aviso('Excel importado en ' + nombreMes(k) + '.', 'Deshacer', deshacer);
      });
    } catch (x) { aviso('No pude leer ese Excel. ' + (x && x.message && x.message.indexOf('No encontré') === 0 ? x.message + ' Debe tener el mismo formato del presupuesto original.' : 'Debe ser un .xlsx con el mismo formato del presupuesto original.')); }
  }
  document.getElementById('fimp').onchange = function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    if (/\.xlsx$/i.test(f.name)) return importarExcel(f);
    var r = new FileReader(); r.onload = function () {
      try { var o = JSON.parse(r.result); if (!o || o.v !== 1 || !o.p || !o.orden || !o.orden.length || !o.orden.every(function (id) { return o.p[id] && o.p[id].meses && Object.keys(o.p[id].meses).length && o.p[id].meses[o.p[id].mes]; })) throw 0;
        if (!confirm('Esto reemplaza todo lo que hay ahora en este navegador por el respaldo. ¿Seguro?')) return; snap(); D = o; guardarYa(); pintar(); aviso('Respaldo importado.', 'Deshacer', deshacer);
      } catch (x) { aviso('Ese archivo no es un respaldo válido de Presupuesto.'); }
    }; r.readAsText(f);
  };

  window.addEventListener('hashchange', function () { location.reload(); });
  // ---------- Arranque ----------
  function pantalla(html) { $app.innerHTML = '<div class="gate"><div class="gatebox">' + html + '</div></div>'; }
  function entrar(res) {
    if (res.token) localStorage.setItem(TK, res.token); REV = res.rev || 0;
    if (res.data && res.data.v === 1) { D = res.data; pintar(); }
    else { D = datosIniciales(); pintar(); aviso('Aún no hay datos guardados en tu cuenta: empieza a llenar o importa un respaldo.'); guardarYa(); }
  }
  function puertaGoogle(msg) {
    pantalla('<h1 class="serif">Mi presupuesto</h1><p>Entra con tu cuenta de Google.</p>' + (msg ? '<p class="warn">' + esc(msg) + '</p>' : '') + '<div id="gbtn" style="min-height:44px"></div><p style="margin:22px 0 0"><a class="btn ghost" href="#prueba">Ver página de prueba</a></p>');
    fetch(API).then(function (r) { return r.json(); }).then(function (cfg) {
      if (!cfg.clientId) { document.getElementById('gbtn').innerHTML = '<p class="warn">Falta configurar GOOGLE_CLIENT_ID en Netlify.</p>'; return; }
      var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
      sc.onload = function () {
        google.accounts.id.initialize({ client_id: cfg.clientId, callback: function (resp) {
          fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'login', credential: resp.credential }) }).then(function (r) { return r.json().then(function (j) { return [r.status, j]; }); }).then(function (x) {
            if (x[0] === 200) entrar(x[1]); else puertaGoogle(x[0] === 403 ? 'Esa cuenta de Google no tiene acceso a esta página.' : (x[1].error || 'No se pudo entrar.'));
          }).catch(function () { puertaGoogle('No se pudo conectar. Intenta de nuevo.'); });
        } });
        google.accounts.id.renderButton(document.getElementById('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'es' });
      };
      document.head.appendChild(sc);
    }).catch(function () { puertaGoogle('No se pudo conectar. Intenta de nuevo.'); });
  }
  if (!PRIV) { D = cargar(); guardarYa(); pintar(); }
  else {
    pantalla('<p>Cargando…</p>'); var tk = localStorage.getItem(TK);
    if (!tk) puertaGoogle();
    else fetch(API, { headers: { Authorization: 'Bearer ' + tk } }).then(function (r) { return r.json(); }).then(function (j) { if (j.email) entrar(j); else { localStorage.removeItem(TK); puertaGoogle(); } }).catch(function () { puertaGoogle('No se pudo conectar. Intenta de nuevo.'); });
  }
})();
