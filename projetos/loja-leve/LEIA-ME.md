# Loja leve (demonstração)

Site + loja + painel para pequeno negócio, reaproveitando a loja feita para um cliente real, **sem a identidade dele**. A marca é fictícia (Cerne Ateliê de Madeira), os produtos, preços e dados da empresa são inventados e as fotos são marcadores de lugar.

Projeto à parte do site principal: tem o próprio Worker, o próprio banco e as próprias prévias. A pasta `projetos/` não é publicada pelo site principal (`.assetsignore` da raiz).

## O que tem
- **Site:**
  - páginas fixas: `/`, `/orcamento`, `/obrigado`, `/politicas`;
  - modo claro e escuro;
  - WhatsApp flutuante;
  - orçamento por e-mail (sem e-mail configurado, só registra);
  - rodapé de todas as páginas com quem vende: razão social, CNPJ (ou CPF), endereço, e-mail e telefone.
- **Políticas (`/politicas`):** quem vende, compra e pagamento, entrega e retirada, desistência, defeitos e garantia, nota fiscal, privacidade (LGPD) e atendimento. O texto sai de `marca.js` e `frete.js`: mudou a regra, a página muda junto. **É um modelo:** cada loja de verdade revisa com o contador ou o advogado dela.
- **Loja:**
  - lista com filtro por categoria e página de cada produto (variações com preço, escolhas sem preço, itens sob medida que vão para o orçamento);
  - carrinho e checkout com **entrega ou retirada na loja**. Na entrega, o endereço vem pelo CEP e o frete sai da região (valor fixo, com "grátis acima de") ou da distância;
  - resumo das condições antes de pagar (prazo, desistência, defeito, nota fiscal, quem vende) e aceite das políticas;
  - pagamento pelo Mercado Pago (Payment Brick, API de Orders) ou simulado quando não há credenciais;
  - página do pedido com Pix e boleto, como vai chegar (entrega ou retirada), comprovante para imprimir ou salvar em PDF e **"Desistir da compra"**: o cliente pede ali mesmo, com o e-mail da compra, e vê a confirmação com data e protocolo na hora.
- **Painel `/admin`:**
  - resumo: para enviar, aguardando pagamento, vendas e valor do mês, e aviso de desistências esperando resposta;
  - pedidos com filtros (inclusive "Desistências"), busca e planilha CSV;
  - detalhe do pedido: itens, cliente, link de WhatsApp, endereço ou retirada, histórico do pagamento e link da página do pedido para mandar ao cliente;
  - desistência: data, prazo desde a entrega, motivo e o passo a passo, com a confirmação pronta para enviar por e-mail ou WhatsApp;
  - andamento (separando, saiu para entrega ou pronto para retirar, entregue ou retirado, cancelado) e anotação interna;
  - produtos: ligar e desligar e trocar preços na lista; **editar** nome, categoria, resumo, detalhes, opções com preço e escolhas; **incluir** e **excluir** produtos; **enviar fotos** (reduzidas no navegador, guardadas no próprio D1); "voltar ao original" para os itens do catálogo.
- **Demonstração pública (`PAINEL_VITRINE`):** o `/admin` abre para qualquer um, só com pedidos de exemplo, e nada é salvo. Pedidos de visitantes no checkout são apagados em 7 dias.

## Onde mexer para outro cliente
| O quê | Arquivo |
|---|---|
| Nome, textos, cidade, WhatsApp, e-mail, opções do orçamento, origem do frete | `src/loja/marca.js` (`MARCA`, `EMAIL`, `OPCOES_ORCAMENTO`, `ORIGEM_FRETE`) |
| Quem vende e regras das políticas (prazos, nota fiscal, sob medida) | `src/loja/marca.js` (`VENDEDOR`, `POLITICAS`) |
| Retirada, regiões com valor fixo e frete por distância | `src/loja/frete.js` (`RETIRADA`, `REGIOES`, `DISTANCIA`) |
| Produtos, categorias, preços e fotos de partida | `src/loja/catalogo.js` (depois, o lojista ajusta pelo painel) |
| Cores | `assets/css/style.css` (variáveis no topo e no modo claro) |
| Ilustração, textos da página inicial e o texto das políticas | `ferramentas/gerar-paginas.mjs` |

Depois de mudar a marca, o frete ou o gerador, rode **`node ferramentas/gerar-paginas.mjs`**. Ele reescreve `index.html`, `orcamento.html`, `obrigado.html`, `politicas.html` e `src/loja/modelo.html`, e o CI confere se as páginas estão iguais ao gerador.

## Colocar a demonstração no ar (Cloudflare)
1. **Banco D1:**
   - Storage & Databases → D1 → Create, nome `loja-leve`;
   - copie o **Database ID** e cole no `wrangler.jsonc`, nos dois lugares com `COLE-AQUI-O-ID-DO-BANCO`;
   - no Console do banco, rode o conteúdo de `migrations/0001_loja.sql`, depois o de `0002_admin.sql` e o de `0003_politicas_entrega_produtos.sql`, nessa ordem.
2. **Worker:**
   - Workers & Pages → Create → Import a repository → `LandingPage`;
   - nome `loja-leve`;
   - **Root directory:** `projetos/loja-leve`;
   - **Build command:** vazio;
   - **Deploy command:** `npx wrangler deploy`;
   - **Branch de produção:** `loja-leve`, enquanto o projeto viver nessa branch.
3. **Endereço:** o `wrangler.jsonc` já pede o domínio `loja-demo.arthurborghi.com.br` (`routes` com `custom_domain`). No primeiro deploy, a Cloudflare cria o DNS e o certificado sozinha, porque o domínio está na mesma conta. Para outro nome, troque ali.
4. **Painel:** na demonstração, `PAINEL_VITRINE = "1"` deixa o `/admin` aberto só com exemplos. **Não precisa do Cloudflare Access.**
5. **Mercado Pago (opcional):**
   - para testar com cartão e Pix de teste, cadastre `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` como secrets e `MP_PUBLIC_KEY` em `vars`;
   - webhook: `https://loja-demo.arthurborghi.com.br/api/loja/webhook`, evento Order;
   - sem credenciais, o checkout mostra "Simular Pix" e "Simular cartão".

## Loja de cliente (diferenças)
- `LOJA_MODO_DEMO = "0"` e `PAINEL_VITRINE = "0"` (ou apagar as duas).
- **Proteger o `/admin`** com o Cloudflare Access (sem isso o painel responde "Painel fechado"):
  - Zero Trust → Access → Applications → Add → Self-hosted;
  - domínio do cliente, caminhos `admin` e `api/admin` (dois destinos no mesmo app), política com o e-mail do lojista;
  - copie a **Application Audience (AUD) Tag** e o nome da equipe (o `xxx` de `xxx.cloudflareaccess.com`);
  - cole em `ACCESS_AUD` e `ACCESS_EQUIPE` no `wrangler.jsonc` (em `vars` e em `previews.vars`).

  O Worker confere o token do Access de novo a cada requisição, então esquecer um caminho não abre o painel.
- `VENDEDOR` e `POLITICAS` com os dados reais, revisados pelo contador ou advogado do cliente.
- Conta do Mercado Pago **do cliente** (o dinheiro cai direto para ele).

## Testes (pasta `testes/`)
- `npm ci`, depois `npx playwright test`. Sobem dois Workers locais com banco novo: um com o painel sem login e gravando (porta 4173) e outro igual à demonstração pública (porta 4174).
- **Cobertura:**
  - páginas sem erro e sem rolagem lateral;
  - WCAG 2.1 AA nos dois temas, incluindo o checkout, a página do pedido com a desistência, o painel com o pedido aberto, o editor de produto e o painel de demonstração;
  - compra completa com entrega e com retirada;
  - o servidor ignora preço e frete vindos do navegador;
  - pedidos simultâneos;
  - regras do frete (região por CEP e por cidade, grátis acima de, distância, a combinar, retirada);
  - políticas e identificação de quem vende no rodapé e no checkout;
  - desistência: e-mail errado, confirmação na hora, uma vez só, só do próprio site, aparece no painel e sai de "para enviar";
  - painel: login do Access, proteção das alterações, ligar e desligar, troca de preço, andamento, planilha CSV, incluir produto com opções, enviar foto e trocar a principal, editar e voltar ao original, excluir, validação do produto;
  - vitrine pública: abre sem login, só com exemplos, e não salva nada; fora do modo demonstração, continua fechada;
  - limpeza dos pedidos de demonstração com mais de 7 dias.
- `npm run lighthouse` e `npm run estresse` (este com o servidor rodando).
- **CI:** `.github/workflows/loja-leve.yml`, só quando esta pasta muda.

## Limites conhecidos
- **Nota fiscal:** a loja não emite. O lojista emite pelo emissor dele e manda por e-mail.
- **E-mail para o comprador:** não há (o envio de e-mail usado aqui, o Email Routing da Cloudflare, só manda para endereços verificados). A confirmação do pedido e da desistência é a página do pedido; o painel tem a mensagem pronta para o lojista mandar por e-mail ou WhatsApp.
- **Estoque:** não há controle por quantidade. Item que acabou é desligado no painel.
- **Frete:** entrega própria (região ou distância) ou retirada. Transportadora fica "a combinar".
- **Fotos pelo painel:** até 6 por produto, guardadas no D1 (cerca de 200 KB por foto; o plano grátis do D1 tem 500 MB por banco).
- **Catálogo:** até 80 produtos (o produto é para catálogo pequeno).
- **Políticas:** modelo de texto, não substitui a revisão de um profissional.
