/* ==========================================================
   Formulário de orçamento por e-mail.
   - Botões "Orçar ..." levam ao formulário já com o produto escolhido.
   - Envia para /api/orcamento (Worker) sem sair da página.
   - Sem JavaScript, o formulário é enviado normalmente e o Worker
     leva para /obrigado.html.
   ========================================================== */
(function () {
  const form = document.querySelector(".form-orcamento");
  if (!form) return;

  const status = form.querySelector(".form-status");
  const botao = form.querySelector('button[type="submit"]');
  const produto = form.querySelector("#orc-produto");
  // Tempo de preenchimento medido no próprio navegador (não depende do relógio do aparelho)
  let abertoEm = performance.now();

  // Veio de um botão "Orçar ..." de outra página (orcamento?produto=...)
  const pedido = new URLSearchParams(location.search).get("produto");
  if (pedido && produto && [...produto.options].some(function (o) { return o.value === pedido; })) {
    produto.value = pedido;
  }

  // Veio da loja (produto sob medida ou carrinho): anota o item na mensagem
  const item = new URLSearchParams(location.search).get("item");
  const mensagem = form.querySelector("#orc-mensagem");
  if (item && mensagem && !mensagem.value) {
    mensagem.value = ("Tenho interesse em: " + item).slice(0, 2000);
  }

  // Botões na mesma página: escolhem o produto no formulário
  document.addEventListener("click", function (e) {
    const link = e.target.closest('a[href="#orcamento"]');
    if (!link) return;
    const escolhido = link.dataset.produto;
    if (escolhido && produto) produto.value = escolhido;
    setTimeout(function () { form.querySelector("#orc-nome").focus({ preventScroll: true }); }, 400);
  });

  // Turnstile (verificação anti-robô da Cloudflare): só carrega se houver chave no data-turnstile
  const chave = form.dataset.turnstile;
  if (chave) {
    const caixa = document.createElement("div");
    caixa.className = "cf-turnstile campo-largo";
    caixa.dataset.sitekey = chave;
    caixa.dataset.language = "pt-br";
    form.insertBefore(caixa, form.querySelector(".form-rodape"));
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    document.head.appendChild(s);
  }

  function mostrar(texto, tipo) {
    status.textContent = texto;
    status.dataset.tipo = tipo;
  }

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;

    form.elements.tempo.value = String(Math.round(performance.now() - abertoEm));
    botao.disabled = true;
    mostrar("Enviando…", "enviando");

    try {
      const dados = Object.fromEntries(new FormData(form));
      const resp = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(dados),
      });
      const json = await resp.json().catch(function () { return {}; });
      if (!resp.ok || !json.ok) throw new Error(json.erro || "falha");

      form.reset();
      abertoEm = performance.now();
      if (window.turnstile) window.turnstile.reset();
      mostrar("Pedido enviado! Respondemos no seu e-mail. Se quiser, já pode responder a mensagem com fotos, medidas ou referências.", "ok");
    } catch (err) {
      const msg = err && err.message && err.message !== "falha" && err.message !== "Failed to fetch"
        ? err.message
        : "Não foi possível enviar agora. Tente de novo em instantes ou chame no WhatsApp pelo botão verde.";
      mostrar(msg, "erro");
    } finally {
      botao.disabled = false;
    }
  });
})();
