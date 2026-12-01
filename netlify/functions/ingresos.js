// «Tu ruta hacia más ingresos».
//   GET                → { pais }   (país del visitante, para mostrar las cifras en su moneda)
//   POST accion «informe» → genera con IA la parte PERSONALIZADA del informe (rutas de ingreso con ejemplos de sus habilidades,
//                          fortalezas, frenos, plan y advertencias) a partir del perfil que respondió la persona.
// No guarda nada de la persona. La proyección numérica y el puntaje de hábitos los calcula el navegador (en la versión con pago
// deberán calcularse aquí o detrás del pago).
const { json, countryOf } = require('./_lib/rot-core');
const { generateWithRetries } = require('./_lib/qer-gemini');

const WIN = 10 * 60 * 1000, hits = new Map();
function limited(key, max) { const now = Date.now(), h = (hits.get(key) || []).filter((t) => now - t < WIN); h.push(now); hits.set(key, h); if (hits.size > 800) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > WIN) hits.delete(k); return h.length > max; }
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>{}`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const lista = (a, n, m) => (Array.isArray(a) ? a : []).map((x) => clean(x, m || 80)).filter(Boolean).slice(0, n);
const ipOf = (e) => (e.headers && (e.headers['x-nf-client-connection-ip'] || (e.headers['x-forwarded-for'] || '').split(',')[0].trim())) || 'unknown';
const num = (x) => { x = Number(x); return Number.isFinite(x) ? x : 0; };

const S = (d) => ({ type: 'STRING', description: d });
const SCHEMA = { type: 'OBJECT', properties: {
    resumen: S('3 o 4 frases dirigidas a la persona (tú) que describen su situación y su mayor oportunidad, usando datos concretos de sus respuestas.'),
    fortalezas: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: S('3 a 6 palabras'), detalle: S('1 o 2 frases que conectan con algo que la persona dijo') }, required: ['titulo', 'detalle'] } },
    frenos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: S('3 a 6 palabras'), detalle: S('1 o 2 frases'), como_superarlo: S('Una acción concreta y pequeña') }, required: ['titulo', 'detalle', 'como_superarlo'] } },
    rutas: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        nombre: S('Nombre claro de la oportunidad, 3 a 9 palabras'),
        tipo: { type: 'STRING', enum: ['empleo', 'servicio', 'producto', 'digital', 'negocio', 'ascenso'], description: 'Clase de ingreso' },
        por_que_te_calza: S('2 a 3 frases que usan las habilidades, recursos y limitaciones de ESTA persona'),
        ejemplo: S('Un ejemplo concreto y cotidiano de cómo se ve en la práctica (a quién le vendería o qué haría un martes cualquiera)'),
        primer_paso: S('La primera acción que puede hacer ESTA semana, sin gastar o gastando muy poco'),
        semanas_primer_ingreso: { type: 'INTEGER', description: 'Semanas realistas hasta cobrar por primera vez' },
        ingreso_min: { type: 'NUMBER', description: 'Ingreso mensual realista adicional, en la moneda local indicada, cuando ya funciona (escenario prudente)' },
        ingreso_max: { type: 'NUMBER', description: 'Ingreso mensual realista adicional, en la moneda local, escenario bueno pero creíble' },
        inversion_inicial: { type: 'NUMBER', description: 'Dinero necesario para empezar, en la moneda local (0 si no hace falta)' },
        horas_semana: { type: 'INTEGER', description: 'Horas por semana que pide' }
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
        situacion: clean(p.situacion, 260), edad: clean(p.edad, 20), zona: clean(p.zona, 60),
        ingreso: Math.max(0, Math.round(num(p.ingreso))), meta: Math.max(0, Math.round(num(p.meta))), sueno: Math.max(0, Math.round(num(p.sueno))), plazo: clean(p.plazo, 40), objetivo: clean(p.objetivo, 220),
        fuentes: lista(p.fuentes, 8), holgura: clean(p.holgura, 100), ahorros: clean(p.ahorros, 60),
        horas: clean(p.horas, 60), horario: lista(p.horario, 6), responsabilidades: lista(p.responsabilidades, 6), movilidad: clean(p.movilidad, 220),
        habilidades: lista(p.habilidades, 10), fuertes: lista(p.fuertes, 4), experiencia: clean(p.experiencia, 100), piden: lista(p.piden, 8, 100),
        estudios: clean(p.estudios, 60), idiomas: lista(p.idiomas, 5), sabe: clean(p.sabe, 400), idea: clean(p.idea, 300),
        recursos: lista(p.recursos, 12, 100), red: clean(p.red, 100), redes: clean(p.redes, 100), riesgo: clean(p.riesgo, 100), prefiere: lista(p.prefiere, 3), obstaculos: lista(p.obstaculos, 3, 100),
        fuertesHabitos: lista(p.fuertesHabitos, 4, 80), debilesHabitos: lista(p.debilesHabitos, 4, 80)
    };
}
const linea = (k, v) => (Array.isArray(v) ? v.length : v) ? `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}` : '';

function prompt(P) {
    const datos = [
        linea('País', P.pais), linea('Moneda para TODAS las cifras', `${P.moneda} (${P.simbolo})`), linea('Situación', P.situacion), linea('Edad', P.edad), linea('Zona donde vive', P.zona),
        linea('Ingreso mensual propio actual', P.ingreso ? `${P.simbolo}${P.ingreso}` : 'sin ingresos propios por ahora'), linea('Fuentes de ingreso', P.fuentes), linea('Cómo queda tras pagar lo básico', P.holgura), linea('Ahorros', P.ahorros),
        linea('Ingreso mensual con el que viviría con tranquilidad (su meta realista)', P.meta ? `${P.simbolo}${P.meta}` : ''), linea('Ingreso mensual con el que además se daría gustos y lujos', P.sueno ? `${P.simbolo}${P.sueno}` : ''), linea('Cuánto puede esperar para ver los primeros ingresos nuevos', P.plazo), linea('Objetivo principal', P.objetivo),
        linea('Horas por semana disponibles', P.horas), linea('Horarios posibles', P.horario), linea('Responsabilidades que limitan su tiempo', P.responsabilidades), linea('Movilidad', P.movilidad),
        linea('Cosas que sabe hacer', P.habilidades), linea('En cuáles se siente más fuerte', P.fuertes), linea('Experiencia en lo que mejor hace', P.experiencia), linea('Lo que otros le piden con frecuencia', P.piden),
        linea('Estudios', P.estudios), linea('Idiomas', P.idiomas), linea('Lo que contó con sus palabras', P.sabe), linea('Idea que ya tiene en mente', P.idea),
        linea('Recursos que tiene a mano', P.recursos), linea('Contactos que podrían contratarlo o recomendarlo', P.red), linea('Uso de redes para trabajar', P.redes), linea('Disposición a invertir o arriesgar', P.riesgo),
        linea('Con qué trabajo se siente cómodo', P.prefiere), linea('Obstáculos que dice tener', P.obstaculos), linea('Hábitos en los que sale mejor', P.fuertesHabitos), linea('Hábitos más débiles', P.debilesHabitos)
    ].filter(Boolean).join('\n');
    return `Eres un asesor práctico de ingresos y carrera que escribe en español, tuteando, con un tono cercano, claro y honesto. Vas a preparar el informe personalizado de UNA persona a partir de lo que respondió. Puede ser cualquier persona: ama o amo de casa, empleado, desempleado, estudiante, pensionado, profesional, dueño de negocio o ejecutivo. Adapta todo a ella.

DATOS DE LA PERSONA
${datos}

QUÉ DEBES ENTREGAR
- resumen: 3 o 4 frases sobre su situación y su mayor oportunidad, citando datos suyos.
- fortalezas: exactamente 3, apoyadas en lo que dijo (habilidades, recursos, hábitos).
- frenos: exactamente 3, los que de verdad la limitan (sus obstáculos, hábitos débiles, tiempo, recursos), cada uno con una acción pequeña para superarlo.
- rutas: exactamente 4 oportunidades de ingreso, ordenadas de la que mejor le calza a la menos obvia. Mezcla tipos cuando tenga sentido (por ejemplo una para subir lo que ya gana o mejorar su empleo, una para un ingreso extra rápido, una más ambiciosa). Cada una debe usar HABILIDADES CONCRETAS de esta persona y dar un ejemplo cotidiano (quién sería su cliente, qué haría).
- plan: pasos concretos y alcanzables (3 por etapa) para la semana 1, el mes 1, los meses 2 a 3 y los meses 4 a 12, que sigan las rutas, respetando sus horas y sus responsabilidades.
- advertencias: 2 o 3 riesgos o trampas reales para su caso (por ejemplo estafas, invertir dinero que no tiene, dejar su ingreso actual demasiado pronto).

REGLAS
- Todas las cifras en ${P.moneda}, realistas para ${P.pais || 'su país'} y para su zona. Los ingresos de cada ruta son adicionales a lo que ya gana. Sé conservador: nada de promesas de riqueza rápida, nada de multinivel, criptomonedas, forex, apuestas ni esquemas piramidales.
- Si necesita ingresos pronto, pon primero las rutas con menos semanas hasta el primer cobro; si puede esperar, incluye también rutas de mayor retorno que tardan más.
- Respeta sus límites: si tiene pocas horas, hijos pequeños, poca movilidad, salud limitada o casi nada de dinero, no propongas lo que no puede hacer. Si no tiene capital, la inversión inicial debe ser 0 o muy baja.
- Si es ama o amo de casa, desempleado, estudiante o pensionado, valora lo que ya sabe hacer (cocinar, cuidar, organizar, enseñar, reparar…) y conviértelo en opciones reales.
- Si es ejecutivo, dueño o profesional, propón palancas de mayor nivel (negociación, asesoría, consejos, alianzas, participación, productos).
- No des diagnósticos médicos ni psicológicos ni asesoría legal o fiscal específica; si hace falta, sugiere consultar a un profesional.
- No repitas la misma idea con otra forma. No uses frases vacías: cada punto debe poder aplicarse esta semana.`;
}

function validar(d, P) {
    if (!d || typeof d.resumen !== 'string' || d.resumen.length < 60) return false;
    if (!Array.isArray(d.fortalezas) || d.fortalezas.length < 3 || !Array.isArray(d.frenos) || d.frenos.length < 3) return false;
    if (!Array.isArray(d.rutas) || d.rutas.length < 4) return false;
    const tope = Math.max(P.ingreso * 12, P.meta * 6);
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
const TIPOS = ['empleo', 'servicio', 'producto', 'digital', 'negocio', 'ascenso'];
function salida(d) {
    return {
        resumen: clean(d.resumen, 900),
        fortalezas: d.fortalezas.slice(0, 3).map((x) => ({ titulo: clean(x.titulo, 80), detalle: clean(x.detalle, 320) })),
        frenos: d.frenos.slice(0, 3).map((x) => ({ titulo: clean(x.titulo, 80), detalle: clean(x.detalle, 320), como: clean(x.como_superarlo, 260) })),
        rutas: d.rutas.slice(0, 4).map((r) => ({ nombre: clean(r.nombre, 120), tipo: TIPOS.includes(r.tipo) ? r.tipo : 'servicio', porque: clean(r.por_que_te_calza, 600), ejemplo: clean(r.ejemplo, 420), paso: clean(r.primer_paso, 400),
            semanas: Math.round(num(r.semanas_primer_ingreso)), min: Math.round(num(r.ingreso_min)), max: Math.round(num(r.ingreso_max)), inversion: Math.round(num(r.inversion_inicial)), horas: Math.max(0, Math.round(num(r.horas_semana))) })),
        plan: ['semana1', 'mes1', 'meses2a3', 'meses4a12'].reduce((o, k) => { o[k] = d.plan[k].slice(0, 4).map((s) => clean(s, 300)).filter(Boolean); return o; }, {}),
        advertencias: d.advertencias.slice(0, 3).map((s) => clean(s, 300)).filter(Boolean)
    };
}

exports.handler = async (event) => {
    if (event.httpMethod === 'GET') return json(200, { pais: countryOf(event) || '' });
    if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
    if (b.accion !== 'informe') return json(400, { error: 'Acción desconocida' });
    if (limited(ipOf(event), 8)) return json(429, { error: 'Has pedido muchos informes seguidos. Espera unos minutos.' });
    const P = perfil(b), t0 = Date.now();
    if (!P.situacion || !P.moneda) return json(400, { error: 'Faltan datos del perfil.' });
    try {
        const d = await generateWithRetries(prompt(P), SCHEMA, (x) => validar(x, P), { tag: 'ingresos-informe', maxOutputTokens: 4600, deadline: t0 + 24000, attemptMs: 21000 });
        return json(200, { ia: salida(d) });
    } catch (e) {
        console.error('[ingresos-informe]', e.message);
        return json(502, { error: 'No se pudo preparar tu informe personalizado. Intenta de nuevo.' });
    }
};
