-- Flujo del programa original: etapas (puertas) del proyecto, documentos por etapa, órdenes internas con sus solicitudes,
-- evaluación financiera (ahorro / riesgo), riesgo de oportunidad perdida y la matriz de riesgos en porcentajes. Solo agrega; no borra nada.

-- Proyecto: etapa en la que va (cuando está activo), distribución estratégica y enlace al documento del proyecto
ALTER TABLE pm_proyectos ADD COLUMN etapa TEXT;              -- ideacion | factibilidad | desarrollo | escalamiento | cierre
ALTER TABLE pm_proyectos ADD COLUMN distribucion TEXT;       -- Fortalecer | Crecer | Transformar
ALTER TABLE pm_proyectos ADD COLUMN enlace_doc TEXT;         -- enlace al documento del proyecto (Drive, SharePoint…)
UPDATE pm_proyectos SET etapa = CASE fase WHEN 'inicio' THEN 'ideacion' WHEN 'planificacion' THEN 'factibilidad' WHEN 'cierre' THEN 'cierre' ELSE 'desarrollo' END WHERE etapa IS NULL;

-- Documentación necesaria por etapa (Ideación, Factibilidad, Desarrollo, Cierre, Cambios): enlace o archivo, observaciones y calificación 0–100
CREATE TABLE pm_metodo (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  linea TEXT NOT NULL,                                       -- ideacion | factibilidad | desarrollo | cierre | cambios
  tipo TEXT NOT NULL DEFAULT 'DOC',                          -- DOC | PPT | XLSX | PDF | LINK
  nombre TEXT NOT NULL, enlace TEXT, archivo_key TEXT, archivo_nombre TEXT, archivo_mime TEXT,
  observaciones TEXT, calificacion INTEGER NOT NULL DEFAULT 0,
  creado_por TEXT, autor TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_metodo_proyecto ON pm_metodo (business_id, proyecto_id, linea);

-- Solicitudes de orden interna: piden nuevo CAPEX, GCAPEX u OPEX para el proyecto (se aprueban en la central)
CREATE TABLE pm_solicitudes_oi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fecha TEXT, autor TEXT, capex INTEGER NOT NULL DEFAULT 0, gcapex INTEGER NOT NULL DEFAULT 0, opex INTEGER NOT NULL DEFAULT 0,
  comentario TEXT, estado TEXT NOT NULL DEFAULT 'pendiente',  -- pendiente | aprobada | rechazada
  decision_por TEXT, decision_en TEXT, decision_nota TEXT, creado_por TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_solicitudes_oi_proyecto ON pm_solicitudes_oi (business_id, proyecto_id);

-- Órdenes internas (antes «órdenes de ejecución»): aprueban el gasto del dinero
ALTER TABLE pm_ordenes ADD COLUMN orden TEXT;                -- número de la orden interna (ERP)
ALTER TABLE pm_ordenes ADD COLUMN tipo_orden TEXT;           -- Gasto | Activo
ALTER TABLE pm_ordenes ADD COLUMN inversion TEXT;            -- capex | gcapex | opex
ALTER TABLE pm_ordenes ADD COLUMN centro_costo TEXT;
ALTER TABLE pm_ordenes ADD COLUMN activo_fijo TEXT;          -- activo fijo en curso
ALTER TABLE pm_ordenes ADD COLUMN tipo_activo TEXT;
ALTER TABLE pm_ordenes ADD COLUMN activo_productivo INTEGER NOT NULL DEFAULT 0;
CREATE TABLE pm_ordenes_hist (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL, orden_id INTEGER NOT NULL,
  ts INTEGER NOT NULL, autor TEXT, accion TEXT NOT NULL, comentario TEXT
);
CREATE INDEX pm_ordenes_hist_orden ON pm_ordenes_hist (business_id, orden_id, ts);
CREATE INDEX pm_ordenes_hist_proyecto ON pm_ordenes_hist (business_id, proyecto_id, ts);

-- Evaluación financiera como en el original: indicadores de ahorro (mensual, anual, VPN, TIR, payback) o de riesgo (año corrido)
CREATE TABLE pm_financiera (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fecha TEXT, tipo TEXT NOT NULL DEFAULT 'ahorro',           -- ahorro | riesgo
  ahorro_mensual INTEGER, ahorro_anual INTEGER, vpn INTEGER, tir REAL, payback REAL, riesgo_anio INTEGER, comentario TEXT,
  creado_por TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_financiera_proyecto ON pm_financiera (business_id, proyecto_id);

-- Riesgo de oportunidad perdida (valor que se deja de ganar)
CREATE TABLE pm_oportunidad (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fecha TEXT, categoria TEXT, probabilidad INTEGER, impacto INTEGER, impacto_detallado TEXT, nivel INTEGER,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_oportunidad_proyecto ON pm_oportunidad (business_id, proyecto_id);

-- Matriz de riesgos del original: tipo del catálogo, evaluación y post-plan en %, acciones preventivas y correctivas con su estado
ALTER TABLE pm_riesgos ADD COLUMN tipo_riesgo TEXT;
ALTER TABLE pm_riesgos ADD COLUMN prob_pct INTEGER;
ALTER TABLE pm_riesgos ADD COLUMN imp_pct INTEGER;
ALTER TABLE pm_riesgos ADD COLUMN prob_post_pct INTEGER;
ALTER TABLE pm_riesgos ADD COLUMN imp_post_pct INTEGER;
ALTER TABLE pm_riesgos ADD COLUMN estado_preventivas TEXT;   -- Por hacer | En progreso | Listo
ALTER TABLE pm_riesgos ADD COLUMN correctivas TEXT;
ALTER TABLE pm_riesgos ADD COLUMN estado_correctivas TEXT;
UPDATE pm_riesgos SET prob_pct = probabilidad * 20, imp_pct = impacto * 20 WHERE prob_pct IS NULL;
