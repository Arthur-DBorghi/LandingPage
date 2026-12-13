/* ==========================================================
   Painel da loja (/admin): pedidos e produtos.
   Fala só com /api/admin/... (src/admin/rotas.js).
   ========================================================== */
(function () {
  const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const DATA = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const STATUS = {
    aguardando_pagamento: ["Aguardando", "espera"],
    pago: ["Pago", "ok"],
    recusado: ["Recusado", "erro"],
    cancelado: ["Cancelado", "erro"],
    reembolsado: ["Reembolsado", "erro"],
  };
  const MEIOS = { pix: "Pix", credit_card: "Cartão", debit_card: "Débito", boleto: "Boleto", bolbradesco: "Boleto", pec: "Lotérica" };
  const ANDAMENTO = { separando: "Separando", enviado: "Saiu para entrega", entregue: "Entregue", cancelado: "Cancelado" };

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  async function api(caminho, opcoes = {}) {
    const r = await fetch("/api/admin/" + caminho, {
      ...opcoes,
      headers: opcoes.body ? { "Content-Type": "application/json" } : {},
      credentials: "same-origin",
    });
    const j = await r.json().catch(() => ({ ok: false, erro: "Resposta inválida do servidor." }));
    if (!r.ok || j.ok === false) throw new Error(j.erro || "Não foi possível carregar.");
    return j;
  }
  function aviso(el, texto, tipo) {
    el.textContent = texto || "";
    if (tipo) el.dataset.tipo = tipo; else delete el.dataset.tipo;
  }

  // ------------------------------------------------------ resumo
  async function carregarResumo() {
    try {
      const r = await api("resumo");
      document.querySelectorAll("[data-resumo]").forEach((el) => {
        const v = r[el.dataset.resumo];
        el.textContent = el.dataset.resumo === "vendidoNoMes" ? REAIS.format(v) : v;
      });
    } catch (e) { /* o aviso aparece na lista */ }
  }

  // ------------------------------------------------------ abas
  const abas = Array.from(document.querySelectorAll('[role="tab"]'));
  function abrirAba(aba, foco) {
    abas.forEach((a) => {
      const sel = a === aba;
      a.setAttribute("aria-selected", String(sel));
      a.tabIndex = sel ? 0 : -1;
      document.getElementById(a.getAttribute("aria-controls")).hidden = !sel;
    });
    if (foco) aba.focus();
    if (aba.id === "aba-produtos" && !produtosCarregados) carregarProdutos();
  }
  abas.forEach((a, i) => {
    a.addEventListener("click", () => abrirAba(a));
    a.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      abrirAba(abas[(i + (e.key === "ArrowRight" ? 1 : abas.length - 1)) % abas.length], true);
    });
  });

  // ------------------------------------------------------ pedidos
  let filtro = "enviar";
  let busca = "";
  const corpo = $("#lista-pedidos");
  const statusPedidos = $("#pedidos-status");
  const csv = $("#baixar-csv");

  function selo(texto, tipo) {
    return `<span class="selo-admin" data-tipo="${tipo}">${esc(texto)}</span>`;
  }

  async function carregarPedidos() {
    const q = new URLSearchParams({ filtro, busca });
    csv.href = "/api/admin/pedidos.csv?" + q;
    try {
      const { pedidos } = await api("pedidos?" + q);
      if (!pedidos.length) {
        corpo.innerHTML = `<tr><td colspan="6">${busca ? "Nenhum pedido encontrado." : "Nenhum pedido aqui por enquanto."}</td></tr>`;
      } else {
        corpo.innerHTML = pedidos.map((p) => {
          const [st, tipo] = STATUS[p.status] || [p.status, "espera"];
          const meio = p.metodo ? ` · ${MEIOS[p.metodo] || p.metodo}` : "";
          const entrega = p.andamento ? ANDAMENTO[p.andamento] : (p.status === "pago" ? "A separar" : "–");
          return `<tr>
            <td><button type="button" class="link-pedido" data-id="${p.id}" aria-label="Abrir o pedido ${p.numero}">#${p.numero}</button>${p.demo ? ' <span class="selo-admin" data-tipo="teste">teste</span>' : ""}</td>
            <td>${DATA.format(p.criadoEm)}</td>
            <td>${esc(p.nome)}<small>${esc(p.cidade)}</small></td>
            <td class="numero">${REAIS.format(p.total)}${p.freteACombinar ? "<small>+ frete a combinar</small>" : ""}</td>
            <td>${selo(st, tipo)}<small>${esc(meio.replace(" · ", ""))}</small></td>
            <td>${esc(entrega)}</td>
          </tr>`;
        }).join("");
      }
      aviso(statusPedidos, "");
    } catch (e) {
      corpo.innerHTML = "";
      aviso(statusPedidos, e.message, "erro");
    }
  }

  document.querySelectorAll("[data-filtro]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    filtro = b.dataset.filtro;
    carregarPedidos();
  }));
  let espera;
  $("#busca").addEventListener("input", (e) => {
    clearTimeout(espera);
    espera = setTimeout(() => { busca = e.target.value.trim(); carregarPedidos(); }, 300);
  });

  // ------------------------------------------------------ detalhe do pedido
  const dialogo = $("#pedido-detalhe");
  const formAndamento = $("#form-andamento");
  const statusDetalhe = $("#detalhe-status");
  let pedidoAberto = null;
  let quemAbriu = null;

  function linhaWhats(tel, nome) {
    const d = String(tel || "").replace(/\D/g, "");
    if (d.length < 10) return esc(tel || "não informado");
    const numero = d.startsWith("55") ? d : "55" + d;
    return `${esc(tel)} · <a href="https://wa.me/${numero}?text=${encodeURIComponent("Olá, " + nome.split(" ")[0] + "! Aqui é da loja, sobre o seu pedido.")}" target="_blank" rel="noopener">WhatsApp</a>`;
  }

  async function abrirPedido(id, botao) {
    quemAbriu = botao;
    aviso(statusDetalhe, "");
    $("#detalhe-conteudo").innerHTML = "<p>Carregando…</p>";
    if (!dialogo.open) dialogo.showModal();
    try {
      const { pedido: p, itens, eventos } = await api("pedidos/" + id);
      pedidoAberto = p;
      $("#detalhe-titulo").textContent = `Pedido #${p.numero}${p.demo ? " (teste)" : ""}`;
      const [st, tipo] = STATUS[p.status] || [p.status, "espera"];
      $("#detalhe-conteudo").innerHTML = `
        <p class="detalhe-linha">${selo(st, tipo)} ${p.metodo ? esc(MEIOS[p.metodo] || p.metodo) : ""} · feito em ${DATA.format(p.criadoEm)}</p>
        <div class="detalhe-grade">
          <div>
            <h3>Itens</h3>
            <ul class="detalhe-itens">${itens.map((i) => `<li><span>${i.quantidade}× ${esc(i.nome)}${[i.variacao, i.escolha].filter(Boolean).length ? `<small>${esc([i.variacao, i.escolha].filter(Boolean).join(" · "))}</small>` : ""}</span><strong>${REAIS.format(i.preco * i.quantidade)}</strong></li>`).join("")}</ul>
            <p class="detalhe-total"><span>Frete</span><span>${p.frete === null ? "a combinar" : REAIS.format(p.frete)}</span></p>
            <p class="detalhe-total"><span>Total</span><strong>${REAIS.format(p.total)}</strong></p>
          </div>
          <div>
            <h3>Cliente</h3>
            <p>${esc(p.nome)}<br /><a href="mailto:${esc(p.email)}">${esc(p.email)}</a><br />${linhaWhats(p.telefone, p.nome)}</p>
            <h3>Entrega</h3>
            <p>${esc(p.endereco)}<br />CEP ${esc(p.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2"))}</p>
            ${p.observacao ? `<h3>Observação do cliente</h3><p>${esc(p.observacao)}</p>` : ""}
          </div>
        </div>
        ${eventos.length ? `<details class="detalhe-eventos"><summary>Histórico do pagamento (${eventos.length})</summary><ul>${eventos.map((e) => `<li>${DATA.format(e.criado_em)} · ${esc(e.origem)} · ${esc(e.status)}${e.detalhe ? ` · ${esc(e.detalhe)}` : ""}</li>`).join("")}</ul></details>` : ""}`;
      formAndamento.andamento.value = p.andamento || "";
      formAndamento.nota.value = p.nota || "";
    } catch (e) {
      $("#detalhe-conteudo").innerHTML = "";
      aviso(statusDetalhe, e.message, "erro");
    }
  }

  corpo.addEventListener("click", (e) => {
    const b = e.target.closest(".link-pedido");
    if (b) abrirPedido(b.dataset.id, b);
  });
  function fechar() {
    dialogo.close();
  }
  $("#detalhe-fechar").addEventListener("click", fechar);
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) fechar(); });
  dialogo.addEventListener("close", () => { if (quemAbriu) quemAbriu.focus(); });

  formAndamento.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pedidoAberto) return;
    const botao = formAndamento.querySelector("button");
    botao.disabled = true;
    aviso(statusDetalhe, "Salvando…");
    try {
      await api("pedidos/" + pedidoAberto.id, { method: "POST", body: JSON.stringify({ andamento: formAndamento.andamento.value, nota: formAndamento.nota.value }) });
      aviso(statusDetalhe, "Salvo.", "ok");
      carregarPedidos();
      carregarResumo();
    } catch (err) {
      aviso(statusDetalhe, err.message, "erro");
    } finally {
      botao.disabled = false;
    }
  });

  // ------------------------------------------------------ produtos
  let produtosCarregados = false;
  const listaProdutos = $("#lista-produtos");
  const statusProdutos = $("#produtos-status");

  function campoPreco(id, rotulo, valor, original) {
    const dif = original !== null && original !== undefined && valor !== original;
    return `<label class="campo-preco" for="${id}"><span>${esc(rotulo)}</span>
      <span class="campo-preco-entrada"><span aria-hidden="true">R$</span><input id="${id}" type="text" inputmode="decimal" value="${valor === null || valor === undefined ? "" : String(valor.toFixed(2)).replace(".", ",")}" data-original="${original ?? ""}" autocomplete="off" aria-describedby="${id}-orig" /></span>
      <small id="${id}-orig">${original === null || original === undefined ? "sem preço no catálogo" : (dif ? "original " : "") + REAIS.format(original)}</small></label>`;
  }

  function linhaProduto(p) {
    const precos = p.tipo !== "venda"
      ? `<p class="admin-sob-medida">Sob medida: vai para o orçamento, sem preço.</p>`
      : p.variacoes
        ? p.variacoes.map((v) => campoPreco(`preco-${p.slug}-${v.id}`, v.nome, v.preco, v.precoOriginal)).join("")
        : campoPreco(`preco-${p.slug}`, "Preço", p.preco, p.precoOriginal);
    return `<li class="admin-produto${p.ativo ? "" : " desligado"}" data-slug="${p.slug}">
      <div class="admin-produto-topo">
        <h4>${esc(p.nome)}${p.ajustado ? ' <span class="selo-admin" data-tipo="espera">ajustado</span>' : ""}</h4>
        <label class="interruptor"><input type="checkbox" ${p.ativo ? "checked" : ""} data-acao="ativo" /> <span>${p.ativo ? "Na loja" : "Fora da loja"}</span></label>
      </div>
      <div class="admin-precos">${precos}</div>
      <div class="admin-produto-acoes">
        ${p.tipo === "venda" ? '<button type="button" class="botao botao-pequeno" data-acao="salvar">Salvar preços</button>' : ""}
        ${p.ajustado ? '<button type="button" class="botao botao-secundario botao-pequeno" data-acao="original">Voltar ao original</button>' : ""}
        <a href="/loja/${p.slug}" target="_blank" rel="noopener" class="link-seta">Ver na loja</a>
      </div>
    </li>`;
  }

  let dadosProdutos = null;
  function desenharProdutos() {
    const { categorias, produtos } = dadosProdutos;
    listaProdutos.innerHTML = categorias.map((c) => {
      const itens = produtos.filter((p) => p.categoria === c.slug);
      if (!itens.length) return "";
      return `<section class="admin-categoria" aria-labelledby="cat-${c.slug}"><h3 id="cat-${c.slug}">${esc(c.nome)}</h3><ul>${itens.map(linhaProduto).join("")}</ul></section>`;
    }).join("");
  }

  async function carregarProdutos() {
    try {
      dadosProdutos = await api("produtos");
      produtosCarregados = true;
      desenharProdutos();
    } catch (e) {
      listaProdutos.innerHTML = "";
      aviso(statusProdutos, e.message, "erro");
    }
  }

  function trocarProduto(novo) {
    const i = dadosProdutos.produtos.findIndex((p) => p.slug === novo.slug);
    dadosProdutos.produtos[i] = novo;
    const li = listaProdutos.querySelector(`[data-slug="${novo.slug}"]`);
    const tmp = document.createElement("ul");
    tmp.innerHTML = linhaProduto(novo);
    li.replaceWith(tmp.firstElementChild);
    return listaProdutos.querySelector(`[data-slug="${novo.slug}"]`);
  }

  listaProdutos.addEventListener("change", async (e) => {
    const chk = e.target.closest('[data-acao="ativo"]');
    if (!chk) return;
    const li = chk.closest("[data-slug]");
    chk.disabled = true;
    try {
      const { produto } = await api("produtos/" + li.dataset.slug, { method: "POST", body: JSON.stringify({ ativo: chk.checked }) });
      const novo = trocarProduto(produto);
      novo.querySelector('[data-acao="ativo"]').focus();
      aviso(statusProdutos, `${produto.nome}: ${produto.ativo ? "voltou para a loja" : "saiu da loja"}.`, "ok");
    } catch (err) {
      chk.checked = !chk.checked;
      chk.disabled = false;
      aviso(statusProdutos, err.message, "erro");
    }
  });

  listaProdutos.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-acao]");
    if (!b) return;
    const li = b.closest("[data-slug]");
    const slug = li.dataset.slug;
    const p = dadosProdutos.produtos.find((x) => x.slug === slug);
    b.disabled = true;
    try {
      let resposta;
      if (b.dataset.acao === "original") {
        resposta = await api(`produtos/${slug}/original`, { method: "POST", body: "{}" });
      } else {
        const valor = (id) => li.querySelector("#" + CSS.escape(id)).value.trim();
        const corpo = p.variacoes
          ? { variacoes: Object.fromEntries(p.variacoes.map((v) => [v.id, valor(`preco-${slug}-${v.id}`)])) }
          : { preco: valor(`preco-${slug}`) };
        resposta = await api("produtos/" + slug, { method: "POST", body: JSON.stringify(corpo) });
      }
      const novo = trocarProduto(resposta.produto);
      (novo.querySelector('[data-acao="salvar"]') || novo.querySelector('[data-acao="ativo"]')).focus();
      aviso(statusProdutos, `${resposta.produto.nome}: ${b.dataset.acao === "original" ? "voltou ao original" : "preços salvos"}.`, "ok");
    } catch (err) {
      b.disabled = false;
      aviso(statusProdutos, err.message, "erro");
    }
  });

  carregarResumo();
  carregarPedidos();
})();
