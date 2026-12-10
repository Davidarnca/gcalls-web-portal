-- =============================================================================
-- G-Calls S.A.S. — Migración H3 (PR C): fecha de envío de las cotizaciones
-- Fecha: 2026-12-10
-- =============================================================================
-- Qué hace:
--   1. `cotizaciones.fecha_envio` (DATE, NULL): día (hora de Colombia) en que la
--      cotización se marcó como enviada. La vigencia cuenta desde esa fecha.
--      NULL mientras la cotización sea borrador.
--   (Los índices por estado y por fecha de creación ya existen desde schema.sql.)
--
-- Requiere: migrations/2026-12-10_h3_cotizaciones.sql ya ejecutada.
--
-- Seguridad de ejecución:
--   - Idempotente: revisa information_schema antes de cada paso; ejecutarla dos
--     veces no produce errores ni duplicados.
--   - No borra tablas, columnas, llaves ni datos. Las cotizaciones existentes
--     quedan con fecha_envio NULL (siguen en borrador).
--   - Usa DATABASE(): funciona con cualquier nombre de base (en cPanel lleva
--     prefijo). Compatible con MySQL 8 y MariaDB 10.x.
--
-- Cómo ejecutarla (local, PowerShell, desde la raíz del repo):
--   1. Respaldo (fuera del repo):
--      mysqldump -u root -p --default-character-set=utf8mb4 --single-transaction --set-gtid-purged=OFF gcalls_db --result-file=C:\Proyectos\gcalls-sas\respaldo-antes-h3-envio.sql
--   2. mysql -u root -p --default-character-set=utf8mb4 gcalls_db
--   3. En el prompt mysql>:  source migrations/2026-12-10_h3_cotizaciones_envio.sql
-- En producción: phpMyAdmin → base de datos → pestaña SQL → pegar y ejecutar.
-- =============================================================================


-- ── 1. cotizaciones.fecha_envio ──────────────────────────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND COLUMN_NAME = 'fecha_envio');
SET @sql := IF(@falta,
  'ALTER TABLE cotizaciones ADD COLUMN fecha_envio DATE NULL DEFAULT NULL COMMENT ''Dia (hora de Colombia) en que se marco como enviada; la vigencia cuenta desde aqui'' AFTER estado',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── Verificación (solo lectura) ──────────────────────────────────────────────
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones'
ORDER BY ORDINAL_POSITION;
