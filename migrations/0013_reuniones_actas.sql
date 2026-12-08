-- Reuniones, presentaciones y plazos de los proyectos (Agenda y cada etapa del módulo documental)
CREATE TABLE pm_reuniones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL,
  proyecto_id INTEGER,                          -- NULL = reunión general de la PMO
  etapa TEXT,                                   -- ideacion | factibilidad | desarrollo | cierre
  tipo TEXT NOT NULL DEFAULT 'reunion',         -- reunion | presentacion | plazo
  titulo TEXT NOT NULL, fecha TEXT NOT NULL, hora_ini TEXT, hora_fin TEXT,
  lugar TEXT, enlace TEXT, participantes TEXT, temas TEXT,
  estado TEXT NOT NULL DEFAULT 'programada',    -- programada | realizada | cancelada
  metodo_id INTEGER,                            -- acta de la reunión (fila del método con su documento)
  creado_por TEXT, autor TEXT, created_at INTEGER, updated_at INTEGER
);
CREATE INDEX pm_reuniones_f ON pm_reuniones (business_id, fecha);
CREATE INDEX pm_reuniones_p ON pm_reuniones (business_id, proyecto_id, etapa);
-- Toda etapa lleva su acta de reunión
INSERT INTO pm_catalogos (business_id, tipo, nombre, detalle, fase, orden, activo, created_at, updated_at)
SELECT b.business_id, 'documento_req', 'Acta de reunión', 'DOC', f.fase, 0, 1, CAST(strftime('%s','now') AS INTEGER) * 1000, CAST(strftime('%s','now') AS INTEGER) * 1000
FROM (SELECT DISTINCT business_id FROM pm_catalogos WHERE tipo = 'documento_req') b,
     (SELECT 'ideacion' fase UNION ALL SELECT 'factibilidad' UNION ALL SELECT 'desarrollo' UNION ALL SELECT 'cierre') f
WHERE NOT EXISTS (SELECT 1 FROM pm_catalogos x WHERE x.business_id = b.business_id AND x.tipo = 'documento_req' AND x.fase = f.fase AND LOWER(x.nombre) = LOWER('Acta de reunión'));
