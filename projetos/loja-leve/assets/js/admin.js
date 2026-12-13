/* ==========================================================
   Painel da loja (/admin): pedidos e produtos.
   Fala só com /api/admin/... (src/admin/rotas.js e produtos.js).
   Na demonstração (body[data-vitrine]) os dados são exemplos e as
   alterações voltam com um aviso, sem salvar nada.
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
  const ANDAMENTO = {
    entrega: { separando: "Separando", enviado: "Saiu para entrega", entregue: "Entregue", cancelado: "Cancelado" },
    retirada: { separando: "Separando", enviado: "Pronto para retirar", entregue: "Retirado", cancelado: "Cancelado" },
  };
  const DIAS_RESPOSTA = Number(document.body.dataset.diasResposta || 5);
  const DIAS_DESISTENCIA = Number(document.body.dataset.diasDesistencia || 7);

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const precoTexto = (v) => (v === null || v === undefined ? "" : v.toFixed(2).replace(".", ","));

  async function api(caminho, opcoes = {}) {
    const r = await fetch("/api/admin/" + caminho, {
      ...opcoes,
      headers: opcoes.body ? { "Content-Type": "application/json" } : {},
      credentials: "same-origin",
    });
    const j = await r.json().catch(() => ({ ok: false, erro: "Resposta inválida do servidor." }));
    if (!r.ok || j.ok === false) {
      const e = new Error(j.erro || "Não foi possível carregar.");
      e.vitrine = Boolean(j.vitrine);
      throw e;
    }
    return j;
  }
  function aviso(el, texto, tipo) {
    el.textContent = texto || "";
    if (tipo) el.dataset.tipo = tipo; else delete el.dataset.tipo;
  }
  /** Erro de uma ação: na demonstração vira aviso neutro, não erro. */
  const avisoErro = (el, e) => aviso(el, e.message, e.vitrine ? "info" : "erro");

  // ------------------------------------------------------ resumo
  async function carregarResumo() {
    try {
      const r = await api("resumo");
      document.querySelectorAll("[data-resumo]").forEach((el) => {
        const v = r[el.dataset.resumo];
        el.textContent = el.dataset.resumo === "vendidoNoMes" ? REAIS.format(v) : v;
      });
      const alerta = $("#alerta-desistencias");
      alerta.hidden = !r.desistencias;
      if (r.desistencias) {
        $("#alerta-desistencias-texto").textContent = r.desistencias === 1
          ? `1 cliente pediu para desistir da compra. Responda em até ${DIAS_RESPOSTA} dias.`
          : `${r.desistencias} clientes pediram para desistir da compra. Responda em até ${DIAS_RESPOSTA} dias.`;
      }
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
          const meio = p.metodo ? MEIOS[p.metodo] || p.metodo : "";
          const modo = p.entregaModo === "retirada" ? "retirada" : "entrega";
          const entrega = p.andamento ? ANDAMENTO[modo][p.andamento] : (p.status === "pago" ? "A separar" : "–");
          return `<tr>
            <td><button type="button" class="link-pedido" data-id="${p.id}" aria-label="Abrir o pedido ${p.numero}">#${p.numero}</button>${p.desistenciaEm ? ` ${selo("Desistência", "erro")}` : ""}${p.demo ? ' <span class="selo-admin" data-tipo="teste">teste</span>' : ""}</td>
            <td>${DATA.format(p.criadoEm)}</td>
            <td>${esc(p.nome)}<small>${esc(p.cidade)}</small></td>
            <td class="numero">${REAIS.format(p.total)}${p.freteACombinar ? "<small>+ frete a combinar</small>" : ""}</td>
            <td>${selo(st, tipo)}<small>${esc(meio)}</small></td>
            <td>${esc(entrega)}${modo === "retirada" ? "<small>retirada na loja</small>" : ""}</td>
          </tr>`;
        }).join("");
      }
      aviso(statusPedidos, "");
    } catch (e) {
      corpo.innerHTML = "";
      aviso(statusPedidos, e.message, "erro");
    }
  }

  function escolherFiltro(nome) {
    document.querySelectorAll("[data-filtro]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.filtro === nome)));
    filtro = nome;
    carregarPedidos();
  }
  document.querySelectorAll("[data-filtro]").forEach((b) => b.addEventListener("click", () => escolherFiltro(b.dataset.filtro)));
  document.querySelectorAll("[data-ir-filtro]").forEach((b) => b.addEventListener("click", () => {
    abrirAba($("#aba-pedidos"));
    escolherFiltro(b.dataset.irFiltro);
    document.querySelector(`[data-filtro="${b.dataset.irFiltro}"]`).focus();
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

  function whatsDe(tel) {
    const d = String(tel || "").replace(/\D/g, "");
    if (d.length < 10) return null;
    return d.startsWith("55") ? d : "55" + d;
  }
  function linhaWhats(tel, nome) {
    const numero = whatsDe(tel);
    if (!numero) return esc(tel || "não informado");
    return `${esc(tel)} · <a href="https://wa.me/${numero}?text=${encodeURIComponent("Olá, " + nome.split(" ")[0] + "! Aqui é da loja, sobre o seu pedido.")}" target="_blank" rel="noopener">WhatsApp</a>`;
  }

  /** Caixa da desistência: quando foi, o prazo e o que fazer, com a confirmação pronta. */
  function caixaDesistencia(p) {
    const dias = Math.floor((p.desistenciaEm - (p.andamento === "entregue" && p.andamentoEm ? p.andamentoEm : p.desistenciaEm)) / 86400000);
    const prazo = p.andamento === "entregue" && p.andamentoEm
      ? (dias <= DIAS_DESISTENCIA ? `${dias} dia(s) depois da entrega, dentro do prazo de ${DIAS_DESISTENCIA} dias.` : `${dias} dias depois da entrega marcada no painel. Confira a data em que o cliente recebeu antes de responder.`)
      : "Antes de o pedido ser marcado como entregue.";
    const primeiro = p.nome.split(" ")[0];
    const mensagem = `Olá, ${primeiro}! Recebemos o seu pedido de desistência do pedido #${p.numero}. Vamos devolver ${REAIS.format(p.total)}, frete incluído, pelo mesmo meio de pagamento, e combinar a coleta do produto. Qualquer dúvida, é só responder.`;
    const numero = whatsDe(p.telefone);
    return `<div class="detalhe-desistencia" role="note">
      <h3>Desistência pedida em ${esc(DATA.format(p.desistenciaEm))}</h3>
      <p>${esc(prazo)} ${p.desistenciaMotivo ? `Motivo: “${esc(p.desistenciaMotivo)}”.` : "O cliente não informou motivo (não é obrigado)."}</p>
      <ol>
        <li>Confirme ao cliente em até ${DIAS_RESPOSTA} dias: <a href="mailto:${esc(p.email)}?subject=${encodeURIComponent(`Desistência do pedido #${p.numero}`)}&body=${encodeURIComponent(mensagem)}">por e-mail</a>${numero ? ` ou <a href="https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}" target="_blank" rel="noopener">pelo WhatsApp</a>` : ""}, com a mensagem pronta.</li>
        <li>Devolva o valor total, frete incluído, no Mercado Pago (na venda, “Devolver dinheiro”). O pedido muda para “Reembolsado” sozinho.</li>
        <li>Combine a coleta do produto, por conta da loja.</li>
        <li>Marque a entrega abaixo como “Cancelado”.</li>
      </ol>
    </div>`;
  }

  async function abrirPedido(id, botao) {
    quemAbriu = botao;
    aviso(statusDetalhe, "");
    $("#detalhe-conteudo").innerHTML = "<p>Carregando…</p>";
    if (!dialogo.open) dialogo.showModal();
    try {
      const { pedido: p, itens, eventos, andamentos } = await api("pedidos/" + id);
      pedidoAberto = p;
      $("#detalhe-titulo").textContent = `Pedido #${p.numero}${p.demo ? " (teste)" : ""}`;
      const [st, tipo] = STATUS[p.status] || [p.status, "espera"];
      const retirada = p.entregaModo === "retirada";
      $("#detalhe-conteudo").innerHTML = `
        <p class="detalhe-linha">${selo(st, tipo)} ${p.metodo ? esc(MEIOS[p.metodo] || p.metodo) : ""} · feito em ${DATA.format(p.criadoEm)}</p>
        ${p.desistenciaEm ? caixaDesistencia(p) : ""}
        <div class="detalhe-grade">
          <div>
            <h3>Itens</h3>
            <ul class="detalhe-itens">${itens.map((i) => `<li><span>${i.quantidade}× ${esc(i.nome)}${[i.variacao, i.escolha].filter(Boolean).length ? `<small>${esc([i.variacao, i.escolha].filter(Boolean).join(" · "))}</small>` : ""}</span><strong>${REAIS.format(i.preco * i.quantidade)}</strong></li>`).join("")}</ul>
            <p class="detalhe-total"><span>${retirada ? "Retirada" : "Frete"}</span><span>${retirada ? "grátis" : (p.frete === null ? "a combinar" : (p.frete === 0 ? "grátis" : REAIS.format(p.frete)))}</span></p>
            <p class="detalhe-total"><span>Total</span><strong>${REAIS.format(p.total)}</strong></p>
          </div>
          <div>
            <h3>Cliente</h3>
            <p>${esc(p.nome)}<br /><a href="mailto:${esc(p.email)}">${esc(p.email)}</a><br />${linhaWhats(p.telefone, p.nome)}</p>
            <h3>${retirada ? "Retirada na loja" : "Entrega"}</h3>
            <p>${retirada ? esc(p.entregaDetalhe || "Na loja") : `${esc(p.endereco)}<br />CEP ${esc(String(p.cep || "").replace(/^(\d{5})(\d{3})$/, "$1-$2"))}${p.entregaDetalhe ? `<br /><small>${esc(p.entregaDetalhe)}</small>` : ""}`}</p>
            ${p.observacao ? `<h3>Observação do cliente</h3><p>${esc(p.observacao)}</p>` : ""}
            ${p.link ? `<h3>Página do pedido</h3><p class="detalhe-link"><span>Mande ao cliente: é por ela que ele acompanha e pode desistir.</span> <button type="button" class="botao botao-secundario botao-pequeno" data-copiar="${esc(p.link)}">Copiar link</button></p>` : ""}
          </div>
        </div>
        ${eventos.length ? `<details class="detalhe-eventos"><summary>Histórico do pagamento (${eventos.length})</summary><ul>${eventos.map((e) => `<li>${DATA.format(e.criado_em)} · ${esc(e.origem)} · ${esc(e.status)}${e.detalhe ? ` · ${esc(e.detalhe)}` : ""}</li>`).join("")}</ul></details>` : ""}`;
      // Nomes dos passos conforme o pedido: entrega ou retirada
      formAndamento.andamento.querySelectorAll("option[value]").forEach((o) => { if (o.value && andamentos && andamentos[o.value]) o.textContent = andamentos[o.value]; });
      formAndamento.andamento.value = p.andamento || "";
      formAndamento.nota.value = p.nota || "";
    } catch (e) {
      $("#detalhe-conteudo").innerHTML = "";
      aviso(statusDetalhe, e.message, "erro");
    }
  }

  $("#detalhe-conteudo").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copiar]");
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copiar); b.textContent = "Copiado!"; } catch (err) { prompt("Copie o link:", b.dataset.copiar); }
  });
  corpo.addEventListener("click", (e) => {
    const b = e.target.closest(".link-pedido");
    if (b) abrirPedido(b.dataset.id, b);
  });
  $("#detalhe-fechar").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) dialogo.close(); });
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
      avisoErro(statusDetalhe, err);
    } finally {
      botao.disabled = false;
    }
  });

  // ------------------------------------------------------ produtos: lista
  let produtosCarregados = false;
  let dadosProdutos = null;
  const listaProdutos = $("#lista-produtos");
  const statusProdutos = $("#produtos-status");

  function campoPreco(id, rotulo, valor, original) {
    const dif = original !== null && original !== undefined && valor !== original;
    return `<label class="campo-preco" for="${id}"><span>${esc(rotulo)}</span>
      <span class="campo-preco-entrada"><span aria-hidden="true">R$</span><input id="${id}" type="text" inputmode="decimal" value="${precoTexto(valor)}" autocomplete="off" aria-describedby="${id}-orig" /></span>
      <small id="${id}-orig">${original === null || original === undefined ? (valor === null || valor === undefined ? "sem preço" : "preço atual") : (dif ? "original " : "") + REAIS.format(original)}</small></label>`;
  }

  function linhaProduto(p) {
    const precos = p.tipo !== "venda"
      ? `<p class="admin-sob-medida">Sob medida: vai para o orçamento, sem preço.</p>`
      : p.variacoes
        ? p.variacoes.map((v) => campoPreco(`preco-${p.slug}-${v.id}`, v.nome, v.preco, v.precoOriginal)).join("")
        : campoPreco(`preco-${p.slug}`, "Preço", p.preco, p.precoOriginal);
    const selos = (p.novo ? ' <span class="selo-admin" data-tipo="ok">novo</span>' : "") + (p.ajustado && !p.novo ? ' <span class="selo-admin" data-tipo="espera">ajustado</span>' : "");
    return `<li class="admin-produto${p.ativo ? "" : " desligado"}" data-slug="${p.slug}">
      <img class="admin-produto-foto" src="${esc(p.foto)}" alt="" width="64" height="64" loading="lazy" />
      <div class="admin-produto-corpo">
        <div class="admin-produto-topo">
          <h4>${esc(p.nome)}${selos}</h4>
          <label class="interruptor"><input type="checkbox" ${p.ativo ? "checked" : ""} data-acao="ativo" /> <span>${p.ativo ? "Na loja" : "Fora da loja"}</span></label>
        </div>
        <div class="admin-precos">${precos}</div>
        <div class="admin-produto-acoes">
          ${p.tipo === "venda" ? '<button type="button" class="botao botao-pequeno" data-acao="salvar">Salvar preços</button>' : ""}
          <button type="button" class="botao botao-secundario botao-pequeno" data-acao="editar" aria-label="Editar ${esc(p.nome)}">Editar</button>
          ${p.ajustado && !p.novo ? '<button type="button" class="botao botao-secundario botao-pequeno" data-acao="original">Voltar ao original</button>' : ""}
          ${p.novo ? `<button type="button" class="botao botao-secundario botao-pequeno" data-acao="excluir" aria-label="Excluir ${esc(p.nome)}">Excluir</button>` : ""}
          <a href="/loja/${p.slug}" target="_blank" rel="noopener" class="link-seta">Ver na loja</a>
        </div>
      </div>
    </li>`;
  }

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

  /** Troca o produto na lista (ou acrescenta, se for novo) e devolve o item da tela. */
  function trocarProduto(novo) {
    const i = dadosProdutos.produtos.findIndex((p) => p.slug === novo.slug);
    const mudouCategoria = i >= 0 && dadosProdutos.produtos[i].categoria !== novo.categoria;
    if (i >= 0) dadosProdutos.produtos[i] = novo; else dadosProdutos.produtos.push(novo);
    const li = listaProdutos.querySelector(`[data-slug="${novo.slug}"]`);
    if (!li || mudouCategoria) {
      desenharProdutos();
    } else {
      const tmp = document.createElement("ul");
      tmp.innerHTML = linhaProduto(novo);
      li.replaceWith(tmp.firstElementChild);
    }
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
      avisoErro(statusProdutos, err);
    }
  });

  listaProdutos.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-acao]");
    if (!b) return;
    const li = b.closest("[data-slug]");
    const slug = li.dataset.slug;
    const p = dadosProdutos.produtos.find((x) => x.slug === slug);
    if (b.dataset.acao === "editar") return abrirEditor(p, b);
    if (b.dataset.acao === "excluir" && !confirm(`Excluir "${p.nome}" da loja? As fotos dele também são apagadas.`)) return;
    b.disabled = true;
    try {
      let resposta;
      if (b.dataset.acao === "original") {
        resposta = await api(`produtos/${slug}/original`, { method: "POST", body: "{}" });
      } else if (b.dataset.acao === "excluir") {
        await api(`produtos/${slug}/excluir`, { method: "POST", body: "{}" });
        dadosProdutos.produtos = dadosProdutos.produtos.filter((x) => x.slug !== slug);
        desenharProdutos();
        $("#novo-produto").focus();
        aviso(statusProdutos, `${p.nome}: excluído.`, "ok");
        return;
      } else {
        const valor = (id) => li.querySelector("#" + CSS.escape(id)).value.trim();
        const corpoPreco = p.variacoes
          ? { variacoes: Object.fromEntries(p.variacoes.map((v) => [v.id, valor(`preco-${slug}-${v.id}`)])) }
          : { preco: valor(`preco-${slug}`) };
        resposta = await api("produtos/" + slug, { method: "POST", body: JSON.stringify(corpoPreco) });
      }
      const novo = trocarProduto(resposta.produto);
      (novo.querySelector('[data-acao="salvar"]') || novo.querySelector('[data-acao="editar"]')).focus();
      aviso(statusProdutos, `${resposta.produto.nome}: ${b.dataset.acao === "original" ? "voltou ao original" : "preços salvos"}.`, "ok");
    } catch (err) {
      b.disabled = false;
      avisoErro(statusProdutos, err);
    }
  });

  // ------------------------------------------------------ produtos: editor
  const editor = $("#produto-editor");
  const formProduto = $("#form-produto");
  const statusEditor = $("#editor-status");
  const listaOpcoes = $("#pr-variacoes");
  let emEdicao = null; // produto aberto (null = novo)
  let quemAbriuEditor = null;
  let contadorOpcao = 0;

  function linhaOpcao(v = {}) {
    const n = contadorOpcao++;
    const li = document.createElement("li");
    li.className = "pr-variacao";
    if (v.id) li.dataset.id = v.id;
    li.innerHTML = `<div class="campo"><label for="pv-nome-${n}">Opção</label><input id="pv-nome-${n}" class="pv-nome" type="text" maxlength="60" value="${esc(v.nome || "")}" placeholder="Ex.: M · 40 × 25 cm" /></div>
      <div class="campo"><label for="pv-preco-${n}">Preço (R$)</label><input id="pv-preco-${n}" class="pv-preco" type="text" inputmode="decimal" autocomplete="off" value="${precoTexto(v.preco ?? null)}" /></div>
      <button type="button" class="botao botao-secundario botao-pequeno pv-remover">Remover<span class="so-leitor"> a opção ${esc(v.nome || "nova")}</span></button>`;
    return li;
  }

  function atualizarTipo() {
    const venda = formProduto.tipo.value === "venda";
    $("#pr-venda").hidden = !venda;
    const temOpcoes = listaOpcoes.children.length > 0;
    $("#pr-preco-campo").hidden = temOpcoes;
  }

  function desenharFotos() {
    const p = emEdicao;
    const ajuda = $("#pr-fotos-ajuda");
    const lista = $("#pr-fotos-lista");
    const formFoto = $("#form-foto");
    if (!p) {
      ajuda.textContent = "Salve o produto para enviar as fotos.";
      lista.innerHTML = "";
      formFoto.hidden = true;
      return;
    }
    formFoto.hidden = p.fotos.length >= (dadosProdutos.maxFotos || 6);
    ajuda.textContent = p.fotos.length
      ? `A primeira foto aparece na lista da loja. Até ${dadosProdutos.maxFotos || 6} fotos.`
      : "Sem foto enviada pelo painel: a loja mostra a foto do catálogo (ou o marcador de lugar). A foto é reduzida no seu navegador antes de enviar.";
    lista.innerHTML = p.fotos.map((f, i) => `<li>
      <img src="${esc(f.url)}" alt="${esc(f.alt || p.nome)}" width="120" height="120" />
      <div class="pr-foto-acoes">
        ${i === 0 ? '<span class="selo-admin" data-tipo="ok">principal</span>' : `<button type="button" class="botao botao-secundario botao-pequeno" data-foto="${f.id}" data-acao-foto="principal">Tornar principal<span class="so-leitor">: ${esc(f.alt || "foto " + (i + 1))}</span></button>`}
        <button type="button" class="botao botao-secundario botao-pequeno" data-foto="${f.id}" data-acao-foto="apagar">Apagar<span class="so-leitor"> a foto ${esc(f.alt || String(i + 1))}</span></button>
      </div>
    </li>`).join("");
  }

  function abrirEditor(p, botao) {
    emEdicao = p || null;
    quemAbriuEditor = botao;
    aviso(statusEditor, "");
    aviso($("#foto-status"), "");
    $("#editor-titulo").textContent = p ? `Editar: ${p.nome}` : "Novo produto";
    formProduto.nome.value = p ? p.nome : "";
    formProduto.categoria.value = p ? p.categoria : dadosProdutos.categorias[0].slug;
    formProduto.tipo.value = p ? p.tipo : "venda";
    formProduto.resumo.value = p ? p.resumo : "";
    formProduto.itens.value = p ? p.itens.join("\n") : "";
    formProduto.nota.value = p ? p.nota : "";
    formProduto.sku.value = p ? p.sku : "";
    formProduto.preco.value = p ? precoTexto(p.preco) : "";
    formProduto.rotuloVariacao.value = p && p.rotuloVariacao ? p.rotuloVariacao : "";
    listaOpcoes.innerHTML = "";
    (p && p.variacoes ? p.variacoes : []).forEach((v) => listaOpcoes.appendChild(linhaOpcao(v)));
    $("#pr-escolha-nome").value = p && p.escolhas ? p.escolhas.nome : "";
    $("#pr-escolha-valores").value = p && p.escolhas ? p.escolhas.valores.join("\n") : "";
    $("#pr-foto-arquivo").value = "";
    $("#pr-foto-alt").value = "";
    atualizarTipo();
    desenharFotos();
    if (!editor.open) editor.showModal();
    formProduto.nome.focus();
  }

  $("#novo-produto").addEventListener("click", (e) => {
    if (!dadosProdutos) return;
    abrirEditor(null, e.currentTarget);
  });
  $("#editor-fechar").addEventListener("click", () => editor.close());
  editor.addEventListener("close", () => {
    const alvo = quemAbriuEditor && document.contains(quemAbriuEditor) ? quemAbriuEditor : $("#novo-produto");
    alvo.focus();
  });
  formProduto.querySelectorAll('input[name="tipo"]').forEach((r) => r.addEventListener("change", atualizarTipo));
  $("#pr-mais-opcao").addEventListener("click", () => {
    const li = linhaOpcao();
    listaOpcoes.appendChild(li);
    atualizarTipo();
    li.querySelector(".pv-nome").focus();
  });
  listaOpcoes.addEventListener("click", (e) => {
    const b = e.target.closest(".pv-remover");
    if (!b) return;
    const li = b.closest("li");
    const vizinho = li.nextElementSibling || li.previousElementSibling;
    li.remove();
    atualizarTipo();
    (vizinho ? vizinho.querySelector(".pv-nome") : $("#pr-mais-opcao")).focus();
  });

  formProduto.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!formProduto.reportValidity()) return;
    const botao = formProduto.querySelector('button[type="submit"]');
    const dados = {
      nome: formProduto.nome.value,
      categoria: formProduto.categoria.value,
      tipo: formProduto.tipo.value,
      resumo: formProduto.resumo.value,
      itens: formProduto.itens.value.split("\n"),
      nota: formProduto.nota.value,
      sku: formProduto.sku.value,
      preco: formProduto.preco.value,
      rotuloVariacao: formProduto.rotuloVariacao.value,
      variacoes: Array.from(listaOpcoes.children).map((li) => ({ id: li.dataset.id || null, nome: li.querySelector(".pv-nome").value, preco: li.querySelector(".pv-preco").value })),
      escolhas: { nome: $("#pr-escolha-nome").value, valores: $("#pr-escolha-valores").value.split("\n") },
    };
    botao.disabled = true;
    aviso(statusEditor, "Salvando…");
    try {
      const caminho = emEdicao ? `produtos/${emEdicao.slug}/dados` : "produtos/novo";
      const { produto } = await api(caminho, { method: "POST", body: JSON.stringify(dados) });
      const eraNovo = !emEdicao;
      emEdicao = produto;
      trocarProduto(produto);
      quemAbriuEditor = listaProdutos.querySelector(`[data-slug="${produto.slug}"] [data-acao="editar"]`);
      $("#editor-titulo").textContent = `Editar: ${produto.nome}`;
      // ids das opções novas: os próximos salvamentos mantêm a mesma opção
      listaOpcoes.innerHTML = "";
      (produto.variacoes || []).forEach((v) => listaOpcoes.appendChild(linhaOpcao(v)));
      atualizarTipo();
      desenharFotos();
      aviso(statusEditor, eraNovo ? "Produto criado e já na loja. Agora você pode enviar as fotos." : "Produto salvo.", "ok");
      aviso(statusProdutos, `${produto.nome}: ${eraNovo ? "criado" : "salvo"}.`, "ok");
    } catch (err) {
      avisoErro(statusEditor, err);
    } finally {
      botao.disabled = false;
    }
  });

  // ------------------------------------------------------ fotos
  /** Reduz a foto no navegador: lado maior com até `lado` px, WebP (ou JPEG se o navegador não fizer WebP). */
  async function reduzir(arquivo, lado) {
    const img = await createImageBitmap(arquivo);
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.width * escala);
    tela.height = Math.round(img.height * escala);
    const ctx = tela.getContext("2d");
    ctx.fillStyle = "#fff"; // PNG com fundo transparente fica com fundo branco, como na loja
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    const comoBlob = (tipo, q) => new Promise((ok) => tela.toBlob(ok, tipo, q));
    let blob = await comoBlob("image/webp", 0.82);
    if (!blob || blob.type !== "image/webp") blob = await comoBlob("image/jpeg", 0.85);
    return new Promise((ok, falha) => {
      const leitor = new FileReader();
      leitor.onload = () => ok(String(leitor.result).split(",")[1]);
      leitor.onerror = falha;
      leitor.readAsDataURL(blob);
    });
  }

  $("#form-foto").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("#foto-status");
    const arquivo = $("#pr-foto-arquivo").files[0];
    if (!emEdicao) return;
    if (!arquivo) { aviso(status, "Escolha o arquivo da foto.", "erro"); $("#pr-foto-arquivo").focus(); return; }
    if (!/^image\/(jpeg|png|webp)$/.test(arquivo.type)) { aviso(status, "Use uma foto JPG, PNG ou WebP.", "erro"); return; }
    const botao = e.currentTarget.querySelector("button");
    botao.disabled = true;
    aviso(status, "Preparando a foto…");
    try {
      const [p600, p1400] = await Promise.all([reduzir(arquivo, 600), reduzir(arquivo, 1400)]);
      aviso(status, "Enviando…");
      const { produto } = await api(`produtos/${emEdicao.slug}/fotos`, { method: "POST", body: JSON.stringify({ alt: $("#pr-foto-alt").value, p600, p1400 }) });
      emEdicao = produto;
      trocarProduto(produto);
      $("#pr-foto-arquivo").value = "";
      $("#pr-foto-alt").value = "";
      desenharFotos();
      aviso(status, "Foto enviada.", "ok");
    } catch (err) {
      avisoErro(status, err.name === "InvalidStateError" || err.name === "EncodingError" ? new Error("Não foi possível abrir esta foto. Tente outro arquivo.") : err);
    } finally {
      botao.disabled = false;
    }
  });

  $("#pr-fotos-lista").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-acao-foto]");
    if (!b) return;
    const status = $("#foto-status");
    if (b.dataset.acaoFoto === "apagar" && !confirm("Apagar esta foto?")) return;
    b.disabled = true;
    try {
      const { produto } = await api(`fotos/${b.dataset.foto}/${b.dataset.acaoFoto}`, { method: "POST", body: "{}" });
      emEdicao = produto;
      trocarProduto(produto);
      desenharFotos();
      aviso(status, b.dataset.acaoFoto === "apagar" ? "Foto apagada." : "Foto principal trocada.", "ok");
      ($("#pr-fotos-lista button") || $("#pr-foto-arquivo")).focus();
    } catch (err) {
      b.disabled = false;
      avisoErro(status, err);
    }
  });

  carregarResumo();
  carregarPedidos();
})();
