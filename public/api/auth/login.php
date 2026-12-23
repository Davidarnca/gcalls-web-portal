<?php
/**
 * G-Calls S.A.S. — Endpoint: POST /api/auth/login.php
 *
 * Autentica usuarios administrativos contra MySQL, regenera la sesión
 * para prevenir Session Fixation y establece la cookie segura GCALLS_SESSID.
 *
 * PHP 8.0+
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/limites.php';

// Solo aceptamos POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(false, 'Método no permitido. Usa POST.', httpCode: 405);
}

$payload = get_json_input();

$email = trim((string) ($payload['email'] ?? ''));
$password = (string) ($payload['password'] ?? '');

// Validación básica de entrada
if ($email === '' || $password === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
    json_response(false, 'Debes proporcionar un email válido y una contraseña.', httpCode: 400);
}

try {
    $pdo = get_db_connection();
    $ip  = limites_ip_cliente();

    // Límite de intentos: se revisa ANTES de verificar la contraseña, y aplica
    // igual exista o no el correo (no permite averiguar qué cuentas existen).
    $espera = max(
        limites_segundos_bloqueo($pdo, 'login_email', $email),
        limites_segundos_bloqueo($pdo, 'login_ip', $ip)
    );
    if ($espera > 0) {
        limites_responder_429($espera, 'Demasiados intentos fallidos. Intenta de nuevo en %s.');
    }

    $stmt = $pdo->prepare(
        'SELECT id, nombre, email, password_hash, rol, activo, sesion_version FROM usuarios WHERE email = :email LIMIT 1'
    );
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    // Mensaje uniforme para prevenir enumeración de usuarios (también si la cuenta está desactivada)
    if (!$user || !password_verify($password, (string) $user['password_hash']) || (int) $user['activo'] !== 1) {
        limites_registrar($pdo, 'login_email', $email);
        limites_registrar($pdo, 'login_ip', $ip);
        json_response(false, 'Credenciales inválidas.', httpCode: 401);
    }

    // Login correcto: se reinicia el contador de ese correo (el de la IP se
    // conserva, para que una cuenta válida no sirva para "lavar" la IP).
    limites_limpiar($pdo, 'login_email', $email);

    // 1. Iniciar contexto de sesión seguro
    start_secure_session();

    // 2. Regenerar ID de sesión ANTES de guardar la identidad (previene Session Fixation)
    session_regenerate_id(true);

    // 3. Generar token CSRF criptográficamente seguro
    $csrf_token = bin2hex(random_bytes(32));
    $now = time();

    // 4. Guardar únicamente datos estrictamente necesarios en la sesión
    //    (nombre, correo y rol no se copian: check_auth() los lee de la BD en cada solicitud)
    $_SESSION['user_id']          = (int) $user['id'];
    $_SESSION['sesion_version']   = (int) $user['sesion_version'];
    $_SESSION['authenticated_at'] = $now;
    $_SESSION['last_activity']    = $now;
    $_SESSION['csrf_token']       = $csrf_token;

    // 5. Responder al cliente (NUNCA incluir password_hash)
    json_response(
        true,
        'Inicio de sesión exitoso.',
        [
            'user' => [
                'id'     => (int) $user['id'],
                'nombre' => (string) $user['nombre'],
                'email'  => (string) $user['email'],
                'rol'    => (string) $user['rol'],
            ],
            'csrf_token' => $csrf_token,
        ],
        httpCode: 200
    );

} catch (PDOException $e) {
    error_log('[G-Calls Login] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException $e) {
    error_log('[G-Calls Login] RuntimeException: ' . $e->getMessage());
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
