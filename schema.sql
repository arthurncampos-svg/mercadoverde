-- ============================================================
-- Mercado Verde — esquema do banco de dados (Cloudflare D1 / SQLite)
-- Rode uma vez para criar as tabelas (veja o README.md).
-- "IF NOT EXISTS" = rodar de novo não apaga nada.
-- ============================================================

-- Usuários cadastrados. A senha NUNCA fica em texto puro:
-- guardamos só o hash PBKDF2 com salt (ver src/worker.js).
CREATE TABLE IF NOT EXISTS usuarios (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nome       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,          -- único: um cadastro por e-mail
  senha_hash TEXT NOT NULL,                 -- formato: pbkdf2$iteracoes$salt$hash
  papel      TEXT NOT NULL DEFAULT 'cliente'
             CHECK (papel IN ('cliente', 'admin')),
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Sessões de login. O navegador guarda um token aleatório num
-- cookie; aqui guardamos só o HASH desse token. Se o banco
-- vazar, ninguém consegue usar os hashes para entrar.
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id),
  expira_em  TEXT NOT NULL,                 -- ISO 8601 (UTC)
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Pedidos. itens_json guarda a lista de itens com nome e preço
-- da época da compra; total_centavos é recalculado no servidor.
CREATE TABLE IF NOT EXISTS pedidos (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id      INTEGER NOT NULL REFERENCES usuarios(id),
  itens_json      TEXT NOT NULL,
  total_centavos  INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pagamento-simulado',
  criado_em       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id);
CREATE INDEX IF NOT EXISTS idx_pedidos_usuario ON pedidos(usuario_id);
