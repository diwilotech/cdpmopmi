-- Oficina PMO: tipo de PMO del negocio, roles PMO de cada persona, órdenes de ejecución, bitácora de aprobaciones
-- y Documentación (biblioteca tipo Notas con plantillas PMI). Solo agrega tablas: no toca datos existentes.

-- Tipo y gobierno de la PMO (una fila por negocio)
CREATE TABLE IF NOT EXISTS pm_oficina (
  business_id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL DEFAULT 'control',       -- apoyo | control | directiva
  alcance TEXT NOT NULL DEFAULT 'empresarial', -- empresarial | departamental | programa | proyecto | centro_excelencia | agil
  mision TEXT, responsable TEXT,
  umbral_orden INTEGER,                        -- monto desde el que una orden de ejecución exige aprobación (NULL = todas)
  updated_at INTEGER
);

-- Rol PMO de cada persona del equipo (además del rol de acceso propietario / administrador / personal)
CREATE TABLE IF NOT EXISTS pm_miembros (
  business_id TEXT NOT NULL, user_id TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'miembro_equipo',  -- ver ROLES_PMO en src/lib/pmo.js
  cargo TEXT, area TEXT, certificaciones TEXT, -- JSON ["PMP","CAPM"…]
  updated_at INTEGER,
  PRIMARY KEY (business_id, user_id)
);

-- Órdenes de ejecución: autorizan iniciar un trabajo (alcance, responsable, fechas, presupuesto)
CREATE TABLE IF NOT EXISTS pm_ordenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  numero TEXT NOT NULL, titulo TEXT NOT NULL, alcance TEXT, entregables TEXT, responsable TEXT,
  fecha_inicio TEXT, fecha_fin TEXT, presupuesto INTEGER NOT NULL DEFAULT 0,
  prioridad TEXT NOT NULL DEFAULT 'media',     -- baja | media | alta | urgente
  estado TEXT NOT NULL DEFAULT 'borrador',     -- borrador | pendiente | aprobada | rechazada | en_ejecucion | completada | anulada
  solicitado_por TEXT, solicitado_en TEXT, decision_por TEXT, decision_en TEXT, decision_nota TEXT, cierre_nota TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS pm_ordenes_num ON pm_ordenes (business_id, numero);
CREATE INDEX IF NOT EXISTS pm_ordenes_p ON pm_ordenes (business_id, proyecto_id, estado);

-- Bitácora de la central de aprobaciones (quién decidió qué, cuándo y por qué)
CREATE TABLE IF NOT EXISTS pm_aprobaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  tipo TEXT NOT NULL,                          -- proyecto | orden | cambio | entregable | documento | cierre
  ref_id INTEGER NOT NULL, proyecto_id INTEGER, titulo TEXT,
  decision TEXT NOT NULL,                      -- aprobado | rechazado | implementado
  nota TEXT, user_id TEXT, autor TEXT, rol TEXT, ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pm_aprobaciones_b ON pm_aprobaciones (business_id, ts);

-- Documentación: documentos por bloques (como Notas), en carpetas; generales de la PMO o de un proyecto; plantillas PMI
CREATE TABLE IF NOT EXISTS pm_documentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  proyecto_id INTEGER,                         -- NULL = documento de la PMO
  carpeta TEXT NOT NULL DEFAULT 'General', fase TEXT, titulo TEXT NOT NULL, descripcion TEXT,
  bloques TEXT,                                -- JSON [{ tipo: titulo|subtitulo|texto|destacado|lista|numerada|separador|enlace|archivo, … }]
  estado TEXT NOT NULL DEFAULT 'borrador',     -- borrador | en_revision | aprobado | obsoleto
  plantilla INTEGER NOT NULL DEFAULT 0, origen_id INTEGER, version INTEGER NOT NULL DEFAULT 1,
  creado_por TEXT, autor TEXT, actualizado_por TEXT, decision_por TEXT, decision_en TEXT, decision_nota TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS pm_documentos_b ON pm_documentos (business_id, carpeta, proyecto_id);
