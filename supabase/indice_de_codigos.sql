-- Cria o índice dos códigos pessoais já existentes. Pode ser rodado mais de uma vez.
insert into public.kv_store_ba772e44 (key, value)
select 'code:' || (value->>'personal_code_hash'), to_jsonb(value->>'participant_id')
from public.kv_store_ba772e44
where key like 'participant:%' and coalesce(value->>'personal_code_hash','') <> ''
on conflict (key) do nothing;
