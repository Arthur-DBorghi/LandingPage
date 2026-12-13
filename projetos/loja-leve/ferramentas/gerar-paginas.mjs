// Gera as páginas fixas do site a partir de src/loja/marca.js e do catálogo:
//   index.html, orcamento.html, obrigado.html, politicas.html (servidas como arquivo)
//   src/loja/modelo.html (topo, menu e rodapé das páginas da loja e do /admin)
// Assim o menu, o rodapé e a marca ficam iguais em todo lugar.
// Uso (na pasta projetos/loja-leve):  node ferramentas/gerar-paginas.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MARCA, OPCOES_ORCAMENTO, ORIGEM_FRETE, VENDEDOR, POLITICAS } from "../src/loja/marca.js";
import { CATEGORIAS, PRODUTOS } from "../src/loja/catalogo.js";
import { RETIRADA, REGIOES, DISTANCIA } from "../src/loja/frete.js";
import { DIAS_DEMO } from "../src/loja/pedidos.js";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ANO = new Date().getFullYear();

const SIMBOLO = `<svg class="simbolo" width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M13 1.5a11.5 11.5 0 1 1-10.9 7.8"/><path d="M13 5.5a7.5 7.5 0 1 1-6.9 4.6"/><path d="M13 9.5a3.5 3.5 0 1 1-3.2 2.1"/></svg>`;
const MARCA_HTML = `<a href="/" class="marca" aria-label="${esc(MARCA.nome)}, início">
      ${SIMBOLO}
      <span>${esc(MARCA.nome)}</span>
    </a>`;
const PAGINAS = [
  ["/", "Início", "index"],
  ["/loja", "Loja", "loja"],
  ["/orcamento", "Sob medida", "orcamento"],
];
const WHATS_MSG = `Olá! Vim pelo site da ${MARCA.nome} e quero saber mais.`;
const FAIXA_FICTICIO = MARCA.ficticio
  ? `\n    <div class="faixa-demo" role="note"><strong>Loja de demonstração:</strong> marca, produtos e preços fictícios; pagamento de teste. Nenhuma cobrança é feita.</div>`
  : "";

function cabeca({ titulo, descricao, extra = "" }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  ${extra}
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titulo}</title>
  <meta name="description" content="${descricao}" />
  <meta name="theme-color" content="${MARCA.corBarra.escuro}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${titulo}" />
  <meta property="og:description" content="${descricao}" />
  <!-- Tema escolhido antes (claro ou escuro), aplicado antes de pintar para não piscar -->
  <script>
    (function () {
      var t = null;
      try { t = localStorage.getItem("tema"); } catch (e) {}
      if (t !== "claro" && t !== "escuro") t = window.matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "escuro";
      document.documentElement.dataset.tema = t;
    })();
  </script>
  <link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg" />
  <link rel="preload" href="/assets/fonts/playfair-display-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/assets/fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/assets/css/animacoes.css" />
  <link rel="stylesheet" href="/assets/css/style.css" />
  <link rel="stylesheet" href="/assets/css/site.css" />
  <link rel="stylesheet" href="/assets/css/site-marca.css" />
</head>`;
}

function topo(atual) {
  const links = PAGINAS.map(([href, nome, id]) => `      <a href="${href}"${id === atual ? ' aria-current="page"' : ""}>${nome}</a>`).join("\n");
  const gaveta = PAGINAS.map(([href, nome, id]) => `    <a href="${href}" class="gaveta-link"${id === atual ? ' aria-current="page"' : ""}>${nome}</a>`).join("\n");
  return `
  <script src="/assets/js/whats.js" defer></script>

  <header class="nav">
    ${MARCA_HTML}
    <nav aria-label="Páginas">
${links}
    </nav>
    <div class="nav-acoes">
      <button type="button" class="botao-tema" aria-label="Ativar modo claro" title="Modo claro / escuro">
        <svg class="sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>
        <svg class="lua" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>
      </button>
      <a href="/loja/carrinho" class="botao-carrinho" aria-label="Carrinho">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/></svg>
        <span class="carrinho-qtd" hidden>0</span>
      </a>
      <a href="/loja" class="botao botao-pequeno">Ver a loja</a>
      <button type="button" class="menu-botao" aria-label="Abrir menu" aria-expanded="false" aria-controls="gaveta">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
      </button>
    </div>
  </header>

  <div class="gaveta-fundo" aria-hidden="true"></div>
  <nav class="gaveta" id="gaveta" aria-label="Menu" aria-hidden="true" inert>
    <div class="gaveta-topo">
      ${MARCA_HTML}
      <button type="button" class="gaveta-fechar" aria-label="Fechar menu">✕</button>
    </div>
${gaveta}
    <a href="/loja/carrinho" class="gaveta-link">Carrinho</a>
    <a href="/loja" class="botao">Ver a loja</a>
  </nav>
`;
}

function rodape(scripts) {
  const cats = CATEGORIAS.map((c) => `          <li><a href="/loja?categoria=${c.slug}">${esc(c.nome)}</a></li>`).join("\n");
  const insta = MARCA.instagram
    ? `\n          <li><a href="https://www.instagram.com/${esc(MARCA.instagram)}/" target="_blank" rel="noopener">Instagram @${esc(MARCA.instagram)}</a></li>`
    : "";
  return `
  <footer class="rodape-completo">
    <div class="rodape-grade">
      <div>
        ${MARCA_HTML.replace(/\n {4}/g, "\n        ")}
        <p>${esc(MARCA.descricao)}</p>
      </div>
      <div>
        <h3>Páginas</h3>
        <ul>
${PAGINAS.map(([href, nome]) => `          <li><a href="${href}">${nome}</a></li>`).join("\n")}
          <li><a href="/loja/carrinho">Carrinho</a></li>
          <li><a href="/politicas">Políticas da loja</a></li>
        </ul>
      </div>
      <div>
        <h3>Loja</h3>
        <ul>
${cats}
        </ul>
      </div>
      <div>
        <h3>Contato</h3>
        <ul>
          <li><a href="/orcamento">Orçamento por e-mail</a></li>
          <li><a href="mailto:${esc(VENDEDOR.email)}">${esc(VENDEDOR.email)}</a></li>
          <li>${esc(VENDEDOR.telefone)}</li>${insta}
          <li>${esc(MARCA.regiao)}</li>
        </ul>
      </div>
    </div>
    <p class="assinatura">© <span id="ano">${ANO}</span> ${esc(MARCA.nomeCompleto)}${MARCA.ficticio ? " · negócio fictício para demonstração" : ""}<br />
      ${esc(VENDEDOR.nome)} · ${esc(VENDEDOR.documento)} · ${esc(VENDEDOR.endereco)}</p>
  </footer>

  <!-- Botão flutuante -->
  <a href="https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(WHATS_MSG)}" class="whats-flutuante" aria-label="Falar pelo WhatsApp" data-whats="${esc(WHATS_MSG)}" target="_blank" rel="noopener">
    <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>
  </a>

  <script>document.getElementById("ano").textContent = new Date().getFullYear();</script>
${scripts.map((s) => `  <script src="/assets/js/${s}.js" defer></script>`).join("\n")}
</body>
</html>
`;
}

const SCRIPTS = ["tema", "site", "orcamento", "loja", "animacoes"];

// ------------------------------------------------------------ ilustração do topo
const ILUSTRACAO = `      <div class="ilustracao" aria-hidden="true">
        <svg viewBox="0 0 400 400">
          <defs>
            <linearGradient id="madeira-clara" x1="0" x2="1"><stop offset="0" stop-color="#c58a52"/><stop offset=".5" stop-color="#d9a16a"/><stop offset="1" stop-color="#b87a44"/></linearGradient>
            <linearGradient id="madeira-escura" x1="0" x2="1"><stop offset="0" stop-color="#6e4526"/><stop offset=".5" stop-color="#875632"/><stop offset="1" stop-color="#5f3b20"/></linearGradient>
            <linearGradient id="madeira-media" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a66b3b"/><stop offset="1" stop-color="#8a5530"/></linearGradient>
            <pattern id="veio" width="60" height="14" patternUnits="userSpaceOnUse"><path d="M0 7c15-5 30 5 60 0" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1.4"/></pattern>
            <radialGradient id="luz" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#e3a869" stop-opacity=".35"/><stop offset="1" stop-color="#e3a869" stop-opacity="0"/></radialGradient>
          </defs>
          <circle class="ilu-brilho" cx="200" cy="215" r="170" fill="url(#luz)"/>
          <!-- tábua de corte em pé -->
          <g class="ilu-peca">
            <rect x="70" y="112" width="120" height="190" rx="22" fill="url(#madeira-clara)"/>
            <rect x="70" y="112" width="120" height="190" rx="22" fill="url(#veio)"/>
            <circle cx="130" cy="140" r="11" fill="#2a1d12" opacity=".75"/>
            <rect x="84" y="170" width="92" height="118" rx="14" fill="none" stroke="#8a5530" stroke-opacity=".55" stroke-width="3"/>
          </g>
          <!-- tigela -->
          <g class="ilu-peca">
            <path d="M196 248h138c0 40-30 56-69 56s-69-16-69-56z" fill="url(#madeira-escura)"/>
            <ellipse cx="265" cy="248" rx="69" ry="13" fill="#4a2e18"/>
            <ellipse cx="265" cy="246" rx="60" ry="9" fill="#2a1a0d" opacity=".55"/>
            <path d="M214 268c20 10 82 10 102 0" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="2"/>
          </g>
          <!-- caixinha -->
          <g class="ilu-peca">
            <rect x="252" y="160" width="90" height="62" rx="6" fill="url(#madeira-media)"/>
            <rect x="248" y="150" width="98" height="16" rx="5" fill="#b87a44"/>
            <rect x="252" y="160" width="90" height="62" rx="6" fill="url(#veio)"/>
            <rect x="288" y="182" width="18" height="6" rx="3" fill="#2a1d12" opacity=".6"/>
          </g>
          <!-- prateleira -->
          <rect x="40" y="302" width="320" height="18" rx="4" fill="url(#madeira-media)"/>
          <rect x="40" y="302" width="320" height="18" rx="4" fill="url(#veio)"/>
          <path d="M70 320v26M330 320v26" stroke="#3a2a1c" stroke-width="6" stroke-linecap="round"/>
        </svg>
      </div>`;

// ------------------------------------------------------------ index.html
function index() {
  const titulo = esc(`${MARCA.nomeCompleto} | Peças de madeira feitas à mão em ${MARCA.cidade}`);
  const cards = CATEGORIAS.filter((c) => c.slug !== "servicos").map((c) => {
    const n = PRODUTOS.filter((p) => p.categoria === c.slug).length;
    const sob = PRODUTOS.filter((p) => p.categoria === c.slug).every((p) => p.tipo === "orcamento");
    return `        <a class="destaque" href="/loja?categoria=${c.slug}">
          <h3>${esc(c.nome)}</h3>
          <p>${n} ${n === 1 ? "item" : "itens"}${sob ? ", feitos sob medida" : " para comprar pelo site"}.</p>
          <span class="mais">Ver ${esc(c.nome.toLowerCase())} →</span>
        </a>`;
  }).join("\n");
  return `${cabeca({ titulo, descricao: esc(MARCA.descricaoCurta) })}
<body data-pagina="index">
${topo("index")}
  <main id="topo">${FAIXA_FICTICIO}
    <section class="hero">
      <div class="hero-texto">
        <p class="sobretitulo">Feito à mão · ${esc(MARCA.cidade)}</p>
        <h1>Peças de madeira para usar todo dia, prontas ou na medida da sua casa.</h1>
        <p class="lead">Tábuas, bandejas, nichos e prateleiras para comprar aqui mesmo, com Pix, cartão ou boleto. Móveis e painéis sob medida com orçamento sem compromisso.</p>
        <div class="hero-acoes">
          <a href="/loja" class="botao">Ver a loja</a>
          <a href="/orcamento" class="link-seta">Encomendar sob medida →</a>
        </div>
        <ul class="chips">
          <li>Madeira maciça</li>
          <li>Acabamento atóxico</li>
          <li>Entrega própria na região</li>
        </ul>
      </div>

${ILUSTRACAO}
    </section>

    <section class="faixa" aria-label="Como comprar">
      <ul class="faixa-info">
        <li><strong>Compra pelo site</strong>Pix, cartão ou boleto, com pagamento seguro</li>
        <li><strong>${RETIRADA.ativo ? "Entrega ou retirada" : "Entrega própria"}</strong>Frete calculado pelo CEP, saindo de ${esc(ORIGEM_FRETE.nome)}${RETIRADA.ativo ? ", ou retire sem frete" : ""}</li>
        <li><strong>Sob medida</strong>Orçamento por e-mail, sem compromisso</li>
        <li><strong>Feito à mão</strong>Cada peça sai única do ateliê</li>
      </ul>
    </section>

    <section class="secao">
      <div class="titulo-secao">
        <p class="sobretitulo">A loja</p>
        <h2>Escolha por onde começar</h2>
        <p class="intro">Peças com tamanho padrão vão direto para o carrinho. O que é feito na medida vai para o orçamento.</p>
      </div>
      <div class="destaques">
${cards}
      </div>
    </section>

    <section class="secao">
      <div class="titulo-secao">
        <p class="sobretitulo">Como funciona</p>
        <h2>Do carrinho até a sua casa</h2>
      </div>
      <ol class="passos">
        <li>
          <h3>Escolha</h3>
          <p>Tamanho, madeira e acabamento direto na página de cada peça.</p>
        </li>
        <li>
          <h3>Pague pelo site</h3>
          <p>Pix, cartão ou boleto. O frete aparece assim que você digita o CEP.</p>
        </li>
        <li>
          <h3>Acompanhe</h3>
          <p>A página do pedido mostra quando o pagamento é confirmado.</p>
        </li>
        <li>
          <h3>Receba</h3>
          <p>Entrega própria em ${esc(MARCA.regiao)}${RETIRADA.ativo ? " ou retirada no ateliê" : ""}. Mais longe, combinamos o envio.</p>
        </li>
      </ol>
    </section>

    <section class="cta">
      <h2>Tem um canto da casa pedindo uma peça só dele?</h2>
      <p>Conte as medidas e o que você imagina. O orçamento chega por e-mail.</p>
      <a href="/orcamento" class="botao">Pedir orçamento</a>
    </section>
  </main>
${rodape(SCRIPTS)}`;
}

// ------------------------------------------------------------ orcamento.html
const FAQ = [
  ["Quais madeiras vocês usam?", "Cumaru, jatobá e peroba-rosa nas peças da loja. Nos móveis sob medida, ajudamos a escolher pela cor, pelo uso e pelo preço."],
  ["Quanto tempo leva uma peça sob medida?", "Depende do tamanho: de 10 dias para peças pequenas a 30 dias para móveis. O prazo vai junto com o orçamento."],
  ["Como cuido da madeira?", "Lave com pouca água e sabão neutro, seque na hora e passe óleo mineral de vez em quando. Nada de lava-louças."],
  ["Como funciona a entrega?", `Entrega própria saindo de ${ORIGEM_FRETE.nome}, com o frete calculado pelo CEP na hora da compra${RETIRADA.ativo ? ", ou retirada sem frete no ateliê" : ""}. Para mais longe, combinamos transportadora. Detalhes nas políticas da loja.`],
  ["Posso pagar a encomenda em partes?", "Sim: 50% para começar e 50% na entrega, por Pix ou boleto. Na loja, o cartão parcela pelo próprio pagamento do site."],
];

function orcamento() {
  const opcoes = OPCOES_ORCAMENTO.map((o) => `            <option>${esc(o)}</option>`).join("\n");
  const faq = FAQ.map(([p, r]) => `        <details>
          <summary>${esc(p)}</summary>
          <p>${esc(r)}</p>
        </details>`).join("\n");
  return `${cabeca({ titulo: esc(`Orçamento sob medida | ${MARCA.nomeCompleto}`), descricao: esc(`Peça orçamento de móveis, painéis e peças de madeira sob medida da ${MARCA.nomeCompleto}. Resposta por e-mail.`) })}
<body data-pagina="orcamento">
${topo("orcamento")}
  <main id="topo">${FAIXA_FICTICIO}
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / Sob medida</p>
      <p class="sobretitulo">Sob medida</p>
      <h1>Peça seu orçamento por e-mail</h1>
      <p class="lead">Conte o que você precisa. Respondemos no seu e-mail, e você pode mandar fotos, medidas ou referências na resposta.</p>
    </section>

    <section class="secao" id="orcamento">
      <h2 class="so-leitor">Formulário de orçamento</h2>
      <form class="form-orcamento caixa" action="/api/orcamento" method="post" data-turnstile="">
        <div class="campo">
          <label for="orc-nome">Nome</label>
          <input id="orc-nome" name="nome" type="text" autocomplete="name" required minlength="2" maxlength="100" />
        </div>
        <div class="campo">
          <label for="orc-email">E-mail</label>
          <input id="orc-email" name="email" type="email" autocomplete="email" required maxlength="150" />
        </div>
        <div class="campo">
          <label for="orc-telefone">Telefone <span class="opcional">(opcional)</span></label>
          <input id="orc-telefone" name="telefone" type="tel" autocomplete="tel" maxlength="30" />
        </div>
        <div class="campo">
          <label for="orc-produto">O que você procura</label>
          <select id="orc-produto" name="produto" required>
            <option value="">Escolha uma opção</option>
${opcoes}
          </select>
        </div>
        <div class="campo campo-largo">
          <label for="orc-medidas">Medidas ou local <span class="opcional">(opcional)</span></label>
          <input id="orc-medidas" name="medidas" type="text" maxlength="200" placeholder="Ex.: parede de 2,40 m, mesa para 6 pessoas" />
        </div>
        <div class="campo campo-largo">
          <label for="orc-mensagem">Mensagem <span class="opcional">(opcional)</span></label>
          <textarea id="orc-mensagem" name="mensagem" rows="4" maxlength="2000" placeholder="Conte como é o espaço e o que você imagina."></textarea>
        </div>
        <!-- Campo escondido: pessoas não veem; robôs costumam preencher -->
        <div class="pote" aria-hidden="true">
          <label for="orc-ref">Deixe em branco</label>
          <input id="orc-ref" name="ref_interna" type="text" tabindex="-1" autocomplete="one-time-code" />
        </div>
        <input type="hidden" name="tempo" value="" />
        <div class="form-rodape campo-largo">
          <p class="lgpd">Usamos seus dados só para responder a este pedido.</p>
          <button type="submit" class="botao">Pedir orçamento por e-mail</button>
        </div>
        <p class="form-status campo-largo" role="status" aria-live="polite"></p>
      </form>
    </section>

    <section class="secao">
      <div class="titulo-secao">
        <p class="sobretitulo">Como funciona</p>
        <h2>Da ideia à peça pronta</h2>
      </div>
      <ol class="passos">
        <li>
          <h3>Conte a ideia</h3>
          <p>Pelo formulário. Depois é só responder o e-mail com fotos e medidas.</p>
        </li>
        <li>
          <h3>Projeto e orçamento</h3>
          <p>Mandamos um desenho simples, a madeira sugerida, o valor e o prazo.</p>
        </li>
        <li>
          <h3>Feito à mão</h3>
          <p>Com o projeto aprovado, a peça entra na fila do ateliê.</p>
        </li>
        <li>
          <h3>Entrega</h3>
          <p>Levamos até você e, se for móvel, deixamos montado no lugar.</p>
        </li>
      </ol>
    </section>

    <section class="secao" id="duvidas">
      <div class="titulo-secao">
        <p class="sobretitulo">Dúvidas</p>
        <h2>Perguntas frequentes</h2>
      </div>
      <div class="faq">
${faq}
      </div>
    </section>
  </main>
${rodape(SCRIPTS)}`;
}


// ------------------------------------------------------------ politicas.html
// MODELO de políticas: cumpre o que a lei pede para loja online (Decreto
// 7.962/2013, CDC e LGPD) com os dados de marca.js e frete.js. Cada loja de
// verdade revisa o texto com o contador ou o advogado dela antes de vender.
const reaisTxt = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function politicas() {
  const P = POLITICAS, V = VENDEDOR;
  const regioes = REGIOES.map((r) => {
    const onde = r.cidades ? `${esc(r.nome)} (${esc(r.cidades.join(", "))})` : esc(r.nome);
    const gratis = r.gratisAcima ? `, grátis em compras a partir de ${reaisTxt(r.gratisAcima)}` : "";
    return `          <li><strong>${onde}:</strong> ${reaisTxt(r.valor)}${gratis}; ${esc(r.prazo)}.</li>`;
  });
  if (DISTANCIA.ativo) {
    regioes.push(`          <li><strong>Outros endereços até ${DISTANCIA.RAIO_MAX_KM} km de ${esc(ORIGEM_FRETE.nome)}:</strong> calculado pela distância, a partir de ${reaisTxt(DISTANCIA.MINIMO)}; ${esc(DISTANCIA.PRAZO)}.</li>`);
  }
  regioes.push(`          <li><strong>Mais longe:</strong> o frete é combinado por e-mail antes do envio. Se você não concordar com o valor, cancelamos o pedido e devolvemos tudo o que foi pago.</li>`);
  const indice = [
    ["quem-vende", "Quem vende"], ["compra", "Compra e pagamento"], ["entrega", "Entrega e retirada"],
    ["desistencia", "Desistência da compra"], ["defeitos", "Defeitos, trocas e garantia"], ["nota-fiscal", "Nota fiscal"],
    ["privacidade", "Privacidade e dados pessoais"], ["atendimento", "Atendimento"],
  ].map(([id, nome]) => `          <li><a href="#${id}">${nome}</a></li>`).join("\n");

  return `${cabeca({ titulo: esc(`Políticas da loja | ${MARCA.nomeCompleto}`), descricao: esc(`Compra, pagamento, entrega, desistência, trocas e privacidade na loja da ${MARCA.nomeCompleto}.`) })}
<body data-pagina="politicas">
${topo("politicas")}
  <main id="topo">${FAIXA_FICTICIO}
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / Políticas da loja</p>
      <p class="sobretitulo">Políticas da loja</p>
      <h1>Como funcionam a compra, a entrega e as trocas</h1>
      <p class="lead">Tudo o que vale para quem compra pelo site, em texto direto. Versão de ${esc(P.atualizadoEm)}: a que vale para o seu pedido é a da data da compra.</p>${MARCA.ficticio ? `
      <div><p class="aviso-politicas"><strong>Loja de demonstração:</strong> os dados da empresa são fictícios. Numa loja de verdade, este texto é revisado com o contador ou o advogado da empresa antes de vender.</p></div>` : ""}
    </section>

    <section class="secao politicas">
      <nav class="politicas-indice" aria-label="Nesta página">
        <ol>
${indice}
        </ol>
      </nav>

      <div class="politicas-texto">
        <h2 id="quem-vende">Quem vende</h2>
        <ul>
          <li><strong>Empresa:</strong> ${esc(V.nome)}</li>
          <li><strong>${esc(V.documento.split(" ")[0])}:</strong> ${esc(V.documento.split(" ").slice(1).join(" "))}</li>
          <li><strong>Endereço:</strong> ${esc(V.endereco)}</li>
          <li><strong>E-mail:</strong> <a href="mailto:${esc(V.email)}">${esc(V.email)}</a></li>
          <li><strong>Telefone e WhatsApp:</strong> ${esc(V.telefone)}, ${esc(V.horario)}</li>
        </ul>

        <h2 id="compra">Compra e pagamento</h2>
        <ul>
          <li>Os preços estão em reais. O frete aparece separado, antes de você pagar.</li>
          <li>O pagamento é feito pelo Mercado Pago: Pix, cartão de crédito ou boleto. Os dados do cartão vão direto para o Mercado Pago; a loja não vê nem guarda.</li>
          <li>O pedido é confirmado quando o pagamento é aprovado: o Pix na hora, o boleto em até 3 dias úteis. Se o Pix ou o boleto vencer sem pagamento, o pedido é cancelado sem custo.</li>
          <li>Depois de pagar, a página do pedido mostra a situação e serve de comprovante: dá para imprimir ou salvar em PDF. Guarde o endereço dessa página.</li>
          <li>${esc(P.sobMedida)}</li>
        </ul>

        <h2 id="entrega">Entrega e retirada</h2>
        <p>Os prazos contam a partir da confirmação do pagamento.</p>
${RETIRADA.ativo ? `        <h3>Retirada na loja, sem frete</h3>
        <p>${esc(RETIRADA.local)}: ${esc(RETIRADA.endereco)}. ${esc(RETIRADA.horario.charAt(0).toUpperCase() + RETIRADA.horario.slice(1))}; ${esc(RETIRADA.prazo)}. Avisamos por e-mail quando estiver pronto.</p>
` : ""}        <h3>Entrega própria</h3>
        <ul>
${regioes.join("\n")}
        </ul>
        <p>Se não houver ninguém para receber, combinamos uma nova entrega pelo e-mail ou pelo telefone do pedido.</p>

        <h2 id="desistencia">Desistência da compra</h2>
        <p>Você pode desistir da compra em até ${P.diasDesistencia} dias contados do dia em que recebeu ou retirou o produto, sem precisar explicar o motivo (Código de Defesa do Consumidor, art. 49).</p>
        <ul>
          <li><strong>Como pedir:</strong> na página do pedido, em "Quero desistir desta compra", com o e-mail usado na compra. A confirmação aparece na hora, com a data e um número de protocolo. Também vale pedir pelo e-mail <a href="mailto:${esc(V.email)}">${esc(V.email)}</a> ou pelo telefone ${esc(V.telefone)}.</li>
          <li><strong>Devolução do dinheiro:</strong> devolvemos tudo o que você pagou, inclusive o frete, pelo mesmo meio de pagamento. No cartão, pedimos o estorno ao Mercado Pago assim que recebemos o pedido de desistência; o prazo para aparecer na fatura depende do banco do cartão.</li>
          <li><strong>Produto:</strong> a coleta fica por nossa conta. Pedimos que ele volte com todas as partes que vieram junto.</li>
          <li><strong>Sob medida:</strong> as condições de peças feitas por orçamento vão escritas no orçamento aprovado, sempre dentro do Código de Defesa do Consumidor.</li>
        </ul>

        <h2 id="defeitos">Defeitos, trocas e garantia</h2>
        <ul>
          <li><strong>Defeito:</strong> avise em até ${P.diasGarantia} dias depois de receber (CDC, art. 26). Se o defeito só aparecer com o uso, os ${P.diasGarantia} dias contam a partir de quando ele aparecer.</li>
          <li><strong>O que fazemos:</strong> temos até 30 dias para consertar ou trocar a peça (CDC, art. 18). Se não resolvermos nesse prazo, você escolhe entre outra peça igual, a devolução do valor pago ou um desconto no preço.</li>
          <li><strong>Troca por gosto</strong> (cor, tamanho) depois do prazo de desistência: quando for possível, combinamos caso a caso.</li>${P.observacaoTrocas ? `
          <li>${esc(P.observacaoTrocas)}</li>` : ""}
        </ul>

        <h2 id="nota-fiscal">Nota fiscal</h2>
        <p>${esc(P.notaFiscal)}</p>

        <h2 id="privacidade">Privacidade e dados pessoais</h2>
        <p>Quem cuida dos seus dados é a ${esc(V.nome)} (contato: <a href="mailto:${esc(V.email)}">${esc(V.email)}</a>), seguindo a Lei Geral de Proteção de Dados (LGPD).</p>
        <ul>
          <li><strong>O que guardamos:</strong> nome, e-mail, telefone (se você informar), endereço de entrega e os itens do pedido. No orçamento: nome, e-mail, telefone, medidas e a mensagem. Não guardamos CPF nem dados do cartão.</li>
          <li><strong>Para quê:</strong> entregar o pedido, emitir a nota fiscal, responder orçamentos, pedidos e reclamações. Não usamos para propaganda sem você pedir e não vendemos dados.</li>
          <li><strong>Base na lei:</strong> a execução da compra que você fez e o cumprimento de obrigações legais, como as fiscais (LGPD, art. 7º).</li>
          <li><strong>Com quem compartilhamos:</strong> o Mercado Pago (pagamento), a Cloudflare (hospeda o site e o banco de pedidos), serviços públicos de CEP (recebem só o CEP, para calcular o frete e preencher o endereço) e a transportadora, quando houver.</li>
          <li><strong>No seu navegador:</strong> o carrinho, o tema claro ou escuro e os dados do checkout ficam guardados só no seu aparelho, para você não digitar de novo. Para apagar, limpe os dados deste site no navegador. Não usamos cookies de propaganda nem de rastreamento.</li>
          <li><strong>Por quanto tempo:</strong> os pedidos ficam guardados por ${esc(P.guardaPedidos)}, pelas obrigações fiscais.${MARCA.ficticio ? ` Na loja de demonstração, os pedidos de teste são apagados em ${DIAS_DEMO} dias.` : ""}</li>
          <li><strong>Seus direitos:</strong> saber se temos dados seus, ver, corrigir e pedir a exclusão do que não somos obrigados a guardar, além de saber com quem compartilhamos (LGPD, art. 18). É só pedir pelo e-mail acima; respondemos em até 15 dias.</li>
          <li><strong>Segurança:</strong> o site usa conexão segura (HTTPS) e o painel da loja só abre com login.</li>
        </ul>

        <h2 id="atendimento">Atendimento</h2>
        <p>Dúvidas, reclamações, cancelamento ou desistência: e-mail <a href="mailto:${esc(V.email)}">${esc(V.email)}</a> ou telefone e WhatsApp ${esc(V.telefone)}, ${esc(V.horario)}. Confirmamos o recebimento pelo mesmo meio e respondemos em até ${P.diasResposta} dias (Decreto 7.962/2013, art. 4º).</p>
      </div>
    </section>
  </main>
${rodape(SCRIPTS)}`;
}

// ------------------------------------------------------------ obrigado.html
function obrigado() {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pedido enviado | ${esc(MARCA.nomeCompleto)}</title>
  <meta name="description" content="Recebemos seu pedido de orçamento. Respondemos por e-mail em breve.">
  <meta name="robots" content="noindex" />
  <link rel="icon" type="image/svg+xml" href="/assets/img/favicon.svg" />
  <script>
    (function () {
      var t = null;
      try { t = localStorage.getItem("tema"); } catch (e) {}
      if (t !== "claro" && t !== "escuro") t = window.matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "escuro";
      document.documentElement.dataset.tema = t;
    })();
  </script>
  <link rel="stylesheet" href="/assets/css/style.css" />
</head>
<body>
  <main class="secao obrigado">
    <p class="sobretitulo">Pedido enviado</p>
    <h1>Obrigado! Vamos responder no seu e-mail.</h1>
    <p class="intro">Se quiser adiantar, responda a mensagem com fotos do espaço, as medidas ou referências.</p>
    <p><a href="/" class="botao">Voltar ao site</a></p>
  </main>
</body>
</html>
`;
}

// ------------------------------------------------------------ src/loja/modelo.html
function modelo() {
  return `${cabeca({ titulo: "{{TITULO}}", descricao: "{{DESCRICAO}}", extra: "{{HEAD_EXTRA}}" })}
<body data-pagina="loja">
${topo("loja")}
  <main id="topo">
{{CONTEUDO}}
  </main>
${rodape(["tema", "site", "loja", "animacoes"])}`;
}

const arquivos = {
  "index.html": index(),
  "orcamento.html": orcamento(),
  "obrigado.html": obrigado(),
  "politicas.html": politicas(),
  "src/loja/modelo.html": modelo(),
};
for (const [nome, conteudo] of Object.entries(arquivos)) {
  writeFileSync(RAIZ + nome, conteudo);
  console.log("escrito:", nome);
}
