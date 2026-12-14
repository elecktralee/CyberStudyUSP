# Teste de conexão — novo repo (quarentena) + Vercel + Supabase

Este pacote é tratado como o **repo principal daqui para frente** (decisão 13/12):
é uma cópia do repo atual (`elecktralee/Cybercondriatomadadedeciso`) com **uma única
mudança de comportamento**: a tela de conclusão (`/conclusao`) ganhou o bloco de
**contato opcional separado** (nome/e-mail + opt-ins) e o botão **Compartilhar**.
O repo antigo fica parado, sem nenhuma alteração. Nada aqui coleta dado real até você decidir.

## O que foi desenhado para proteger o participante

| Onde | Garantia |
|---|---|
| `src/app/utils/contact.ts` | O código que envia o contato **não conhece** ID/código do participante. O envio não tem campo de vínculo. |
| `supabase/study_contacts.sql` | Tabela **nova e separada** (`study_contacts`) **sem coluna** de participante/código. Ligar contato às respostas é impossível por desenho. |
| RLS da tabela | A chave pública (`anon`, a mesma que já está no código do site) só pode **inserir**. Ler a tabela só pelo painel do Supabase. |
| Servidor atual | Continua guardando IP/cidade/navegador junto das respostas (decisão sua, 13/12) — **isso precisará constar no TCLE** antes de coleta real. |

## Passo a passo (só você, nos painéis)

### 1) Supabase — criar a tabela de contatos (2 min)
1. Abra o projeto atual no painel do Supabase (o mesmo do site publicado).
2. **SQL Editor → New query**.
3. Cole o conteúdo inteiro de `supabase/study_contacts.sql` → **Run**.
   (Só cria a tabela nova; não mexe em nenhuma tabela existente.)

### 1b) Supabase — atualizar a função do servidor (para o painel ler os contatos)
A tela **Contatos** do painel do pesquisador lê os contatos por uma rota nova
protegida (`/admin/contacts`). Para ela funcionar, a função precisa da versão nova:
1. Supabase → **Edge Functions → `make-server-ba772e44`** → abrir o código.
2. Apague o conteúdo e cole o arquivo `supabase/functions/server/index.tsx` **deste pacote**.
3. **Deploy** (os segredos/ADMIN_* já configurados continuam valendo).
Sem este passo, o painel continua funcionando nas outras telas e a tela Contatos
mostra um erro explícito — nada quebra.

### 2) GitHub — subir este pacote (5 min)
1. Extraia o zip.
2. GitHub → **New repository** (nome sugerido: `CybercondriaNovo` — será o principal).
3. **Upload files** → arraste **todo o conteúdo da pasta extraída** (não a pasta-mãe)
   → "Add files" → **Commit changes**.
   - Arquivos grandes (`src/imports/*.pdf`, `*.png`) são herança do Figma Make e podem
     ser apagados depois na limpeza; por enquanto ficam para o site continuar igual.

### 3) Vercel — publicar o teste (3 min)
1. Vercel → **Add New → Project** → importe o repo novo.
2. Framework **Vite** é detectado sozinho; deixe os padrões e clique **Deploy**.
3. Abra a URL `*.vercel.app` gerada e navegue até **`/conclusao`**.

### 4) Teste manual no navegador (5 min)
1. Marque um opt-in, preencha **nome/e-mail de teste** (`nao-responder-teste@exemplo.com`)
   e clique **Registrar preferência separadamente** → deve aparecer
   "Preferência salva separadamente das suas respostas!".
2. Supabase → **Table Editor → `study_contacts`**: a linha de teste existe e tem
   **só** nome, e-mail, opt-ins e data — nenhum código/ID de participante.
3. Apague a linha de teste (botão da linha → Delete).

### 5) Teste automático de privacidade (terminal, 2 min)
No PowerShell, dentro da pasta do projeto:
```powershell
$env:SUPABASE_URL = "https://pfsvdyvlcfubhhwsfkcb.supabase.co"
$env:SUPABASE_ANON_KEY = "<chave anon pública: Painel > Settings > API>"
node scripts/test-contact-privacy.mjs
```
Esperado: **6/6 PASS** (grava; anon não lê; `participant_code`/`participant_id` recusados;
e-mail inválido e sem opt-in recusados). Apague qualquer linha de teste criada.

### 6) Teste no celular (o objetivo do HTTPS)
Abra a URL da Vercel no **Chrome Android**, **Safari iOS** e no **WebView do Instagram**:
na tela de conclusão, toque **Compartilhar a pesquisa** e veja se abre a folha nativa
com o texto + link. (Guardar o PNG do convite como arquivo compartilhável é o próximo passo.)

### 7) Painel do pesquisador = projeto `test1` (zip separado)
A área do pesquisador **não** mora neste repo: fica no projeto `test1` no Vercel
(pacote `test1-painel-v1.zip`, guia `PAINEL-TEST1.md` dentro dele). Os dois conversam
porque usam o **mesmo** Supabase e a **mesma** função `make-server-ba772e44`:
o participante grava respostas/contato pelo repo novo; você lê tudo pelo painel do
test1 (login admin = o mesmo de hoje). A tela **Contatos (opt-in)** do painel mostra
só nome/e-mail/opt-ins, **sem** código/ID — cruzamento impossível.

## Conferência extra (opcional, só leitura)
`supabase/conferir-politicas.sql` mostra, no SQL Editor, se a RLS está ligada e quais
são as regras das tabelas atuais (incl. `kv_store_ba772e44`) e só **conta** registros
por tipo — não abre conteúdo de participante. Se aparecer regra de `anon`/`public` com
`qual`/`with_check = true` no `kv_store`, qualquer pessoa consegue ler os dados pelo
navegador: me avise que tratamos antes de qualquer coleta.

## Pendências antes de coleta real (não fazer agora)
- TCLE mencionar o registro de IP/cidade/navegador (decisão de manter, 13/12).
- BAI removido dos dois repos por novo direcionamento (13/12): fluxo atual Consentimento → Perfil → CSS-33 → GSE → IGT → Conclusão. Prévias com GAD-7 seguem só como referência visual.
- Limpar `src/imports/` (peso) e os itens de simulação — trabalho de quarentena, no repo novo.

## Atualização 13/12 (v5) - Versão consolidada para distribuição (pré-visualizações na Fase 2)

Pacote: `cybercondria-novo-repo-v5.zip` (substitui v4). Fluxo atual:
Consentimento (18+; código pessoal único gerado com sufixo aleatório) -> Perfil (18 a 120; 26+ marcado como `fora_faixa_alvo`, com `state_uf` persistido) -> CSS-33 -> **GAD-7** -> GSE -> IGT -> Conclusão.

- **Segurança e integridade (servidor + cliente):**
  - Removido fallback de credencial fixa (`joseaparecido`). É obrigatório configurar **ambos** os segredos `ADMIN_USERNAME` e `ADMIN_PASSWORD` no painel do Supabase (Edge Functions -> Secrets) antes de publicar `supabase/functions/server/index.tsx`.
  - Adicionados rate limit por IP no servidor (`/study/init`, `/study/resume`, `/admin/login`), validação de UUID e de consentimento prévio nas rotas de gravação, validação estrita dos limites de cada escala (CSS-33 0..4, GAD-7 0..3, GSE 1..4, 100 tentativas do IGT) e mensagens genéricas em erros 500. A exclusão de registros no painel (`DELETE /admin/participants/:id` e lixeira em `TableViewPage`) foi mantida ativa exclusivamente para limpeza de testes na fase piloto, devendo ser bloqueada antes da coleta oficial definitiva.
  - Removidas as pastas `src/imports/` e `public/termos/` (PDFs antigos). Na tela do TCLE, o botão abre impressão/salvar PDF da página atualizada (`window.print()`). Observação da Plataforma Brasil (`TCLErevisado.pdf`, 30/11/2026): o arquivo aprovado inclui os blocos de limites em ambiente virtual, urgência e dados sensíveis de saúde (já trazidos para o site), mas menciona apenas dispositivo/navegador sem citar coleta de IP; manter IP na coleta oficial exigirá alinhar texto/emenda antes do início da amostra definitiva.
- **Código pessoal único (`MAR0703-48`):** após preencher letras, dia e mês no TCLE, o servidor acrescenta um sufixo aleatório de 2 dígitos e checa unicidade antes de salvar apenas o hash SHA-256. A retomada em `/login` exige o código completo.
- **GAD-7 (Moreno et al., 2016 / versão Pfizer Brasil):** enunciado e 7 itens alinhados ao PDF brasileiro validado (`Nenhuma vez` a `Quase todos os dias`). Na tela `/conclusao`, pontuações `GAD-7 >= 10` exibem automaticamente o card de acolhimento com UBS e CPA FFCLRP-USP + `cybercondria.usp@gmail.com` (sem CVV 188 e com aviso explícito de que não é diagnóstico).
- **TCLE e Apresentação:** e-mail atualizado para `cybercondria.usp@gmail.com` (`até 3 dias úteis`), texto do TCLE alinhado ao registro real de logs técnicos (dispositivo, navegador, SO, IP e localização aproximada) e remoção de `CVV 188`.
- **IGT neutro e contrabalanceado:** aplica `IGT_RANDOMIZATION_GROUPS[group]` nos baralhos, padroniza visual neutro uniforme (sem letras A-D nem cores distintas por baralho) e grava `deck_position` e `input_type` real por tentativa.
- **Deploy obrigatório:** cole `supabase/functions/server/index.tsx` **e** `supabase/functions/server/kv_store.tsx` em Edge Functions -> `make-server-ba772e44`, com `ADMIN_USERNAME` e `ADMIN_PASSWORD` definidos nos Secrets.
