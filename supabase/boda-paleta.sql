-- Paleta de colores de la boda. Ejecuta UNA vez en Supabase → SQL Editor (es seguro repetirlo).
create table if not exists public.boda_paleta (
  id         bigint primary key,
  nombre     text not null,
  hex        text not null check (hex ~* '^#[0-9a-f]{6}$'),
  rol        text not null default 'principal' check (rol in ('principal','secundario','acento','neutro','evitar')),
  uso        text not null default '',
  notas      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.boda_paleta enable row level security;   -- sin políticas: solo se accede desde el servidor

-- La nota general de la paleta (estilo, inspiración) usa la tabla boda_config que ya existe; por si acaso:
create table if not exists public.boda_config (
  clave text primary key,
  valor jsonb not null
);
alter table public.boda_config enable row level security;
