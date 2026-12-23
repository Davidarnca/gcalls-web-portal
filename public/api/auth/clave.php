<?php
/**
 * G-Calls S.A.S. — Endpoint: POST /api/auth/clave.php
 *
 * El usuario de la sesión cambia su propia contraseña { actual, nueva } (cualquier rol, CSRF).
 * Exige la contraseña actual, con límite de intentos. Al cambiarla se cierran sus demás
 * sesiones; la que hizo el cambio sigue abierta con un ID nuevo.
 *
 * 400 → validación · 401/403 → sesión o CSRF · 405 → método · 429 → demasiados intentos
 *
 * PHP 8.1+
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/limites.php';
require_once __DIR__ . '/../config/usuarios.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(false, 'Método no permitido. Usa POST.', httpCode: 405);
}

$sesion = require_auth(USUARIOS_ROLES);

if (!validate_csrf_token()) {
    json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
}

$entrada = get_json_input();
$actual  = $entrada['actual'] ?? null;
$nueva   = $entrada['nueva'] ?? null;

$errores = [];
if (!is_string($actual) || $actual === '') {
    $errores['actual'] = 'Escribe tu contraseña actual.';
}
$errorNueva = usuarios_error_clave($nueva);
if ($errorNueva !== null) {
    $errores['nueva'] = $errorNueva;
} elseif ($nueva === $actual) {
    $errores['nueva'] = 'Debe ser distinta de la actual.';
}
if ($errores !== []) {
    json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
}

try {
    $pdo = get_db_connection();
    $clave = (string) $sesion['id'];

    $espera = limites_segundos_bloqueo($pdo, 'clave_usuario', $clave);
    if ($espera > 0) {
        limites_responder_429($espera, 'Demasiados intentos con la contraseña actual. Intenta de nuevo en %s.');
    }

    $stmt = $pdo->prepare('SELECT password_hash FROM usuarios WHERE id = :id');
    $stmt->execute(['id' => $sesion['id']]);
    $hash = $stmt->fetchColumn();

    if (!is_string($hash) || !password_verify($actual, $hash)) {
        limites_registrar($pdo, 'clave_usuario', $clave);
        json_response(false, 'Revisa los campos marcados.', ['errors' => [
            'actual' => 'La contraseña actual no es correcta.',
        ]], 400);
    }

    // Solo si nadie la cambió entre la lectura y aquí (p. ej. un administrador)
    $stmt = $pdo->prepare(
        'UPDATE usuarios SET password_hash = :nuevo, sesion_version = sesion_version + 1
         WHERE id = :id AND activo = 1 AND password_hash = :anterior'
    );
    $stmt->execute([
        'nuevo'    => password_hash($nueva, PASSWORD_DEFAULT),
        'id'       => $sesion['id'],
        'anterior' => $hash,
    ]);
    if ($stmt->rowCount() !== 1) {
        json_response(false, 'Tu cuenta cambió mientras tanto. Inicia sesión de nuevo.', httpCode: 409);
    }

    limites_limpiar($pdo, 'clave_usuario', $clave);

    // Esta sesión continúa: ID nuevo y versión al día
    $stmt = $pdo->prepare('SELECT sesion_version FROM usuarios WHERE id = :id');
    $stmt->execute(['id' => $sesion['id']]);
    session_regenerate_id(true);
    $_SESSION['sesion_version'] = (int) $stmt->fetchColumn();

    error_log(sprintf('[G-Calls Usuarios] El usuario id=%d cambió su contraseña', $sesion['id']));
    json_response(true, 'Contraseña actualizada.');
} catch (PDOException $e) {
    error_log('[G-Calls Clave] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
