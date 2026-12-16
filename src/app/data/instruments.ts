// ─── CSS-33 (Silva et al., 2016) ─────────────────────────────────────────────

export const CSS33_ITEMS = [
  "Se eu notar alguma sensação corporal estranha eu vou procurá-la na Internet.",
  "Pesquiso os mesmos sintomas na Internet mais de uma vez.",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi interrompe meu tempo gasto no Facebook/Twitter/outras redes sociais.",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi me leva a consultar meu médico.",
  "Eu tenho problemas para relaxar depois de pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi.",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi interrompe outras pesquisas (por exemplo, meu trabalho/tarefa da faculdade/trabalho de casa).",
  "Eu fico mais facilmente ansioso ou irritado após pesquisar na Internet sobre os sintomas ou problemas de saúde percebidos.",
  "Pesquisar na Internet sobre sintomas ou os possíveis problemas de saúde que percebi interrompe minhas atividades online (como por exemplo, assistir filmes).",
  "Levo a opinião do meu médico ou profissional de saúde mais a sério do que a minha pesquisa médica na Internet.",
  "Eu entro em pânico quando leio na Internet que um sintoma que tenho é encontrado em algum problema de saúde raro/grave.",
  "Ao pesquisar sintomas ou problemas de saúde na Internet, visito fóruns onde os indivíduos diagnosticados ou preocupados discutem suas condições médicas, sintomas e experiências.",
  "Pesquisar na Internet sobre os sintomas ou problemas de saúde que percebo em mim interrompe meu trabalho.",
  "Eu leio diferentes páginas da Internet sobre o mesmo problema de saúde que percebi.",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi interrompe minhas atividades sociais presenciais (reduz o tempo gasto com amigos/família).",
  "Discuto minhas descobertas médicas na Internet com o meu médico/profissional de saúde.",
  "Sugiro ao meu médico/profissional de saúde que posso precisar de um procedimento de diagnóstico sobre o qual eu li na Internet (por exemplo, uma biópsia/um exame de sangue específico).",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi me distrai da leitura de notícias/esportes/entretenimento on-line.",
  "Eu leio as mesmas páginas da Internet sobre condições médicas percebidas em mais de uma ocasião.",
  "Quando eu procuro um sintoma on-line, eu sinto que o ranking dos resultados de busca da Internet reflete o quão comum é uma doença, com os problemas de saúde mais prováveis aparecendo no início da página de resultados?",
  "Eu penso estar bem até ler sobre um problema de saúde sério na Internet?",
  "Eu visito fontes confiáveis (por exemplo, http://bvsms.saude.gov.br/) ao pesquisar os sintomas ou os possíveis problemas de saúde que percebi.",
  "Eu me sinto mais ansioso ou estressado após pesquisar online sobre sintomas ou condições médicas percebidas.",
  "Eu perco meu apetite depois de pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi, pois fico enjoado.",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi interrompe ou torna mais lenta a minha comunicação on-line (por exemplo, mensagens instantâneas, WhatsApp).",
  "Pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi interrompe minhas atividades de trabalho fora da Internet.",
  "Pesquisar na Internet os sintomas ou os possíveis problemas de saúde que percebi me faz consultar outras especialidades médicas.",
  "Discutir com meu médico as informações que pesquisei na Internet sobre problemas de saúde que percebi me tranquiliza.",
  "Eu confio mais no diagnóstico do meu médico/profissional de saúde do que em meu autodiagnóstico na Internet.",
  "Eu acho difícil parar de me preocupar com os sintomas ou os possíveis problemas de saúde que percebi e sobre os quais eu pesquisei na Internet.",
  "Ao pesquisar sintomas ou problemas de saúde na Internet eu visito tanto os sites confiáveis quanto fóruns de usuários.",
  "Eu tenho problemas para dormir depois de pesquisar na Internet sobre os sintomas ou os possíveis problemas de saúde que percebi, pois os resultados ficam se repetindo na minha mente.",
  "Eu me pego pensando: \"Eu não teria ido ao médico se eu não tivesse lido sobre esse sintoma/problema de saúde na Internet\".",
  "Quando o meu médico/profissional de saúde descarta minha pesquisa médica na Internet, eu paro de me preocupar com isso.",
];

export const CSS33_SCALE = [
  { value: 0, label: "Nunca" },
  { value: 1, label: "Raramente" },
  { value: 2, label: "Algumas vezes" },
  { value: 3, label: "Frequentemente" },
  { value: 4, label: "Sempre" },
];

export const CSS33_SUBSCALES = {
  compulsion: [3, 6, 8, 12, 14, 17, 24, 25],
  distress: [5, 7, 10, 20, 22, 23, 29, 31],
  excess: [1, 2, 11, 13, 18, 19, 21, 30],
  reassurance: [4, 15, 16, 26, 27, 32],
  distrust: [9, 28, 33], // itens invertidos na pontuação (4 - resposta)
};

// ─── GSE — Escala de Autoeficácia Geral (Schwarzer & Jerusalem, 1995; Sbicigo et al., 2012; Gomes-Valério, 2016) ──

export const GSE_ITEMS = [
  "Eu posso resolver a maioria dos problemas, se fizer o esforço necessário.",
  "Mesmo que alguém se oponha eu encontro maneiras e formas de alcançar o que quero.",
  "Tenho facilidade para persistir em minhas intenções e alcançar meus objetivos.",
  "Tenho confiança para me sair bem em situações inesperadas.",
  "Devido às minhas capacidades, sei como lidar com situações imprevistas.",
  "Consigo sempre resolver os problemas difíceis quando me esforço bastante.",
  "Eu me mantenho calmo mesmo enfrentando dificuldades porque confio na minha capacidade de resolver problemas.",
  "Quando eu enfrento um problema, geralmente consigo encontrar diversas soluções.",
  "Se estou com problemas, geralmente encontro uma saída.",
  "Não importa a adversidade, eu geralmente consigo enfrentá-la.",
];

export const GSE_SCALE = [
  { value: 1, label: "Não é verdade a meu respeito" },
  { value: 2, label: "É dificilmente verdade a meu respeito" },
  { value: 3, label: "É moderadamente verdade a meu respeito" },
  { value: 4, label: "É totalmente verdade a meu respeito" },
];

// ─── GAD-7 — Transtorno de Ansiedade Generalizada (Spitzer et al., 2006; Moreno et al., 2016) ──
// Redação oficial em português do Brasil (Pfizer), validada por Moreno et al. (2016).
export const GAD7_ITEMS = [
  "Sentir-se nervoso/a, ansioso/a ou muito tenso/a",
  "Não ser capaz de impedir ou de controlar as preocupações",
  "Preocupar-se muito com diversas coisas",
  "Dificuldade para relaxar",
  "Ficar tão agitado/a que se torna difícil permanecer sentado/a",
  "Ficar facilmente aborrecido/a ou irritado/a",
  "Sentir medo como se algo horrível fosse acontecer",
];

export const GAD7_SCALE = [
  { value: 0, label: "Nenhuma vez" },
  { value: 1, label: "Vários dias" },
  { value: 2, label: "Mais da metade dos dias" },
  { value: 3, label: "Quase todos os dias" },
];
