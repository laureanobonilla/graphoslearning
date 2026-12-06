-- APP DE NEGOCIOS: UNA SOLA CONSULTA, una fila por persona, desde HOY (6 dic.) a las 11:00 am (hora de Costa Rica). SOLO LEE: no cambia ni borra nada.
-- Para cambiar el desde cuándo, edita la fecha de la línea «creado >=». Excluye bots y tus propias visitas (?yo=1).
-- Orden de preguntas: 1 ¿tienes un negocio que ya vende?, 2 tipo de negocio, 3 etapa (solo si lleva más de 1 año), luego equipo, formalización, zona, experiencia, qué vende,
--   moneda, meta de ventas, sueño, plazo, objetivos, y después los números (ventas actuales, margen, caja…).
-- «Va en la pregunta» = la siguiente a la última que contestó (la que tenía en pantalla cuando se fue o donde sigue).
with e as (
  select * from public.negocios_eventos
  where not bot and not yo and aid is not null and creado >= timestamptz '2026-12-06 11:00:00-06'
),
resp as (   -- la última respuesta de cada persona a cada pregunta (por si volvió a contestar)
  select distinct on (aid, qid) aid, qid, n, resp, resp->>0 as r0
  from e where evento = 'pregunta' and qid is not null
  order by aid, qid, creado desc
),
r as (
  select aid,
    max(r0) filter (where qid = 'tiene')   as "tiene negocio que vende",
    max(r0) filter (where qid = 'tipo')    as tipo,
    max(r0) filter (where qid = 'etapa')   as etapa,
    max(r0) filter (where qid = 'tam')     as equipo,
    max(r0) filter (where qid = 'formal')  as formalizacion,
    max(r0) filter (where qid = 'zona')    as zona,
    max(r0) filter (where qid = 'moneda')  as moneda,
    max(r0) filter (where qid = 'meta')    as meta,
    max(r0) filter (where qid = 'sueno')   as sueno,
    max(r0) filter (where qid = 'ventas')  as ventas,
    max(r0) filter (where qid = 'margen')  as margen,
    max(r0) filter (where qid = 'caja')    as caja,
    jsonb_object_agg(qid, resp) as todas
  from resp group by aid
),
p as (
  select aid,
    min(creado) as llego, max(creado) as ultimo,
    (array_agg(pais order by creado desc) filter (where pais is not null))[1] as pais,
    count(*) as eventos,
    max(n) filter (where evento = 'pregunta') as ultima_n,
    (array_agg(qid order by n desc, creado desc) filter (where evento = 'pregunta'))[1] as ultima_qid,
    bool_or(evento = 'cta') as toco_boton,
    bool_or(evento = 'inicio') as empezo,
    bool_or(evento = 'completo') as termino,
    bool_or(evento = 'muro') as vio_cobro,
    bool_or(evento = 'pago_inicio') as inicio_pago,
    bool_or(evento = 'pago_ok') as pago,
    bool_or(evento = 'informe_visto') as vio_informe,
    bool_or(evento in ('pago_cancelado','pago_error')) as problema_pago
  from e group by aid
)
select
  p.aid,
  (p.llego  at time zone 'America/Costa_Rica') as "llegó (hora CR)",
  (p.ultimo at time zone 'America/Costa_Rica') as "último movimiento (hora CR)",
  round(extract(epoch from (p.ultimo - p.llego)) / 60.0, 1) as minutos,
  coalesce(p.pais, '?') as pais,
  coalesce(p.ultima_n, 0) as "contestó hasta la pregunta",
  p.ultima_qid as "última pregunta contestada",
  case when p.termino then 'terminó el cuestionario'
       when r."tiene negocio que vende" like 'No:%' then 'dijo que NO tiene negocio y salió'
       when coalesce(p.ultima_n, 0) = 0 and p.toco_boton then 'tocó el botón pero no contestó ninguna'
       when coalesce(p.ultima_n, 0) = 0 then 'solo visitó'
       else 'va en la pregunta ' || (p.ultima_n + 1) end as "dónde va",
  case when p.pago then 'PAGÓ' when p.inicio_pago then 'inició el pago' when p.vio_cobro then 'vio el cobro' else '—' end as "cobro",
  case when p.problema_pago then 'sí' else '' end as "canceló o falló el pago",
  case when p.vio_informe then 'sí' else '' end as "vio el informe",
  r."tiene negocio que vende", r.tipo as "tipo de negocio", r.etapa, r.equipo, r.formalizacion, r.zona, r.moneda,
  r.meta as "meta de ventas (tranquilo)", r.sueno as "sueño de ventas", r.ventas as "ventas actuales (si las dio)", r.margen, r.caja,
  p.eventos,
  r.todas as "todas sus respuestas"
from p left join r using (aid)
order by p.ultimo desc;
