# Site da TechGrill

Landing page da **TechGrill churrasqueiras e parrillas** (Instagram [@techgrill](https://www.instagram.com/techgrill/)).
Gerada pela ferramenta `novo-cliente` a partir da vitrine da barbearia (tema escuro) e reescrita à mão para o negócio.
Daqui em diante é HTML normal: edite direto.

## De onde veio o conteúdo
Do perfil @techgrill no Instagram (bio, destaques e legendas dos posts), em 08/12/2026:
- Bio: churrasqueiras, parrillas e acessórios em inox AISI304; "compromisso com produtos de qualidade e os melhores preços".
- Produtos: braseiros com isolamento térmico e revestimento refratário (tamanhos padrão 52×42, 62×52 e 72×52, ou sob medida); grill elevatório e parrilla uruguaia; espetos fixos, giratórios ou elevatórios (linha básica ou premium); coifas inox; revestimentos, molduras e suportes; cestos grelha e ralos com grelha; lareiras a álcool, a gás ou a lenha, em inox AISI304 ou corten.
- Construtoras: exaustão coletiva em edifícios verticais (mecânica ou natural), "funcionamento garantido".
- Obras marcadas nos posts: Jardins, Vila Madalena, Pinheiros, Perdizes, Aclimação, Real Parque Morumbi, Guarulhos e Juquehy.

## Visual
- Cores do logo: aço inox (cinzas) e a chama vermelha. Variáveis no topo de `assets/css/style.css`.
- Botões vermelhos `#C62828` com texto branco (5,6:1); sobretítulos e links em `#FF6B4A` (6,6:1 sobre o fundo).
- Fontes: Playfair Display (títulos, parecida com a serifa do logo) e Inter.
- Ilustração do topo em SVG (coifa, espetos, grelha, chamas e braseiro "AISI304"); as chamas param com "reduzir movimento".
- Marca no menu: chama em SVG + "TechGrill" em texto. Favicon em `assets/img/favicon.svg`.

## Pendências (pedir para ela)
- [ ] **WhatsApp:** está com o número provisório `(11) 90000-0000`. Trocar `5511900000000` em `assets/js/whats.js` e nos 11 links `wa.me` do `index.html` (localizar e substituir).
- [ ] **Fotos reais das obras:** 5 espaços em "Obras" (`<figure class="foto">`). Pedir os originais (o Instagram comprime) e salvar em `assets/img/` como WebP, com `<img alt="...">` dentro de cada `figure`.
- [ ] **Logo:** se ela tiver o arquivo (PNG ou SVG), dá para trocar a marca do menu e o favicon.
- [ ] **Confirmar com ela:**
  - o 4º tamanho padrão de braseiro (o post repete "72x52");
  - se a instalação está inclusa (passo 4 de "Como funciona");
  - a área atendida (hoje: São Paulo e Grande São Paulo; litoral e outras cidades sob consulta);
  - se quer preços ou "a partir de" (hoje não há preços na página).
- [ ] **Domínio:** a bio aponta para `www.techgrill.com.br`, que não abriu em 08/12/2026. Ver se o domínio é dela e está ativo; se for, esta página pode ir para lá.

## Publicar
1. Repositório próprio da cliente no GitHub (como foi com a `LPSilvia`), com o conteúdo desta pasta.
2. Cloudflare: Workers & Pages → criar a partir do repositório (build vazio, deploy `npx wrangler deploy`). O `wrangler.jsonc` já está com o projeto `techgrill`.
3. Apontar o domínio, com o DNS na Cloudflare.
4. "Pronta pro Google" depois do domínio: canonical e `og:url`/`og:image`, `sitemap.xml`, `robots.txt`, dados estruturados (LocalBusiness) e Search Console.
