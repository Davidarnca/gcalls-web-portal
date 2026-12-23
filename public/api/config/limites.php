<?php
/**
 * G-Calls S.A.S. — Límites de intentos (login y formulario de contacto)
 *
 * Contadores por ventana fija guardados en la tabla `limites_intentos`:
 *   - login_email:  fallos de login por correo  (frena adivinar la clave de una cuenta)
 *   - login_ip:     fallos de login por IP      (frena probar muchos correos desde un equipo)
 *   - clave_usuario: fallos con la contraseña actual al cambiar la propia, por usuario
 *   - contacto_ip:  envíos del formulario por IP (frena envíos masivos)
 *
 * Al alcanzar el máximo dentro de la ventana, la clave queda bloqueada durante
 * `bloqueo` segundos. Mientras está bloqueada, el endpoint responde 429 sin
 * registrar nuevos intentos (el bloqueo no se alarga).
 *
 * La clave es SHA-256 de tipo + valor: no se guarda la IP ni el correo en claro
 * (es seudonimización, no anonimato: quien tenga la tabla podría probar valores).
 * Los tiempos son segundos Unix de PHP, sin depender de la zona horaria de MySQL.
 *
 * PHP 8.1+
 */

declare(strict_types=1);

/** Reglas: máximo de intentos, ventana y duración del bloqueo (segundos). */
const LIMITES_REGLAS = [
    'login_email' => ['max' => 5,  'ventana' => 900, 'bloqueo' => 900],
    'login_ip'    => ['max' => 20, 'ventana' => 900, 'bloqueo' => 900],
    'clave_usuario' => ['max' => 5, 'ventana' => 900, 'bloqueo' => 900],
    'contacto_ip' => ['max' => 5,  'ventana' => 600, 'bloqueo' => 600],
];

/** Filas sin actividad por más de este tiempo se borran (limpieza ocasional). */
const LIMITES_RETENCION = 86400;

/**
 * IP del cliente. Solo REMOTE_ADDR: X-Forwarded-For la puede falsificar
 * cualquiera. Si algún día hay un proxy delante (p. ej. Cloudflare), revisar.
 */
function limites_ip_cliente(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    return is_string($ip) && $ip !== '' ? $ip : '0.0.0.0';
}

function limites_clave(string $tipo, string $valor): string
{
    return hash('sha256', $tipo . '|' . mb_strtolower(trim($valor)));
}

/**
 * Segundos que faltan para que se levante el bloqueo; 0 si no está bloqueado.
 */
function limites_segundos_bloqueo(PDO $pdo, string $tipo, string $valor): int
{
    $stmt = $pdo->prepare('SELECT bloqueado_hasta FROM limites_intentos WHERE clave = :clave');
    $stmt->execute([':clave' => limites_clave($tipo, $valor)]);
    $hasta = $stmt->fetchColumn();

    if ($hasta === false) {
        return 0;
    }

    return max(0, (int) $hasta - time());
}

/**
 * Suma un intento. Una sola sentencia atómica (sin carreras entre solicitudes
 * simultáneas): si la ventana ya venció se reinicia en 1; al llegar al máximo
 * se fija el bloqueo. MySQL y MariaDB evalúan las asignaciones de izquierda a
 * derecha, así que `bloqueado_hasta` ve el `intentos` ya actualizado.
 */
function limites_registrar(PDO $pdo, string $tipo, string $valor): void
{
    $regla = LIMITES_REGLAS[$tipo];
    $ahora = time();

    $stmt = $pdo->prepare(
        'INSERT INTO limites_intentos (clave, tipo, intentos, ventana_inicio, bloqueado_hasta)
         VALUES (:clave, :tipo, 1, :ahora, 0)
         ON DUPLICATE KEY UPDATE
           intentos        = IF(ventana_inicio + :ventana1 <= :ahora1, 1, intentos + 1),
           ventana_inicio  = IF(ventana_inicio + :ventana2 <= :ahora2, :ahora3, ventana_inicio),
           bloqueado_hasta = IF(intentos >= :max, :hasta, bloqueado_hasta)'
    );
    $stmt->execute([
        ':clave'    => limites_clave($tipo, $valor),
        ':tipo'     => $tipo,
        ':ahora'    => $ahora,
        ':ventana1' => $regla['ventana'],
        ':ahora1'   => $ahora,
        ':ventana2' => $regla['ventana'],
        ':ahora2'   => $ahora,
        ':ahora3'   => $ahora,
        ':max'      => $regla['max'],
        ':hasta'    => $ahora + $regla['bloqueo'],
    ]);

    // Limpieza ocasional (1 de cada 50 registros) de filas viejas y sin bloqueo vigente.
    if (random_int(1, 50) === 1) {
        $limpiar = $pdo->prepare(
            'DELETE FROM limites_intentos WHERE ventana_inicio < :corte AND bloqueado_hasta < :ahora'
        );
        $limpiar->execute([':corte' => $ahora - LIMITES_RETENCION, ':ahora' => $ahora]);
    }
}

/** Borra el contador (p. ej. tras un login exitoso). */
function limites_limpiar(PDO $pdo, string $tipo, string $valor): void
{
    $stmt = $pdo->prepare('DELETE FROM limites_intentos WHERE clave = :clave');
    $stmt->execute([':clave' => limites_clave($tipo, $valor)]);
}

/**
 * Responde 429 con Retry-After y un mensaje legible. Termina la ejecución.
 */
function limites_responder_429(int $segundos, string $mensaje): never
{
    $segundos = max(1, $segundos);
    $minutos  = (int) ceil($segundos / 60);
    header('Retry-After: ' . $segundos);

    json_response(
        false,
        sprintf($mensaje, $minutos === 1 ? '1 minuto' : $minutos . ' minutos'),
        httpCode: 429
    );
}
