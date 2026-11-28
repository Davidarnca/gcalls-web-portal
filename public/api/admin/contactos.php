<?php

declare(strict_types=1);

/**
 * /api/admin/contactos.php — CRM de leads
 *
 * GET              → listado paginado (admin, editor, viewer).
 *                    Filtros opcionales: estado, responsable (id | "sin"), q (nombre, empresa,
 *                    correo o teléfono), pagina (desde 1), por_pagina (10 | 25 | 50 | 100; 25 por defecto).
 *                    data: { leads, total, pagina, por_pagina, paginas, hoy, por_estado }
 *                    total = leads que cumplen los filtros; por_estado = conteo de toda la base.
 * PATCH ?id=N      → cambio de estado (admin, editor). Exige X-CSRF-Token. Cuerpo: { estado }.
 *                    Registra el cambio en leads_historial. data: { lead }
 *
 * 400 → validación (errors por campo) · 401/403 → sesión, rol o CSRF · 404 → lead
 * 405 → método · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/leads.php';

$metodo = $_SERVER['REQUEST_METHOD'];

if ($metodo !== 'GET' && $metodo !== 'PATCH') {
    json_response(false, 'Método no permitido. Usa GET o PATCH.', httpCode: 405);
}

// Autenticación y rol antes de cualquier acceso a datos
$usuario = $metodo === 'GET'
    ? require_auth(['admin', 'editor', 'viewer'])
    : require_auth(['admin', 'editor']);

$pdo = null;

try {
    if ($metodo === 'GET') {
        [$filtros, $errores] = leads_leer_filtros($_GET);
        if ($errores !== []) {
            json_response(false, 'Revisa los filtros.', ['errors' => $errores], 400);
        }

        $pdo = get_db_connection();
        [$where, $params] = leads_where($filtros);

        $conteo = $pdo->prepare('SELECT COUNT(*) FROM contactos_leads l' . $where);
        $conteo->execute($params);
        $total = (int) $conteo->fetchColumn();

        $porPagina = $filtros['por_pagina'];
        $stmt = $pdo->prepare(
            LEADS_SQL_BASE . $where . ' ORDER BY l.fecha_registro DESC, l.id DESC LIMIT :limite OFFSET :desde'
        );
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

        json_response(true, 'Leads obtenidos correctamente.', [
            'leads'      => $leads,
            'total'      => $total,
            'pagina'     => $filtros['pagina'],
            'por_pagina' => $porPagina,
            'paginas'    => max(1, (int) ceil($total / $porPagina)),
            'hoy'        => leads_hoy(),
            'por_estado' => $porEstado,
        ]);
    }

    // ── PATCH ────────────────────────────────────────────────────────────────
    if (!validate_csrf_token()) {
        json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
    }

    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false || $id === null) {
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }

    [$cambios, $errores] = leads_validar_patch(get_json_input());
    if ($errores !== []) {
        json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
    }

    $pdo = get_db_connection();
    $pdo->beginTransaction();

    // Bloquea la fila para que dos cambios simultáneos no dejen el historial desordenado
    $actual = $pdo->prepare('SELECT estado FROM contactos_leads WHERE id = :id FOR UPDATE');
    $actual->execute(['id' => $id]);
    $estadoAnterior = $actual->fetchColumn();
    if ($estadoAnterior === false) {
        $pdo->rollBack();
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }

    if ($cambios['estado'] !== $estadoAnterior) {
        $pdo->prepare('UPDATE contactos_leads SET estado = :estado WHERE id = :id')
            ->execute(['estado' => $cambios['estado'], 'id' => $id]);

        $pdo->prepare(
            'INSERT INTO leads_historial (lead_id, usuario_id, campo, valor_anterior, valor_nuevo)
             VALUES (:lead, :usuario, :campo, :anterior, :nuevo)'
        )->execute([
            'lead'     => $id,
            'usuario'  => $usuario['id'],
            'campo'    => 'estado',
            'anterior' => $estadoAnterior,
            'nuevo'    => $cambios['estado'],
        ]);
    }

    $pdo->commit();

    $stmt = $pdo->prepare(LEADS_SQL_BASE . ' WHERE l.id = :id');
    $stmt->execute(['id' => $id]);

    json_response(true, 'Cambios guardados.', ['lead' => lead_desde_fila($stmt->fetch(PDO::FETCH_ASSOC))]);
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
