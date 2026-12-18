-- Limita o tamanho dos campos da tabela de contatos. Rodar no SQL Editor do Supabase.
-- NOT VALID: vale para registros novos e não mexe nos que já existem.
alter table public.study_contacts
  add constraint study_contacts_name_len check (name is null or char_length(name) <= 120) not valid,
  add constraint study_contacts_email_len check (char_length(email) <= 254) not valid;
