-- =============================================================================
-- G-Calls S.A.S. — Migración H4: gestión de usuarios desde el panel
-- Fecha: 2026-12-23
-- =============================================================================
-- Qué hace:
--   1. `usuarios.activo`: 1 = puede entrar; 0 = desactivado (no se borra, para
--      conservar quién escribió cada nota, cotización e historial).
--   2. `usuarios.sesion_version`: sube al cambiar la contraseña o desactivar la
--      cuenta; las sesiones abiertas con otra versión dejan de servir.
--
-- IMPORTANTE — orden de publicación:
--   Ejecutar ANTES de desplegar el código que la usa. El código nuevo consulta
--   estas columnas al iniciar sesión: sin ellas nadie podría entrar al panel.
--   El código anterior funciona igual con las columnas ya creadas.
--
-- Seguridad de ejecución:
--   - Idempotente: revisa information_schema antes de actuar.
--   - No borra ni modifica datos: los usuarios existentes quedan activos.
--   - Usa DATABASE(): funciona con cualquier nombre de base (en cPanel el
--     nombre lleva prefijo). Compatible con MySQL 8 y MariaDB 10.x.
--
-- Cómo ejecutarla (local, PowerShell, desde la raíz del repo):
--   1. Respaldo (fuera del repo):
--      mysqldump -u root -p --default-character-set=utf8mb4 --single-transaction --set-gtid-purged=OFF gcalls_db --result-file=C:\Proyectos\gcalls-sas\respaldo-antes-h4-usuarios.sql
--   2. mysql -u root -p --default-character-set=utf8mb4 gcalls_db
--   3. En el prompt mysql>:  source migrations/2026-12-23_h4_usuarios.sql
-- En producción: phpMyAdmin → base de datos → pestaña SQL → pegar y ejecutar.
-- =============================================================================


-- ── 1. usuarios.activo ───────────────────────────────────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'activo');
SET @sql := IF(@falta,
  'ALTER TABLE usuarios ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1 COMMENT ''1 = puede entrar al panel; 0 = desactivado (no se borra)'' AFTER rol',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── 2. usuarios.sesion_version ───────────────────────────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'sesion_version');
SET @sql := IF(@falta,
  'ALTER TABLE usuarios ADD COLUMN sesion_version INT UNSIGNED NOT NULL DEFAULT 1 COMMENT ''Sube al cambiar la contrasena o desactivar: cierra las sesiones abiertas'' AFTER activo',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── Verificación (solo lectura) ──────────────────────────────────────────────
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios'
ORDER BY ORDINAL_POSITION;
