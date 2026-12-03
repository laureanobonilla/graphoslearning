-- Lista de invitados de la boda + apartado privado de Kari. Ejecuta UNA vez en Supabase → SQL Editor (es seguro repetirlo).
create table if not exists public.boda_invitados (
  id         bigint primary key,
  lado       text not null check (lado in ('Lau','Kari')),
  nombre     text not null,
  nivel      text not null default 'opcional' check (nivel in ('fijo','muy_importante','opcional')),
  estado     text not null default 'pendiente' check (estado in ('pendiente','invitado','confirmado','no_va')),
  notas      text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.boda_invitados enable row level security;   -- sin políticas: solo se accede desde el servidor

create table if not exists public.boda_config (
  clave text primary key,
  valor jsonb not null
);
alter table public.boda_config enable row level security;
insert into public.boda_config (clave, valor) values ('cupo', '80') on conflict (clave) do nothing;

-- Apartado privado de Kari: la contraseña se guarda solo como hash (nadie la puede leer).
create table if not exists public.boda_karina_acceso (
  id            int primary key default 1 check (id = 1),
  salt          text not null,
  hash          text not null,
  intentos      int  not null default 0,
  bloqueo_hasta timestamptz,
  created_at    timestamptz not null default now()
);
alter table public.boda_karina_acceso enable row level security;

create table if not exists public.boda_karina_items (
  id         bigint primary key,
  tipo       text not null check (tipo in ('foto','nota')),
  titulo     text not null default '',
  texto      text not null default '',
  imagen     text,
  created_at timestamptz not null default now()
);
alter table public.boda_karina_items enable row level security;

-- Categorías del apartado de Kari (vestido, zapatos, maquillaje, velo, uñas, pijama). Seguro repetirlo.
alter table public.boda_karina_items add column if not exists categoria text not null default '';
