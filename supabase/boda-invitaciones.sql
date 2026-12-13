-- Boda Kari y Lau: invitaciones personales (enlace con pergamino). Seguro correrlo más de una vez.
alter table public.boda_invitados add column if not exists telefono     text not null default '';
alter table public.boda_invitados add column if not exists token        text;
alter table public.boda_invitados add column if not exists invitado_at  timestamptz;
alter table public.boda_invitados add column if not exists respondido_at timestamptz;
create unique index if not exists boda_invitados_token_uq on public.boda_invitados (token) where token is not null;

-- Idioma de la invitación por invitado: 'es' (por defecto) o 'en'.
alter table public.boda_invitados add column if not exists idioma text not null default 'es';
