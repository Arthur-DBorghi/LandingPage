# Loja leve (demonstração)

Site + loja + painel para pequeno negócio, reaproveitando a loja feita para um cliente real, **sem a identidade dele**. A marca é fictícia (Cerne Ateliê de Madeira), os produtos e preços são inventados e as fotos são marcadores de lugar.

Projeto à parte do site principal: tem o próprio Worker, o próprio banco e as próprias prévias. A pasta `projetos/` não é publicada pelo site principal (`.assetsignore` da raiz).

## O que tem
- **Site:**
  - páginas fixas: `/`, `/orcamento`, `/obrigado`;
  - modo claro e escuro;
  - WhatsApp flutuante;
  - orçamento por e-mail (sem e-mail configurado, só registra).
- **Loja:**
  - lista com filtro por categoria e página de cada produto (variações com preço, escolhas sem preço, itens sob medida que vão para o orçamento);
  - carrinho e checkout com endereço pelo CEP e frete por distância;
  - pagamento pelo Mercado Pago (Payment Brick, API de Orders) ou simulado quando não há credenciais;
  - página do pedido com Pix e boleto.
- **Painel `/admin`:**
  - resumo: para enviar, aguardando pagamento, vendas e valor do mês;
  - pedidos com filtros, busca e planilha CSV;
  - detalhe do pedido: itens, cliente, link de WhatsApp, endereço e histórico do pagamento;
  - andamento da entrega (separando, saiu para entrega, entregue, cancelado) e anotação interna;
  - produtos: ligar e desligar e trocar preços sem publicar código, com "voltar ao original".

## Onde mexer para outro cliente
| O quê | Arquivo |
|---|---|
| Nome, textos, cidade, WhatsApp, e-mail, opções do orçamento, origem do frete | `src/loja/marca.js` |
| Produtos, categorias, preços e fotos | `src/loja/catalogo.js` |
| Valores do frete | `src/loja/frete.js` (`REGRAS`) |
| Cores | `assets/css/style.css` (variáveis no topo e no modo claro) |
| Ilustração e textos da página inicial | `ferramentas/gerar-paginas.mjs` |

Depois de mudar a marca ou o gerador, rode **`node ferramentas/gerar-paginas.mjs`**. Ele reescreve `index.html`, `orcamento.html`, `obrigado.html` e `src/loja/modelo.html`, e o CI confere se as páginas estão iguais ao gerador.

## Colocar no ar (Cloudflare)
1. **Banco D1:**
   - Storage & Databases → D1 → Create, nome `loja-leve`;
   - copie o **Database ID** e cole no `wrangler.jsonc`, nos dois lugares com `COLE-AQUI-O-ID-DO-BANCO`;
   - no Console do banco, rode o conteúdo de `migrations/0001_loja.sql` e depois o de `migrations/0002_admin.sql`.
2. **Worker:**
   - Workers & Pages → Create → Import a repository → `LandingPage`;
   - nome `loja-leve`;
   - **Root directory:** `projetos/loja-leve`;
   - **Build command:** vazio;
   - **Deploy command:** `npx wrangler deploy`;
   - **Branch de produção:** `loja-leve`, enquanto o projeto viver nessa branch;
   - endereço: `https://loja-leve.<sua-conta>.workers.dev`.
3. **Proteger o `/admin`** (sem isso o painel responde "Painel fechado"):
   - Zero Trust → Access → Applications → Add → Self-hosted;
   - domínio `loja-leve.<sua-conta>.workers.dev`, caminhos `admin` e `api/admin` (dois destinos no mesmo app), política com o seu e-mail;
   - copie a **Application Audience (AUD) Tag** e o nome da equipe (o `xxx` de `xxx.cloudflareaccess.com`);
   - cole em `ACCESS_AUD` e `ACCESS_EQUIPE` no `wrangler.jsonc` (em `vars` e em `previews.vars`).
   
   O Worker confere o token do Access de novo a cada requisição, então esquecer um caminho não abre o painel.
4. **Mercado Pago (opcional):**
   - para testar com cartão e Pix de teste, cadastre `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` como secrets e `MP_PUBLIC_KEY` em `vars`;
   - webhook: `https://loja-leve.<sua-conta>.workers.dev/api/loja/webhook`, evento Order;
   - sem credenciais, o checkout mostra "Simular Pix" e "Simular cartão".

## Testes (pasta `testes/`)
- `npm ci`, depois `npx playwright test` (sobe o Worker local com banco novo, modo protótipo e painel sem login).
- **Cobertura:**
  - páginas sem erro e sem rolagem lateral;
  - WCAG 2.1 AA nos dois temas, incluindo o painel com o pedido aberto;
  - compra completa;
  - o servidor ignora preço vindo do navegador;
  - pedidos simultâneos;
  - frete;
  - login do Access (token válido, outro público, vencido, adulterado);
  - proteção das alterações do painel;
  - ligar e desligar produto;
  - troca de preço;
  - andamento da entrega;
  - planilha CSV.
- `npm run lighthouse` e `npm run estresse` (este com o servidor rodando).
- **CI:** `.github/workflows/loja-leve.yml`, só quando esta pasta muda.

## Limites conhecidos
- **Nota fiscal:** a loja não emite. O lojista emite pelo emissor dele.
- **E-mail para o comprador:** não há. A confirmação é a página do pedido e o comprovante do Mercado Pago.
- **Estoque:** não há controle por quantidade. Item que acabou é desligado no painel.
- **Frete:** entrega própria por distância. Transportadora fica "a combinar".
