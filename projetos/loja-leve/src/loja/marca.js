/* ==========================================================
   Identidade da loja: TUDO o que muda de um cliente para outro
   (nome, textos de apresentação, cidade, origem do frete,
   contato e opções do orçamento) fica aqui.

   - O Worker lê este arquivo (páginas da loja, e-mails, frete).
   - O gerador das páginas fixas (ferramentas/gerar-paginas.mjs)
     também lê, e escreve index.html, orcamento.html, obrigado.html
     e src/loja/modelo.html.

   Marca atual: DEMONSTRAÇÃO, negócio fictício.
   ========================================================== */

export const MARCA = {
  nome: "Cerne",
  nomeCompleto: "Cerne Ateliê de Madeira",
  // Uma frase: aparece no rodapé, nos títulos e nos e-mails
  descricao: "Peças de madeira feitas à mão para casa e cozinha: prontas para comprar pelo site ou feitas sob medida.",
  // Para o Google e para as redes (até ~160 caracteres)
  descricaoCurta: "Tábuas, bandejas, nichos, prateleiras e móveis sob medida em madeira, feitos à mão em Cotia. Compre pelo site ou peça orçamento.",
  cidade: "Cotia - SP",
  regiao: "Cotia, Granja Viana e região",
  // 55 + DDD + número, só dígitos (botão flutuante)
  whatsapp: "5511900000000",
  instagram: "", // ex.: "cerne.atelie" (vazio = não mostra)
  // true: mostra a faixa "loja de demonstração" em todas as páginas
  ficticio: true,
  // Cor da barra do navegador no celular (tema escuro / claro)
  corBarra: { escuro: "#15120E", claro: "#F7F3EC" },
};

// Quem vende. Obrigatório numa loja de verdade (Decreto 7.962/2013, art. 2º):
// aparece no rodapé de todas as páginas, no checkout, na página do pedido
// e nas políticas. Pessoa física vende com o nome e o CPF.
export const VENDEDOR = {
  nome: "Cerne Ateliê de Madeira (empresa fictícia)", // razão social
  documento: "CNPJ 00.000.000/0001-00",
  endereco: "Rua de Exemplo, 100 - Granja Viana, Cotia - SP, 06709-000",
  email: "contato@cerne.example",
  telefone: "(11) 90000-0000",
  horario: "segunda a sexta, das 9h às 18h",
};

// Regras que entram na página /politicas, no checkout e na página do pedido.
// O texto das políticas (ferramentas/gerar-paginas.mjs) é um MODELO:
// cada loja revisa com o contador ou o advogado dela antes de vender.
export const POLITICAS = {
  atualizadoEm: "13/12/2026",
  // Desistência (direito de arrependimento): 7 dias é o mínimo da lei (CDC, art. 49)
  diasDesistencia: 7,
  // Resposta a pedidos e reclamações: até 5 dias (Decreto 7.962/2013, art. 4º)
  diasResposta: 5,
  // Defeito aparente em produto durável: 90 dias para reclamar (CDC, art. 26)
  diasGarantia: 90,
  notaFiscal: "A nota fiscal é emitida pela loja e enviada para o e-mail do pedido em até 2 dias úteis depois da confirmação do pagamento.",
  sobMedida: "Peças sob medida são combinadas por orçamento: o prazo, o sinal e as condições de troca vão escritos no orçamento aprovado.",
  // Por quanto tempo os pedidos ficam guardados (obrigações fiscais)
  guardaPedidos: "5 anos",
  // Opcional: algo do ramo que o cliente precisa saber antes de pedir troca
  observacaoTrocas: "Madeira maciça tem variações naturais de cor e de veio: cada peça é única, e isso não é defeito.",
};

// Ponto de saída das entregas (frete por distância; regiões e retirada em frete.js)
export const ORIGEM_FRETE = { nome: "Cotia - SP", lat: -23.6035, lng: -46.9192 };

// E-mails: saem do remetente (domínio com Email Routing na mesma conta da
// Cloudflare) e só podem ir para o destino liberado no wrangler.jsonc.
// Sem a ligação EMAIL, nada é enviado (só registrado), o que basta na demonstração.
export const EMAIL = {
  remetente: { email: "orcamentos@arthurborghi.com.br", name: `Site ${MARCA.nome}` },
  destino: "", // ex.: "contato@cliente.com.br" (o mesmo do wrangler.jsonc)
};

// Opções do campo "O que você procura" no formulário de orçamento
export const OPCOES_ORCAMENTO = [
  "Móvel sob medida",
  "Painel ou prateleiras",
  "Peça para cozinha ou mesa posta",
  "Presente ou peça personalizada",
  "Restauração de móvel",
  "Outro",
];
