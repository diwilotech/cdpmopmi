-- Priorización 100 % automática: todo proyecto ya va con un objetivo estratégico (Fortalecer, Crecer, Transformar),
-- así que el criterio manual «Alineación estratégica» se desactiva (no se borra).
UPDATE pm_catalogos SET activo = 0 WHERE tipo = 'criterio' AND nombre = 'Alineación estratégica';
