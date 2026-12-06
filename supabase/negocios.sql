-- «Tu ruta para hacer crecer tu negocio»: sesiones y cobro. Ejecuta en Supabase → SQL Editor. Es seguro repetirlo.
create table if not exists public.negocios_sesiones (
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
alter table public.negocios_sesiones enable row level security;
-- Sin políticas: solo el servidor (service key) lee y escribe.

-- ============================================================================
-- Seguimiento del embudo y análisis (idempotente). Un evento por pregunta contestada, por visita, por intento de pago, etc.
-- ============================================================================
create table if not exists public.negocios_eventos (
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
create index if not exists negocios_eventos_ev on public.negocios_eventos (evento, creado);
create index if not exists negocios_eventos_aid on public.negocios_eventos (aid, creado);
alter table public.negocios_eventos enable row level security;

-- Personas reales (sin bots ni tus propias visitas)
create or replace view public.negocios_ev_reales with (security_invoker = true) as
  select * from public.negocios_eventos where not bot and not yo;

-- 1) Embudo: cuántas personas distintas llegaron a cada etapa
create or replace view public.negocios_embudo with (security_invoker = true) as
  select evento, count(distinct aid) as personas, count(*) as eventos
  from public.negocios_ev_reales group by evento
  order by case evento when 'visita' then 1 when 'cta' then 2 when 'inicio' then 3 when 'pregunta' then 4 when 'completo' then 5 when 'muro' then 6
                       when 'pago_inicio' then 7 when 'pago_ok' then 8 when 'informe_visto' then 9 else 10 end;

-- 2) Dónde abandonan: última pregunta alcanzada por cada persona que no llegó al final
create or replace view public.negocios_abandono with (security_invoker = true) as
  with ult as (
    select aid, max(n) as ultima from public.negocios_ev_reales where evento = 'pregunta' group by aid),
  fin as (select distinct aid from public.negocios_ev_reales where evento = 'completo')
  select u.ultima as pregunta_n, count(*) as personas_que_se_detuvieron_aqui
  from ult u left join fin f using (aid) where f.aid is null group by u.ultima order by u.ultima;

-- 3) Cada respuesta, una fila por pregunta contestada (para tablas dinámicas, Excel, Python…)
create or replace view public.negocios_respuestas with (security_invoker = true) as
  select aid, sid, n, qid, resp, pais, creado from public.negocios_ev_reales where evento = 'pregunta';

-- 4) Conteo de respuestas por pregunta (qué eligen más)
create or replace view public.negocios_respuestas_conteo with (security_invoker = true) as
  select qid, r.valor, count(*) as veces
  from public.negocios_ev_reales e, lateral jsonb_array_elements_text(coalesce(e.resp, '[]'::jsonb)) as r(valor)
  where e.evento = 'pregunta' group by qid, r.valor order by qid, veces desc;

-- 5) Dinero: ventas por día y país
create or replace view public.negocios_ventas_dia with (security_invoker = true) as
  select (pagado_en at time zone 'America/Costa_Rica')::date as dia, pais, count(*) as ventas, sum(monto_usd) as usd, round(avg(monto_usd), 2) as ticket_promedio
  from public.negocios_sesiones where pagado group by 1, 2 order by 1 desc;

-- 6) Perfil completo de quienes terminaron el cuestionario (una fila por persona, para el análisis)
create or replace view public.negocios_perfiles with (security_invoker = true) as
  select id, creado, pais, precio_usd, pagado, pagado_en, monto_usd,
         perfil->>'tipo' as tipo_negocio, perfil->>'etapa' as etapa, perfil->>'equipo' as equipo, perfil->>'formalidad' as formalidad, perfil->>'zona' as zona,
         (perfil->>'ventas')::numeric as ventas_mensuales_local, (perfil->>'meta')::numeric as meta_tranquila_local, (perfil->>'sueno')::numeric as meta_sonada_local, perfil->>'moneda' as moneda,
         perfil->>'plazo' as cuanto_puede_esperar, perfil->>'objetivo' as objetivos, perfil->>'horas' as horas_dueno, perfil->>'margen' as margen, perfil->>'caja' as caja, perfil->>'reserva' as reserva, perfil->>'deuda' as deuda, perfil->>'hogar' as dependencia_hogar,
         perfil->'clientes' as clientes, perfil->>'dependencia' as dependencia_cliente, perfil->'canales' as canales, perfil->>'recomendacion' as recomendaciones, perfil->>'redes' as redes,
         perfil->'recursos' as recursos, perfil->>'riesgo' as riesgo, perfil->>'experiencia' as experiencia,
         perfil->'obstaculos' as obstaculos, perfil->'fuertesHabitos' as habitos_fuertes, perfil->'debilesHabitos' as habitos_debiles,
         perfil->>'queVende' as texto_libre_que_vende, perfil->>'diferencial' as texto_libre_diferencial, perfil->>'idea' as texto_libre_idea
  from public.negocios_sesiones;

-- Las vistas solo las lee el servidor / tú desde el SQL Editor, nunca el público.
revoke all on public.negocios_ev_reales, public.negocios_embudo, public.negocios_abandono, public.negocios_respuestas, public.negocios_respuestas_conteo, public.negocios_ventas_dia, public.negocios_perfiles from anon, authenticated;
