-- Modos de entrega (retirada, região, distância), desistência da compra
-- pelo próprio site, produtos editados ou criados no painel e fotos enviadas
-- pelo painel.

-- Como o pedido vai chegar: 'entrega' (endereço) ou 'retirada' (na loja).
-- Pedidos antigos ficam com NULL, que vale como 'entrega'.
ALTER TABLE pedidos ADD COLUMN entrega_modo TEXT;
-- Texto curto da regra usada: "Cotia (valor fixo)", "cerca de 23 km", local da retirada
ALTER TABLE pedidos ADD COLUMN entrega_detalhe TEXT;
-- Quando o andamento mudou pela última vez (conta o prazo depois da entrega)
ALTER TABLE pedidos ADD COLUMN andamento_em INTEGER;
-- Desistência pedida pelo cliente na página do pedido (Decreto 7.962/2013, art. 5º)
ALTER TABLE pedidos ADD COLUMN desistencia_em INTEGER;
ALTER TABLE pedidos ADD COLUMN desistencia_motivo TEXT;

-- Painel: textos, categoria, opções e preços editados por cima do arquivo
-- (dados = JSON com os campos do produto). novo = 1: produto criado no painel,
-- que não existe em src/loja/catalogo.js.
ALTER TABLE ajustes_produto ADD COLUMN dados TEXT;
ALTER TABLE ajustes_produto ADD COLUMN novo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ajustes_produto ADD COLUMN criado_em INTEGER;

-- Fotos enviadas pelo painel. A imagem fica em fotos_arquivo, uma linha por
-- tamanho, em base64 (o D1 devolve BLOB como lista de números, o que pesa).
CREATE TABLE fotos_produto (
  id        TEXT PRIMARY KEY,
  slug      TEXT NOT NULL,
  ordem     INTEGER NOT NULL,
  alt       TEXT,
  tipo      TEXT NOT NULL,          -- image/webp ou image/jpeg
  criado_em INTEGER NOT NULL
);
CREATE INDEX fotos_produto_slug ON fotos_produto (slug, ordem);

CREATE TABLE fotos_arquivo (
  foto_id TEXT NOT NULL,
  largura INTEGER NOT NULL,         -- 600 ou 1400
  dados   TEXT NOT NULL,            -- base64
  PRIMARY KEY (foto_id, largura)
);
