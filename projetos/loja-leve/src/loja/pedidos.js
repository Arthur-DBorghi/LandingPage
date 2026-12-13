/* ==========================================================
   Pedidos da loja (banco D1, ligação DB):
   POST /api/loja/pedido          cria o pedido (total recalculado aqui)
   GET  /api/loja/pedido/<id>     status do pedido (sem dados pessoais)
   POST /api/loja/pagamento       cria o pagamento no Mercado Pago
   POST /api/loja/pedido/<id>/desistencia  o cliente desiste da compra (art. 5º do Decreto 7.962/2013)
   POST /api/loja/demo/aprovar    só na prévia: simula o pagamento aprovado
   POST /api/loja/webhook         aviso do Mercado Pago (confere na API)
   GET  /api/loja/config          o que o navegador precisa saber
   GET  /api/loja/frete?cep=&subtotal=  valor do frete (regras em frete.js)
   ========================================================== */
import { catalogoAtual, produtoPorSlug, precoDoItem } from "./catalogo.js";
import { MARCA, EMAIL, POLITICAS } from "./marca.js";
import { criarPagamento, consultarPagamento, assinaturaValida, statusDoPedido, instrucoesDe, meioDa } from "./mercadopago.js";
import { reais, esc, dataHora } from "./util.js";
import { calcularFrete, freteRetirada, RETIRADA } from "./frete.js";

// Modo demonstração: pedidos de visitantes são apagados depois destes dias
export const DIAS_DEMO = 7;
const DIA = 24 * 3600 * 1000;

const json = (dados, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store" } });
const erro = (mensagem, status = 400) => json({ ok: false, erro: mensagem }, status);

export function config(env) {
  return {
    demo: env.LOJA_MODO_DEMO === "1",
    mpPublicKey: env.MP_PUBLIC_KEY || "",
    pagamentoReal: Boolean(env.MP_ACCESS_TOKEN && env.MP_PUBLIC_KEY),
    banco: Boolean(env.DB),
    retirada: RETIRADA.ativo ? { local: RETIRADA.local, endereco: RETIRADA.endereco, horario: RETIRADA.horario, prazo: RETIRADA.prazo } : null,
  };
}

export async function rotasPedidos(request, env, url) {
  const caminho = url.pathname;
  if (caminho === "/api/loja/config" && request.method === "GET") return json(config(env));
  if (caminho === "/api/loja/frete" && request.method === "GET") {
    // subtotal: só para mostrar o "frete grátis acima de"; no pedido, o servidor usa o dele
    const sub = Number(url.searchParams.get("subtotal"));
    const f = await calcularFrete(url.searchParams.get("cep"), { subtotal: Number.isFinite(sub) && sub > 0 ? Math.round(sub * 100) : null });
    return json(f.ok ? { ...f, valor: f.centavos === null ? null : f.centavos / 100 } : f, f.ok ? 200 : 400);
  }
  if (caminho === "/api/loja/webhook" && request.method === "POST") return webhook(request, env, url);

  if (!env.DB) return erro("A loja ainda está sendo configurada (banco de pedidos). Tente mais tarde ou peça um orçamento.", 503);

  if (caminho === "/api/loja/pedido" && request.method === "POST") return criarPedido(request, env, url);
  const consulta = caminho.match(/^\/api\/loja\/pedido\/([a-f0-9-]{36})$/);
  if (consulta && request.method === "GET") return statusPedido(env, consulta[1], url);
  const desistir = caminho.match(/^\/api\/loja\/pedido\/([a-f0-9-]{36})\/desistencia$/);
  if (desistir && request.method === "POST") return pedirDesistencia(request, env, url, desistir[1]);
  if (caminho === "/api/loja/pagamento" && request.method === "POST") return pagar(request, env, url);
  if (caminho === "/api/loja/demo/aprovar" && request.method === "POST") return demoAprovar(request, env);
  return null;
}

function mesmaOrigem(request, url) {
  const origem = request.headers.get("Origin");
  return !origem || new URL(origem).host === url.host;
}

async function lerJson(request) {
  try { return await request.json(); } catch { return null; }
}

const texto = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// ------------------------------------------------------------ criar pedido
async function criarPedido(request, env, url) {
  if (!mesmaOrigem(request, url)) return erro("Envio não permitido.", 403);
  const dados = await lerJson(request);
  if (!dados) return erro("Não foi possível ler o pedido.");

  // Como receber: entrega no endereço (padrão) ou retirada na loja
  const retirada = dados.entrega === "retirada";
  if (retirada && !RETIRADA.ativo) return erro("A retirada na loja não está disponível. Escolha a entrega.");

  const comprador = {
    nome: texto(dados.nome, 100),
    email: texto(dados.email, 150),
    telefone: texto(dados.telefone, 30),
    cep: retirada ? "" : texto(dados.cep, 9).replace(/\D/g, ""),
    endereco: retirada ? `Retirada: ${RETIRADA.local}` : montarEndereco(dados),
    observacao: texto(dados.observacao, 500),
  };
  if (comprador.nome.length < 3) return erro("Informe o seu nome completo.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(comprador.email)) return erro("Informe um e-mail válido.");
  if (!retirada) {
    if (!/^\d{8}$/.test(comprador.cep)) return erro("Informe um CEP com 8 números.");
    if (dados.rua !== undefined && (!texto(dados.rua, 150) || !texto(dados.numero, 10) || !texto(dados.bairro, 80) || !texto(dados.cidade, 80))) {
      return erro("Informe rua, número, bairro e cidade para a entrega.");
    }
    if (comprador.endereco.length < 8) return erro("Informe o endereço completo para a entrega.");
  }

  // Itens: só produto, opção e quantidade vêm do navegador; preço e nome vêm do catálogo.
  // Até 40 linhas: o pedido inteiro cabe em um lote de comandos do D1.
  const lista = await catalogoAtual(env);
  const itens = [];
  for (const bruto of Array.isArray(dados.itens) ? dados.itens.slice(0, 40) : []) {
    const p = produtoPorSlug(String(bruto?.s || ""), lista);
    const quantidade = Math.trunc(Number(bruto?.q));
    if (!p || !(quantidade >= 1 && quantidade <= 99)) return erro("Há um item inválido no carrinho. Atualize a página.");
    const preco = precoDoItem(p, bruto.v ?? null);
    if (preco === null) return erro(p.ativo === false ? `O item "${p.nome}" saiu da loja. Atualize o carrinho.` : `O item "${p.nome}" não está à venda pelo site.`);
    const variacao = p.variacoes ? p.variacoes.find((v) => v.id === bruto.v)?.nome : null;
    let escolha = null;
    if (p.escolhas) {
      escolha = p.escolhas.valores.includes(bruto.e) ? bruto.e : null;
      if (!escolha) return erro(`Escolha ${p.escolhas.nome.toLowerCase()} de "${p.nome}".`);
    }
    itens.push({ slug: p.slug, nome: p.nome, variacao, escolha, quantidade, preco_centavos: Math.round(preco * 100) });
  }
  if (!itens.length) return erro("O carrinho está vazio.");

  const subtotal = itens.reduce((t, i) => t + i.preco_centavos * i.quantidade, 0);
  // O frete também é recalculado aqui: o valor mostrado no navegador não vale
  const frete = retirada ? freteRetirada() : await calcularFrete(comprador.cep, { subtotal });
  if (!frete.ok) return erro(frete.erro);
  const freteCentavos = frete.centavos; // null = a combinar
  const total = subtotal + (freteCentavos || 0);
  const agora = Date.now();
  const id = crypto.randomUUID();
  const demo = env.LOJA_MODO_DEMO === "1" ? 1 : 0;
  const detalheEntrega = frete.gratis ? `${frete.detalhe}, frete grátis` : frete.detalhe;

  const comandos = [
    env.DB.prepare(`INSERT INTO pedidos (id, numero, criado_em, atualizado_em, status, nome, email, telefone, cep, endereco, observacao,
      subtotal_centavos, frete_centavos, total_centavos, demo, entrega_modo, entrega_detalhe)
      VALUES (?, (SELECT COALESCE(MAX(numero), 1000) + 1 FROM pedidos), ?, ?, 'aguardando_pagamento', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING numero`)
      // O número é calculado dentro do próprio INSERT: o D1 executa um comando por vez, então dois pedidos
      // simultâneos nunca pegam o mesmo número (antes, ler e gravar em passos separados gerava colisão).
      .bind(id, agora, agora, comprador.nome, comprador.email, comprador.telefone || null, comprador.cep, comprador.endereco,
        comprador.observacao || null, subtotal, freteCentavos, total, demo, retirada ? "retirada" : "entrega", detalheEntrega || null),
    ...itens.map((i) => env.DB.prepare(`INSERT INTO itens_pedido (pedido_id, slug, nome, variacao, escolha, quantidade, preco_centavos)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(id, i.slug, i.nome, i.variacao, i.escolha, i.quantidade, i.preco_centavos)),
  ];
  const resultados = await env.DB.batch(comandos);
  const numero = resultados[0].results[0].numero;
  console.log(`loja: pedido #${numero} criado (${itens.length} itens, ${reais(total / 100)}, ${retirada ? "retirada" : `frete ${freteCentavos === null ? "a combinar" : reais(freteCentavos / 100)}`}${demo ? ", demo" : ""})`);
  if (demo) await apagarDemoAntigos(env, agora);
  return json({ ok: true, id, numero, subtotal: subtotal / 100, frete: freteCentavos === null ? null : freteCentavos / 100, total: total / 100,
    entrega: retirada ? "retirada" : "entrega" });
}

/** Demonstração: apaga os pedidos de visitantes com mais de DIAS_DEMO dias (nome e endereço não ficam guardados). */
export async function apagarDemoAntigos(env, agora = Date.now()) {
  const limite = agora - DIAS_DEMO * DIA;
  const antigos = "SELECT id FROM pedidos WHERE demo = 1 AND criado_em < ?";
  try {
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM itens_pedido WHERE pedido_id IN (${antigos})`).bind(limite),
      env.DB.prepare(`DELETE FROM eventos_pagamento WHERE pedido_id IN (${antigos})`).bind(limite),
      env.DB.prepare("DELETE FROM pedidos WHERE demo = 1 AND criado_em < ?").bind(limite),
    ]);
  } catch (e) {
    console.warn("loja: não foi possível apagar pedidos de demonstração antigos", e.message);
  }
}

// ------------------------------------------------------------ status
async function lerPedido(env, id) {
  return env.DB.prepare("SELECT * FROM pedidos WHERE id = ?").bind(id).first();
}

async function statusPedido(env, id, url) {
  const p = await lerPedido(env, id);
  if (!p) return erro("Pedido não encontrado.", 404);
  // Pix/boleto: a página do pedido pede uma vez (?instrucoes=1) o QR Code ou o link do boleto
  let instrucoes = null;
  if (url?.searchParams.get("instrucoes") === "1" && p.mp_pagamento_id && p.status === "aguardando_pagamento" && env.MP_ACCESS_TOKEN) {
    try { instrucoes = instrucoesDe(await consultarPagamento(env, p.mp_pagamento_id)); } catch (e) { console.warn("loja: instruções indisponíveis", e.message); }
  }
  const itens = await env.DB.prepare("SELECT nome, variacao, escolha, quantidade, preco_centavos FROM itens_pedido WHERE pedido_id = ?").bind(id).all();
  const retirada = p.entrega_modo === "retirada";
  return json({
    ok: true,
    numero: p.numero,
    criadoEm: p.criado_em,
    status: p.status,
    subtotal: p.subtotal_centavos / 100,
    frete: p.frete_centavos === null ? null : p.frete_centavos / 100,
    total: p.total_centavos / 100,
    metodo: p.metodo,
    mpPagamentoId: p.mp_pagamento_id,
    instrucoes,
    demo: Boolean(p.demo),
    // Sem endereço nem contato: quem tem o link vê só o necessário para acompanhar
    entrega: retirada
      ? { modo: "retirada", local: RETIRADA.local, endereco: RETIRADA.endereco, horario: RETIRADA.horario, prazo: RETIRADA.prazo }
      : { modo: "entrega", detalhe: p.entrega_detalhe || null },
    andamento: p.andamento || null,
    desistenciaEm: p.desistencia_em || null,
    podeDesistir: podeDesistir(p),
    itens: itens.results.map((i) => ({ nome: i.nome, opcao: [i.variacao, i.escolha].filter(Boolean).join(" · "), quantidade: i.quantidade, preco: i.preco_centavos / 100 })),
  });
}

async function registrarEvento(env, pedidoId, origem, status, detalhe) {
  await env.DB.prepare("INSERT INTO eventos_pagamento (pedido_id, criado_em, origem, status, detalhe) VALUES (?, ?, ?, ?, ?)")
    .bind(pedidoId, Date.now(), origem, status, detalhe ? String(detalhe).slice(0, 200) : null).run();
}

// ------------------------------------------------------------ desistência
/** O cliente pode pedir a desistência: pedido pago, ainda não cancelado nem devolvido. */
export function podeDesistir(p) {
  return p.status === "pago" && p.andamento !== "cancelado" && !p.desistencia_em;
}

/** Dias desde a entrega (null se o pedido não foi marcado como entregue). */
function diasDesdeEntrega(p, agora = Date.now()) {
  return p.andamento === "entregue" && p.andamento_em ? Math.floor((agora - p.andamento_em) / DIA) : null;
}

/**
 * Pedido de desistência feito na página do pedido (a "mesma ferramenta usada na compra").
 * Confere o e-mail da compra, grava a data e avisa a loja. A resposta já serve de
 * confirmação imediata para o cliente (protocolo e data).
 */
async function pedirDesistencia(request, env, url, id) {
  if (!mesmaOrigem(request, url)) return erro("Envio não permitido.", 403);
  const dados = await lerJson(request);
  if (!dados) return erro("Não foi possível ler o pedido de desistência.");
  const p = await lerPedido(env, id);
  if (!p) return erro("Pedido não encontrado.", 404);
  if (texto(dados.email, 150).toLowerCase() !== String(p.email).toLowerCase()) {
    return erro("O e-mail não confere com o da compra. Use o mesmo e-mail que você informou no pedido.");
  }
  if (p.desistencia_em) return json({ ok: true, jaPedido: true, desistenciaEm: p.desistencia_em, protocolo: protocolo(p) });
  if (p.status === "aguardando_pagamento") return erro("Este pedido ainda não foi pago: se não quiser mais, é só não pagar. O Pix e o boleto vencem sozinhos.");
  if (!podeDesistir(p)) return erro("Este pedido já foi cancelado ou devolvido.");

  const agora = Date.now();
  const motivo = texto(dados.motivo, 500) || null;
  await env.DB.prepare("UPDATE pedidos SET desistencia_em = ?, desistencia_motivo = ?, atualizado_em = ? WHERE id = ? AND desistencia_em IS NULL")
    .bind(agora, motivo, agora, id).run();
  console.log(`loja: desistência pedida no pedido #${p.numero}${p.demo ? " (demo)" : ""}`);
  await avisarDesistencia(env, { ...p, desistencia_em: agora, desistencia_motivo: motivo });
  return json({ ok: true, desistenciaEm: agora, protocolo: protocolo(p) });
}

const protocolo = (p) => `D-${p.numero}`;

/** Muda o status; na primeira vez que vira "pago", avisa a loja por e-mail. */
async function atualizarStatus(env, pedido, novoStatus, extras = {}) {
  const agora = Date.now();
  const virouPago = novoStatus === "pago" && pedido.status !== "pago";
  await env.DB.prepare(`UPDATE pedidos SET status = ?, atualizado_em = ?, metodo = COALESCE(?, metodo),
      mp_pagamento_id = COALESCE(?, mp_pagamento_id) WHERE id = ?`)
    .bind(novoStatus, agora, extras.metodo || null, extras.mpPagamentoId ? String(extras.mpPagamentoId) : null, pedido.id).run();
  if (virouPago) await avisarPedidoPago(env, { ...pedido, status: novoStatus, metodo: extras.metodo || pedido.metodo });
}

/** Junta os campos do endereço numa linha só (o pedido guarda o endereço como texto).
    Aceita também o campo único "endereco", usado por versões antigas do checkout. */
function montarEndereco(d) {
  if (d.rua === undefined) return texto(d.endereco, 300);
  const rua = texto(d.rua, 150), numero = texto(d.numero, 10), compl = texto(d.complemento, 60);
  const bairro = texto(d.bairro, 80), cidade = texto(d.cidade, 80), uf = texto(d.uf, 2).toUpperCase();
  return `${rua}, ${numero}${compl ? ` (${compl})` : ""} - ${bairro}, ${cidade}${uf ? "/" + uf : ""}`.slice(0, 300);
}

// ------------------------------------------------------------ pagamento (Mercado Pago)
async function pagar(request, env, url) {
  if (!mesmaOrigem(request, url)) return erro("Envio não permitido.", 403);
  if (!env.MP_ACCESS_TOKEN) return erro("O pagamento pelo site ainda não está ligado.", 503);
  const dados = await lerJson(request);
  const pedido = dados && /^[a-f0-9-]{36}$/.test(dados.pedido || "") ? await lerPedido(env, dados.pedido) : null;
  if (!pedido) return erro("Pedido não encontrado.", 404);
  if (pedido.status === "pago") return json({ ok: true, status: "pago" });
  if (!dados.formData || typeof dados.formData !== "object" || !dados.formData.payment_method_id) return erro("Dados de pagamento incompletos.");

  let order;
  try {
    order = await criarPagamento(env, { pedido, formData: dados.formData, tipoMeio: dados.tipoMeio });
  } catch (e) {
    console.error("loja: falha ao criar a order", e.message);
    return erro("Não foi possível processar o pagamento. Confira os dados ou tente outro meio.", 502);
  }
  const novo = statusDoPedido(order);
  await registrarEvento(env, pedido.id, "checkout", order.status, order.status_detail);
  await atualizarStatus(env, pedido, novo, { metodo: meioDa(order), mpPagamentoId: order.id });
  console.log(`loja: pedido #${pedido.numero} order ${order.id} ${order.status}/${order.status_detail}`);
  if (novo === "recusado") return json({ ok: false, erro: "Pagamento recusado. Confira os dados do cartão ou tente outro meio.", status: novo }, 402);
  return json({ ok: true, status: novo, statusMP: order.status, detalhe: order.status_detail, instrucoes: instrucoesDe(order) });
}

async function webhook(request, env, url) {
  // O Mercado Pago manda o id da order no corpo (data.id) e/ou na URL (data.id=...)
  const corpo = await lerJson(request) || {};
  const tipo = corpo.type || url.searchParams.get("type") || url.searchParams.get("topic");
  const dataId = corpo.data?.id || url.searchParams.get("data.id") || url.searchParams.get("id");
  if (tipo !== "order" || !dataId) return new Response(null, { status: 200 }); // outros avisos: ignora
  if (!(await assinaturaValida(env, request, dataId))) {
    console.warn("loja: aviso do Mercado Pago com assinatura inválida, ignorado");
    return new Response(null, { status: 401 });
  }
  if (!env.DB || !env.MP_ACCESS_TOKEN) return new Response(null, { status: 503 });

  // Nunca confia no aviso: consulta a order direto na API
  let order;
  try { order = await consultarPagamento(env, dataId); } catch (e) {
    console.error("loja: falha ao consultar a order do aviso", e.message);
    return new Response(null, { status: 502 }); // o Mercado Pago tenta de novo
  }
  const pedido = order.external_reference ? await lerPedido(env, order.external_reference) : null;
  if (!pedido) { console.warn(`loja: aviso da order ${dataId} sem pedido`); return new Response(null, { status: 200 }); }
  if (Math.round(Number(order.total_amount) * 100) !== pedido.total_centavos) {
    console.error(`loja: valor da order ${dataId} diferente do pedido #${pedido.numero}`);
    await registrarEvento(env, pedido.id, "webhook", order.status, "valor diferente do pedido");
    return new Response(null, { status: 200 });
  }
  await registrarEvento(env, pedido.id, "webhook", order.status, order.status_detail);
  await atualizarStatus(env, pedido, statusDoPedido(order), { metodo: meioDa(order), mpPagamentoId: order.id });
  console.log(`loja: aviso da order ${dataId}: pedido #${pedido.numero} → ${order.status}/${order.status_detail}`);
  return new Response(null, { status: 200 });
}

// ------------------------------------------------------------ demonstração (só na prévia)
async function demoAprovar(request, env) {
  if (env.LOJA_MODO_DEMO !== "1") return erro("Disponível só no protótipo.", 404);
  const dados = await lerJson(request);
  const pedido = dados && /^[a-f0-9-]{36}$/.test(dados.pedido || "") ? await lerPedido(env, dados.pedido) : null;
  if (!pedido || !pedido.demo) return erro("Pedido de demonstração não encontrado.", 404);
  const metodo = ["pix", "credit_card", "boleto"].includes(dados.metodo) ? dados.metodo : "pix";
  await registrarEvento(env, pedido.id, "demo", "approved", `simulado (${metodo})`);
  await atualizarStatus(env, pedido, "pago", { metodo });
  return json({ ok: true, status: "pago" });
}

// ------------------------------------------------------------ e-mail para a loja
async function avisarPedidoPago(env, pedido) {
  const itens = (await env.DB.prepare("SELECT * FROM itens_pedido WHERE pedido_id = ?").bind(pedido.id).all()).results;
  const teste = pedido.demo ? "[TESTE] " : "";
  const linhas = itens.map((i) => `${i.quantidade}× ${i.nome}${[i.variacao, i.escolha].filter(Boolean).length ? ` (${[i.variacao, i.escolha].filter(Boolean).join(", ")})` : ""} · ${reais(i.preco_centavos * i.quantidade / 100)}`);
  const texto = [
    `${teste}Pedido #${pedido.numero} pago pelo site da ${MARCA.nome}.`, "",
    ...linhas, "",
    `Subtotal: ${reais(pedido.subtotal_centavos / 100)}`,
    pedido.entrega_modo === "retirada"
      ? `Retirada na loja (${RETIRADA.local})`
      : `Frete: ${pedido.frete_centavos === null ? "a combinar com o cliente" : reais(pedido.frete_centavos / 100) + (pedido.entrega_detalhe ? ` (${pedido.entrega_detalhe})` : "")}`,
    `Total pago: ${reais(pedido.total_centavos / 100)}`,
    `Pagamento: ${pedido.metodo || "-"}`, "",
    `Cliente: ${pedido.nome}`, `E-mail: ${pedido.email}`, `Telefone: ${pedido.telefone || "não informado"}`,
    pedido.entrega_modo === "retirada" ? "O cliente vai retirar na loja." : `Entrega: ${pedido.endereco} · CEP ${pedido.cep}`,
    pedido.observacao ? `Observação: ${pedido.observacao}` : "",
    "", "Para falar com o cliente, é só responder este e-mail.",
  ].filter((l) => l !== null).join("\n");

  // Pedidos de demonstração não vão para a caixa da loja, a não ser que LOJA_EMAIL_TESTE = "1"
  if (pedido.demo && env.LOJA_EMAIL_TESTE !== "1") {
    console.log(`loja: e-mail do pedido de demonstração #${pedido.numero} não enviado (só registro)\n${texto}`);
    return;
  }
  if (!env.EMAIL || !EMAIL.destino) { console.warn(`loja: e-mail não configurado; pedido #${pedido.numero} só registrado (ver no /admin)`); return; }
  try {
    await env.EMAIL.send({
      from: { ...EMAIL.remetente, name: `Loja ${MARCA.nome}` },
      to: EMAIL.destino,
      replyTo: { email: pedido.email, name: pedido.nome },
      subject: `${teste}Pedido #${pedido.numero} pago · ${reais(pedido.total_centavos / 100)} · ${pedido.nome}`,
      text: texto,
      html: `<pre style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(texto)}</pre>`,
    });
    console.log(`loja: e-mail do pedido #${pedido.numero} enviado`);
  } catch (e) {
    console.error("loja: falha ao enviar e-mail do pedido", e && e.message);
  }
}

// ------------------------------------------------------------ e-mail de desistência para a loja
async function avisarDesistencia(env, p) {
  const entrega = diasDesdeEntrega(p, p.desistencia_em);
  const texto = [
    `${p.demo ? "[TESTE] " : ""}O cliente do pedido #${p.numero} pediu para desistir da compra pelo site da ${MARCA.nome}.`, "",
    `Pedido em: ${dataHora(p.desistencia_em)} (protocolo ${protocolo(p)})`,
    entrega === null ? "O pedido ainda não estava marcado como entregue no painel." : `O pedido foi marcado como entregue há ${entrega} dia(s).`,
    p.desistencia_motivo ? `Motivo: ${p.desistencia_motivo}` : "Motivo: não informado (o cliente não precisa explicar).", "",
    `Cliente: ${p.nome} · ${p.email} · ${p.telefone || "sem telefone"}`,
    `Total pago: ${reais(p.total_centavos / 100)}`, "",
    "O que fazer:",
    `1. Responda o cliente em até ${POLITICAS.diasResposta} dias (é só responder este e-mail).`,
    "2. Devolva o valor total, frete incluído, pelo Mercado Pago (a venda, depois \"Devolver dinheiro\").",
    "3. Combine a coleta do produto, por conta da loja.",
    "4. No painel, marque a entrega do pedido como \"Cancelado\".",
  ].join("\n");

  if (p.demo && env.LOJA_EMAIL_TESTE !== "1") {
    console.log(`loja: e-mail de desistência do pedido de demonstração #${p.numero} não enviado (só registro)\n${texto}`);
    return;
  }
  if (!env.EMAIL || !EMAIL.destino) { console.warn(`loja: e-mail não configurado; desistência do pedido #${p.numero} só no painel`); return; }
  try {
    await env.EMAIL.send({
      from: { ...EMAIL.remetente, name: `Loja ${MARCA.nome}` },
      to: EMAIL.destino,
      replyTo: { email: p.email, name: p.nome },
      subject: `${p.demo ? "[TESTE] " : ""}Desistência no pedido #${p.numero} · responder em até ${POLITICAS.diasResposta} dias`,
      text: texto,
      html: `<pre style="font:15px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc(texto)}</pre>`,
    });
  } catch (e) {
    console.error("loja: falha ao enviar e-mail de desistência", e && e.message);
  }
}
