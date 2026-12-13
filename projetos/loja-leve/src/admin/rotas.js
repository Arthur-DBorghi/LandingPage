/* ==========================================================
   Painel da loja: /admin (página) e /api/admin/... (dados).
   Quem entra: ver acesso.js (Cloudflare Access).

   GET  /api/admin/resumo                 números do topo do painel
   GET  /api/admin/pedidos?filtro=&busca= lista (até 200, mais novos antes)
   GET  /api/admin/pedidos.csv            mesma lista, em planilha
   GET  /api/admin/pedidos/<id>           pedido completo (itens e pagamentos)
   POST /api/admin/pedidos/<id>           { andamento?, nota? }
   GET  /api/admin/produtos               catálogo com os ajustes
   POST /api/admin/produtos/<slug>        { ativo?, preco?, variacoes?: { id: preço } }
   POST /api/admin/produtos/<slug>/original  apaga o ajuste (volta ao arquivo)
   ========================================================== */
import { verificarAcesso } from "./acesso.js";
import { CATEGORIAS, PRODUTOS, catalogoAtual } from "../loja/catalogo.js";
import { MARCA } from "../loja/marca.js";
import { esc } from "../loja/paginas.js";

export const ANDAMENTOS = {
  separando: "Separando",
  enviado: "Saiu para entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
const FILTROS = {
  todos: "1 = 1",
  pagar: "status = 'aguardando_pagamento'",
  enviar: "status = 'pago' AND (andamento IS NULL OR andamento = 'separando')",
  enviados: "andamento = 'enviado'",
  concluidos: "(andamento IN ('entregue', 'cancelado') OR status IN ('cancelado', 'recusado', 'reembolsado'))",
};
const PRECO_MAXIMO = 100000;

const json = (dados, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const erro = (mensagem, status = 400) => json({ ok: false, erro: mensagem }, status);

export async function rotasAdmin(request, env, url) {
  const acesso = await verificarAcesso(request, env);
  const caminho = url.pathname.replace(/\/+$/, "") || "/";

  if (!acesso.ok) {
    if (caminho.startsWith("/api/")) return erro(acesso.motivo, 403);
    return paginaFechada(acesso.motivo);
  }
  const semBanco = !env.DB && env.LOJA_MODO_DEMO === "1";
  if ((caminho === "/admin") && (request.method === "GET" || request.method === "HEAD")) return paginaPainel(acesso, semBanco);
  if (!caminho.startsWith("/api/admin/")) return erro("Não encontrado.", 404);
  if (semBanco) return vitrineSemBanco(request, url, caminho);
  if (!env.DB) return erro("Banco de pedidos não ligado (DB no wrangler.jsonc).", 503);

  // Alterações: só do próprio site e só em JSON (protege contra envio de outro site)
  if (request.method === "POST") {
    const origem = request.headers.get("Origin");
    if (origem && new URL(origem).host !== url.host) return erro("Envio não permitido.", 403);
    if (!(request.headers.get("Content-Type") || "").includes("application/json")) return erro("Envie em JSON.", 415);
  }

  try {
    if (caminho === "/api/admin/resumo" && request.method === "GET") return json(await resumo(env));
    if (caminho === "/api/admin/pedidos" && request.method === "GET") return json({ ok: true, pedidos: await listarPedidos(env, url) });
    if (caminho === "/api/admin/pedidos.csv" && request.method === "GET") return planilha(await listarPedidos(env, url));
    const pedido = caminho.match(/^\/api\/admin\/pedidos\/([a-f0-9-]{36})$/);
    if (pedido && request.method === "GET") return detalhePedido(env, pedido[1]);
    if (pedido && request.method === "POST") return atualizarPedido(request, env, pedido[1], acesso.usuario);
    if (caminho === "/api/admin/produtos" && request.method === "GET") return json({ ok: true, ...(await listarProdutos(env)) });
    const produto = caminho.match(/^\/api\/admin\/produtos\/([a-z0-9-]+)(\/original)?$/);
    if (produto && request.method === "POST") {
      return produto[2] ? voltarAoOriginal(env, produto[1], acesso.usuario) : ajustarProduto(request, env, produto[1], acesso.usuario);
    }
  } catch (e) {
    console.error("admin: erro", e.message);
    return erro("Algo deu errado no painel. Tente de novo.", 500);
  }
  return erro("Não encontrado.", 404);
}

async function registrar(env, usuario, acao, alvo, detalhe) {
  await env.DB.prepare("INSERT INTO registro_admin (criado_em, usuario, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)")
    .bind(Date.now(), usuario, acao, alvo, detalhe ? String(detalhe).slice(0, 300) : null).run();
}

// ------------------------------------------------------------ resumo
/** Início do mês no horário de Brasília (UTC-3, sem horário de verão). */
function inicioDoMes(agora = Date.now()) {
  const brasilia = new Date(agora - 3 * 3600 * 1000);
  return Date.UTC(brasilia.getUTCFullYear(), brasilia.getUTCMonth(), 1) + 3 * 3600 * 1000;
}

async function resumo(env) {
  const mes = inicioDoMes();
  const [enviar, pagar, vendas] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${FILTROS.enviar}`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${FILTROS.pagar}`),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_centavos), 0) AS total FROM pedidos WHERE status = 'pago' AND criado_em >= ?").bind(mes),
  ]);
  return {
    ok: true,
    paraEnviar: enviar.results[0].n,
    aguardandoPagamento: pagar.results[0].n,
    pagosNoMes: vendas.results[0].n,
    vendidoNoMes: vendas.results[0].total / 100,
  };
}

// ------------------------------------------------------------ pedidos
async function listarPedidos(env, url) {
  const filtro = FILTROS[url.searchParams.get("filtro")] ? url.searchParams.get("filtro") : "todos";
  const busca = String(url.searchParams.get("busca") || "").trim().slice(0, 80);
  let onde = FILTROS[filtro];
  const valores = [];
  if (/^#?\d{1,7}$/.test(busca)) {
    onde += " AND numero = ?";
    valores.push(Number(busca.replace("#", "")));
  } else if (busca) {
    onde += " AND (nome LIKE ? OR email LIKE ?)";
    valores.push(`%${busca}%`, `%${busca}%`);
  }
  const { results } = await env.DB.prepare(`SELECT id, numero, criado_em, nome, email, telefone, endereco, total_centavos, frete_centavos,
      status, metodo, andamento, demo FROM pedidos WHERE ${onde} ORDER BY numero DESC LIMIT 200`).bind(...valores).all();
  return results.map((p) => ({
    id: p.id,
    numero: p.numero,
    criadoEm: p.criado_em,
    nome: p.nome,
    email: p.email,
    telefone: p.telefone,
    cidade: (p.endereco.split(" - ").pop() || "").split(",").pop().trim(),
    endereco: p.endereco,
    total: p.total_centavos / 100,
    freteACombinar: p.frete_centavos === null,
    status: p.status,
    metodo: p.metodo,
    andamento: p.andamento,
    demo: Boolean(p.demo),
  }));
}

async function detalhePedido(env, id) {
  const [ped, itens, eventos] = await env.DB.batch([
    env.DB.prepare("SELECT * FROM pedidos WHERE id = ?").bind(id),
    env.DB.prepare("SELECT slug, nome, variacao, escolha, quantidade, preco_centavos FROM itens_pedido WHERE pedido_id = ?").bind(id),
    env.DB.prepare("SELECT criado_em, origem, status, detalhe FROM eventos_pagamento WHERE pedido_id = ? ORDER BY id").bind(id),
  ]);
  const p = ped.results[0];
  if (!p) return erro("Pedido não encontrado.", 404);
  return json({
    ok: true,
    pedido: {
      id: p.id, numero: p.numero, criadoEm: p.criado_em, atualizadoEm: p.atualizado_em,
      nome: p.nome, email: p.email, telefone: p.telefone, cep: p.cep, endereco: p.endereco, observacao: p.observacao,
      subtotal: p.subtotal_centavos / 100, frete: p.frete_centavos === null ? null : p.frete_centavos / 100, total: p.total_centavos / 100,
      status: p.status, metodo: p.metodo, mpPagamentoId: p.mp_pagamento_id, andamento: p.andamento, nota: p.nota_interna, demo: Boolean(p.demo),
    },
    itens: itens.results.map((i) => ({ ...i, preco: i.preco_centavos / 100 })),
    eventos: eventos.results,
    andamentos: ANDAMENTOS,
  });
}

async function atualizarPedido(request, env, id, usuario) {
  let dados;
  try { dados = await request.json(); } catch { return erro("Não foi possível ler o pedido."); }
  const p = await env.DB.prepare("SELECT id, numero, status, andamento FROM pedidos WHERE id = ?").bind(id).first();
  if (!p) return erro("Pedido não encontrado.", 404);

  const sets = [], valores = [];
  if (dados.andamento !== undefined) {
    const novo = dados.andamento === "" || dados.andamento === null ? null : String(dados.andamento);
    if (novo !== null && !ANDAMENTOS[novo]) return erro("Andamento inválido.");
    if (novo && novo !== "cancelado" && p.status !== "pago") return erro("Só dá para separar ou enviar depois do pagamento confirmado.");
    sets.push("andamento = ?"); valores.push(novo);
  }
  if (dados.nota !== undefined) {
    sets.push("nota_interna = ?"); valores.push(String(dados.nota || "").replace(/\r\n?/g, "\n").trim().slice(0, 1000) || null);
  }
  if (!sets.length) return erro("Nada para mudar.");
  sets.push("atualizado_em = ?"); valores.push(Date.now());
  await env.DB.prepare(`UPDATE pedidos SET ${sets.join(", ")} WHERE id = ?`).bind(...valores, id).run();
  await registrar(env, usuario, "pedido", `#${p.numero}`, JSON.stringify({ andamento: dados.andamento, nota: dados.nota !== undefined }));
  return json({ ok: true });
}

function planilha(pedidos) {
  const STATUS = { aguardando_pagamento: "Aguardando pagamento", pago: "Pago", recusado: "Recusado", cancelado: "Cancelado", reembolsado: "Reembolsado" };
  const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linhas = [["Número", "Data", "Cliente", "E-mail", "Telefone", "Endereço", "Total (R$)", "Pagamento", "Meio", "Entrega", "Teste"].map(cel).join(";")];
  for (const p of pedidos) {
    const data = new Date(p.criadoEm - 3 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
    linhas.push([p.numero, data, p.nome, p.email, p.telefone, p.endereco, p.total.toFixed(2).replace(".", ","), STATUS[p.status] || p.status,
      p.metodo, ANDAMENTOS[p.andamento] || "", p.demo ? "sim" : ""].map(cel).join(";"));
  }
  // BOM: o Excel abre com acentos certos
  return new Response("﻿" + linhas.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pedidos-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

// ------------------------------------------------------------ produtos
async function listarProdutos(env) {
  const lista = await catalogoAtual(env);
  const original = new Map(PRODUTOS.map((p) => [p.slug, p]));
  return {
    categorias: CATEGORIAS,
    produtos: lista.map((p) => ({
      slug: p.slug,
      nome: p.nome,
      categoria: p.categoria,
      tipo: p.tipo,
      ativo: p.ativo,
      ajustado: Boolean(p.ajustado),
      preco: p.variacoes ? null : p.preco,
      precoOriginal: p.variacoes ? null : original.get(p.slug).preco,
      rotuloVariacao: p.rotuloVariacao || null,
      variacoes: p.variacoes
        ? p.variacoes.map((v) => ({ id: v.id, nome: v.nome, preco: v.preco, precoOriginal: original.get(p.slug).variacoes.find((o) => o.id === v.id).preco }))
        : null,
    })),
  };
}

const centavos = (v) => {
  if (v === null || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > PRECO_MAXIMO) return NaN;
  return Math.round(n * 100);
};

async function ajustarProduto(request, env, slug, usuario) {
  const p = PRODUTOS.find((x) => x.slug === slug);
  if (!p) return erro("Produto não encontrado.", 404);
  let dados;
  try { dados = await request.json(); } catch { return erro("Não foi possível ler o ajuste."); }
  const atual = await env.DB.prepare("SELECT * FROM ajustes_produto WHERE slug = ?").bind(slug).first();

  const ativo = dados.ativo === undefined ? (atual ? atual.ativo : 1) : (dados.ativo ? 1 : 0);
  let preco = atual ? atual.preco_centavos : null;
  let variacoes = atual && atual.precos_variacoes ? JSON.parse(atual.precos_variacoes) : {};

  if (p.tipo === "venda" && !p.variacoes && dados.preco !== undefined) {
    const c = centavos(dados.preco);
    if (Number.isNaN(c)) return erro(`Preço inválido (de R$ 0,01 a R$ ${PRECO_MAXIMO.toLocaleString("pt-BR")}).`);
    preco = c === Math.round((p.preco ?? -1) * 100) ? null : c; // igual ao original: sem ajuste
  }
  if (p.tipo === "venda" && p.variacoes && dados.variacoes && typeof dados.variacoes === "object") {
    for (const v of p.variacoes) {
      if (dados.variacoes[v.id] === undefined) continue;
      const c = centavos(dados.variacoes[v.id]);
      if (Number.isNaN(c)) return erro(`Preço inválido em "${v.nome}".`);
      if (c === null || c === Math.round((v.preco ?? -1) * 100)) delete variacoes[v.id];
      else variacoes[v.id] = c;
    }
  }
  const temPrecos = Object.keys(variacoes).length > 0;
  if (ativo === 1 && preco === null && !temPrecos) {
    await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run(); // nada diferente do arquivo
  } else {
    await env.DB.prepare(`INSERT INTO ajustes_produto (slug, ativo, preco_centavos, precos_variacoes, atualizado_em) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (slug) DO UPDATE SET ativo = excluded.ativo, preco_centavos = excluded.preco_centavos,
      precos_variacoes = excluded.precos_variacoes, atualizado_em = excluded.atualizado_em`)
      .bind(slug, ativo, preco, temPrecos ? JSON.stringify(variacoes) : null, Date.now()).run();
  }
  await registrar(env, usuario, "produto", slug, JSON.stringify(dados));
  const produto = (await listarProdutos(env)).produtos.find((x) => x.slug === slug);
  return json({ ok: true, produto });
}

async function voltarAoOriginal(env, slug, usuario) {
  if (!PRODUTOS.find((x) => x.slug === slug)) return erro("Produto não encontrado.", 404);
  await env.DB.prepare("DELETE FROM ajustes_produto WHERE slug = ?").bind(slug).run();
  await registrar(env, usuario, "produto", slug, "voltou ao original");
  const produto = (await listarProdutos(env)).produtos.find((x) => x.slug === slug);
  return json({ ok: true, produto });
}

// ------------------------------------------------------------ páginas
function documento(titulo, corpo, scripts = "") {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(titulo)}</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta name="description" content="Painel da loja: pedidos, entregas, produtos e preços." />
  <meta name="theme-color" content="${MARCA.corBarra.escuro}" />
  <script>
    (function () {
      var t = null;
      try { t = localStorage.getItem("tema"); } catch (e) {}
      if (t !== "claro" && t !== "escuro") t = window.matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "escuro";
      document.documentElement.dataset.tema = t;
    })();
  </script>
  <link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg" />
  <link rel="stylesheet" href="/assets/css/style.css" />
  <link rel="stylesheet" href="/assets/css/site.css" />
  <link rel="stylesheet" href="/assets/css/site-marca.css" />
  <link rel="stylesheet" href="/assets/css/admin.css" />
</head>
<body class="pagina-admin">
${corpo}
  <script src="/assets/js/tema.js" defer></script>
${scripts}
</body>
</html>
`;
}

const TOPO = (usuario) => `  <header class="admin-topo">
    <a href="/admin" class="marca">
      <svg class="simbolo" width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M13 1.5a11.5 11.5 0 1 1-10.9 7.8"/><path d="M13 5.5a7.5 7.5 0 1 1-6.9 4.6"/><path d="M13 9.5a3.5 3.5 0 1 1-3.2 2.1"/></svg>
      <span>${esc(MARCA.nome)} <small>painel</small></span>
    </a>
    <div class="admin-topo-acoes">
      ${usuario ? `<span class="admin-usuario">${esc(usuario)}</span>` : ""}
      <a href="/loja" class="link-seta" target="_blank" rel="noopener">Ver a loja</a>
      <button type="button" class="botao-tema" aria-label="Ativar modo claro" title="Modo claro / escuro">
        <svg class="sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>
        <svg class="lua" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>
      </button>
    </div>
  </header>`;

function paginaFechada(motivo) {
  const corpo = `${TOPO("")}
  <main class="admin">
    <h1>Painel fechado</h1>
    <p class="lead">${esc(motivo)}</p>
    <p><a href="/" class="botao">Voltar ao site</a></p>
  </main>`;
  return new Response(documento(`Painel fechado | ${MARCA.nome}`, corpo), {
    status: 403,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

function paginaPainel(acesso, semBanco = false) {
  const filtros = [["enviar", "Para enviar"], ["pagar", "Aguardando pagamento"], ["enviados", "Saíram para entrega"], ["concluidos", "Concluídos"], ["todos", "Todos"]]
    .map(([id, nome], i) => `          <button type="button" data-filtro="${id}" aria-pressed="${i === 0}">${nome}</button>`).join("\n");
  const andamentos = Object.entries(ANDAMENTOS).map(([id, nome]) => `                <option value="${id}">${nome}</option>`).join("\n");
  const corpo = `${TOPO(acesso.usuario)}
${semBanco ? `  <div class="faixa-demo" role="note"><strong>Vitrine sem banco:</strong> pedidos de exemplo; as alterações ficam ligadas quando o banco de dados for criado.</div>\n` : ""}${acesso.semLogin ? `  <div class="faixa-alerta" role="note"><strong>Painel sem login.</strong> Só para experimentar a demonstração: no ar, proteja /admin com o Cloudflare Access.</div>\n` : ""}
  <main class="admin" id="topo">
    <h1>Painel da loja</h1>

    <section aria-labelledby="resumo-titulo">
      <h2 id="resumo-titulo" class="so-leitor">Resumo</h2>
      <ul class="admin-resumo" id="resumo" aria-live="polite">
        <li><span class="admin-numero" data-resumo="paraEnviar">–</span> para enviar</li>
        <li><span class="admin-numero" data-resumo="aguardandoPagamento">–</span> aguardando pagamento</li>
        <li><span class="admin-numero" data-resumo="pagosNoMes">–</span> vendas pagas no mês</li>
        <li><span class="admin-numero" data-resumo="vendidoNoMes">–</span> vendido no mês</li>
      </ul>
    </section>

    <div class="admin-abas" role="tablist" aria-label="Partes do painel">
      <button type="button" role="tab" id="aba-pedidos" aria-controls="painel-pedidos" aria-selected="true">Pedidos</button>
      <button type="button" role="tab" id="aba-produtos" aria-controls="painel-produtos" aria-selected="false" tabindex="-1">Produtos e preços</button>
    </div>

    <section id="painel-pedidos" role="tabpanel" aria-labelledby="aba-pedidos">
      <h2 class="so-leitor">Pedidos</h2>
      <div class="admin-ferramentas">
        <div class="admin-filtros" role="group" aria-label="Mostrar pedidos">
${filtros}
        </div>
        <div class="admin-busca">
          <label for="busca">Buscar</label>
          <input id="busca" type="search" placeholder="Número, nome ou e-mail" maxlength="80" />
        </div>
        <a class="botao botao-secundario botao-pequeno" id="baixar-csv" href="/api/admin/pedidos.csv?filtro=enviar">Baixar planilha</a>
      </div>
      <div class="tabela-rolagem" tabindex="0" role="region" aria-label="Lista de pedidos">
        <table class="admin-tabela">
          <caption class="so-leitor">Pedidos da loja</caption>
          <thead>
            <tr><th scope="col">Nº</th><th scope="col">Data</th><th scope="col">Cliente</th><th scope="col">Total</th><th scope="col">Pagamento</th><th scope="col">Entrega</th></tr>
          </thead>
          <tbody id="lista-pedidos"><tr><td colspan="6">Carregando…</td></tr></tbody>
        </table>
      </div>
      <p class="form-status" id="pedidos-status" role="status" aria-live="polite"></p>
    </section>

    <section id="painel-produtos" role="tabpanel" aria-labelledby="aba-produtos" hidden>
      <h2 class="so-leitor">Produtos e preços</h2>
      <p class="admin-ajuda">Desligue o que acabou e troque os preços. A loja muda na hora. "Voltar ao original" desfaz os ajustes do item.</p>
      <div id="lista-produtos"><p>Carregando…</p></div>
      <p class="form-status" id="produtos-status" role="status" aria-live="polite"></p>
    </section>
  </main>

  <dialog class="admin-dialogo" id="pedido-detalhe" aria-labelledby="detalhe-titulo">
    <div class="admin-dialogo-topo">
      <h2 id="detalhe-titulo">Pedido</h2>
      <button type="button" class="gaveta-fechar" id="detalhe-fechar" aria-label="Fechar">✕</button>
    </div>
    <div id="detalhe-conteudo"></div>
    <form id="form-andamento" class="admin-andamento">
      <div class="campo">
        <label for="andamento">Entrega</label>
        <select id="andamento" name="andamento">
                <option value="">Ainda não separado</option>
${andamentos}
        </select>
      </div>
      <div class="campo campo-largo">
        <label for="nota">Anotação interna <span class="opcional">(o cliente não vê)</span></label>
        <textarea id="nota" name="nota" rows="2" maxlength="1000" placeholder="Ex.: entregar depois das 14h; rastreio da transportadora"></textarea>
      </div>
      <button type="submit" class="botao">Salvar</button>
      <p class="form-status" id="detalhe-status" role="status" aria-live="polite"></p>
    </form>
  </dialog>`;
  return new Response(documento(`Painel | ${MARCA.nome}`, corpo, '  <script src="/assets/js/admin.js" defer></script>'), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

// ------------------------------------------------------------ vitrine sem banco
// Só no modo demonstração e sem o banco D1 ligado: o painel abre com pedidos
// de exemplo (fixos) para mostrar como fica. Nada é gravado.
function pedidosDeExemplo() {
  const hora = 3600 * 1000, agora = Date.now();
  const P = (slug) => PRODUTOS.find((p) => p.slug === slug);
  const item = (slug, q, variacao) => {
    const p = P(slug);
    const v = variacao ? p.variacoes.find((x) => x.id === variacao) : null;
    return { slug, nome: p.nome, variacao: v ? v.nome : null, escolha: p.escolhas ? p.escolhas.valores[0] : null, quantidade: q, preco: v ? v.preco : p.preco };
  };
  const base = [
    ["Mariana Alves", "Cotia/SP", [item("tabua-de-corte-classica", 1, "m")], "pago", "pix", null, 2],
    ["João Pereira", "Carapicuíba/SP", [item("kit-colheres-de-pau", 2), item("trio-descansos-de-panela", 1)], "pago", "credit_card", "enviado", 20],
    ["Patrícia Gomes", "Barueri/SP", [item("prateleira-flutuante", 2, "80")], "pago", "pix", "separando", 6],
    ["Rafael Souza", "Osasco/SP", [item("petisqueira-giratoria", 1)], "aguardando_pagamento", "boleto", null, 1],
    ["Camila Rocha", "São Paulo/SP", [item("nicho-hexagonal", 1, "3")], "pago", "credit_card", "entregue", 50],
    ["Lucas Martins", "Vargem Grande Paulista/SP", [item("bandeja-com-alcas", 1, "55")], "cancelado", "pix", null, 80],
  ];
  return base.map(([nome, cidade, itens, status, metodo, andamento, horas], k) => {
    const subtotal = itens.reduce((t, i) => t + i.preco * i.quantidade, 0);
    const frete = cidade.startsWith("São Paulo") ? null : 30 + k * 6;
    return {
      id: `00000000-0000-4000-8000-00000000000${k + 1}`, numero: 1006 - k, criadoEm: agora - horas * hora, nome,
      email: nome.split(" ")[0].toLowerCase() + "@exemplo.com", telefone: "(11) 90000-0000", cidade,
      endereco: `Rua de Exemplo, ${100 + k * 7} - Centro, ${cidade}`, cep: "06700000", itens,
      subtotal, frete, total: subtotal + (frete || 0), freteACombinar: frete === null, status, metodo, andamento, demo: true,
    };
  });
}

async function vitrineSemBanco(request, url, caminho) {
  if (request.method === "POST") return erro("Vitrine sem banco: crie o banco de dados para salvar alterações.", 409);
  const pedidos = pedidosDeExemplo();
  if (caminho === "/api/admin/resumo") {
    const pagos = pedidos.filter((p) => p.status === "pago");
    return json({ ok: true, paraEnviar: pagos.filter((p) => !p.andamento || p.andamento === "separando").length,
      aguardandoPagamento: pedidos.filter((p) => p.status === "aguardando_pagamento").length,
      pagosNoMes: pagos.length, vendidoNoMes: pagos.reduce((t, p) => t + p.total, 0) });
  }
  if (caminho === "/api/admin/pedidos" || caminho === "/api/admin/pedidos.csv") {
    const f = url.searchParams.get("filtro") || "todos";
    const busca = String(url.searchParams.get("busca") || "").trim().toLowerCase().replace("#", "");
    const regra = {
      todos: () => true,
      pagar: (p) => p.status === "aguardando_pagamento",
      enviar: (p) => p.status === "pago" && (!p.andamento || p.andamento === "separando"),
      enviados: (p) => p.andamento === "enviado",
      concluidos: (p) => ["entregue", "cancelado"].includes(p.andamento) || ["cancelado", "recusado", "reembolsado"].includes(p.status),
    }[f] || (() => true);
    const lista = pedidos.filter(regra).filter((p) => !busca || String(p.numero) === busca || p.nome.toLowerCase().includes(busca));
    return caminho.endsWith(".csv") ? planilha(lista) : json({ ok: true, pedidos: lista });
  }
  const um = caminho.match(/^\/api\/admin\/pedidos\/([a-f0-9-]{36})$/);
  if (um) {
    const p = pedidos.find((x) => x.id === um[1]);
    if (!p) return erro("Pedido não encontrado.", 404);
    return json({
      ok: true,
      pedido: { ...p, atualizadoEm: p.criadoEm, observacao: p.numero === 1005 ? "Deixar na portaria." : null, mpPagamentoId: null, nota: p.andamento === "enviado" ? "Saiu com o motoboy às 14h." : null },
      itens: p.itens,
      eventos: p.status === "pago" ? [{ criado_em: p.criadoEm + 60000, origem: "demo", status: "approved", detalhe: `simulado (${p.metodo})` }] : [],
      andamentos: ANDAMENTOS,
    });
  }
  if (caminho === "/api/admin/produtos") return json({ ok: true, ...(await listarProdutos({})) });
  return erro("Não encontrado.", 404);
}
