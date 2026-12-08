/* ==========================================================
   Comportamento comum dos modelos de demonstração.
   - Coloca a faixa "modelo de demonstração" no topo.
   - Todo elemento com data-whats="mensagem" abre uma janela
     mostrando a mensagem que iria para o WhatsApp do negócio.
   - Implementa window.enviarWhats(msg), a função única que as
     vitrines chamam para mandar uma mensagem (formulários etc.).
   Na página de um cliente este arquivo sai e entra o whats.js,
   que implementa a mesma função abrindo o WhatsApp de verdade
   (a ferramenta ferramentas/novo-cliente faz essa troca).
   ========================================================== */

(function () {
  const modelo = document.body.dataset.modelo || "";
  const plano = document.body.dataset.plano || ""; // "site" nas versões de 5 páginas
  const linkOrcamento = "../../orcamento.html?modelo=" + encodeURIComponent(modelo) +
    (plano ? "&plano=" + encodeURIComponent(plano) : "");

  // ---------- Fundo fixo pela URL (?fundo=fixo ou ?fundo=normal) ----------
  // O portfólio usa isso para mostrar qualquer modelo com o fundo parado.
  const fundo = new URLSearchParams(location.search).get("fundo");
  if (fundo === "fixo") {
    document.body.dataset.fundo = "fixo";
    if (!document.querySelector('link[href$="variacoes.css"]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "../comum/variacoes.css";
      document.head.appendChild(css);
    }
  } else if (fundo === "normal") {
    delete document.body.dataset.fundo;
  }
  // Mantém as escolhas de teste (?fundo, ?festa, ?data) ao trocar de página no site completo
  const manter = new URLSearchParams();
  for (const nome of ["fundo", "festa", "data"]) {
    const valor = new URLSearchParams(location.search).get(nome);
    if (valor) manter.set(nome, valor);
  }
  if (String(manter)) {
    document.addEventListener("DOMContentLoaded", () => {
      document.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute("href");
        if (!/^[\w-]+\.html(#.*)?$/.test(href)) return;
        const [pagina, ancora] = href.split("#");
        a.setAttribute("href", pagina + "?" + manter + (ancora ? "#" + ancora : ""));
      });
    });
  }

  // ---------- Faixa no topo ----------
  const faixa = document.createElement("div");
  faixa.className = "demo-faixa";
  faixa.innerHTML =
    '<span><strong>Modelo de demonstração</strong> · negócio fictício, criado por Arthur Borghi</span>' +
    '<a href="' + linkOrcamento + '">Quero uma página assim</a>' +
    '<a class="voltar" href="../../index.html#portfolio">ver outros modelos</a>';

  // Seletor de data comemorativa (só nas vitrines): recarrega com ?festa=
  if (window.festas) {
    const NOMES = { carnaval: "Carnaval", pascoa: "Páscoa", junina: "Festa junina", halloween: "Halloween", natal: "Natal", "ano-novo": "Ano Novo" };
    const atual = document.documentElement.dataset.festa || "nenhuma";
    const rotulo = document.createElement("label");
    rotulo.className = "demo-festa";
    rotulo.innerHTML = '<span>Data comemorativa</span><select><option value="nenhuma">Nenhuma</option>' +
      window.festas.nomes.map((f) => '<option value="' + f + '">' + NOMES[f] + "</option>").join("") + "</select>";
    const escolha = rotulo.querySelector("select");
    escolha.value = atual;
    escolha.addEventListener("change", () => {
      const url = new URL(location.href);
      url.searchParams.set("festa", escolha.value);
      try { sessionStorage.removeItem("festa-fechada"); } catch (e) { /* sem problema */ }
      location.href = url.href;
    });
    faixa.appendChild(rotulo);
  }
  document.body.prepend(faixa);

  // ---------- Janela do WhatsApp ----------
  const janela = document.createElement("dialog");
  janela.className = "demo-janela";
  janela.innerHTML =
    '<div class="topo">' +
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>' +
    '<span>Aqui abriria o WhatsApp do negócio</span></div>' +
    '<div class="corpo">' +
    '<p>Numa página de verdade, o cliente cai direto na conversa com você, com esta mensagem já escrita:</p>' +
    '<div class="balao" id="demo-mensagem"></div>' +
    '<div class="acoes">' +
    '<a href="' + linkOrcamento + '">Quero uma página assim</a>' +
    '<button type="button" data-fechar>Continuar vendo o modelo</button>' +
    "</div></div>";
  document.body.appendChild(janela);

  const balao = janela.querySelector("#demo-mensagem");

  function mostrarWhats(mensagem) {
    balao.textContent = mensagem;
    if (typeof janela.showModal === "function") janela.showModal();
    else alert(mensagem); // navegadores muito antigos
  }

  janela.addEventListener("click", (e) => {
    // Fecha no botão ou clicando fora da janela
    if (e.target.hasAttribute("data-fechar") || e.target === janela) janela.close();
  });

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-whats]");
    if (!el) return;
    e.preventDefault();
    mostrarWhats(el.dataset.whats || "Olá! Vim pelo site.");
  });

  // Função única de envio, usada pelos formulários dos modelos
  window.enviarWhats = mostrarWhats;
})();
