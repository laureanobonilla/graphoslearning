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
