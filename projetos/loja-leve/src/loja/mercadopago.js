/* ==========================================================
   Mercado Pago, Checkout Transparente via API de Orders:
   criar a order (cartão, Pix ou boleto), consultar e conferir a
   assinatura dos avisos (webhook, tópico "order").
   Precisa de MP_ACCESS_TOKEN (secret do Worker). Para conferir a
   assinatura dos avisos, MP_WEBHOOK_SECRET (secret, opcional no teste).
   No teste, o e-mail do comprador precisa ser de usuário de teste:
   MP_EMAIL_TESTE (var, só na prévia), ex.: testuser123@testuser.com.
   Documentação: developers > Checkout Transparente > API de Orders.
   ========================================================== */

import { MARCA } from "./marca.js";

const API = "https://api.mercadopago.com";

/** Status da order no Mercado Pago → status do pedido. */
export function statusDoPedido(order) {
  const s = order?.status, d = order?.status_detail;
  if (s === "processed" && (d === "accredited" || !d)) return "pago";
  if (s === "refunded" || s === "charged_back" || d === "refunded" || d === "charged_back") return "reembolsado";
  if (s === "canceled" || s === "expired" || d === "expired" || d === "canceled") return "cancelado";
  if (s === "failed") return "recusado";
  return "aguardando_pagamento"; // created, processing, action_required (Pix/boleto esperando)...
}

/** Primeiro pagamento da order (onde ficam QR Code, boleto e status do meio). */
const pagamentoDa = (order) => order?.transactions?.payments?.[0] || {};

/** Dados para o cliente pagar (Pix ou boleto), se houver. */
export function instrucoesDe(order) {
  const pm = pagamentoDa(order).payment_method || {};
  const i = {
    tipo: pm.type || null,
    qrCode: pm.qr_code || null,
    qrCodeBase64: pm.qr_code_base64 || null,
    linkPagamento: pm.ticket_url || null,
    linhaDigitavel: pm.digitable_line || null,
  };
  return i.qrCode || i.linkPagamento || i.linhaDigitavel ? i : null;
}

const reaisTexto = (centavos) => (centavos / 100).toFixed(2);

/**
 * Cria a order a partir do que o Payment Brick devolveu.
 * O valor vem SEMPRE do pedido gravado no servidor, nunca do navegador.
 * tipoMeio: selectedPaymentMethod do Brick (credit_card, debit_card, bank_transfer, ticket).
 */
export async function criarPagamento(env, { pedido, formData, tipoMeio }) {
  const valor = reaisTexto(pedido.total_centavos);
  const [primeiroNome, ...resto] = pedido.nome.trim().split(/\s+/);
  const pagador = formData.payer || {};
  const meio = { id: formData.payment_method_id, type: tipoMeio || formData.payment_type_id };

  if (formData.token) { // cartão: o número nunca passa por aqui, só o token do Brick
    meio.type = meio.type === "debit_card" ? "debit_card" : "credit_card";
    meio.token = formData.token;
    meio.installments = Number(formData.installments) || 1;
  } else if (meio.id === "pix" || meio.type === "bank_transfer") {
    meio.id = "pix"; meio.type = "bank_transfer";
  } else if (meio.type === "ticket" || /bol/.test(meio.id || "")) {
    meio.id = "boleto"; meio.type = "ticket";
  }

  const payer = {
    email: env.MP_EMAIL_TESTE || pagador.email || pedido.email,
    first_name: pagador.first_name || primeiroNome,
    last_name: pagador.last_name || resto.join(" ") || undefined,
  };
  if (pagador.identification?.number) payer.identification = pagador.identification;
  if (meio.type === "ticket" && pagador.address) { // boleto exige endereço completo
    const a = pagador.address;
    payer.address = {
      street_name: a.street_name, street_number: a.street_number || "S/N", zip_code: a.zip_code,
      neighborhood: a.neighborhood, city: a.city, state: a.federal_unit || a.state,
    };
  }

  const corpo = {
    type: "online",
    processing_mode: "automatic",
    total_amount: valor,
    external_reference: pedido.id,
    description: `Pedido #${pedido.numero} · ${MARCA.nome}`,
    payer,
    transactions: { payments: [{ amount: valor, payment_method: meio }] },
  };

  const resp = await fetch(`${API}/v1/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      // Mesmo pedido + mesmo meio = mesma chave: clique duplo não cobra duas vezes
      "X-Idempotency-Key": await chaveIdempotencia(pedido.id, meio),
    },
    body: JSON.stringify(corpo),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    // Pagamento recusado também volta como erro, mas com a order dentro: trata como recusado
    if (json?.data?.id || json?.id) return json.data || json;
    const det = (json.errors || []).map((e) => e.code || e.message).join(", ");
    throw new Error(`Mercado Pago recusou a order (${resp.status}): ${json.message || det || "sem detalhe"}`);
  }
  return json;
}

export async function consultarPagamento(env, orderId) {
  const resp = await fetch(`${API}/v1/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
  });
  if (!resp.ok) throw new Error(`Não foi possível consultar a order ${orderId} (${resp.status})`);
  return resp.json();
}

/** Meio de pagamento para guardar no pedido (pix, boleto, master, visa...). */
export const meioDa = (order) => pagamentoDa(order).payment_method?.id || null;

/**
 * Confere a assinatura do aviso (cabeçalho x-signature: "ts=...,v1=...").
 * Modelo assinado: "id:<data.id>;request-id:<x-request-id>;ts:<ts>;" com HMAC-SHA256.
 * Sem MP_WEBHOOK_SECRET, não confere (a order é sempre consultada na API depois).
 */
export async function assinaturaValida(env, request, dataId) {
  if (!env.MP_WEBHOOK_SECRET) return true;
  const assinatura = request.headers.get("x-signature") || "";
  const partes = Object.fromEntries(assinatura.split(",").map((p) => p.trim().split("=", 2)));
  if (!partes.ts || !partes.v1) return false;
  const requestId = request.headers.get("x-request-id") || "";
  const montar = (id) => `id:${id};` + (requestId ? `request-id:${requestId};` : "") + `ts:${partes.ts};`;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.MP_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  // A documentação pede o id em minúsculas; aceita também como veio, por segurança
  for (const id of new Set([String(dataId).toLowerCase(), String(dataId)])) {
    const assinado = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(montar(id)));
    const hex = [...new Uint8Array(assinado)].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (iguais(hex, partes.v1)) return true;
  }
  return false;
}

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

async function chaveIdempotencia(pedidoId, meio) {
  const base = `${pedidoId}|${meio.id}|${meio.token || ""}`;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(base));
  const h = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
