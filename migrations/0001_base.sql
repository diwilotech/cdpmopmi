-- Base común de las apps Diwilo (usuarios, negocios, sesiones, módulos, bitácora, MCP, ingreso con Google).
CREATE TABLE businesses (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,              -- dirección corta del negocio
  name        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'active',    -- active | disabled
  paid_until  TEXT,                              -- 'YYYY-MM-DD' inclusive (hora Colombia). NULL = sin límite. Lo fija Diwilo.
  archived_at TEXT,                              -- archivado desde Diwilo: nadie entra; a los 20 días se borra por lotes
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE users (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,           -- siempre en minúsculas
  name           TEXT,
  password_hash  TEXT,                           -- PBKDF2-SHA256; NULL = invitado que aún no crea su contraseña
  password_salt  TEXT,
  invite_hash    TEXT,                           -- SHA-256 del token del link de invitación / restablecer
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
, consent_at TEXT, consent_version TEXT, adult_confirmed_at TEXT);
CREATE INDEX users_invite ON users (invite_hash);
CREATE TABLE memberships (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id  TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'staff',    -- owner (uno por negocio) | admin | staff
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), modulos TEXT,
  PRIMARY KEY (user_id, business_id)
);
CREATE INDEX memberships_business ON memberships (business_id);
CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id  TEXT REFERENCES businesses(id) ON DELETE CASCADE,  -- negocio activo (NULL = aún no elige)
  expires_at   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE TABLE login_attempts (
  email         TEXT PRIMARY KEY,
  fails         INTEGER NOT NULL DEFAULT 0,
  locked_until  TEXT
);
CREATE TABLE sso_tickets (
  id           TEXT PRIMARY KEY,
  business_id  TEXT NOT NULL,
  user_id      TEXT NOT NULL,
  expires_at   TEXT NOT NULL
);
CREATE TABLE business_settings (
  business_id  TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  tema         TEXT NOT NULL DEFAULT 'violeta',   -- azul | indigo | violeta | rosa | rojo | naranja | verde | turquesa | grafito
  modo         TEXT NOT NULL DEFAULT 'light',     -- light | dark
  logo_key     TEXT,                              -- llave en R2 o NULL
  updated_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE business_modules (
  business_id  TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  modulo       TEXT NOT NULL,
  activo       INTEGER NOT NULL DEFAULT 1,
  desde        TEXT,                              -- 'YYYY-MM-DD' hora Colombia, inclusive
  hasta        TEXT,                              -- 'YYYY-MM-DD' hora Colombia, inclusive
  synced_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (business_id, modulo)
);
CREATE TABLE audit_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id  TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id      TEXT,
  origen       TEXT NOT NULL DEFAULT 'app',       -- app | mcp | diwilo
  modulo       TEXT,
  accion       TEXT NOT NULL,
  detalle      TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX audit_log_business ON audit_log (business_id, created_at);
CREATE TABLE auth_throttle (
  key           TEXT PRIMARY KEY,                 -- 'mail:<correo>' | 'ip:<ip>'
  fails         INTEGER NOT NULL DEFAULT 0,
  strikes       INTEGER NOT NULL DEFAULT 0,       -- cuántas veces se ha bloqueado
  locked_until  TEXT,
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE mcp_tokens (
  id            TEXT PRIMARY KEY,
  business_id   TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  token_hash    TEXT NOT NULL UNIQUE,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_used_at  TEXT,
  revoked_at    TEXT
);
CREATE INDEX mcp_tokens_business ON mcp_tokens (business_id);
CREATE TABLE business_modules_sync (
  business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE ingreso_pases (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, tipo TEXT NOT NULL, expira INTEGER NOT NULL);
CREATE TABLE usuarios_proveedores (
  proveedor TEXT NOT NULL, sub TEXT NOT NULL, user_id TEXT NOT NULL, email TEXT, created_at INTEGER,
  PRIMARY KEY (proveedor, sub)
);
CREATE INDEX usuarios_proveedores_user ON usuarios_proveedores (user_id);
