-- =============================================================================
-- G-Calls S.A.S. — Migración H2: CRM de leads
-- Fecha: 2026-11-28
-- =============================================================================
-- Qué hace (todo lo que necesita H2, en una sola migración):
--   1. `contactos_leads`: agrega responsable (usuario del panel) y próxima acción
--      (texto + fecha), con sus índices y la llave foránea a `usuarios`.
--   2. Crea `leads_notas`: bitácora de notas de cada lead (autor y fecha).
--   3. Crea `leads_historial`: registro automático de cambios (estado,
--      responsable, próxima acción) con autor y fecha.
--   4. `cotizaciones`: la llave foránea a `contactos_leads` pasa de
--      ON DELETE CASCADE a ON DELETE RESTRICT, para que borrar un lead nunca
--      se lleve sus cotizaciones (un lead con cotizaciones no se puede borrar).
--
-- Seguridad de ejecución:
--   - Idempotente: cada paso revisa information_schema antes de actuar, así que
--     ejecutarla dos veces no produce errores ni duplicados.
--   - No borra tablas, columnas ni datos. Las columnas nuevas admiten NULL: los
--     leads existentes quedan "sin responsable" y "sin próxima acción".
--   - El único DROP es el de la llave foránea de `cotizaciones` (paso 4), que se
--     vuelve a crear de inmediato con RESTRICT. Solo se ejecuta si la llave
--     todavía está en CASCADE. No toca ninguna fila.
--   - Usa DATABASE(): funciona con cualquier nombre de base (en cPanel el
--     nombre lleva prefijo). Compatible con MySQL 8 y MariaDB 10.x.
--
-- Cómo ejecutarla (local, PowerShell, desde la raíz del repo):
--   1. Respaldo (fuera del repo):
--      mysqldump -u root -p --default-character-set=utf8mb4 gcalls_db --result-file=C:\Proyectos\gcalls-sas\respaldo-antes-h2.sql
--   2. mysql -u root -p --default-character-set=utf8mb4 gcalls_db
--   3. En el prompt mysql>:  source migrations/2026-11-28_h2_crm_leads.sql
-- En producción: phpMyAdmin → base de datos → pestaña SQL → pegar y ejecutar.
-- =============================================================================


-- ── 1. contactos_leads: responsable y próxima acción ────────────────────────

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND COLUMN_NAME = 'responsable_id');
SET @sql := IF(@falta,
  'ALTER TABLE contactos_leads ADD COLUMN responsable_id INT UNSIGNED NULL DEFAULT NULL COMMENT ''Usuario del panel a cargo del lead (FK a usuarios.id)'' AFTER estado',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND COLUMN_NAME = 'proxima_accion');
SET @sql := IF(@falta,
  'ALTER TABLE contactos_leads ADD COLUMN proxima_accion VARCHAR(200) NULL DEFAULT NULL COMMENT ''Siguiente paso acordado con el lead -- ej: llamar para agendar visita'' AFTER responsable_id',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND COLUMN_NAME = 'proxima_accion_fecha');
SET @sql := IF(@falta,
  'ALTER TABLE contactos_leads ADD COLUMN proxima_accion_fecha DATE NULL DEFAULT NULL COMMENT ''Fecha limite de la proxima accion (vencida si es anterior a hoy)'' AFTER proxima_accion',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND INDEX_NAME = 'idx_leads_responsable');
SET @sql := IF(@falta, 'CREATE INDEX idx_leads_responsable ON contactos_leads (responsable_id)', 'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.STATISTICS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND INDEX_NAME = 'idx_leads_proxima_accion_fecha');
SET @sql := IF(@falta, 'CREATE INDEX idx_leads_proxima_accion_fecha ON contactos_leads (proxima_accion_fecha)', 'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

-- Si se elimina el usuario, el lead se conserva y queda sin responsable
SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
               WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads' AND CONSTRAINT_NAME = 'fk_leads_responsable');
SET @sql := IF(@falta,
  'ALTER TABLE contactos_leads ADD CONSTRAINT fk_leads_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id) ON DELETE SET NULL ON UPDATE CASCADE',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── 2. leads_notas ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS leads_notas (
  id          INT UNSIGNED  NOT NULL AUTO_INCREMENT COMMENT 'Identificador unico de la nota',
  lead_id     INT UNSIGNED  NOT NULL                COMMENT 'Lead al que pertenece la nota (FK a contactos_leads.id)',
  usuario_id  INT UNSIGNED  NULL DEFAULT NULL       COMMENT 'Autor de la nota (FK a usuarios.id); NULL si el usuario ya no existe',
  texto       TEXT          NOT NULL                COMMENT 'Contenido de la nota, texto plano',
  creado_en   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Fecha y hora de la nota',

  PRIMARY KEY (id),
  KEY idx_leads_notas_lead (lead_id, creado_en),

  -- Las notas son parte del lead: si se borra el lead, se borran con el
  CONSTRAINT fk_leads_notas_lead
    FOREIGN KEY (lead_id) REFERENCES contactos_leads (id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  -- Si se elimina el usuario, la nota se conserva sin autor
  CONSTRAINT fk_leads_notas_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    ON DELETE SET NULL ON UPDATE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Notas de seguimiento de cada lead';


-- ── 3. leads_historial ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS leads_historial (
  id              INT UNSIGNED  NOT NULL AUTO_INCREMENT COMMENT 'Identificador unico del cambio',
  lead_id         INT UNSIGNED  NOT NULL                COMMENT 'Lead modificado (FK a contactos_leads.id)',
  usuario_id      INT UNSIGNED  NULL DEFAULT NULL       COMMENT 'Quien hizo el cambio (FK a usuarios.id); NULL si el usuario ya no existe',
  campo           VARCHAR(30)   NOT NULL                COMMENT 'Que cambio: estado, responsable o proxima_accion',
  valor_anterior  VARCHAR(255)  NULL DEFAULT NULL       COMMENT 'Valor legible antes del cambio (NULL = vacio)',
  valor_nuevo     VARCHAR(255)  NULL DEFAULT NULL       COMMENT 'Valor legible despues del cambio (NULL = vacio)',
  creado_en       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Fecha y hora del cambio',

  PRIMARY KEY (id),
  KEY idx_leads_historial_lead (lead_id, creado_en),

  CONSTRAINT fk_leads_historial_lead
    FOREIGN KEY (lead_id) REFERENCES contactos_leads (id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  CONSTRAINT fk_leads_historial_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    ON DELETE SET NULL ON UPDATE CASCADE

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='Historial automatico de cambios de cada lead';


-- ── 4. cotizaciones: CASCADE → RESTRICT ──────────────────────────────────────

SET @cascada := (SELECT COUNT(*) > 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
                 WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones'
                   AND CONSTRAINT_NAME = 'fk_cotizaciones_lead' AND DELETE_RULE = 'CASCADE');
SET @sql := IF(@cascada, 'ALTER TABLE cotizaciones DROP FOREIGN KEY fk_cotizaciones_lead', 'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;

SET @falta := (SELECT COUNT(*) = 0 FROM information_schema.REFERENTIAL_CONSTRAINTS
               WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'cotizaciones' AND CONSTRAINT_NAME = 'fk_cotizaciones_lead');
SET @sql := IF(@falta,
  'ALTER TABLE cotizaciones ADD CONSTRAINT fk_cotizaciones_lead FOREIGN KEY (lead_id) REFERENCES contactos_leads (id) ON DELETE RESTRICT ON UPDATE CASCADE',
  'DO 0');
PREPARE paso FROM @sql; EXECUTE paso; DEALLOCATE PREPARE paso;


-- ── Verificación (solo lectura) ──────────────────────────────────────────────
SELECT 'contactos_leads' AS tabla, COUNT(*) AS columnas_nuevas
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contactos_leads'
   AND COLUMN_NAME IN ('responsable_id', 'proxima_accion', 'proxima_accion_fecha')
UNION ALL
SELECT CONCAT('fk_cotizaciones_lead: ', DELETE_RULE), 0
  FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'fk_cotizaciones_lead';
