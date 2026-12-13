/* ==========================================================
   Painel da loja: /admin (página) e /api/admin/... (dados).
   Quem entra: ver acesso.js (Cloudflare Access). Na demonstração
   pública (PAINEL_VITRINE), qualquer um vê pedidos de exemplo: vitrine.js.

   GET  /api/admin/resumo                 números do topo do painel
   GET  /api/admin/pedidos?filtro=&busca= lista (até 200, mais novos antes)
   GET  /api/admin/pedidos.csv            mesma lista, em planilha
   GET  /api/admin/pedidos/<id>           pedido completo (itens e pagamentos)
   POST /api/admin/pedidos/<id>           { andamento?, nota? }
   Produtos, preços e fotos: ver produtos.js
   ========================================================== */
import { verificarAcesso } from "./acesso.js";
import { CATEGORIAS } from "../loja/catalogo.js";
import { MARCA, POLITICAS } from "../loja/marca.js";
import { esc } from "../loja/util.js";
import * as produtos from "./produtos.js";
import { vitrine } from "./vitrine.js";

export const ANDAMENTOS = {
  separando: "Separando",
  enviado: "Saiu para entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
/** Os mesmos passos, com o nome certo para quem retira na loja. */
export const ANDAMENTOS_RETIRADA = {
  separando: "Separando",
  enviado: "Pronto para retirar",
  entregue: "Retirado",
  cancelado: "Cancelado",
};
const FILTROS = {
  todos: "1 = 1",
  pagar: "status = 'aguardando_pagamento'",
  // pedido com desistência não vai para "para enviar", mesmo pago
  enviar: "status = 'pago' AND (andamento IS NULL OR andamento = 'separando') AND desistencia_em IS NULL",
  enviados: "andamento = 'enviado'",
  desistencias: "desistencia_em IS NOT NULL AND COALESCE(andamento, '') <> 'cancelado' AND status <> 'reembolsado'",
  concluidos: "(andamento IN ('entregue', 'cancelado') OR status IN ('cancelado', 'recusado', 'reembolsado'))",
};
const LIMITE_CORPO = 2_500_000; // bytes: uma foto (já reduzida no navegador) e folga

const json = (dados, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const erro = (mensagem, status = 400) => json({ ok: false, erro: mensagem }, status);

export async function rotasAdmin(request, env, url) {
  const caminho = url.pathname.replace(/\/+$/, "") || "/";
  const demo = env.LOJA_MODO_DEMO === "1";
  // Demonstração pública: sem login, só exemplos. Nunca vale fora do modo demonstração.
  const vitrinePublica = demo && env.PAINEL_VITRINE === "1";
  const acesso = vitrinePublica ? { ok: true, usuario: "" } : await verificarAcesso(request, env);

  if (!acesso.ok) {
    if (caminho.startsWith("/api/")) return erro(acesso.motivo, 403);
    return paginaFechada(acesso.motivo);
  }
  const modoVitrine = vitrinePublica ? "publica" : (!env.DB && demo ? "sem-banco" : null);
  if ((caminho === "/admin") && (request.method === "GET" || request.method === "HEAD")) return paginaPainel(acesso, modoVitrine);
  if (!caminho.startsWith("/api/admin/")) return erro("Não encontrado.", 404);
  if (modoVitrine) return vitrine(request, url, caminho, { planilha, andamentos: ANDAMENTOS, andamentosRetirada: ANDAMENTOS_RETIRADA });
  if (!env.DB) return erro("Banco de pedidos não ligado (DB no wrangler.jsonc).", 503);

  // Alterações: só do próprio site e só em JSON (protege contra envio de outro site)
  let corpo = null;
  if (request.method === "POST") {
    const origem = request.headers.get("Origin");
    if (origem && new URL(origem).host !== url.host) return erro("Envio não permitido.", 403);
    if (!(request.headers.get("Content-Type") || "").includes("application/json")) return erro("Envie em JSON.", 415);
    if (Number(request.headers.get("Content-Length") || 0) > LIMITE_CORPO) return erro("Envio grande demais.", 413);
    try { corpo = await request.json(); } catch { return erro("Não foi possível ler o envio."); }
    if (!corpo || typeof corpo !== "object") return erro("Não foi possível ler o envio.");
  }

  try {
    if (request.method === "GET" || request.method === "HEAD") {
      if (caminho === "/api/admin/resumo") return json(await resumo(env));
      if (caminho === "/api/admin/pedidos") return json({ ok: true, pedidos: await listarPedidos(env, url) });
      if (caminho === "/api/admin/pedidos.csv") return planilha(await listarPedidos(env, url));
      const pedido = caminho.match(/^\/api\/admin\/pedidos\/([a-f0-9-]{36})$/);
      if (pedido) return detalhePedido(env, pedido[1], url);
      if (caminho === "/api/admin/produtos") return json({ ok: true, ...(await produtos.listarProdutos(env)) });
      return erro("Não encontrado.", 404);
    }
    if (request.method !== "POST") return erro("Método não permitido.", 405);

    const pedido = caminho.match(/^\/api\/admin\/pedidos\/([a-f0-9-]{36})$/);
    if (pedido) return atualizarPedido(corpo, env, pedido[1], acesso.usuario);

    const u = acesso.usuario;
    if (caminho === "/api/admin/produtos/novo") {
      const r = await produtos.criarProduto(corpo, env);
      return resposta(env, r, u, "produto novo", r.produto?.slug, corpo.nome);
    }
    const produto = caminho.match(/^\/api\/admin\/produtos\/([a-z0-9-]+)(?:\/(dados|original|excluir|fotos))?$/);
    if (produto) {
      const [, slug, acao] = produto;
      if (!acao) return resposta(env, await produtos.ajustarProduto(corpo, env, slug), u, "produto", slug, JSON.stringify(corpo));
      if (acao === "dados") return resposta(env, await produtos.salvarDados(corpo, env, slug), u, "produto editado", slug, corpo.nome);
      if (acao === "original") return resposta(env, await produtos.voltarAoOriginal(env, slug), u, "produto", slug, "voltou ao original");
      if (acao === "excluir") return resposta(env, await produtos.excluirProduto(env, slug), u, "produto excluído", slug);
      const r = await produtos.enviarFoto(corpo, env, slug);
      return resposta(env, r, u, "foto enviada", slug, r.bytes ? `${Math.round(r.bytes / 1024)} KB` : "");
    }
    const foto = caminho.match(/^\/api\/admin\/fotos\/([a-f0-9-]{36})\/(principal|apagar)$/);
    if (foto) {
      const r = foto[2] === "principal" ? await produtos.fotoPrincipal(env, foto[1]) : await produtos.apagarUmaFoto(env, foto[1]);
      return resposta(env, r, u, foto[2] === "principal" ? "foto principal" : "foto apagada", r.produto?.slug, foto[1]);
    }
  } catch (e) {
    console.error("admin: erro", e.message);
    return erro("Algo deu errado no painel. Tente de novo.", 500);
  }
  return erro("Não encontrado.", 404);
}

/** Resposta das ações de produto: erro, ou registra no histórico e devolve o resultado. */
async function resposta(env, r, usuario, acao, alvo, detalhe) {
  if (r.erro) return erro(r.erro, r.status || 400);
  await registrar(env, usuario, acao, alvo, detalhe);
  const { bytes, ...resto } = r; // eslint-disable-line no-unused-vars
  return json({ ok: true, ...resto });
}

async function registrar(env, usuario, acao, alvo, detalhe) {
  await env.DB.prepare("INSERT INTO registro_admin (criado_em, usuario, acao, alvo, detalhe) VALUES (?, ?, ?, ?, ?)")
    .bind(Date.now(), usuario, acao, alvo || null, detalhe ? String(detalhe).slice(0, 300) : null).run();
}

// ------------------------------------------------------------ resumo
/** Início do mês no horário de Brasília (UTC-3, sem horário de verão). */
function inicioDoMes(agora = Date.now()) {
  const brasilia = new Date(agora - 3 * 3600 * 1000);
  return Date.UTC(brasilia.getUTCFullYear(), brasilia.getUTCMonth(), 1) + 3 * 3600 * 1000;
}

async function resumo(env) {
  const mes = inicioDoMes();
  const [enviar, pagar, vendas, desistencias] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${FILTROS.enviar}`),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${FILTROS.pagar}`),
    env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total_centavos), 0) AS total FROM pedidos WHERE status = 'pago' AND criado_em >= ?").bind(mes),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${FILTROS.desistencias}`),
  ]);
  return {
    ok: true,
    paraEnviar: enviar.results[0].n,
    aguardandoPagamento: pagar.results[0].n,
    pagosNoMes: vendas.results[0].n,
    vendidoNoMes: vendas.results[0].total / 100,
    desistencias: desistencias.results[0].n,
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
      status, metodo, andamento, demo, entrega_modo, desistencia_em FROM pedidos WHERE ${onde} ORDER BY numero DESC LIMIT 200`).bind(...valores).all();
  return results.map((p) => {
    const retirada = p.entrega_modo === "retirada";
    return {
      id: p.id,
      numero: p.numero,
      criadoEm: p.criado_em,
      nome: p.nome,
      email: p.email,
      telefone: p.telefone,
      cidade: retirada ? "retira na loja" : (p.endereco.split(" - ").pop() || "").split(",").pop().trim(),
      endereco: p.endereco,
      total: p.total_centavos / 100,
      freteACombinar: p.frete_centavos === null,
      status: p.status,
      metodo: p.metodo,
      andamento: p.andamento,
      entregaModo: retirada ? "retirada" : "entrega",
      desistenciaEm: p.desistencia_em || null,
      demo: Boolean(p.demo),
    };
  });
}

async function detalhePedido(env, id, url) {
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
      status: p.status, metodo: p.metodo, mpPagamentoId: p.mp_pagamento_id, andamento: p.andamento, andamentoEm: p.andamento_em || null,
      nota: p.nota_interna, demo: Boolean(p.demo),
      entregaModo: p.entrega_modo === "retirada" ? "retirada" : "entrega", entregaDetalhe: p.entrega_detalhe || null,
      desistenciaEm: p.desistencia_em || null, desistenciaMotivo: p.desistencia_motivo || null,
      // Link da página do pedido, para mandar ao cliente (é por ela que ele acompanha e pode desistir)
      link: `${url.origin}/loja/pedido/${p.id}`,
    },
    itens: itens.results.map((i) => ({ ...i, preco: i.preco_centavos / 100 })),
    eventos: eventos.results,
    andamentos: p.entrega_modo === "retirada" ? ANDAMENTOS_RETIRADA : ANDAMENTOS,
  });
}

async function atualizarPedido(dados, env, id, usuario) {
  const p = await env.DB.prepare("SELECT id, numero, status, andamento FROM pedidos WHERE id = ?").bind(id).first();
  if (!p) return erro("Pedido não encontrado.", 404);

  const sets = [], valores = [];
  const agora = Date.now();
  if (dados.andamento !== undefined) {
    const novo = dados.andamento === "" || dados.andamento === null ? null : String(dados.andamento);
    if (novo !== null && !ANDAMENTOS[novo]) return erro("Andamento inválido.");
    if (novo && novo !== "cancelado" && p.status !== "pago") return erro("Só dá para separar ou enviar depois do pagamento confirmado.");
    sets.push("andamento = ?"); valores.push(novo);
    // A data do andamento conta o prazo de desistência depois da entrega
    if (novo !== p.andamento) { sets.push("andamento_em = ?"); valores.push(novo ? agora : null); }
  }
  if (dados.nota !== undefined) {
    sets.push("nota_interna = ?"); valores.push(String(dados.nota || "").replace(/\r\n?/g, "\n").trim().slice(0, 1000) || null);
  }
  if (!sets.length) return erro("Nada para mudar.");
  sets.push("atualizado_em = ?"); valores.push(agora);
  await env.DB.prepare(`UPDATE pedidos SET ${sets.join(", ")} WHERE id = ?`).bind(...valores, id).run();
  await registrar(env, usuario, "pedido", `#${p.numero}`, JSON.stringify({ andamento: dados.andamento, nota: dados.nota !== undefined }));
  return json({ ok: true });
}

function planilha(pedidos) {
  const STATUS = { aguardando_pagamento: "Aguardando pagamento", pago: "Pago", recusado: "Recusado", cancelado: "Cancelado", reembolsado: "Reembolsado" };
  const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const data = (ms) => new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
  const linhas = [["Número", "Data", "Cliente", "E-mail", "Telefone", "Endereço", "Total (R$)", "Pagamento", "Meio", "Como recebe", "Andamento", "Desistência", "Teste"].map(cel).join(";")];
  for (const p of pedidos) {
    const nomes = p.entregaModo === "retirada" ? ANDAMENTOS_RETIRADA : ANDAMENTOS;
    linhas.push([p.numero, data(p.criadoEm), p.nome, p.email, p.telefone, p.endereco, p.total.toFixed(2).replace(".", ","), STATUS[p.status] || p.status,
      p.metodo, p.entregaModo === "retirada" ? "Retirada" : "Entrega", nomes[p.andamento] || "", p.desistenciaEm ? data(p.desistenciaEm) : "", p.demo ? "sim" : ""].map(cel).join(";"));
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

// ------------------------------------------------------------ páginas
function documento(titulo, corpo, scripts = "", atributosBody = "") {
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
<body class="pagina-admin"${atributosBody}>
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

const FAIXAS = {
  publica: `  <div class="faixa-demo" role="note"><strong>Painel de demonstração:</strong> pedidos e clientes de exemplo, e nada do que você mudar é salvo. Na loja de verdade, só quem a loja autorizar entra, com login.</div>\n`,
  "sem-banco": `  <div class="faixa-demo" role="note"><strong>Vitrine sem banco:</strong> pedidos de exemplo; as alterações ficam ligadas quando o banco de dados for criado.</div>\n`,
};

function paginaPainel(acesso, modoVitrine = null) {
  const filtros = [["enviar", "Para enviar"], ["pagar", "Aguardando pagamento"], ["enviados", "Saíram ou prontos"], ["desistencias", "Desistências"], ["concluidos", "Concluídos"], ["todos", "Todos"]]
    .map(([id, nome], i) => `          <button type="button" data-filtro="${id}" aria-pressed="${i === 0}">${nome}</button>`).join("\n");
  const andamentos = Object.entries(ANDAMENTOS).map(([id, nome]) => `                <option value="${id}">${nome}</option>`).join("\n");
  const categorias = CATEGORIAS.map((c) => `            <option value="${c.slug}">${esc(c.nome)}</option>`).join("\n");
  const corpo = `${TOPO(acesso.usuario)}
${modoVitrine ? FAIXAS[modoVitrine] : ""}${acesso.semLogin ? `  <div class="faixa-alerta" role="note"><strong>Painel sem login.</strong> Só para experimentar a demonstração: no ar, proteja /admin com o Cloudflare Access.</div>\n` : ""}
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
      <p class="admin-alerta" id="alerta-desistencias" hidden>
        <span id="alerta-desistencias-texto"></span>
        <button type="button" class="botao botao-pequeno" data-ir-filtro="desistencias">Ver desistências</button>
      </p>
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
      <div class="admin-produtos-topo">
        <p class="admin-ajuda">Desligue o que acabou, troque preços, edite textos e fotos ou inclua produtos. A loja muda na hora. "Voltar ao original" desfaz os ajustes de um item do catálogo.</p>
        <button type="button" class="botao" id="novo-produto">Novo produto</button>
      </div>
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
  </dialog>

  <dialog class="admin-dialogo admin-editor" id="produto-editor" aria-labelledby="editor-titulo">
    <div class="admin-dialogo-topo">
      <h2 id="editor-titulo">Produto</h2>
      <button type="button" class="gaveta-fechar" id="editor-fechar" aria-label="Fechar">✕</button>
    </div>
    <form id="form-produto" class="form-produto" novalidate>
      <div class="campo campo-largo">
        <label for="pr-nome">Nome</label>
        <input id="pr-nome" name="nome" type="text" required minlength="3" maxlength="80" />
      </div>
      <div class="campo">
        <label for="pr-categoria">Categoria</label>
        <select id="pr-categoria" name="categoria">
${categorias}
        </select>
      </div>
      <fieldset class="campo pr-tipo">
        <legend>Como vende</legend>
        <label><input type="radio" name="tipo" value="venda" checked /> Pelo site, com preço</label>
        <label><input type="radio" name="tipo" value="orcamento" /> Sob medida, por orçamento</label>
      </fieldset>
      <div class="campo campo-largo">
        <label for="pr-resumo">Resumo <span class="opcional">(uma ou duas frases)</span></label>
        <textarea id="pr-resumo" name="resumo" rows="2" required maxlength="300"></textarea>
      </div>
      <div class="campo campo-largo">
        <label for="pr-itens">Detalhes <span class="opcional">(um por linha, até 8)</span></label>
        <textarea id="pr-itens" name="itens" rows="3" maxlength="1200"></textarea>
      </div>
      <div class="campo">
        <label for="pr-nota">Observação <span class="opcional">(opcional)</span></label>
        <input id="pr-nota" name="nota" type="text" maxlength="200" />
      </div>
      <div class="campo">
        <label for="pr-sku">Código <span class="opcional">(opcional)</span></label>
        <input id="pr-sku" name="sku" type="text" maxlength="20" />
      </div>
      <div class="pr-venda campo-largo" id="pr-venda">
        <div class="campo" id="pr-preco-campo">
          <label for="pr-preco">Preço (R$)</label>
          <input id="pr-preco" name="preco" type="text" inputmode="decimal" autocomplete="off" aria-describedby="pr-preco-ajuda" />
          <small id="pr-preco-ajuda">Vazio: aparece "preço em breve" e o item não vai para o carrinho.</small>
        </div>
        <fieldset class="pr-grupo">
          <legend>Opções com preço próprio <span class="opcional">(tamanho, modelo...)</span></legend>
          <div class="campo">
            <label for="pr-rotulo">Nome do campo</label>
            <input id="pr-rotulo" name="rotuloVariacao" type="text" maxlength="30" placeholder="Ex.: Tamanho" />
          </div>
          <ul class="pr-variacoes" id="pr-variacoes"></ul>
          <button type="button" class="botao botao-secundario botao-pequeno" id="pr-mais-opcao">Adicionar opção</button>
        </fieldset>
        <fieldset class="pr-grupo">
          <legend>Escolhas sem diferença de preço <span class="opcional">(cor, acabamento...)</span></legend>
          <div class="campo">
            <label for="pr-escolha-nome">Nome do campo</label>
            <input id="pr-escolha-nome" type="text" maxlength="30" placeholder="Ex.: Acabamento" />
          </div>
          <div class="campo">
            <label for="pr-escolha-valores">Valores <span class="opcional">(um por linha)</span></label>
            <textarea id="pr-escolha-valores" rows="3" maxlength="600"></textarea>
          </div>
        </fieldset>
      </div>
      <div class="form-produto-acoes campo-largo">
        <button type="submit" class="botao">Salvar produto</button>
        <p class="form-status" id="editor-status" role="status" aria-live="polite"></p>
      </div>
    </form>
    <section class="pr-fotos" id="pr-fotos" aria-labelledby="pr-fotos-titulo">
      <h3 id="pr-fotos-titulo">Fotos</h3>
      <p class="admin-ajuda" id="pr-fotos-ajuda"></p>
      <ul class="pr-fotos-lista" id="pr-fotos-lista"></ul>
      <form id="form-foto" class="form-foto">
        <div class="campo">
          <label for="pr-foto-arquivo">Arquivo <span class="opcional">(JPG, PNG ou WebP)</span></label>
          <input id="pr-foto-arquivo" type="file" accept="image/jpeg,image/png,image/webp" />
        </div>
        <div class="campo">
          <label for="pr-foto-alt">Descrição da foto <span class="opcional">(para quem usa leitor de tela)</span></label>
          <input id="pr-foto-alt" type="text" maxlength="120" placeholder="Ex.: tábua vista de cima" />
        </div>
        <button type="submit" class="botao botao-secundario">Enviar foto</button>
        <p class="form-status" id="foto-status" role="status" aria-live="polite"></p>
      </form>
    </section>
  </dialog>`;
  const corpoHtml = documento(`Painel | ${MARCA.nome}`, corpo, '  <script src="/assets/js/admin.js" defer></script>',
    `${modoVitrine ? ` data-vitrine="${modoVitrine}"` : ""} data-dias-resposta="${POLITICAS.diasResposta}" data-dias-desistencia="${POLITICAS.diasDesistencia}"`);
  return new Response(corpoHtml, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
