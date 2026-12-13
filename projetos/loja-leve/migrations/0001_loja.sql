CREATE TABLE pedidos (
  id               TEXT PRIMARY KEY,          
  numero           INTEGER NOT NULL UNIQUE,   
  criado_em        INTEGER NOT NULL,          
  atualizado_em    INTEGER NOT NULL,
  status           TEXT NOT NULL,             
  nome             TEXT NOT NULL,
  email            TEXT NOT NULL,
  telefone         TEXT,
  cep              TEXT NOT NULL,
  endereco         TEXT NOT NULL,             
  observacao       TEXT,
  subtotal_centavos INTEGER NOT NULL,
  frete_centavos   INTEGER,                   
  total_centavos   INTEGER NOT NULL,
  metodo           TEXT,                      
  mp_pagamento_id  TEXT,                      
  demo             INTEGER NOT NULL DEFAULT 0 
);
CREATE INDEX pedidos_status_data ON pedidos (status, criado_em);
CREATE INDEX pedidos_mp ON pedidos (mp_pagamento_id);

CREATE TABLE itens_pedido (
  pedido_id      TEXT NOT NULL REFERENCES pedidos (id),
  slug           TEXT NOT NULL,
  nome           TEXT NOT NULL,                
  variacao       TEXT,
  escolha        TEXT,
  quantidade     INTEGER NOT NULL,
  preco_centavos INTEGER NOT NULL
);
CREATE INDEX itens_pedido_pedido ON itens_pedido (pedido_id);

CREATE TABLE eventos_pagamento (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id  TEXT NOT NULL REFERENCES pedidos (id),
  criado_em  INTEGER NOT NULL,
  origem     TEXT NOT NULL,                    
  status     TEXT NOT NULL,                    
  detalhe    TEXT                              
);
CREATE INDEX eventos_pagamento_pedido ON eventos_pagamento (pedido_id);
