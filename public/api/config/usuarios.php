<?php
/**
 * G-Calls S.A.S. — Usuarios del panel: validación y utilidades
 *
 * Lo usan /api/admin/usuarios.php (gestión, solo admin) y
 * /api/auth/clave.php (cada usuario cambia su propia contraseña).
 *
 * PHP 8.1+
 */

declare(strict_types=1);

/** Roles existentes (= ENUM de la tabla `usuarios` y UserRol en src/types/api.ts) */
const USUARIOS_ROLES = ['admin', 'editor', 'viewer'];

const USUARIOS_NOMBRE_MIN = 2;
const USUARIOS_NOMBRE_MAX = 120; // VARCHAR(120)
const USUARIOS_EMAIL_MAX  = 180; // VARCHAR(180)

/** Contraseña: mínimo en caracteres; máximo en bytes (bcrypt ignora lo que pase de 72) */
const USUARIOS_CLAVE_MIN       = 10;
const USUARIOS_CLAVE_MAX_BYTES = 72;

/**
 * Valida una contraseña nueva. No se recorta: los espacios cuentan.
 *
 * @return string|null  Mensaje de error, o null si es válida.
 */
function usuarios_error_clave(mixed $clave): ?string
{
    if (!is_string($clave) || $clave === '') {
        return 'Escribe la contraseña.';
    }
    if (!mb_check_encoding($clave, 'UTF-8') || preg_match('/[\x00-\x1F\x7F]/', $clave) === 1) {
        return 'La contraseña tiene caracteres no permitidos.';
    }
    if (mb_strlen($clave) < USUARIOS_CLAVE_MIN) {
        return 'Debe tener al menos ' . USUARIOS_CLAVE_MIN . ' caracteres.';
    }
    if (strlen($clave) > USUARIOS_CLAVE_MAX_BYTES) {
        return 'Es demasiado larga (máximo ' . USUARIOS_CLAVE_MAX_BYTES . ' caracteres; tildes y símbolos cuentan más).';
    }
    if (count(array_unique(mb_str_split($clave))) < 4) {
        return 'Es demasiado fácil de adivinar: usa caracteres más variados.';
    }
    return null;
}

/**
 * Valida los datos de un usuario.
 *
 * @param bool $crear  true = todos los campos son obligatorios; false = solo los enviados.
 * @return array{0: array<string,mixed>, 1: array<string,string>}  [datos limpios, errores por campo]
 */
function usuarios_validar(array $entrada, bool $crear): array
{
    $permitidos = $crear
        ? ['nombre', 'email', 'rol', 'clave']
        : ['nombre', 'email', 'rol', 'activo', 'clave'];
    $datos = [];
    $errores = [];

    foreach (array_keys($entrada) as $campo) {
        if (!in_array($campo, $permitidos, true)) {
            $errores[(string) $campo] = 'Campo no permitido.';
        }
    }

    $presente = static fn (string $campo): bool => $crear || array_key_exists($campo, $entrada);

    if ($presente('nombre')) {
        $nombre = is_string($entrada['nombre'] ?? null) ? trim($entrada['nombre']) : '';
        if (!mb_check_encoding($nombre, 'UTF-8') || preg_match('/[\x00-\x1F\x7F]/', $nombre) === 1) {
            $errores['nombre'] = 'El nombre tiene caracteres no permitidos.';
        } elseif (mb_strlen($nombre) < USUARIOS_NOMBRE_MIN) {
            $errores['nombre'] = 'Escribe el nombre completo.';
        } elseif (mb_strlen($nombre) > USUARIOS_NOMBRE_MAX) {
            $errores['nombre'] = 'Máximo ' . USUARIOS_NOMBRE_MAX . ' caracteres.';
        } else {
            $datos['nombre'] = $nombre;
        }
    }

    if ($presente('email')) {
        $email = is_string($entrada['email'] ?? null) ? mb_strtolower(trim($entrada['email'])) : '';
        if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            $errores['email'] = 'Escribe un correo válido.';
        } elseif (strlen($email) > USUARIOS_EMAIL_MAX) {
            $errores['email'] = 'Máximo ' . USUARIOS_EMAIL_MAX . ' caracteres.';
        } else {
            $datos['email'] = $email;
        }
    }

    if ($presente('rol')) {
        if (!in_array($entrada['rol'] ?? null, USUARIOS_ROLES, true)) {
            $errores['rol'] = 'Elige un rol de la lista.';
        } else {
            $datos['rol'] = $entrada['rol'];
        }
    }

    if (!$crear && array_key_exists('activo', $entrada)) {
        if (!is_bool($entrada['activo'])) {
            $errores['activo'] = 'Debe ser verdadero o falso.';
        } else {
            $datos['activo'] = $entrada['activo'];
        }
    }

    if ($presente('clave')) {
        $error = usuarios_error_clave($entrada['clave'] ?? null);
        if ($error !== null) {
            $errores['clave'] = $error;
        } else {
            $datos['clave'] = $entrada['clave'];
        }
    }

    if (!$crear && $datos === [] && $errores === []) {
        $errores['general'] = 'No hay cambios para guardar.';
    }

    return [$datos, $errores];
}

/** Fila de `usuarios` para la pantalla de gestión. Nunca incluye el hash. */
function usuario_desde_fila(array $fila): array
{
    return [
        'id'        => (int) $fila['id'],
        'nombre'    => (string) $fila['nombre'],
        'email'     => (string) $fila['email'],
        'rol'       => (string) $fila['rol'],
        'activo'    => (bool) $fila['activo'],
        'creado_en' => (string) $fila['creado_en'],
    ];
}
