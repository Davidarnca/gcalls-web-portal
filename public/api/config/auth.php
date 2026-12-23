<?php
/**
 * G-Calls S.A.S. — Middleware de Autenticación y Sesiones
 *
 * Configuración de sesiones seguras nativas de PHP,
 * control de acceso basado en roles y validación de tokens CSRF.
 *
 * PHP 8.0+
 */

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';

/** Nombre de la cookie de sesión del panel administrativo. */
const GCALLS_SESSION_NAME = 'GCALLS_SESSID';

/** Timeout por inactividad: 2 horas. */
const GCALLS_IDLE_TIMEOUT = 7200;

/**
 * Duración máxima de una sesión desde el inicio de sesión: 8 horas, aunque haya actividad.
 * El servidor la exige (no solo la cookie), así una cookie copiada a otro equipo tampoco dura más.
 */
const GCALLS_ABSOLUTE_TIMEOUT = 28800;

/**
 * Indica si la solicitud actual llegó por HTTPS (directo o detrás de un proxy).
 */
function is_https_request(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['SERVER_PORT']) && (int) $_SERVER['SERVER_PORT'] === 443)
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower($_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https');
}

/**
 * Inicializa de forma centralizada y segura la sesión PHP.
 * Establece directivas de seguridad estrictas antes de invocar session_start().
 */
function start_secure_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');

    // Los datos de sesión deben sobrevivir en el servidor al menos lo mismo que el
    // idle timeout. Con el valor por defecto de PHP (1440 s) el recolector del
    // hosting puede borrar la sesión a los 24 minutos de inactividad.
    ini_set('session.gc_maxlifetime', (string) GCALLS_IDLE_TIMEOUT);

    session_name(GCALLS_SESSION_NAME);

    session_set_cookie_params([
        'lifetime' => GCALLS_ABSOLUTE_TIMEOUT, // 8 horas de vida de la cookie en el cliente
        'path'     => '/',
        'domain'   => '',                  // Dominio actual
        'secure'   => is_https_request(),  // True bajo HTTPS (producción); False en HTTP (desarrollo local)
        'httponly' => true,                // Inaccesible desde JavaScript (mitigación XSS)
        'samesite' => 'Lax',               // Mitigación base para navegación cross-site
    ]);

    session_start();
}

/**
 * Destruye la sesión activa en el servidor y expira la cookie en el cliente.
 * Usada por el logout y por la expiración por inactividad.
 */
function destroy_session(): void
{
    $_SESSION = [];

    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }

    setcookie(GCALLS_SESSION_NAME, '', [
        'expires'  => time() - 3600,
        'path'     => '/',
        'domain'   => '',
        'secure'   => is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/**
 * Comprueba si existe una sesión autenticada válida y activa.
 * Evalúa el timeout por inactividad de 2 horas y la duración máxima de 8 horas desde el login,
 * y confirma en la BD que la cuenta sigue activa: el rol, el nombre y el correo salen siempre de
 * ahí, así que un cambio hecho por un administrador surte efecto en la siguiente solicitud.
 * Si la BD falla responde 503/500 sin destruir la sesión.
 *
 * @return array|null  Datos del usuario autenticado o null si no hay sesión válida.
 */
function check_auth(): ?array
{
    start_secure_session();

    if (empty($_SESSION['user_id'])) {
        return null;
    }

    $now = time();

    if (isset($_SESSION['last_activity']) && ($now - (int) $_SESSION['last_activity'] > GCALLS_IDLE_TIMEOUT)) {
        // Sesión expirada por inactividad: se destruye y se expira la cookie
        destroy_session();
        return null;
    }

    // Sesiones creadas antes de este control no tienen la hora de inicio: empiezan a contar ahora
    // (nadie queda expulsado al desplegar el cambio)
    if (!isset($_SESSION['authenticated_at'])) {
        $_SESSION['authenticated_at'] = $now;
    }

    if ($now - (int) $_SESSION['authenticated_at'] > GCALLS_ABSOLUTE_TIMEOUT) {
        // Sesión expirada por duración máxima: mismo tratamiento que la inactividad
        destroy_session();
        return null;
    }

    $cuenta = auth_cuenta((int) $_SESSION['user_id']);

    // Las sesiones creadas antes de este control no guardan la versión: valen mientras la cuenta
    // siga en la inicial (nadie queda expulsado al desplegar el cambio)
    $version = (int) ($_SESSION['sesion_version'] ?? 1);

    if ($cuenta === null || (int) $cuenta['activo'] !== 1 || (int) $cuenta['sesion_version'] !== $version) {
        // Cuenta inexistente, desactivada o con contraseña cambiada desde que se abrió la sesión
        destroy_session();
        return null;
    }

    // Renovar marca de tiempo de última actividad
    $_SESSION['last_activity'] = $now;

    return [
        'id'         => (int) $_SESSION['user_id'],
        'email'      => (string) $cuenta['email'],
        'nombre'     => (string) $cuenta['nombre'],
        'rol'        => (string) $cuenta['rol'],
        'csrf_token' => (string) ($_SESSION['csrf_token'] ?? ''),
    ];
}

/** Datos vigentes de una cuenta (sin el hash), o null si ya no existe. */
function auth_cuenta(int $id): ?array
{
    try {
        $stmt = get_db_connection()->prepare(
            'SELECT nombre, email, rol, activo, sesion_version FROM usuarios WHERE id = :id'
        );
        $stmt->execute(['id' => $id]);
        $fila = $stmt->fetch(PDO::FETCH_ASSOC);
        return $fila === false ? null : $fila;
    } catch (PDOException $e) {
        error_log('[G-Calls Auth] PDOException: ' . $e->getMessage());
        json_response(false, 'Error interno del servidor.', httpCode: 500);
    } catch (RuntimeException) {
        json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
    }
}

/**
 * Exige autenticación y autorización por rol para acceder a un recurso protegido.
 * Si no está autenticado, emite HTTP 401 y corta la ejecución.
 * Si está autenticado pero el rol no está autorizado, emite HTTP 403 y corta la ejecución.
 *
 * @param array $allowed_roles  Lista de roles con permiso (ej. ['admin', 'editor']).
 * @return array                Datos del usuario autenticado.
 */
function require_auth(array $allowed_roles = ['admin']): array
{
    $user = check_auth();

    if ($user === null) {
        json_response(false, 'No autenticado. Sesión inválida o expirada.', httpCode: 401);
    }

    if (!in_array($user['rol'], $allowed_roles, strict: true)) {
        json_response(false, 'Acceso denegado. Permisos insuficientes.', httpCode: 403);
    }

    return $user;
}

/**
 * Valida el token CSRF recibido en la cabecera HTTP X-CSRF-Token
 * contra el token almacenado en la sesión activa.
 *
 * @return bool  True si el token coincide exactamente; False en caso contrario.
 */
function validate_csrf_token(): bool
{
    start_secure_session();

    $header_token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $session_token = $_SESSION['csrf_token'] ?? '';

    if ($header_token === '' || $session_token === '') {
        return false;
    }

    return hash_equals($session_token, $header_token);
}
