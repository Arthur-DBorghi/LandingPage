/* ==========================================================
   /loja/checkout
   1. Mostra o resumo (preços de /api/loja/produtos).
   2. Dados e entrega (no endereço ou retirada na loja) →
      POST /api/loja/pedido (o servidor recalcula itens e frete).
   3. Pagamento:
      - com as chaves do Mercado Pago: Payment Brick (cartão, Pix e
        boleto dentro da página); o pagamento é criado no Worker;
      - no protótipo sem chaves: botões de pagamento simulado.
   ========================================================== */
(function () {
  const CHAVE = "loja-carrinho";
  const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const $ = (s) => document.querySelector(s);
  const form = $("#form-checkout");
  const statusForm = form.querySelector(".form-status");
  const caixaPagamento = $("#pagamento");
  const statusPagamento = $("#pagamento-status");
  let pedido = null;

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function lerCarrinho() {
    try { const i = JSON.parse(localStorage.getItem(CHAVE) || "[]"); return Array.isArray(i) ? i.filter((x) => x && x.s && x.q > 0) : []; } catch (e) { return []; }
  }
  function mostrar(alvo, texto, tipo) { alvo.textContent = texto; alvo.dataset.tipo = tipo || ""; }

  // Lembra nome, e-mail e endereço digitados (só neste navegador)
  const CAMPOS = ["nome", "email", "telefone", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"];
  let salvo = {};
  try {
    salvo = JSON.parse(localStorage.getItem("loja-comprador") || "{}") || {};
    CAMPOS.forEach((c) => { if (salvo[c] && !form.elements[c].value) form.elements[c].value = salvo[c]; });
  } catch (e) { /* sem armazenamento */ }

  Promise.all([
    fetch("/api/loja/produtos").then((r) => r.json()),
    fetch("/api/loja/config").then((r) => r.json()),
  ]).then(([produtos, config]) => iniciar(new Map(produtos.map((p) => [p.slug, p])), config))
    .catch(() => mostrar(statusForm, "Não foi possível carregar a loja. Atualize a página.", "erro"));

  function iniciar(catalogo, config) {
    const linhas = lerCarrinho().map((i) => {
      const p = catalogo.get(i.s);
      if (!p || p.tipo !== "venda") return null;
      const v = p.variacoes ? p.variacoes.find((x) => x.id === i.v) : null;
      const preco = v ? v.preco : p.preco;
      return preco ? { i, p, v, preco } : null;
    }).filter(Boolean);

    if (!linhas.length) {
      document.querySelector(".checkout").innerHTML = '<div class="carrinho-vazio"><h2>Nada para finalizar</h2><p>Seu carrinho está vazio ou tem itens sem preço.</p><a class="botao" href="/loja/carrinho">Voltar ao carrinho</a></div>';
      return;
    }
    const total = linhas.reduce((t, l) => t + l.preco * l.i.q, 0);
    const prazo = $("#condicao-prazo");
    $("#resumo-itens").innerHTML = linhas.map((l) => `<li><span>${l.i.q}× ${esc(l.p.nome)}${l.v || l.i.e ? `<small>${esc([l.v && l.v.nome, l.i.e].filter(Boolean).join(" · "))}</small>` : ""}</span><strong>${reais.format(l.preco * l.i.q)}</strong></li>`).join("");
    $("#resumo-subtotal").textContent = reais.format(total);
    $("#resumo-total").textContent = reais.format(total) + " + frete";
    document.querySelector(".checkout").dataset.estado = "pronto";

    // Entrega no endereço ou retirada na loja (a opção só existe se a loja oferecer)
    const endereco = $("#ck-endereco");
    const caixaRetirada = $("#ck-retirada");
    const modo = () => (form.elements.entrega && form.elements.entrega.value === "retirada" ? "retirada" : "entrega");
    let ultimoFrete = null; // última resposta do frete para o CEP digitado
    function mostrarFrete() {
      if (modo() === "retirada") {
        $("#resumo-frete").textContent = "retirada, grátis";
        $("#resumo-total").textContent = reais.format(total);
        if (prazo && config.retirada) prazo.textContent = config.retirada.prazo;
        return;
      }
      const f = ultimoFrete;
      if (!f || !f.ok) {
        $("#resumo-frete").textContent = f ? "—" : "informe o CEP";
        $("#resumo-total").textContent = reais.format(total) + " + frete";
        if (prazo) prazo.textContent = "aparece quando você informar o CEP";
        return;
      }
      if (f.tipo === "entrega") {
        $("#resumo-frete").textContent = f.valor === 0 ? "grátis" : reais.format(f.valor);
        $("#resumo-total").textContent = reais.format(total + f.valor);
        if (prazo) prazo.textContent = f.prazo;
      } else {
        $("#resumo-frete").textContent = "a combinar";
        $("#resumo-total").textContent = reais.format(total) + " + frete";
        if (prazo) prazo.textContent = "combinado por e-mail junto com o frete";
      }
    }
    function trocarModo() {
      const retirada = modo() === "retirada";
      if (endereco) {
        endereco.hidden = retirada;
        // campos escondidos ficam desligados: não bloqueiam o envio nem vão no pedido
        endereco.querySelectorAll("input").forEach((c) => { c.disabled = retirada; });
      }
      if (caixaRetirada) caixaRetirada.hidden = !retirada;
      mostrarFrete();
    }
    form.querySelectorAll('input[name="entrega"]').forEach((r) => r.addEventListener("change", trocarModo));

    // Frete: calcula quando o CEP fica completo (o servidor recalcula ao criar o pedido)
    const campoCep = form.elements.cep;
    let ultimoCep = "";
    async function atualizarFrete() {
      const cep = campoCep.value.replace(/\D/g, "");
      if (cep.length === 5 && !campoCep.value.includes("-")) campoCep.value = cep + "-";
      if (cep.length !== 8 || cep === ultimoCep) return;
      ultimoCep = cep;
      $("#ck-frete").textContent = "Calculando o frete…";
      $("#resumo-frete").textContent = "calculando…";
      try {
        const f = await fetch(`/api/loja/frete?cep=${cep}&subtotal=${total.toFixed(2)}`).then((r) => r.json());
        if (cep !== ultimoCep) return;
        ultimoFrete = f;
        if (!f.ok) {
          $("#ck-frete").textContent = f.erro; $("#ck-frete").dataset.tipo = "erro";
          mostrarFrete();
          return;
        }
        $("#ck-frete").dataset.tipo = "";
        preencherEndereco(f);
        const onde = f.cidade ? `${f.cidade}${f.uf ? " - " + f.uf : ""}` : "";
        if (f.tipo === "entrega") {
          const valor = f.valor === 0 ? "frete grátis" : reais.format(f.valor);
          const regra = f.regra === "distancia" ? `, ${f.detalhe}` : "";
          const dica = !f.gratis && f.gratisAcima ? ` Grátis em compras a partir de ${reais.format(f.gratisAcima)}.` : "";
          $("#ck-frete").textContent = `${onde || f.detalhe}: ${valor}${regra}, ${f.prazo}.${dica}`;
        } else {
          $("#ck-frete").textContent = (onde ? onde + ": " : "") + f.motivo;
        }
        mostrarFrete();
      } catch (err) {
        ultimoCep = "";
        $("#ck-frete").textContent = "Não foi possível calcular o frete agora. Tente de novo.";
      }
    }
    // Preenche rua, bairro e cidade pelo CEP. Só troca o que estiver vazio ou que
    // o próprio CEP tinha preenchido antes (não apaga o que o cliente digitou).
    const automatico = {};
    function preencherEndereco(f) {
      let faltaRua = false;
      for (const [campo, valor] of [["rua", f.rua], ["bairro", f.bairro], ["cidade", f.cidade], ["uf", f.uf]]) {
        const el = form.elements[campo];
        if (!el) continue;
        if (!el.value || el.value === automatico[campo]) { el.value = valor || ""; automatico[campo] = valor || ""; }
        if (campo === "rua" && !el.value) faltaRua = true;
      }
      // CEP de cidade pequena não traz rua: cursor vai para a rua; senão, direto para o número
      const proximo = faltaRua ? form.elements.rua : form.elements.numero;
      if (proximo && !proximo.value && document.activeElement === campoCep) proximo.focus();
    }
    campoCep.addEventListener("input", atualizarFrete);
    if (campoCep.value) atualizarFrete();
    trocarModo();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const botao = form.querySelector('button[type="submit"]');
      botao.disabled = true;
      mostrar(statusForm, "Registrando o pedido…");
      const dados = Object.fromEntries(new FormData(form));
      // Na retirada o endereço não vai no pedido, mas o que já estava guardado continua guardado
      try { localStorage.setItem("loja-comprador", JSON.stringify(Object.fromEntries(CAMPOS.map((c) => [c, dados[c] !== undefined ? dados[c] : (salvo[c] || "")])))); } catch (err) { /* ok */ }
      try {
        const r = await fetch("/api/loja/pedido", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...dados, itens: linhas.map((l) => l.i) }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.erro || "Não foi possível registrar o pedido.");
        pedido = j;
        mostrar(statusForm, `Pedido #${j.numero} registrado. Agora é só pagar.`, "ok");
        form.querySelectorAll("input, textarea, button").forEach((c) => { c.disabled = true; });
        $("#resumo-frete").textContent = j.entrega === "retirada" ? "retirada, grátis" : (j.frete === null ? "a combinar" : (j.frete === 0 ? "grátis" : reais.format(j.frete)));
        $("#resumo-total").textContent = reais.format(j.total) + (j.frete === null ? " + frete" : "");
        abrirPagamento(config, dados.email);
      } catch (err) {
        botao.disabled = false;
        mostrar(statusForm, err.message, "erro");
      }
    });
  }

  function abrirPagamento(config, email) {
    caixaPagamento.hidden = false;
    caixaPagamento.scrollIntoView({ behavior: "smooth", block: "start" });
    if (config.pagamentoReal) return brick(config, email);
    if (config.demo) {
      $("#pagamento-demo").hidden = false;
      caixaPagamento.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", async () => {
        caixaPagamento.querySelectorAll("[data-demo]").forEach((x) => { x.disabled = true; });
        mostrar(statusPagamento, "Simulando o pagamento…");
        await fetch("/api/loja/demo/aprovar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pedido: pedido.id, metodo: b.dataset.demo }) });
        location.href = `/loja/pedido/${pedido.id}`;
      }));
      return;
    }
    mostrar(statusPagamento, "O pagamento pelo site ainda não está ligado. Vamos entrar em contato pelo e-mail informado.", "erro");
  }

  // Payment Brick do Mercado Pago (cartão, Pix e boleto na própria página)
  function brick(config, email) {
    mostrar(statusPagamento, "Carregando o pagamento seguro do Mercado Pago…");
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.onerror = () => mostrar(statusPagamento, "Não foi possível carregar o Mercado Pago. Verifique a conexão e atualize a página.", "erro");
    s.onload = async () => {
      const mp = new window.MercadoPago(config.mpPublicKey, { locale: "pt-BR" });
      const escuro = document.documentElement.dataset.tema !== "claro";
      await mp.bricks().create("payment", "pagamento-brick", {
        initialization: { amount: pedido.total, payer: { email } },
        customization: {
          paymentMethods: { creditCard: "all", bankTransfer: "all", ticket: "all", maxInstallments: 12 },
          visual: { style: { theme: escuro ? "dark" : "default", customVariables: { baseColor: "#2F6B4E" } } },
        },
        callbacks: {
          onReady: () => mostrar(statusPagamento, ""),
          onError: (e) => { console.error(e); mostrar(statusPagamento, "Houve um problema no formulário de pagamento. Confira os dados.", "erro"); },
          onSubmit: ({ selectedPaymentMethod, formData }) => fetch("/api/loja/pagamento", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pedido: pedido.id, tipoMeio: selectedPaymentMethod, formData }),
          }).then((r) => r.json()).then((j) => {
            if (!j.ok) throw new Error(j.erro);
            location.href = `/loja/pedido/${pedido.id}`;
          }).catch((e) => {
            mostrar(statusPagamento, e.message || "Não foi possível pagar. Tente de novo.", "erro");
            throw e; // o Brick mostra o erro e libera o botão
          }),
        },
      });
    };
    document.head.appendChild(s);
  }
})();
