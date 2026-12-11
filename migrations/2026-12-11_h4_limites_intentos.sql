-- =============================================================================
-- G-Calls S.A.S. — Migración H4 (PR B): límites de intentos (login y formulario)
-- Fecha: 2026-12-11
-- =============================================================================
-- Qué hace:
--   1. Crea la tabla `limites_intentos`: contadores por ventana de tiempo para
--      frenar fuerza bruta en el login (por correo y por IP) y envíos masivos del
--      formulario de contacto (por IP). La clave es un hash SHA-256: no se guarda
--      ni la IP ni el correo en claro. Los tiempos son segundos Unix calculados en
--      PHP (no dependen de la zona horaria del servidor MySQL).
--
-- Seguridad de ejecución:
--   - Idempotente: CREATE TABLE IF NOT EXISTS; ejecutarla dos veces no produce
--     errores ni duplicados.
--   - No borra ni modifica tablas, columnas ni datos existentes.
--   - Compatible con MySQL 8 y MariaDB 10.x.
--
-- Cómo ejecutarla (local, PowerShell, desde la raíz del repo):
--   1. Respaldo (fuera del repo):
--      mysqldump -u root -p --default-character-set=utf8mb4 --single-transaction --set-gtid-purged=OFF gcalls_db --result-file=C:\Proyectos\gcalls-sas\respaldo-antes-h4-limites.sql
--   2. mysql -u root -p --default-character-set=utf8mb4 gcalls_db
--   3. En el prompt mysql>:  source migrations/2026-12-11_h4_limites_intentos.sql
-- En producción: no hace falta si la base se crea con schema.sql (ya la incluye).
-- =============================================================================

CREATE TABLE IF NOT EXISTS limites_intentos (
  clave            CHAR(64)      NOT NULL               COMMENT 'SHA-256 de tipo + valor (IP o correo); nunca el valor en claro',
  tipo             VARCHAR(20)   NOT NULL               COMMENT 'login_email, login_ip o contacto_ip',
  intentos         INT UNSIGNED  NOT NULL DEFAULT 0     COMMENT 'Intentos dentro de la ventana actual',
  ventana_inicio   INT UNSIGNED  NOT NULL               COMMENT 'Inicio de la ventana (segundos Unix)',
  bloqueado_hasta  INT UNSIGNED  NOT NULL DEFAULT 0     COMMENT 'Bloqueado hasta este instante (segundos Unix); 0 = sin bloqueo',

  PRIMARY KEY (clave),
  KEY idx_limites_intentos_ventana (ventana_inicio)

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Contadores de intentos para limitar login y formulario de contacto';


-- ── Verificación (solo lectura) ──────────────────────────────────────────────
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'limites_intentos'
ORDER BY ORDINAL_POSITION;
