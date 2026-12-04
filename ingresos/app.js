/* Tu ruta hacia más ingresos — versión de PRUEBA (sin pago).
 * El cuestionario es universal (ama de casa, empleado, desempleado, estudiante, pensionado, profesional, dueño, ejecutivo…).
 * La parte personalizada (rutas de ingreso con ejemplos de sus habilidades, fortalezas, frenos, plan y advertencias) la genera la IA en
 * el servidor. El puntaje de hábitos y la proyección se calculan aquí con un modelo sencillo; con el cobro activo deben pasar al servidor. */
(function () {
  'use strict';
  var PAGO_ACTIVO = true;             // cobro activo: lo personalizado se entrega solo tras pagar (PayPal)
  var KEY = 'ingresos_v2', API = '/.netlify/functions/ingresos';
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
    [600, 1200, 2000, 3000, 5000, 8000].forEach(function (u, i) { var v = bonito(u * r, L); if (i && v <= T[i - 1]) v = bonito(T[i - 1] * 1.3, L); if (i && v <= T[i - 1]) v = T[i - 1] * 1.5; T.push(v); });
    var f = function (n) { return t[0] + grupos(n); }, mid = function (a, b) { return Math.round((a + b) / 2); };
    var rangos = [[0, 'Sin ingresos por ahora', 0], [mid(0, T[0]), 'Menos de ' + f(T[0]), 0]];
    for (var i = 0; i < 5; i++) rangos.push([mid(T[i], T[i + 1]), f(T[i]) + ' a ' + f(T[i + 1]), T[i]]);
    rangos.push([Math.round(T[5] * 1.25), 'Más de ' + f(T[5]), T[5]]);
    var metas = T.map(function (v) { return [v, f(v) + ' al mes']; }); metas.push([Math.round(T[5] * 1.6), 'Más de ' + f(Math.round(T[5] * 1.4)) + ' al mes']);
    return (CACHE_M[code] = { sim: t[0], nombre: t[2], paso: bonito(r * 10, [1, 2, 5, 10]), inicio: bonito(300 * r, L), rangos: rangos, metas: metas, nom: t[2].replace(/ \(.*\)/, '') });
  }

  // ---------- Opciones del perfil (la parte numérica va en el 2.º valor cuando alimenta el modelo) ----------
  var SIT = [['Tengo un empleo de tiempo completo', 0.8], ['Tengo un empleo de medio tiempo o por horas', 0.85], ['Trabajo por mi cuenta (independiente, freelance)', 1.15], ['Tengo un negocio propio', 1.3], ['Dirijo una empresa o un equipo (gerente, director, CEO…)', 1.0],
    ['Estoy buscando empleo', 0.9], ['Me dedico al hogar y al cuidado de mi familia', 0.95], ['Estudio', 1.0], ['Estoy pensionado/a o jubilado/a', 0.7], ['Mi salud limita lo que puedo trabajar', 0.8], ['Otra situación', 1.0]];
  var EDAD = ['18 a 24 años', '25 a 34 años', '35 a 44 años', '45 a 54 años', '55 a 64 años', '65 años o más'];
  var ZONA = ['Ciudad grande', 'Ciudad mediana o pueblo', 'Zona rural'];
  var FUENTES = ['Salario de un empleo', 'Trabajo por mi cuenta', 'Mi negocio', 'Pensión o jubilación', 'Ayuda de mi pareja o mi familia', 'Alquileres o rentas', 'Otras fuentes'];
  var HOLG = [['Me sobra bastante', 1.05], ['Me sobra un poco', 1.0], ['Quedo justo', 0.97], ['Me falta', 0.93], ['Estoy endeudado/a y me falta', 0.88]];
  var AHORROS = ['No tengo ahorros', 'Menos de 1 mes de gastos', 'Entre 1 y 3 meses de gastos', 'Entre 3 y 6 meses de gastos', 'Más de 6 meses de gastos'];
  var PLAZO = ['Los necesito ya: en las próximas semanas', 'Puedo esperar 2 o 3 meses', 'Puedo esperar de 3 a 6 meses', 'Puedo esperar de 6 a 12 meses', 'Puedo esperar más de un año, sin presión'];
  var OBJ = ['Tener un ingreso extra aparte de lo que ya hago', 'Ganar más en mi empleo actual (aumento o ascenso)', 'Cambiar de trabajo o de profesión', 'Montar o hacer crecer un negocio', 'Conseguir mi primer ingreso', 'Salir de deudas y ordenarme', 'Prepararme para el retiro'];
  var HORAS = [['Casi nada (menos de 1 hora)', 0.65], ['Entre 1 y 3 horas', 0.8], ['Entre 3 y 6 horas', 1.0], ['Entre 7 y 12 horas', 1.2], ['Entre 13 y 20 horas', 1.35], ['Más de 20 horas', 1.45], ['Cambia mucho de una semana a otra', 0.95]];
  var HORARIO = ['Mañanas', 'Tardes', 'Noches', 'Fines de semana', 'Soy flexible'];
  var RESP = ['Hijos pequeños', 'Cuido a un adulto mayor o a alguien enfermo', 'Estudio', 'Tengo otro trabajo fuerte', 'Un problema de salud o energía', 'Otra responsabilidad'];
  var MOV = ['Tengo carro', 'Tengo moto o bicicleta', 'Uso transporte público', 'Prefiero o necesito trabajar desde casa'];
  var HAB = ['Cocinar o repostería', 'Limpieza y orden del hogar', 'Cuidar niños o adultos mayores', 'Costura, manualidades o artesanía', 'Belleza y estética', 'Reparaciones y construcción (electricidad, plomería, carpintería…)', 'Manejar vehículos o transportar cosas',
    'Agricultura, animales o jardinería', 'Ventas y atención a clientes', 'Administración, oficina o contabilidad', 'Dirigir equipos y proyectos', 'Estrategia, finanzas o negocios', 'Enseñar, dar clases o tutorías', 'Escribir, redactar o traducir', 'Diseño, video o fotografía',
    'Música, arte o entretenimiento', 'Tecnología (programar, soporte, datos)', 'Marketing y redes sociales', 'Salud y bienestar (enfermería, nutrición, deporte…)', 'Trámites, derecho o servicios profesionales', 'Organizar eventos', 'Mecánica o reparación de equipos',
    'Bodega, seguridad o logística', 'Turismo, hotelería o guía', 'Investigación y análisis', 'Algo más (lo cuento más adelante)'];
  var EXPE = ['Estoy empezando', 'Entre 1 y 3 años', 'Entre 3 y 10 años', 'Más de 10 años', 'Lo hago desde siempre, pero nunca me han pagado por eso'];
  var PIDEN = ['Consejos o que los escuche', 'Ayuda con trámites o tecnología', 'Que les cocine o prepare algo', 'Que cuide a alguien', 'Que les arregle cosas', 'Que les ayude con tareas o estudios', 'Que organice algo (evento, mudanza, compras)', 'Que los represente o negocie por ellos', 'Que les enseñe algo', 'Otra cosa'];
  var ESTUD = ['Sin estudios formales completos', 'Primaria o secundaria', 'Técnico o diplomado', 'Universitario', 'Posgrado'];
  var IDIOMAS = ['Español', 'Inglés básico', 'Inglés intermedio o avanzado', 'Otro idioma además del español'];
  var RECURSOS = ['Carro o moto', 'Computadora', 'Internet estable', 'Celular con buena cámara', 'Herramientas o equipo de mi oficio', 'Cocina o espacio equipado', 'Un cuarto, local o terreno que podría usar', 'Vivienda propia', 'Contactos importantes en una industria', 'Clientes o cartera que ya tengo', 'Una cuenta en redes con audiencia'];
  var RED = [['Muchas (más de 20)', 3], ['Algunas (entre 5 y 20)', 2], ['Pocas (entre 1 y 4)', 1], ['Casi ninguna', 0]];
  var REDES = [['Ya consigo clientes o trabajo por redes', 3], ['Tengo perfiles activos, pero no los uso para trabajar', 1.5], ['Las uso para hablar con familia y amigos', 1], ['Las uso solo para entretenimiento', 0.5], ['No uso redes', 0]];
  var RIESGO = [['Nada: solo quiero opciones sin gastar', 0.95], ['Un poco: una inversión pequeña', 1.0], ['Algo: puedo invertir si veo que vale la pena', 1.05], ['Bastante: acepto riesgo por ganar más', 1.1]];
  var PREF = ['Trabajar con personas', 'Trabajar solo/a', 'Trabajar con las manos', 'Trabajar con números y datos', 'Crear (escribir, diseñar, componer, cocinar…)', 'Enseñar o acompañar', 'Vender y negociar', 'Organizar y ordenar'];
  var OBST = ['No sé por dónde empezar', 'No tengo tiempo', 'No tengo dinero para empezar', 'Me da miedo o vergüenza exponerme', 'No tengo contactos ni clientes', 'Siento que me falta preparación o estudios', 'Mi salud o mi energía', 'Mis responsabilidades de cuidado', 'Me desanimo o dejo las cosas a medias', 'Me distraigo con facilidad', 'No tengo claro en qué soy bueno/a', 'Hay mucha competencia'];

  // ---------- Hábitos (puntúan; no hay respuestas buenas ni malas para el usuario) ----------
  var DIM = {
    EXP:  { n: 'Mostrarte y ofrecer lo que haces', w: 0.12, idea: 'Nadie paga por lo que no ve', txt: 'Las oportunidades casi siempre llegan a quien las pide, las ofrece o se deja ver. Contarle a más gente qué sabes hacer, de forma clara y sencilla, es de lo que más ingresos mueve; y se entrena como cualquier habilidad.' },
    PRE:  { n: 'Poner precio y pedir lo que mereces', w: 0.10, idea: 'Ponle precio a lo que haces', txt: 'Mucha gente capaz gana menos de lo que podría solo porque no pone precio, no lo sube o no pide un aumento. Una cifra clara, dicha con calma, cambia más de lo que parece.' },
    TERM: { n: 'Constancia: terminar lo que empiezas', w: 0.12, idea: 'Terminar vale más que elegir bien', txt: 'Un proyecto mediocre terminado te enseña y te paga más que tres brillantes a medias. Cuando aparece una idea nueva en medio de lo aburrido, anótala y termina primero lo que ya empezaste.' },
    FOCO: { n: 'Claridad y planificación', w: 0.09, idea: 'Estar ocupado no es avanzar', txt: 'Se puede trabajar mucho y no acercarse a lo que se quiere. Una cifra de ingreso con fecha y una revisión corta cada semana (¿lo que hice me acercó o solo me ocupó?) ordenan el esfuerzo.' },
    DESC: { n: 'Manejo de distracciones y energía', w: 0.07, idea: 'El descanso es un premio, no una salida', txt: 'Descansar es necesario, pero si el descanso aparece justo cuando algo se pone difícil, funciona como escape. Un bloque de trabajo sin interrupciones y después el premio hace que ambos funcionen mejor.' },
    AHO:  { n: 'Orden con el dinero', w: 0.09, idea: 'Lo que te quedas cuenta más que lo que ganas', txt: 'Gastar menos de lo que entra y automatizar el ahorro evita depender de la fuerza de voluntad. Es aburrido, y por eso funciona. Además da margen para invertir en tu crecimiento.' },
    INT:  { n: 'Confiabilidad y reputación', w: 0.07, idea: 'La confianza es tu mejor activo', txt: 'Cuando tratas con las mismas personas una y otra vez, que cumplas lo que prometes vale más que cualquier truco. La gente le compra, le recomienda y le da oportunidades a quien es confiable.' },
    CUL:  { n: 'Tu mentalidad frente al dinero', w: 0.06, idea: 'Querer ganar más no es vergonzoso', txt: 'Dentro de lo legal y sin dañar a nadie, querer más dinero es querer libertad, tiempo y opciones. La culpa o la vergüenza con el dinero a veces frenan sin que uno lo note, por ejemplo al cobrar o al aceptar un pago.' },
    APR:  { n: 'Aprender y adaptarte', w: 0.10, idea: 'Sigue aprendiendo lo que el mercado paga', txt: 'Lo que valía hace cinco años puede valer menos hoy. Aprender algo útil cada trimestre y recibir opiniones sin ponerte a la defensiva mantiene tu valor al alza.' },
    RED:  { n: 'Tu red de contactos', w: 0.10, idea: 'Tu gente abre las puertas', txt: 'La mayoría de los trabajos y clientes llegan por personas que te conocen. Una red cuidada (aunque sea pequeña) y una forma sencilla de que sepan qué haces multiplica tus opciones.' },
    ESC:  { n: 'Ingresos que se repiten', w: 0.08, idea: 'No dependas solo de tus horas', txt: 'Si todo tu ingreso depende de que trabajes hoy, tiene techo y es frágil. Hay formas de que algo se siga vendiendo o pagando sin ti presente: productos, contratos recurrentes, alquileres, contenido, participación en un negocio.' }
  };
  var PLAN = {
    EXP: { bajo: 'Evitas mostrarte u ofrecer lo que haces, y eso hace que muchas oportunidades ni te encuentren.', medio: 'Te muestras, pero con red de seguridad: esperas a sentirte listo/a o a que te lo pidan.',
      sem: 'Elige a una persona y cuéntale en 3 líneas qué haces, para quién sirve y cuánto cuesta.', mes: 'Meta de 8 conversaciones u ofertas en 30 días (2 por semana). Anota los «no» y qué aprendiste.', tri: 'Quédate con lo que más veces te dijeron «sí» y conviértelo en tu oferta principal, por escrito y con precio.' },
    PRE: { bajo: 'Cobras menos de lo que vales o evitas hablar de dinero, y el descuento se vuelve costumbre.', medio: 'Pones precio, pero cedes rápido cuando alguien duda.',
      sem: 'Escribe tu tarifa o salario mínimo aceptable y una frase para decirlo sin disculparte.', mes: 'Sube entre 15% y 20% el precio de tu próxima oferta nueva y mide cuántas personas aceptan.', tri: 'Pide formalmente un aumento o ajusta tus tarifas, apoyándote en una lista de resultados que ya diste.' },
    TERM:{ bajo: 'Empiezas y cambias: cada plan nuevo brilla más cuando llega la parte aburrida del anterior.', medio: 'Terminas a veces, pero varios frentes a la vez dispersan tu energía.',
      sem: 'Elige UNA meta que pueda darte ingresos y escribe qué significa «terminada» (máximo 3 puntos).', mes: 'Ponle fecha dentro de 30 días. Las ideas nuevas van a una lista de «después».', tri: 'Termina, pon a prueba y mide. Solo entonces decide si cambias de enfoque.' },
    FOCO:{ bajo: 'Estás ocupado/a pero sin una cifra ni una fecha, y es fácil trabajar mucho sin acercarte.', medio: 'Tienes una idea de meta, pero sin una revisión que te mantenga en rumbo.',
      sem: 'Escribe cuánto quieres ganar dentro de 12 meses y una acción que lo acerque. Ponlo donde lo veas.', mes: 'Revisión de 15 minutos cada domingo: ¿lo que hice esta semana me acercó o solo me mantuvo ocupado/a?', tri: 'Elimina o delega una tarea que consume tiempo y no suma ingresos.' },
    DESC:{ bajo: 'Cuando algo se pone difícil escapas hacia lo agradable, y el descanso se vuelve una salida en vez de un premio.', medio: 'Tus pausas son razonables, pero a veces se alargan más de lo que quisieras.',
      sem: 'Trabaja en bloques de 45 a 50 minutos sin interrupciones; lo agradable va después del bloque.', mes: 'Limita a 30 minutos al día lo que te distrae sin acercarte a lo que quieres, con temporizador.', tri: 'Diseña tu entorno: celular lejos en horas de trabajo y un lugar fijo donde trabajar o estudiar.' },
    AHO: { bajo: 'El dinero se te escapa antes de poder usarlo para crecer.', medio: 'Ahorras, pero a mano: depende de tu fuerza de voluntad cada mes.',
      sem: 'Anota todos tus gastos durante 7 días y programa un ahorro automático el día que te pagan.', mes: 'Automatiza al menos el 10% de lo que entra y recorta 2 gastos que no extrañarías.', tri: 'Arma un fondo de emergencia de 1 mes de gastos y luego llévalo a 3.' },
    INT: { bajo: 'A veces no cumples o no avisas a tiempo, y con las mismas personas la confianza es lo que más rinde.', medio: 'Cumples la mayoría de las veces, pero todavía no se nota ni se aprovecha.',
      sem: 'Promete menos y entrega antes: en cada compromiso pon una fecha realista y avisa pronto si algo cambia.', mes: 'Pide a 3 personas con quienes trabajaste una recomendación breve que puedas mostrar.', tri: 'Reúne tus mejores resultados (fotos, cartas, cifras) en un lugar y compártelo con quien pueda contratarte.' },
    CUL: { bajo: 'Sientes culpa o incomodidad con ganar más, y eso frena sin que lo notes: al cobrar, al ofrecer, al aceptar.', medio: 'Tienes algunas dudas que aparecen justo cuando toca subir precios o pedir más.',
      sem: 'Escribe para qué quieres ganar más (libertad, tiempo, opciones) y a quién ayudarías con ese dinero.', mes: 'Observa cuándo evitas cobrar o recibir y anota la frase que te dices en ese momento.', tri: 'Si la culpa pesa mucho, conversarlo con un profesional de salud mental puede ayudarte a entender de dónde viene.' },
    APR: { bajo: 'Hace tiempo que no aprendes algo nuevo útil para ganar dinero, y tu valor se queda quieto mientras el mercado se mueve.', medio: 'Aprendes de vez en cuando, pero sin un plan.',
      sem: 'Elige UNA habilidad que se pague en lo que haces y busca un curso, tutorial o persona que te la enseñe.', mes: 'Dedica 2 horas por semana a esa habilidad y úsala en algo real (aunque sea pequeño).', tri: 'Pide opinión a 3 personas del área sobre tu trabajo y ajusta lo que vas a aprender según lo que te digan.' },
    RED: { bajo: 'Casi no tienes personas que te conozcan por lo que haces, y la mayoría de las oportunidades llegan por personas.', medio: 'Tienes algunos contactos, pero poco cuidados o poco informados de lo que ofreces.',
      sem: 'Haz una lista de 20 personas que conoces y escríbele a 3 de ellas contándoles en qué estás y qué buscas.', mes: 'Habla con 1 persona nueva a la semana del área donde quieres ganar más.', tri: 'Crea una forma simple de que te encuentren: un perfil claro con lo que haces, un número de contacto y 3 ejemplos.' },
    ESC: { bajo: 'Todo tu ingreso depende de que trabajes hoy; si paras, se acaba.', medio: 'Tienes algo de ingreso que se repite, pero todavía es poco frente al total.',
      sem: 'Haz una lista de 3 cosas que haces seguido y que se podrían empaquetar (servicio fijo, producto, plantilla, clases, alquiler).', mes: 'Crea la versión más sencilla de una de ellas y ofrécesela a 5 personas.', tri: 'Si hubo ventas, mejora y repite. Apunta a que entre 10% y 20% de lo que entra no dependa de tus horas.' }
  };
  var ALTO = 'Es una de tus fortalezas. Mantenla y cuida que no se afloje cuando suba la exigencia.';

  // ---------- Preguntas de hábitos: [dimensión, texto, [[opción, puntos 0-3]…]] ----------
  var R = [
    ['EXP', 'Cuando aparece una oportunidad (un cliente, un trabajo, un ascenso, una venta), ¿qué haces?', [['Me lanzo aunque no esté del todo listo/a', 3], ['Me preparo rápido y me lanzo', 2.5], ['Espero a sentirme bastante preparado/a', 2], ['Solo aprovecho las que me llegan por conocidos', 1.5], ['Dejo pasar la mayoría por miedo o vergüenza', 0.5], ['Casi siempre la dejo pasar', 0]]],
    ['TERM', 'De las últimas 3 cosas importantes que te propusiste (un curso, un proyecto, una meta, una tarea grande), ¿cuántas terminaste?', [['Las 3', 3], ['2 completas y la tercera casi', 2.5], ['2', 2], ['1 completa y otra a medias', 1.5], ['1', 1], ['Ninguna', 0]]],
    ['PRE', 'Cuando toca hablar de dinero por tu trabajo (un precio, una tarifa, un salario)…', [['Doy una cifra clara sin disculparme', 3], ['Doy la cifra, pero la justifico demasiado', 2.5], ['La digo, pero cedo rápido si dudan', 2], ['Depende de quién sea: a conocidos les cobro menos', 1.5], ['Prefiero que la otra persona proponga el monto', 1], ['Me da pena y suelo cobrar menos de lo que quisiera (o no cobro)', 0]]],
    ['APR', '¿Cuándo fue la última vez que aprendiste algo nuevo que te sirviera para ganar dinero o trabajar mejor?', [['En los últimos 3 meses', 3], ['Hace entre 3 y 6 meses', 2.5], ['Hace entre 6 y 12 meses', 2], ['Hace entre 1 y 3 años', 1.5], ['Hace más de 3 años', 0.5], ['No recuerdo', 0]]],
    ['FOCO', '¿Tienes claro qué ingreso quieres dentro de 12 meses y cómo lo lograrías?', [['Sí, con cifra y plan', 3], ['Con cifra y pasos generales', 2.5], ['Tengo una cifra aproximada y un plan vago', 2], ['Sé qué quiero hacer, pero no cuánto quiero ganar', 1.5], ['Solo tengo ganas de ganar más', 1], ['No lo he definido', 0]]],
    ['AHO', '¿Cuánto del dinero que manejas ahorras de forma automática, sin depender de la fuerza de voluntad?', [['10% o más, automático', 3], ['Menos de 10%, pero automático', 2.5], ['Algo, pero lo hago a mano', 2], ['Ahorro en épocas buenas y lo gasto en las malas', 1.5], ['Lo que sobra a fin de mes, si sobra', 1], ['Nada; llego justo o endeudado/a', 0]]],
    ['ESC', '¿Qué parte de lo que ingresa (a ti o a tu hogar) seguiría llegando si dejaras de trabajar un mes?', [['Más de la mitad', 3], ['Entre 30% y 50%', 2.5], ['Entre 10% y 30%', 2], ['Una parte pequeña (menos de 10%)', 1.5], ['Solo lo que me pagan después por trabajo ya hecho', 1], ['Nada: si no trabajo, no entra nada', 0]]],
    ['EXP', '¿Cuántas veces en el último mes le contaste a alguien qué sabes hacer, o le ofreciste algo (tu trabajo, un producto, tu candidatura)?', [['Más de 5 veces', 3], ['4 o 5 veces', 2.5], ['2 o 3 veces', 2], ['Una vez', 1], ['Lo pensé varias veces, pero no lo hice', 0.5], ['Ninguna', 0]]],
    ['TERM', 'Cuando lo que estás haciendo se vuelve aburrido o difícil…', [['Sigo hasta terminarlo', 3], ['Cambio la forma de hacerlo para que me cueste menos', 2.5], ['Hago una pausa y regreso', 2.5], ['Lo dejo para después y a veces lo retomo', 2], ['Busco otra cosa más atractiva', 1], ['Suelo abandonarlo', 0]]],
    ['CUL', '¿Cómo te sientes cuando piensas en ganar bastante más dinero?', [['Tranquilo/a: es libertad, tiempo y opciones', 3], ['Motivado/a, pero con algo de presión', 2.5], ['Bien, aunque con dudas', 2], ['Con miedo a perder lo que ya tengo', 1.5], ['Incómodo/a, como si estuviera «mal visto»', 1], ['Culpable o con mucha ansiedad', 0]]],
    ['PRE', '¿Cuándo fue la última vez que subiste tus precios o pediste un aumento, una mejora o una compensación?', [['En los últimos 12 meses', 3], ['Hace entre 1 y 2 años', 2.5], ['Hace entre 2 y 3 años', 2], ['Hace más de 3 años', 1], ['Me los han subido sin pedirlo, pero yo no pido', 1], ['Nunca lo he hecho', 0]]],
    ['APR', 'Cuando alguien te dice que algo de tu trabajo se puede hacer mejor…', [['Pregunto cómo y lo aplico', 3], ['Lo escucho y lo pienso', 2.5], ['Me cuesta, pero termino haciéndole caso', 2], ['Me lo tomo personal unos días', 1.5], ['Me pongo a la defensiva', 1], ['Prefiero no recibir opiniones', 0]]],
    ['DESC', '¿Cuánto tiempo al día se te va en cosas que te entretienen pero no te acercan a lo que quieres lograr?', [['Menos de 30 minutos', 3], ['Entre 30 minutos y 1 hora', 2.5], ['Entre 1 y 2 horas', 1.5], ['Entre 2 y 3 horas', 1], ['Entre 3 y 5 horas', 0.5], ['Más de 5 horas', 0]]],
    ['AHO', '¿Sabes cuánto gastas al mes y en qué?', [['Sí, lo llevo registrado', 3], ['Lo reviso en el banco o en una app cada mes', 2.5], ['Tengo una idea aproximada', 2], ['Sé lo fijo (alquiler, recibos), pero no lo demás', 1.5], ['Muy poca idea', 1], ['No tengo idea', 0]]],
    ['INT', 'Cuando prometes algo (una fecha, una entrega, un favor), ¿qué tan seguido cumples?', [['Casi siempre; la gente confía en mí', 3], ['Casi siempre, y si algo cambia aviso con tiempo', 3], ['La mayoría de las veces', 2], ['Cumplo con quienes más importan; con otros me cuesta', 1.5], ['A veces fallo y me cuesta avisar', 1], ['Con frecuencia no cumplo', 0]]],
    ['CUL', '¿Qué piensas de la gente que gana mucho dinero?', [['Que lo logra aportando valor, y que yo también puedo', 3], ['Que trabajan duro, aunque algunos tienen ventajas', 2.5], ['Depende de cada caso', 2], ['Que lo logran, pero a un costo que yo no quiero pagar', 1.5], ['Que suele tener suerte o ventajas', 1], ['Que casi siempre hay algo turbio', 0]]]
  ];
  var NINGUNA = 'Ninguna de estas me describe';

  // ---------- Pasos del cuestionario ----------
  // tipo: uno | multi | texto | moneda | rasgo.  `ops` puede ser función (depende de la moneda o de respuestas previas).
  var PASOS = (function () {
    var p = [], L = function (a) { return a.map(function (x) { return Array.isArray(x) ? x[0] : x; }); };
    function add(o) { p.push(o); }
    add({ id: 'sit', sec: 'Tu punto de partida', tipo: 'multi', q: '¿Cuáles describen tu situación hoy?', sub: 'Elige todas las que apliquen (hasta 3). Por ejemplo, un empleo y un negocio propio a la vez.', ops: function () { return L(SIT); }, max: 3 });
    add({ id: 'moneda', sec: 'Tu punto de partida', tipo: 'moneda', q: '¿En qué moneda piensas tus ingresos?' });
    add({ id: 'meta', sec: 'Tu meta', tipo: 'uno', q: '¿Cuánto necesitas ganar al mes para vivir con tranquilidad?', sub: 'Piensa en lo que de verdad necesitas para cubrir tu vida sin apuros, no en el máximo que soñarías. Con eso armamos un plan creíble.', ops: function () { return mon(S.moneda).metas.map(function (x) { return x[1]; }); } });
    add({ id: 'sueno', sec: 'Tu meta', tipo: 'uno', q: '¿Y cuánto te gustaría ganar al mes si todo saliera bien?', sub: 'Piensa en darte tus gustos y algunos lujos: viajes, salidas, un carro mejor. Elige un monto mayor al anterior; si ya elegiste el más alto, deja el mismo.', ops: function () { return mon(S.moneda).metas.map(function (x) { return x[1]; }); } });
    add({ id: 'plazo', sec: 'Tu meta', tipo: 'uno', q: '¿Cuánto tiempo puedes esperar para ver tus primeros ingresos nuevos?', sub: 'Es lo que tu situación permite, no lo que desearías. Con esto elegimos entre rutas rápidas y rutas que tardan más pero rinden más.', ops: function () { return PLAZO; } });
    add({ id: 'objetivo', sec: 'Tu meta', tipo: 'multi', q: '¿Qué quieres lograr?', sub: 'Elige todo lo que te interese.', ops: function () { return OBJ; }, max: 7 });
    add({ id: 'edad', sec: 'Tu dinero hoy', tipo: 'uno', q: '¿En qué rango de edad estás?', ops: function () { return EDAD; }, sub: 'Sirve para ajustar las opciones a tu etapa; no cambia tu puntaje.' });
    add({ id: 'zona', sec: 'Tu dinero hoy', tipo: 'uno', q: '¿Dónde vives?', ops: function () { return ZONA; } });
    add({ id: 'fuentes', sec: 'Tu dinero hoy', tipo: 'multi', q: '¿De dónde viene el dinero que entra hoy?', ops: function () { return FUENTES; }, ninguna: 'Por ahora no entra dinero propio', max: 7 });
    add({ id: 'holgura', sec: 'Tu dinero hoy', tipo: 'uno', q: 'Después de pagar lo básico del mes, ¿cómo quedas?', ops: function () { return L(HOLG); } });
    add({ id: 'ahorros', sec: 'Tu dinero hoy', tipo: 'uno', q: '¿Cuánto tienes ahorrado?', ops: function () { return AHORROS; } });
    add({ id: 'ingreso', sec: 'Tu dinero hoy', tipo: 'uno', q: '¿Cuánto ingresa al mes por tu trabajo hoy, después de impuestos?', sub: 'Un aproximado sirve. Es opcional: si prefieres no decirlo, lo estimamos a partir de tu meta.', ops: function () { return mon(S.moneda).rangos.map(function (x) { return x[1]; }).concat(['Prefiero no decirlo']); } });
    add({ id: 'horas', sec: 'Tu tiempo', tipo: 'uno', q: '¿Cuántas horas a la semana podrías dedicar a ganar más dinero?', sub: 'Además de lo que ya haces.', ops: function () { return L(HORAS); } });
    add({ id: 'horario', sec: 'Tu tiempo', tipo: 'multi', q: '¿En qué horarios podrías hacerlo?', ops: function () { return HORARIO; }, max: 5 });
    add({ id: 'resp', sec: 'Tu tiempo', tipo: 'multi', q: '¿Qué responsabilidades te quitan tiempo o energía?', ops: function () { return RESP; }, ninguna: 'No tengo responsabilidades que me quiten tiempo', max: 6 });
    add({ id: 'mov', sec: 'Tu tiempo', tipo: 'multi', q: '¿Cómo te mueves y dónde puedes trabajar? Elige todo lo que aplique.', ops: function () { return MOV; }, max: 4 });
    add({ id: 'hab', sec: 'Lo que sabes hacer', tipo: 'multi', q: '¿Qué sabes hacer? Elige todo lo que quieras (hasta 8).', sub: 'Incluye lo que haces en casa o por gusto, aunque nunca te hayan pagado por eso.', ops: function () { return HAB; }, max: 8 });
    add({ id: 'fuerte', sec: 'Lo que sabes hacer', tipo: 'multi', q: '¿En cuáles te sientes más fuerte? Elige hasta 3.', ops: function () { return (S.a.hab || []).filter(function (i) { return i >= 0; }).map(function (i) { return HAB[i]; }); }, max: 3, si: function () { return (S.a.hab || []).filter(function (i) { return i >= 0; }).length >= 2; }, mapa: function () { return (S.a.hab || []).filter(function (i) { return i >= 0; }); } });
    add({ id: 'exper', sec: 'Lo que sabes hacer', tipo: 'uno', q: '¿Cuánta experiencia tienes en lo que mejor haces?', ops: function () { return EXPE; } });
    add({ id: 'piden', sec: 'Lo que sabes hacer', tipo: 'multi', q: '¿Qué te piden otras personas con frecuencia?', ops: function () { return PIDEN; }, ninguna: 'Nada en particular', max: 10 });
    add({ id: 'estud', sec: 'Lo que sabes hacer', tipo: 'uno', q: '¿Qué estudios tienes?', ops: function () { return ESTUD; } });
    add({ id: 'idiom', sec: 'Lo que sabes hacer', tipo: 'multi', q: '¿Qué idiomas manejas?', ops: function () { return IDIOMAS; }, max: 4 });
    add({ id: 'sabe', sec: 'Lo que sabes hacer', tipo: 'texto', q: 'Cuéntanos con tus palabras algo que sabes hacer bien o en lo que has trabajado.', sub: 'Opcional, pero mientras más digas, más personal será tu informe. Por ejemplo: «hago pasteles para cumpleaños» o «llevé la contabilidad de una ferretería por 6 años».' });
    add({ id: 'idea', sec: 'Lo que sabes hacer', tipo: 'texto', q: '¿Tienes alguna idea para ganar dinero que ya hayas pensado?', sub: 'Opcional. Cuéntala aunque sea a medias.' });
    add({ id: 'recursos', sec: 'Lo que tienes a mano', tipo: 'multi', q: '¿Con qué cuentas hoy?', ops: function () { return RECURSOS; }, ninguna: 'No tengo ninguno de estos', max: 12 });
    add({ id: 'red', sec: 'Lo que tienes a mano', tipo: 'uno', q: '¿Cuántas personas conoces que podrían contratarte, comprarte o recomendarte?', ops: function () { return L(RED); } });
    add({ id: 'redes', sec: 'Lo que tienes a mano', tipo: 'uno', q: '¿Cómo usas las redes sociales?', ops: function () { return L(REDES); } });
    add({ id: 'riesgo', sec: 'Lo que tienes a mano', tipo: 'uno', q: '¿Cuánto estás dispuesto/a a invertir o arriesgar para ganar más?', ops: function () { return L(RIESGO); } });
    R.forEach(function (r, i) { add({ id: 'r' + i, sec: 'Cómo eres (sin respuestas buenas ni malas)', tipo: 'rasgo', dim: r[0], q: r[1], ops: r[2], idx: i }); });
    add({ id: 'pref', sec: 'Lo que te frena', tipo: 'multi', q: '¿Con qué tipo de trabajo te sientes más cómodo/a?', sub: 'Elige todo lo que te guste.', ops: function () { return PREF; }, max: 8 });
    add({ id: 'obst', sec: 'Lo que te frena', tipo: 'multi', q: '¿Qué es lo que más te frena hoy? Elige hasta 2.', ops: function () { return OBST; }, max: 2 });
    return p;
  })();
  function pasos() { return PASOS.filter(function (s) { return !s.si || s.si(); }); }

  // ---------- Estado ----------
  var S = { paso: 0, moneda: 'CRC', local: 'CRC', elegida: false, pais: '', a: {}, ro: {}, ia: null, sinIA: false, sid: '', precio: '', firma: '', paid: false };
  try { var g = JSON.parse(localStorage.getItem(KEY) || 'null'); if (g && g.v === 2 && g.s) S = g.s; } catch (e) {}
  ['sit', 'objetivo', 'mov'].forEach(function (k) { if (typeof S.a[k] === 'number') S.a[k] = [S.a[k]]; });
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, s: S })); } catch (e) {} }
  function reiniciar() { S = { empezo: true, paso: 0, moneda: S.moneda, local: S.local, elegida: S.elegida, pais: S.pais, a: {}, ro: {}, ia: null, sinIA: false, sid: '', precio: '', firma: '', paid: false }; guardar(); pintar(); }

  function aid() { try { var a = localStorage.getItem('ingresos_aid'); if (!a) { a = (self.crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^\w-]/g, ''); localStorage.setItem('ingresos_aid', a); } return a; } catch (e) { return null; } }
  function esYo() { try { if (/[?&]yo=1\b/.test(location.search)) localStorage.setItem('ingresos_yo', '1'); if (/[?&]yo=0\b/.test(location.search)) localStorage.removeItem('ingresos_yo'); return localStorage.getItem('ingresos_yo') === '1'; } catch (e) { return false; } }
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
    var red = val('red') != null && val('red') >= 0 ? RED[val('red')][1] : 1.5, redes = val('redes') != null && val('redes') >= 0 ? REDES[val('redes')][1] : 1, rec = val('recursos') || [];
    var bonus = (rec.indexOf(8) >= 0 || rec.indexOf(9) >= 0) ? 3 : 0;
    out.RED = Math.min(1, (0.6 * red + 0.25 * redes + 0.15 * bonus) / 3);
    return out;
  }
  function total(p) { return Object.keys(DIM).reduce(function (s, k) { return s + DIM[k].w * p[k]; }, 0); }
  function factores() {
    var f = 1, sit = val('sit'), hol = val('holgura'), rg = val('riesgo'), h = val('horas'), rec = (val('recursos') || []).filter(function (i) { return i >= 0; }).length;
    var sl = (sit || []).filter(function (i) { return i >= 0; }), s = sl.length ? sl.reduce(function (a, i) { return a + SIT[i][1]; }, 0) / sl.length : 1, hh = HORAS[h >= 0 && h != null ? h : 2][1], ho = HOLG[hol >= 0 && hol != null ? hol : 1][1], ri = RIESGO[rg >= 0 && rg != null ? rg : 1][1];
    return s * hh * ho * ri * (0.92 + 0.025 * Math.min(6, rec));
  }
  function tasa(q, esc) { var g = (0.004 + 0.019 * q) * factores() + 0.004 * esc; return Math.max(0.002, Math.min(0.045, g)); }
  function ingresoSaltado() { var i = val('ingreso'); return i != null && i >= mon(S.moneda).rangos.length; }
  function ingresoHoy() { var i = val('ingreso'); if (ingresoSaltado()) return Math.round(metaVal() * 0.55); return i != null && i >= 0 ? mon(S.moneda).rangos[i][0] : 0; }
  function suenoVal() { var i = val('sueno'); return i != null && i >= 0 ? mon(S.moneda).metas[i][0] : 0; }
  function metaVal() { var i = val('meta'); return i != null && i >= 0 ? mon(S.moneda).metas[i][0] : 0; }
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
    return { p: p, q: q, g: g, filas: filas, orden: orden, peor: orden[0], con36: con36, sin36: sin36, mejora36: con36 - sin36, serie: serie, extra12: extra12, I0: I0, estimado: ingresoSaltado() && I0 > 0, meta: meta, sueno: suenoVal(), mesesMeta: mesesMeta };
  }

  // ---------- Perfil que se envía a la IA (todo en texto legible) ----------
  function perfilIA(M) {
    var c = mon(S.moneda), orden = M.orden;
    return { pais: PAISES[S.pais] || '', moneda: c.nom, simbolo: c.sim, situacion: etiquetas(SIT, 'sit').join(' + '), edad: etiqueta(EDAD, 'edad'), zona: etiqueta(ZONA, 'zona'),
      ingreso: M.I0, meta: M.meta, sueno: M.sueno > M.meta ? M.sueno : 0, plazo: etiqueta(PLAZO, 'plazo'), objetivo: etiquetas(OBJ, 'objetivo').join('; '), fuentes: etiquetas(FUENTES, 'fuentes'), holgura: etiqueta(HOLG, 'holgura'), ahorros: etiqueta(AHORROS, 'ahorros'),
      horas: etiqueta(HORAS, 'horas'), horario: etiquetas(HORARIO, 'horario'), responsabilidades: etiquetas(RESP, 'resp'), movilidad: etiquetas(MOV, 'mov').join('; '),
      habilidades: etiquetas(HAB, 'hab'), fuertes: (val('fuerte') || []).filter(function (i) { return i >= 0; }).map(function (i) { return HAB[(val('hab') || []).filter(function (x) { return x >= 0; })[i]]; }).filter(Boolean),
      experiencia: etiqueta(EXPE, 'exper'), piden: etiquetas(PIDEN, 'piden'), estudios: etiqueta(ESTUD, 'estud'), idiomas: etiquetas(IDIOMAS, 'idiom'), sabe: val('sabe') || '', idea: val('idea') || '',
      recursos: etiquetas(RECURSOS, 'recursos'), red: etiqueta(RED, 'red'), redes: etiqueta(REDES, 'redes'), riesgo: etiqueta(RIESGO, 'riesgo'), prefiere: etiquetas(PREF, 'pref'), obstaculos: etiquetas(OBST, 'obst'),
      fuertesHabitos: orden.slice(-3).reverse().map(function (k) { return DIM[k].n; }), debilesHabitos: orden.slice(0, 3).map(function (k) { return DIM[k].n; }) };
  }

  // ---------- Pantallas del cuestionario ----------
  var SEC_CORTO = { 'Cómo eres (sin respuestas buenas ni malas)': 'Cómo eres' };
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
    $app.innerHTML = '<section class="land-hero"><div class="land-copy"><h1>¿Hasta dónde puede llegar tu ingreso?</h1>' +
      '<p>Contesta unas preguntas y mira tu ruta a 6 meses, 1 año y 5 años, en tu moneda. Después, si quieres, recibes un plan hecho con lo que tú sabes hacer.</p>' +
      '<p class="quick-t">Haz el test. Empieza con un toque: ¿cuál te describe hoy?</p><div class="quick">' + [[0,'Tengo un empleo'],[2,'Trabajo por mi cuenta'],[3,'Tengo un negocio'],[5,'Busco empleo'],[7,'Estudio']].map(function (q) { return '<button data-a="q1" data-j="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      '<span class="fine">Unos 8 minutos en total, puedes parar cuando quieras · sin crear cuenta</span></div>' +
      '<div class="land-art"><svg viewBox="0 0 560 520" preserveAspectRatio="' + (mv ? 'xMidYMax meet' : 'xMidYMax slice') + '" role="img" aria-label="Un sendero que sube hacia la cumbre con campamentos a 6 meses, 1 año, 3 años y 5 años">' +
      '<defs><radialGradient id="sol"><stop offset="0" stop-color="#ffe3b0"/><stop offset=".45" stop-color="#f6a23a" stop-opacity=".9"/><stop offset="1" stop-color="#f6a23a" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="478" cy="330" r="140" fill="url(#sol)"/>' +
      '<path d="M0 520V380C50 352 90 332 140 358S210 330 270 300 350 252 410 290 500 330 560 280V520Z" fill="#14505a" opacity=".92"/>' +
      '<path d="M0 520V430C60 402 120 420 180 402S290 352 350 382 480 430 560 392V520Z" fill="#0f3a47"/>' +
      '<path d="M0 520V480C90 462 170 472 255 452S450 470 560 446V520Z" fill="#0b2a36"/>' +
      '<path id="trk" class="tr" pathLength="1" d="' + ruta + '"/><g id="camps"></g>' +
      '<g class="flag" transform="translate(502 152)"><path d="M0 0V-46" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M0 -46h30l-8 10 8 10H0z" fill="#f6a23a"/></g>' +
      '</svg></div></section>' +
      '<section class="land-more"><div><span><h2>Tu proyección, en tu moneda</h2><p>Cifras a 6 meses, 1, 3 y 5 años, ajustadas a tu país y a tu situación, con un escenario prudente, uno probable y uno ambicioso.</p></span>' +
      '<span><h2>Rutas hechas con lo que sabes hacer</h2><p>Sea que trabajes, estudies, emprendas, cuides a tu familia o busques empleo: el plan parte de tus habilidades reales, no de una lista genérica.</p></span>' +
      '<span><h2>Sin respuestas buenas ni malas</h2><p>Ocho tramos cortos. Puedes salir y volver: tu avance se guarda en este dispositivo.</p></span>' +
      '<button class="cta" data-a="empezar" style="margin-top:6px">Hacer el test</button></div></section>';
    var path = document.getElementById('trk'), g = document.getElementById('camps');
    if (path && path.getTotalLength) {
      var Ltot = path.getTotalLength(), pts = [[0.3, '6 meses'], [0.52, '1 año'], [0.76, '3 años']];
      g.innerHTML = pts.map(function (c, k) { var p = path.getPointAtLength(Ltot * c[0]); return '<g class="camp" style="animation-delay:' + (0.4 + 3 * c[0]).toFixed(2) + 's"><circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="9" fill="#0d2b3a" stroke="#ffd9a0" stroke-width="3.5"/><text x="' + (p.x > 330 ? p.x - 16 : p.x + 16).toFixed(1) + '" y="' + (p.y + 26).toFixed(1) + '"' + (p.x > 330 ? ' text-anchor="end"' : '') + '>' + c[1] + '</text></g>'; }).join('') +
        '<g class="camp" style="animation-delay:3.2s"><text x="470" y="100" text-anchor="middle">5 años</text></g>';
    }
    window.scrollTo(0, 0);
  }
  function pintar() {
    document.body.classList.remove('land');
    var L = pasos(), i = Math.min(S.paso, L.length);
    if (i >= L.length) return finalizar();
    if (!S.empezo && i === 0 && !Object.keys(S.a).length) return inicio();
    var s = L[i], h = cabecera(i, L.length, s.sec) + '<section class="q">' + (i === 0 ? '<p class="intro">Responde con sinceridad: no hay respuestas buenas ni malas. Puedes ir a tu ritmo y salir y volver cuando quieras.</p>' : '');
    h += '<h2>' + esc(s.q) + '</h2>' + (s.sub ? '<p class="sub">' + esc(s.sub) + '</p>' : '');
    if (s.tipo === 'moneda') {
      var loc = mon(S.local), ops = S.local === 'USD' ? [mon('USD').nombre] : [loc.nombre, mon('USD').nombre];
      h += '<div class="ops dos">' + ops.map(function (o, j) { return '<button class="op' + ((S.moneda === 'USD') === (S.local === 'USD' ? true : j === 1) ? ' on' : '') + '" data-j="' + j + '"><span class="tx">' + esc(o) + '</span></button>'; }).join('') + '</div>';
    } else if (s.tipo === 'uno') {
      var o = s.ops(), sel = val(s.id); h += '<div class="ops">' + o.map(function (t, j) { return '<button class="op' + (sel === j ? ' on' : '') + '" data-j="' + j + '"><span class="tx">' + esc(t) + '</span></button>'; }).join('') + '</div>';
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
    if (a === 'q1') { S.empezo = true; S.paso = 0; S.a.sit = [Number(b.dataset.j)]; guardar(); track('cta'); siguiente(); return; }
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
    if (s.tipo === 'moneda') { var nueva = S.local === 'USD' ? 'USD' : (b.dataset.j === '1' ? 'USD' : S.local); if (nueva !== S.moneda) { delete S.a.ingreso; delete S.a.meta; } S.moneda = nueva; S.elegida = true; guardar(); setTimeout(siguiente, 200); return; }
    if (s.tipo === 'uno') { S.a[s.id] = Number(b.dataset.j); if (s.id === 'sit' || s.id === 'hab') {} Array.prototype.forEach.call(b.parentNode.children, function (x) { x.classList.toggle('on', x === b); }); guardar(); setTimeout(siguiente, 200); return; }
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
  var MENSAJES = ['Leyendo lo que contaste…', 'Buscando oportunidades que calcen con lo que sabes hacer…', 'Ajustando las cifras a tu país…', 'Armando tu plan paso a paso…'];
  var CFG = { clientId: '' };
  var CLAVE = (function () { try { var m = location.search.match(/[?&]clave=([\w-]{6,80})/); if (m) localStorage.setItem('ingresos_clave', m[1]); return localStorage.getItem('ingresos_clave') || ''; } catch (e) { return ''; } })();
  function post(body) { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (j) { j.__s = r.status; return j; }); }); }
  function minUSD() { var i = val('ingreso'); if (i == null || i < 0 || ingresoSaltado()) return 0; var c = mon(S.moneda).rangos[i]; return (c[2] || 0) / TABLA[S.moneda][1]; }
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
    $app.innerHTML = '<section class="q calc"><div class="pulso"></div><h2 id="msg">' + MENSAJES[0] + '</h2><p class="sub">Esto toma unos segundos: tu informe se escribe a tu medida.</p></section>';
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
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="graf" role="img" aria-label="Proyección de ingresos mensuales a 5 años">' + g + '<path d="' + band + '" class="banda"/><path d="' + path('base') + '" class="lbase"/><path d="' + path('p') + '" class="lprob"/>' +
      '<circle cx="' + X(60) + '" cy="' + Y(u.p).toFixed(1) + '" r="4.5" class="pt"/><text x="' + (X(60) - 8) + '" y="' + (Y(u.p) - 10).toFixed(1) + '" text-anchor="end" class="lbl">Probable ≈ ' + esc(dinero(u.p)) + '</text><text x="' + (X(60) - 8) + '" y="' + (Y(u.base) - 8).toFixed(1) + '" text-anchor="end" class="lbl2">Si sigues igual ≈ ' + esc(dinero(u.base)) + '</text></svg>';
  }
  var TIPO_N = { empleo: 'Empleo', servicio: 'Servicio', producto: 'Producto', digital: 'En línea', negocio: 'Negocio', ascenso: 'Subir donde estás' };
  function bloqueIA(I, M) {
    if (!I) return '<section class="blq"><h2>Tus rutas de ingreso</h2><p class="lead">No se pudo generar la parte personalizada esta vez.</p><div class="acc"><button class="btn" data-a="conia">Intentar generarla de nuevo</button></div></section>';
    var rutas = I.rutas.map(function (r, i) {
      var inv = r.inversion > 0 ? dinero(r.inversion) : 'Casi nada';
      return '<div class="ruta' + (i === 0 ? ' top' : '') + '"><div class="rh"><span class="rn">' + (i + 1) + '</span><div><h3>' + esc(r.nombre) + (i === 0 ? ' <em>la que mejor te calza</em>' : '') + '</h3><span class="tipo">' + (TIPO_N[r.tipo] || 'Servicio') + '</span></div></div>' +
        '<p>' + esc(r.porque) + '</p>' + (r.ejemplo ? '<p class="ej"><b>Cómo se ve:</b> ' + esc(r.ejemplo) + '</p>' : '') +
        '<div class="cifras"><div><span>Ingreso extra posible</span><b>' + dinero(r.min) + ' a ' + dinero(r.max) + '</b><em>al mes, ya funcionando</em></div><div><span>Primer ingreso</span><b>≈ ' + (r.semanas <= 0 ? 'de inmediato' : r.semanas + ' semanas') + '</b></div><div><span>Para empezar</span><b>' + inv + '</b></div><div><span>Tiempo que pide</span><b>' + (r.horas || '—') + (r.horas ? ' h/sem' : '') + '</b></div></div>' +
        '<p class="paso1"><b>Tu primer paso esta semana:</b> ' + esc(r.paso) + '</p></div>';
    }).join('');
    var suma = I.rutas.slice(0, 2).reduce(function (s, r) { return s + r.min; }, 0), sumaMax = I.rutas.slice(0, 2).reduce(function (s, r) { return s + r.max; }, 0);
    var tot = M.I0 + suma, resumenMeta = M.meta ? (tot >= M.meta ? 'Con eso llegarías a tu meta de ' + dinero(M.meta) + ' al mes.' : 'Con eso te acercas a tu meta de ' + dinero(M.meta) + ' al mes; el resto vendría de crecer en cada una con el tiempo.') : '';
    return '<section class="blq pago">' + cinta('Parte de pago · tus rutas') + '<h2>Tus rutas de ingreso</h2><p class="lead">Cuatro oportunidades pensadas con lo que sabes hacer, lo que tienes y el tiempo que dijiste que tienes. Las cifras son estimaciones prudentes para tu país.</p>' + rutas +
      '<div class="dato">Si pones en marcha las dos primeras y llegan a su nivel prudente, sumarías unos <b>' + dinero(suma) + '</b> al mes (hasta unos <b>' + dinero(sumaMax) + '</b> en un buen caso). ' + resumenMeta + '</div></section>';
  }
  // ---------- Cobro (PayPal) ----------
  function aprox() {
    var usd = Number(S.precio || 3);
    if (S.moneda === 'USD') return 'US$' + usd.toFixed(2);
    var c = mon(S.moneda), v = usd * TABLA[S.moneda][1], paso = c.paso;
    return '≈ ' + c.sim + grupos(Math.max(paso, Math.round(v / paso) * paso));
  }
  function muro() {
    var li = ['Tus <b>4 rutas de ingreso</b> hechas con lo que sabes hacer, con ejemplos, cifras en tu moneda y el primer paso de cada una', 'Lo que juega a tu favor y lo que te frena, con qué hacer en cada caso', 'Tu <b>mapa de hábitos</b> y la palanca que más te conviene mover', 'Tu <b>plan paso a paso</b>: primera semana, primer mes, meses 2 y 3, y hasta el mes 12', 'Cuidados para tu caso e ideas para tu día a día'];
    return '<section class="blq muro"><h2>Tu informe personalizado</h2><p class="lead">Ya viste hacia dónde van tus ingresos. Falta lo más útil: qué hacer, en tu caso, para llegar ahí.</p><ul class="lista">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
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
    var M = modelo(), P = !!(S.paid && S.ia), I = P ? S.ia : null, pts = Math.round(M.q * 100), niv = pts < 35 ? 'Punto de partida' : pts < 55 ? 'En construcción' : pts < 75 ? 'En marcha' : 'Listo para escalar';
    var f6 = M.filas[0], f12 = M.filas[1], I0 = M.I0;
    var titulo = I0 > 0 ? 'Con tus hábitos de hoy, tu ingreso podría pasar de ' + (M.estimado ? 'unos ' : '') + '<b>' + dinero(I0) + '</b>' + (M.estimado ? ' (estimado)' : '') + ' a unos <b>' + dinero(f12.p) + '</b> al mes en 12 meses.' : 'Con tus hábitos de hoy, podrías llegar a unos <b>' + dinero(f12.p) + '</b> al mes en 12 meses.';
    function metaDato(v, nom) {
      if (!v) return '';
      if (I0 >= v) return '<p class="dato">' + nom + ' (<b>' + dinero(v) + '</b> al mes): ya lo alcanzas hoy.</p>';
      var mm = null; for (var k = 1; k <= 60; k++) if (ruta(M.g, k, I0) >= v) { mm = k; break; }
      return '<p class="dato">' + nom + ' (<b>' + dinero(v) + '</b> al mes): ' + (mm ? 'lo alcanzarías en unos <b>' + (mm < 24 ? mm + ' meses' : (Math.round(mm / 12 * 10) / 10) + ' años') + '</b> solo con el ritmo de tus hábitos; con las rutas de más abajo puede ser antes.' : 'no se alcanza en 5 años solo con el ritmo de tus hábitos; necesitas las nuevas rutas de más abajo y mejorar tus hábitos.') + '</p>';
    }
    var meta = metaDato(M.meta, 'Vivir con tranquilidad') + (M.sueno > M.meta ? metaDato(M.sueno, 'Darte tus gustos y lujos') : '');
    var h = '<article class="inf">' +
      '<section class="hero"><p class="etq">Tu informe</p><h1>' + titulo + '</h1>' +
      '<div class="score"><div class="sc-n"><b>' + pts + '</b><span>/100</span></div><div class="sc-t"><strong>' + niv + '</strong><span>Tu capacidad actual de hacer crecer tus ingresos, según 11 hábitos.</span><div class="sc-bar"><i style="width:' + pts + '%"></i></div></div></div>' +
      '<div class="dos-k"><div class="k"><span>En 6 meses</span><b>' + dinero(f6.p) + '</b><em>entre ' + dinero(f6.c) + ' y ' + dinero(f6.a) + '</em></div><div class="k"><span>En 1 año</span><b>' + dinero(f12.p) + '</b><em>entre ' + dinero(f12.c) + ' y ' + dinero(f12.a) + '</em></div></div>' + meta +
      (I ? '<div class="resumen"><h2>Tu situación en pocas palabras</h2><p>' + esc(I.resumen) + '</p></div><p class="gancho">La ruta que mejor te calza: <b>' + esc(I.rutas[0].nombre) + '</b>. ' + (PAGO_ACTIVO ? 'Desbloquea el informe para ver cómo empezar.' : 'Más abajo está cómo empezar.') + '</p>' : '') + '</section>' +

      (I ? '<section class="blq pago">' + cinta('Parte de pago · fortalezas y frenos') + '<h2>Lo que juega a tu favor y lo que te frena</h2><div class="dosc"><div><h3 class="ok">A tu favor</h3>' + I.fortalezas.map(function (f) { return '<div class="it"><b>' + esc(f.titulo) + '</b><p>' + esc(f.detalle) + '</p></div>'; }).join('') + '</div><div><h3 class="no">Lo que te frena</h3>' + I.frenos.map(function (f) { return '<div class="it"><b>' + esc(f.titulo) + '</b><p>' + esc(f.detalle) + '</p><p class="como"><b>Qué hacer:</b> ' + esc(f.como) + '</p></div>'; }).join('') + '</div></div></section>' : '') +

      (P ? bloqueIA(I, M) : '') +

      '<section class="blq">' + '<h2>Tu proyección a 5 años</h2><p class="lead">Tres escenarios sobre tu ritmo de crecimiento: <b>prudente</b> si aplicas poco, <b>probable</b> si mantienes los cambios y <b>ambicioso</b> si te los tomas muy en serio. La línea punteada es lo que pasaría si todo sigue igual.</p>' +
      '<div class="tabla"><table><thead><tr><th>Plazo</th><th>Si sigues igual</th><th>Prudente</th><th class="pr">Probable</th><th>Ambicioso</th></tr></thead><tbody>' + M.filas.map(function (f) { var l = f.m < 12 ? f.m + ' meses' : (f.m / 12) + (f.m === 12 ? ' año' : ' años'); return '<tr><th>' + l + '</th><td>' + dinero(f.base) + '</td><td>' + dinero(f.c) + '</td><td class="pr">' + dinero(f.p) + '</td><td>' + dinero(f.a) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      grafico(M) + '<p class="nota">Ingreso mensual estimado. La franja es el rango entre prudente y ambicioso. Es un modelo sencillo, no una promesa.</p>' +
      (M.estimado ? '<p class="dato">No indicaste tu ingreso actual, así que la proyección parte de una estimación calculada a partir de tu meta. Si lo agregas, las cifras se afinan.</p>' : '') + (I0 > 0 ? '' : '<p class="dato">Como hoy no tienes ingresos propios, la proyección arranca con un primer ingreso modesto alrededor del tercer mes.</p>') + '</section>' + (P ? '' : muro()) +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · tu mapa de hábitos') + '<h2>Tu mapa de hábitos</h2><p class="lead">Cada barra es un hábito que mueve tus ingresos. Los más cortos son donde más ganas por mejorar.</p><div class="mapa">' +
      M.orden.map(function (k) { var v = Math.round(M.p[k] * 100), n = nivel(M.p[k]); return '<div class="fila ' + n + '"><span class="nm">' + DIM[k].n + '</span><span class="bar"><i style="width:' + Math.max(4, v) + '%"></i></span><span class="tg">' + (n === 'alto' ? 'Fortaleza' : n === 'medio' ? 'En desarrollo' : 'Freno') + '</span></div>'; }).join('') + '</div>' +
      '<div class="palanca"><b>Tu mayor palanca: ' + esc(DIM[M.peor].n.toLowerCase()) + '.</b> ' + (M.mejora36 > M.sin36 * 0.02 + 1 ? 'Si llevas tus 3 hábitos más débiles a nivel alto, tu ingreso mensual dentro de 3 años pasaría de unos <b>' + dinero(M.sin36) + '</b> a unos <b>' + dinero(M.con36) + '</b>.' : 'Ya estás en un nivel alto: tu trabajo ahora es sostener estos hábitos mientras subes la exigencia.') + '</div></section>' : '') +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · plan paso a paso') + '<h2>Tu plan paso a paso</h2>' + (I ? '<div class="etapas">' + [['semana1', 'Tu primera semana'], ['mes1', 'En tu primer mes'], ['meses2a3', 'Meses 2 y 3'], ['meses4a12', 'Meses 4 a 12']].map(function (e) { return '<div class="etapa"><h3>' + e[1] + '</h3><ul>' + I.plan[e[0]].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>' : '') +
      '<h3 class="sub3">Los 3 hábitos en los que más te conviene trabajar</h3>' + M.orden.slice(0, 3).map(function (k, idx) { var n = nivel(M.p[k]), pl = PLAN[k]; return '<div class="paso"><div class="pn">' + (idx + 1) + '</div><div class="pc"><h3>' + DIM[k].n + '</h3><p class="dg">' + (n === 'alto' ? ALTO : pl[n === 'bajo' ? 'bajo' : 'medio']) + '</p><ol class="lin"><li><b>Esta semana</b><span>' + pl.sem + '</span></li><li><b>En 30 días</b><span>' + pl.mes + '</span></li><li><b>En 90 días</b><span>' + pl.tri + '</span></li></ol></div></div>'; }).join('') +
      '<div class="semana"><h3>Tu semana tipo</h3><ul>' + semanaTipo(M).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div></section>' : '') +

      (I && I.advertencias.length ? '<section class="blq pago">' + cinta('Parte de pago · cuidados') + '<h2>Cuidado con esto</h2><ul class="adv">' + I.advertencias.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>' : '') +

      (P ? '<section class="blq pago">' + cinta('Parte de pago · tu ideario') + '<h2>Tu ideario personal</h2><p class="lead">Ideas simples para ganar más dinero, ordenadas según lo que más te hace falta. <b>Empieza por las dos primeras.</b></p>' +
      M.orden.map(function (k, i) { var n = nivel(M.p[k]); return '<div class="idea' + (i < 2 ? ' top' : '') + '"><div class="in">' + (i + 1) + '</div><div><h3>' + DIM[k].idea + (i < 2 ? ' <em>empieza aquí</em>' : '') + '</h3><p>' + DIM[k].txt + '</p><p class="tu"><b>En tu caso:</b> ' + (n === 'alto' ? 'ya lo haces bien.' : n === 'medio' ? 'vas a medio camino.' : 'es un punto débil hoy.') + '</p></div></div>'; }).join('') + '</section>' : '') +

      '<section class="blq cierre"><h2>Una pregunta para cada domingo</h2><p class="pq">«¿Lo que hice esta semana me acercó a lo que quiero ganar, o solo me mantuvo ocupado/a?»</p>' +
      '<p class="aviso">Esta es una estimación orientativa construida con tus respuestas, un modelo sencillo y una IA que propone ideas. No es una promesa ni una asesoría financiera, legal o fiscal: lo que ganes depende de lo que hagas, de tu mercado y del azar. Revisa cada idea con calma antes de invertir dinero.</p>' +
      '<div class="acc"><button class="btn" data-a="imprimir">Guardar o imprimir mi informe</button><button class="btn ghost" data-a="reiniciar">Volver a empezar</button></div></section></article>';
    $app.innerHTML = h; window.scrollTo(0, 0);
    if (!P) { paypal(); if (S.vistoMuro !== S.sid) { S.vistoMuro = S.sid; track('muro'); } } else if (S.vistoInf !== S.sid) { S.vistoInf = S.sid; track('informe_visto'); }
  }
  function semanaTipo(M) {
    var ofertas = M.p.EXP < 0.45 ? 2 : M.p.EXP < 0.75 ? 3 : 4, h = val('horas'), horas = h != null && h >= 0 ? HORAS[h][0].toLowerCase() : 'las horas que tengas';
    return ['<b>Lunes:</b> escribe tu única prioridad de la semana y qué significa «terminada». Dispones de ' + horas + ' para esto.', '<b>Cada día que trabajes en esto:</b> un bloque de 45 a 50 minutos sin interrupciones; lo agradable va después.', '<b>' + ofertas + ' veces por semana:</b> una conversación, oferta o propuesta concreta a una persona real.', '<b>Una vez por semana:</b> dedica un rato a aprender o mejorar una habilidad que se pague.', '<b>Domingo (15 min):</b> revisa tus conversaciones, tus «no» y la pregunta de la semana.'];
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
