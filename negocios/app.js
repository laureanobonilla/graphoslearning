/* Tu ruta para hacer crecer tu negocio — gemela de «Tu ruta hacia más ingresos», pero para negocios y empresas.
 * El cuestionario cubre desde una idea hasta una empresa con equipo. La parte personalizada (palancas de crecimiento con ejemplos de su negocio,
 * fortalezas, frenos, plan y advertencias) la genera la IA en el servidor tras el pago. El puntaje de hábitos y la proyección de VENTAS
 * se calculan aquí con un modelo sencillo. */
(function () {
  'use strict';
  var PAGO_ACTIVO = true;             // cobro activo: lo personalizado se entrega solo tras pagar (PayPal)
  var KEY = 'negocios_v1', API = '/.netlify/functions/negocios';
  var $app = document.getElementById('app');

  // ---------- Moneda según el país (tipos de cambio APROXIMADOS, solo para ubicar rangos y cifras) ----------
  var TABLA = { CRC: ['₡', 445, 'Colones (₡)', ['CR']], USD: ['US$', 1, 'Dólares (US$)', ['US', 'EC', 'SV', 'PA', 'PR']], MXN: ['MX$', 18.5, 'Pesos mexicanos (MX$)', ['MX']], COP: ['COL$', 4000, 'Pesos colombianos (COL$)', ['CO']],
    CLP: ['CLP$', 950, 'Pesos chilenos (CLP$)', ['CL']], PEN: ['S/', 3.6, 'Soles (S/)', ['PE']], ARS: ['AR$', 1450, 'Pesos argentinos (AR$)', ['AR']], GTQ: ['Q', 7.7, 'Quetzales (Q)', ['GT']], HNL: ['L', 26, 'Lempiras (L)', ['HN']],
    NIO: ['C$', 36.8, 'Córdobas (C$)', ['NI']], DOP: ['RD$', 62, 'Pesos dominicanos (RD$)', ['DO']], UYU: ['$U', 40, 'Pesos uruguayos ($U)', ['UY']], BOB: ['Bs', 6.9, 'Bolivianos (Bs)', ['BO']], PYG: ['₲', 7500, 'Guaraníes (₲)', ['PY']], EUR: ['€', 0.92, 'Euros (€)', ['ES']] };
  var PAISES = { CR: 'Costa Rica', US: 'Estados Unidos', EC: 'Ecuador', SV: 'El Salvador', PA: 'Panamá', PR: 'Puerto Rico', MX: 'México', CO: 'Colombia', CL: 'Chile', PE: 'Perú', AR: 'Argentina', GT: 'Guatemala', HN: 'Honduras', NI: 'Nicaragua', DO: 'República Dominicana', UY: 'Uruguay', BO: 'Bolivia', PY: 'Paraguay', ES: 'España' };
  function monedaDe(pais) { var k = Object.keys(TABLA).filter(function (c) { return TABLA[c][3].indexOf(pais) >= 0; })[0]; return k || 'USD'; }
  function bonito(x, lista) { var e = Math.pow(10, Math.floor(Math.log(x) / Math.LN10)), m = x / e, mejor = lista[0]; lista.forEach(function (c) { if (Math.abs(c - m) < Math.abs(mejor - m)) mejor = c; }); return mejor * e; }
  var CACHE_M = {};
  function mon(code) {
    if (CACHE_M[code]) return CACHE_M[code];
    var t = TABLA[code], r = t[1], L = [1, 1.2, 1.5, 1.8, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10], T = [];
    [1500, 4000, 8000, 15000, 30000, 60000].forEach(function (u, i) { var v = bonito(u * r, L); if (i && v <= T[i - 1]) v = bonito(T[i - 1] * 1.3, L); if (i && v <= T[i - 1]) v = T[i - 1] * 1.5; T.push(v); });
    var f = function (n) { return t[0] + grupos(n); }, mid = function (a, b) { return Math.round((a + b) / 2); };
    var rangos = [[0, 'Todavía no vendo', 0], [mid(0, T[0]), 'Menos de ' + f(T[0]), 0]];
    for (var i = 0; i < 5; i++) rangos.push([mid(T[i], T[i + 1]), f(T[i]) + ' a ' + f(T[i + 1]), T[i]]);
    rangos.push([Math.round(T[5] * 1.25), 'Más de ' + f(T[5]), T[5]]);
    var metas = T.map(function (v) { return [v, f(v) + ' al mes']; }); metas.push([Math.round(T[5] * 1.6), 'Más de ' + f(Math.round(T[5] * 1.4)) + ' al mes']);
    return (CACHE_M[code] = { sim: t[0], nombre: t[2], paso: bonito(r * 25, [1, 2, 5, 10]), inicio: bonito(1500 * r, L), rangos: rangos, metas: metas, nom: t[2].replace(/ \(.*\)/, '') });
  }

  // ---------- Opciones del perfil (la parte numérica va en el 2.º valor cuando alimenta el modelo) ----------
  var TIENE = ['Sí, mi negocio ya vende (desde hace más de 1 año)', 'Sí, ya vende, pero lo empecé hace menos de 1 año', 'No: todavía no tengo un negocio que venda'];
  var TIPO = [['Vendo productos (tienda, comercio, distribución)', 1.0], ['Ofrezco servicios profesionales o técnicos', 1.1], ['Restaurante, cafetería o comida', 0.9], ['Produzco o fabrico algo', 1.0], ['Agricultura, ganadería o agroindustria', 0.9], ['Turismo, hospedaje o eventos', 0.95],
    ['Salud, belleza o bienestar', 1.05], ['Educación o capacitación', 1.05], ['Tecnología o negocio digital', 1.15], ['Construcción, inmobiliaria o transporte', 1.0], ['Otro tipo de negocio', 1.0]];
  var ETAPA = [['Es solo una idea: todavía no vendo', 0.7], ['Recién empiezo (menos de 1 año)', 0.9], ['Entre 1 y 3 años', 1.05], ['Entre 3 y 10 años', 1.05], ['Más de 10 años', 0.95], ['Está pasando por una crisis o va cayendo', 0.75]];
  var TAM = [['Solo yo', 0.9], ['2 o 3 personas', 1.0], ['De 4 a 10 personas', 1.1], ['De 11 a 50 personas', 1.15], ['Más de 50 personas', 1.15]];
  var FORMAL = [['Formalizado y facturo con regularidad', 1.05], ['Formalizado, pero facturo poco de lo que vendo', 1.0], ['Informal por ahora', 0.92]];
  var ZONA = ['Ciudad grande', 'Ciudad mediana o pueblo', 'Zona rural o turística'];
  var EXPE = ['Estoy empezando en este rubro', 'Entre 1 y 3 años en el rubro', 'Entre 3 y 10 años en el rubro', 'Más de 10 años en el rubro'];
  var PLAZO = ['Necesito resultados ya: en las próximas semanas', 'Puedo esperar 2 o 3 meses', 'Puedo esperar de 3 a 6 meses', 'Puedo esperar de 6 a 12 meses', 'Puedo esperar más de un año, sin presión'];
  var OBJ = ['Vender más', 'Ganar más con lo que ya vendo (mejores precios y márgenes)', 'Ordenar mis números y mi caja', 'Salir de deudas o de una mala racha', 'Dejar de depender de mí para todo', 'Abrir otro local, línea o sucursal', 'Llegar a mercados nuevos o vender en línea', 'Prepararlo para venderlo, heredarlo o delegarlo'];
  var MARGEN = [['Estoy perdiendo dinero', 0.8], ['No sé cuánto me queda', 0.9], ['Queda menos del 10% de lo que vendo', 0.95], ['Entre el 10% y el 20%', 1.0], ['Entre el 20% y el 35%', 1.08], ['Más del 35%', 1.12]];
  var MARG_PCT = [null, null, 0.06, 0.15, 0.27, 0.4];
  var CAJA = [['Me sobra caja y tengo reservas', 1.05], ['Cubro mis gastos con tranquilidad', 1.0], ['Voy justo cada mes', 0.95], ['A veces no alcanzo a pagar todo a tiempo', 0.9], ['Dependo de préstamos o de dinero personal para operar', 0.85]];
  var RESERVA = ['No tengo reserva', 'Menos de 1 mes de gastos del negocio', 'Entre 1 y 3 meses de gastos', 'Entre 3 y 6 meses de gastos', 'Más de 6 meses de gastos'];
  var DEUDA = ['No tengo deudas del negocio', 'Tengo deudas manejables', 'Tengo deudas que pesan', 'Tengo deudas que me ahogan'];
  var HOGAR = ['Es mi único ingreso', 'Es la mayor parte de mi ingreso', 'Es una parte de mi ingreso', 'Es un complemento'];
  var CLIENTES = ['Personas (consumidor final)', 'Otras empresas', 'Instituciones o gobierno', 'Turistas o extranjeros', 'Distribuidores o revendedores'];
  var DEPEND = ['Ningún cliente pesa más del 10% de mis ventas', 'Mi cliente más grande es entre el 10% y el 30%', 'Mi cliente más grande es entre el 30% y el 60%', 'Dependo de uno o dos clientes (más del 60%)', 'Todavía no tengo clientes'];
  var CANALES = ['Local o punto de venta físico', 'Redes sociales', 'WhatsApp', 'Sitio web o tienda en línea', 'Marketplaces (Amazon, Mercado Libre y similares)', 'Vendedores, distribuidores o representantes', 'Recomendaciones y boca a boca', 'Licitaciones o contratos con empresas', 'Ferias y eventos'];
  var REC = [['Casi todos mis clientes llegan por recomendación', 3], ['Con frecuencia', 2], ['De vez en cuando', 1], ['Casi nunca', 0]];
  var REDES = [['Vendo con regularidad por redes o en línea', 3], ['Publico seguido, pero vendo poco por ahí', 1.5], ['Publico de vez en cuando', 1], ['Casi no publico', 0.5], ['No uso redes para el negocio', 0]];
  var HORAS = [['Menos de 20 horas a la semana', 0.8], ['Entre 20 y 40 horas', 0.95], ['Entre 40 y 55 horas', 1.05], ['Entre 55 y 70 horas', 1.0], ['Más de 70 horas: vivo para el negocio', 0.9], ['Cambia mucho de una semana a otra', 0.95]];
  var RECURSOS = ['Local propio o bien ubicado', 'Vehículo o transporte', 'Equipo o maquinaria', 'Marca conocida o registrada', 'Sitio web o tienda en línea', 'Base de clientes (lista de contactos o WhatsApp)', 'Contactos clave en la industria', 'Proveedores confiables y con crédito', 'Permisos o certificaciones', 'Software de gestión (facturación, inventario, contabilidad)', 'Un equipo que funciona', 'Redes con audiencia'];
  var RIESGO = [['Nada: solo quiero mejoras sin gastar', 0.95], ['Un poco: una inversión pequeña', 1.0], ['Algo: invierto si veo que vale la pena', 1.05], ['Bastante: acepto riesgo por crecer más', 1.1]];
  var PREF = ['Vender y negociar', 'Producir u operar', 'Administrar y trabajar con números', 'Crear o innovar', 'Atender a las personas', 'Liderar equipos'];
  var OBST = ['Me faltan clientes', 'Mis costos son muy altos', 'Me falta capital o crédito', 'Hay mucha competencia o bajan los precios', 'Trámites, permisos e impuestos', 'Dependo de mí para todo', 'Conseguir o retener personal', 'No tengo claros mis números', 'Me falta tiempo', 'Me da miedo invertir', 'No sé usar redes o tecnología', 'Los clientes pagan tarde o no pagan'];

  // ---------- Hábitos (puntúan; no hay respuestas buenas ni malas para el usuario) ----------
  var DIM = {
    VEN: { n: 'Salir a buscar clientes', w: 0.12, idea: 'Las ventas no llegan solas', txt: 'Muchos negocios esperan a que el cliente llegue. Los que crecen tienen una rutina semanal de buscar, ofrecer y dar seguimiento, aunque no tengan ganas ni muchos clientes. Se entrena como cualquier hábito.' },
    PRE: { n: 'Precios y márgenes', w: 0.11, idea: 'Vender más no es ganar más', txt: 'Subir las ventas con precios que no cubren bien tus costos solo agranda el problema. Saber cuánto te queda por cada producto o servicio y ajustar precios, descuentos y mezcla de ventas suele aumentar la utilidad más rápido que vender más.' },
    NUM: { n: 'Números claros', w: 0.11, idea: 'Lo que no se mide no se corrige', txt: 'Saber cuánto vendes, cuánto gastas, cuánto te queda y cuánto debes cada mes es lo que permite decidir con calma. No hace falta un contador de lujo: hace falta una hoja o una app y el hábito de revisarla.' },
    CLI: { n: 'Clientes que vuelven y te recomiendan', w: 0.10, idea: 'Un cliente satisfecho vale más que diez nuevos', txt: 'Conseguir un cliente nuevo cuesta mucho más que lograr que uno actual compre otra vez. Preguntar cómo les fue, resolver rápido y pedir recomendaciones convierte a tus clientes en tu equipo de ventas.' },
    ENF: { n: 'Oferta clara y enfoque', w: 0.08, idea: 'Di bien a quién sirves y qué te hace distinto', txt: 'Cuando intentas venderle de todo a todos, nadie recuerda por qué elegirte. Una oferta clara (para quién, qué resuelve, por qué tú) facilita vender y cobrar bien; y decir que no a lo que no deja ganancia libera tiempo.' },
    SIS: { n: 'Procesos y que no dependa de ti', w: 0.10, idea: 'Un negocio que se detiene si tú paras es un empleo', txt: 'Si todo pasa por ti, el negocio no puede crecer más que tus horas y tu energía. Escribir cómo se hace lo importante (vender, entregar, cobrar) y repartirlo te devuelve tiempo y le da valor al negocio.' },
    EQU: { n: 'Equipo y delegación', w: 0.07, idea: 'Delegar es parte del trabajo', txt: 'Delegar no es perder control: es decidir en qué vale más tu hora. Con instrucciones claras, metas simples y confianza, un equipo pequeño (o un aliado externo) sostiene lo operativo mientras tú vendes, mejoras o descansas.' },
    MAR: { n: 'Visibilidad y marketing', w: 0.10, idea: 'Que te encuentren y te recuerden', txt: 'Un buen negocio que nadie ve, no vende. Una presencia sencilla y constante (WhatsApp, redes, Google, recomendaciones), con ejemplos reales, precios claros y una forma fácil de comprar, hace más que un gran gasto en publicidad.' },
    APR: { n: 'Probar y mejorar', w: 0.06, idea: 'Prueba cosas pequeñas con frecuencia', txt: 'Los mercados cambian. Probar una mejora pequeña cada mes (un producto, un precio, un canal) y quedarte con lo que funciona te mantiene un paso adelante sin apostar todo de una vez.' },
    CAJ: { n: 'Caja y reserva', w: 0.07, idea: 'La caja es el oxígeno del negocio', txt: 'Muchos negocios rentables quiebran por falta de caja, no de ventas. Separar tus gastos de los del negocio, cobrar a tiempo y tener una reserva de uno a tres meses de gastos te da calma para decidir bien.' },
    ESC: { n: 'Ventas que se repiten', w: 0.08, idea: 'Busca ventas que se repitan solas', txt: 'Si cada mes empiezas de cero, el negocio es frágil. Suscripciones, contratos, paquetes, mantenimiento o clientes frecuentes dan una base que se repite y hace predecible tu año.' }
  };
  var PLAN = {
    VEN: { bajo: 'Esperas a que los clientes lleguen, y eso deja las ventas en manos del azar.', medio: 'Vendes, pero sin una rutina fija de búsqueda y seguimiento.',
      sem: 'Haz una lista de 10 personas o empresas que podrían comprarte y contacta a 3 con una oferta concreta.', mes: 'Meta: 4 contactos nuevos por semana y seguimiento a cada cotización a los 3 días. Anota los resultados.', tri: 'Quédate con el canal que más vendió, duplica el esfuerzo ahí y deja los que no dieron nada.' },
    PRE: { bajo: 'No conoces bien lo que te queda por venta, así que fijas precios a ojo.', medio: 'Conoces algunos números, pero cedes en el precio con facilidad.',
      sem: 'Calcula el costo real y el margen de tus 3 productos o servicios más vendidos.', mes: 'Sube entre 5% y 10% el precio de lo que menos depende del precio y mide cuántos clientes se van.', tri: 'Arma paquetes o niveles de precio (básico, estándar, completo) y reduce los descuentos sueltos.' },
    NUM: { bajo: 'Manejas el negocio sin ver los números, y las decisiones se vuelven corazonadas.', medio: 'Miras los números, pero sin rutina y mezclados con tus gastos personales.',
      sem: 'Abre una cuenta o un registro aparte para el negocio y anota las ventas y los gastos de esta semana.', mes: 'Cierra el mes con un resumen simple: ventas, gastos, utilidad y deudas. Hazlo siempre el mismo día.', tri: 'Ponte un sueldo fijo desde el negocio y revisa tus costos fijos: elimina o negocia dos.' },
    CLI: { bajo: 'Dependes casi siempre de clientes nuevos, que son los más caros de conseguir.', medio: 'Tienes clientes que repiten, pero no los cuidas ni les pides recomendaciones.',
      sem: 'Escríbele a 5 clientes recientes para saber cómo les fue y agradecerles.', mes: 'Pídele una recomendación o reseña a cada cliente satisfecho y ofrécele algo por traer a alguien.', tri: 'Crea una razón para volver: paquete, membresía, recordatorio o promoción para clientes actuales.' },
    ENF: { bajo: 'Intentas servir a todos y por eso compites sobre todo por precio.', medio: 'Tienes una idea de tu cliente ideal, pero no se nota en tu forma de vender.',
      sem: 'Escribe en una frase: para quién es tu negocio, qué resuelve y por qué te eligen.', mes: 'Identifica el 20% de productos o clientes que más ganancia dejan y dales prioridad en tu tiempo.', tri: 'Deja de ofrecer lo que consume tiempo y no deja ganancia, o súbele el precio.' },
    SIS: { bajo: 'Todo depende de ti: si te detienes, el negocio se detiene.', medio: 'Parte del negocio funciona sin ti, pero lo importante aún pasa por ti.',
      sem: 'Anota las 5 tareas repetitivas que más tiempo te quitan.', mes: 'Escribe en una página cómo se hace la más importante y entrégala a quien pueda hacerla.', tri: 'Prueba una semana sin intervenir en esas tareas y corrige lo que falle.' },
    EQU: { bajo: 'Haces todo tú, y eso limita cuánto puede crecer el negocio.', medio: 'Delegas, pero revisas demasiado o sin metas claras.',
      sem: 'Elige UNA tarea para delegar o tercerizar (cobros, redes, entregas, contabilidad).', mes: 'Define para esa tarea qué debe lograrse, para cuándo y cómo lo vas a medir.', tri: 'Si tienes equipo, dale una meta sencilla y un incentivo; si estás solo, evalúa un ayudante por horas.' },
    MAR: { bajo: 'Pocos saben que existes, y un buen negocio invisible vende poco.', medio: 'Te muestras a ratos, sin constancia ni un objetivo.',
      sem: 'Actualiza tu perfil de Google, WhatsApp Business o tus redes con fotos, precios y cómo comprar.', mes: 'Publica 3 veces por semana ejemplos reales: trabajos terminados, clientes, procesos.', tri: 'Pon a funcionar un canal que se pueda repetir: alianza, referidos, anuncios pequeños medidos o contenido.' },
    APR: { bajo: 'Haces las cosas igual que siempre, y el mercado cambia sin avisar.', medio: 'Pruebas de vez en cuando, pero sin medir qué funcionó.',
      sem: 'Elige una mejora pequeña para probar este mes y define cómo sabrás si funcionó.', mes: 'Haz una prueba por mes (precio, oferta, canal) y anota el resultado.', tri: 'Habla con 5 clientes y con 2 dueños de negocios parecidos; lleva 3 ideas a la práctica.' },
    CAJ: { bajo: 'Tu caja es frágil: un imprevisto podría ponerte en aprietos.', medio: 'Cubres lo normal, pero no tienes reserva ni control de lo que te deben.',
      sem: 'Haz una lista de lo que te deben y cobra la deuda más antigua esta semana.', mes: 'Pide adelanto o pago contra entrega en las ventas nuevas y define plazos claros de crédito.', tri: 'Aparta cada mes un porcentaje de las ventas hasta cubrir un mes de gastos del negocio, y luego tres.' },
    ESC: { bajo: 'Cada mes empiezas de cero, y eso hace tu año imprevisible.', medio: 'Tienes algo recurrente, pero es poco frente al total.',
      sem: 'Identifica qué clientes compran con regularidad y qué se les podría ofrecer de forma periódica.', mes: 'Crea una oferta recurrente sencilla (mantenimiento, suscripción, paquete mensual) y ofrécela a 5 clientes.', tri: 'Apunta a que entre 20% y 30% de tus ventas vengan de pedidos o contratos que se repiten.' }
  };
  var ALTO = 'Es una de tus fortalezas. Mantenla y cuida que no se afloje cuando el negocio crezca.';

  // ---------- Preguntas de hábitos: [dimensión, texto, [[opción, puntos 0-3]…]] ----------
  var R = [
    ['VEN', 'En el último mes, ¿cuántas veces saliste a buscar clientes nuevos (visitas, llamadas, mensajes, propuestas)?', [['Más de 20 veces', 3], ['Entre 10 y 20 veces', 2.5], ['Entre 5 y 9 veces', 2], ['Entre 1 y 4 veces', 1], ['Ninguna: espero a que lleguen', 0]]],
    ['VEN', 'Cuando alguien pide un precio y no compra, ¿qué haces?', [['Le doy seguimiento en unos días y anoto qué pasó', 3], ['Le escribo una vez más', 2], ['Espero a que regrese', 1], ['Lo olvido', 0.5], ['No llevo registro de quién pidió precio', 0]]],
    ['PRE', '¿Sabes cuánto te queda de ganancia por cada producto o servicio que vendes?', [['Sí, de cada uno, con costos reales', 3], ['De los principales', 2.5], ['Tengo una idea aproximada', 1.5], ['Solo sé el precio al que vendo', 1], ['No lo sé', 0]]],
    ['PRE', '¿Cuándo fue la última vez que subiste tus precios?', [['En los últimos 12 meses', 3], ['Hace entre 1 y 2 años', 2.5], ['Hace más de 2 años', 1.5], ['No los he subido, aunque mis costos sí subieron', 0.5], ['Nunca: temo perder clientes', 0]]],
    ['NUM', '¿Con qué frecuencia revisas tus números (ventas, gastos, utilidad)?', [['Cada semana', 3], ['Cada mes, con un resumen ordenado', 2.5], ['Cada mes, rápido y a ojo', 2], ['Solo cuando hay problemas', 1], ['Casi nunca', 0]]],
    ['NUM', 'Los gastos del negocio y tus gastos personales…', [['Están completamente separados (cuentas y registros)', 3], ['Están separados en lo importante', 2.5], ['Los mezclo, pero llevo la cuenta', 1.5], ['Los mezclo y no llevo cuenta', 0.5], ['No sé cuánto sale de cada lado', 0]]],
    ['CLI', '¿Qué parte de tus ventas viene de clientes que ya te habían comprado?', [['Más del 60%', 3], ['Entre el 40% y el 60%', 2.5], ['Entre el 20% y el 40%', 2], ['Menos del 20%', 1], ['No lo sé', 0.5]]],
    ['CLI', 'Cuando un cliente se queja…', [['Lo atiendo de inmediato, lo resuelvo y pregunto cómo mejorar', 3], ['Lo resuelvo, pero tardo', 2.5], ['Me cuesta y a veces me pongo a la defensiva', 1.5], ['Prefiero evitarlo', 0.5], ['Casi no me entero de las quejas', 1]]],
    ['ENF', 'Si te preguntan en una frase para quién es tu negocio y por qué te eligen a ti…', [['Lo respondo claro y mis clientes dirían lo mismo', 3], ['Lo respondo, pero no sé si me eligen por eso', 2], ['Digo que le sirvo a todo el mundo', 1], ['Compito sobre todo por precio', 0.5], ['No lo tengo claro', 0]]],
    ['SIS', '¿Qué pasaría si te ausentaras dos semanas?', [['El negocio seguiría casi igual', 3], ['Funcionaría, pero con llamadas mías', 2], ['Lo básico seguiría; lo importante se detendría', 1], ['Se detendría casi todo', 0.5], ['No puedo ausentarme ni un día', 0]]],
    ['SIS', '¿Tienes escrito cómo se hace lo importante (vender, entregar, cobrar, atender)?', [['Sí, y el equipo lo usa', 3], ['Sí, pero a medias', 2], ['Está en mi cabeza, pero ya se lo he explicado a otros', 1.5], ['Solo está en mi cabeza', 0.5], ['Cada vez se hace distinto', 0]]],
    ['EQU', 'Cuando alguien de tu equipo (o un proveedor) debe hacer algo importante…', [['Delego con claridad: qué, para cuándo y cómo se mide', 3], ['Delego, pero reviso demasiado', 2], ['Doy instrucciones sueltas', 1.5], ['Prefiero hacerlo yo', 1], ['Trabajo solo y no tengo a quién delegar', 1]]],
    ['MAR', '¿Con qué constancia muestras tu negocio (redes, WhatsApp, Google, alianzas, volantes)?', [['Cada semana, con un plan', 3], ['Varias veces al mes', 2.5], ['Cuando tengo tiempo', 1.5], ['Muy rara vez', 0.5], ['Nunca', 0]]],
    ['MAR', 'Si alguien busca tu negocio en Google o en redes, ¿qué encuentra?', [['Información clara, fotos, precios y cómo comprar', 3], ['Algo básico', 2], ['Información vieja o incompleta', 1], ['Casi nada', 0.5], ['No lo sé', 0]]],
    ['APR', 'En los últimos 6 meses, ¿qué has probado de nuevo (producto, precio, canal, forma de vender)?', [['Varias pruebas pequeñas y me quedé con lo que funcionó', 3], ['Una prueba importante', 2.5], ['Cosas pequeñas, sin medirlas', 1.5], ['Casi nada', 0.5], ['Hago todo igual que siempre', 0]]],
    ['CAJ', 'Si mañana llega un gasto fuerte e inesperado…', [['Lo cubro con la reserva del negocio', 3], ['Lo cubro, pero quedo muy justo', 2], ['Tendría que pedir prestado', 1], ['No lo podría pagar', 0], ['Ya vivo en esa situación', 0]]],
    ['CAJ', 'Tus clientes te pagan…', [['Al contado o por adelantado', 3], ['Hasta en 30 días y casi siempre a tiempo', 2.5], ['A crédito, con atrasos frecuentes', 1], ['Muchos tardan mucho o no pagan', 0], ['Aún no vendo', 1.5]]],
    ['ESC', '¿Qué parte de tus ventas se repite sola cada mes (contratos, suscripciones, clientes fijos)?', [['Más de la mitad', 3], ['Entre el 30% y el 50%', 2.5], ['Entre el 10% y el 30%', 2], ['Menos del 10%', 1], ['Ninguna', 0]]]
  ];
  var NINGUNA = 'Ninguna de estas me describe';

  // ---------- Pasos del cuestionario ----------
  // tipo: uno | multi | texto | moneda | rasgo.  `ops` puede ser función (depende de la moneda o de respuestas previas).
  var PASOS = (function () {
    var p = [], L = function (a) { return a.map(function (x) { return Array.isArray(x) ? x[0] : x; }); };
    function add(o) { p.push(o); }
    function yaVende() { return val('etapa') !== 0; }
    add({ id: 'tiene', sec: 'Tu negocio', tipo: 'uno', q: '¿Tienes un negocio que ya vende?', sub: 'Esta herramienta es para hacer crecer un negocio que ya existe, desde un emprendimiento pequeño hasta una empresa con equipo. No sirve para crear uno desde cero.', ops: function () { return TIENE; } });
    add({ id: 'tipo', sec: 'Tu negocio', tipo: 'multi', q: '¿Qué tipo de negocio tienes?', sub: 'Elige hasta 2 si combinas dos actividades.', ops: function () { return L(TIPO); }, max: 2 });
    add({ id: 'etapa', sec: 'Tu negocio', tipo: 'uno', off: 2, q: '¿En qué etapa está tu negocio?', si: function () { return val('tiene') === 0; }, ops: function () { return L(ETAPA).slice(2); } });
    add({ id: 'tam', sec: 'Tu negocio', tipo: 'uno', q: '¿Cuántas personas trabajan en él, contándote a ti?', ops: function () { return L(TAM); } });
    add({ id: 'formal', sec: 'Tu negocio', tipo: 'uno', q: '¿Cómo está formalizado?', sub: 'No cambia tu puntaje; sirve para que las ideas sean posibles en tu caso.', ops: function () { return L(FORMAL); } });
    add({ id: 'zona', sec: 'Tu negocio', tipo: 'uno', q: '¿Dónde está?', ops: function () { return ZONA; } });
    add({ id: 'exper', sec: 'Tu negocio', tipo: 'uno', q: '¿Cuánta experiencia tienes tú en este rubro?', ops: function () { return EXPE; } });
    add({ id: 'sabe', sec: 'Tu negocio', tipo: 'texto', q: 'Cuéntanos con tus palabras: ¿qué vendes o qué haces, y a quién?', sub: 'Dos o tres frases bastan. Es opcional, pero mejora mucho lo que te propondremos.' });
    add({ id: 'moneda', sec: 'Tu meta', tipo: 'moneda', q: '¿En qué moneda piensas las ventas de tu negocio?' });
    add({ id: 'meta', sec: 'Tu meta', tipo: 'uno', q: '¿Cuánto necesitas vender al mes para estar tranquilo/a?', sub: 'Ventas totales del negocio, antes de gastos. Piensa en el nivel donde pagas todo y vives sin apuros, no en el máximo que soñarías.', ops: function () { return mon(S.moneda).metas.map(function (x) { return x[1]; }); } });
    add({ id: 'sueno', sec: 'Tu meta', tipo: 'uno', q: '¿Y cuánto te gustaría vender al mes si todo saliera muy bien?', sub: 'Elige un monto mayor al anterior; si ya elegiste el más alto, deja el mismo.', ops: function () { return mon(S.moneda).metas.map(function (x) { return x[1]; }); } });
    add({ id: 'plazo', sec: 'Tu meta', tipo: 'uno', q: '¿Cuánto tiempo puedes esperar para ver los primeros resultados?', sub: 'Es lo que tu situación permite, no lo que desearías. Con esto elegimos entre mejoras rápidas y otras que tardan más pero rinden más.', ops: function () { return PLAZO; } });
    add({ id: 'objetivo', sec: 'Tu meta', tipo: 'multi', q: '¿Qué quieres lograr con tu negocio?', sub: 'Elige todo lo que te interese.', ops: function () { return OBJ; }, max: 8 });
    add({ id: 'ventas', sec: 'Tus números hoy', tipo: 'uno', q: '¿Cuánto vende hoy tu negocio al mes, en promedio?', sub: 'Ventas totales, antes de gastos. Un aproximado sirve. Es opcional: si prefieres no decirlo, lo estimamos a partir de tu meta.', si: yaVende, ops: function () { return mon(S.moneda).rangos.map(function (x) { return x[1]; }).concat(['Prefiero no decirlo']); } });
    add({ id: 'margen', sec: 'Tus números hoy', tipo: 'uno', q: 'De lo que vendes, ¿cuánto te queda como ganancia después de pagar todos los gastos?', si: yaVende, ops: function () { return L(MARGEN); } });
    add({ id: 'caja', sec: 'Tus números hoy', tipo: 'uno', q: '¿Cómo está la caja del negocio?', ops: function () { return L(CAJA); } });
    add({ id: 'reserva', sec: 'Tus números hoy', tipo: 'uno', q: '¿Cuánta reserva de dinero tiene el negocio?', ops: function () { return RESERVA; } });
    add({ id: 'deuda', sec: 'Tus números hoy', tipo: 'uno', q: '¿Qué tanto pesan las deudas del negocio?', ops: function () { return DEUDA; } });
    add({ id: 'hogar', sec: 'Tus números hoy', tipo: 'uno', q: '¿Qué tanto depende tu hogar de lo que deja el negocio?', ops: function () { return HOGAR; } });
    add({ id: 'clientes', sec: 'Tus clientes y ventas', tipo: 'multi', q: '¿Quiénes son tus clientes?', ops: function () { return CLIENTES; }, ninguna: 'Todavía no tengo clientes', max: 5 });
    add({ id: 'depend', sec: 'Tus clientes y ventas', tipo: 'uno', q: '¿Qué tanto pesa tu cliente más grande en tus ventas?', ops: function () { return DEPEND; } });
    add({ id: 'canales', sec: 'Tus clientes y ventas', tipo: 'multi', q: '¿Por dónde vendes hoy?', ops: function () { return CANALES; }, ninguna: 'Todavía no vendo', max: 9 });
    add({ id: 'rec', sec: 'Tus clientes y ventas', tipo: 'uno', q: '¿Qué tan seguido te llegan clientes por recomendación?', ops: function () { return L(REC); } });
    add({ id: 'redes', sec: 'Tus clientes y ventas', tipo: 'uno', q: '¿Cómo usas las redes sociales y lo digital para tu negocio?', ops: function () { return L(REDES); } });
    add({ id: 'horas', sec: 'Tu tiempo y tus recursos', tipo: 'uno', q: '¿Cuántas horas a la semana le dedicas tú al negocio?', ops: function () { return L(HORAS); } });
    add({ id: 'recursos', sec: 'Tu tiempo y tus recursos', tipo: 'multi', q: '¿Con qué cuenta hoy tu negocio?', ops: function () { return RECURSOS; }, ninguna: 'No tengo ninguno de estos', max: 12 });
    add({ id: 'riesgo', sec: 'Tu tiempo y tus recursos', tipo: 'uno', q: '¿Cuánto estás dispuesto/a a invertir o arriesgar para crecer?', ops: function () { return L(RIESGO); } });
    R.forEach(function (r, i) { add({ id: 'r' + i, sec: 'Cómo manejas el negocio (sin respuestas buenas ni malas)', tipo: 'rasgo', dim: r[0], q: r[1], ops: r[2], idx: i }); });
    add({ id: 'dif', sec: 'Lo que te frena', tipo: 'texto', q: '¿Qué haces mejor que tu competencia?', sub: 'Opcional. Lo que tus clientes te dicen o lo que te hace especial.' });
    add({ id: 'idea', sec: 'Lo que te frena', tipo: 'texto', q: '¿Tienes alguna idea para hacer crecer tu negocio que no te hayas atrevido a probar?', sub: 'Opcional.' });
    add({ id: 'pref', sec: 'Lo que te frena', tipo: 'multi', q: '¿Qué parte del negocio disfrutas más?', sub: 'Elige todo lo que te guste.', ops: function () { return PREF; }, max: 6 });
    add({ id: 'obst', sec: 'Lo que te frena', tipo: 'multi', q: '¿Qué es lo que más frena hoy a tu negocio? Elige hasta 2.', ops: function () { return OBST; }, max: 2 });
    return p;
  })();

  function pasos() { return PASOS.filter(function (s) { return !s.si || s.si(); }); }

  // ---------- Estado ----------
  var S = { paso: 0, moneda: 'CRC', local: 'CRC', elegida: false, pais: '', a: {}, ro: {}, ia: null, sinIA: false, sid: '', precio: '', firma: '', paid: false };
  try { var g = JSON.parse(localStorage.getItem(KEY) || 'null'); if (g && g.v === 1 && g.s) S = g.s; } catch (e) {}
  ['tipo', 'objetivo'].forEach(function (k) { if (typeof S.a[k] === 'number') S.a[k] = [S.a[k]]; });
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, s: S })); } catch (e) {} }
  function reiniciar() { S = { empezo: true, paso: 0, moneda: S.moneda, local: S.local, elegida: S.elegida, pais: S.pais, a: {}, ro: {}, ia: null, sinIA: false, sid: '', precio: '', firma: '', paid: false }; guardar(); pintar(); }

  function aid() { try { var a = localStorage.getItem('negocios_aid'); if (!a) { a = (self.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, ''); localStorage.setItem('negocios_aid', a); } return a; } catch (e) { return null; } }
  function esYo() { try { if (/[?&]yo=1\b/.test(location.search)) localStorage.setItem('negocios_yo', '1'); if (/[?&]yo=0\b/.test(location.search)) localStorage.removeItem('negocios_yo'); return localStorage.getItem('negocios_yo') === '1'; } catch (e) { return false; } }
  function track(evento, extra) { try { fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ accion: 'evento', evento: evento, sid: S.sid || undefined, aid: aid(), yo: esYo(), wd: !!navigator.webdriver }, extra || {})), keepalive: true }); } catch (e) {} }
  function respTxt(s) {
    if (s.tipo === 'texto') return ['(texto de ' + String(S.a[s.id] || '').length + ' caracteres)'];
    if (s.tipo === 'moneda') return [mon(S.moneda).nombre];
    if (s.tipo === 'rasgo') { var o = s.ops[S.ro[s.id]]; return [o ? o[0] : NINGUNA]; }
    var ops = s.ops(), v = S.a[s.id];
    if (s.tipo === 'multi') return (v || []).map(function (i) { return i === -1 ? s.ninguna : ops[i]; });
    return v >= 0 && ops[v] != null ? [ops[v]] : [];
  }
  // ---------- Utilidades ----------
  function grupos(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dinero(n) { var c = mon(S.moneda), r = Math.round(n / c.paso) * c.paso; return c.sim + grupos(r); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function barajar(arr, sem) { var a = arr.map(function (x, i) { return [x, (Math.imul((i + 1) * 7 + sem * 131, 2654435761) >>> 7) % 9973]; }); a.sort(function (x, y) { return x[1] - y[1]; }); return a.map(function (x) { return x[0]; }); }
  function val(id) { return S.a[id]; }
  function etiqueta(lista, id) { var i = val(id); if (i == null || i < 0) return ''; var o = lista[i]; return Array.isArray(o) ? o[0] : o; }
  function etiquetas(lista, id) { return (val(id) || []).filter(function (i) { return i >= 0; }).map(function (i) { return Array.isArray(lista[i]) ? lista[i][0] : lista[i]; }); }

  // ---------- Cálculo ----------
  function nivel(p) { return p >= 0.75 ? 'alto' : p >= 0.45 ? 'medio' : 'bajo'; }
  function puntajes() {
    var sum = {}, cnt = {};
    PASOS.forEach(function (s) { if (s.tipo !== 'rasgo') return; var v = S.a[s.id]; if (v == null || v < 0) return; sum[s.dim] = (sum[s.dim] || 0) + v; cnt[s.dim] = (cnt[s.dim] || 0) + 1; });
    var out = {}; Object.keys(DIM).forEach(function (k) { out[k] = cnt[k] ? sum[k] / (cnt[k] * 3) : 0.5; });
    var rec = val('rec') != null && val('rec') >= 0 ? REC[val('rec')][1] : 1, redes = val('redes') != null && val('redes') >= 0 ? REDES[val('redes')][1] : 1;
    out.CLI = Math.min(1, 0.75 * out.CLI + 0.25 * rec / 3);
    out.MAR = Math.min(1, 0.75 * out.MAR + 0.25 * redes / 3);
    return out;
  }
  function total(p) { return Object.keys(DIM).reduce(function (s, k) { return s + DIM[k].w * p[k]; }, 0); }
  function fac(lista, id, def) { var i = val(id); return lista[i != null && i >= 0 ? i : def][1]; }
  function factores() {
    var tp = (val('tipo') || []).filter(function (i) { return i >= 0; }), t = tp.length ? tp.reduce(function (a, i) { return a + TIPO[i][1]; }, 0) / tp.length : 1, rec = (val('recursos') || []).filter(function (i) { return i >= 0; }).length;
    return t * fac(ETAPA, 'etapa', 2) * fac(TAM, 'tam', 1) * fac(FORMAL, 'formal', 1) * fac(MARGEN, 'margen', 3) * fac(CAJA, 'caja', 1) * fac(RIESGO, 'riesgo', 1) * fac(HORAS, 'horas', 1) * (0.92 + 0.02 * Math.min(8, rec));
  }
  function tasa(q, esc) { var g = (0.004 + 0.019 * q) * factores() + 0.004 * esc; return Math.max(0.002, Math.min(0.045, g)); }
  function ingresoSaltado() { var i = val('ventas'); return i != null && i >= mon(S.moneda).rangos.length; }
  function ingresoHoy() { var i = val('ventas'); if (val('etapa') === 0) return 0; if (ingresoSaltado()) return Math.round(metaVal() * 0.55); return i != null && i >= 0 ? mon(S.moneda).rangos[i][0] : 0; }
  function suenoVal() { var i = val('sueno'); return i != null && i >= 0 ? mon(S.moneda).metas[i][0] : 0; }
  function metaVal() { var i = val('meta'); return i != null && i >= 0 ? mon(S.moneda).metas[i][0] : 0; }
  function margenPct() { var i = val('margen'); return i != null && i >= 0 ? MARG_PCT[i] : null; }
  function ruta(g, meses, I0) {
    var cfg = mon(S.moneda), v = I0 > 0 ? I0 : 0, tope = (I0 > 0 ? I0 : cfg.inicio) * 6;
    for (var t = 1; t <= meses; t++) {
      if (I0 <= 0) { if (t < 3) { v = 0; continue; } if (t === 3) { v = cfg.inicio * Math.min(1.5, 0.25 + g * 35) * 0.6; continue; } }
      v = v * (1 + g * (0.45 + 0.55 * Math.exp(-t / 30)));
    }
    return Math.min(v, tope);
  }
  function seguirIgual(m, I0) { return I0 > 0 ? I0 * Math.pow(1.0025, m) : 0; }
  function modelo() {
    var p = puntajes(), q = total(p), I0 = ingresoHoy(), g = tasa(q, p.ESC);
    function esc(f, m) { return ruta(Math.min(0.05, g * f), m, I0); }
    var filas = [6, 12, 24, 36, 60].map(function (m) { return { m: m, base: seguirIgual(m, I0), c: esc(0.55, m), p: esc(1, m), a: esc(1.5, m) }; });
    var orden = Object.keys(DIM).sort(function (a, b) { return p[a] - p[b] || DIM[b].w - DIM[a].w; });
    var p2 = Object.assign({}, p); orden.slice(0, 3).forEach(function (k) { p2[k] = Math.max(p[k], 0.9); });
    var g2 = tasa(total(p2), p2.ESC), con36 = ruta(g2, 36, I0), sin36 = ruta(g, 36, I0);
    var serie = []; for (var m = 0; m <= 60; m++) serie.push({ m: m, base: seguirIgual(m, I0), c: esc(0.55, m), p: esc(1, m), a: esc(1.5, m) });
    var extra12 = 0; for (var k = 1; k <= 12; k++) extra12 += ruta(g, k, I0) - seguirIgual(k, I0);
    var meta = metaVal(), mesesMeta = null; if (meta > I0) { for (var mm = 1; mm <= 60; mm++) if (ruta(g, mm, I0) >= meta) { mesesMeta = mm; break; } }
    return { p: p, q: q, g: g, filas: filas, orden: orden, peor: orden[0], con36: con36, sin36: sin36, mejora36: con36 - sin36, serie: serie, extra12: extra12, I0: I0, estimado: ingresoSaltado() && I0 > 0, meta: meta, sueno: suenoVal(), mesesMeta: mesesMeta, mpct: margenPct() };
  }

  // ---------- Perfil que se envía a la IA (todo en texto legible) ----------
  function perfilIA(M) {
    var c = mon(S.moneda), orden = M.orden;
    return { pais: PAISES[S.pais] || '', moneda: c.nom, simbolo: c.sim, tipo: etiquetas(TIPO, 'tipo').join(' + '), etapa: etiqueta(ETAPA, 'etapa'), equipo: etiqueta(TAM, 'tam'), formalidad: etiqueta(FORMAL, 'formal'), zona: etiqueta(ZONA, 'zona'), experiencia: etiqueta(EXPE, 'exper'),
      ventas: M.I0, meta: M.meta, sueno: M.sueno > M.meta ? M.sueno : 0, plazo: etiqueta(PLAZO, 'plazo'), objetivo: etiquetas(OBJ, 'objetivo').join('; '),
      margen: etiqueta(MARGEN, 'margen'), caja: etiqueta(CAJA, 'caja'), reserva: etiqueta(RESERVA, 'reserva'), deuda: etiqueta(DEUDA, 'deuda'), hogar: etiqueta(HOGAR, 'hogar'),
      clientes: etiquetas(CLIENTES, 'clientes'), dependencia: etiqueta(DEPEND, 'depend'), canales: etiquetas(CANALES, 'canales'), recomendacion: etiqueta(REC, 'rec'), redes: etiqueta(REDES, 'redes'),
      horas: etiqueta(HORAS, 'horas'), recursos: etiquetas(RECURSOS, 'recursos'), riesgo: etiqueta(RIESGO, 'riesgo'), queVende: val('sabe') || '', diferencial: val('dif') || '', idea: val('idea') || '', prefiere: etiquetas(PREF, 'pref'), obstaculos: etiquetas(OBST, 'obst'),
      fuertesHabitos: orden.slice(-3).reverse().map(function (k) { return DIM[k].n; }), debilesHabitos: orden.slice(0, 3).map(function (k) { return DIM[k].n; }) };
  }

  // ---------- Pantallas del cuestionario ----------
  var SEC_CORTO = { 'Cómo manejas el negocio (sin respuestas buenas ni malas)': 'Cómo lo manejas', 'Tu tiempo y tus recursos': 'Tiempo y recursos' };
  function cabecera(i, n, sec) {
    var L = pasos(), secs = [], cuenta = {};
    L.forEach(function (x) { if (secs.indexOf(x.sec) < 0) secs.push(x.sec); cuenta[x.sec] = (cuenta[x.sec] || 0) + 1; });
    var k = secs.indexOf(sec), antes = 0; L.forEach(function (x, idx) { if (idx < i && x.sec === sec) antes++; });
    var frac = antes / cuenta[sec], N = secs.length, pct = Math.min(100, (k + frac) / N * 100), min = Math.max(1, Math.round((n - i) * 11 / 60));
    var camps = secs.map(function (_, c) { return '<span class="cd ' + (c < k ? 'ok' : c === k ? 'on' : '') + '" style="left:' + (c / N * 100) + '%"></span>'; }).join('');
    return '<header class="top"><div class="trail" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><span class="tl"></span><span class="tf" style="width:' + pct + '%"></span>' + camps +
      '<svg class="sm" width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M4 24V2" stroke="#0d2b3a" stroke-width="2.4" stroke-linecap="round"/><path d="M4 3h14l-4 5 4 5H4z" fill="#f6a23a"/></svg></div>' +
      '<div class="meta"><span class="cmp">Campamento ' + (k + 1) + ' de ' + N + ' · ' + esc(SEC_CORTO[sec] || sec) + '</span><span class="rest">' + (n - i <= 3 ? 'Ya casi' : 'unos ' + min + ' min') + '</span></div>' +
      (i > 0 ? '<button class="atras" data-a="atras">← Atrás</button>' : '') + '</header>';
  }
  // ---------- Portada ----------
  function inicio() {
    document.body.classList.add('land');
    var ruta = 'M50 470 C130 462 165 400 235 392 S345 382 382 308 S440 200 502 152', mv = window.matchMedia('(min-width:900px)').matches;
    $app.innerHTML = '<section class="land-hero"><div class="land-copy"><h1>¿Hasta dónde puede llegar tu negocio?</h1>' +
      '<p>Contesta unas preguntas sobre tu negocio y mira hacia dónde pueden ir tus ventas a 6 meses, 1 año y 5 años, en tu moneda. Después, si quieres, recibes un plan hecho con tu negocio, tus clientes y tus números.</p>' +
      '<p class="quick-t">Haz el test. Empieza con un toque: ¿tienes un negocio que ya vende?</p><div class="quick">' + [[0,'Sí, mi negocio ya vende'],[1,'Ya vende, pero es nuevo'],[2,'Todavía no tengo negocio']].map(function (q) { return '<button data-a="q1" data-j="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      '<span class="fine">Unos 10 minutos en total, puedes parar cuando quieras · sin crear cuenta</span></div>' +
      '<div class="land-art"><svg viewBox="0 0 560 520" preserveAspectRatio="' + (mv ? 'xMidYMax meet' : 'xMidYMax slice') + '" role="img" aria-label="Un sendero que sube hacia la cumbre con campamentos a 6 meses, 1 año, 3 años y 5 años">' +
      '<defs><radialGradient id="sol"><stop offset="0" stop-color="#ffe3b0"/><stop offset=".45" stop-color="#f6a23a" stop-opacity=".9"/><stop offset="1" stop-color="#f6a23a" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="478" cy="330" r="140" fill="url(#sol)"/>' +
      '<path d="M0 520V380C50 352 90 332 140 358S210 330 270 300 350 252 410 290 500 330 560 280V520Z" fill="#14505a" opacity=".92"/>' +
      '<path d="M0 520V430C60 402 120 420 180 402S290 352 350 382 480 430 560 392V520Z" fill="#0f3a47"/>' +
      '<path d="M0 520V480C90 462 170 472 255 452S450 470 560 446V520Z" fill="#0b2a36"/>' +
      '<path id="trk" class="tr" pathLength="1" d="' + ruta + '"/><g id="camps"></g>' +
      '<g class="flag" transform="translate(502 152)"><path d="M0 0V-46" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M0 -46h30l-8 10 8 10H0z" fill="#f6a23a"/></g>' +
      '</svg></div></section>' +
      '<section class="land-more"><div><span><h2>Tus ventas proyectadas, en tu moneda</h2><p>Cifras a 6 meses, 1, 3 y 5 años, ajustadas a tu país y a la etapa de tu negocio, con un escenario prudente, uno probable y uno ambicioso.</p></span>' +
      '<span><h2>Palancas hechas para tu negocio</h2><p>Sea una tienda, un taller, un servicio, un restaurante o una empresa con equipo: el plan parte de tus clientes, tus números y tus recursos reales, no de una lista genérica.</p></span>' +
      '<span><h2>Sin respuestas buenas ni malas</h2><p>Siete tramos cortos. Puedes salir y volver: tu avance se guarda en este dispositivo.</p></span>' +
      '<button class="cta" data-a="empezar" style="margin-top:6px">Hacer el test</button></div></section>';
    var path = document.getElementById('trk'), g = document.getElementById('camps');
    if (path && path.getTotalLength) {
      var Ltot = path.getTotalLength(), pts = [[0.3, '6 meses'], [0.52, '1 año'], [0.76, '3 años']];
      g.innerHTML = pts.map(function (c, k) { var p = path.getPointAtLength(Ltot * c[0]); return '<g class="camp" style="animation-delay:' + (0.4 + 3 * c[0]).toFixed(2) + 's"><circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="9" fill="#0d2b3a" stroke="#ffd9a0" stroke-width="3.5"/><text x="' + (p.x > 330 ? p.x - 16 : p.x + 16).toFixed(1) + '" y="' + (p.y + 26).toFixed(1) + '"' + (p.x > 330 ? ' text-anchor="end"' : '') + '>' + c[1] + '</text></g>'; }).join('') +
        '<g class="camp" style="animation-delay:3.2s"><text x="470" y="100" text-anchor="middle">5 años</text></g>';
    }
    window.scrollTo(0, 0);
  }
  function noNegocio() {
    document.body.classList.remove('land');
    $app.innerHTML = '<section class="q"><h2>Esta herramienta es para negocios que ya venden</h2><p class="sub">Sirve para hacer crecer un negocio que ya existe, no para crear uno desde cero. Si lo que buscas es ganar más a título personal (con un empleo, un ingreso extra o tus habilidades), tenemos otra herramienta hecha para eso: el mismo tipo de test, pero para tus ingresos.</p>' +
      '<div class="acc" style="margin-top:20px"><a class="btn" href="/ingresos/" style="display:inline-block;text-decoration:none">Ir a la herramienta de ingresos personales</a><button class="btn ghost" data-a="cambiar">Me equivoqué: mi negocio ya vende</button></div></section>'; window.scrollTo(0, 0);
  }
  function pintar() {
    document.body.classList.remove('land');
    if (S.a.tiene === 2) return noNegocio();
    var L = pasos(), i = Math.min(S.paso, L.length);
    if (i >= L.length) return finalizar();
    if (!S.empezo && i === 0 && !Object.keys(S.a).length) return inicio();
    var s = L[i], h = cabecera(i, L.length, s.sec) + '<section class="q">' + (i === 0 ? '<p class="intro">Responde con sinceridad sobre tu negocio: no hay respuestas buenas ni malas. Puedes ir a tu ritmo y salir y volver cuando quieras.</p>' : '');
    h += '<h2>' + esc(s.q) + '</h2>' + (s.sub ? '<p class="sub">' + esc(s.sub) + '</p>' : '');
    if (s.tipo === 'moneda') {
      var loc = mon(S.local), ops = S.local === 'USD' ? [mon('USD').nombre] : [loc.nombre, mon('USD').nombre];
      h += '<div class="ops dos">' + ops.map(function (o, j) { return '<button class="op' + ((S.moneda === 'USD') === (S.local === 'USD' ? true : j === 1) ? ' on' : '') + '" data-j="' + j + '"><span class="tx">' + esc(o) + '</span></button>'; }).join('') + '</div>';
    } else if (s.tipo === 'uno') {
      var o = s.ops(), sel = val(s.id) == null ? null : val(s.id) - (s.off || 0); h += '<div class="ops">' + o.map(function (t, j) { return '<button class="op' + (sel === j ? ' on' : '') + '" data-j="' + j + '"><span class="tx">' + esc(t) + '</span></button>'; }).join('') + '</div>';
    } else if (s.tipo === 'multi') {
      var oo = s.ops(), sel2 = val(s.id) || [], none = sel2.indexOf(-1) >= 0;
      h += '<div class="ops">' + oo.map(function (t, j) { return '<button class="op chk' + (sel2.indexOf(j) >= 0 ? ' on' : '') + '" data-j="' + j + '"><span class="cb"></span><span class="tx">' + esc(t) + '</span></button>'; }).join('') +
        (s.ninguna ? '<button class="op chk ninguna' + (none ? ' on' : '') + '" data-j="-1"><span class="cb"></span><span class="tx">' + esc(s.ninguna) + '</span></button>' : '') + '</div>' +
        '<div class="cont"><button class="btn" data-a="cont"' + (sel2.length ? '' : ' disabled') + '>Continuar</button>' + (s.max && s.max < oo.length ? '<span class="lim">Máximo ' + s.max + '</span>' : '') + '</div>';
    } else if (s.tipo === 'texto') {
      h += '<textarea id="tx" rows="5" maxlength="400" placeholder="Escribe aquí…">' + esc(val(s.id) || '') + '</textarea><div class="cont"><button class="btn" data-a="cont">' + 'Continuar</button><button class="btn ghost" data-a="saltar">Prefiero saltarlo</button></div>';
    } else if (s.tipo === 'rasgo') {
      var sem = s.idx, ops2 = barajar(s.ops.map(function (x, j) { return [x[0], x[1], j]; }), sem + 3), sr = (S.ro || {})[s.id];
      h += '<div class="ops">' + ops2.map(function (x) { return '<button class="op' + (sr === x[2] ? ' on' : '') + '" data-v="' + x[1] + '" data-oi="' + x[2] + '"><span class="tx">' + esc(x[0]) + '</span></button>'; }).join('') +
        '<button class="op ninguna' + (sr === -1 ? ' on' : '') + '" data-v="-1" data-oi="-1"><span class="tx">' + NINGUNA + '</span></button></div><p class="pie">Si ninguna calza exacto, elige la más parecida. «Ninguna» no suma ni resta.</p>';
    }
    $app.innerHTML = h + '</section>'; window.scrollTo(0, 0);
    var ta = document.getElementById('tx'); if (ta) ta.focus();
  }
  setTimeout(function () { if (!document.hidden) track('vivo'); }, 8000);
  function siguiente() { var s = actual(); if (s) { if (S.paso === 0) track('inicio'); track('pregunta', { n: S.paso + 1, qid: s.id, resp: respTxt(s) }); } S.paso++; guardar(); pintar(); }
  function actual() { return pasos()[S.paso]; }
  $app.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var a = b.dataset.a;
    if (a === 'q1') { var j0 = Number(b.dataset.j); S.empezo = true; S.paso = 0; S.a.tiene = j0; if (j0 === 1) S.a.etapa = 1; else delete S.a.etapa; guardar(); track('cta'); if (j0 === 2) { track('pregunta', { n: 1, qid: 'tiene', resp: [TIENE[2]] }); return noNegocio(); } siguiente(); return; }
    if (a === 'cambiar') { delete S.a.tiene; delete S.a.etapa; S.paso = 0; guardar(); pintar(); return; }
    if (a === 'empezar') { S.empezo = true; guardar(); track('cta'); pintar(); return; }
    if (a === 'atras') { if (S.paso > 0) { S.paso--; guardar(); pintar(); } return; }
    if (a === 'reiniciar') { if (S.paid && !S._conf) { S._conf = true; b.textContent = 'Toca de nuevo para confirmar: se borra este informe'; return; } reiniciar(); return; }
    if (a === 'imprimir') { window.print(); return; }
    if (a === 'reintentar') { if (S.sid && (S.paid || CLAVE)) generar(); else finalizar(); return; }
    if (a === 'conia') { generar(); return; }
    if (a === 'volver') { informe(); return; }
    var s = actual(); if (!s) return;
    if (a === 'cont' || a === 'saltar') {
      if (s.tipo === 'texto') S.a[s.id] = a === 'saltar' ? '' : (document.getElementById('tx').value || '').trim();
      else if (!(S.a[s.id] || []).length) return;
      guardar(); siguiente(); return;
    }
    if (!b.classList.contains('op')) return;
    if (s.tipo === 'moneda') { var nueva = S.local === 'USD' ? 'USD' : (b.dataset.j === '1' ? 'USD' : S.local); if (nueva !== S.moneda) { delete S.a.ventas; delete S.a.meta; delete S.a.sueno; } S.moneda = nueva; S.elegida = true; guardar(); setTimeout(siguiente, 200); return; }
    if (s.tipo === 'uno') {
      var jj = Number(b.dataset.j); S.a[s.id] = jj + (s.off || 0);
      if (s.id === 'tiene') { if (jj === 1) S.a.etapa = 1; else delete S.a.etapa; }
      Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); guardar();
      setTimeout(function () { if (s.id === 'tiene' && jj === 2) { track('pregunta', { n: S.paso + 1, qid: s.id, resp: respTxt(s) }); return noNegocio(); } siguiente(); }, 200); return;
    }
    if (s.tipo === 'rasgo') { S.a[s.id] = Number(b.dataset.v); S.ro[s.id] = Number(b.dataset.oi); Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); guardar(); setTimeout(siguiente, 200); return; }
    if (s.tipo === 'multi') {
      var j = Number(b.dataset.j), cur = (S.a[s.id] || []).slice();
      if (j === -1) cur = cur.indexOf(-1) >= 0 ? [] : [-1];
      else { cur = cur.filter(function (x) { return x !== -1; }); var k = cur.indexOf(j); if (k >= 0) cur.splice(k, 1); else if (!s.max || cur.length < s.max) cur.push(j); else { return; } }
      S.a[s.id] = cur; guardar();
      Array.prototype.forEach.call(b.parentNode.querySelectorAll('.op'), function (x) { x.classList.toggle('on', cur.indexOf(Number(x.dataset.j)) >= 0); });
      var cb = document.querySelector('[data-a="cont"]'); if (cb) cb.disabled = !cur.length;
    }
  });

  // ---------- Generación del informe ----------
  var MENSAJES = ['Leyendo lo que contaste de tu negocio…', 'Buscando palancas que calcen con tu negocio…', 'Ajustando las cifras a tu país…', 'Armando tu plan paso a paso…'];
  var CFG = { clientId: '' };
  var CLAVE = (function () { try { var m = location.search.match(/[?&]clave=([\w-]{6,80})/); if (m) localStorage.setItem('negocios_clave', m[1]); return localStorage.getItem('negocios_clave') || ''; } catch (e) { return ''; } })();
  function post(body) { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { j.__s = r.status; return j; }); }); }
  function minUSD() { var i = val('ventas'); if (i == null || i < 0 || ingresoSaltado()) return 0; var c = mon(S.moneda).rangos[i]; return (c[2] || 0) / TABLA[S.moneda][1]; }
  function finalizar() {
    if (S.paid && S.ia) return informe();
    if (S.paid && S.sid) return generar();
    var M = modelo(), P = perfilIA(M), firma = JSON.stringify([P, Math.round(minUSD())]);
    if (S.sid && S.precio && S.firma === firma) { if (CLAVE) return generar(); return informe(); }
    $app.innerHTML = '<section class="q calc"><div class="pulso"></div><h2>Calculando tu proyección…</h2></section>';
    post({ accion: 'enviar', p: P, min_usd: minUSD() }).then(function (j) {
      if (!j.id) throw new Error(j.error || 'No se pudo guardar.');
      S.sid = j.id; S.precio = j.precio; S.firma = firma; S.paid = false; S.ia = null; guardar(); track('completo');
      if (CLAVE) generar(); else informe();
    }).catch(function (e) { $app.innerHTML = '<section class="q calc"><h2>No pude preparar tu informe</h2><p class="sub">' + esc(e.message || 'Hubo un problema de conexión.') + '</p><div class="acc"><button class="btn" data-a="reintentar">Intentar de nuevo</button></div></section>'; });
  }
  function generar() {
    document.body.classList.remove('land');
    var k = 0;
    $app.innerHTML = '<section class="q calc"><div class="pulso"></div><h2 id="msg">' + MENSAJES[0] + '</h2><p class="sub">Esto toma unos segundos: el informe se escribe a la medida de tu negocio.</p></section>';
    var iv = setInterval(function () { var m = document.getElementById('msg'); if (m) m.textContent = MENSAJES[++k % MENSAJES.length]; }, 3500);
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 40000);
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'informe', id: S.sid, clave: CLAVE }), signal: ctl.signal })
      .then(function (r) { return r.json().then(function (j) { return [r.status, j]; }); })
      .then(function (x) { clearInterval(iv); clearTimeout(t); if (x[0] === 200 && x[1].ia) { S.ia = x[1].ia; S.paid = true; guardar(); informe(); } else errorIA(x[1] && x[1].error); })
      .catch(function () { clearInterval(iv); clearTimeout(t); errorIA(); });
  }
  function errorIA(msg) {
    $app.innerHTML = '<section class="q calc"><h2>No pude preparar la parte personalizada</h2><p class="sub">' + esc(msg || 'Hubo un problema de conexión.') + '</p><div class="acc"><button class="btn" data-a="reintentar">Intentar de nuevo</button></div></section>';
  }

  // ---------- Informe ----------
  function cinta(txt) { return PAGO_ACTIVO ? '' : '<div class="cinta">' + txt + '</div>'; }
  function abreviar(v) { var c = mon(S.moneda); if (v >= 1e6) return c.sim + (v / 1e6).toFixed(1) + ' M'; if (v >= 1e3) return c.sim + Math.round(v / 1e3) + ' mil'; return c.sim + Math.round(v); }
  function grafico(M) {
    var W = 720, H = 300, L = 62, R = 16, T = 18, B = 34, ymax = 0; M.serie.forEach(function (s) { ymax = Math.max(ymax, s.a, s.base); }); ymax = ymax * 1.08 || 1;
    var X = function (m) { return L + (W - L - R) * m / 60; }, Y = function (v) { return T + (H - T - B) * (1 - v / ymax); };
    var path = function (k) { return M.serie.map(function (s, i) { return (i ? 'L' : 'M') + X(s.m).toFixed(1) + ' ' + Y(s[k]).toFixed(1); }).join(''); };
    var band = M.serie.map(function (s, i) { return (i ? 'L' : 'M') + X(s.m).toFixed(1) + ' ' + Y(s.a).toFixed(1); }).join('') + M.serie.slice().reverse().map(function (s) { return 'L' + X(s.m).toFixed(1) + ' ' + Y(s.c).toFixed(1); }).join('') + 'Z';
    var g = ''; [0, 0.25, 0.5, 0.75, 1].forEach(function (t) { var v = ymax / 1.08 * t; g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" class="gl"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end" class="ax">' + esc(abreviar(v)) + '</text>'; });
    [[0, 'Hoy'], [12, '1 año'], [24, '2 años'], [36, '3 años'], [60, '5 años']].forEach(function (t) { g += '<text x="' + X(t[0]).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + (t[0] === 0 ? 'start' : t[0] === 60 ? 'end' : 'middle') + '" class="ax">' + t[1] + '</text>'; });
    var u = M.serie[60];
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="graf" role="img" aria-label="Proyección de ventas mensuales a 5 años">' + g + '<path d="' + band + '" class="banda"/><path d="' + path('base') + '" class="lbase"/><path d="' + path('p') + '" class="lprob"/>' +
      '<circle cx="' + X(60) + '" cy="' + Y(u.p).toFixed(1) + '" r="4.5" class="pt"/><text x="' + (X(60) - 8) + '" y="' + (Y(u.p) - 10).toFixed(1) + '" text-anchor="end" class="lbl">Probable ≈ ' + esc(dinero(u.p)) + '</text><text x="' + (X(60) - 8) + '" y="' + (Y(u.base) - 8).toFixed(1) + '" text-anchor="end" class="lbl2">Si sigues igual ≈ ' + esc(dinero(u.base)) + '</text></svg>';
  }
  var TIPO_N = { ventas: 'Ventas', precios: 'Precios y márgenes', clientes: 'Clientes', eficiencia: 'Eficiencia', canal: 'Nuevo canal', producto: 'Producto u oferta', alianza: 'Alianzas', finanzas: 'Finanzas y caja' };
  function bloqueIA(I, M) {
    if (!I) return '<section class="blq"><h2>Tus palancas de crecimiento</h2><p class="lead">No se pudo generar la parte personalizada esta vez.</p><div class="acc"><button class="btn" data-a="conia">Intentar generarla de nuevo</button></div></section>';
    var rutas = I.rutas.map(function (r, i) {
      var inv = r.inversion > 0 ? dinero(r.inversion) : 'Casi nada';
      return '<div class="ruta' + (i === 0 ? ' top' : '') + '"><div class="rh"><span class="rn">' + (i + 1) + '</span><div><h3>' + esc(r.nombre) + (i === 0 ? ' <em>la que mejor le calza a tu negocio</em>' : '') + '</h3><span class="tipo">' + (TIPO_N[r.tipo] || 'Ventas') + '</span></div></div>' +
        '<p>' + esc(r.porque) + '</p>' + (r.ejemplo ? '<p class="ej"><b>Cómo se ve:</b> ' + esc(r.ejemplo) + '</p>' : '') +
        '<div class="cifras"><div><span>Ventas extra posibles</span><b>' + dinero(r.min) + ' a ' + dinero(r.max) + '</b><em>al mes, ya funcionando</em></div><div><span>Primeros resultados</span><b>≈ ' + (r.semanas <= 0 ? 'de inmediato' : r.semanas + ' semanas') + '</b></div><div><span>Para empezar</span><b>' + inv + '</b></div><div><span>Tiempo tuyo que pide</span><b>' + (r.horas || '—') + (r.horas ? ' h/sem' : '') + '</b></div></div>' +
        '<p class="paso1"><b>Tu primer paso esta semana:</b> ' + esc(r.paso) + '</p></div>';
    }).join('');
    var suma = I.rutas.slice(0, 2).reduce(function (s, r) { return s + r.min; }, 0), sumaMax = I.rutas.slice(0, 2).reduce(function (s, r) { return s + r.max; }, 0);
    var tot = M.I0 + suma, resumenMeta = M.meta ? (tot >= M.meta ? 'Con eso llegarías a tu meta de ' + dinero(M.meta) + ' en ventas al mes.' : 'Con eso te acercas a tu meta de ' + dinero(M.meta) + ' en ventas al mes; el resto vendría de crecer en cada una con el tiempo.') : '';
    return '<section class="blq pago">' + cinta('Parte de pago · tus palancas') + '<h2>Tus palancas de crecimiento</h2><p class="lead">Cuatro formas de hacer crecer tu negocio, pensadas con tus clientes, tus números y tus recursos. Las cifras son estimaciones prudentes para tu país y se suman a lo que ya vendes.</p>' + rutas +
      '<div class="dato">Si pones en marcha las dos primeras y llegan a su nivel prudente, sumarías unos <b>' + dinero(suma) + '</b> en ventas al mes (hasta unos <b>' + dinero(sumaMax) + '</b> en un buen caso). ' + resumenMeta + '</div></section>';
  }
  // ---------- Cobro (PayPal) ----------
  function aprox() {
    var usd = Number(S.precio || 3);
    if (S.moneda === 'USD') return 'US$' + usd.toFixed(2);
    var c = mon(S.moneda), v = usd * TABLA[S.moneda][1], paso = c.paso;
    return '≈ ' + c.sim + grupos(Math.max(paso, Math.round(v / paso) * paso));
  }
  function muro() {
    var li = ['Tus <b>4 palancas de crecimiento</b> hechas para tu negocio, con ejemplos, cifras en tu moneda y el primer paso de cada una', 'Lo que juega a favor de tu negocio y lo que lo frena, con qué hacer en cada caso', 'Tu <b>mapa de hábitos de gestión</b> y la palanca que más te conviene mover', 'Tu <b>plan paso a paso</b>: primera semana, primer mes, meses 2 y 3, y hasta el mes 12', 'Cuidados para tu caso e ideas para tu día a día'];
    return '<section class="blq muro"><h2>El informe personalizado de tu negocio</h2><p class="lead">Ya viste hacia dónde van las ventas de tu negocio. Falta lo más útil: qué hacer, en tu caso, para llegar ahí.</p><ul class="lista">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<div class="precio"><b>' + aprox() + '</b><span>pago único' + (S.moneda === 'USD' ? '' : ' · se cobra en dólares y PayPal te muestra el monto exacto en US$') + '</span></div>' +
      '<div id="pp"></div><p class="err" id="perr" hidden></p><p class="nota">Pagas con PayPal o con tarjeta. Si el pago se hace y el informe no carga, vuelve a abrir esta página: tu compra queda guardada.</p></section>';
  }
  var ppP = null;
  function cargarPP() {
    if (ppP) return ppP;
    ppP = new Promise(function (ok, mal) {
      if (!CFG.clientId) { ppP = null; return mal(new Error('El pago no está disponible por ahora.')); }
      var sc = document.createElement('script');
      sc.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(CFG.clientId) + '&currency=USD&intent=capture&components=buttons';
      sc.onload = function () { ok(window.paypal); }; sc.onerror = function () { ppP = null; mal(new Error('No se pudo cargar PayPal.')); };
      document.head.appendChild(sc);
    });
    return ppP;
  }
  function perr(m) { var e = document.getElementById('perr'); if (e) { e.textContent = m; e.hidden = false; } }
  function paypal() {
    var box = document.getElementById('pp'); if (!box) return;
    box.innerHTML = '<p class="nota">Cargando PayPal…</p>';
    cargarPP().then(function (pp) {
      box.innerHTML = '';
      pp.Buttons({
        style: { layout: 'vertical', shape: 'pill', label: 'pay' },
        onCancel: function () { track('pago_cancelado'); },
        createOrder: function () { track('pago_inicio'); return post({ accion: 'crear', id: S.sid }).then(function (j) { if (!j.orderID) throw new Error(j.error || 'No se pudo iniciar el pago'); return j.orderID; }); },
        onApprove: function (d) {
          box.innerHTML = '<p class="nota">Confirmando tu pago…</p>';
          return post({ accion: 'capturar', id: S.sid, orderID: d.orderID }).then(function (j) {
            if (j.pagado) { track('pago_ok'); S.paid = true; guardar(); generar(); }
            else { box.innerHTML = ''; perr(j.error || 'No se pudo confirmar el pago.'); paypal(); }
          });
        },
        onError: function () { track('pago_error'); perr('Hubo un problema con PayPal. Intenta de nuevo.'); }
      }).render(box);
    }).catch(function (e) { box.innerHTML = ''; perr(e.message); });
  }
  function informe() {
    document.body.classList.remove('land');
    var M = modelo(), P = !!(S.paid && S.ia), I = P ? S.ia : null, pts = Math.round(M.q * 100), niv = pts < 35 ? 'Negocio en arranque' : pts < 55 ? 'Negocio en construcción' : pts < 75 ? 'Negocio en marcha' : 'Listo para escalar';
    var f6 = M.filas[0], f12 = M.filas[1], I0 = M.I0;
    var titulo = I0 > 0 ? 'Con la forma en que manejas hoy tu negocio, tus ventas podrían pasar de ' + (M.estimado ? 'unas ' : '') + '<b>' + dinero(I0) + '</b>' + (M.estimado ? ' (estimado)' : '') + ' a unas <b>' + dinero(f12.p) + '</b> al mes en 12 meses.' : 'Con la forma en que manejas hoy tu negocio, podrías llegar a unas <b>' + dinero(f12.p) + '</b> en ventas al mes en 12 meses.';
    function metaDato(v, nom) {
      if (!v) return '';
      if (I0 >= v) return '<p class="dato">' + nom + ' (<b>' + dinero(v) + '</b> en ventas al mes): ya lo alcanzas hoy.</p>';
      var mm = null; for (var k = 1; k <= 60; k++) if (ruta(M.g, k, I0) >= v) { mm = k; break; }
      return '<p class="dato">' + nom + ' (<b>' + dinero(v) + '</b> en ventas al mes): ' + (mm ? 'lo alcanzarías en unos <b>' + (mm < 24 ? mm + ' meses' : (Math.round(mm / 12 * 10) / 10) + ' años') + '</b> solo con el ritmo de tus hábitos de gestión; con las palancas de más abajo puede ser antes.' : 'no se alcanza en 5 años solo con el ritmo de tus hábitos; necesitas las palancas de más abajo y mejorar tus hábitos de gestión.') + '</p>';
    }
    var meta = metaDato(M.meta, 'Estar tranquilo/a con tu negocio') + (M.sueno > M.meta ? metaDato(M.sueno, 'Llegar a tu escenario soñado') : '') + (M.mpct != null ? '<p class="dato">Con el margen que dijiste (alrededor de <b>' + Math.round(M.mpct * 100) + '%</b>), esas ventas a 12 meses dejarían una utilidad de unos <b>' + dinero(f12.p * M.mpct) + '</b> al mes. Subir el margen vale tanto como vender más.</p>' : '');
    var h = '<article class="inf">' +
      '<section class="hero"><p class="etq">El informe de tu negocio</p><h1>' + titulo + '</h1>' +
      '<div class="score"><div class="sc-n"><b>' + pts + '</b><span>/100</span></div><div class="sc-t"><strong>' + niv + '</strong><span>La capacidad de tu negocio para crecer, según 11 hábitos de gestión.</span><div class="sc-bar"><i style="width:' + pts + '%"></i></div></div></div>' +
      '<div class="dos-k"><div class="k"><span>En 6 meses</span><b>' + dinero(f6.p) + '</b><em>entre ' + dinero(f6.c) + ' y ' + dinero(f6.a) + '</em></div><div class="k"><span>En 1 año</span><b>' + dinero(f12.p) + '</b><em>entre ' + dinero(f12.c) + ' y ' + dinero(f12.a) + '</em></div></div>' + meta +
      (I ? '<div class="resumen"><h2>Tu situación en pocas palabras</h2><p>' + esc(I.resumen) + '</p></div><p class="gancho">La palanca que mejor le calza a tu negocio: <b>' + esc(I.rutas[0].nombre) + '</b>. ' + (PAGO_ACTIVO ? 'Desbloquea el informe para ver cómo empezar.' : 'Más abajo está cómo empezar.') + '</p>' : '') + '</section>' +

      (I ? '<section class="blq pago">' + cinta('Parte de pago · fortalezas y frenos') + '<h2>Lo que juega a favor de tu negocio y lo que lo frena</h2><div class="dosc"><div><h3 class="ok">A tu favor</h3>' + I.fortalezas.map(function (f) { return '<div class="it"><b>' + esc(f.titulo) + '</b><p>' + esc(f.detalle) + '</p></div>'; }).join('') + '</div><div><h3 class="no">Lo que lo frena</h3>' + I.frenos.map(function (f) { return '<div class="it"><b>' + esc(f.titulo) + '</b><p>' + esc(f.detalle) + '</p><p class="como"><b>Qué hacer:</b> ' + esc(f.como) + '</p></div>'; }).join('') + '</div></div></section>' : '') +

      (P ? bloqueIA(I, M) : '') +

      '<section class="blq">' + '<h2>La proyección de tus ventas a 5 años</h2><p class="lead">Tres escenarios sobre el ritmo de crecimiento de tu negocio: <b>prudente</b> si aplicas poco, <b>probable</b> si mantienes los cambios y <b>ambicioso</b> si te los tomas muy en serio. La línea punteada es lo que pasaría si todo sigue igual.</p>' +
      '<div class="tabla"><table><thead><tr><th>Plazo</th><th>Si sigues igual</th><th>Prudente</th><th class="pr">Probable</th><th>Ambicioso</th></tr></thead><tbody>' + M.filas.map(function (f) { var l = f.m < 12 ? f.m + ' meses' : (f.m / 12) + (f.m === 12 ? ' año' : ' años'); return '<tr><th>' + l + '</th><td>' + dinero(f.base) + '</td><td>' + dinero(f.c) + '</td><td class="pr">' + dinero(f.p) + '</td><td>' + dinero(f.a) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      grafico(M) + '<p class="nota">Ventas mensuales estimadas. La franja es el rango entre prudente y ambicioso. Es un modelo sencillo, no una promesa.</p>' +
      (M.estimado ? '<p class="dato">No indicaste tus ventas actuales, así que la proyección parte de una estimación calculada a partir de tu meta. Si las agregas, las cifras se afinan.</p>' : '') + (I0 > 0 ? '' : '<p class="dato">Como el negocio aún no vende, la proyección arranca con unas primeras ventas modestas alrededor del tercer mes.</p>') + '</section>' + (P ? '' : muro()) +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · mapa de hábitos') + '<h2>El mapa de hábitos de tu negocio</h2><p class="lead">Cada barra es un hábito de gestión que mueve tus ventas y tu utilidad. Los más cortos son donde más ganas por mejorar.</p><div class="mapa">' +
      M.orden.map(function (k) { var v = Math.round(M.p[k] * 100), n = nivel(M.p[k]); return '<div class="fila ' + n + '"><span class="nm">' + DIM[k].n + '</span><span class="bar"><i style="width:' + Math.max(4, v) + '%"></i></span><span class="tg">' + (n === 'alto' ? 'Fortaleza' : n === 'medio' ? 'En desarrollo' : 'Freno') + '</span></div>'; }).join('') + '</div>' +
      '<div class="palanca"><b>Tu mayor palanca: ' + esc(DIM[M.peor].n.toLowerCase()) + '.</b> ' + (M.mejora36 > M.sin36 * 0.02 + 1 ? 'Si llevas tus 3 hábitos más débiles a nivel alto, tus ventas mensuales dentro de 3 años pasarían de unas <b>' + dinero(M.sin36) + '</b> a unos <b>' + dinero(M.con36) + '</b>.' : 'Ya estás en un nivel alto: tu trabajo ahora es sostener estos hábitos mientras el negocio crece.') + '</div></section>' : '') +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · plan paso a paso') + '<h2>Tu plan paso a paso</h2>' + (I ? '<div class="etapas">' + [['semana1', 'Tu primera semana'], ['mes1', 'En tu primer mes'], ['meses2a3', 'Meses 2 y 3'], ['meses4a12', 'Meses 4 a 12']].map(function (e) { return '<div class="etapa"><h3>' + e[1] + '</h3><ul>' + I.plan[e[0]].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>' : '') +
      '<h3 class="sub3">Los 3 hábitos de gestión en los que más te conviene trabajar</h3>' + M.orden.slice(0, 3).map(function (k, idx) { var n = nivel(M.p[k]), pl = PLAN[k]; return '<div class="paso"><div class="pn">' + (idx + 1) + '</div><div class="pc"><h3>' + DIM[k].n + '</h3><p class="dg">' + (n === 'alto' ? ALTO : pl[n === 'bajo' ? 'bajo' : 'medio']) + '</p><ol class="lin"><li><b>Esta semana</b><span>' + pl.sem + '</span></li><li><b>En 30 días</b><span>' + pl.mes + '</span></li><li><b>En 90 días</b><span>' + pl.tri + '</span></li></ol></div></div>'; }).join('') +
      '<div class="semana"><h3>Tu semana tipo</h3><ul>' + semanaTipo(M).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div></section>' : '') +

      (I && I.advertencias.length ? '<section class="blq pago">' + cinta('Parte de pago · cuidados') + '<h2>Cuidado con esto</h2><ul class="adv">' + I.advertencias.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' : '') +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · ideario') + '<h2>El ideario de tu negocio</h2><p class="lead">Ideas simples para que tu negocio gane más, ordenadas según lo que más le hace falta. <b>Empieza por las dos primeras.</b></p>' +
      M.orden.map(function (k, i) { var n = nivel(M.p[k]); return '<div class="idea' + (i < 2 ? ' top' : '') + '"><div class="in">' + (i + 1) + '</div><div><h3>' + DIM[k].idea + (i < 2 ? ' <em>empieza aquí</em>' : '') + '</h3><p>' + DIM[k].txt + '</p><p class="tu"><b>En tu caso:</b> ' + (n === 'alto' ? 'ya lo haces bien.' : n === 'medio' ? 'vas a medio camino.' : 'es un punto débil hoy.') + '</p></div></div>'; }).join('') + '</section>' : '') +

      '<section class="blq cierre"><h2>Una pregunta para cada domingo</h2><p class="pq">«¿Lo que hice esta semana en mi negocio me acercó a vender y ganar más, o solo me mantuvo ocupado/a?»</p>' +
      '<p class="aviso">Esta es una estimación orientativa construida con tus respuestas, un modelo sencillo y una IA que propone ideas. No es una promesa ni una asesoría financiera, contable, legal o fiscal: lo que venda y gane tu negocio depende de lo que hagas, de tu mercado y del azar. Revisa cada idea con calma antes de invertir dinero y consulta a un profesional para lo contable y lo legal.</p>' +
      '<div class="acc"><button class="btn" data-a="imprimir">Guardar o imprimir mi informe</button><button class="btn ghost" data-a="reiniciar">Volver a empezar</button></div></section></article>';
    $app.innerHTML = h; window.scrollTo(0, 0);
    if (!P) { paypal(); if (S.vistoMuro !== S.sid) { S.vistoMuro = S.sid; track('muro'); } } else if (S.vistoInf !== S.sid) { S.vistoInf = S.sid; track('informe_visto'); }
  }
  function semanaTipo(M) {
    var ofertas = M.p.VEN < 0.45 ? 3 : M.p.VEN < 0.75 ? 4 : 5, h = val('horas'), horas = h != null && h >= 0 ? HORAS[h][0].toLowerCase() : 'las horas que tengas';
    return ['<b>Lunes (30 min):</b> mira la semana: cuánto necesitas vender, quién te debe y la única mejora que vas a empujar. Dedicas ' + horas + ' al negocio: protege un bloque para vender.', '<b>' + ofertas + ' veces por semana:</b> una conversación, cotización o seguimiento concreto con un cliente real o posible.', '<b>Una vez por semana:</b> cobra lo pendiente y anota ventas y gastos; no esperes al fin de mes.', '<b>Una vez por semana:</b> habla con un cliente para saber cómo le fue y pídele una recomendación.', '<b>Viernes (15 min):</b> revisa tus números de la semana y la pregunta del domingo.'];
  }

  // ---------- Arranque ----------
  S.local = S.local || 'CRC'; if (!S.elegida) S.moneda = S.local;
  var yaPinto = false;
  function arrancar() { if (yaPinto) return; yaPinto = true; pintar(); }
  track('visita');
  var tmo = setTimeout(arrancar, 1500);
  fetch(API).then(function (r) { return r.json(); }).then(function (j) {
    if (j && j.clientId) CFG.clientId = j.clientId;
    if (j && j.pais && !yaPinto) { S.pais = j.pais; S.local = monedaDe(j.pais); if (!S.elegida) S.moneda = S.local; }
  }).catch(function () {}).then(function () { clearTimeout(tmo); arrancar(); });
})();
