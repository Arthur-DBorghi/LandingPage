/* ==========================================================
   Alternador de modo claro / escuro.
   - O tema inicial já foi aplicado no <head> (escolha salva ou o
     tema do sistema), para a página não piscar.
   - Ao clicar, troca o tema e guarda a escolha neste navegador.
   - Sem escolha salva, acompanha o sistema se ele mudar.
   ========================================================== */
(function () {
  const raiz = document.documentElement;
  const botao = document.querySelector(".botao-tema");
  const corBarra = document.querySelector('meta[name="theme-color"]');
  const sistema = window.matchMedia("(prefers-color-scheme: light)");

  function salvo() {
    try { return localStorage.getItem("tema"); } catch (e) { return null; }
  }

  function aplicar(tema) {
    raiz.dataset.tema = tema;
    const claro = tema === "claro";
    if (botao) botao.setAttribute("aria-label", claro ? "Ativar modo escuro" : "Ativar modo claro");
    if (corBarra) corBarra.setAttribute("content", claro ? "#F7F3EC" : "#15120E");
  }

  // Troca com fade cruzado (View Transitions) ou, sem ela, com transição de cores.
  // Quem pede "reduzir movimento" vê a troca na hora.
  function trocarSuave(tema) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar(tema);
    if (document.startViewTransition) {
      raiz.classList.add("tema-vt");
      const t = document.startViewTransition(function () { aplicar(tema); });
      t.finished.finally(function () { raiz.classList.remove("tema-vt"); });
      return;
    }
    raiz.classList.add("trocando-tema");
    aplicar(tema);
    setTimeout(function () { raiz.classList.remove("trocando-tema"); }, 500);
  }

  aplicar(raiz.dataset.tema === "claro" ? "claro" : "escuro");

  if (botao) {
    botao.addEventListener("click", function () {
      const novo = raiz.dataset.tema === "claro" ? "escuro" : "claro";
      trocarSuave(novo);
      try { localStorage.setItem("tema", novo); } catch (e) { /* navegador sem armazenamento: vale só nesta visita */ }
    });
  }

  sistema.addEventListener("change", function (e) {
    if (!salvo()) trocarSuave(e.matches ? "claro" : "escuro");
  });
})();
