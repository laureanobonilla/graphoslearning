// «Tu ruta para hacer crecer tu negocio» (gemela de ingresos.js, para negocios y empresas; con cobro por PayPal).
//   GET                → { pais, clientId }
//   POST accion «enviar»  → guarda el perfil del negocio y fija el precio
//   POST accion «crear» / «capturar» → cobro con PayPal
//   POST accion «informe» → genera con IA (solo tras el pago) las palancas de crecimiento, fortalezas, frenos, plan y advertencias.
// La proyección numérica y el puntaje de hábitos los calcula el navegador.
const { json, sb, countryOf } = require('./_lib/rot-core');
const { createOrder, captureOrder } = require('./_lib/paypal');
const { generateWithRetries } = require('./_lib/qer-gemini');

const WIN = 10 * 60 * 1000, hits = new Map();
function limited(key, max) { const now = Date.now(), h = (hits.get(key) || []).filter((t) => now - t < WIN); h.push(now); hits.set(key, h); if (hits.size > 800) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > WIN) hits.delete(k); return h.length > max; }
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>{}`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const lista = (a, n, m) => (Array.isArray(a) ? a : []).map((x) => clean(x, m || 80)).filter(Boolean).slice(0, n);
const ipOf = (e) => (e.headers && (e.headers['x-nf-client-connection-ip'] || (e.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
const num = (x) => { x = Number(x); return Number.isFinite(x) ? x : 0; };

const S = (d) => ({ type: 'STRING', description: d });
const SCHEMA = { type: 'OBJECT', properties: {
    resumen: S('3 o 4 frases dirigidas al dueño (tú) que describen su negocio y su mayor oportunidad, usando datos concretos de sus respuestas.'),
    fortalezas: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: S('3 a 6 palabras'), detalle: S('1 o 2 frases que conectan con algo que el dueño dijo') }, required: ['titulo', 'detalle'] } },
    frenos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: S('3 a 6 palabras'), detalle: S('1 o 2 frases'), como_superarlo: S('Una acción concreta y pequeña') }, required: ['titulo', 'detalle', 'como_superarlo'] } },
    rutas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        nombre: S('Nombre claro de la palanca de crecimiento, 3 a 9 palabras'),
        tipo: { type: 'STRING', enum: ['ventas', 'precios', 'clientes', 'eficiencia', 'canal', 'producto', 'alianza', 'finanzas'], description: 'Clase de palanca' },
        por_que_te_calza: S('2 a 3 frases que usan los clientes, productos, números y limitaciones de ESTE negocio'),
        ejemplo: S('Un ejemplo concreto y cotidiano de cómo se ve en la práctica (a quién le ofrecería qué, o qué haría un martes cualquiera)'),
        primer_paso: S('La primera acción que puede hacer ESTA semana, sin gastar o gastando muy poco'),
        semanas_primer_ingreso: { type: 'INTEGER', description: 'Semanas realistas hasta ver el primer resultado en ventas o en ahorro' },
        ingreso_min: { type: 'NUMBER', description: 'Ventas mensuales ADICIONALES (o su equivalente en utilidad ganada o costo ahorrado) cuando ya funciona, en la moneda local indicada, escenario prudente' },
        ingreso_max: { type: 'NUMBER', description: 'Lo mismo, en la moneda local, escenario bueno pero creíble' },
        inversion_inicial: { type: 'NUMBER', description: 'Dinero necesario para empezar, en la moneda local (0 si no hace falta)' },
        horas_semana: { type: 'INTEGER', description: 'Horas por semana del dueño que pide' }
    }, required: ['nombre', 'tipo', 'por_que_te_calza', 'ejemplo', 'primer_paso', 'semanas_primer_ingreso', 'ingreso_min', 'ingreso_max', 'inversion_inicial', 'horas_semana'] } },
    plan: { type: 'OBJECT', properties: {
        semana1: { type: 'ARRAY', items: { type: 'STRING' } }, mes1: { type: 'ARRAY', items: { type: 'STRING' } },
        meses2a3: { type: 'ARRAY', items: { type: 'STRING' } }, meses4a12: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['semana1', 'mes1', 'meses2a3', 'meses4a12'] },
    advertencias: { type: 'ARRAY', items: { type: 'STRING' } }
}, required: ['resumen', 'fortalezas', 'frenos', 'rutas', 'plan', 'advertencias'] };

function perfil(b) {
    const p = b && b.p || {};
    return {
        pais: clean(p.pais, 40), moneda: clean(p.moneda, 40), simbolo: clean(p.simbolo, 6),
        tipo: clean(p.tipo, 260), etapa: clean(p.etapa, 80), equipo: clean(p.equipo, 60), formalidad: clean(p.formalidad, 80), zona: clean(p.zona, 60), experiencia: clean(p.experiencia, 80),
        ventas: Math.max(0, Math.round(num(p.ventas))), meta: Math.max(0, Math.round(num(p.meta))), sueno: Math.max(0, Math.round(num(p.sueno))), plazo: clean(p.plazo, 60), objetivo: clean(p.objetivo, 600),
        margen: clean(p.margen, 80), caja: clean(p.caja, 100), reserva: clean(p.reserva, 80), deuda: clean(p.deuda, 80), hogar: clean(p.hogar, 80),
        clientes: lista(p.clientes, 6), dependencia: clean(p.dependencia, 100), canales: lista(p.canales, 10, 100), recomendacion: clean(p.recomendacion, 80), redes: clean(p.redes, 100),
        horas: clean(p.horas, 80), recursos: lista(p.recursos, 12, 100), riesgo: clean(p.riesgo, 100), queVende: clean(p.queVende, 400), diferencial: clean(p.diferencial, 400), idea: clean(p.idea, 400),
        prefiere: lista(p.prefiere, 6), obstaculos: lista(p.obstaculos, 3, 100), fuertesHabitos: lista(p.fuertesHabitos, 4, 80), debilesHabitos: lista(p.debilesHabitos, 4, 80)
    };
}
const linea = (k, v) => (Array.isArray(v) ? v.length : v) ? `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}` : '';

function prompt(P) {
    const datos = [
        linea('País', P.pais), linea('Moneda para TODAS las cifras', `${P.moneda} (${P.simbolo})`), linea('Tipo de negocio', P.tipo), linea('Etapa', P.etapa), linea('Personas que trabajan en él', P.equipo), linea('Formalización', P.formalidad), linea('Zona', P.zona), linea('Experiencia del dueño en el rubro', P.experiencia),
        linea('Lo que vende o hace y a quién (sus palabras)', P.queVende), linea('Lo que cree que hace mejor que la competencia', P.diferencial), linea('Idea que tiene para crecer', P.idea),
        linea('Ventas mensuales actuales', P.ventas ? `${P.simbolo}${P.ventas}` : 'todavía no vende'), linea('Ganancia que le queda de lo que vende', P.margen), linea('Caja', P.caja), linea('Reserva', P.reserva), linea('Deudas del negocio', P.deuda), linea('Qué tanto depende su hogar del negocio', P.hogar),
        linea('Ventas mensuales con las que estaría tranquilo (su meta realista)', P.meta ? `${P.simbolo}${P.meta}` : ''), linea('Ventas mensuales de su escenario soñado', P.sueno ? `${P.simbolo}${P.sueno}` : ''), linea('Cuánto puede esperar para ver los primeros resultados', P.plazo), linea('Objetivos', P.objetivo),
        linea('Tipos de clientes', P.clientes), linea('Peso de su cliente más grande', P.dependencia), linea('Canales de venta', P.canales), linea('Clientes por recomendación', P.recomendacion), linea('Uso de redes y lo digital', P.redes),
        linea('Horas semanales del dueño en el negocio', P.horas), linea('Recursos con los que cuenta', P.recursos), linea('Disposición a invertir o arriesgar', P.riesgo), linea('Parte del negocio que más disfruta', P.prefiere), linea('Obstáculos que dice tener', P.obstaculos),
        linea('Hábitos de gestión en los que sale mejor', P.fuertesHabitos), linea('Hábitos de gestión más débiles', P.debilesHabitos)
    ].filter(Boolean).join('\n');
    return `Eres un asesor práctico de negocios y pequeñas empresas que escribe en español, tuteando al dueño, con un tono cercano, claro y honesto. Vas a preparar el informe personalizado de UN negocio a partir de lo que su dueño respondió. Puede ser desde una idea sin ventas hasta una empresa con equipo: un comercio, un servicio, un restaurante, un taller, una finca, una empresa de tecnología, etc. Adapta todo a ese negocio.

DATOS DEL NEGOCIO
${datos}

QUÉ DEBES ENTREGAR
- resumen: 3 o 4 frases sobre el negocio y su mayor oportunidad, citando datos suyos.
- fortalezas: exactamente 3, apoyadas en lo que dijo (clientes, recursos, hábitos, experiencia).
- frenos: exactamente 3, los que de verdad limitan al negocio (sus obstáculos, hábitos débiles, caja, dependencia de pocos clientes, dependencia del dueño), cada uno con una acción pequeña para superarlo.
- rutas: exactamente 4 palancas de crecimiento, ordenadas de la que mejor le calza a la menos obvia. Mezcla tipos cuando tenga sentido (por ejemplo una para vender más a clientes actuales, una para mejorar precios o márgenes, una para un canal nuevo o más visibilidad, una para eficiencia o caja). Cada una debe usar clientes, productos, canales o recursos CONCRETOS de este negocio y dar un ejemplo cotidiano (a quién le ofrecería qué, con qué mensaje). Si el negocio todavía es solo una idea, las palancas son pasos para validar y conseguir los primeros clientes sin gastar de más.
- plan: pasos concretos y alcanzables (3 por etapa) para la semana 1, el mes 1, los meses 2 a 3 y los meses 4 a 12, que sigan las palancas, respetando las horas del dueño, su caja y su equipo.
- advertencias: 2 o 3 riesgos o trampas reales para su caso (por ejemplo endeudarse para crecer sin tener caja, depender de un solo cliente, bajar precios para vender, mezclar finanzas personales y del negocio, estafas de financiamiento o de publicidad).

REGLAS
- Todas las cifras en ${P.moneda}, realistas para ${P.pais || 'su país'}, su zona y su tipo de negocio. Las cifras de cada palanca son ventas mensuales ADICIONALES a las actuales (o su equivalente en utilidad ganada o costos ahorrados, explicado en el texto). Sé conservador: nada de promesas de crecimiento rápido, nada de multinivel, criptomonedas, forex, apuestas ni esquemas piramidales.
- Si necesita resultados pronto, pon primero las palancas con menos semanas hasta el primer resultado; si puede esperar, incluye también palancas de mayor retorno que tardan más.
- Respeta sus límites: si tiene poca caja, deudas pesadas, poco tiempo, poco equipo o está en crisis, no propongas lo que no puede sostener; prioriza caja, cobros y márgenes. Si no tiene capital, la inversión inicial debe ser 0 o muy baja.
- Si es informal, no lo juzgues: sugiere formalizar como un paso que abre puertas (facturar a empresas, créditos, licitaciones) y recomienda consultar a un contador.
- Si es una empresa con equipo, propón palancas de mayor nivel (gestión comercial, indicadores, delegación, alianzas, nuevos mercados, productos de mayor valor).
- No des asesoría legal, contable ni fiscal específica ni diagnósticos de ningún tipo; si hace falta, sugiere consultar a un profesional.
- No repitas la misma idea con otra forma. No uses frases vacías: cada punto debe poder aplicarse esta semana.`;
}

function validar(d, P) {
    if (!d || typeof d.resumen !== 'string' || d.resumen.length < 60) return false;
    if (!Array.isArray(d.fortalezas) || d.fortalezas.length < 3 || !Array.isArray(d.frenos) || d.frenos.length < 3) return false;
    if (!Array.isArray(d.rutas) || d.rutas.length < 4) return false;
    const tope = Math.max(P.ventas * 12, P.meta * 6);
    for (const r of d.rutas.slice(0, 4)) {
        if (!r || !clean(r.nombre, 120) || clean(r.por_que_te_calza, 600).length < 30 || !clean(r.primer_paso, 400)) return false;
        const a = num(r.ingreso_min), z = num(r.ingreso_max);
        if (!(a >= 0 && z >= a && z > 0)) return false;
        if (tope > 0 && z > tope) return false;   // una ruta no puede prometer más de lo que sería absurdo frente a su situación
        if (num(r.semanas_primer_ingreso) < 0 || num(r.semanas_primer_ingreso) > 104 || num(r.inversion_inicial) < 0) return false;
    }
    const pl = d.plan; if (!pl || !['semana1', 'mes1', 'meses2a3', 'meses4a12'].every((k) => Array.isArray(pl[k]) && pl[k].length >= 2)) return false;
    return Array.isArray(d.advertencias) && d.advertencias.length >= 2;
}
const TIPOS = ['ventas', 'precios', 'clientes', 'eficiencia', 'canal', 'producto', 'alianza', 'finanzas'];
function salida(d) {
    return {
        resumen: clean(d.resumen, 900),
        fortalezas: d.fortalezas.slice(0, 3).map((x) => ({ titulo: clean(x.titulo, 80), detalle: clean(x.detalle, 320) })),
        frenos: d.frenos.slice(0, 3).map((x) => ({ titulo: clean(x.titulo, 80), detalle: clean(x.detalle, 320), como: clean(x.como_superarlo, 260) })),
        rutas: d.rutas.slice(0, 4).map((r) => ({ nombre: clean(r.nombre, 120), tipo: TIPOS.includes(r.tipo) ? r.tipo : 'ventas', porque: clean(r.por_que_te_calza, 600), ejemplo: clean(r.ejemplo, 420), paso: clean(r.primer_paso, 400),
            semanas: Math.round(num(r.semanas_primer_ingreso)), min: Math.round(num(r.ingreso_min)), max: Math.round(num(r.ingreso_max)), inversion: Math.round(num(r.inversion_inicial)), horas: Math.max(0, Math.round(num(r.horas_semana))) })),
        plan: ['semana1', 'mes1', 'meses2a3', 'meses4a12'].reduce((o, k) => { o[k] = d.plan[k].slice(0, 4).map((s) => clean(s, 300)).filter(Boolean); return o; }, {}),
        advertencias: d.advertencias.slice(0, 3).map((s) => clean(s, 300)).filter(Boolean)
    };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Precio: 0,5 % del extremo BAJO del rango de ventas mensuales (en US$), mínimo US$7 y máximo US$49. Lo decide el servidor al guardar la sesión.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|meta-external|facebot|preview|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|axios|node-fetch|go-http|java\//i;
const EVENTOS = new Set(['visita', 'vivo', 'cta', 'inicio', 'pregunta', 'completo', 'muro', 'pago_inicio', 'pago_ok', 'pago_cancelado', 'pago_error', 'informe_visto']);
const PRECIO_MIN = 7, PRECIO_MAX = 49;
function precioDe(minUsd) { const x = Math.max(0, Math.min(1e7, num(minUsd))); return Math.min(PRECIO_MAX, Math.max(PRECIO_MIN, Math.round(x * 0.005 * 100) / 100)).toFixed(2); }

exports.handler = async (event) => {
    if (event.httpMethod === 'GET') return json(200, { pais: countryOf(event) || '', clientId: process.env.PAYPAL_CLIENT_ID || null });
    if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
    const pais = countryOf(event) || null;
    try {
        if (b.accion === 'evento') {
            if (!EVENTOS.has(b.evento) || limited('v' + ipOf(event), 400)) return json(200, { ok: true });
            const ua = String((event.headers && (event.headers['user-agent'] || event.headers['User-Agent'])) || '');
            const resp = Array.isArray(b.resp) ? b.resp.slice(0, 12).map((x) => clean(x, 120)).filter(Boolean) : null;
            await sb('/rest/v1/negocios_eventos', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
                aid: /^[\w-]{8,40}$/.test(b.aid || '') ? b.aid : null, sid: UUID.test(b.sid || '') ? b.sid : null, evento: b.evento,
                n: Number.isInteger(b.n) && b.n >= 0 && b.n < 200 ? b.n : null, qid: /^[a-z0-9]{1,12}$/.test(b.qid || '') ? b.qid : null,
                resp: resp && resp.length ? resp : null, pais, bot: b.wd === true || !ua || BOT.test(ua), yo: b.yo === true }) });
            return json(200, { ok: true });
        }

        if (b.accion === 'enviar') {
            if (limited('e' + ipOf(event), 30)) return json(429, { error: 'Demasiadas solicitudes. Espera unos minutos.' });
            const P = perfil(b);
            if (!P.tipo || !P.moneda) return json(400, { error: 'Faltan datos del perfil.' });
            const precio = precioDe(b.min_usd);
            const rows = await sb('/rest/v1/negocios_sesiones', { method: 'POST', body: JSON.stringify({ perfil: P, precio_usd: precio, pais }) });
            return json(200, { id: rows[0].id, precio });
        }

        const id = String(b.id || '');
        if (!UUID.test(id)) return json(400, { error: 'Solicitud inválida.' });
        const rows = await sb(`/rest/v1/negocios_sesiones?id=eq.${id}&select=*`);
        const ses = rows && rows[0];
        if (!ses) return json(404, { error: 'Esa sesión ya no existe.' });

        if (b.accion === 'crear') {
            if (ses.pagado) return json(200, { pagado: true });
            const orderID = await createOrder(Number(ses.precio_usd).toFixed(2), id);
            await sb(`/rest/v1/negocios_sesiones?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ order_id: orderID }) });
            return json(200, { orderID });
        }

        if (b.accion === 'capturar') {
            if (ses.pagado) return json(200, { pagado: true });
            const orderID = String(b.orderID || '');
            if (!orderID || orderID !== ses.order_id) return json(400, { error: 'Esa orden no corresponde a esta sesión.' });   // debe ser la que el servidor creó para ESTA sesión
            const order = await captureOrder(orderID);
            if (order.status !== 'COMPLETED') return json(402, { error: `El pago no se completó (estado: ${order.status}).` });
            const pu = order.purchase_units && order.purchase_units[0], cap = pu && pu.payments && pu.payments.captures && pu.payments.captures[0];
            if (!cap || cap.amount.currency_code !== 'USD' || Number(cap.amount.value) < Number(ses.precio_usd) - 0.01) return json(402, { error: 'El monto pagado no corresponde.' });
            await sb(`/rest/v1/negocios_sesiones?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ pagado: true, pagado_en: new Date().toISOString(), monto_usd: Number(cap.amount.value) }) });
            return json(200, { pagado: true });
        }

        if (b.accion === 'informe') {
            // Solo con pago confirmado (o con la clave del dueño). El resultado de la IA se guarda para no generarlo ni cobrarlo dos veces.
            const dueno = !!((process.env.NEGOCIOS_CLAVE_DUENO || process.env.INGRESOS_CLAVE_DUENO) && b.clave === (process.env.NEGOCIOS_CLAVE_DUENO || process.env.INGRESOS_CLAVE_DUENO));
            if (!ses.pagado && !dueno) return json(402, { error: 'Aún no está desbloqueado.' });
            if (ses.ia) return json(200, { ia: ses.ia });
            if (limited('i' + id, 5)) return json(429, { error: 'Demasiados intentos. Espera unos minutos.' });
            const P = ses.perfil, t0 = Date.now();
            let d;
            try { d = await generateWithRetries(prompt(P), SCHEMA, (x) => validar(x, P), { tag: 'negocios-informe', maxOutputTokens: 4600, deadline: t0 + 24000, attemptMs: 21000 }); }
            catch (e) { console.error('[negocios-informe]', e.message); return json(502, { error: 'No se pudo preparar tu informe personalizado. Tu pago está registrado: intenta de nuevo en un momento.' }); }
            const ia = salida(d);
            await sb(`/rest/v1/negocios_sesiones?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ia }) }).catch((e) => console.error('[negocios] guardar ia', e.message));
            return json(200, { ia });
        }
        return json(400, { error: 'Acción no válida.' });
    } catch (e) {
        console.error('[negocios]', b && b.accion, e.message);
        return json(502, { error: 'No se pudo completar. Intenta de nuevo en un momento. Si el cobro sí se hizo, escríbenos y lo resolvemos.' });
    }
};
