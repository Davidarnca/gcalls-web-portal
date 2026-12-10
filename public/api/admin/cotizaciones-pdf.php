<?php

declare(strict_types=1);

/**
 * /api/admin/cotizaciones-pdf.php — PDF de una cotización (admin, editor, viewer)
 *
 * GET ?id=N              → application/pdf para ver en el navegador (inline).
 * GET ?id=N&descargar=1  → el mismo PDF como descarga (attachment).
 *
 * El PDF refleja lo guardado en la base de datos (cambios sin guardar del panel no aparecen).
 * Datos de la empresa: Contenidos → Contacto (razón social, NIT, dirección, teléfonos, correo) e Identidad (logo).
 * Errores en JSON como el resto de la API: 401/403 sesión o rol · 404 cotización · 405 método · 500/503 BD o PDF.
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/contenidos.php';
require_once __DIR__ . '/../config/cotizaciones.php';
require_once __DIR__ . '/../config/cotizaciones-pdf.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    json_response(false, 'Método no permitido. Usa GET.', httpCode: 405);
}

require_auth(['admin', 'editor', 'viewer']);

$idTexto = $_GET['id'] ?? null;
$id = is_string($idTexto) ? filter_var($idTexto, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : false;
if ($id === false) {
    json_response(false, 'Cotización no encontrada.', httpCode: 404);
}

try {
    $pdo = get_db_connection();

    $stmt = $pdo->prepare(COTIZACIONES_SQL_BASE . ' WHERE c.id = :id');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($fila === false) {
        json_response(false, 'Cotización no encontrada.', httpCode: 404);
    }
    $cotizacion = cotizacion_desde_fila($fila);

    $stmt = $pdo->prepare('SELECT nombre, empresa, email, telefono FROM contactos_leads WHERE id = :id');
    $stmt->execute(['id' => $cotizacion['lead_id']]);
    $cliente = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($cliente === false) {
        json_response(false, 'Cotización no encontrada.', httpCode: 404);
    }

    $empresa = cotizacion_pdf_empresa(
        obtener_contenido($pdo, 'global')['datos'],
        obtener_contenido($pdo, 'identidad')['datos']
    );

    $pdf = cotizacion_pdf($cotizacion, $cliente, $empresa);
} catch (PDOException $e) {
    error_log('[G-Calls PDF Cotización] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
} catch (Throwable $e) {
    // FPDF lanza Exception ante un problema al construir el documento
    error_log('[G-Calls PDF Cotización] ' . get_class($e) . ': ' . $e->getMessage());
    json_response(false, 'No se pudo generar el PDF.', httpCode: 500);
}

// El código solo tiene letras, números y guiones (COT-AAAA-NNNNN): seguro como nombre de archivo
$nombre = preg_replace('/[^A-Za-z0-9-]/', '', (string) $cotizacion['codigo']) ?: 'cotizacion';
$modo = ($_GET['descargar'] ?? '') === '1' ? 'attachment' : 'inline';

header('Content-Type: application/pdf');
header('Content-Disposition: ' . $modo . '; filename="' . $nombre . '.pdf"');
header('Content-Length: ' . strlen($pdf));
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
echo $pdf;
