-- Lector: textos propios con dudas ramificadas (página privada /lector/).
create table if not exists public.lector_docs (
  id          text primary key,
  titulo      text        not null default '',
  data        jsonb       not null,
  rev         integer     not null default 1,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.lector_docs enable row level security;  -- solo se usa desde el servidor con la clave de servicio
