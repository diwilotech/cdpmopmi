-- PMO PMI: cinco bloques (Dirección estratégica, Planificación, Ejecución, Control, Cierre y mejora) + dashboard en Inicio.
-- Toda tabla lleva business_id; las fechas created_at/updated_at son milisegundos (lib/crud.js).

-- Catálogos de la PMO (Configuración): plataforma | area | tipo_inversion | categoria_riesgo | criterio | plantilla
--   criterio  = criterio de priorización con su peso (%)
--   plantilla = entregable de la metodología que se copia a cada proyecto nuevo (fase en «fase»)
CREATE TABLE pm_catalogos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  tipo TEXT NOT NULL, nombre TEXT NOT NULL, detalle TEXT, color TEXT, peso REAL, fase TEXT,
  orden INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_catalogos_b ON pm_catalogos (business_id, tipo, orden);

-- 1. Dirección estratégica
CREATE TABLE pm_objetivos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  nombre TEXT NOT NULL, descripcion TEXT, perspectiva TEXT, indicador TEXT, meta TEXT, periodo TEXT,
  avance INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'activo', responsable TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_objetivos_b ON pm_objetivos (business_id);

CREATE TABLE pm_portafolios (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'portafolio',          -- portafolio | programa
  padre_id INTEGER,                                 -- el programa pertenece a un portafolio
  objetivo_id INTEGER, nombre TEXT NOT NULL, descripcion TEXT, responsable TEXT,
  presupuesto INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'activo',
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_portafolios_b ON pm_portafolios (business_id, tipo);

-- Proyecto (registro principal; ficha 360)
CREATE TABLE pm_proyectos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  codigo TEXT NOT NULL, nombre TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'propuesta',         -- propuesta | aprobado | en_ejecucion | en_pausa | cerrado | cancelado
  fase TEXT NOT NULL DEFAULT 'inicio',              -- inicio | planificacion | ejecucion | control | cierre
  portafolio_id INTEGER, programa_id INTEGER, objetivo_id INTEGER, plataforma_id INTEGER, area_id INTEGER, tipo_inversion_id INTEGER,
  sponsor TEXT, cliente TEXT, descripcion TEXT, objetivo_general TEXT, objetivos_especificos TEXT,
  alcance TEXT, incluye TEXT, excluye TEXT, supuestos TEXT, restricciones TEXT, criterios_exito TEXT,
  fecha_inicio TEXT, fecha_fin TEXT, presupuesto INTEGER NOT NULL DEFAULT 0,
  puntajes TEXT,                                    -- JSON { criterio_id: 1..5 } (priorización)
  prioridad REAL,                                   -- puntaje ponderado 0..100 (se calcula)
  peso_tiempo INTEGER NOT NULL DEFAULT 40, peso_costo INTEGER NOT NULL DEFAULT 40, peso_metodo INTEGER NOT NULL DEFAULT 20,
  cierre_fecha TEXT, cierre_resultado TEXT, cierre_cumplimiento INTEGER, cierre_satisfaccion INTEGER, cierre_aceptado_por TEXT,
  creado_por TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE UNIQUE INDEX pm_proyectos_codigo ON pm_proyectos (business_id, codigo);
CREATE INDEX pm_proyectos_estado ON pm_proyectos (business_id, estado);

-- Varios PM por proyecto: cada PM edita sus proyectos y puede sumar a otro PM
CREATE TABLE pm_proyecto_pms (
  business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL, user_id TEXT NOT NULL,
  agregado_por TEXT, created_at INTEGER,
  PRIMARY KEY (business_id, proyecto_id, user_id)
);
CREATE INDEX pm_proyecto_pms_user ON pm_proyecto_pms (business_id, user_id);

-- 2. Planificación: tiempo (cronograma), costos, recursos
CREATE TABLE pm_tareas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  grupo TEXT, nombre TEXT NOT NULL, descripcion TEXT, inicio TEXT, fin TEXT,
  avance INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'pendiente',   -- pendiente | en_curso | bloqueada | hecha
  hito INTEGER NOT NULL DEFAULT 0, depende_de INTEGER, responsable TEXT,
  horas_plan INTEGER, horas_real INTEGER, orden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_tareas_p ON pm_tareas (business_id, proyecto_id, orden);

CREATE TABLE pm_costos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  mes TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'capex', rubro TEXT,
  presupuesto INTEGER NOT NULL DEFAULT 0, ejecutado INTEGER NOT NULL DEFAULT 0, nota TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_costos_p ON pm_costos (business_id, proyecto_id, mes);

CREATE TABLE pm_recursos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  nombre TEXT NOT NULL, rol TEXT, tipo TEXT NOT NULL DEFAULT 'interno',         -- interno | externo | proveedor
  correo TEXT, dedicacion INTEGER NOT NULL DEFAULT 100, desde TEXT, hasta TEXT, costo_hora INTEGER,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_recursos_p ON pm_recursos (business_id, proyecto_id);

-- 3. Ejecución: entregables (metodología) y calidad
CREATE TABLE pm_entregables (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fase TEXT NOT NULL DEFAULT 'inicio', nombre TEXT NOT NULL, descripcion TEXT, responsable TEXT, fecha_compromiso TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente',        -- pendiente | en_curso | en_revision | aprobado | rechazado | no_aplica
  criterios TEXT, calidad TEXT NOT NULL DEFAULT 'sin_revisar', calidad_nota TEXT, revisado_por TEXT, revisado_en TEXT,
  archivo_key TEXT, archivo_nombre TEXT, archivo_mime TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_entregables_p ON pm_entregables (business_id, proyecto_id, fase);

-- 4. Control: riesgos, cambios, auditorías (los indicadores se calculan)
CREATE TABLE pm_riesgos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'amenaza', categoria TEXT, descripcion TEXT NOT NULL, causa TEXT, efecto TEXT,
  probabilidad INTEGER NOT NULL DEFAULT 3, impacto INTEGER NOT NULL DEFAULT 3,
  estrategia TEXT NOT NULL DEFAULT 'mitigar', plan TEXT, responsable TEXT, fecha_revision TEXT,
  estado TEXT NOT NULL DEFAULT 'identificado',     -- identificado | en_tratamiento | materializado | cerrado
  prob_residual INTEGER, imp_residual INTEGER, impacto_costo INTEGER,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_riesgos_p ON pm_riesgos (business_id, proyecto_id, estado);

CREATE TABLE pm_cambios (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  titulo TEXT NOT NULL, descripcion TEXT, motivo TEXT, solicitado_por TEXT, fecha TEXT,
  impacto_dias INTEGER, impacto_costo INTEGER, impacto_alcance TEXT,
  estado TEXT NOT NULL DEFAULT 'solicitado',       -- solicitado | en_analisis | aprobado | rechazado | implementado
  decision_por TEXT, decision_en TEXT, decision_nota TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_cambios_p ON pm_cambios (business_id, proyecto_id, estado);

CREATE TABLE pm_auditorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fecha TEXT, tipo TEXT NOT NULL DEFAULT 'calidad', auditor TEXT, alcance TEXT, hallazgos TEXT, acciones TEXT,
  calificacion INTEGER, estado TEXT NOT NULL DEFAULT 'planeada',   -- planeada | en_curso | con_hallazgos | cerrada
  fecha_cierre TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_auditorias_p ON pm_auditorias (business_id, proyecto_id);

-- 5. Cierre y mejora: lecciones, beneficios, evaluación financiera (resultados en pm_proyectos.cierre_*)
CREATE TABLE pm_lecciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  fecha TEXT, fase TEXT, categoria TEXT, tipo TEXT NOT NULL DEFAULT 'mejora',  -- acierto | mejora
  situacion TEXT NOT NULL, aprendizaje TEXT, recomendacion TEXT, autor TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_lecciones_p ON pm_lecciones (business_id, proyecto_id);

CREATE TABLE pm_beneficios (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  nombre TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'financiero',  -- financiero | operativo | estrategico | cliente | social
  indicador TEXT, linea_base TEXT, meta TEXT, resultado TEXT,
  valor_esperado INTEGER, valor_real INTEGER, fecha_medicion TEXT,
  estado TEXT NOT NULL DEFAULT 'esperado',         -- esperado | en_medicion | logrado | parcial | no_logrado
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_beneficios_p ON pm_beneficios (business_id, proyecto_id);

CREATE TABLE pm_evaluaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  nombre TEXT NOT NULL, fecha TEXT, inversion INTEGER NOT NULL DEFAULT 0, tasa REAL NOT NULL DEFAULT 12,
  flujos TEXT,                                     -- JSON [flujo año 1, año 2, …]
  vpn INTEGER, tir REAL, payback REAL, beneficio_costo REAL, comentario TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_evaluaciones_p ON pm_evaluaciones (business_id, proyecto_id);

-- Línea de tiempo de cada proyecto (ficha 360)
CREATE TABLE pm_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  ts INTEGER NOT NULL, user_id TEXT, autor TEXT, icono TEXT, texto TEXT NOT NULL
);
CREATE INDEX pm_historial_p ON pm_historial (business_id, proyecto_id, ts);
