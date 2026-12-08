-- Tipos de inversión del programa original. Solo se renombran los que venían por defecto (los proyectos conservan su vínculo).
UPDATE pm_catalogos SET nombre = 'Productividad o mejora', detalle = 'Eficiencia y productividad' WHERE tipo = 'tipo_inversion' AND nombre = 'Mejora';
UPDATE pm_catalogos SET nombre = 'Capacidad vs. demanda', detalle = 'Amplía capacidad para atender la demanda' WHERE tipo = 'tipo_inversion' AND nombre = 'Crecimiento';
UPDATE pm_catalogos SET nombre = 'Sostenimiento de negocio', detalle = 'Mantiene la operación' WHERE tipo = 'tipo_inversion' AND nombre = 'Sostenimiento';
UPDATE pm_catalogos SET nombre = 'Inversión radical', detalle = 'Nuevo negocio, producto o tecnología' WHERE tipo = 'tipo_inversion' AND nombre = 'Cumplimiento';
