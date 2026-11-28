<?php

declare(strict_types=1);

/**
 * /api/admin/usuarios.php
 *
 * GET → usuarios del panel para elegir responsable de un lead (admin, editor, viewer).
 *       data: { usuarios: [{ id, nombre, rol }] }
 *       Nunca devuelve correo ni password_hash. Crear o editar usuarios no está soportado aquí.
 *
 * 401/403 → sesión o rol · 405 → método · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(false, 'Método no permitido. Usa GET.', httpCode: 405);
}

require_auth(['admin', 'editor', 'viewer']);

try {
    $stmt = get_db_connection()->prepare('SELECT id, nombre, rol FROM usuarios ORDER BY nombre, id');
    $stmt->execute();

    $usuarios = array_map(static fn (array $fila): array => [
        'id'     => (int) $fila['id'],
        'nombre' => $fila['nombre'],
        'rol'    => $fila['rol'],
    ], $stmt->fetchAll(PDO::FETCH_ASSOC));

    json_response(true, 'Usuarios obtenidos correctamente.', ['usuarios' => $usuarios]);
} catch (PDOException $e) {
    error_log('[G-Calls Admin Usuarios] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
