# Loja leve (demonstração)

Site + loja + painel para pequeno negócio, reaproveitando a loja feita para um cliente real, **sem a identidade dele**. A marca é fictícia (Cerne Ateliê de Madeira), os produtos, preços e dados da empresa são inventados e as fotos são marcadores de lugar.

Projeto à parte do site principal, mas **sem Worker próprio**: no ar, a loja é a prévia da branch `loja-leve` do Worker do site (`arthurdefendiborghi`). Nessa branch, o `wrangler.jsonc` da raiz aponta para esta pasta em vez do site; no `main`, o site continua igual e a pasta `projetos/` não é publicada (`.assetsignore` da raiz). Por isso, a branch `loja-leve` **não entra no main do jeito que está**.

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
- **Modo demonstração (`PAINEL_VITRINE`):** o `/admin` abre sem login, só com pedidos de exemplo, e nada é salvo. Pedidos de teste feitos no checkout são apagados em 7 dias.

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

## Ver a demonstração (prévia do Worker do site)
A cada push na branch `loja-leve`, a Cloudflare publica sozinha a prévia, provavelmente em `https://loja-leve-arthurdefendiborghi.arthur-defborghi.workers.dev` (o endereço exato aparece no build da branch). Ela fica atrás do login do Access das prévias ("Previews only").

**Sem banco**, a loja, as políticas e o painel de exemplo abrem, mas o checkout avisa "A loja ainda está sendo configurada". Para a compra e a desistência funcionarem:
1. **Banco D1:**
   - Storage & Databases → D1 → Create, nome `loja-leve`;
   - no Console do banco, rode o conteúdo de `migrations/0001_loja.sql`, depois o de `0002_admin.sql` e o de `0003_politicas_entrega_produtos.sql`, nessa ordem;
   - copie o **Database ID**.
2. **Ligação:** no `wrangler.jsonc` **da raiz** (branch `loja-leve`), acrescente em `previews` e no nível de cima:
   `"d1_databases": [{ "binding": "DB", "database_name": "loja-leve", "database_id": "<id>", "migrations_dir": "projetos/loja-leve/migrations" }]`
   O comentário no fim do arquivo já traz a linha pronta.
3. O próximo push publica a prévia com o banco.

**Mostrar para alguém de fora:** a prévia pede o login do Access. Para um cliente ver, inclua o e-mail dele na política do Access das prévias, ou crie uma regra de "Bypass" só para o endereço desta prévia.

**Mercado Pago (opcional):** sem credenciais, o checkout mostra "Simular Pix" e "Simular cartão". Para pagamento de teste de verdade, cadastre `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` (secrets) e `MP_PUBLIC_KEY` (`vars`). O aviso do Mercado Pago (`/api/loja/webhook`) precisa passar pelo Access: sem uma regra de "Bypass" para esse caminho, só o pagamento simulado funciona.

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
