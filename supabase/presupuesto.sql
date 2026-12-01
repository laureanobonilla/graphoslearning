-- Presupuesto privado (un solo dueño). Ejecutar una vez en el SQL Editor de Supabase.
create table if not exists presupuesto_privado (
  email text primary key,
  data jsonb not null,
  rev int not null default 1,
  actualizado timestamptz not null default now()
);
alter table presupuesto_privado enable row level security;  -- sin políticas: solo la función (service key) accede
