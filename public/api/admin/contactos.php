<?php

declare(strict_types=1);

/**
 * /api/admin/contactos.php — CRM de leads
 *
 * GET              → listado paginado (admin, editor, viewer).
 *                    Filtros opcionales: estado, responsable (id | "sin"), accion (vencida | hoy | pendiente;
 *                    solo leads abiertos), q (nombre, empresa, correo o teléfono), pagina (desde 1),
 *                    por_pagina (10 | 25 | 50 | 100; 25 por defecto).
 *                    data: { leads, total, pagina, por_pagina, paginas, hoy, por_estado, acciones }
 *                    total = leads que cumplen los filtros; por_estado y acciones = conteos de toda la base.
 * GET ?id=N        → ficha de un lead con sus notas e historial (admin, editor, viewer).
 *                    data: { lead, notas, historial, cotizaciones, hoy } (del más reciente al más antiguo)
 * PATCH ?id=N      → cambios del lead (admin, editor). Exige X-CSRF-Token. Cuerpo: cualquier subconjunto de
 *                    { estado, responsable_id, proxima_accion, proxima_accion_fecha } (la próxima acción,
 *                    texto y fecha juntos). Cada campo que cambia queda en leads_historial. data: { lead }
 * DELETE ?id=N     → elimina el lead con sus notas e historial (SOLO admin). Exige X-CSRF-Token.
 *                    Si el lead tiene cotizaciones responde 409 y no borra nada (FK RESTRICT).
 *
 * 400 → validación (errors por campo) · 401/403 → sesión, rol o CSRF · 404 → lead
 * 405 → método · 409 → el lead tiene cotizaciones · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/leads.php';
require_once __DIR__ . '/../config/cotizaciones.php';

$metodo = $_SERVER['REQUEST_METHOD'];

if (!in_array($metodo, ['GET', 'PATCH', 'DELETE'], true)) {
    json_response(false, 'Método no permitido. Usa GET, PATCH o DELETE.', httpCode: 405);
}

// Autenticación y rol antes de cualquier acceso a datos (borrar: solo admin)
$usuario = match ($metodo) {
    'GET'    => require_auth(['admin', 'editor', 'viewer']),
    'PATCH'  => require_auth(['admin', 'editor']),
    'DELETE' => require_auth(['admin']),
};

/** Lee y valida ?id=; null si no viene */
function leads_id_de_query(): ?int
{
    if (!isset($_GET['id'])) {
        return null;
    }
    $id = is_string($_GET['id'])
        ? filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
        : false;
    if ($id === false) {
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }
    return $id;
}

/** Un lead por id con su servicio y responsable, o null */
function leads_buscar(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(LEADS_SQL_BASE . ' WHERE l.id = :id');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);
    return $fila === false ? null : lead_desde_fila($fila);
}

$pdo = null;

try {
    if ($metodo === 'GET') {
        $id = leads_id_de_query();
        $hoy = leads_hoy();

        // ── Ficha de un lead ─────────────────────────────────────────────────
        if ($id !== null) {
            $pdo = get_db_connection();
            $lead = leads_buscar($pdo, $id);
            if ($lead === null) {
                json_response(false, 'Lead no encontrado.', httpCode: 404);
            }

            $stmt = $pdo->prepare(
                'SELECT n.id, n.texto, n.creado_en, n.usuario_id, u.nombre AS autor
                 FROM leads_notas n
                 LEFT JOIN usuarios u ON u.id = n.usuario_id
                 WHERE n.lead_id = :id
                 ORDER BY n.creado_en DESC, n.id DESC'
            );
            $stmt->execute(['id' => $id]);
            $notas = array_map('nota_desde_fila', $stmt->fetchAll(PDO::FETCH_ASSOC));

            $stmt = $pdo->prepare(
                'SELECT h.id, h.campo, h.valor_anterior, h.valor_nuevo, h.creado_en, h.usuario_id, u.nombre AS autor
                 FROM leads_historial h
                 LEFT JOIN usuarios u ON u.id = h.usuario_id
                 WHERE h.lead_id = :id
                 ORDER BY h.creado_en DESC, h.id DESC'
            );
            $stmt->execute(['id' => $id]);
            $historial = array_map('historial_desde_fila', $stmt->fetchAll(PDO::FETCH_ASSOC));

            $stmt = $pdo->prepare(
                COTIZACIONES_SQL_BASE . ' WHERE c.lead_id = :id ORDER BY c.fecha_creacion DESC, c.id DESC'
            );
            $stmt->execute(['id' => $id]);
            $cotizaciones = array_map('cotizacion_resumen_desde_fila', $stmt->fetchAll(PDO::FETCH_ASSOC));

            json_response(true, 'Lead obtenido correctamente.', [
                'lead'         => $lead,
                'notas'        => $notas,
                'historial'    => $historial,
                'cotizaciones' => $cotizaciones,
                'hoy'          => $hoy,
            ]);
        }

        // ── Listado ──────────────────────────────────────────────────────────
        [$filtros, $errores] = leads_leer_filtros($_GET);
        if ($errores !== []) {
            json_response(false, 'Revisa los filtros.', ['errors' => $errores], 400);
        }

        $pdo = get_db_connection();
        [$where, $params] = leads_where($filtros, $hoy);

        $conteo = $pdo->prepare('SELECT COUNT(*) FROM contactos_leads l' . $where);
        $conteo->execute($params);
        $total = (int) $conteo->fetchColumn();

        // Filtrando por próxima acción, primero lo más urgente
        $orden = $filtros['accion'] !== null
            ? ' ORDER BY l.proxima_accion_fecha ASC, l.id DESC'
            : ' ORDER BY l.fecha_registro DESC, l.id DESC';

        $porPagina = $filtros['por_pagina'];
        $stmt = $pdo->prepare(LEADS_SQL_BASE . $where . $orden . ' LIMIT :limite OFFSET :desde');
        foreach ($params as $clave => $valor) {
            $stmt->bindValue($clave, $valor, is_int($valor) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $stmt->bindValue('limite', $porPagina, PDO::PARAM_INT);
        $stmt->bindValue('desde', ($filtros['pagina'] - 1) * $porPagina, PDO::PARAM_INT);
        $stmt->execute();
        $leads = array_map('lead_desde_fila', $stmt->fetchAll(PDO::FETCH_ASSOC));

        $porEstado = array_fill_keys(LEADS_ESTADOS, 0);
        foreach ($pdo->query('SELECT estado, COUNT(*) AS n FROM contactos_leads GROUP BY estado') as $fila) {
            if (isset($porEstado[$fila['estado']])) {
                $porEstado[$fila['estado']] = (int) $fila['n'];
            }
        }

        // Avisos de próxima acción (solo leads abiertos)
        $abiertos = "'" . implode("', '", LEADS_ESTADOS_ABIERTOS) . "'"; // constantes, nunca datos del usuario
        $avisos = $pdo->prepare(
            "SELECT
                 COALESCE(SUM(proxima_accion_fecha < :hoy1), 0) AS vencidas,
                 COALESCE(SUM(proxima_accion_fecha = :hoy2), 0) AS hoy
             FROM contactos_leads
             WHERE estado IN ({$abiertos}) AND proxima_accion_fecha IS NOT NULL"
        );
        $avisos->execute(['hoy1' => $hoy, 'hoy2' => $hoy]);
        $filaAvisos = $avisos->fetch(PDO::FETCH_ASSOC);

        json_response(true, 'Leads obtenidos correctamente.', [
            'leads'      => $leads,
            'total'      => $total,
            'pagina'     => $filtros['pagina'],
            'por_pagina' => $porPagina,
            'paginas'    => max(1, (int) ceil($total / $porPagina)),
            'hoy'        => $hoy,
            'por_estado' => $porEstado,
            'acciones'   => ['vencidas' => (int) $filaAvisos['vencidas'], 'hoy' => (int) $filaAvisos['hoy']],
        ]);
    }

    // ── PATCH y DELETE ───────────────────────────────────────────────────────
    if (!validate_csrf_token()) {
        json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
    }

    // ── DELETE ───────────────────────────────────────────────────────────────
    if ($metodo === 'DELETE') {
        $id = leads_id_de_query();
        if ($id === null) {
            json_response(false, 'Lead no encontrado.', httpCode: 404);
        }

        $pdo = get_db_connection();
        $lead = leads_buscar($pdo, $id);
        if ($lead === null) {
            json_response(false, 'Lead no encontrado.', httpCode: 404);
        }

        try {
            // Las notas y el historial se van con el lead (ON DELETE CASCADE); las cotizaciones lo impiden (RESTRICT)
            $pdo->prepare('DELETE FROM contactos_leads WHERE id = :id')->execute(['id' => $id]);
        } catch (PDOException $e) {
            // 1451 = fila referenciada por otra tabla (cotizaciones)
            if ((int) ($e->errorInfo[1] ?? 0) === 1451) {
                json_response(
                    false,
                    'Este contacto tiene cotizaciones asociadas y no se puede eliminar.',
                    httpCode: 409
                );
            }
            throw $e;
        }

        // Rastro mínimo: el historial del lead se elimina con él
        error_log(sprintf(
            '[G-Calls Admin Contactos] Lead eliminado: id=%d nombre="%s" por usuario id=%d',
            $id,
            str_replace(["\r", "\n"], ' ', (string) $lead['nombre']),
            (int) $usuario['id']
        ));

        json_response(true, 'Contacto eliminado.');
    }

    // ── PATCH ────────────────────────────────────────────────────────────────
    $id = leads_id_de_query();
    if ($id === null) {
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }

    [$cambios, $errores] = leads_validar_patch(get_json_input());
    if ($errores !== []) {
        json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
    }

    $pdo = get_db_connection();

    // El responsable debe existir, estar activo y poder gestionar (admin o editor)
    $nombreResponsableNuevo = null;
    if (($cambios['responsable_id'] ?? null) !== null) {
        $stmt = $pdo->prepare('SELECT nombre, rol, activo FROM usuarios WHERE id = :id');
        $stmt->execute(['id' => $cambios['responsable_id']]);
        $responsable = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($responsable === false || (int) $responsable['activo'] !== 1
            || !in_array($responsable['rol'], LEADS_ROLES_RESPONSABLE, true)) {
            json_response(false, 'Revisa los campos marcados.', ['errors' => [
                'responsable_id' => 'El responsable debe ser un usuario activo, administrador o editor.',
            ]], 400);
        }
        $nombreResponsableNuevo = $responsable['nombre'];
    }

    $pdo->beginTransaction();

    // Bloquea la fila para que dos cambios simultáneos no dejen el historial desordenado
    $actual = $pdo->prepare(
        'SELECT l.estado, l.responsable_id, u.nombre AS responsable_nombre, l.proxima_accion, l.proxima_accion_fecha
         FROM contactos_leads l
         LEFT JOIN usuarios u ON u.id = l.responsable_id
         WHERE l.id = :id FOR UPDATE'
    );
    $actual->execute(['id' => $id]);
    $antes = $actual->fetch(PDO::FETCH_ASSOC);
    if ($antes === false) {
        $pdo->rollBack();
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }

    $sets = [];
    $params = ['id' => $id];
    $historial = []; // [campo, anterior, nuevo]

    if (array_key_exists('estado', $cambios) && $cambios['estado'] !== $antes['estado']) {
        $sets[] = 'estado = :estado';
        $params['estado'] = $cambios['estado'];
        $historial[] = ['estado', $antes['estado'], $cambios['estado']];
    }

    $responsableAntes = $antes['responsable_id'] !== null ? (int) $antes['responsable_id'] : null;
    if (array_key_exists('responsable_id', $cambios) && $cambios['responsable_id'] !== $responsableAntes) {
        $sets[] = 'responsable_id = :responsable';
        $params['responsable'] = $cambios['responsable_id'];
        $historial[] = ['responsable', $antes['responsable_nombre'], $nombreResponsableNuevo];
    }

    if (array_key_exists('proxima_accion', $cambios)
        && ($cambios['proxima_accion'] !== $antes['proxima_accion'] || $cambios['proxima_accion_fecha'] !== $antes['proxima_accion_fecha'])) {
        $sets[] = 'proxima_accion = :accion';
        $sets[] = 'proxima_accion_fecha = :fecha';
        $params['accion'] = $cambios['proxima_accion'];
        $params['fecha'] = $cambios['proxima_accion_fecha'];
        $historial[] = [
            'proxima_accion',
            leads_accion_legible($antes['proxima_accion'], $antes['proxima_accion_fecha']),
            leads_accion_legible($cambios['proxima_accion'], $cambios['proxima_accion_fecha']),
        ];
    }

    if ($sets !== []) {
        // Columnas fijas: los nombres nunca vienen del usuario
        $pdo->prepare('UPDATE contactos_leads SET ' . implode(', ', $sets) . ' WHERE id = :id')->execute($params);

        $insertar = $pdo->prepare(
            'INSERT INTO leads_historial (lead_id, usuario_id, campo, valor_anterior, valor_nuevo)
             VALUES (:lead, :usuario, :campo, :anterior, :nuevo)'
        );
        foreach ($historial as [$campo, $anterior, $nuevo]) {
            $insertar->execute([
                'lead'     => $id,
                'usuario'  => $usuario['id'],
                'campo'    => $campo,
                'anterior' => $anterior,
                'nuevo'    => $nuevo,
            ]);
        }
    }

    $pdo->commit();

    json_response(true, 'Cambios guardados.', ['lead' => leads_buscar($pdo, $id)]);
} catch (PDOException $e) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[G-Calls Admin Contactos] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    // Fallo de conexión arrojado por get_db_connection()
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
