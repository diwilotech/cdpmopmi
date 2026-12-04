CREATE TABLE businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  pin_hash TEXT,
  pin_salt TEXT,
  failed_pins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'admin', 'staff')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, business_id)
);
CREATE INDEX idx_memberships_business ON memberships(business_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE Projects (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  NombreProyecto TEXT NOT NULL,
  Fecha TEXT,
  "Año" INTEGER,
  Estado TEXT NOT NULL DEFAULT 'Borrador',
  "Descripción" TEXT,
  ObjetivoGeneral TEXT,
  "ObjetivosEspecíficos" TEXT,
  Plataforma TEXT,
  PMEncargado TEXT,
  "DistribuciónEstratégica" TEXT,
  "PonderaciónMCT" TEXT,
  "TipoInversión" TEXT,
  InicioFinTiempo INTEGER DEFAULT 0,
  DiasTiempo INTEGER DEFAULT 0,
  PorcentajeTiempo REAL DEFAULT 0,
  CalificacionTiempo REAL DEFAULT 0,
  diaslaborableTiempo REAL DEFAULT 5,
  horaslaborableTiempo REAL DEFAULT 8,
  Presupuesto REAL DEFAULT 0,
  PorcentajeCosto REAL DEFAULT 0,
  "PorcentajeMétodo" REAL DEFAULT 0,
  ArchivosMetodo INTEGER DEFAULT 0,
  Cambios REAL DEFAULT 0,
  Riesgos REAL DEFAULT 0,
  UNIQUE (business_id, codigo)
);
CREATE INDEX idx_projects_business_year ON Projects(business_id, "Año");
CREATE INDEX idx_projects_business_status ON Projects(business_id, Estado);

CREATE TABLE Plataforma (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  color TEXT,
  UNIQUE (business_id, nombre)
);

CREATE TABLE DistribucionEstrategica (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  categoria TEXT NOT NULL,
  subtitulo TEXT NOT NULL,
  puntos_clave TEXT NOT NULL,
  UNIQUE (business_id, categoria)
);

CREATE TABLE PonderacionMCT (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  tiempo TEXT NOT NULL,
  costo TEXT NOT NULL,
  metodo TEXT NOT NULL,
  total TEXT NOT NULL
);

CREATE TABLE TipoInversion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  icono TEXT NOT NULL,
  UNIQUE (business_id, nombre)
);

CREATE TABLE responsables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  siglas TEXT NOT NULL DEFAULT '',
  nombre TEXT,
  plataforma TEXT,
  area TEXT
);

CREATE TABLE metodo_texto (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  linea TEXT NOT NULL,
  tipo TEXT NOT NULL,
  nombre TEXT NOT NULL
);

CREATE TABLE riesgo_tipo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  categoria TEXT,
  subcategoria TEXT,
  riesgo TEXT
);

CREATE TABLE costo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  anio INTEGER,
  mes TEXT,
  valor_presupuesto REAL DEFAULT 0,
  valor_ejecutado REAL DEFAULT 0,
  tipo TEXT,
  UNIQUE (business_id, codigo, anio, mes, tipo)
);

CREATE TABLE costo_financiera (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  fecha TEXT,
  categoria TEXT,
  ahorro_mensual TEXT,
  ahorro_anual TEXT,
  vpn TEXT,
  tir TEXT,
  payback TEXT,
  comentario TEXT
);

CREATE TABLE costo_ordenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  Orden TEXT,
  Tipo_Orden TEXT,
  Centro_Costo TEXT,
  Activo_fijo_Curso TEXT,
  Tipo_de_activo TEXT,
  Presupuesto REAL,
  Activo_real_productivo TEXT,
  Estado TEXT
);

CREATE TABLE costo_ordenes_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  Orden TEXT,
  Fecha TEXT,
  Autor TEXT,
  Accion TEXT,
  Comentario TEXT
);

CREATE TABLE costo_solicitud (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  fecha TEXT,
  autor TEXT,
  capex REAL,
  gcapex REAL,
  opex REAL,
  comentario TEXT
);

CREATE TABLE costo_riesgo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  fecha TEXT,
  categoria TEXT,
  probabilidad REAL,
  impacto REAL,
  impactodetallado TEXT,
  nivelderiesgo TEXT
);

CREATE TABLE metodo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  tipo TEXT NOT NULL,
  linea TEXT NOT NULL,
  documento TEXT,
  descripcion TEXT,
  estado TEXT NOT NULL DEFAULT '0',
  observaciones TEXT
);
CREATE INDEX idx_metodo_business_project ON metodo(business_id, codigo);

CREATE TABLE riesgos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  fecha TEXT,
  tipo TEXT,
  descripcion_riesgo TEXT,
  descripcion_causa TEXT,
  descripcion_impacto TEXT,
  evalucion_probabilidad INTEGER,
  evalucion_impacto INTEGER,
  evalucion_nivel INTEGER,
  estrategia_estrategia TEXT,
  estrategia_preventivas TEXT,
  estrategia_estado TEXT,
  postplan_probabilidad INTEGER,
  postplan_impacto INTEGER,
  postplan_amenaza TEXT,
  correctivas_descripcion TEXT,
  correctivas_estado TEXT
);
CREATE INDEX idx_riesgos_business_project ON riesgos(business_id, codigo);

CREATE TABLE tiempo_tareas (
  id TEXT NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  text TEXT NOT NULL,
  start_date TEXT NOT NULL,
  duration INTEGER NOT NULL,
  progress REAL DEFAULT 0,
  parent TEXT,
  open INTEGER DEFAULT 1,
  end_date TEXT,
  PRIMARY KEY (business_id, id)
);
CREATE INDEX idx_tiempo_tareas_project ON tiempo_tareas(business_id, codigo);

CREATE TABLE tiempo_enlaces (
  id TEXT NOT NULL,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  codigo TEXT NOT NULL,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  type TEXT NOT NULL,
  PRIMARY KEY (business_id, id)
);
CREATE INDEX idx_tiempo_enlaces_project ON tiempo_enlaces(business_id, codigo);
