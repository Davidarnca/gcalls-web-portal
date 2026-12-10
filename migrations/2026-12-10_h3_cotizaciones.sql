-- =============================================================================
-- G-Calls S.A.S. — Migración H3: cotizaciones
-- Fecha: 2026-12-10
-- =============================================================================
-- Qué hace:
--   1. `cotizaciones.usuario_id`: quién elaboró la cotización (FK a `usuarios`;
--      si el usuario se elimina, la cotización se conserva sin autor).
--   2. `cotizaciones.fecha_actualizacion`: se actualiza sola en cada modificación.
--
-- Seguridad de ejecución:
--   - Idempotente: cada paso revisa information_schema antes de actuar, así que
--     ejecutarla dos veces no produce errores ni duplicados.
--   - No borra tablas, columnas, llaves ni datos. No hay ninguna cotización
--     todavía, y las columnas nuevas admiten los valores por defecto.
--   - Usa DATABASE(): funciona con cualquier nombre de base (en cPanel el
--     nombre lleva prefijo). Compatible con MySQL 8 y MariaDB 10.x.
--
-- Cómo ejecutarla (local, PowerShell, desde la raíz del repo):
--   1. Respaldo (fuera del repo):
--      mysqldump -u root -p --default-character-set=utf8mb4 --single-transaction --set-gtid-purged=OFF gcalls_db --result-file=C:\Proyectos\gcalls-sas\respaldo-antes-h3.sql
--   2. mysql -u root -p --default-character-set=utf8mb4 gcalls_db
--   3. En el prompt mysql>:  source migrations/2026-12-10_h3_cotizaciones.sql
-- En producción: phpMyAdmin → base de datos → pestaña SQL → pegar y ejecutar.
-- =============================================================================


-- ── 1. cotizaciones.usuario_id ───────────────────────────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND COLUMN_NAME = 'usuario_id');
SET @sql := IF(@falta,
  'ALTER TABLE cotizaciones ADD COLUMN usuario_id INT UNSIGNED NULL DEFAULT NULL COMMENT ''Usuario que elaboro la cotizacion (FK a usuarios.id); NULL si ya no existe'' AFTER lead_id',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND INDEX_NAME = 'idx_cotizaciones_usuario');
SET @sql := IF(@falta, 'CREATE INDEX idx_cotizaciones_usuario ON cotizaciones (usuario_id)', 'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
               WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND CONSTRAINT_NAME = 'fk_cotizaciones_usuario');
SET @sql := IF(@falta,
  'ALTER TABLE cotizaciones ADD CONSTRAINT fk_cotizaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL ON UPDATE CASCADE',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── 2. cotizaciones.fecha_actualizacion ──────────────────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND COLUMN_NAME = 'fecha_actualizacion');
SET @sql := IF(@falta,
  'ALTER TABLE cotizaciones ADD COLUMN fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT ''Ultima modificacion de la cotizacion'' AFTER fecha_creacion',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── Verificación (solo lectura) ──────────────────────────────────────────────
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones'
ORDER BY ORDINAL_POSITION;
