-- HitMaker con pago por SINPE: columnas nuevas y tabla de comprobantes usados. Seguro de repetir.
alter table public.hm_songs add column if not exists lyrics_src   text;          -- 'propia' | 'ia'
alter table public.hm_songs add column if not exists previews_ok  boolean not null default false;
alter table public.hm_songs add column if not exists pay_attempts int     not null default 0;
alter table public.hm_songs add column if not exists country      text;          -- código de 2 letras (CR, MX…)

-- Un comprobante = un pago: la referencia y la imagen son únicas, así que no se pueden reutilizar.
create table if not exists public.hm_vouchers (
  ref        text primary key,
  img_hash   text not null unique,
  song_id    text not null,
  amount     numeric,
  payee      text,
  paid_on    date,
  created_at timestamptz not null default now()
);
alter table public.hm_vouchers enable row level security;
