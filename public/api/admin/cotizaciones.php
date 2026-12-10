<?php

declare(strict_types=1);

/**
 * /api/admin/cotizaciones.php — cotizaciones de un lead
 *
 * GET  ?id=N    → una cotización con el lead al que pertenece (admin, editor, viewer).
 *                 data: { cotizacion, lead: { id, nombre, empresa, email } }
 * POST ?lead=N  → crea una cotización en borrador (admin, editor). Exige X-CSRF-Token.
 *                 Cuerpo: { items: [{ descripcion, cantidad, valor_unitario }], descuento_porcentaje?,
 *                 iva_porcentaje? (19 por defecto), vigencia_dias? (30), condiciones? }.
 *                 El servidor calcula subtotal, descuento, IVA y total y asigna el código COT-AAAA-NNNNN.
 *                 201 → data: { cotizacion }
 * PUT  ?id=N    → reemplaza el contenido de una cotización que sigue en borrador (admin, editor, CSRF).
 *                 Mismo cuerpo que POST. 409 si ya no está en borrador. data: { cotizacion }
 *
 * Las cotizaciones de un lead también llegan resumidas en GET /api/admin/contactos.php?id=N.
 * No hay borrado de cotizaciones. El cambio de estado y el PDF llegan en los siguientes PR de H3.
 *
 * 400 → validación (errors por campo) · 401/403 → sesión, rol o CSRF · 404 → lead o cotización
 * 405 → método · 409 → no está en borrador · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/leads.php';
require_once __DIR__ . '/../config/cotizaciones.php';

$metodo = $_SERVER['REQUEST_METHOD'];

if (!in_array($metodo, ['GET', 'POST', 'PUT'], true)) {
    json_response(false, 'Método no permitido. Usa GET, POST o PUT.', httpCode: 405);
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

/** Guarda `datos` (con totales) sin la clave auxiliar del DECIMAL */
function cotizacion_json(array $datos): string
{
    unset($datos['total_decimal']);
    return json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}

$pdo = null;

try {
    // ── GET ──────────────────────────────────────────────────────────────────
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

    // ── POST y PUT ───────────────────────────────────────────────────────────
    if (!validate_csrf_token()) {
        json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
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

        $nuevoId = null;
        for ($intento = 1; $intento <= 5 && $nuevoId === null; $intento++) {
            try {
                $pdo->prepare(
                    'INSERT INTO cotizaciones (lead_id, usuario_id, codigo_cotizacion, total, datos_json, estado)
                     VALUES (:lead, :usuario, :codigo, :total, :datos, :estado)'
                )->execute([
                    'lead'    => $objetivo,
                    'usuario' => $usuario['id'],
                    'codigo'  => cotizacion_siguiente_codigo($pdo, cotizacion_anio()),
                    'total'   => $datos['total_decimal'],
                    'datos'   => cotizacion_json($datos),
                    'estado'  => 'borrador',
                ]);
                $nuevoId = (int) $pdo->lastInsertId();
            } catch (PDOException $e) {
                // 1062 = código repetido (otra solicitud tomó el mismo número): se recalcula y se reintenta
                if ((int) ($e->errorInfo[1] ?? 0) !== 1062 || $intento === 5) {
                    throw $e;
                }
            }
        }

        json_response(true, 'Cotización creada.', ['cotizacion' => cotizacion_buscar($pdo, (int) $nuevoId)], 201);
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
