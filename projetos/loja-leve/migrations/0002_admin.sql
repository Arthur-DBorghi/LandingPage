-- Painel /admin: ajustes de produto feitos sem mexer no código,
-- andamento da entrega dos pedidos e registro do que foi feito no painel.

-- Por cima do catálogo do arquivo (src/loja/catalogo.js): ligar/desligar e preço
CREATE TABLE ajustes_produto (
  slug             TEXT PRIMARY KEY,
  ativo            INTEGER NOT NULL DEFAULT 1,
  preco_centavos   INTEGER,          -- produto sem variações
  precos_variacoes TEXT,             -- JSON {"id da variação": centavos}
  atualizado_em    INTEGER NOT NULL
);

-- Depois de pago: separando → enviado → entregue (ou cancelado)
ALTER TABLE pedidos ADD COLUMN andamento TEXT;
ALTER TABLE pedidos ADD COLUMN nota_interna TEXT;

CREATE TABLE registro_admin (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  criado_em INTEGER NOT NULL,
  usuario   TEXT,
  acao      TEXT NOT NULL,
  alvo      TEXT,
  detalhe   TEXT
);
CREATE INDEX registro_admin_data ON registro_admin (criado_em);
