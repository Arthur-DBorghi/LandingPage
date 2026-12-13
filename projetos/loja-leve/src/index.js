/* ==========================================================
   Worker da loja leve (site + loja + painel).
   - Os arquivos do site (index.html, assets/...) são servidos pela
     Cloudflare antes de chegar aqui; este código só atende o que não
     é arquivo: POST /api/orcamento, a loja (/loja, /loja/<produto>,
     /loja/carrinho, /loja/checkout, /loja/pedido/<id>, /loja/foto/<id>,
     /api/loja/...),
     o painel (/admin e /api/admin/..., src/admin) e a página de
     "não encontrada".
   - A marca, a cidade e o e-mail vêm de src/loja/marca.js.
   - O pedido de orçamento vira um e-mail para a loja, com
     "responder para" apontando para o cliente. Sem a ligação EMAIL
     (demonstração), o pedido só é registrado no log.

   Configuração (wrangler.jsonc):
   - send_email "EMAIL" (opcional), preso ao destino de marca.js.
   - TURNSTILE_SECRET (opcional, como "secret"): liga a verificação
     anti-robô. Sem ele, valem o campo escondido e o tempo mínimo.
   ========================================================== */

import { paginaLista, paginaProduto, paginaCarrinho, paginaCheckout, paginaPedido, apiProdutos } from "./loja/paginas.js";
import { rotasPedidos } from "./loja/pedidos.js";
import { rotasAdmin } from "./admin/rotas.js";
import { servirFoto } from "./loja/fotos.js";
import { MARCA, EMAIL, OPCOES_ORCAMENTO } from "./loja/marca.js";

const PRODUTOS = OPCOES_ORCAMENTO;

// Pessoa leva mais que isso para preencher; robô costuma enviar na hora
const TEMPO_MINIMO_MS = 3000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/orcamento") {
      if (request.method !== "POST") return new Response("Método não permitido", { status: 405, headers: { Allow: "POST" } });
      return receberOrcamento(request, env);
    }
    // Painel da loja (protegido pelo Cloudflare Access; src/admin)
    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/") || url.pathname.startsWith("/api/admin/")) {
      return rotasAdmin(request, env, url);
    }
    // Loja: pedidos, pagamento e avisos do Mercado Pago (src/loja/pedidos.js)
    if (url.pathname.startsWith("/api/loja/") && url.pathname !== "/api/loja/produtos") {
      const resposta = await rotasPedidos(request, env, url);
      if (resposta) return resposta;
    }

    // Loja: páginas montadas a partir do catálogo (src/loja)
    if (request.method === "GET" || request.method === "HEAD") {
      if (url.pathname === "/api/loja/produtos") return apiProdutos(env);
      if (url.pathname === "/loja" || url.pathname === "/loja/") return paginaLista(url, env);
      if (url.pathname === "/loja/carrinho") return paginaCarrinho(env);
      if (url.pathname === "/loja/checkout") return paginaCheckout(env);
      if (/^\/loja\/pedido\/[a-f0-9-]{36}$/.test(url.pathname)) return paginaPedido(env);
      const fotoPainel = url.pathname.match(/^\/loja\/foto\/([a-f0-9-]{36})-(600|1400)$/);
      if (fotoPainel) return servirFoto(env, fotoPainel[1], Number(fotoPainel[2]));
      const produto = url.pathname.match(/^\/loja\/([a-z0-9-]+)\/?$/);
      if (produto) return paginaProduto(produto[1], url.origin, env);
    }

    // Qualquer outro endereço que não é arquivo do site
    return new Response(
      `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Página não encontrada | ${esc(MARCA.nome)}</title><body style="font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 16px"><h1>Página não encontrada</h1><p><a href="/">Voltar ao site da ${esc(MARCA.nome)}</a></p></body></html>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  },
};

async function receberOrcamento(request, env) {
  const querJson = (request.headers.get("Accept") || "").includes("application/json");

  // Só aceita envio vindo do próprio site
  const origem = request.headers.get("Origin");
  if (origem && new URL(origem).host !== new URL(request.url).host) {
    return responder(querJson, 403, "Envio não permitido.");
  }

  let dados;
  try {
    const tipo = request.headers.get("Content-Type") || "";
    dados = tipo.includes("application/json")
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return responder(querJson, 400, "Não foi possível ler o formulário.");
  }

  // Robô: preencheu o campo escondido ou enviou rápido demais. Finge que deu certo.
  // "tempo": milissegundos entre abrir a página e enviar, medidos pelo navegador.
  // Sem JavaScript o campo vem vazio e esta verificação não se aplica.
  const tempo = dados.tempo === undefined || dados.tempo === "" ? null : Number(dados.tempo);
  if (texto(dados.ref_interna)) {
    console.log("orcamento: descartado (campo escondido preenchido)");
    return responder(querJson, 200);
  }
  if (tempo !== null && Number.isFinite(tempo) && tempo < TEMPO_MINIMO_MS) {
    console.log(`orcamento: descartado (enviado em ${tempo} ms)`);
    return responder(querJson, 200);
  }

  if (env.TURNSTILE_SECRET) {
    const ok = await validarTurnstile(env.TURNSTILE_SECRET, dados["cf-turnstile-response"], request.headers.get("CF-Connecting-IP"));
    if (!ok) return responder(querJson, 400, "Não conseguimos confirmar que você não é um robô. Tente de novo.");
  }

  const pedido = {
    nome: texto(dados.nome, 100),
    email: texto(dados.email, 150),
    telefone: texto(dados.telefone, 30),
    produto: texto(dados.produto, 60),
    medidas: texto(dados.medidas, 200),
    mensagem: texto(dados.mensagem, 2000),
  };

  const erro = validar(pedido);
  if (erro) {
    console.log(`orcamento: recusado (${erro})`);
    return responder(querJson, 400, erro);
  }

  if (!env.EMAIL || !EMAIL.destino) {
    // Demonstração (ou e-mail ainda não configurado): registra e responde como enviado
    console.log("orcamento: e-mail não configurado, pedido só registrado", JSON.stringify({ produto: pedido.produto, nome: pedido.nome }));
    return responder(querJson, 200);
  }
  try {
    const resultado = await env.EMAIL.send({
      from: EMAIL.remetente,
      to: EMAIL.destino,
      replyTo: { email: pedido.email, name: pedido.nome },
      subject: `Pedido de orçamento: ${pedido.produto} · ${pedido.nome}`,
      text: emailTexto(pedido),
      html: emailHtml(pedido),
    });
    console.log("orcamento: e-mail enviado", JSON.stringify({ produto: pedido.produto, resultado }));
  } catch (e) {
    console.error("orcamento: falha ao enviar o e-mail", e && (e.code || ""), e && e.message);
    return responder(querJson, 502, "Não foi possível enviar agora. Tente de novo em instantes ou chame no WhatsApp pelo botão verde.");
  }

  return responder(querJson, 200);
}

function texto(valor, max = 500) {
  return String(valor ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

function validar(p) {
  if (p.nome.length < 2) return "Informe o seu nome.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email)) return "Informe um e-mail válido para receber o orçamento.";
  if (!PRODUTOS.includes(p.produto)) return "Escolha o que você procura.";
  return null;
}

async function validarTurnstile(segredo, token, ip) {
  if (!token) return false;
  const corpo = new FormData();
  corpo.append("secret", segredo);
  corpo.append("response", token);
  if (ip) corpo.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: corpo });
    const j = await r.json();
    return j.success === true;
  } catch {
    return false;
  }
}

function emailTexto(p) {
  return [
    `Novo pedido de orçamento pelo site da ${MARCA.nome}.`,
    "",
    `Nome: ${p.nome}`,
    `E-mail: ${p.email}`,
    `Telefone: ${p.telefone || "não informado"}`,
    `Produto: ${p.produto}`,
    `Medidas / local: ${p.medidas || "não informado"}`,
    "",
    "Mensagem:",
    p.mensagem || "(sem mensagem)",
    "",
    "Para responder, é só usar o \"Responder\" do e-mail: a resposta vai direto para o cliente.",
  ].join("\n");
}

function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function emailHtml(p) {
  const linha = (rotulo, valor) =>
    `<tr><td style="width:130px;padding:6px 12px 6px 0;color:#555b63;vertical-align:top;white-space:nowrap">${rotulo}</td><td style="padding:6px 0;color:#16181b">${valor}</td></tr>`;
  return `<!DOCTYPE html><html lang="pt-BR"><body style="margin:0;padding:24px;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #d9dde2;border-radius:12px;padding:24px">
<p style="margin:0 0 4px;color:#2F6B4E;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">Pedido de orçamento</p>
<h1 style="margin:0 0 16px;font-size:20px;color:#16181b">${esc(p.produto)} · ${esc(p.nome)}</h1>
<table style="border-collapse:collapse;width:100%">
${linha("Nome", esc(p.nome))}
${linha("E-mail", `<a href="mailto:${esc(p.email)}" style="color:#2F6B4E">${esc(p.email)}</a>`)}
${linha("Telefone", esc(p.telefone || "não informado"))}
${linha("Produto", esc(p.produto))}
${linha("Medidas / local", esc(p.medidas || "não informado"))}
</table>
<p style="margin:16px 0 6px;color:#555b63">Mensagem</p>
<p style="margin:0;white-space:pre-wrap;color:#16181b">${esc(p.mensagem || "(sem mensagem)")}</p>
<p style="margin:20px 0 0;padding-top:12px;border-top:1px solid #d9dde2;color:#555b63;font-size:13px">Para responder, use o "Responder" do e-mail: a resposta vai direto para o cliente.</p>
</div></body></html>`;
}

function responder(querJson, status, erro) {
  if (querJson) {
    return Response.json(erro ? { ok: false, erro } : { ok: true }, { status });
  }
  // Sem JavaScript: sucesso vai para a página de obrigado; erro mostra a mensagem
  if (!erro) return new Response(null, { status: 303, headers: { Location: "/obrigado" } });
  return new Response(
    `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Não foi possível enviar | ${esc(MARCA.nome)}</title><body style="font-family:system-ui,sans-serif;max-width:560px;margin:48px auto;padding:0 16px"><h1>Não foi possível enviar</h1><p>${esc(erro)}</p><p><a href="/orcamento">Voltar ao formulário</a></p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}
