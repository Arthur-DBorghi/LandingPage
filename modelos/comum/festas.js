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
   - ?festa=natal   força uma data (carnaval, pascoa, maes, namorados,
                    junina, pais, outubro-rosa, halloween, novembro-azul,
                    black-friday, natal, ano-novo; "nenhuma" desliga)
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

  /** n-ésimo dia da semana de um mês (dia: 0 = domingo, 4 = quinta) */
  function nesimo(ano, mes, diaDaSemana, n) {
    const primeiro = 1 + ((diaDaSemana - new Date(ano, mes, 1).getDay() + 7) % 7);
    return new Date(ano, mes, primeiro + 7 * (n - 1));
  }
  /** Black Friday: a sexta depois da 4ª quinta-feira de novembro */
  const blackFriday = (ano) => somarDias(nesimo(ano, 10, 4, 4), 1);
  const dia = (h, mes, d) => new Date(h.getFullYear(), mes, d);

  /**
   * Janela de cada data, para o ano de "hoje". A ordem é a prioridade:
   * as datas curtas vêm antes das longas (Dia dos Namorados ganha da
   * festa junina; Black Friday ganha do Novembro Azul).
   */
  const JANELAS = {
    // Da sexta antes até a quarta-feira de cinzas
    carnaval: (h) => { const terca = somarDias(pascoa(h.getFullYear()), -47); return entre(h, somarDias(terca, -4), somarDias(terca, 1)); },
    // As duas semanas antes, até o domingo
    pascoa: (h) => { const p = pascoa(h.getFullYear()); return entre(h, somarDias(p, -14), p); },
    // 2º domingo de maio, com os 10 dias antes
    maes: (h) => { const d = nesimo(h.getFullYear(), 4, 0, 2); return entre(h, somarDias(d, -10), d); },
    namorados: (h) => entre(h, dia(h, 5, 5), dia(h, 5, 12)),
    // 2º domingo de agosto, com os 10 dias antes
    pais: (h) => { const d = nesimo(h.getFullYear(), 7, 0, 2); return entre(h, somarDias(d, -10), d); },
    halloween: (h) => entre(h, dia(h, 9, 24), dia(h, 9, 31)),
    // Da segunda da semana até a segunda depois (Cyber Monday)
    "black-friday": (h) => { const s = blackFriday(h.getFullYear()); return entre(h, somarDias(s, -4), somarDias(s, 3)); },
    natal: (h) => entre(h, dia(h, 11, 1), dia(h, 11, 26)),
    // Atravessa a virada: 27/12 a 02/01
    "ano-novo": (h) => h.getMonth() === 11 ? h.getDate() >= 27 : h.getMonth() === 0 && h.getDate() <= 2,
    // Junho inteiro e a "julina" até 15/07
    junina: (h) => entre(h, dia(h, 5, 1), dia(h, 6, 15)),
    "outubro-rosa": (h) => h.getMonth() === 9,
    "novembro-azul": (h) => h.getMonth() === 10,
  };

  /** Nome, texto e cores da faixa de cada data (contraste AA) */
  const FESTAS = {
    carnaval: { nome: "Carnaval", texto: "É Carnaval! Confira nossos horários durante o feriado.", fundo: "#5B21B6", cor: "#FFFFFF" },
    pascoa: { nome: "Páscoa", texto: "Feliz Páscoa! Aproveite a data com a gente.", fundo: "#F3E8FF", cor: "#4C1D95" },
    maes: { nome: "Dia das Mães", texto: "Dia das Mães chegando: um carinho pra quem cuida da gente.", fundo: "#9D174D", cor: "#FFFFFF" },
    namorados: { nome: "Dia dos Namorados", texto: "Dia dos Namorados: celebre a dois com a gente.", fundo: "#BE123C", cor: "#FFFFFF" },
    junina: { nome: "Festa junina", texto: "Arraiá chegando! Bom São João pra todo mundo.", fundo: "#9A3412", cor: "#FFFFFF" },
    pais: { nome: "Dia dos Pais", texto: "Dia dos Pais chegando: um presente pra quem merece.", fundo: "#1E3A8A", cor: "#FFFFFF" },
    "outubro-rosa": { nome: "Outubro Rosa", texto: "Outubro Rosa: cuide-se. O diagnóstico precoce salva vidas.", fundo: "#FCE7F3", cor: "#9D174D" },
    halloween: { nome: "Halloween", texto: "Semana de Halloween: doces ou travessuras?", fundo: "#1C1917", cor: "#FDBA74" },
    "novembro-azul": { nome: "Novembro Azul", texto: "Novembro Azul: cuidar da saúde também é coisa de homem.", fundo: "#DBEAFE", cor: "#1E3A8A" },
    "black-friday": { nome: "Black Friday", texto: "Black Friday: aproveite as ofertas desta semana!", fundo: "#0A0A0A", cor: "#FACC15" },
    natal: { nome: "Natal", texto: "Boas festas! Confira nossos horários de fim de ano.", fundo: "#14532D", cor: "#FFFFFF" },
    "ano-novo": { nome: "Ano Novo", texto: "Feliz Ano Novo! Que venha um ano incrível.", fundo: "#111827", cor: "#FDE68A" },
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
    return Object.keys(JANELAS).find((f) => lista.includes(f) && JANELAS[f](hoje)) || null;
  }

  // Exposto para os testes e para a faixa de demonstração
  window.festas = { pascoa, blackFriday, nesimo, festaAtiva, nomes: Object.fromEntries(Object.entries(FESTAS).map(([k, v]) => [k, v.nome])) };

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

    const sorteio = (min, max) => min + Math.random() * (max - min);
    /** Repete "criar" de 15 a 30 s, enquanto a página estiver aberta e visível */
    function deTemposEmTempos(criar) {
      setTimeout(function proxima() {
        if (!document.querySelector(".festa-faixa")) return; // fechou a faixa: para
        if (!document.hidden) criar();
        setTimeout(proxima, sorteio(15000, 30000));
      }, sorteio(15000, 30000));
    }
    /** Cria um elemento que some sozinho quando a animação acaba */
    function passageiro(onde, classe, atraso) {
      const el = document.createElement("span");
      el.className = classe;
      el.setAttribute("aria-hidden", "true");
      el.style.setProperty("--atraso", atraso + "s");
      el.style.setProperty("--y", sorteio(6, 32).toFixed(0) + "%");
      el.style.setProperty("--duracao", sorteio(7, 10).toFixed(2) + "s");
      el.addEventListener("animationend", (e) => { if (e.target === el) el.remove(); });
      onde.appendChild(el);
    }

    // Páscoa: um coelhinho atravessa a faixa pulando, e outro volta a passar de 15 a 30 s
    const faixaAberta = document.querySelector(".festa-faixa");
    if (festa === "pascoa" && faixaAberta) {
      passageiro(faixaAberta, "festa-coelho", 1.4);
      deTemposEmTempos(() => passageiro(faixaAberta, "festa-coelho", 0));
    }

    // Partículas (poucas, e param sozinhas)
    const PARTICULAS = { natal: [10, 18], carnaval: [10, 18], "ano-novo": [10, 18], junina: [8, 14], maes: [7, 12], namorados: [7, 12], halloween: [2, 3] };
    if (!PARTICULAS[festa]) return;
    const camada = document.createElement("div");
    camada.className = "festa-particulas";
    camada.setAttribute("aria-hidden", "true");
    document.body.appendChild(camada);

    // Halloween: 2 ou 3 morcegos na primeira passada; depois, 1 de cada vez
    if (festa === "halloween") {
      const primeiros = PARTICULAS.halloween[innerWidth < 700 ? 0 : 1];
      for (let i = 0; i < primeiros; i++) passageiro(camada, "festa-morcego", (i * 1.6).toFixed(1));
      deTemposEmTempos(() => passageiro(camada, "festa-morcego", 0));
      return;
    }

    const quantas = PARTICULAS[festa][innerWidth < 700 ? 0 : 1];
    for (let i = 0; i < quantas; i++) {
      const s = document.createElement("span");
      s.style.setProperty("--x", ((i * 61) % 100) + "%");
      s.style.setProperty("--atraso", ((i * 0.37) % 5).toFixed(2) + "s");
      s.style.setProperty("--duracao", (7 + ((i * 1.3) % 5)).toFixed(2) + "s");
      s.style.setProperty("--tam", (5 + (i % 4) * 2) + "px");
      s.style.setProperty("--n", String(i % 5));
      camada.appendChild(s);
    }
  });
})();
