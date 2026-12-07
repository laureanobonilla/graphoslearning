-- DIAGNÓSTICO DE CLICS (SOLO LEE): ¿la gente que llega se queda o se va al instante? Para negocios e ingresos, desde hoy 7 dic. a las 12:05 (hora CR).
-- «se quedó 8 s» = el evento «vivo» (la página siguió abierta y visible 8 segundos). «tocó el botón» = evento «cta».
-- Si de cada 100 visitas solo 20-30 se quedan 8 s, la mayoría de los clics son toques accidentales o de gente que se arrepiente al instante.
with ev as (
  select 'negocios' as app, aid, evento, pais, creado from public.negocios_eventos where not bot and not yo and aid is not null and creado >= timestamptz '2026-12-07 12:05:00-06'
  union all
  select 'ingresos', aid, evento, pais, creado from public.ingresos_eventos where not bot and not yo and aid is not null and creado >= timestamptz '2026-12-07 12:05:00-06'
),
p as (   -- una fila por persona (aid) y app
  select app, aid, coalesce((array_agg(pais order by creado desc) filter (where pais is not null))[1], '?') as pais,
    bool_or(evento = 'visita') as visito, bool_or(evento = 'vivo') as se_quedo_8s, bool_or(evento = 'cta') as toco_boton, bool_or(evento = 'pregunta') as contesto
  from ev group by app, aid
)
select app, coalesce(pais, 'TODOS') as pais,
  count(*) as visitas,
  count(*) filter (where se_quedo_8s) as "se quedó 8 s",
  round(100.0 * count(*) filter (where se_quedo_8s) / count(*), 0) as "% se quedó",
  count(*) filter (where toco_boton) as "tocó el botón",
  count(*) filter (where contesto) as "contestó algo"
from p
group by grouping sets ((app, pais), (app))
having count(*) >= 5 or pais is null
order by app, (pais is not null), visitas desc;
