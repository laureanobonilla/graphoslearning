-- «Mi sistema · 7 hábitos» (privado, una sola persona). Ejecutar una vez en el SQL Editor de Supabase.
create table if not exists public.habitos_privado (
  clave text primary key,
  data jsonb not null,
  rev int not null default 1,
  actualizado timestamptz not null default now()
);
alter table public.habitos_privado enable row level security;  -- sin políticas: solo la función (service key) accede
