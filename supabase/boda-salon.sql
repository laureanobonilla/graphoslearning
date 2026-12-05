-- Archivos del salón de la boda (fotos y PDF). Ejecuta UNA vez en Supabase → SQL Editor (es seguro repetirlo).
create table if not exists public.boda_salon (
  id         bigint primary key,
  titulo     text not null,
  nota       text not null default '',
  mime       text not null check (mime in ('image/jpeg','application/pdf')),
  nombre_arch text not null default '',
  tam        integer not null default 0,
  datos      text not null,            -- el archivo en base64
  created_at timestamptz not null default now()
);
alter table public.boda_salon enable row level security;   -- sin políticas: solo se accede desde el servidor
