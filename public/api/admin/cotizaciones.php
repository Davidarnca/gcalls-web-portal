<?php

declare(strict_types=1);

/**
 * /api/admin/cotizaciones.php — cotizaciones de un lead
 *
 * GET           → listado general (admin, editor, viewer). Filtros: ?estado= (borrador, enviada = vigentes,
 *                 vencida, aceptada, rechazada), ?q= (código, nombre o empresa del lead), ?pagina= (25 por página).
 *                 data: { cotizaciones: [resumen + lead], total, pagina, por_pagina, paginas, conteos, hoy }
 * GET  ?id=N    → una cotización con el lead al que pertenece (admin, editor, viewer).
 *                 data: { cotizacion, lead: { id, nombre, empresa, email } }
 * POST ?lead=N  → crea una cotización en borrador (admin, editor). Exige X-CSRF-Token.
 *                 Cuerpo: { items: [{ descripcion, cantidad, valor_unitario }], descuento_porcentaje?,
 *                 iva_porcentaje? (19 por defecto), vigencia_dias? (30), condiciones? }.
 *                 El servidor calcula subtotal, descuento, IVA y total y asigna el código COT-AAAA-NNNNN.
 *                 201 → data: { cotizacion }. Queda en el historial del lead.
 * POST ?duplicar=N → copia la cotización N como un borrador nuevo (otro código, autor = sesión), sin cuerpo.
 * PATCH ?id=N   → cambia el estado (admin, editor, CSRF). Cuerpo: { estado: 'enviada' | 'aceptada' | 'rechazada' }.
 *                 borrador → enviada (guarda fecha_envio = hoy en Bogotá) · enviada → aceptada | rechazada.
 *                 Otra transición → 409. Queda en el historial del lead. data: { cotizacion }
 * PUT  ?id=N    → reemplaza el contenido de una cotización que sigue en borrador (admin, editor, CSRF).
 *                 Mismo cuerpo que POST. 409 si ya no está en borrador. data: { cotizacion }
 *
 * Las cotizaciones de un lead también llegan resumidas en GET /api/admin/contactos.php?id=N.
 * No hay borrado de cotizaciones. El PDF está en /api/admin/cotizaciones-pdf.php.
 *
 * 400 → validación (errors por campo) · 401/403 → sesión, rol o CSRF · 404 → lead o cotización
 * 405 → método · 409 → no está en borrador / transición no permitida · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/leads.php';
require_once __DIR__ . '/../config/cotizaciones.php';

$metodo = $_SERVER['REQUEST_METHOD'];

if (!in_array($metodo, ['GET', 'POST', 'PUT', 'PATCH'], true)) {
    json_response(false, 'Método no permitido. Usa GET, POST, PUT o PATCH.', httpCode: 405);
}

// Autenticación y rol antes de cualquier acceso a datos
$usuario = $metodo === 'GET'
    ? require_auth(['admin', 'editor', 'viewer'])
    : require_auth(['admin', 'editor']);

/** Entero positivo de la query string (un arreglo ?id[]=1 o un texto devuelven null) */
function cotizacion_id_de_query(string $clave): ?int
{
    $valor = $_GET[$clave] ?? null;
    if (!is_string($valor)) {
        return null;
    }
    $id = filter_var($valor, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    return $id === false ? null : $id;
}

/** Cotización completa por id, o null si no existe */
function cotizacion_buscar(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(COTIZACIONES_SQL_BASE . ' WHERE c.id = :id');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);
    return $fila === false ? null : cotizacion_desde_fila($fila);
}

/** Inserta una cotización en borrador con el siguiente código libre; devuelve [id, código] */
function cotizacion_insertar(PDO $pdo, int $leadId, int $usuarioId, string $totalDecimal, string $datosJson): array
{
    for ($intento = 1; ; $intento++) {
        $codigo = cotizacion_siguiente_codigo($pdo, cotizacion_anio());
        try {
            $pdo->prepare(
                'INSERT INTO cotizaciones (lead_id, usuario_id, codigo_cotizacion, total, datos_json, estado)
                 VALUES (:lead, :usuario, :codigo, :total, :datos, :estado)'
            )->execute([
                'lead'    => $leadId,
                'usuario' => $usuarioId,
                'codigo'  => $codigo,
                'total'   => $totalDecimal,
                'datos'   => $datosJson,
                'estado'  => 'borrador',
            ]);
            return [(int) $pdo->lastInsertId(), $codigo];
        } catch (PDOException $e) {
            // 1062 = código repetido (otra solicitud tomó el mismo número): se recalcula y se reintenta
            if ((int) ($e->errorInfo[1] ?? 0) !== 1062 || $intento >= 5) {
                throw $e;
            }
        }
    }
}

/** Guarda `datos` (con totales) sin la clave auxiliar del DECIMAL */
function cotizacion_json(array $datos): string
{
    unset($datos['total_decimal']);
    return json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

$pdo = null;

try {
    // ── GET ──────────────────────────────────────────────────────────────────
    if ($metodo === 'GET' && !array_key_exists('id', $_GET)) {
        [$filtros, $errores] = cotizaciones_leer_filtros($_GET);
        if ($errores !== []) {
            json_response(false, 'Revisa los filtros.', ['errors' => $errores], 400);
        }

        $hoy = leads_hoy();
        $pdo = get_db_connection();
        [$where, $params] = cotizaciones_where($filtros, $hoy);
        $desde = ' FROM cotizaciones c JOIN contactos_leads l ON l.id = c.lead_id LEFT JOIN usuarios u ON u.id = c.usuario_id';

        $conteo = $pdo->prepare('SELECT COUNT(*)' . $desde . $where);
        $conteo->execute($params);
        $total = (int) $conteo->fetchColumn();

        $paginas = max(1, (int) ceil($total / COTIZACIONES_POR_PAGINA));
        $stmt = $pdo->prepare(
            'SELECT c.id, c.lead_id, c.usuario_id, u.nombre AS autor, c.codigo_cotizacion, c.total, c.datos_json,
                    c.estado, c.fecha_envio, c.fecha_creacion, l.nombre AS lead_nombre, l.empresa AS lead_empresa'
            . $desde . $where . ' ORDER BY c.fecha_creacion DESC, c.id DESC LIMIT :limite OFFSET :desplazamiento'
        );
        foreach ($params as $clave => $valor) {
            $stmt->bindValue($clave, $valor);
        }
        $stmt->bindValue('limite', COTIZACIONES_POR_PAGINA, PDO::PARAM_INT);
        $stmt->bindValue('desplazamiento', ($filtros['pagina'] - 1) * COTIZACIONES_POR_PAGINA, PDO::PARAM_INT);
        $stmt->execute();

        $filas = array_map(static fn(array $f): array => cotizacion_resumen_desde_fila($f) + [
            'lead' => ['id' => (int) $f['lead_id'], 'nombre' => $f['lead_nombre'], 'empresa' => $f['lead_empresa']],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));

        json_response(true, 'Cotizaciones obtenidas correctamente.', [
            'cotizaciones' => $filas,
            'total'        => $total,
            'pagina'       => $filtros['pagina'],
            'por_pagina'   => COTIZACIONES_POR_PAGINA,
            'paginas'      => $paginas,
            'conteos'      => cotizaciones_conteos($pdo, $hoy),
            'hoy'          => $hoy,
        ]);
    }

    if ($metodo === 'GET') {
        $id = cotizacion_id_de_query('id');
        if ($id === null) {
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }

        $pdo = get_db_connection();
        $cotizacion = cotizacion_buscar($pdo, $id);
        if ($cotizacion === null) {
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }

        $stmt = $pdo->prepare('SELECT id, nombre, empresa, email FROM contactos_leads WHERE id = :id');
        $stmt->execute(['id' => $cotizacion['lead_id']]);
        $lead = $stmt->fetch(PDO::FETCH_ASSOC);

        json_response(true, 'Cotización obtenida correctamente.', [
            'cotizacion' => $cotizacion,
            'lead'       => [
                'id'      => (int) $lead['id'],
                'nombre'  => $lead['nombre'],
                'empresa' => $lead['empresa'],
                'email'   => $lead['email'],
            ],
        ]);
    }

    // ── POST, PUT y PATCH ────────────────────────────────────────────────────
    if (!validate_csrf_token()) {
        json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
    }

    // POST ?duplicar=N: copia como borrador nuevo (el contenido ya fue validado al guardarse)
    if ($metodo === 'POST' && array_key_exists('duplicar', $_GET)) {
        $origenId = cotizacion_id_de_query('duplicar');
        if ($origenId === null || array_key_exists('lead', $_GET)) {
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }
        $pdo = get_db_connection();
        $stmt = $pdo->prepare('SELECT lead_id, codigo_cotizacion, total, datos_json FROM cotizaciones WHERE id = :id');
        $stmt->execute(['id' => $origenId]);
        $origen = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($origen === false) {
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }

        // Sin transacción: el reintento por código repetido necesita ver los códigos recién confirmados
        [$nuevoId, $codigo] = cotizacion_insertar($pdo, (int) $origen['lead_id'], (int) $usuario['id'], (string) $origen['total'], (string) $origen['datos_json']);
        cotizacion_registrar_historial($pdo, (int) $origen['lead_id'], (int) $usuario['id'], 'cotizacion_nueva', $origen['codigo_cotizacion'], $codigo);

        json_response(true, 'Cotización duplicada como borrador.', ['cotizacion' => cotizacion_buscar($pdo, $nuevoId)], 201);
    }

    // PATCH ?id=N: cambio de estado
    if ($metodo === 'PATCH') {
        $id = cotizacion_id_de_query('id');
        if ($id === null) {
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }
        $cuerpo = get_json_input();
        $errores = [];
        foreach (array_keys($cuerpo) as $clave) {
            if ($clave !== 'estado') {
                $errores[(string) $clave] = 'Campo no permitido.';
            }
        }
        $destino = $cuerpo['estado'] ?? null;
        if (!is_string($destino) || !in_array($destino, ['enviada', 'aceptada', 'rechazada'], true)) {
            $errores['estado'] = 'Elige un estado válido: enviada, aceptada o rechazada.';
        }
        if ($errores !== []) {
            json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
        }

        $pdo = get_db_connection();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT lead_id, codigo_cotizacion, estado, fecha_envio, datos_json FROM cotizaciones WHERE id = :id FOR UPDATE');
        $stmt->execute(['id' => $id]);
        $actual = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($actual === false) {
            $pdo->rollBack();
            json_response(false, 'Cotización no encontrada.', httpCode: 404);
        }

        $datosActuales = json_decode((string) $actual['datos_json'], true);
        $vigencia = cotizacion_vigencia_desde_fila($actual, is_array($datosActuales) ? $datosActuales : null);
        $anteriorEtiqueta = cotizacion_etiqueta_efectiva($actual['estado'], $vigencia['vencida']);
        if (!in_array($destino, COTIZACION_TRANSICIONES[$actual['estado']] ?? [], true)) {
            $pdo->rollBack();
            json_response(false, sprintf('Una cotización %s no puede pasar a %s.', mb_strtolower($anteriorEtiqueta), mb_strtolower(COTIZACION_ETIQUETAS[$destino])), httpCode: 409);
        }

        if ($destino === 'enviada') {
            $pdo->prepare('UPDATE cotizaciones SET estado = :estado, fecha_envio = :hoy WHERE id = :id')
                ->execute(['estado' => $destino, 'hoy' => leads_hoy(), 'id' => $id]);
        } else {
            $pdo->prepare('UPDATE cotizaciones SET estado = :estado WHERE id = :id')
                ->execute(['estado' => $destino, 'id' => $id]);
        }
        cotizacion_registrar_historial(
            $pdo,
            (int) $actual['lead_id'],
            (int) $usuario['id'],
            'cotizacion',
            $actual['codigo_cotizacion'] . ': ' . $anteriorEtiqueta,
            $actual['codigo_cotizacion'] . ': ' . COTIZACION_ETIQUETAS[$destino]
        );
        $pdo->commit();

        json_response(true, 'Estado actualizado.', ['cotizacion' => cotizacion_buscar($pdo, $id)]);
    }

    $objetivo = $metodo === 'POST' ? cotizacion_id_de_query('lead') : cotizacion_id_de_query('id');
    if ($objetivo === null) {
        json_response(false, $metodo === 'POST' ? 'Lead no encontrado.' : 'Cotización no encontrada.', httpCode: 404);
    }

    [$datos, $errores] = cotizacion_validar(get_json_input());
    if ($errores !== []) {
        json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
    }

    $pdo = get_db_connection();

    if ($metodo === 'POST') {
        $existe = $pdo->prepare('SELECT 1 FROM contactos_leads WHERE id = :id');
        $existe->execute(['id' => $objetivo]);
        if ($existe->fetchColumn() === false) {
            json_response(false, 'Lead no encontrado.', httpCode: 404);
        }

        // Sin transacción: el reintento por código repetido necesita ver los códigos recién confirmados
        [$nuevoId, $codigo] = cotizacion_insertar($pdo, $objetivo, (int) $usuario['id'], $datos['total_decimal'], cotizacion_json($datos));
        cotizacion_registrar_historial($pdo, $objetivo, (int) $usuario['id'], 'cotizacion_nueva', null, $codigo);

        json_response(true, 'Cotización creada.', ['cotizacion' => cotizacion_buscar($pdo, $nuevoId)], 201);
    }

    // PUT: solo mientras siga en borrador (una cotización enviada es un documento que no cambia)
    $pdo->beginTransaction();
    $actual = $pdo->prepare('SELECT estado FROM cotizaciones WHERE id = :id FOR UPDATE');
    $actual->execute(['id' => $objetivo]);
    $estado = $actual->fetchColumn();
    if ($estado === false) {
        $pdo->rollBack();
        json_response(false, 'Cotización no encontrada.', httpCode: 404);
    }
    if ($estado !== 'borrador') {
        $pdo->rollBack();
        json_response(false, 'Solo se puede editar una cotización en borrador.', httpCode: 409);
    }

    $pdo->prepare('UPDATE cotizaciones SET total = :total, datos_json = :datos WHERE id = :id')
        ->execute(['total' => $datos['total_decimal'], 'datos' => cotizacion_json($datos), 'id' => $objetivo]);
    $pdo->commit();

    json_response(true, 'Cotización guardada.', ['cotizacion' => cotizacion_buscar($pdo, $objetivo)]);
} catch (PDOException $e) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[G-Calls Admin Cotizaciones] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (JsonException $e) {
    error_log('[G-Calls Admin Cotizaciones] JsonException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
