create table if not exists public.condicoes_saude (
  participant_id uuid primary key,
  condicao_texto text not null,
  updated_at timestamptz not null default now()
);

alter table public.condicoes_saude enable row level security;
