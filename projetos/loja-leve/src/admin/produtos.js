/* ==========================================================
   Painel: produtos, preços e fotos.

   GET  /api/admin/produtos                    catálogo com os ajustes
   POST /api/admin/produtos/<slug>             { ativo?, preco?, variacoes?: { id: preço } } (troca rápida)
   POST /api/admin/produtos/<slug>/dados       produto inteiro (textos, categoria, opções, preços)
   POST /api/admin/produtos/novo               cria um produto (mesmos campos)
   POST /api/admin/produtos/<slug>/original    desfaz os ajustes (produto do arquivo)
   POST /api/admin/produtos/<slug>/excluir     apaga um produto criado no painel
   POST /api/admin/produtos/<slug>/fotos       { alt, p600, p1400 } (base64, já reduzidas)
   POST /api/admin/fotos/<id>/principal        põe a foto em primeiro
   POST /api/admin/fotos/<id>/apagar           apaga a foto

   Tudo fica na tabela ajustes_produto, por cima de src/loja/catalogo.js:
   o arquivo continua sendo o ponto de partida, e "voltar ao original"
   sempre funciona para os produtos dele.
   ========================================================== */
import { CATEGORIAS, PRODUTOS, CAMPOS_EDITAVEIS, catalogoAtual, aplicarAjuste, produtoPorSlug, foto } from "../loja/catalogo.js";
import { slugificar } from "../loja/util.js";
import { conferirFoto, guardarFoto, contarFotos, apagarFoto, apagarFotosDoProduto, tornarPrincipal, MAX_FOTOS } from "../loja/fotos.js";

export const PRECO_MAXIMO = 100000;
const MAX_PRODUTOS = 80;     // loja leve: catálogo pequeno
const MAX_OPCOES = 12;

/** "87,50" → 8750 centavos; vazio → null; inválido → NaN. */
export const centavos = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v.trim().replace(/\./g, (m, i, t) => (t.includes(",") ? "" : m)).replace(",", ".")) : Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > PRECO_MAXIMO) return NaN;
  return Math.round(n * 100);
};

const original = new Map(PRODUTOS.map((p) => [p.slug, p]));

/** O que o painel precisa de cada produto. */
function paraPainel(p) {
  const o = original.get(p.slug);
  return {
    slug: p.slug,
    nome: p.nome,
    categoria: p.categoria,
    tipo: p.tipo,
    ativo: p.ativo,
    ajustado: Boolean(p.ajustado),
    novo: Boolean(p.novo),
    resumo: p.resumo || "",
    itens: p.itens || [],
    nota: p.nota || "",
    sku: p.sku || "",
    preco: p.variacoes ? null : (p.preco ?? null),
    precoOriginal: o && !o.variacoes && !p.variacoes ? (o.preco ?? null) : null,
    rotuloVariacao: p.rotuloVariacao || null,
    variacoes: p.variacoes
      ? p.variacoes.map((v) => ({ id: v.id, nome: v.nome, preco: v.preco ?? null, precoOriginal: o?.variacoes?.find((x) => x.id === v.id)?.preco ?? null }))
      : null,
    escolhas: p.escolhas || null,
    foto: foto(p, 0),
    fotos: (p.fotosPainel || []).map((f) => ({ id: f.id, alt: f.alt, url: `/loja/foto/${f.id}-600` })),
  };
}

export async function listarProdutos(env) {
  const lista = await catalogoAtual(env);
  return { categorias: CATEGORIAS, maxFotos: MAX_FOTOS, produtos: lista.map(paraPainel) };
}

async function umProduto(env, slug) {
  const p = produtoPorSlug(slug, await catalogoAtual(env));
  return p ? paraPainel(p) : null;
}

// ------------------------------------------------------------ leitura do formulário
const t = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const linhas = (v, max, quantos) => (Array.isArray(v) ? v : String(v ?? "").split(/\r?\n/)).map((x) => t(x, max)).filter(Boolean).slice(0, quantos);

/** Os campos editáveis, sempre no mesmo formato (para comparar com o arquivo). */
function normalizado(p) {
  return {
    nome: p.nome, categoria: p.categoria, tipo: p.tipo, resumo: p.resumo || "", itens: p.itens || [], nota: p.nota || null, sku: p.sku || null,
    preco: p.tipo === "venda" && !p.variacoes ? (p.preco ?? null) : null,
    rotuloVariacao: p.tipo === "venda" && p.variacoes ? (p.rotuloVariacao || "Opção") : null,
    variacoes: p.tipo === "venda" && p.variacoes ? p.variacoes.map((v) => ({ id: v.id, nome: v.nome, preco: v.preco ?? null })) : null,
    escolhas: p.tipo === "venda" && p.escolhas ? { nome: p.escolhas.nome, valores: p.escolhas.valores } : null,
  };
}

/** Confere o produto enviado pelo painel. Devolve { dados } ou { erro }. */
export function lerProduto(corpo) {
  if (!corpo || typeof corpo !== "object") return { erro: "Não foi possível ler o produto." };
  const nome = t(corpo.nome, 80);
  if (nome.length < 3) return { erro: "Dê um nome ao produto (pelo menos 3 letras)." };
  if (!CATEGORIAS.some((c) => c.slug === corpo.categoria)) return { erro: "Escolha a categoria." };
  const tipo = corpo.tipo === "orcamento" ? "orcamento" : "venda";
  const resumo = t(corpo.resumo, 300);
  if (resumo.length < 10) return { erro: "Escreva um resumo de uma ou duas frases (aparece no topo da página do produto)." };

  const dados = {
    nome, categoria: corpo.categoria, tipo, resumo,
    itens: linhas(corpo.itens, 140, 8),
    nota: t(corpo.nota, 200) || null,
    sku: t(corpo.sku, 20) || null,
    preco: null, rotuloVariacao: null, variacoes: null, escolhas: null,
  };
  if (tipo === "venda") {
    const opcoes = (Array.isArray(corpo.variacoes) ? corpo.variacoes : []).filter((v) => t(v?.nome, 60));
    if (opcoes.length > MAX_OPCOES) return { erro: `Até ${MAX_OPCOES} opções com preço por produto.` };
    if (opcoes.length) {
      const usados = new Set();
      dados.rotuloVariacao = t(corpo.rotuloVariacao, 30) || "Opção";
      dados.variacoes = [];
      for (const v of opcoes) {
        const nomeOpcao = t(v.nome, 60);
        let id = /^[a-z0-9-]{1,30}$/.test(v.id || "") ? v.id : (slugificar(nomeOpcao, 24) || "opcao");
        for (let n = 2; usados.has(id); n++) id = `${id.replace(/-\d+$/, "")}-${n}`;
        usados.add(id);
        const c = centavos(v.preco);
        if (Number.isNaN(c)) return { erro: `Preço inválido em "${nomeOpcao}" (de R$ 0,01 a R$ ${PRECO_MAXIMO.toLocaleString("pt-BR")}).` };
        dados.variacoes.push({ id, nome: nomeOpcao, preco: c === null ? null : c / 100 });
      }
    } else {
      const c = centavos(corpo.preco);
      if (Number.isNaN(c)) return { erro: `Preço inválido (de R$ 0,01 a R$ ${PRECO_MAXIMO.toLocaleString("pt-BR")}).` };
      dados.preco = c === null ? null : c / 100;
    }
    const valores = linhas(corpo.escolhas?.valores, 40, MAX_OPCOES);
    if (valores.length) dados.escolhas = { nome: t(corpo.escolhas?.nome, 30) || "Escolha", valores };
  }
  return { dados };
}

// ------------------------------------------------------------ gravação
async function linhaAjuste(env, slug) {
  return env.DB.prepare("SELECT * FROM ajustes_produto WHERE slug = ?").bind(slug).first();
}

/** Troca rápida: ligar/desligar e preços (por cima dos textos e opções atuais). */
export async function ajustarProduto(dados, env, slug) {
  const arquivo = original.get(slug);
  const atual = await linhaAjuste(env, slug);
  if (!arquivo && !atual?.novo) return { status: 404, erro: "Produto não encontrado." };
  // O produto como fica sem a troca rápida de preço (arquivo + edição completa)
  const base = atual ? aplicarAjuste(arquivo, { ...atual, preco_centavos: null, precos_variacoes: null }) : { ...arquivo };

  const ativo = dados.ativo === undefined ? (atual ? atual.ativo : 1) : (dados.ativo ? 1 : 0);
  let preco = atual ? atual.preco_centavos : null;
  let variacoes = {};
  try { variacoes = atual && atual.precos_variacoes ? JSON.parse(atual.precos_variacoes) : {}; } catch { variacoes = {}; }

  if (base.tipo === "venda" && !base.variacoes && dados.preco !== undefined) {
    const c = centavos(dados.preco);
    if (Number.isNaN(c)) return { status: 400, erro: `Preço inválido (de R$ 0,01 a R$ ${PRECO_MAXIMO.toLocaleString("pt-BR")}).` };
    preco = c === Math.round((base.preco ?? -1) * 100) ? null : c; // igual ao de base: sem ajuste
  }
  if (base.tipo === "venda" && base.variacoes && dados.variacoes && typeof dados.variacoes === "object") {
    for (const v of base.variacoes) {
      if (dados.variacoes[v.id] === undefined) continue;
      const c = centavos(dados.variacoes[v.id]);
      if (Number.isNaN(c)) return { status: 400, erro: `Preço inválido em "${v.nome}".` };
      if (c === null || c === Math.round((v.preco ?? -1) * 100)) delete variacoes[v.id];
      else variacoes[v.id] = c;
    }
  }
  const temPrecos = Object.keys(variacoes).length > 0;
  if (ativo === 1 && preco === null && !temPrecos && !atual?.dados && !atual?.novo) {
    await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run(); // nada diferente do arquivo
  } else {
    await env.DB.prepare(`INSERT INTO ajustes_produto (slug, ativo, preco_centavos, precos_variacoes, atualizado_em) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (slug) DO UPDATE SET ativo = excluded.ativo, preco_centavos = excluded.preco_centavos,
      precos_variacoes = excluded.precos_variacoes, atualizado_em = excluded.atualizado_em`)
      .bind(slug, ativo, preco, temPrecos ? JSON.stringify(variacoes) : null, Date.now()).run();
  }
  return { produto: await umProduto(env, slug) };
}

/** Edição completa de um produto que já existe (do arquivo ou criado no painel). */
export async function salvarDados(corpo, env, slug) {
  const arquivo = original.get(slug);
  const atual = await linhaAjuste(env, slug);
  if (!arquivo && !atual?.novo) return { status: 404, erro: "Produto não encontrado." };
  const { dados, erro } = lerProduto(corpo);
  if (erro) return { status: 400, erro };

  const igualAoArquivo = arquivo && JSON.stringify(normalizado(arquivo)) === JSON.stringify(normalizado({ ...dados, variacoes: dados.variacoes || undefined }));
  const ativo = atual ? atual.ativo : 1;
  if (igualAoArquivo && ativo === 1) {
    await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run();
  } else {
    // A edição completa já leva os preços: a troca rápida anterior deixa de valer
    await env.DB.prepare(`INSERT INTO ajustes_produto (slug, ativo, dados, atualizado_em) VALUES (?, ?, ?, ?)
      ON CONFLICT (slug) DO UPDATE SET dados = excluded.dados, preco_centavos = NULL, precos_variacoes = NULL, atualizado_em = excluded.atualizado_em`)
      .bind(slug, ativo, igualAoArquivo ? null : JSON.stringify(dados), Date.now()).run();
  }
  return { produto: await umProduto(env, slug) };
}

/** Produto novo, criado no painel. O endereço (slug) sai do nome e não muda depois. */
export async function criarProduto(corpo, env) {
  const { dados, erro } = lerProduto(corpo);
  if (erro) return { status: 400, erro };
  const lista = await catalogoAtual(env);
  if (lista.length >= MAX_PRODUTOS) return { status: 400, erro: `A loja leve comporta até ${MAX_PRODUTOS} produtos. Desligue ou exclua algum antes.` };
  const base = slugificar(dados.nome) || "produto";
  let slug = base;
  for (let n = 2; lista.some((p) => p.slug === slug) || ["carrinho", "checkout", "pedido", "foto", "novo"].includes(slug); n++) slug = `${base}-${n}`;
  if (!dados.sku) dados.sku = `NV-${String(lista.filter((p) => p.novo).length + 1).padStart(3, "0")}`;
  const agora = Date.now();
  await env.DB.prepare("INSERT INTO ajustes_produto (slug, ativo, dados, novo, criado_em, atualizado_em) VALUES (?, ?, ?, 1, ?, ?)")
    .bind(slug, corpo.ativo === false ? 0 : 1, JSON.stringify(dados), agora, agora).run();
  return { produto: await umProduto(env, slug) };
}

export async function voltarAoOriginal(env, slug) {
  if (!original.has(slug)) return { status: 400, erro: "Este produto foi criado no painel: não há original para voltar." };
  await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run();
  return { produto: await umProduto(env, slug) };
}

export async function excluirProduto(env, slug) {
  if (original.has(slug)) return { status: 400, erro: "Produtos do catálogo original não são excluídos pelo painel: desligue para tirar da loja." };
  const atual = await linhaAjuste(env, slug);
  if (!atual?.novo) return { status: 404, erro: "Produto não encontrado." };
  await apagarFotosDoProduto(env, slug);
  await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run();
  return { slug };
}

// ------------------------------------------------------------ fotos
export async function enviarFoto(corpo, env, slug) {
  const produto = await umProduto(env, slug);
  if (!produto) return { status: 404, erro: "Produto não encontrado." };
  if ((await contarFotos(env, slug)) >= MAX_FOTOS) return { status: 400, erro: `Até ${MAX_FOTOS} fotos por produto. Apague uma antes.` };
  const f = conferirFoto(corpo);
  if (f.erro) return { status: 400, erro: f.erro };
  await guardarFoto(env, slug, f, t(corpo.alt, 120) || produto.nome);
  return { produto: await umProduto(env, slug), bytes: f.bytes };
}

export async function fotoPrincipal(env, id) {
  const slug = await tornarPrincipal(env, id);
  if (!slug) return { status: 404, erro: "Foto não encontrada." };
  return { produto: await umProduto(env, slug) };
}

export async function apagarUmaFoto(env, id) {
  const f = await env.DB.prepare("SELECT slug FROM fotos_produto WHERE id = ?").bind(id).first();
  if (!f) return { status: 404, erro: "Foto não encontrada." };
  await apagarFoto(env, id);
  return { produto: await umProduto(env, f.slug) };
}

export { CAMPOS_EDITAVEIS };
