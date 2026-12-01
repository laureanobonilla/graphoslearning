/* Tu ruta hacia más ingresos — versión de PRUEBA (sin pago).
 * Todo se calcula en el navegador. Cuando se active el cobro, el cálculo y la parte de pago deben pasar al servidor
 * (como en /te-engana/), porque aquí las respuestas y el informe completo están en el código. */
(function () {
  'use strict';
  var PAGO_ACTIVO = false;           // en la prueba se muestra todo; las partes de pago llevan una cinta
  var KEY = 'ingresos_v1';
  var $app = document.getElementById('app');

  // ---------- Datos base (no puntúan) ----------
  // Moneda según el país del visitante. Tipos de cambio APROXIMADOS (solo para ubicar los rangos y las cifras en la moneda local).
  var TABLA = { CRC: ['₡', 445, 'Colones (₡)', ['CR']], USD: ['US$', 1, 'Dólares (US$)', ['US', 'EC', 'SV', 'PA', 'PR']], MXN: ['MX$', 18.5, 'Pesos mexicanos (MX$)', ['MX']], COP: ['COL$', 4000, 'Pesos colombianos (COL$)', ['CO']],
    CLP: ['CLP$', 950, 'Pesos chilenos (CLP$)', ['CL']], PEN: ['S/', 3.6, 'Soles (S/)', ['PE']], ARS: ['AR$', 1450, 'Pesos argentinos (AR$)', ['AR']], GTQ: ['Q', 7.7, 'Quetzales (Q)', ['GT']], HNL: ['L', 26, 'Lempiras (L)', ['HN']],
    NIO: ['C$', 36.8, 'Córdobas (C$)', ['NI']], DOP: ['RD$', 62, 'Pesos dominicanos (RD$)', ['DO']], UYU: ['$U', 40, 'Pesos uruguayos ($U)', ['UY']], BOB: ['Bs', 6.9, 'Bolivianos (Bs)', ['BO']], PYG: ['₲', 7500, 'Guaraníes (₲)', ['PY']], EUR: ['€', 0.92, 'Euros (€)', ['ES']] };
  function monedaDe(pais) { var k = Object.keys(TABLA).filter(function (c) { return TABLA[c][3].indexOf(pais) >= 0; })[0]; return k || 'USD'; }
  function bonito(x, lista) { var e = Math.pow(10, Math.floor(Math.log(x) / Math.LN10)), m = x / e, mejor = lista[0]; lista.forEach(function (c) { if (Math.abs(c - m) < Math.abs(mejor - m)) mejor = c; }); return mejor * e; }
  var CACHE_M = {};
  function mon(code) {
    if (CACHE_M[code]) return CACHE_M[code];
    var t = TABLA[code], r = t[1], L = [1, 1.2, 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10], T = [];
    [600, 1200, 2000, 3000, 5000, 8000].forEach(function (u, i) { var v = bonito(u * r, L); if (i && v <= T[i - 1]) v = bonito(T[i - 1] * 1.3, L); if (i && v <= T[i - 1]) v = T[i - 1] * 1.5; T.push(v); });
    var f = function (n) { return t[0] + grupos(n); }, mid = function (a, b) { return Math.round((a + b) / 2); };
    var rangos = [[0, 'Sin ingresos por ahora'], [mid(0, T[0]), 'Menos de ' + f(T[0])]];
    for (var i = 0; i < 5; i++) rangos.push([mid(T[i], T[i + 1]), f(T[i]) + ' a ' + f(T[i + 1])]);
    rangos.push([Math.round(T[5] * 1.25), 'Más de ' + f(T[5])]);
    return (CACHE_M[code] = { sim: t[0], nombre: t[2], paso: bonito(r * 10, [1, 2, 5, 10]), inicio: bonito(300 * r, L), rangos: rangos });
  }
  var MONEDAS = new Proxy({}, { get: function (_, c) { return mon(c); } });
  var FUENTES = [['emp', 'Soy empleado (salario)'], ['ind', 'Trabajo por mi cuenta (freelance, servicios)'], ['neg', 'Tengo un negocio propio'], ['emp2', 'Soy empleado y además hago algo por mi cuenta'], ['mix', 'Combino varias cosas o estoy empezando'], ['est', 'Estudio y todavía no tengo un ingreso fijo'], ['pen', 'Estoy pensionado o jubilado'], ['otro', 'Otra situación']];
  var HORAS = [[0.65, 'Casi nada (menos de 1 hora)'], [0.8, 'Entre 1 y 3 horas'], [1.0, 'Entre 3 y 6 horas'], [1.2, 'Entre 7 y 12 horas'], [1.35, 'Entre 13 y 20 horas'], [1.45, 'Más de 20 horas'], [0.95, 'Cambia mucho de una semana a otra']];
  var FUENTE_F = { emp: 0.8, emp2: 1.0, ind: 1.15, neg: 1.3, mix: 1.0, est: 1.0, pen: 0.75, otro: 1.0 };

  // ---------- Dimensiones ----------
  var DIM = {
    EXP:  { n: 'Exponerte y ofrecer', w: 0.14, idea: 'Busca la incomodidad útil: exponerte', txt: 'El dolor sirve como señal, no como meta. Los dolores que valen la pena son aprender en el borde y exponerte: ofrecer, cobrar, vender, mostrar algo sin terminar y escuchar un «no». Si algo no te da un poco de miedo o vergüenza, probablemente no te está moviendo.' },
    PRE:  { n: 'Poner precio y pedir', w: 0.12, idea: 'Pedir es una habilidad', txt: 'Mucha gente capaz gana menos de lo que podría solo por no ponerle precio a su trabajo, no subirlo o no pedir. Eso se entrena, igual que un músculo.' },
    ESC:  { n: 'Ingresos que no dependen de tus horas', w: 0.12, idea: 'Gana más de lo que vale tu hora', txt: 'Si solo cobras por hora, tu techo es tu tiempo. Busca cosas que se vendan sin que estés presente: productos, apps, plantillas, participación en un negocio, contenido que se reutilice.' },
    TERM: { n: 'Terminar lo que empiezas', w: 0.13, idea: 'Terminar vale más que elegir bien', txt: 'El problema rara vez es que el plan fuera malo: cuando llega la parte aburrida, la idea nueva brilla más. No cambies de enfoque hasta terminar algo concreto. Un proyecto mediocre terminado te enseña y te paga más que tres brillantes a medias.' },
    FOCO: { n: 'Avanzar, no solo estar ocupado', w: 0.10, idea: 'Estar entretenido no es lo mismo que avanzar', txt: 'Puedes ir muy bien en el trabajo y aun así no estar aumentando tu capacidad de ganar dinero. Cada semana pregúntate: ¿lo que hice me hace más valioso o solo me mantuvo ocupado?' },
    BORDE:{ n: 'Aprender en el borde', w: 0.09, idea: 'Aprende donde todavía te sale mal', txt: 'Lo que ya dominas no sube tu precio. El aprendizaje que paga está en lo que todavía te sale mal, practicado a propósito y con descanso en medio.' },
    DESC: { n: 'Descanso como premio, no como refugio', w: 0.08, idea: 'El descanso como premio, no como refugio', txt: 'Lo que te devuelve a ti mismo (música, series, deporte, redes) es valioso, pero si llega justo cuando el trabajo se pone incómodo, funciona como escape. Cámbialo de lugar: un bloque de trabajo sin salida y después el premio.' },
    AHO:  { n: 'Ahorro y control del gasto', w: 0.08, idea: 'Lo que te quedas cuenta más que lo que ganas', txt: 'Gasta menos de lo que te entra y haz el ahorro automático para no depender de la fuerza de voluntad. Es aburrido, y justamente por eso funciona.' },
    INT:  { n: 'Confianza y reputación', w: 0.07, idea: 'La integridad como estrategia', txt: 'No necesitas creer que los principios son verdades universales para ver que funcionan: cuando tratas con las mismas personas una y otra vez, la confianza es el activo que más rinde. La gente le compra, le recomienda y le da oportunidades a quien es lo que dice ser.' },
    CUL:  { n: 'Tu relación con el dinero', w: 0.07, idea: 'Querer dinero no es vergonzoso', txt: 'Dentro de lo legal, sin dañar a nadie y sin obsesionarte, querer ganar más es querer libertad, tiempo y opciones. La culpa o la vergüenza con el dinero a veces frenan sin que uno se dé cuenta.' }
  };
  var PLAN = {
    EXP: { bajo: 'Evitas exponerte (ofrecer, mostrar, pedir). Es el freno que más dinero cuesta, porque nadie paga por lo que no ve.', medio: 'Te expones, pero con red de seguridad: esperas a que esté «listo» o a que te lo pidan.',
      sem: 'Elige a una persona concreta y hazle hoy una oferta clara en 3 líneas: qué haces, para quién y cuánto cuesta.', mes: 'Meta de 8 ofertas en 30 días (2 por semana). Anota cada «no» y qué aprendiste de él.', tri: 'Quédate con lo que más veces te dijeron «sí», conviértelo en tu oferta principal y ponla por escrito con precio.' },
    PRE: { bajo: 'Cobras menos de lo que vales o no te atreves a poner precio, y el descuento se vuelve tu costumbre.', medio: 'Pones precio, pero cedes rápido cuando alguien duda.',
      sem: 'Escribe tu tarifa mínima (por hora o por proyecto) y una frase para decirla sin disculparte.', mes: 'Sube entre 15% y 20% el precio de tu próxima oferta nueva y mide cuántas personas aceptan.', tri: 'Pide formalmente un aumento o ajusta tus tarifas, apoyándote en una lista de resultados que ya diste.' },
    ESC: { bajo: 'Todo tu ingreso depende de tu tiempo, así que tiene techo: si paras, se acaba.', medio: 'Tienes algo de ingreso repetible, pero todavía es poco frente al total.',
      sem: 'Haz una lista de 3 cosas que haces seguido y que se podrían empaquetar (plantilla, guía, servicio fijo, app).', mes: 'Crea la versión más simple de una de ellas y ofrécesela a 5 personas.', tri: 'Si hubo ventas, mejora y repite. Apunta a que entre 10% y 20% de tu ingreso no dependa de tus horas.' },
    TERM:{ bajo: 'Empiezas y cambias: cada plan nuevo brilla más cuando llega la parte aburrida del anterior.', medio: 'Terminas a veces, pero varios frentes a la vez dispersan tu energía.',
      sem: 'Elige UN proyecto que pueda darte dinero y escribe qué significa «terminado» (máximo 3 puntos).', mes: 'Ponle fecha de entrega dentro de 30 días. Las ideas nuevas van a una lista de «después».', tri: 'Termina, lanza y mide. Solo entonces evalúa si cambias de enfoque.' },
    FOCO:{ bajo: 'Estás ocupado pero sin cifra ni plan, y es fácil trabajar mucho sin ganar más.', medio: 'Tienes una idea de meta, pero sin una revisión que te mantenga en rumbo.',
      sem: 'Escribe la cifra de ingreso que quieres dentro de 12 meses y una acción que la acerque. Ponlas donde las veas.', mes: 'Revisión de 15 minutos cada domingo: ¿lo que hice esta semana me hizo más valioso o solo me mantuvo ocupado?', tri: 'Corta o delega una tarea que ocupa tiempo y no suma ingresos.' },
    BORDE:{ bajo: 'Casi no practicas lo que todavía te sale mal, así que tu habilidad y tu precio se estancan.', medio: 'Aprendes, pero cuando sobra tiempo y no de forma protegida.',
      sem: 'Bloquea 3 sesiones de 45 minutos para practicar una sola habilidad que se pague (la que más te cuesta).', mes: 'Termina un mini-proyecto con esa habilidad y muéstraselo a alguien.', tri: 'Pide opinión a 3 personas del área y ajusta tu plan de aprendizaje con lo que te digan.' },
    DESC:{ bajo: 'Cuando el trabajo se pone incómodo escapas hacia lo agradable, y el descanso se vuelve una salida en vez de un premio.', medio: 'Tus pausas son razonables, pero a veces se alargan más de lo que quisieras.',
      sem: 'Trabaja en bloques de 50 minutos sin salida; la música, las series o las redes van después del bloque.', mes: 'Limita a 30 minutos al día lo que te distrae sin acercarte a tus metas, con temporizador.', tri: 'Diseña tu entorno: apps bloqueadas en horas de trabajo y un lugar fijo para trabajar.' },
    AHO: { bajo: 'Cuanto más ganas, más se escapa. Sin ahorro no hay margen para invertir en crecer.', medio: 'Ahorras, pero a mano; depende de tu fuerza de voluntad cada mes.',
      sem: 'Anota todos tus gastos durante 7 días y programa un ahorro automático el día que te pagan.', mes: 'Automatiza el 10% de tu ingreso y recorta 2 gastos que no extrañarías.', tri: 'Arma un fondo de emergencia de 1 mes de gastos y luego llévalo a 3.' },
    INT: { bajo: 'Fallas en cumplir o no avisas a tiempo. Con las mismas personas, la confianza es el activo que más rinde.', medio: 'Cumples la mayoría de las veces, pero todavía no se nota ni se aprovecha.',
      sem: 'Promete menos y entrega antes: en cada compromiso pon una fecha realista y avisa pronto si algo cambia.', mes: 'Pide a 3 clientes o colegas una recomendación breve que puedas mostrar.', tri: 'Reúne tus mejores resultados en una página o portafolio y compártela con quien pueda contratarte.' },
    CUL: { bajo: 'Sientes culpa o incomodidad con ganar más. Esa carga frena sin que lo notes: al cobrar, al ofrecer, al aceptar.', medio: 'Tienes algunas dudas que aparecen justo cuando toca subir precios o pedir más.',
      sem: 'Escribe para qué quieres ganar más (libertad, tiempo, opciones) y a quién ayudarías con ese dinero.', mes: 'Observa cuándo evitas cobrar o recibir y anota la frase que te dices en ese momento.', tri: 'Si la culpa pesa mucho, conversarlo con un profesional de salud mental puede ayudarte a entender de dónde viene.' }
  };
  var ALTO = 'Es una de tus fortalezas. Mantenla: no hace falta tocarla, solo cuidar que no se afloje cuando suba la exigencia.';

  // ---------- Preguntas (cada opción: [texto, puntos 0-3]) ----------
  var Q = [
    ['EXP', 'Cuando tienes algo que podrías ofrecer (un servicio, una idea, tu trabajo), ¿qué haces normalmente?', [['Lo ofrezco pronto, aunque no esté perfecto', 3], ['Lo ofrezco a varias personas apenas lo tengo medio listo', 2.5], ['Lo ofrezco cuando siento que ya está bastante bien', 2], ['Solo lo ofrezco a gente de confianza', 1.5], ['Espero a que alguien me lo pida o me descubra', 1], ['Casi nunca lo ofrezco; me da vergüenza o miedo', 0]]],
    ['TERM', 'De los últimos 3 proyectos, planes o metas que empezaste, ¿cuántos terminaste?', [['Los 3', 3], ['2 completos y el tercero casi', 2.5], ['2', 2], ['1 completo y otro a medias', 1.5], ['1', 1], ['Ninguno', 0]]],
    ['PRE', 'Cuando alguien te pregunta cuánto cobras (o cuánto vale tu trabajo)…', [['Doy un precio claro y no me disculpo', 3], ['Doy el precio, pero lo explico mucho para justificarlo', 2.5], ['Lo digo, pero suelo bajarlo rápido si dudan', 2], ['Depende de quién sea: a conocidos les cobro menos', 1.5], ['Pregunto cuánto tienen de presupuesto y me adapto', 1], ['Me da pena y casi siempre cobro menos de lo que quisiera', 0]]],
    ['FOCO', 'Al terminar la semana, ¿puedes decir si lo que hiciste te hizo más valioso o solo te mantuvo ocupado?', [['Sí, lo reviso cada semana', 3], ['Lo reviso cada mes más o menos', 2.5], ['A veces lo pienso, sin método', 2], ['Lo noto, pero ya cuando pasó mucho tiempo', 1.5], ['Rara vez; vivo apagando incendios', 1], ['No lo había pensado así', 0]]],
    ['DESC', 'Cuando el trabajo se pone incómodo, ¿qué haces?', [['Sigo un rato más y dejo el descanso como premio después', 3], ['Hago una pausa corta y regreso', 2.5], ['Cambio a otra tarea del trabajo que me cueste menos', 2], ['Me paso a algo agradable «solo un ratito» (redes, series, música, comida)', 1], ['Me distraigo y regreso al día siguiente', 0.5], ['Termino distrayéndome el resto del día', 0]]],
    ['ESC', '¿Qué parte de lo que ganas seguiría entrando si no pudieras trabajar durante un mes?', [['Más de la mitad', 3], ['Entre 30% y 50%', 2.5], ['Entre 10% y 30%', 2], ['Una parte pequeña (menos de 10%)', 1.5], ['Solo lo que me paguen por trabajo ya hecho (me pagan después)', 1], ['Nada: si no trabajo, no entra nada', 0]]],
    ['AHO', '¿Cuánto de tu ingreso ahorras de forma automática, sin depender de la fuerza de voluntad?', [['10% o más, automático', 3], ['Menos de 10%, pero automático', 2.5], ['Algo, pero lo hago a mano', 2], ['Ahorro en épocas buenas y lo gasto en las malas', 1.5], ['Lo que sobra a fin de mes, si sobra', 1], ['Nada; llego justo o endeudado', 0]]],
    ['INT', 'Cuando prometes algo (fecha, entrega, calidad), ¿qué tan seguido cumples?', [['Casi siempre; la gente confía en mí', 3], ['Casi siempre, y si algo cambia aviso con tiempo', 3], ['La mayoría de las veces', 2], ['Cumplo con quienes más importan; con otros me cuesta', 1.5], ['A veces fallo y me cuesta avisar', 1], ['Con frecuencia no cumplo', 0]]],
    ['CUL', '¿Cómo te sientes cuando piensas en ganar mucho más dinero?', [['Tranquilo: es libertad, tiempo y opciones', 3], ['Motivado, pero con algo de presión', 2.5], ['Bien, aunque con dudas', 2], ['Con miedo a perder lo que ya tengo', 1.5], ['Incómodo, como si estuviera «mal visto»', 1], ['Culpable o con mucha ansiedad', 0]]],
    ['BORDE', 'En una semana típica, ¿cuánto tiempo dedicas a aprender o practicar algo que todavía te sale mal?', [['Una parte fija y protegida (varias horas)', 3], ['Un par de horas, casi siempre', 2.5], ['Algo, pero cuando sobra tiempo', 2], ['Lo hago por temporadas (cursos, retos) y luego lo suelto', 1.5], ['Muy poco; casi todo es lo que ya domino', 1], ['Nada; voy en piloto automático', 0]]],
    ['EXP', '¿Cuántas veces en el último mes le propusiste algo a alguien (una venta, una propuesta, una colaboración, mostrar un trabajo)?', [['Más de 5 veces', 3], ['4 o 5 veces', 2.5], ['2 o 3 veces', 2], ['Una vez', 1], ['Lo pensé varias veces, pero no lo hice', 0.5], ['Ninguna', 0]]],
    ['TERM', 'Cuando llega la parte aburrida de un proyecto y aparece una idea nueva más emocionante…', [['La anoto y sigo con lo que estaba', 3], ['Dedico un rato a la idea nueva, pero termino lo primero', 2.5], ['A veces cedo, pero suelo volver', 2], ['Termino lo mínimo para poder pasar a la nueva', 1.5], ['Suelo cambiar de proyecto', 1], ['Casi siempre cambio y dejo el anterior', 0]]],
    ['PRE', '¿Cuándo fue la última vez que subiste tus precios o pediste un aumento o una mejora?', [['En los últimos 12 meses', 3], ['Hace entre 1 y 2 años', 2.5], ['Hace entre 2 y 3 años', 2], ['Hace más de 3 años', 1], ['Me lo han subido sin pedirlo, pero yo nunca lo pido', 1], ['Nunca lo he hecho', 0]]],
    ['ESC', '¿Has creado algo que se pueda vender varias veces (producto, curso, app, plantilla, contenido, participación en un negocio)?', [['Sí, y ya estoy vendiendo con regularidad', 3], ['Sí, y he vendido algunas veces', 2.5], ['Sí, pero todavía no vendo', 2], ['Lo estoy construyendo ahora', 1.5], ['Lo he pensado', 1], ['No', 0]]],
    ['FOCO', '¿Tienes definido qué ingreso quieres dentro de 12 meses y cómo lo lograrías?', [['Sí, con cifra y plan', 3], ['Con cifra y pasos generales', 2.5], ['Tengo una cifra aproximada y un plan vago', 2], ['Sé qué quiero hacer, pero no cuánto quiero ganar', 1.5], ['Solo tengo ganas de ganar más', 1], ['No lo he definido', 0]]],
    ['EXP', 'Si te dicen «no» a una oferta tuya, ¿qué pasa después?', [['Pregunto qué faltó, ajusto y vuelvo a intentar', 3], ['Lo anoto y lo intento con otra persona', 2.5], ['Me molesta un rato, pero sigo', 2], ['Lo tomo personal y me cuesta unos días', 1.5], ['Me cuesta varias semanas volver a ofrecer', 1], ['Prefiero no volver a exponerme', 0]]],
    ['BORDE', 'Cuando una tarea nueva te incomoda porque no sabes hacerla…', [['Es la que hago primero', 3], ['La hago pronto, aunque con nervios', 2.5], ['La hago, pero después de postergarla', 2], ['Busco a alguien que me enseñe antes de intentarla', 2], ['La delego o la evito si puedo', 1], ['La abandono', 0]]],
    ['TERM', '¿Tienes algo concreto en marcha ahora mismo que te dé, o pueda darte, dinero?', [['Sí, uno solo y estoy enfocado en él', 3], ['Uno principal y otro pequeño de apoyo', 2.5], ['Sí, pero varios a la vez', 2], ['Tengo uno, pero lo trabajo muy de vez en cuando', 1.5], ['Ideas, pero nada en marcha', 1], ['Nada', 0]]],
    ['DESC', '¿Cuánto tiempo al día se te va en cosas que te entretienen pero no te acercan a tus metas?', [['Menos de 30 minutos', 3], ['Entre 30 minutos y 1 hora', 2.5], ['Entre 1 y 2 horas', 1.5], ['Entre 2 y 3 horas', 1], ['Entre 3 y 5 horas', 0.5], ['Más de 5 horas', 0]]],
    ['AHO', '¿Sabes cuánto gastas al mes y en qué?', [['Sí, lo llevo registrado', 3], ['Lo reviso en el banco o en mi app cada mes', 2.5], ['Tengo una idea aproximada', 2], ['Sé lo fijo (alquiler, recibos), pero no lo demás', 1.5], ['Muy poca idea', 1], ['No tengo idea', 0]]],
    ['INT', '¿Cuántas personas te han recomendado o han repetido contigo por tu trabajo (clientes, jefes, colegas)?', [['Varias; es lo que más oportunidades me trae', 3], ['Algunas, y ya me han llegado clientes o ofertas por eso', 2.5], ['Algunas', 2], ['Me han dado buenas palabras, pero nunca una recomendación formal', 1.5], ['Pocas', 1], ['Ninguna que yo sepa', 0]]],
    ['CUL', '¿Qué piensas de la gente que gana mucho dinero?', [['Que lo logra aportando valor, y que yo también puedo', 3], ['Que trabajan duro, aunque algunos tienen ventajas', 2.5], ['Depende de cada caso', 2], ['Que lo logran, pero a un costo que yo no quiero pagar', 1.5], ['Que suele tener suerte o ventajas', 1], ['Que casi siempre hay algo turbio', 0]]]
  ];
  var NINGUNA = 'Ninguna de estas me describe';
  var PASOS_BASE = 3;                 // moneda, ingreso, fuente, horas = 4 pantallas previas (índices 0..3)
  var TOTAL = 4 + Q.length;

  // ---------- Estado ----------
  var S = { paso: 0, moneda: 'CRC', ingreso: null, fuente: null, horas: null, r: [] };
  try { var g = JSON.parse(localStorage.getItem(KEY) || 'null'); if (g && g.v === 1 && g.r) S = g.s || S; } catch (e) {}
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, s: S, r: 1 })); } catch (e) {} }
  function reiniciar() { S = { paso: 0, moneda: S.moneda, local: S.local, elegida: S.elegida, ingreso: null, fuente: null, horas: null, r: [], ro: [] }; guardar(); pintar(); window.scrollTo(0, 0); }

  // ---------- Cálculo ----------
  function nivel(p) { return p >= 0.75 ? 'alto' : p >= 0.45 ? 'medio' : 'bajo'; }
  function puntajes() {
    var sum = {}, cnt = {}; Q.forEach(function (q, i) { var v = S.r[i]; if (v == null || v < 0) return; sum[q[0]] = (sum[q[0]] || 0) + v; cnt[q[0]] = (cnt[q[0]] || 0) + 1; });
    var out = {}; Object.keys(DIM).forEach(function (k) { out[k] = cnt[k] ? sum[k] / (cnt[k] * 3) : 0.5; }); return out;
  }
  function total(p) { return Object.keys(DIM).reduce(function (s, k) { return s + DIM[k].w * p[k]; }, 0); }
  function tasa(q, esc) { // crecimiento mensual base
    var hf = HORAS[S.horas][0], g = 0.004 + 0.019 * q; g = g * FUENTE_F[S.fuente] * hf + 0.004 * esc; return Math.max(0.002, Math.min(0.045, g));
  }
  function ruta(g, meses, I0) { // devuelve ingreso mensual en el mes `meses`
    var cfg = MONEDAS[S.moneda], base = I0 > 0 ? I0 : 0, v = base, tope = (I0 > 0 ? I0 : cfg.inicio) * 6;
    for (var t = 1; t <= meses; t++) {
      if (I0 <= 0) { if (t < 3) { v = 0; continue; } if (t === 3) { v = cfg.inicio * Math.min(1.5, 0.25 + g * 35) * 0.6; continue; } }
      v = v * (1 + g * (0.45 + 0.55 * Math.exp(-t / 30)));
    }
    return Math.min(v, tope);
  }
  function seguirIgual(meses, I0) { return I0 > 0 ? I0 * Math.pow(1.0025, meses) : 0; }
  function modelo() {
    var p = puntajes(), q = total(p), I0 = S.ingreso, g = tasa(q, p.ESC);
    function esc(f, m) { return ruta(Math.min(0.05, g * f), m, I0); }
    var M = [6, 12, 24, 36, 60], filas = M.map(function (m) { return { m: m, base: seguirIgual(m, I0), c: esc(0.55, m), p: esc(1, m), a: esc(1.5, m) }; });
    var orden = Object.keys(DIM).sort(function (a, b) { return p[a] - p[b] || DIM[b].w - DIM[a].w; });
    // palanca: subir la dimensión más débil a nivel alto (0.9)
    var peor = orden[0], p2 = Object.assign({}, p); orden.slice(0, 3).forEach(function (k) { p2[k] = Math.max(p[k], 0.9); });
    var g2 = tasa(total(p2), p2.ESC), con36 = ruta(g2, 36, I0), sin36 = ruta(g, 36, I0), mejora36 = con36 - sin36;
    // serie para el gráfico
    var serie = []; for (var m = 0; m <= 60; m++) serie.push({ m: m, base: seguirIgual(m, I0), c: esc(0.55, m), p: esc(1, m), a: esc(1.5, m) });
    var extra12 = 0; for (var k = 1; k <= 12; k++) extra12 += ruta(g, k, I0) - seguirIgual(k, I0);
    return { p: p, q: q, g: g, filas: filas, orden: orden, peor: peor, mejora36: mejora36, con36: con36, sin36: sin36, serie: serie, extra12: extra12, I0: I0 };
  }

  // ---------- Formato ----------
  function grupos(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function dinero(n) { var c = MONEDAS[S.moneda], r = Math.round(n / c.paso) * c.paso; return c.sim + grupos(r); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function barajar(arr, sem) { var a = arr.map(function (x, i) { return [x, (Math.imul((i + 1) * 7 + sem * 131, 2654435761) >>> 7) % 9973]; }); a.sort(function (x, y) { return x[1] - y[1]; }); return a.map(function (x) { return x[0]; }); }

  // ---------- Pantallas ----------
  function cabecera(i) {
    var pct = Math.round(i / TOTAL * 100);
    return '<header class="top"><div class="prog" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%"></i></div><div class="meta"><span>' + (i < 4 ? 'Sobre ti' : 'Pregunta ' + (i - 3) + ' de ' + Q.length) + '</span>' + (i > 0 ? '<button class="atras" data-a="atras">← Atrás</button>' : '') + '</div></header>';
  }
  function opciones(lista, elegido, clase) {
    return '<div class="ops ' + (clase || '') + '">' + lista.map(function (o, j) { return '<button class="op' + (elegido === j ? ' on' : '') + '" data-j="' + j + '"><span class="tx">' + esc(o) + '</span></button>'; }).join('') + '</div>';
  }
  function pintar() {
    var i = S.paso, h;
    if (i >= TOTAL) return informe();
    h = cabecera(i) + '<section class="q">';
    if (i === 0) {
      h += '<h1>¿Cuánto podrías ganar en 1, 2, 3 y 5 años, y qué tendrías que hacer?</h1><p class="sub">Responde con sinceridad (nadie lo ve). Son ' + Q.length + ' preguntas cortas y al final recibes tu informe.</p><h2>¿En qué moneda piensas tus ingresos?</h2>' +
        (S.local === 'USD' ? opciones([MONEDAS.USD.nombre], 0, 'dos') : opciones([MONEDAS[S.local].nombre, MONEDAS.USD.nombre], S.moneda === 'USD' ? 1 : 0, 'dos'));
    } else if (i === 1) {
      var rg = MONEDAS[S.moneda].rangos; h += '<h2>¿Cuánto ganas al mes hoy, en total y después de impuestos?</h2><p class="sub">Un aproximado sirve.</p>' + opciones(rg.map(function (r) { return r[1]; }), S.ingreso == null ? -1 : rg.findIndex(function (r) { return r[0] === S.ingreso; }));
    } else if (i === 2) {
      h += '<h2>¿De dónde viene sobre todo tu ingreso?</h2>' + opciones(FUENTES.map(function (f) { return f[1]; }), S.fuente == null ? -1 : FUENTES.findIndex(function (f) { return f[0] === S.fuente; }));
    } else if (i === 3) {
      h += '<h2>¿Cuántas horas a la semana podrías dedicar a hacer crecer tus ingresos?</h2><p class="sub">Además de tu trabajo actual.</p>' + opciones(HORAS.map(function (x) { return x[1]; }), S.horas == null ? -1 : S.horas);
    } else {
      var n = i - 4, q = Q[n], ops = barajar(q[2].map(function (o, j) { return [o[0], o[1], j]; }), n + 3), sel = (S.ro || [])[n];
      h += '<h2>' + esc(q[1]) + '</h2><div class="ops">' + ops.map(function (o) { return '<button class="op' + (sel === o[2] ? ' on' : '') + '" data-v="' + o[1] + '" data-oi="' + o[2] + '"><span class="tx">' + esc(o[0]) + '</span></button>'; }).join('') +
        '<button class="op ninguna' + (sel === -1 ? ' on' : '') + '" data-v="-1" data-oi="-1"><span class="tx">' + NINGUNA + '</span></button></div><p class="pie">Si ninguna calza exacto, elige la más parecida o la que esté en medio. «Ninguna» no suma ni resta.</p>';
    }
    $app.innerHTML = h + '</section>'; window.scrollTo(0, 0);
  }
  function avanzar() { S.paso++; guardar(); if (S.paso >= TOTAL) { $app.innerHTML = '<section class="q calc"><div class="pulso"></div><h2>Armando tu informe…</h2><p class="sub">Cruzando tus respuestas con los 10 hábitos que más pesan en los ingresos.</p></section>'; setTimeout(pintar, 1100); } else pintar(); }
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.a === 'atras') { if (S.paso > 0) { S.paso--; guardar(); pintar(); } return; }
    if (b.dataset.a === 'reiniciar') { reiniciar(); return; }
    if (b.dataset.a === 'imprimir') { window.print(); return; }
    if (!b.classList.contains('op')) return;
    var i = S.paso;
    if (i === 0) { S.moneda = b.dataset.j === '1' ? 'USD' : S.local; S.elegida = true; S.ingreso = null; }
    else if (i === 1) S.ingreso = MONEDAS[S.moneda].rangos[Number(b.dataset.j)][0];
    else if (i === 2) S.fuente = FUENTES[Number(b.dataset.j)][0];
    else if (i === 3) S.horas = Number(b.dataset.j);
    else { S.r[i - 4] = Number(b.dataset.v); S.ro = S.ro || []; S.ro[i - 4] = Number(b.dataset.oi); }
    Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); });
    guardar(); setTimeout(avanzar, 220);
  });

  // ---------- Informe ----------
  function cinta(txt) { return PAGO_ACTIVO ? '' : '<div class="cinta">' + txt + '</div>'; }
  function grafico(M) {
    var W = 720, H = 300, L = 62, R = 16, T = 18, B = 34, ymax = 0; M.serie.forEach(function (s) { ymax = Math.max(ymax, s.a, s.base); }); ymax = ymax * 1.08 || 1;
    var X = function (m) { return L + (W - L - R) * m / 60; }, Y = function (v) { return T + (H - T - B) * (1 - v / ymax); };
    var path = function (k) { return M.serie.map(function (s, i) { return (i ? 'L' : 'M') + X(s.m).toFixed(1) + ' ' + Y(s[k]).toFixed(1); }).join(''); };
    var band = M.serie.map(function (s, i) { return (i ? 'L' : 'M') + X(s.m).toFixed(1) + ' ' + Y(s.a).toFixed(1); }).join('') + M.serie.slice().reverse().map(function (s) { return 'L' + X(s.m).toFixed(1) + ' ' + Y(s.c).toFixed(1); }).join('') + 'Z';
    var g = '', ticks = [0, 0.25, 0.5, 0.75, 1]; ticks.forEach(function (t) { var v = ymax / 1.08 * t; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="gl"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end" class="ax">' + esc(abreviar(v)) + '</text>'; });
    [[0, 'Hoy'], [12, '1 año'], [24, '2 años'], [36, '3 años'], [60, '5 años']].forEach(function (t) { g += '<text x="' + X(t[0]).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + (t[0] === 0 ? 'start' : t[0] === 60 ? 'end' : 'middle') + '" class="ax">' + t[1] + '</text>'; });
    var ult = M.serie[60];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="graf" role="img" aria-label="Proyección de ingresos mensuales a 5 años">' + g + '<path d="' + band + '" class="banda"/><path d="' + path('base') + '" class="lbase"/><path d="' + path('p') + '" class="lprob"/>' +
      '<circle cx="' + X(60) + '" cy="' + Y(ult.p).toFixed(1) + '" r="4.5" class="pt"/><text x="' + (X(60) - 8) + '" y="' + (Y(ult.p) - 10).toFixed(1) + '" text-anchor="end" class="lbl">Probable ≈ ' + esc(dinero(ult.p)) + '</text>' +
      '<text x="' + (X(60) - 8) + '" y="' + (Y(ult.base) - 8).toFixed(1) + '" text-anchor="end" class="lbl2">Si sigues igual ≈ ' + esc(dinero(ult.base)) + '</text></svg>';
  }
  function abreviar(v) { var c = MONEDAS[S.moneda]; if (v >= 1e6) return c.sim + (v / 1e6).toFixed(1).replace('.', ',') + ' M'; if (v >= 1e3) return c.sim + Math.round(v / 1e3) + ' mil'; return c.sim + Math.round(v); }
  function informe() {
    var M = modelo(), pts = Math.round(M.q * 100), niv = pts < 35 ? 'Punto de partida' : pts < 55 ? 'En construcción' : pts < 75 ? 'En marcha' : 'Listo para escalar';
    var f6 = M.filas[0], f12 = M.filas[1], f60 = M.filas[4], I0 = M.I0;
    var titulo = I0 > 0
      ? 'Con tus hábitos de hoy, podrías pasar de <b>' + dinero(I0) + '</b> a unos <b>' + dinero(f12.p) + '</b> al mes en 12 meses.'
      : 'Con tus hábitos de hoy, podrías llegar a unos <b>' + dinero(f12.p) + '</b> al mes en 12 meses.';
    var h = '<div class="prueba">VERSIÓN DE PRUEBA · aquí ves el informe completo. Las cintas azules marcan lo que quedaría detrás del pago.</div>' +
      '<article class="inf">' +
      '<section class="hero"><p class="etq">Tu informe</p><h1>' + titulo + '</h1>' +
      '<div class="score"><div class="sc-n"><b>' + pts + '</b><span>/100</span></div><div class="sc-t"><strong>' + niv + '</strong><span>Tu capacidad actual de hacer crecer tus ingresos, según 10 hábitos.</span><div class="sc-bar"><i style="width:' + pts + '%"></i></div></div></div>' +
      '<div class="dos-k"><div class="k"><span>En 6 meses</span><b>' + dinero(f6.p) + '</b><em>entre ' + dinero(f6.c) + ' y ' + dinero(f6.a) + '</em></div><div class="k"><span>En 1 año</span><b>' + dinero(f12.p) + '</b><em>entre ' + dinero(f12.c) + ' y ' + dinero(f12.a) + '</em></div></div>' +
      '<p class="gancho">Tu freno más caro hoy es <b>' + esc(DIM[M.peor].n.toLowerCase()) + '</b>. ' + (PAGO_ACTIVO ? 'Desbloquea el informe para ver cuánto te cuesta y cómo resolverlo.' : 'Más abajo está lo que cuesta y cómo resolverlo.') + '</p></section>' +

      '<section class="blq pago">' + cinta('Parte de pago · proyección a largo plazo') + '<h2>Tu proyección a 5 años</h2><p class="lead">Tres escenarios: <b>prudente</b> si aplicas poco, <b>probable</b> si mantienes los cambios y <b>ambicioso</b> si te los tomas muy en serio. La línea punteada es lo que pasaría si todo sigue igual.</p>' +
      '<div class="tabla"><table><thead><tr><th>Plazo</th><th>Si sigues igual</th><th>Prudente</th><th class="pr">Probable</th><th>Ambicioso</th></tr></thead><tbody>' +
      M.filas.map(function (f) { var l = f.m < 12 ? f.m + ' meses' : (f.m / 12) + (f.m === 12 ? ' año' : ' años'); return '<tr><th>' + l + '</th><td>' + dinero(f.base) + '</td><td>' + dinero(f.c) + '</td><td class="pr">' + dinero(f.p) + '</td><td>' + dinero(f.a) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      grafico(M) + '<p class="nota">Ingreso mensual estimado. Franja = rango entre prudente y ambicioso.</p>' +
      (I0 > 0 ? '<p class="dato">En los próximos 12 meses ganarías unos <b>' + dinero(Math.max(0, M.extra12)) + '</b> más que si todo sigue igual (en el escenario probable).</p>' : '<p class="dato">Como hoy no tienes ingresos, la proyección arranca con un primer ingreso modesto alrededor del tercer mes.</p>') + '</section>' +

      '<section class="blq pago">' + cinta('Parte de pago · tu mapa de hábitos') + '<h2>Tu mapa de hábitos</h2><p class="lead">Cada barra es un hábito que mueve tus ingresos. Los más cortos son donde más ganas por mejorar.</p>' +
      '<div class="mapa">' + M.orden.map(function (k) { var v = Math.round(M.p[k] * 100), n = nivel(M.p[k]); return '<div class="fila ' + n + '"><span class="nm">' + DIM[k].n + '</span><span class="bar"><i style="width:' + Math.max(4, v) + '%"></i></span><span class="tg">' + (n === 'alto' ? 'Fortaleza' : n === 'medio' ? 'En desarrollo' : 'Freno') + '</span></div>'; }).join('') + '</div>' +
      '<div class="palanca"><b>Tu mayor palanca: ' + esc(DIM[M.peor].n.toLowerCase()) + '.</b> ' + (M.mejora36 > M.sin36 * 0.02 + 1 ? 'Si llevas tus 3 prioridades a nivel alto, tu ingreso mensual dentro de 3 años pasaría de unos <b>' + dinero(M.sin36) + '</b> a unos <b>' + dinero(M.con36) + '</b>.' : 'Ya estás en un nivel alto: tu trabajo ahora es sostener estos hábitos mientras subes la exigencia.') + '</div></section>' +

      '<section class="blq pago">' + cinta('Parte de pago · pasos a seguir') + '<h2>Los pasos a seguir</h2><p class="lead">Tres prioridades, en orden. No hagas las tres a la vez: termina una semana de la primera y suma la siguiente.</p>' +
      M.orden.slice(0, 3).map(function (k, idx) { var n = nivel(M.p[k]), pl = PLAN[k]; return '<div class="paso"><div class="pn">' + (idx + 1) + '</div><div class="pc"><h3>' + DIM[k].n + '</h3><p class="dg">' + (n === 'alto' ? ALTO : pl[n === 'bajo' ? 'bajo' : 'medio']) + '</p><ol class="lin"><li><b>Esta semana</b><span>' + pl.sem + '</span></li><li><b>En 30 días</b><span>' + pl.mes + '</span></li><li><b>En 90 días</b><span>' + pl.tri + '</span></li></ol></div></div>'; }).join('') +
      '<div class="semana"><h3>Tu semana tipo</h3><ul>' + semanaTipo(M).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div></section>' +

      '<section class="blq pago">' + cinta('Parte de pago · tu ideario') + '<h2>Tu ideario personal</h2><p class="lead">Diez ideas simples para ganar más dinero, ordenadas según lo que más te hace falta. <b>Empieza por las dos primeras.</b></p>' +
      M.orden.map(function (k, i) { var n = nivel(M.p[k]); return '<div class="idea' + (i < 2 ? ' top' : '') + '"><div class="in">' + (i + 1) + '</div><div><h3>' + DIM[k].idea + (i < 2 ? ' <em>empieza aquí</em>' : '') + '</h3><p>' + DIM[k].txt + '</p><p class="tu"><b>En tu caso:</b> ' + (n === 'alto' ? 'ya lo haces bien.' : n === 'medio' ? 'vas a medio camino.' : 'es un punto débil hoy.') + '</p></div></div>'; }).join('') + '</section>' +

      '<section class="blq cierre"><h2>Una pregunta para cada domingo</h2><p class="pq">«¿Lo que hice esta semana me hace más valioso, o solo me mantuvo ocupado?»</p>' +
      '<p class="aviso">Esta es una estimación orientativa construida con tus respuestas y un modelo sencillo. No es una promesa ni una asesoría financiera: lo que ganes depende de lo que hagas, de tu mercado y del azar.</p>' +
      '<div class="acc"><button class="btn" data-a="imprimir">Guardar o imprimir mi informe</button><button class="btn ghost" data-a="reiniciar">Volver a empezar</button></div></section></article>';
    $app.innerHTML = h; window.scrollTo(0, 0);
  }
  function semanaTipo(M) {
    var ofertas = M.p.EXP < 0.45 ? 2 : M.p.EXP < 0.75 ? 3 : 4, borde = M.p.BORDE < 0.45 ? 3 : 2;
    return ['<b>Lunes:</b> escribe tu única prioridad de la semana (una sola) y qué significa «terminada».', '<b>Cada día:</b> un bloque de 50 minutos de trabajo sin salida; el premio viene después.', '<b>' + borde + ' veces por semana:</b> 45 minutos practicando lo que todavía te sale mal.', '<b>' + ofertas + ' veces por semana:</b> una oferta, propuesta o cobro concreto a una persona real.', '<b>Domingo (15 min):</b> revisa tus ofertas, tus «no» y la pregunta de la semana.'];
  }
  S.local = S.local || 'CRC';
  if (!S.elegida) S.moneda = S.local;
  var yaPinto = false;
  function arrancar() { if (yaPinto) return; yaPinto = true; pintar(); }
  // País del visitante (lo da el servidor); si tarda o falla, se usa la moneda guardada o colones.
  var tmo = setTimeout(arrancar, 1500);
  fetch('/.netlify/functions/ingresos').then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.pais && !yaPinto) { S.local = monedaDe(j.pais); if (!S.elegida) S.moneda = S.local; }
  }).catch(function () {}).then(function () { clearTimeout(tmo); arrancar(); });
})();
