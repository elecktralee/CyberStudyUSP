// Teste de privacidade do contato — roda de FORA, como o navegador de um participante.
// O que prova: (1) o contato grava; (2) a chave anon NÃO lê a tabela;
// (3) tentar gravar com código/id de participante FALHA (a coluna não existe);
// (4) e-mail inválido é recusado. Usa e-mail de TESTE — apague a linha depois
// no Table Editor do Supabase (pesquise por "nao-responder-teste@exemplo.com").
//
// Uso (PowerShell):
//   $env:SUPABASE_URL = "https://pfsvdyvlcfubhhwsfkcb.supabase.co"
//   $env:SUPABASE_ANON_KEY = "<chave anon pública — Painel > Settings > API>"
//   node scripts/test-contact-privacy.mjs

const URL_BASE = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;

if (!URL_BASE || !ANON) {
  console.error("Faltam SUPABASE_URL e SUPABASE_ANON_KEY no ambiente.");
  process.exit(2);
}

const REST = `${URL_BASE.replace(/\/$/, "")}/rest/v1/study_contacts`;
const headers = {
  "Content-Type": "application/json",
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
};

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

async function post(body) {
  const res = await fetch(REST, {
    method: "POST",
    headers: { ...headers, Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });
  return res.status;
}

// 1) Gravação válida (dado de teste)
const s1 = await post({
  name: "Teste Privacidade",
  email: "nao-responder-teste@exemplo.com",
  summary_optin: true,
  future_optin: false,
});
check("1. contato de teste grava (anon INSERT)", s1 === 201, `HTTP ${s1}`);

// 2) Leitura com a chave anon deve vir vazia (RLS sem policy de SELECT)
const res2 = await fetch(`${REST}?select=*`, { headers });
const rows = res2.ok ? await res2.json() : null;
check(
  "2. anon NÃO lê a tabela",
  res2.ok && Array.isArray(rows) && rows.length === 0,
  `HTTP ${res2.status}, linhas visíveis: ${Array.isArray(rows) ? rows.length : "n/a"}`
);

// 3) Vínculo com participante/código deve ser impossível (coluna não existe)
const s3 = await post({
  email: "nao-responder-teste@exemplo.com",
  summary_optin: true,
  future_optin: false,
  participant_code: "MAR0703",
});
check("3. campo participant_code é recusado", s3 !== 201, `HTTP ${s3}`);

const s4 = await post({
  email: "nao-responder-teste@exemplo.com",
  summary_optin: true,
  future_optin: false,
  participant_id: "00000000-0000-0000-0000-000000000000",
});
check("4. campo participant_id é recusado", s4 !== 201, `HTTP ${s4}`);

// 5) Validação: e-mail inválido ou nenhum opt-in deve ser recusado
const s5 = await post({ email: "sem-arroba", summary_optin: true, future_optin: false });
check("5. e-mail inválido é recusado", s5 !== 201, `HTTP ${s5}`);

const s6 = await post({ email: "nao-responder-teste@exemplo.com", summary_optin: false, future_optin: false });
check("6. sem opt-in marcado é recusado", s6 !== 201, `HTTP ${s6}`);

console.log(failures === 0 ? "\nTODOS OS TESTES PASSARAM" : `\n${failures} teste(s) falharam`);
process.exit(failures === 0 ? 0 : 1);
