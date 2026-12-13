-- HitMaker: una fila por canción creada en el juego. Seguro de repetir.
-- El audio vive en el bucket privado `qer-songs` (carpeta hm/<id>/), que la función crea sola.
create table if not exists public.hm_songs (
  id          text primary key,
  name        text,
  genre       text,
  theme       text,
  hero        text,
  feeling     text,
  phrases     jsonb,
  anon_id     text,
  ip_hash     text,
  status      text not null default 'queued',  -- queued | writing | composing | ready | failed
  title       text,
  lyrics      text,
  job_id      text,
  versions    int,
  credits     numeric,
  error       text,
  message     text,
  order_id    text,
  paid        boolean not null default false,
  paid_at     timestamptz,
  payer_email text,
  pay_status  text,
  score       int,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists hm_songs_ip_idx on public.hm_songs (ip_hash, created_at desc);
alter table public.hm_songs enable row level security;
