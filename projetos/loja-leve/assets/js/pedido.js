/* ==========================================================
   /loja/pedido/<id>: situação do pedido.
   - Pix ou boleto: mostra o QR Code / copia e cola ou o link do
     boleto (pedidos via API de Orders do Mercado Pago).
   - Sempre: confere o status no servidor a cada 5 s até ficar pago
     (o Pix é confirmado pelo aviso do Mercado Pago).
   - Pago: esvazia o carrinho deste navegador.
   ========================================================== */
(function () {
  const id = location.pathname.split("/").pop();
  const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const TEXTOS = {
    aguardando_pagamento: ["Aguardando pagamento", "Assim que o pagamento for confirmado, esta página atualiza sozinha."],
    pago: ["Pagamento confirmado", "Obrigado! Recebemos o pedido e vamos falar com você pelo e-mail informado sobre a entrega."],
    recusado: ["Pagamento recusado", "O pagamento não foi aprovado. Você pode tentar de novo pelo carrinho, com outro cartão ou pelo Pix."],
    cancelado: ["Pedido cancelado", "Este pedido foi cancelado."],
    reembolsado: ["Pagamento devolvido", "O valor deste pedido foi devolvido."],
  };
  let instrucoesPedidas = false;
  let timer = null;

  async function carregar() {
    let p;
    try {
      const r = await fetch(`/api/loja/pedido/${id}`, { cache: "no-store" });
      p = await r.json();
      if (!r.ok || !p.ok) throw new Error(p.erro || "Pedido não encontrado.");
    } catch (e) {
      $("#pedido-titulo").textContent = "Pedido não encontrado";
      $("#pedido-lead").textContent = e.message;
      return;
    }
    const [titulo, texto] = TEXTOS[p.status] || TEXTOS.aguardando_pagamento;
    $("#pedido-titulo").textContent = `Pedido #${p.numero}`;
    $("#pedido-lead").textContent = titulo;
    $("#pedido").dataset.estado = p.status;
    $("#pedido-status").textContent = texto;
    $("#pedido-status").dataset.tipo = p.status === "pago" ? "ok" : (p.status === "recusado" ? "erro" : "");
    $("#pedido-itens").innerHTML = p.itens.map((i) => `<li><span>${i.quantidade}× ${esc(i.nome)}${i.opcao ? `<small>${esc(i.opcao)}</small>` : ""}</span><strong>${reais.format(i.preco * i.quantidade)}</strong></li>`).join("");
    $("#pedido-subtotal").textContent = reais.format(p.subtotal ?? p.total);
    $("#pedido-frete").textContent = p.frete === null || p.frete === undefined ? "a combinar" : reais.format(p.frete);
    $("#pedido-total").textContent = reais.format(p.total);

    if (p.status === "pago") {
      try { localStorage.removeItem("loja-carrinho"); } catch (e) { /* ok */ }
      document.querySelectorAll(".carrinho-qtd").forEach((n) => { n.hidden = true; });
      $("#pedido-demo").hidden = true;
      clearInterval(timer);
      return;
    }
    if (p.demo && p.status === "aguardando_pagamento") $("#pedido-demo").hidden = false;
    if (p.mpPagamentoId && p.status === "aguardando_pagamento" && !instrucoesPedidas) pedirInstrucoes();
    if (!timer && p.status === "aguardando_pagamento") timer = setInterval(carregar, 5000);
  }

  // Busca uma vez o QR Code do Pix ou o link do boleto e mostra na página
  async function pedirInstrucoes() {
    instrucoesPedidas = true;
    const p = await fetch(`/api/loja/pedido/${id}?instrucoes=1`, { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    const i = p.instrucoes;
    const caixa = $("#pagamento-instrucoes");
    if (!i || !caixa) return;
    if (i.qrCode) {
      caixa.innerHTML = `
        <h2>Pague com Pix</h2>
        <p>Abra o app do seu banco, escolha Pix e leia o QR Code ou use o código copia e cola.</p>
        ${i.qrCodeBase64 ? `<img class="pix-qr" src="data:image/png;base64,${esc(i.qrCodeBase64)}" alt="QR Code do Pix" width="220" height="220">` : ""}
        <label for="pix-codigo">Pix copia e cola</label>
        <div class="pix-copia"><input id="pix-codigo" type="text" readonly value="${esc(i.qrCode)}"><button type="button" class="botao" id="pix-copiar">Copiar</button></div>`;
      $("#pix-copiar").addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(i.qrCode); $("#pix-copiar").textContent = "Copiado!"; }
        catch (e) { $("#pix-codigo").select(); }
      });
    } else {
      caixa.innerHTML = `
        <h2>Pague o boleto</h2>
        <p>O pagamento do boleto é confirmado em até 3 dias úteis.</p>
        ${i.linhaDigitavel ? `<p class="boleto-linha">${esc(i.linhaDigitavel)}</p>` : ""}
        ${i.linkPagamento ? `<a class="botao" href="${esc(i.linkPagamento)}" target="_blank" rel="noopener">Abrir o boleto</a>` : ""}`;
    }
    caixa.hidden = false;
  }

  const demo = $("#demo-aprovar");
  if (demo) demo.addEventListener("click", async () => {
    demo.disabled = true;
    await fetch("/api/loja/demo/aprovar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pedido: id, metodo: "pix" }) });
    carregar();
  });

  carregar();
})();
