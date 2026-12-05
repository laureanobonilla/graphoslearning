-- RUTA DE INGRESOS: resultados desde HOY (hora de Costa Rica). SOLO LEE: no cambia ni borra nada.
-- Cómo usarlo: son 4 bloques independientes. Selecciona UN bloque y ejecútalo (en el editor de Supabase, lo que quede seleccionado es lo que corre).
-- Para cambiar el desde cuándo, edita la fecha en la línea «creado >=» de cada bloque (hay 3 bloques con esa línea; el D busca por persona y no la usa).
-- Excluye bots y tus propias visitas (las del enlace con ?yo=1).
-- Orden de las preguntas (versión del 4 dic. 4:29 pm): la 1 es el toque de la portada («sit»), la 2 moneda, la 3 y 4 tu meta y tu sueño…
--   «n» es el número de la pregunta; «contestaron» = personas que la respondieron y pasaron a la siguiente.


-- ====================== A) EMBUDO: cuántas personas distintas llegaron a cada etapa ======================
with e as (
  select * from public.ingresos_eventos
  where not bot and not yo and creado >= timestamptz '2026-12-05 00:00:00-06'
),
t as (select count(distinct aid) as base from e where evento = 'visita')
select
  case evento when 'visita' then '1 visitó' when 'cta' then '2 tocó el botón de la portada' when 'inicio' then '3 empezó el cuestionario'
              when 'pregunta' then '4 contestó al menos una pregunta' when 'completo' then '5 terminó el cuestionario'
              when 'muro' then '6 vio el cobro' when 'pago_inicio' then '7 inició el pago' when 'pago_ok' then '8 pagó'
              when 'informe_visto' then '9 vio el informe' when 'pago_cancelado' then 'canceló el pago' when 'pago_error' then 'error de pago'
              when 'vivo' then '(se quedó 8 s en la página)' else evento end as etapa,
  count(distinct aid) as personas,
  round(100.0 * count(distinct aid) / nullif((select base from t), 0), 1) as "% de quienes visitaron"
from e group by evento
order by min(case evento when 'visita' then 1 when 'vivo' then 2 when 'cta' then 3 when 'inicio' then 4 when 'pregunta' then 5 when 'completo' then 6
                         when 'muro' then 7 when 'pago_inicio' then 8 when 'pago_ok' then 9 when 'informe_visto' then 10 else 11 end);


-- ====================== B) HASTA QUÉ PREGUNTA LLEGAN ======================
with e as (
  select * from public.ingresos_eventos
  where not bot and not yo and creado >= timestamptz '2026-12-05 00:00:00-06' and evento = 'pregunta' and n is not null
),
ult as (select aid, max(n) as ultima from e group by aid),
q as (select n, max(qid) as pregunta, count(distinct aid) as contestaron from e group by n),
base as (select count(*) as empezaron from ult)
select q.n, q.pregunta, q.contestaron,
  round(100.0 * q.contestaron / nullif((select empezaron from base), 0), 1) as "% de quienes contestaron la 1",
  (select count(*) from ult where ult.ultima = q.n) as "se detuvieron aquí (su última fue esta)"
from q order by q.n;


-- ====================== C) PERSONAS: una fila por persona, para escoger a quién mirar ======================
-- Copia el valor de la columna «aid» y pégalo en el bloque D.
with e as (
  select * from public.ingresos_eventos
  where not bot and not yo and creado >= timestamptz '2026-12-05 00:00:00-06' and aid is not null
)
select aid,
  min(creado at time zone 'America/Costa_Rica') as "llegó (hora CR)",
  max(creado at time zone 'America/Costa_Rica') as "último movimiento (hora CR)",
  round(extract(epoch from (max(creado) - min(creado))) / 60.0, 1) as "minutos",
  max(pais) as pais,
  count(*) as eventos,
  coalesce(max(n) filter (where evento = 'pregunta'), 0) as "última pregunta contestada",
  bool_or(evento = 'cta') as "tocó el botón",
  bool_or(evento = 'completo') as terminó,
  bool_or(evento = 'muro') as "vio el cobro",
  bool_or(evento = 'pago_ok') as pagó
from e group by aid
order by max(creado) desc
limit 200;


-- ====================== D) TODO LO QUE HIZO UNA PERSONA, en orden ======================
-- Cambia PEGA_AQUI_EL_AID por el aid que sacaste del bloque C (déjalo entre comillas simples).
with p as (select 'PEGA_AQUI_EL_AID'::text as aid)
select
  (e.creado at time zone 'America/Costa_Rica') as "hora CR",
  round(extract(epoch from (e.creado - min(e.creado) over ())))::int as "segundos desde que llegó",
  e.evento,
  e.n as "pregunta n",
  e.qid as pregunta,
  e.resp as respuesta,
  e.pais, e.bot, e.yo
from public.ingresos_eventos e join p on e.aid = p.aid
order by e.creado, e.id;
