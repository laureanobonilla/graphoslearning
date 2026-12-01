-- «Tu ruta hacia más ingresos»: sesiones y cobro. Ejecuta en Supabase → SQL Editor. Es seguro repetirlo.
create table if not exists public.ingresos_sesiones (
  id          uuid primary key default gen_random_uuid(),
  perfil      jsonb not null,
  precio_usd  numeric not null,
  pais        text,
  pagado      boolean not null default false,
  pagado_en   timestamptz,
  order_id    text,
  monto_usd   numeric,
  ia          jsonb,
  creado      timestamptz not null default now()
);
alter table public.ingresos_sesiones enable row level security;
-- Sin políticas: solo el servidor (service key) lee y escribe.

-- ============================================================================
-- Seguimiento del embudo y análisis (idempotente). Un evento por pregunta contestada, por visita, por intento de pago, etc.
-- ============================================================================
create table if not exists public.ingresos_eventos (
  id      bigint generated always as identity primary key,
  aid     text,                 -- persona anónima (guardada en su navegador)
  sid     uuid,                 -- sesión de pago, cuando ya existe
  evento  text not null,        -- visita, cta, inicio, pregunta, completo, muro, pago_inicio, pago_ok, pago_cancelado, pago_error, informe_visto
  n       integer,              -- número de pregunta (1 = primera)
  qid     text,                 -- identificador de la pregunta (sit, edad, ingreso, meta, r0…)
  resp    jsonb,                -- respuesta(s) elegida(s) en texto; en las de texto libre solo el largo
  pais    text,
  bot     boolean not null default false,
  yo      boolean not null default false,
  creado  timestamptz not null default now()
);
create index if not exists ingresos_eventos_ev on public.ingresos_eventos (evento, creado);
create index if not exists ingresos_eventos_aid on public.ingresos_eventos (aid, creado);
alter table public.ingresos_eventos enable row level security;

-- Personas reales (sin bots ni tus propias visitas)
create or replace view public.ingresos_ev_reales with (security_invoker = true) as
  select * from public.ingresos_eventos where not bot and not yo;

-- 1) Embudo: cuántas personas distintas llegaron a cada etapa
create or replace view public.ingresos_embudo with (security_invoker = true) as
  select evento, count(distinct aid) as personas, count(*) as eventos
  from public.ingresos_ev_reales group by evento
  order by case evento when 'visita' then 1 when 'cta' then 2 when 'inicio' then 3 when 'pregunta' then 4 when 'completo' then 5 when 'muro' then 6
                       when 'pago_inicio' then 7 when 'pago_ok' then 8 when 'informe_visto' then 9 else 10 end;

-- 2) Dónde abandonan: última pregunta alcanzada por cada persona que no llegó al final
create or replace view public.ingresos_abandono with (security_invoker = true) as
  with ult as (
    select aid, max(n) as ultima from public.ingresos_ev_reales where evento = 'pregunta' group by aid),
  fin as (select distinct aid from public.ingresos_ev_reales where evento = 'completo')
  select u.ultima as pregunta_n, count(*) as personas_que_se_detuvieron_aqui
  from ult u left join fin f using (aid) where f.aid is null group by u.ultima order by u.ultima;

-- 3) Cada respuesta, una fila por pregunta contestada (para tablas dinámicas, Excel, Python…)
create or replace view public.ingresos_respuestas with (security_invoker = true) as
  select aid, sid, n, qid, resp, pais, creado from public.ingresos_ev_reales where evento = 'pregunta';

-- 4) Conteo de respuestas por pregunta (qué eligen más)
create or replace view public.ingresos_respuestas_conteo with (security_invoker = true) as
  select qid, r.valor, count(*) as veces
  from public.ingresos_ev_reales e, lateral jsonb_array_elements_text(coalesce(e.resp, '[]'::jsonb)) as r(valor)
  where e.evento = 'pregunta' group by qid, r.valor order by qid, veces desc;

-- 5) Dinero: ventas por día y país
create or replace view public.ingresos_ventas_dia with (security_invoker = true) as
  select (pagado_en at time zone 'America/Costa_Rica')::date as dia, pais, count(*) as ventas, sum(monto_usd) as usd, round(avg(monto_usd), 2) as ticket_promedio
  from public.ingresos_sesiones where pagado group by 1, 2 order by 1 desc;

-- 6) Perfil completo de quienes terminaron el cuestionario (una fila por persona, para el análisis)
create or replace view public.ingresos_perfiles with (security_invoker = true) as
  select id, creado, pais, precio_usd, pagado, pagado_en, monto_usd,
         perfil->>'situacion' as situacion, perfil->>'edad' as edad, perfil->>'zona' as zona,
         (perfil->>'ingreso')::numeric as ingreso_mensual_local, (perfil->>'meta')::numeric as meta_tranquila_local, (perfil->>'sueno')::numeric as meta_lujos_local, perfil->>'moneda' as moneda,
         perfil->>'plazo' as cuanto_puede_esperar, perfil->>'objetivo' as objetivos, perfil->>'horas' as horas_semana, perfil->>'holgura' as holgura, perfil->>'ahorros' as ahorros,
         perfil->'habilidades' as habilidades, perfil->'fuertes' as fuertes, perfil->>'experiencia' as experiencia, perfil->>'estudios' as estudios,
         perfil->'recursos' as recursos, perfil->>'red' as contactos, perfil->>'redes' as redes, perfil->>'riesgo' as riesgo,
         perfil->'obstaculos' as obstaculos, perfil->'fuertesHabitos' as habitos_fuertes, perfil->'debilesHabitos' as habitos_debiles,
         perfil->>'sabe' as texto_libre_sabe, perfil->>'idea' as texto_libre_idea
  from public.ingresos_sesiones;

-- Las vistas solo las lee el servidor / tú desde el SQL Editor, nunca el público.
revoke all on public.ingresos_ev_reales, public.ingresos_embudo, public.ingresos_abandono, public.ingresos_respuestas, public.ingresos_respuestas_conteo, public.ingresos_ventas_dia, public.ingresos_perfiles from anon, authenticated;
