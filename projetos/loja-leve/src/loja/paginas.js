/* ==========================================================
   Páginas da loja, montadas pelo Worker a partir do catálogo:
   /loja (lista, com filtro ?categoria=), /loja/<produto>,
   /loja/carrinho e /api/loja/produtos (dados para o carrinho).
   O topo, a gaveta e o rodapé vêm de modelo.html, gerado junto
   com as outras páginas do site (mesmo menu em todo lugar).
   ========================================================== */
import MODELO from "./modelo.html";
import { CATEGORIAS, catalogoAtual, foto, precoMinimo, produtoPorSlug, categoriaPorSlug } from "./catalogo.js";
import { MARCA, ORIGEM_FRETE, VENDEDOR, POLITICAS } from "./marca.js";
import { RETIRADA } from "./frete.js";
import { DIAS_DEMO } from "./pedidos.js";
import { reais, esc } from "./util.js";

export { reais, esc };

const LOJA = `Loja ${MARCA.nome}`;

const FAIXA_DEMO = `
    <div class="faixa-demo" role="note"><strong>Loja de demonstração:</strong> marca, produtos e preços fictícios; pagamento de teste. Nenhuma cobrança é feita.</div>`;

function html(env, titulo, descricao, conteudo, headExtra = "", status = 200) {
  if (env && env.LOJA_MODO_DEMO === "1") {
    conteudo = FAIXA_DEMO + conteudo;
    headExtra += '\n  <meta name="robots" content="noindex" />';
  }
  const corpo = MODELO
    .replace("{{HEAD_EXTRA}}", `<link rel="stylesheet" href="/assets/css/loja.css" />\n  ${headExtra}`)
    .replaceAll("{{TITULO}}", esc(titulo))
    .replaceAll("{{DESCRICAO}}", esc(descricao))
    .replace("{{CONTEUDO}}", conteudo);
  return new Response(corpo, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

function rotuloPreco(p) {
  if (p.tipo === "orcamento") return `<span class="preco-orcamento">Sob medida · peça orçamento</span>`;
  const min = precoMinimo(p);
  if (min === null) return `<span class="preco-breve">Preço em breve</span>`;
  return p.variacoes ? `<span class="preco-a-partir">a partir de</span> ${reais(min)}` : reais(min);
}

function cartao(p) {
  const cat = categoriaPorSlug(p.categoria);
  return `        <a class="card-loja" href="/loja/${p.slug}">
          <span class="card-loja-foto"><img src="${foto(p, 0)}" alt="" width="600" height="600" loading="lazy" decoding="async" /></span>
          <span class="card-loja-texto">
            <span class="card-loja-cat">${esc(cat.nome)}</span>
            <h3>${esc(p.nome)}</h3>
            <span class="card-loja-preco">${rotuloPreco(p)}</span>
          </span>
        </a>`;
}

// ------------------------------------------------------------ /loja
export async function paginaLista(url, env) {
  const PRODUTOS = (await catalogoAtual(env)).filter((p) => p.ativo);
  const filtro = categoriaPorSlug(url.searchParams.get("categoria") || "");
  const cats = filtro ? [filtro] : CATEGORIAS;

  const filtros = [`<a href="/loja"${filtro ? "" : ' aria-current="page"'}>Todos</a>`]
    .concat(CATEGORIAS.map((c) => `<a href="/loja?categoria=${c.slug}"${filtro === c ? ' aria-current="page"' : ""}>${esc(c.nome)}</a>`))
    .map((a) => `        ${a}`).join("\n");

  const secoes = cats.map((c) => {
    const lista = PRODUTOS.filter((p) => p.categoria === c.slug);
    if (!lista.length) return "";
    return `    <section class="secao secao-loja" aria-labelledby="cat-${c.slug}">
      <h2 id="cat-${c.slug}">${esc(c.nome)}</h2>
      <div class="grade-loja">
${lista.map(cartao).join("\n")}
      </div>
    </section>`;
  }).join("\n\n");

  const conteudo = `
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / ${filtro ? `<a href="/loja">Loja</a> / ${esc(filtro.nome)}` : "Loja"}</p>
      <p class="sobretitulo">Loja online</p>
      <h1>${filtro ? esc(filtro.nome) : "Peças de madeira para comprar ou encomendar"}</h1>
      <p class="lead">Compre pelo site o que tem tamanho padrão. O que é feito sob medida vai para o orçamento, sem compromisso.</p>
      <nav class="filtros" aria-label="Categorias da loja">
${filtros}
      </nav>
    </section>

${secoes}
`;
  const titulo = filtro ? `${filtro.nome} | ${LOJA}` : `${LOJA} | ${MARCA.nomeCompleto}`;
  const descricao = filtro
    ? `${filtro.nome} da ${MARCA.nomeCompleto}: compre pelo site ou peça orçamento sob medida.`
    : MARCA.descricaoCurta;
  return html(env, titulo, descricao, conteudo);
}

// ------------------------------------------------------------ /loja/<produto>
export async function paginaProduto(slug, origem, env) {
  const PRODUTOS = (await catalogoAtual(env)).filter((x) => x.ativo);
  const p = produtoPorSlug(slug, PRODUTOS);
  if (!p) return paginaNaoEncontrada(env);
  const cat = categoriaPorSlug(p.categoria);
  const min = precoMinimo(p);

  const miniaturas = p.fotos.length > 1
    ? `<div class="miniaturas" role="group" aria-label="Fotos do produto">
${p.fotos.map((f, i) => `            <button type="button" class="miniatura"${i === 0 ? ' aria-current="true"' : ""} data-foto="${foto(p, i)}" data-grande="${foto(p, i, 1400)}" aria-label="Foto ${i + 1} de ${p.fotos.length}: ${esc(f)}" data-alt="${esc(f)}"><img src="${foto(p, i)}" alt="" width="600" height="600" loading="lazy" /></button>`).join("\n")}
          </div>`
    : "";

  let compra;
  if (p.tipo === "venda") {
    const temPreco = min !== null;
    const variacoes = p.variacoes
      ? `          <div class="campo">
            <label for="variacao">${esc(p.rotuloVariacao || "Opção")}</label>
            <select id="variacao" name="variacao" required>
${p.variacoes.map((v) => `              <option value="${esc(v.id)}" data-preco="${v.preco ?? ""}">${esc(v.nome)}${v.preco ? ` · ${reais(v.preco)}` : ""}</option>`).join("\n")}
            </select>
          </div>`
      : "";
    const escolhas = p.escolhas
      ? `          <div class="campo">
            <label for="escolha">${esc(p.escolhas.nome)}</label>
            <select id="escolha" name="escolha" required>
${p.escolhas.valores.map((v) => `              <option>${esc(v)}</option>`).join("\n")}
            </select>
          </div>`
      : "";
    compra = `        <form class="form-carrinho" data-produto="${p.slug}" data-preco="${p.preco ?? ""}">
${variacoes}
${escolhas}
          <div class="campo campo-qtd">
            <label for="quantidade">Quantidade</label>
            <input id="quantidade" name="quantidade" type="number" inputmode="numeric" min="1" max="99" value="1" required />
          </div>
          <button type="submit" class="botao"${temPreco ? "" : " disabled"}>${temPreco ? "Adicionar ao carrinho" : "Preço em breve"}</button>
          <p class="form-status" role="status" aria-live="polite"></p>
        </form>
        ${temPreco ? "" : `<p class="aviso-preco">O preço deste item ainda não está no site. <a href="/orcamento?produto=Outro&amp;item=${encodeURIComponent(p.nome)}">Peça pelo orçamento</a> e receba o valor por e-mail.</p>`}`;
  } else {
    compra = `        <p class="aviso-medida">Feito sob medida para o seu espaço. Conte as medidas no orçamento e receba o valor por e-mail.</p>
        <a class="botao" href="/orcamento?produto=Outro&amp;item=${encodeURIComponent(p.nome)}">Pedir orçamento</a>`;
  }

  const relacionados = PRODUTOS.filter((x) => x.categoria === p.categoria && x !== p).slice(0, 3);

  const conteudo = `
    <section class="secao produto-pagina">
      <p class="trilha"><a href="/">Início</a> / <a href="/loja">Loja</a> / <a href="/loja?categoria=${cat.slug}">${esc(cat.nome)}</a></p>
      <div class="produto-grade">
        <div class="produto-fotos">
          <figure class="foto-principal">
            <a href="${foto(p, 0, 1400)}" target="_blank" rel="noopener" class="ampliar" aria-label="Ampliar a foto">
              <img id="foto-principal" src="${foto(p, 0)}" alt="${esc(p.fotos[0] || p.nome)}" width="600" height="600" fetchpriority="high" />
            </a>
          </figure>
          ${miniaturas}
        </div>
        <div class="produto-info">
          <p class="sobretitulo">${esc(cat.nome)}</p>
          <h1>${esc(p.nome)}</h1>
          <p class="produto-preco" aria-live="polite">${rotuloPreco(p)}</p>
          <p class="lead">${esc(p.resumo)}</p>
          <ul class="lista-check">
${p.itens.map((i) => `            <li>${esc(i)}</li>`).join("\n")}
          </ul>
          ${p.nota ? `<p class="nota-produto">${esc(p.nota)}</p>` : ""}
${compra}
          ${p.sku ? `<p class="sku">Código: ${esc(p.sku)}</p>` : ""}
        </div>
      </div>
    </section>
${relacionados.length ? `
    <section class="secao secao-loja" aria-labelledby="relacionados">
      <h2 id="relacionados">Mais em ${esc(cat.nome)}</h2>
      <div class="grade-loja">
${relacionados.map(cartao).join("\n")}
      </div>
    </section>` : ""}
`;

  // Dados estruturados (Google): produto, com preço só quando houver
  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nome,
    ...(p.sku ? { sku: p.sku } : {}),
    description: p.resumo,
    image: p.fotos.map((f, i) => new URL(foto(p, i, 1400), origem).href),
    brand: { "@type": "Brand", name: MARCA.nome },
  };
  if (p.tipo === "venda" && min !== null) {
    ld.offers = { "@type": "Offer", priceCurrency: "BRL", price: min.toFixed(2), availability: "https://schema.org/InStock" };
  }
  const head = `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;

  return html(env, `${p.nome} | ${LOJA}`, p.resumo.slice(0, 160), conteudo, head);
}

// ------------------------------------------------------------ /loja/carrinho
export function paginaCarrinho(env) {
  const conteudo = `
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / <a href="/loja">Loja</a> / Carrinho</p>
      <p class="sobretitulo">Carrinho</p>
      <h1>Seu carrinho</h1>
    </section>

    <section class="secao">
      <h2 class="so-leitor">Itens do carrinho</h2>
      <div id="carrinho" class="carrinho" data-estado="carregando">
        <p class="carrinho-vazio">Carregando…</p>
      </div>
      <noscript><p>O carrinho precisa de JavaScript ligado no navegador.</p></noscript>
    </section>
`;
  return html(env, `Carrinho | ${LOJA}`, `Itens escolhidos na ${LOJA}.`, conteudo, '<meta name="robots" content="noindex" />');
}

export function paginaNaoEncontrada(env) {
  const conteudo = `
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / <a href="/loja">Loja</a></p>
      <p class="sobretitulo">Não encontrado</p>
      <h1>Este produto não está na loja</h1>
      <p class="lead">Ele pode ter mudado de endereço. <a href="/loja">Ver todos os produtos</a> ou <a href="/orcamento">pedir um orçamento</a>.</p>
    </section>
`;
  return html(env, `Produto não encontrado | ${LOJA}`, `Produto não encontrado na ${LOJA}.`, conteudo, '<meta name="robots" content="noindex" />', 404);
}

// ------------------------------------------------------------ /api/loja/produtos
export async function apiProdutos(env) {
  const dados = (await catalogoAtual(env)).filter((p) => p.ativo).map((p) => ({
    slug: p.slug,
    nome: p.nome,
    tipo: p.tipo,
    preco: p.tipo === "venda" && !p.variacoes ? p.preco : null,
    variacoes: p.tipo === "venda" && p.variacoes ? p.variacoes : null,
    escolhas: p.escolhas || null,
    foto: foto(p, 0),
  }));
  return Response.json(dados, { headers: { "Cache-Control": "no-cache" } });
}

// ------------------------------------------------------------ /loja/checkout
export function paginaCheckout(env) {
  const conteudo = `
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / <a href="/loja">Loja</a> / <a href="/loja/carrinho">Carrinho</a> / Finalizar compra</p>
      <p class="sobretitulo">Finalizar compra</p>
      <h1>Seus dados e pagamento</h1>
    </section>

    <section class="secao">
      <div class="checkout" data-estado="carregando">
        <div class="checkout-passos">
          <form class="form-checkout caixa" id="form-checkout" novalidate>
            <h2>1. Seus dados e entrega</h2>
            <div class="campo campo-largo">
              <label for="ck-nome">Nome completo</label>
              <input id="ck-nome" name="nome" type="text" autocomplete="name" required minlength="3" maxlength="100" />
            </div>
            <div class="campo">
              <label for="ck-email">E-mail</label>
              <input id="ck-email" name="email" type="email" autocomplete="email" required maxlength="150" />
            </div>
            <div class="campo">
              <label for="ck-telefone">Telefone <span class="opcional">(opcional)</span></label>
              <input id="ck-telefone" name="telefone" type="tel" autocomplete="tel" maxlength="30" />
            </div>
${RETIRADA.ativo ? `            <fieldset class="campo-largo modo-entrega">
              <legend>Como você quer receber?</legend>
              <label class="opcao-entrega"><input type="radio" name="entrega" value="entrega" checked /> <span><strong>Entrega no meu endereço</strong><small>Frete calculado pelo CEP</small></span></label>
              <label class="opcao-entrega"><input type="radio" name="entrega" value="retirada" /> <span><strong>Retirar na loja</strong><small>Sem frete · ${esc(RETIRADA.local)}</small></span></label>
            </fieldset>
            <div class="caixa-retirada campo-largo" id="ck-retirada" hidden>
              <p><strong>Retirada:</strong> ${esc(RETIRADA.endereco)}</p>
              <p>${esc(cap(RETIRADA.horario))} · ${esc(RETIRADA.prazo)}. Avisamos pelo e-mail quando estiver pronto.</p>
            </div>
` : ""}            <div class="campos-endereco campo-largo" id="ck-endereco">
            <div class="campo">
              <label for="ck-cep">CEP</label>
              <input id="ck-cep" name="cep" type="text" inputmode="numeric" autocomplete="postal-code" required pattern="\\d{5}-?\\d{3}" maxlength="9" placeholder="00000-000" aria-describedby="ck-frete" />
              <p class="frete-info" id="ck-frete" aria-live="polite">Digite o CEP para calcular o frete.</p>
            </div>
            <div class="campo campo-largo">
              <label for="ck-rua">Rua</label>
              <input id="ck-rua" name="rua" type="text" autocomplete="address-line1" required minlength="3" maxlength="150" placeholder="Preenchida pelo CEP" />
            </div>
            <div class="campo">
              <label for="ck-numero">Número</label>
              <input id="ck-numero" name="numero" type="text" inputmode="numeric" autocomplete="address-line2" required maxlength="10" placeholder="Ex.: 120 ou S/N" />
            </div>
            <div class="campo">
              <label for="ck-complemento">Complemento <span class="opcional">(opcional)</span></label>
              <input id="ck-complemento" name="complemento" type="text" maxlength="60" placeholder="Apto, bloco, casa..." />
            </div>
            <div class="campo">
              <label for="ck-bairro">Bairro</label>
              <input id="ck-bairro" name="bairro" type="text" autocomplete="address-level3" required maxlength="80" />
            </div>
            <div class="campo">
              <label for="ck-cidade">Cidade</label>
              <input id="ck-cidade" name="cidade" type="text" autocomplete="address-level2" required maxlength="80" />
              <input id="ck-uf" name="uf" type="hidden" />
            </div>
            <p class="aviso-preco campo-largo">Entrega própria saindo de ${esc(ORIGEM_FRETE.nome)}. Fora da área de entrega, o frete é combinado por e-mail depois do pedido.</p>
            </div>
            <div class="campo campo-largo">
              <label for="ck-observacao">Observação <span class="opcional">(opcional)</span></label>
              <textarea id="ck-observacao" name="observacao" rows="3" maxlength="500" placeholder="Ponto de referência, melhor horário..."></textarea>
            </div>
            ${env && env.LOJA_MODO_DEMO === "1" ? `<p class="aviso-demo campo-largo"><strong>Demonstração:</strong> use um nome e um endereço de exemplo. Os pedidos de teste são apagados em ${DIAS_DEMO} dias.</p>` : ""}
            <button type="submit" class="botao campo-largo">Continuar para o pagamento</button>
            <p class="aceite campo-largo">Ao continuar, você concorda com as <a href="/politicas">políticas da loja</a> (entrega, troca, desistência e privacidade).</p>
            <p class="form-status campo-largo" role="status" aria-live="polite"></p>
          </form>

          <div class="caixa pagamento" id="pagamento" hidden>
            <h2>2. Pagamento</h2>
            <div id="pagamento-brick"></div>
            <div id="pagamento-demo" hidden>
              <p>Este é o <strong>protótipo</strong>: o pagamento é simulado e nenhuma cobrança é feita.</p>
              <div class="demo-metodos" role="group" aria-label="Simular pagamento">
                <button type="button" class="botao" data-demo="pix">Simular Pix</button>
                <button type="button" class="botao botao-secundario" data-demo="credit_card">Simular cartão</button>
              </div>
            </div>
            <p class="form-status" id="pagamento-status" role="status" aria-live="polite"></p>
          </div>
        </div>

        <aside class="carrinho-resumo checkout-resumo" aria-labelledby="resumo-titulo">
          <h2 id="resumo-titulo">Resumo</h2>
          <ul class="resumo-itens" id="resumo-itens"><li>Carregando…</li></ul>
          <p><span>Subtotal</span><strong id="resumo-subtotal">—</strong></p>
          <p><span>Frete</span><span id="resumo-frete">informe o CEP</span></p>
          <p class="resumo-total"><span>Total</span><strong id="resumo-total">—</strong></p>
          <a class="link-seta" href="/loja/carrinho">Voltar ao carrinho</a>
${condicoes()}
        </aside>
      </div>
      <noscript><p>Para finalizar a compra, é preciso ter o JavaScript ligado no navegador.</p></noscript>
    </section>
`;
  return html(env, `Finalizar compra | ${LOJA}`, `Dados de entrega e pagamento do pedido na ${LOJA}.`, conteudo,
    '<meta name="robots" content="noindex" />\n  <script src="/assets/js/checkout.js" defer></script>');
}

// ------------------------------------------------------------ /loja/pedido/<id>
export function paginaPedido(env) {
  const conteudo = `
    <section class="cabecalho-pagina">
      <p class="trilha"><a href="/">Início</a> / <a href="/loja">Loja</a> / Pedido</p>
      <p class="sobretitulo">Seu pedido</p>
      <h1 id="pedido-titulo">Pedido</h1>
      <p class="lead" id="pedido-lead">Carregando…</p>
    </section>

    <section class="secao">
      <h2 class="so-leitor">Situação do pedido</h2>
      <div class="pedido" id="pedido" data-estado="carregando">
        <div class="caixa pedido-status">
          <section id="pagamento-instrucoes" class="pagamento-instrucoes" hidden aria-live="polite"></section>
          <div id="pedido-demo" hidden>
            <p>Protótipo: simule a confirmação do pagamento.</p>
            <button type="button" class="botao" id="demo-aprovar">Simular pagamento aprovado</button>
          </div>
          <p class="form-status" id="pedido-status" role="status" aria-live="polite"></p>
          <div class="pedido-entrega" id="pedido-entrega" hidden></div>
        </div>
        <aside class="carrinho-resumo" aria-labelledby="pedido-resumo-titulo">
          <h2 id="pedido-resumo-titulo">Itens</h2>
          <ul class="resumo-itens" id="pedido-itens"></ul>
          <p><span>Subtotal</span><span id="pedido-subtotal">—</span></p>
          <p><span id="pedido-frete-rotulo">Frete</span><span id="pedido-frete">—</span></p>
          <p class="resumo-total"><span>Total</span><strong id="pedido-total">—</strong></p>
          <button type="button" class="botao botao-secundario" id="pedido-imprimir">Guardar comprovante (imprimir ou PDF)</button>
        </aside>
      </div>
    </section>

    <section class="secao desistencia" id="desistencia" hidden aria-labelledby="desistencia-titulo">
      <div class="caixa">
        <h2 id="desistencia-titulo">Desistir da compra</h2>
        <p>Você pode desistir em até ${POLITICAS.diasDesistencia} dias depois de receber o pedido, sem precisar explicar o motivo. Devolvemos tudo o que você pagou, inclusive o frete, e a coleta do produto fica por nossa conta. <a href="/politicas#desistencia">Como funciona</a>.</p>
        <div id="desistencia-feita" class="desistencia-feita" hidden tabindex="-1"></div>
        <details id="desistencia-abrir">
          <summary>Quero desistir desta compra</summary>
          <form id="form-desistencia" class="form-desistencia" novalidate>
            <div class="campo">
              <label for="des-email">E-mail usado na compra</label>
              <input id="des-email" name="email" type="email" autocomplete="email" required maxlength="150" />
            </div>
            <div class="campo">
              <label for="des-motivo">Motivo <span class="opcional">(opcional)</span></label>
              <textarea id="des-motivo" name="motivo" rows="2" maxlength="500"></textarea>
            </div>
            <button type="submit" class="botao botao-secundario">Confirmar a desistência</button>
            <p class="form-status" id="desistencia-status" role="status" aria-live="polite"></p>
          </form>
        </details>
      </div>
    </section>

    <section class="secao comprovante-vendedor" aria-labelledby="vendedor-titulo">
      <h2 id="vendedor-titulo">Quem vende</h2>
      <p>${esc(VENDEDOR.nome)} · ${esc(VENDEDOR.documento)} · ${esc(VENDEDOR.endereco)} · <a href="mailto:${esc(VENDEDOR.email)}">${esc(VENDEDOR.email)}</a> · ${esc(VENDEDOR.telefone)}</p>
      <p>Condições desta compra: <a href="/politicas">políticas da loja</a> (versão de ${esc(POLITICAS.atualizadoEm)}).</p>
    </section>
`;
  return html(env, `Seu pedido | ${LOJA}`, `Situação do pedido na ${LOJA}.`, conteudo,
    '<meta name="robots" content="noindex" />\n  <script src="/assets/js/pedido.js" defer></script>');
}

const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);

/** Resumo das condições antes de pagar (Decreto 7.962/2013, art. 4º, I). */
function condicoes() {
  return `          <div class="condicoes">
            <h3>Antes de pagar</h3>
            <ul>
              <li><strong>Prazo:</strong> <span id="condicao-prazo">aparece quando você escolher a entrega</span>.</li>
              <li><strong>Desistência:</strong> até ${POLITICAS.diasDesistencia} dias depois de receber, pela página do pedido, com tudo devolvido, inclusive o frete.</li>
              <li><strong>Defeito:</strong> ${POLITICAS.diasGarantia} dias para avisar; trocamos, consertamos ou devolvemos o valor.</li>
              <li><strong>Nota fiscal:</strong> enviada para o seu e-mail.</li>
            </ul>
            <p>Vendido por ${esc(VENDEDOR.nome)}, ${esc(VENDEDOR.documento)}. <a href="/politicas">Políticas da loja</a></p>
          </div>`;
}
