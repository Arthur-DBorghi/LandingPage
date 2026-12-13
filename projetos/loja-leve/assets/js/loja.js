/* ==========================================================
   Loja: carrinho guardado no navegador (localStorage).
   - Em todas as páginas: número de itens no ícone do carrinho.
   - Página do produto: troca de foto, preço da opção escolhida e
     "Adicionar ao carrinho".
   - /loja/carrinho: lista, quantidades e total. Os preços vêm sempre
     de /api/loja/produtos (o que está guardado no navegador é só
     produto, opção e quantidade).
   ========================================================== */
(function () {
  const CHAVE = "loja-carrinho";
  const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function ler() {
    try {
      const itens = JSON.parse(localStorage.getItem(CHAVE) || "[]");
      return Array.isArray(itens) ? itens.filter((i) => i && typeof i.s === "string" && i.q > 0) : [];
    } catch (e) { return []; }
  }
  function gravar(itens) {
    try { localStorage.setItem(CHAVE, JSON.stringify(itens)); } catch (e) { /* sem armazenamento: vale só nesta página */ }
    contador(itens);
  }
  function contador(itens) {
    const total = (itens || ler()).reduce((t, i) => t + i.q, 0);
    document.querySelectorAll(".botao-carrinho").forEach((b) => {
      const n = b.querySelector(".carrinho-qtd");
      if (n) { n.textContent = total > 99 ? "99+" : String(total); n.hidden = total === 0; }
      b.setAttribute("aria-label", total ? `Carrinho, ${total} ${total === 1 ? "item" : "itens"}` : "Carrinho vazio");
    });
  }
  contador();

  // ------------------------------------------------------ página do produto
  const principal = document.getElementById("foto-principal");
  document.querySelectorAll(".miniatura").forEach((m) => {
    m.addEventListener("click", () => {
      principal.src = m.dataset.foto;
      if (m.dataset.alt) principal.alt = m.dataset.alt;
      principal.closest("a").href = m.dataset.grande;
      document.querySelectorAll(".miniatura").forEach((x) => x.removeAttribute("aria-current"));
      m.setAttribute("aria-current", "true");
    });
  });

  const form = document.querySelector(".form-carrinho");
  if (form) {
    const variacao = form.querySelector("#variacao");
    const botao = form.querySelector('button[type="submit"]');
    const status = form.querySelector(".form-status");
    const precoTela = document.querySelector(".produto-preco");

    function precoAtual() {
      const bruto = variacao ? variacao.selectedOptions[0].dataset.preco : form.dataset.preco;
      const v = Number(bruto);
      return bruto && v > 0 ? v : null;
    }
    function atualizarPreco() {
      if (!variacao) return;
      const v = precoAtual();
      precoTela.innerHTML = v ? reais.format(v) : '<span class="preco-breve">Preço em breve para esta opção</span>';
      botao.disabled = !v;
      botao.textContent = v ? "Adicionar ao carrinho" : "Preço em breve";
    }
    if (variacao) { variacao.addEventListener("change", atualizarPreco); atualizarPreco(); }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!form.reportValidity() || !precoAtual()) return;
      const item = {
        s: form.dataset.produto,
        v: variacao ? variacao.value : null,
        e: form.querySelector("#escolha") ? form.querySelector("#escolha").value : null,
        q: Math.min(99, Math.max(1, parseInt(form.querySelector("#quantidade").value, 10) || 1)),
      };
      const itens = ler();
      const igual = itens.find((i) => i.s === item.s && i.v === item.v && i.e === item.e);
      if (igual) igual.q = Math.min(99, igual.q + item.q); else itens.push(item);
      gravar(itens);
      status.dataset.tipo = "ok";
      status.innerHTML = 'Adicionado ao carrinho. <a href="/loja/carrinho">Ver carrinho →</a>';
    });
  }

  // ------------------------------------------------------ /loja/carrinho
  const caixa = document.getElementById("carrinho");
  if (!caixa) return;

  let catalogo = null;

  function linhaDo(item) {
    const p = catalogo.get(item.s);
    if (!p || p.tipo !== "venda") return null;
    const v = p.variacoes ? p.variacoes.find((x) => x.id === item.v) : null;
    if (p.variacoes && !v) return null;
    const preco = v ? v.preco : p.preco;
    return { item, p, v, preco: typeof preco === "number" && preco > 0 ? preco : null };
  }

  function desenhar() {
    const itens = ler();
    const linhas = itens.map(linhaDo).filter(Boolean);
    if (linhas.length !== itens.length) gravar(linhas.map((l) => l.item)); // tira o que saiu da loja

    if (!linhas.length) {
      caixa.dataset.estado = "vazio";
      caixa.innerHTML = '<div class="carrinho-vazio"><p>Seu carrinho está vazio.</p><a class="botao" href="/loja">Ver a loja</a></div>';
      return;
    }

    const subtotal = linhas.reduce((t, l) => t + (l.preco || 0) * l.item.q, 0);
    const semPreco = linhas.some((l) => !l.preco);
    const descricao = (l) => [l.v && l.v.nome, l.item.e].filter(Boolean).join(" · ");

    caixa.dataset.estado = "cheio";
    caixa.innerHTML = `
      <ul class="carrinho-lista">
        ${linhas.map((l, i) => `
        <li class="carrinho-item">
          <img src="${l.p.foto}" alt="" width="600" height="700" loading="lazy" />
          <div class="carrinho-item-texto">
            <a href="/loja/${l.p.slug}">${esc(l.p.nome)}</a>
            ${descricao(l) ? `<span class="carrinho-opcao">${esc(descricao(l))}</span>` : ""}
            <span class="carrinho-unitario">${l.preco ? reais.format(l.preco) + " cada" : "Preço em breve"}</span>
          </div>
          <div class="carrinho-qtd-controle" role="group" aria-label="Quantidade de ${esc(l.p.nome)}">
            <button type="button" data-acao="menos" data-i="${i}" aria-label="Diminuir">−</button>
            <span aria-live="polite">${l.item.q}</span>
            <button type="button" data-acao="mais" data-i="${i}" aria-label="Aumentar">+</button>
          </div>
          <strong class="carrinho-total-item">${l.preco ? reais.format(l.preco * l.item.q) : "—"}</strong>
          <button type="button" class="carrinho-remover" data-acao="remover" data-i="${i}" aria-label="Remover ${esc(l.p.nome)}">Remover</button>
        </li>`).join("")}
      </ul>
      <div class="carrinho-resumo">
        <p><span>Subtotal</span><strong>${reais.format(subtotal)}</strong></p>
        <p><span>Entrega</span><span>calculado no próximo passo</span></p>
        ${semPreco ? '<p class="aviso-preco">Há itens sem preço no site: eles não entram no subtotal.</p>' : ""}
        ${semPreco
          ? '<button type="button" class="botao" disabled>Finalizar compra</button><p class="aviso-preco">Tire do carrinho os itens sem preço para finalizar, ou envie tudo como orçamento.</p>'
          : '<a class="botao" href="/loja/checkout">Finalizar compra</a>'}
        <a class="link-seta" href="${linkOrcamento(linhas)}">Enviar este carrinho como pedido de orçamento →</a>
      </div>`;
  }

  function linkOrcamento(linhas) {
    const texto = linhas.map((l) => {
      const op = [l.v && l.v.nome, l.item.e].filter(Boolean).join(", ");
      return `${l.item.q}× ${l.p.nome}${op ? ` (${op})` : ""}`;
    }).join("; ");
    return "/orcamento?produto=Outro&item=" + encodeURIComponent(texto.slice(0, 1500));
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  caixa.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-acao]");
    if (!b) return;
    const itens = ler().filter((i) => linhaDo(i));
    const i = Number(b.dataset.i);
    if (!itens[i]) return;
    if (b.dataset.acao === "mais") itens[i].q = Math.min(99, itens[i].q + 1);
    if (b.dataset.acao === "menos") itens[i].q -= 1;
    if (b.dataset.acao === "remover" || itens[i].q < 1) itens.splice(i, 1);
    gravar(itens);
    desenhar();
  });

  fetch("/api/loja/produtos")
    .then((r) => r.json())
    .then((lista) => { catalogo = new Map(lista.map((p) => [p.slug, p])); desenhar(); })
    .catch(() => { caixa.innerHTML = '<p class="carrinho-vazio">Não foi possível carregar o carrinho. Atualize a página.</p>'; });
})();
