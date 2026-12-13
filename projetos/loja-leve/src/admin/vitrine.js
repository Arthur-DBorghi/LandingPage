/* ==========================================================
   Vitrine do painel: pedidos de exemplo, fixos, para mostrar como o
   painel funciona sem expor pedido de ninguém. Nada é gravado: toda
   alteração responde 409 com uma explicação.

   Liga em dois casos, sempre com LOJA_MODO_DEMO = "1":
   - PAINEL_VITRINE = "1": demonstração pública (qualquer um abre o
     /admin, sem login, e vê só estes exemplos, mesmo com banco ligado);
   - sem banco D1: prévia da branch (o login continua valendo).
   ========================================================== */
import { PRODUTOS } from "../loja/catalogo.js";
import { RETIRADA } from "../loja/frete.js";
import { listarProdutos } from "./produtos.js";

const json = (dados, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export const AVISO_VITRINE = "Demonstração: aqui o painel só mostra como funciona, e nada é salvo. Na loja de verdade, esta ação grava na hora.";

function pedidosDeExemplo() {
  const hora = 3600 * 1000, agora = Date.now();
  const P = (slug) => PRODUTOS.find((p) => p.slug === slug);
  const item = (slug, q, variacao) => {
    const p = P(slug);
    const v = variacao ? p.variacoes.find((x) => x.id === variacao) : null;
    return { slug, nome: p.nome, variacao: v ? v.nome : null, escolha: p.escolhas ? p.escolhas.valores[0] : null, quantidade: q, preco: v ? v.preco : p.preco };
  };
  // nome, cidade, itens, status, meio, andamento, horas atrás, modo, desistência (horas atrás)
  const base = [
    ["Mariana Alves", "Cotia/SP", [item("tabua-de-corte-classica", 1, "m")], "pago", "pix", null, 2, "entrega", null],
    ["João Pereira", "Carapicuíba/SP", [item("kit-colheres-de-pau", 2), item("trio-descansos-de-panela", 1)], "pago", "credit_card", "enviado", 20, "entrega", null],
    ["Patrícia Gomes", "Barueri/SP", [item("prateleira-flutuante", 2, "80")], "pago", "pix", "separando", 6, "entrega", null],
    ["Rafael Souza", "Osasco/SP", [item("petisqueira-giratoria", 1)], "aguardando_pagamento", "boleto", null, 1, "entrega", null],
    ["Camila Rocha", "São Paulo/SP", [item("nicho-hexagonal", 1, "3")], "pago", "credit_card", "entregue", 50, "entrega", 4],
    ["Lucas Martins", "Vargem Grande Paulista/SP", [item("bandeja-com-alcas", 1, "55")], "cancelado", "pix", null, 80, "entrega", null],
    ["Beatriz Lima", "Cotia/SP", [item("tabua-de-frios-com-alca", 1)], "pago", "pix", "enviado", 9, "retirada", null],
  ];
  return base.map(([nome, cidade, itens, status, metodo, andamento, horas, modo, desistiu], k) => {
    const subtotal = itens.reduce((t, i) => t + i.preco * i.quantidade, 0);
    const retirada = modo === "retirada";
    const frete = retirada ? 0 : (cidade.startsWith("São Paulo") ? null : (cidade.startsWith("Cotia") ? 20 : 30 + k * 6));
    const numero = 1007 - k;
    return {
      id: `00000000-0000-4000-8000-00000000000${k + 1}`, numero, criadoEm: agora - horas * hora, atualizadoEm: agora - horas * hora, nome,
      email: nome.split(" ")[0].toLowerCase() + "@exemplo.com", telefone: "(11) 90000-0000", cidade,
      endereco: retirada ? `Retirada: ${RETIRADA.local}` : `Rua de Exemplo, ${100 + k * 7} - Centro, ${cidade}`, cep: retirada ? "" : "06700000", itens,
      subtotal, frete, total: subtotal + (frete || 0), freteACombinar: frete === null, status, metodo, andamento,
      andamentoEm: andamento ? agora - (horas - 1) * hora : null,
      entregaModo: modo, entregaDetalhe: retirada ? RETIRADA.local : (frete === null ? "a combinar" : (frete === 20 ? "Cotia, valor fixo" : `cerca de ${8 + k * 4} km`)),
      desistenciaEm: desistiu ? agora - desistiu * hora : null,
      desistenciaMotivo: desistiu ? "O nicho ficou pequeno para a parede." : null,
      demo: true,
    };
  });
}

const REGRAS = {
  todos: () => true,
  pagar: (p) => p.status === "aguardando_pagamento",
  enviar: (p) => p.status === "pago" && (!p.andamento || p.andamento === "separando") && !p.desistenciaEm,
  enviados: (p) => p.andamento === "enviado",
  desistencias: (p) => p.desistenciaEm && p.andamento !== "cancelado" && p.status !== "reembolsado",
  concluidos: (p) => ["entregue", "cancelado"].includes(p.andamento) || ["cancelado", "recusado", "reembolsado"].includes(p.status),
};

/** Responde a API do painel com os exemplos. planilha e andamentos vêm de rotas.js. */
export async function vitrine(request, url, caminho, { planilha, andamentos, andamentosRetirada }) {
  if (request.method === "POST") return json({ ok: false, vitrine: true, erro: AVISO_VITRINE }, 409);
  const pedidos = pedidosDeExemplo();
  if (caminho === "/api/admin/resumo") {
    const pagos = pedidos.filter((p) => p.status === "pago");
    return json({ ok: true, paraEnviar: pedidos.filter(REGRAS.enviar).length, aguardandoPagamento: pedidos.filter(REGRAS.pagar).length,
      pagosNoMes: pagos.length, vendidoNoMes: pagos.reduce((t, p) => t + p.total, 0), desistencias: pedidos.filter(REGRAS.desistencias).length });
  }
  if (caminho === "/api/admin/pedidos" || caminho === "/api/admin/pedidos.csv") {
    const regra = REGRAS[url.searchParams.get("filtro")] || REGRAS.todos;
    const busca = String(url.searchParams.get("busca") || "").trim().toLowerCase().replace("#", "");
    const lista = pedidos.filter(regra).filter((p) => !busca || String(p.numero) === busca || p.nome.toLowerCase().includes(busca));
    return caminho.endsWith(".csv") ? planilha(lista) : json({ ok: true, pedidos: lista });
  }
  const um = caminho.match(/^\/api\/admin\/pedidos\/([a-f0-9-]{36})$/);
  if (um) {
    const p = pedidos.find((x) => x.id === um[1]);
    if (!p) return json({ ok: false, erro: "Pedido não encontrado." }, 404);
    return json({
      ok: true,
      pedido: { ...p, observacao: p.numero === 1006 ? "Deixar na portaria." : null, mpPagamentoId: null,
        nota: p.andamento === "enviado" && p.entregaModo === "entrega" ? "Saiu com o motoboy às 14h." : null,
        link: `${url.origin}/loja/pedido/${p.id}` },
      itens: p.itens,
      eventos: p.status === "pago" ? [{ criado_em: p.criadoEm + 60000, origem: "demo", status: "approved", detalhe: `simulado (${p.metodo})` }] : [],
      andamentos: p.entregaModo === "retirada" ? andamentosRetirada : andamentos,
    });
  }
  if (caminho === "/api/admin/produtos") return json({ ok: true, ...(await listarProdutos({})) });
  return json({ ok: false, erro: "Não encontrado." }, 404);
}
