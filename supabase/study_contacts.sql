-- ============================================================
-- Tabela SEPARADA de contatos da tela de conclusão
-- Como rodar: painel do Supabase -> SQL Editor -> colar tudo -> Run
-- ============================================================
-- PRIVACIDADE: esta tabela NÃO tem participant_id nem código do participante.
-- Ligar contato às respostas é impossível por desenho (a coluna não existe).
-- O navegador (chave anon) só pode INSERIR. Ler/escrever/apagar só pelo painel.

create table if not exists public.study_contacts (
  id uuid primary key default gen_random_uuid(),
  name text,
  email text not null check (email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  summary_optin boolean not null default false,
  future_optin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.study_contacts enable row level security;

drop policy if exists "study_contacts_insert_anon" on public.study_contacts;
create policy "study_contacts_insert_anon"
  on public.study_contacts
  for insert
  to anon
  with check (
    email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    and (summary_optin or future_optin)
  );
-- Sem policy de select/update/delete para anon/authenticated:
-- fora do painel, ninguém lê esta tabela.

revoke all on public.study_contacts from anon, authenticated;
grant insert on public.study_contacts to anon;
