-- Evaluación financiera por periodo: ahorro mensual durante N meses frente a la inversión, con tasa de descuento anual.
-- VPN, TIR y payback se calculan solos (src/api/flujo.js). Las columnas viejas (ahorro_anual, payback en años, riesgo_anio) quedan sin uso.
ALTER TABLE pm_financiera ADD COLUMN periodo_meses INTEGER;
ALTER TABLE pm_financiera ADD COLUMN inversion INTEGER;
ALTER TABLE pm_financiera ADD COLUMN tasa REAL;
ALTER TABLE pm_financiera ADD COLUMN ahorro_total INTEGER;
ALTER TABLE pm_financiera ADD COLUMN payback_meses REAL;
