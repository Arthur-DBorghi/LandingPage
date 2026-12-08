/* ==========================================================
   Datas comemorativas: liga sozinho o "clima" da data.

   Como usar numa página:
   - no <head>:
       <meta name="festas" content="natal,ano-novo,pascoa" />
       <link rel="stylesheet" href="festas.css" media="not all" id="festas-css" />
     (o CSS só passa a valer quando uma data está ativa; fora das
     datas ele nem atrapalha o carregamento)
   - logo depois de <body>:  <script src="festas.js"></script>
     (sem defer: roda antes de a página aparecer, e a faixa não
     empurra o conteúdo depois)

   Texto próprio da faixa (opcional), uma meta por data:
       <meta name="festa-natal" content="Natal: kit presente com 15%" />
   Com texto próprio, a faixa ganha um botão que abre o WhatsApp.

   Para testar a aparência em qualquer dia:
   - ?festa=natal   força uma data (carnaval, pascoa, junina,
                    halloween, natal, ano-novo; "nenhuma" desliga)
   - ?data=2027-02-08  finge que hoje é outro dia (vale a lista
                    da meta "festas")
   ========================================================== */

(function () {
  /** Domingo de Páscoa (cálculo de Meeus/Jones/Butcher) */
  function pascoa(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(ano, mes - 1, dia);
  }
  const somarDias = (data, dias) => new Date(data.getFullYear(), data.getMonth(), data.getDate() + dias);
  const entre = (hoje, inicio, fim) => hoje >= inicio && hoje <= fim;

  /** Janela de cada data, para o ano de "hoje" */
  const JANELAS = {
    // Da sexta antes até a quarta-feira de cinzas
    carnaval: (h) => { const terca = somarDias(pascoa(h.getFullYear()), -47); return entre(h, somarDias(terca, -4), somarDias(terca, 1)); },
    // As duas semanas antes, até o domingo
    pascoa: (h) => { const p = pascoa(h.getFullYear()); return entre(h, somarDias(p, -14), p); },
    // Junho inteiro e a "julina" até 15/07
    junina: (h) => entre(h, new Date(h.getFullYear(), 5, 1), new Date(h.getFullYear(), 6, 15)),
    halloween: (h) => entre(h, new Date(h.getFullYear(), 9, 24), new Date(h.getFullYear(), 9, 31)),
    natal: (h) => entre(h, new Date(h.getFullYear(), 11, 1), new Date(h.getFullYear(), 11, 26)),
    // Atravessa a virada: 27/12 a 02/01
    "ano-novo": (h) => h.getMonth() === 11 ? h.getDate() >= 27 : h.getMonth() === 0 && h.getDate() <= 2,
  };

  /** Texto e cores da faixa de cada data (contraste AA) */
  const FESTAS = {
    carnaval: { texto: "É Carnaval! Confira nossos horários durante o feriado.", fundo: "#5B21B6", cor: "#FFFFFF" },
    pascoa: { texto: "Feliz Páscoa! Aproveite a data com a gente.", fundo: "#F3E8FF", cor: "#4C1D95" },
    junina: { texto: "Arraiá chegando! Bom São João pra todo mundo.", fundo: "#9A3412", cor: "#FFFFFF" },
    halloween: { texto: "Semana de Halloween: doces ou travessuras?", fundo: "#1C1917", cor: "#FDBA74" },
    natal: { texto: "Boas festas! Confira nossos horários de fim de ano.", fundo: "#14532D", cor: "#FFFFFF" },
    "ano-novo": { texto: "Feliz Ano Novo! Que venha um ano incrível.", fundo: "#111827", cor: "#FDE68A" },
  };

  const parametros = new URLSearchParams(location.search);
  const meta = (nome) => document.querySelector('meta[name="' + nome + '"]');

  /** Qual data vale agora (ou null) */
  function festaAtiva() {
    const forcada = parametros.get("festa");
    if (forcada === "nenhuma") return null;
    if (forcada && FESTAS[forcada]) return forcada;

    const lista = (meta("festas")?.content || "").split(",").map((s) => s.trim()).filter((s) => FESTAS[s]);
    if (!lista.length) return null;
    const simulada = /^\d{4}-\d{2}-\d{2}$/.test(parametros.get("data") || "") ? parametros.get("data").split("-").map(Number) : null;
    const agora = simulada ? new Date(simulada[0], simulada[1] - 1, simulada[2]) : new Date();
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    return lista.find((f) => JANELAS[f](hoje)) || null;
  }

  // Exposto para os testes e para a faixa de demonstração
  window.festas = { pascoa, festaAtiva, nomes: Object.keys(FESTAS) };

  const festa = festaAtiva();
  if (!festa) return;
  const dados = FESTAS[festa];

  document.documentElement.dataset.festa = festa;
  const css = document.getElementById("festas-css");
  if (css) css.media = "all";

  // Estilo mínimo da faixa, já aplicado antes do CSS completo chegar (evita a página pular)
  const base = document.createElement("style");
  base.textContent =
    ".festa-faixa{position:relative;z-index:60;display:flex;align-items:center;justify-content:center;gap:8px 14px;flex-wrap:wrap;" +
    "min-height:44px;box-sizing:border-box;padding:8px 48px;background:" + dados.fundo + ";color:" + dados.cor + ";" +
    "font:600 .92rem/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
    ".festa-faixa p{margin:0}" +
    ".festa-faixa a{color:inherit;padding:4px 12px;border:1.5px solid currentColor;border-radius:999px;text-decoration:none;white-space:nowrap}" +
    ".festa-faixa button{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:50%;" +
    "background:transparent;color:inherit;font-size:1.1rem;cursor:pointer}" +
    ".festa-faixa a:focus-visible,.festa-faixa button:focus-visible{outline:2px solid currentColor;outline-offset:2px}";
  document.head.appendChild(base);

  // Quem fechou a faixa não vê de novo nesta visita
  let fechada = false;
  try { fechada = sessionStorage.getItem("festa-fechada") === festa; } catch (e) { /* navegação privada */ }

  if (!fechada) {
    const textoProprio = meta("festa-" + festa)?.content;
    const faixa = document.createElement("div");
    faixa.className = "festa-faixa";
    const p = document.createElement("p");
    p.textContent = textoProprio || dados.texto;
    faixa.appendChild(p);
    if (textoProprio) {
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = "Quero saber";
      a.dataset.whats = "Olá! Vi no site: " + textoProprio;
      faixa.appendChild(a);
    }
    const fechar = document.createElement("button");
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar aviso");
    fechar.textContent = "✕";
    fechar.addEventListener("click", () => {
      faixa.remove();
      document.querySelector(".festa-particulas")?.remove();
      try { sessionStorage.setItem("festa-fechada", festa); } catch (e) { /* sem problema */ }
    });
    faixa.appendChild(fechar);
    document.body.prepend(faixa);
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Enfeite no topo da página (primeira seção)
    const topo = document.querySelector(".hero, .cabecalho-pagina");
    if (topo) {
      const enfeite = document.createElement("div");
      enfeite.className = "festa-enfeite";
      enfeite.setAttribute("aria-hidden", "true");
      topo.prepend(enfeite);
    }

    if (fechada || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Páscoa: um coelhinho atravessa a faixa pulando
    const faixaAberta = document.querySelector(".festa-faixa");
    if (festa === "pascoa" && faixaAberta) {
      const coelho = document.createElement("span");
      coelho.className = "festa-coelho";
      coelho.setAttribute("aria-hidden", "true");
      faixaAberta.appendChild(coelho);
    }

    // Partículas (poucas, e param sozinhas): neve, confete, brilhos, faíscas da fogueira, morcegos
    const PARTICULAS = { natal: [10, 18], carnaval: [10, 18], "ano-novo": [10, 18], junina: [8, 14], halloween: [2, 3] };
    if (!PARTICULAS[festa]) return;
    const camada = document.createElement("div");
    camada.className = "festa-particulas";
    camada.setAttribute("aria-hidden", "true");
    const quantas = PARTICULAS[festa][innerWidth < 700 ? 0 : 1];
    for (let i = 0; i < quantas; i++) {
      const s = document.createElement("span");
      s.style.setProperty("--x", ((i * 61) % 100) + "%");
      s.style.setProperty("--atraso", ((i * 0.37) % 5).toFixed(2) + "s");
      s.style.setProperty("--duracao", (7 + ((i * 1.3) % 5)).toFixed(2) + "s");
      s.style.setProperty("--tam", (5 + (i % 4) * 2) + "px");
      s.style.setProperty("--n", String(i % 5));
      s.style.setProperty("--y", (8 + ((i * 13) % 26)) + "%");
      camada.appendChild(s);
    }
    document.body.appendChild(camada);
  });
})();
