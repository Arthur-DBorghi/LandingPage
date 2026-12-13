/* ==========================================================
   Catálogo da loja (DEMONSTRAÇÃO: produtos e preços fictícios).

   Como editar:
   - preco: em reais (ex.: 189.9). null = "preço em breve" (não vai
     para o carrinho até ter preço).
   - tipo "venda": compra pelo site. tipo "orcamento": sob medida,
     o botão leva ao formulário de orçamento.
   - variacoes: opções com preço próprio (tamanho, modelo...). Cada
     uma tem id (curto, sem espaço), nome e preco; rotuloVariacao é o
     nome do campo na página (Tamanho, Modelo...).
   - escolhas: opções sem diferença de preço (cor, acabamento...),
     anotadas no pedido.
   - fotos: uma descrição por foto (vira o texto alternativo). Hoje
     todas mostram o mesmo marcador de lugar (foto()); com fotos de
     verdade, salvar em assets/img/loja/<slug>/<n>-600.webp e -1400.webp
     e trocar a função foto() lá embaixo.

   O painel /admin pode desligar um item e trocar preços sem mexer
   aqui: os ajustes ficam no banco (tabela ajustes_produto) e valem
   por cima deste arquivo. "Voltar ao original" apaga o ajuste.
   ========================================================== */

export const CATEGORIAS = [
  { slug: "cozinha", nome: "Cozinha" },
  { slug: "mesa-posta", nome: "Mesa posta" },
  { slug: "organizacao", nome: "Organização e parede" },
  { slug: "moveis", nome: "Móveis sob medida" },
  { slug: "servicos", nome: "Serviços" },
];

const MADEIRAS = { nome: "Madeira", valores: ["Cumaru", "Jatobá", "Peroba-rosa"] };
const ACABAMENTOS = { nome: "Acabamento", valores: ["Natural (óleo)", "Mel", "Preto fosco"] };

export const PRODUTOS = [
  // ---------------------------------------------------------------- Cozinha
  {
    slug: "tabua-de-corte-classica", sku: "CZ-001", categoria: "cozinha", tipo: "venda", preco: null,
    rotuloVariacao: "Tamanho",
    variacoes: [
      { id: "p", nome: "P · 30 × 20 cm", preco: 89 },
      { id: "m", nome: "M · 40 × 25 cm", preco: 119 },
      { id: "g", nome: "G · 50 × 30 cm", preco: 149 },
    ],
    escolhas: MADEIRAS,
    nome: "Tábua de corte clássica",
    resumo: "Tábua maciça de uma peça só, com canaleta para o caldo e cantos arredondados.",
    itens: ["Madeira maciça, sem emendas", "Canaleta em volta para o caldo não escorrer", "Acabamento com óleo mineral atóxico"],
    fotos: ["Tábua de corte vista de cima", "Detalhe da canaleta", "Tábua em uso na cozinha"],
  },
  {
    slug: "tabua-de-frios-com-alca", sku: "CZ-002", categoria: "cozinha", tipo: "venda", preco: 139,
    nome: "Tábua de frios com alça",
    resumo: "Tábua comprida para servir queijos e frios, com alça vazada para pendurar.",
    itens: ["60 × 18 cm, 2 cm de espessura", "Alça vazada para pendurar na parede", "Acompanha 2 pés de borracha"],
    fotos: ["Tábua de frios servida", "Detalhe da alça"],
  },
  {
    slug: "porta-temperos-de-parede", sku: "CZ-003", categoria: "cozinha", tipo: "venda", preco: 159,
    escolhas: ACABAMENTOS,
    nome: "Porta-temperos de parede",
    resumo: "Prateleira estreita com grade frontal para 12 potes de tempero, fixada com parafusos escondidos.",
    itens: ["70 × 12 cm, cabe 12 potes padrão", "Grade frontal que segura os potes", "Parafusos e buchas inclusos"],
    fotos: ["Porta-temperos na parede", "Vista lateral"],
  },
  {
    slug: "kit-colheres-de-pau", sku: "CZ-004", categoria: "cozinha", tipo: "venda", preco: 69,
    nome: "Kit 3 colheres de pau",
    resumo: "Colher, espátula e colher vazada, torneadas à mão em madeira de reaproveitamento.",
    itens: ["Colher, espátula e colher vazada", "30 cm cada", "Madeira de reaproveitamento"],
    fotos: ["Kit de colheres de pau"],
  },
  // ---------------------------------------------------------------- Mesa posta
  {
    slug: "bandeja-com-alcas", sku: "MP-001", categoria: "mesa-posta", tipo: "venda", preco: null,
    rotuloVariacao: "Tamanho",
    variacoes: [
      { id: "40", nome: "40 × 28 cm", preco: 129 },
      { id: "55", nome: "55 × 35 cm", preco: 169 },
    ],
    escolhas: ACABAMENTOS,
    nome: "Bandeja com alças",
    resumo: "Bandeja de servir com borda baixa e alças embutidas, boa para café da manhã na cama.",
    itens: ["Borda de 4 cm", "Alças embutidas nas laterais", "Fundo protegido contra umidade"],
    fotos: ["Bandeja com café da manhã", "Detalhe da alça", "Bandeja vista de cima"],
  },
  {
    slug: "trio-descansos-de-panela", sku: "MP-002", categoria: "mesa-posta", tipo: "venda", preco: 59,
    nome: "Trio de descansos de panela",
    resumo: "Três descansos redondos de 18 cm, com ripas que deixam o calor sair.",
    itens: ["3 peças de 18 cm", "Ripas vazadas", "Pés de feltro"],
    fotos: ["Trio de descansos de panela"],
  },
  {
    slug: "petisqueira-giratoria", sku: "MP-003", categoria: "mesa-posta", tipo: "venda", preco: 189,
    nome: "Petisqueira giratória",
    resumo: "Base giratória de 40 cm com 5 potes de cerâmica, para servir petiscos no centro da mesa.",
    itens: ["Base giratória de 40 cm", "5 potes de cerâmica inclusos", "Rolamento silencioso"],
    fotos: ["Petisqueira servida", "Potes de cerâmica"],
  },
  // ---------------------------------------------------------------- Organização
  {
    slug: "nicho-hexagonal", sku: "OR-001", categoria: "organizacao", tipo: "venda", preco: null,
    rotuloVariacao: "Quantidade",
    variacoes: [
      { id: "1", nome: "1 nicho", preco: 79 },
      { id: "3", nome: "Conjunto de 3 nichos", preco: 219 },
    ],
    escolhas: ACABAMENTOS,
    nome: "Nicho hexagonal de parede",
    resumo: "Nicho de 30 cm em forma de colmeia: sozinho ou em conjunto, monta o desenho que quiser.",
    itens: ["30 cm de lado a lado, 12 cm de fundo", "Fixação invisível", "Aguenta até 5 kg"],
    fotos: ["Conjunto de nichos na parede", "Nicho com plantas"],
  },
  {
    slug: "prateleira-flutuante", sku: "OR-002", categoria: "organizacao", tipo: "venda", preco: null,
    rotuloVariacao: "Comprimento",
    variacoes: [
      { id: "60", nome: "60 cm", preco: 119 },
      { id: "80", nome: "80 cm", preco: 149 },
      { id: "100", nome: "100 cm", preco: 179 },
    ],
    escolhas: ACABAMENTOS,
    nome: "Prateleira flutuante",
    resumo: "Prateleira maciça de 4 cm, com suporte escondido: parece que flutua na parede.",
    itens: ["Madeira maciça, 20 cm de fundo", "Suporte de aço escondido", "Aguenta até 15 kg"],
    fotos: ["Prateleira com livros", "Detalhe da fixação"],
  },
  {
    slug: "cabideiro-de-parede", sku: "OR-003", categoria: "organizacao", tipo: "venda", preco: 99,
    nome: "Cabideiro de parede",
    resumo: "Régua de 60 cm com 5 ganchos de madeira torneada, para a entrada de casa.",
    itens: ["60 cm, 5 ganchos", "Parafusos e buchas inclusos"],
    fotos: ["Cabideiro na entrada"],
  },
  {
    slug: "caixa-organizadora", sku: "OR-004", categoria: "organizacao", tipo: "venda", preco: 109,
    nome: "Caixa organizadora com tampa",
    resumo: "Caixa de 30 × 20 cm com tampa deslizante, para guardar de tudo um pouco.",
    itens: ["30 × 20 × 12 cm", "Tampa deslizante", "Cantos encaixados, sem prego"],
    fotos: ["Caixa organizadora fechada", "Caixa aberta"],
  },
  // ---------------------------------------------------------------- Móveis sob medida
  {
    slug: "mesa-de-jantar-sob-medida", sku: "MV-001", categoria: "moveis", tipo: "orcamento",
    nome: "Mesa de jantar sob medida",
    resumo: "Mesa de madeira maciça no tamanho do seu espaço, com tampo inteiriço ou de ripas.",
    itens: ["De 4 a 12 lugares", "Pés em madeira ou aço", "Projeto aprovado antes de começar"],
    fotos: ["Mesa de jantar posta", "Detalhe do tampo"],
  },
  {
    slug: "painel-ripado", sku: "MV-002", categoria: "moveis", tipo: "orcamento",
    nome: "Painel ripado",
    resumo: "Painel de ripas para TV, cabeceira ou parede de destaque, com ou sem iluminação.",
    itens: ["Na medida da parede", "Ripas de 3 ou 5 cm", "Fita de LED opcional"],
    fotos: ["Painel ripado com TV", "Detalhe das ripas"],
  },
  {
    slug: "bancada-de-cozinha", sku: "MV-003", categoria: "moveis", tipo: "orcamento",
    nome: "Bancada de cozinha em madeira",
    resumo: "Tampo de bancada ou ilha em madeira maciça, tratado para o uso na cozinha.",
    itens: ["Na medida da bancada", "Tratamento contra água e gordura", "Recorte para cuba e cooktop"],
    fotos: ["Bancada de cozinha"],
  },
  // ---------------------------------------------------------------- Serviços
  {
    slug: "restauracao-de-moveis", sku: "SV-001", categoria: "servicos", tipo: "orcamento",
    nome: "Restauração de móveis",
    resumo: "Lixamento, troca de partes quebradas e acabamento novo para aquele móvel de família.",
    itens: ["Avaliação por fotos", "Retirada e entrega na região", "Acabamento à escolha"],
    fotos: ["Móvel antes e depois"],
  },
  {
    slug: "gravacao-personalizada", sku: "SV-002", categoria: "servicos", tipo: "orcamento",
    nome: "Gravação personalizada",
    resumo: "Nome, logo ou frase gravados nas peças da loja: presente de casamento, brinde de empresa e afins.",
    itens: ["A partir de 10 peças para empresas", "Prova da arte antes de gravar"],
    fotos: ["Tábua com gravação"],
  },
];

/** Endereço da foto n do produto. Demonstração: o mesmo marcador para todas. */
export function foto(produto, n = 0, largura = 600) { // eslint-disable-line no-unused-vars
  return "/assets/img/foto-produto.svg";
}

/** Preço mínimo conhecido do produto (considerando variações) ou null. */
export function precoMinimo(p) {
  const precos = p.variacoes ? p.variacoes.map((v) => v.preco) : [p.preco];
  const validos = precos.filter((x) => typeof x === "number" && x > 0);
  return validos.length ? Math.min(...validos) : null;
}

/** Preço de um item (produto + variação), ou null se não estiver à venda. */
export function precoDoItem(p, variacaoId) {
  if (!p || p.tipo !== "venda" || p.ativo === false) return null;
  if (p.variacoes) {
    const v = p.variacoes.find((x) => x.id === variacaoId);
    return v && typeof v.preco === "number" && v.preco > 0 ? v.preco : null;
  }
  return typeof p.preco === "number" && p.preco > 0 ? p.preco : null;
}

/** Aplica um ajuste do painel (linha de ajustes_produto) por cima do produto do arquivo. */
export function aplicarAjuste(p, a) {
  if (!a) return { ...p, ativo: true };
  const novo = { ...p, ativo: a.ativo !== 0, ajustado: true };
  if (p.tipo === "venda") {
    if (p.variacoes) {
      let precos = {};
      try { precos = a.precos_variacoes ? JSON.parse(a.precos_variacoes) : {}; } catch { precos = {}; }
      novo.variacoes = p.variacoes.map((v) => (typeof precos[v.id] === "number" ? { ...v, preco: precos[v.id] / 100 } : v));
    } else if (typeof a.preco_centavos === "number") {
      novo.preco = a.preco_centavos / 100;
    }
  }
  return novo;
}

/**
 * Catálogo a usar nesta requisição: o do arquivo com os ajustes do painel
 * (preço e ligado/desligado). Inclui os desligados (ativo: false); as
 * páginas públicas escondem esses, o painel mostra todos.
 */
export async function catalogoAtual(env) {
  let ajustes = [];
  if (env && env.DB) {
    try {
      ajustes = (await env.DB.prepare("SELECT slug, ativo, preco_centavos, precos_variacoes FROM ajustes_produto").all()).results || [];
    } catch (e) {
      console.error("loja: não foi possível ler os ajustes do painel (migração 0002 aplicada?)", e.message);
    }
  }
  const mapa = new Map(ajustes.map((a) => [a.slug, a]));
  return PRODUTOS.map((p) => aplicarAjuste(p, mapa.get(p.slug)));
}

export const produtoPorSlug = (slug, lista = PRODUTOS) => lista.find((p) => p.slug === slug);
export const categoriaPorSlug = (slug) => CATEGORIAS.find((c) => c.slug === slug);
