create table if not exists public.respostas_livres (
  participant_id uuid not null,
  campo text not null,
  texto text not null,
  updated_at timestamptz not null default now(),
  primary key (participant_id, campo)
);

alter table public.respostas_livres enable row level security;
