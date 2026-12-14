-- ============================================================
-- Conferência SOMENTE LEITURA das regras (RLS) das tabelas atuais
-- Como rodar: painel do Supabase -> SQL Editor -> colar -> Run
-- Não altera nada, não mostra conteúdo de participante.
-- ============================================================

-- 1) Quais tabelas estão no projeto e se a RLS está ligada:
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

-- 2) Regras (policies) de cada tabela:
--    Atenção: policy para anon/public com qual/with_check = "true"
--    significa acesso aberto para qualquer pessoa da internet.
select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 3) Contagem de registros do kv_store por TIPO de chave (sem abrir conteúdo):
select split_part(key, ':', 1) as tipo, count(*) as registros
from public.kv_store_ba772e44
group by 1
order by 1;
