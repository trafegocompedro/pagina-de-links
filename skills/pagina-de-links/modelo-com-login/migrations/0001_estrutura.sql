-- Estrutura do banco da página de links.
-- As regras (CHECK) valem mesmo que alguém consiga mandar um valor por fora do formulário:
-- o próprio banco recusa tipo inventado, texto gigante ou um segundo administrador.

CREATE TABLE botoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo           TEXT    NOT NULL CHECK (tipo IN ('normal', 'destaque')),
  titulo         TEXT    NOT NULL CHECK (length(titulo) BETWEEN 1 AND 80),
  apoio          TEXT    NOT NULL DEFAULT '' CHECK (length(apoio) <= 160),
  url            TEXT    NOT NULL CHECK (length(url) BETWEEN 8 AND 2000),
  ativo          INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  ordem          INTEGER NOT NULL DEFAULT 0,
  criado_em      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  atualizado_em  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX idx_botoes_ordem ON botoes (ativo, ordem);

-- Configurações da página. Só as chaves desta lista existem.
CREATE TABLE config (
  chave TEXT PRIMARY KEY CHECK (chave IN (
    'perfil_nome', 'perfil_descricao', 'foto', 'cor_fundo', 'cor_botoes', 'cor_destaque', 'sal_ip'
  )),
  valor TEXT NOT NULL CHECK (length(valor) <= 400)
);

-- Uma única pessoa administra. O CHECK (id = 1) impede criar um segundo administrador.
CREATE TABLE admin (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT    NOT NULL CHECK (length(email) BETWEEN 3 AND 120),
  senha_hash    TEXT    NOT NULL,
  senha_sal     TEXT    NOT NULL,
  iteracoes     INTEGER NOT NULL,
  atualizado_em TEXT    NOT NULL
);

-- Sessões de login. Guardamos só o resumo (hash) do token: quem ler o banco não consegue entrar.
CREATE TABLE sessoes (
  token_hash TEXT    PRIMARY KEY,
  csrf       TEXT    NOT NULL,
  criada_em  INTEGER NOT NULL,
  expira_em  INTEGER NOT NULL,
  ultimo_uso INTEGER NOT NULL
);

-- Tentativas de login e de chave, para travar quem tenta adivinhar a senha.
CREATE TABLE tentativas (
  chave   TEXT    NOT NULL,
  momento INTEGER NOT NULL
);
CREATE INDEX idx_tentativas ON tentativas (chave, momento);

-- Chaves de acesso já usadas: cada chave serve uma vez só.
CREATE TABLE chaves_usadas (
  hash     TEXT    PRIMARY KEY,
  usada_em INTEGER NOT NULL
);

-- Histórico do que aconteceu no admin, para conferir se alguém mexeu sem autorização.
CREATE TABLE historico (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  momento TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  acao    TEXT    NOT NULL CHECK (length(acao) <= 40),
  detalhe TEXT    NOT NULL DEFAULT '' CHECK (length(detalhe) <= 200)
);
