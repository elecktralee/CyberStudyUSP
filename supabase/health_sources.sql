-- Nova coluna da pergunta "onde costuma procurar informações de saúde".
-- Rodar no SQL Editor do Supabase ANTES de publicar a função. Pode ser rodado mais de uma vez.
alter table public.participantes add column if not exists health_sources text;
