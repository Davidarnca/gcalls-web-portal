<?php

declare(strict_types=1);

/**
 * /api/admin/contactos-notas.php — notas de seguimiento de un lead
 *
 * POST ?lead=N  → agrega una nota (admin, editor). Exige X-CSRF-Token. Cuerpo: { texto }.
 *                 La nota queda con el usuario de la sesión como autor y la hora del servidor.
 *                 data: { nota }
 * Las notas se leen con GET /api/admin/contactos.php?id=N. No se editan ni se borran desde el panel.
 *
 * 400 → validación (errors.texto) · 401/403 → sesión, rol o CSRF · 404 → lead · 405 → método · 500/503 → BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/leads.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(false, 'Método no permitido. Usa POST.', httpCode: 405);
}

$usuario = require_auth(['admin', 'editor']);

if (!validate_csrf_token()) {
    json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
}

$leadId = is_string($_GET['lead'] ?? null)
    ? filter_var($_GET['lead'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
    : false;
if ($leadId === false) {
    json_response(false, 'Lead no encontrado.', httpCode: 404);
}

$payload = get_json_input();
foreach (array_keys($payload) as $campo) {
    if ($campo !== 'texto') {
        json_response(false, 'Revisa los campos marcados.', ['errors' => [(string) $campo => 'Campo no permitido.']], 400);
    }
}
[$texto, $error] = leads_validar_nota($payload['texto'] ?? null);
if ($error !== null) {
    json_response(false, 'Revisa los campos marcados.', ['errors' => ['texto' => $error]], 400);
}

try {
    $pdo = get_db_connection();

    $existe = $pdo->prepare('SELECT 1 FROM contactos_leads WHERE id = :id');
    $existe->execute(['id' => $leadId]);
    if ($existe->fetchColumn() === false) {
        json_response(false, 'Lead no encontrado.', httpCode: 404);
    }

    $pdo->prepare('INSERT INTO leads_notas (lead_id, usuario_id, texto) VALUES (:lead, :usuario, :texto)')
        ->execute(['lead' => $leadId, 'usuario' => $usuario['id'], 'texto' => $texto]);
    $notaId = (int) $pdo->lastInsertId();

    $stmt = $pdo->prepare(
        'SELECT n.id, n.texto, n.creado_en, n.usuario_id, u.nombre AS autor
         FROM leads_notas n LEFT JOIN usuarios u ON u.id = n.usuario_id
         WHERE n.id = :id'
    );
    $stmt->execute(['id' => $notaId]);

    json_response(true, 'Nota agregada.', ['nota' => nota_desde_fila($stmt->fetch(PDO::FETCH_ASSOC))], 201);
} catch (PDOException $e) {
    error_log('[G-Calls Admin Notas] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
