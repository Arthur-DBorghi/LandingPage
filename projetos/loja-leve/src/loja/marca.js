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

// Ponto de saída das entregas (frete por distância)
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
