-- Ruta del proyecto: lo que no aplica (la PMO lo define al abrirlo) y las puertas para pasar de etapa (se aprueban en la Central)
ALTER TABLE pm_proyectos ADD COLUMN no_aplica TEXT;   -- JSON { clave: motivo }
CREATE TABLE pm_puertas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, proyecto_id INTEGER NOT NULL,
  desde TEXT NOT NULL, hacia TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente',       -- pendiente | aprobado | rechazado | anulada
  resumen TEXT, nota TEXT, solicitado_por TEXT, solicitado_nombre TEXT,
  decision_por TEXT, decision_en TEXT, decision_nota TEXT,
  created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_puertas_p ON pm_puertas (business_id, proyecto_id, estado);
