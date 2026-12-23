<?php

declare(strict_types=1);

/**
 * /api/admin/usuarios.php
 *
 * GET              → usuarios para elegir o filtrar responsable de un lead (admin, editor, viewer).
 *                    data: { usuarios: [{ id, nombre, rol, activo }] } — sin correo.
 * GET ?gestion=1   → lista completa para la pantalla Usuarios (solo admin), con correo y fecha.
 * POST             → crea un usuario { nombre, email, rol, clave } (solo admin, CSRF).
 * PATCH ?id=       → cambia { nombre?, email?, rol?, activo?, clave? } (solo admin, CSRF).
 *
 * Reglas: no hay borrado (se desactiva); nadie cambia aquí su propio rol, estado ni contraseña
 * (la propia va por /api/auth/clave.php, que pide la actual). Como quien opera es un admin activo
 * que no puede quitarse a sí mismo, siempre queda al menos un administrador; el bloqueo de las
 * filas de administradores lo garantiza también con dos cambios simultáneos.
 * Nunca devuelve password_hash.
 *
 * 400 → validación · 401/403 → sesión, rol o CSRF · 404 → no existe · 405 → método
 * 409 → correo repetido o cambio no permitido · 500/503 → error de BD
 */

require_once __DIR__ . '/../config/cors.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/helpers.php';
require_once __DIR__ . '/../config/auth.php';
require_once __DIR__ . '/../config/limites.php';
require_once __DIR__ . '/../config/usuarios.php';

$metodo = $_SERVER['REQUEST_METHOD'];
if (!in_array($metodo, ['GET', 'POST', 'PATCH'], true)) {
    json_response(false, 'Método no permitido. Usa GET, POST o PATCH.', httpCode: 405);
}

$gestion = $metodo !== 'GET' || ($_GET['gestion'] ?? '') === '1';
$sesion = require_auth($gestion ? ['admin'] : ['admin', 'editor', 'viewer']);

if ($metodo !== 'GET' && !validate_csrf_token()) {
    json_response(false, 'Token CSRF inválido o ausente.', httpCode: 403);
}

const USUARIOS_SQL_GESTION = 'SELECT id, nombre, email, rol, activo, creado_en FROM usuarios';

$pdo = null;

try {
    // ── GET ──────────────────────────────────────────────────────────────────
    if ($metodo === 'GET') {
        $pdo = get_db_connection();

        if ($gestion) {
            $stmt = $pdo->prepare(USUARIOS_SQL_GESTION . ' ORDER BY activo DESC, nombre, id');
            $stmt->execute();
            $usuarios = array_map('usuario_desde_fila', $stmt->fetchAll(PDO::FETCH_ASSOC));
        } else {
            $stmt = $pdo->prepare('SELECT id, nombre, rol, activo FROM usuarios ORDER BY nombre, id');
            $stmt->execute();
            $usuarios = array_map(static fn (array $fila): array => [
                'id'     => (int) $fila['id'],
                'nombre' => $fila['nombre'],
                'rol'    => $fila['rol'],
                'activo' => (bool) $fila['activo'],
            ], $stmt->fetchAll(PDO::FETCH_ASSOC));
        }

        json_response(true, 'Usuarios obtenidos correctamente.', ['usuarios' => $usuarios]);
    }

    // ── POST: crear ──────────────────────────────────────────────────────────
    if ($metodo === 'POST') {
        [$datos, $errores] = usuarios_validar(get_json_input(), crear: true);
        if ($errores !== []) {
            json_response(false, 'Revisa los campos marcados.', ['errors' => $errores], 400);
        }

        $pdo = get_db_connection();
        $stmt = $pdo->prepare(
            'INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES (:nombre, :email, :hash, :rol)'
        );
        $stmt->execute([
            'nombre' => $datos['nombre'],
            'email'  => $datos['email'],
            'hash'   => password_hash($datos['clave'], PASSWORD_DEFAULT),
            'rol'    => $datos['rol'],
        ]);
        $id = (int) $pdo->lastInsertId();

        error_log(sprintf('[G-Calls Usuarios] Creado id=%d rol=%s por usuario id=%d', $id, $datos['rol'], $sesion['id']));

        $stmt = $pdo->prepare(USUARIOS_SQL_GESTION . ' WHERE id = :id');
        $stmt->execute(['id' => $id]);
        json_response(true, 'Usuario creado.', ['usuario' => usuario_desde_fila($stmt->fetch(PDO::FETCH_ASSOC))], 201);
    }

    // ── PATCH ?id= ───────────────────────────────────────────────────────────
    $id = is_string($_GET['id'] ?? null)
        ? filter_var($_GET['id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
        : false;
    if ($id === false) {
        json_response(false, 'Usuario no encontrado.', httpCode: 404);
    }

    [$datos, $errores] = usuarios_validar(get_json_input(), crear: false);
    if ($errores !== []) {
        json_response(false, $errores['general'] ?? 'Revisa los campos marcados.', ['errors' => $errores], 400);
    }

    $pdo = get_db_connection();
    $pdo->beginTransaction();

    // Bloquea a los administradores activos: dos admins que se quitan el rol a la vez pasan de a uno,
    // y el segundo ya no aparece en la lista.
    $stmt = $pdo->prepare("SELECT id FROM usuarios WHERE rol = 'admin' AND activo = 1 ORDER BY id FOR UPDATE");
    $stmt->execute();
    $admins = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    if (!in_array($sesion['id'], $admins, true)) {
        $pdo->rollBack();
        json_response(false, 'Acceso denegado. Permisos insuficientes.', httpCode: 403);
    }

    $stmt = $pdo->prepare(USUARIOS_SQL_GESTION . ' WHERE id = :id FOR UPDATE');
    $stmt->execute(['id' => $id]);
    $fila = $stmt->fetch(PDO::FETCH_ASSOC);
    if ($fila === false) {
        $pdo->rollBack();
        json_response(false, 'Usuario no encontrado.', httpCode: 404);
    }
    $antes = usuario_desde_fila($fila);

    if ($id === $sesion['id']) {
        $motivo = match (true) {
            isset($datos['clave'])                                    => 'Tu propia contraseña se cambia en «Mi cuenta».',
            isset($datos['rol']) && $datos['rol'] !== $antes['rol']   => 'No puedes cambiar tu propio rol. Pídeselo a otro administrador.',
            isset($datos['activo']) && $datos['activo'] === false     => 'No puedes desactivar tu propia cuenta.',
            default                                                   => null,
        };
        if ($motivo !== null) {
            $pdo->rollBack();
            json_response(false, $motivo, httpCode: 409);
        }
    }

    $sets = [];
    $params = ['id' => $id];
    $cambiados = [];
    foreach (['nombre', 'email', 'rol'] as $campo) {
        if (isset($datos[$campo]) && $datos[$campo] !== $antes[$campo]) {
            $sets[] = "{$campo} = :{$campo}";
            $params[$campo] = $datos[$campo];
            $cambiados[] = $campo;
        }
    }
    if (isset($datos['activo']) && $datos['activo'] !== $antes['activo']) {
        $sets[] = 'activo = :activo';
        $params['activo'] = $datos['activo'] ? 1 : 0;
        $cambiados[] = $datos['activo'] ? 'activado' : 'desactivado';
    }
    if (isset($datos['clave'])) {
        $sets[] = 'password_hash = :hash';
        $params['hash'] = password_hash($datos['clave'], PASSWORD_DEFAULT);
        $cambiados[] = 'clave';
    }
    // Contraseña nueva o cuenta desactivada: las sesiones abiertas dejan de servir
    // (y no reviven si la cuenta se reactiva).
    if (in_array('clave', $cambiados, true) || in_array('desactivado', $cambiados, true)) {
        $sets[] = 'sesion_version = sesion_version + 1';
    }

    if ($sets !== []) {
        $pdo->prepare('UPDATE usuarios SET ' . implode(', ', $sets) . ' WHERE id = :id')->execute($params);
    }

    $stmt = $pdo->prepare(USUARIOS_SQL_GESTION . ' WHERE id = :id');
    $stmt->execute(['id' => $id]);
    $despues = usuario_desde_fila($stmt->fetch(PDO::FETCH_ASSOC));
    $pdo->commit();

    if ($cambiados !== []) {
        error_log(sprintf('[G-Calls Usuarios] Editado id=%d (%s) por usuario id=%d', $id, implode(', ', $cambiados), $sesion['id']));
    }
    // Quien olvidó la contraseña suele haber quedado bloqueado: con la nueva puede entrar ya
    if (isset($datos['clave'])) {
        limites_limpiar($pdo, 'login_email', $despues['email']);
    }

    json_response(true, 'Usuario actualizado.', ['usuario' => $despues]);
} catch (PDOException $e) {
    if ($pdo !== null && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    // 1062 = correo repetido (uq_usuarios_email)
    if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
        json_response(false, 'Ya existe un usuario con ese correo.', ['errors' => [
            'email' => 'Ya existe un usuario con ese correo.',
        ]], 409);
    }
    error_log('[G-Calls Admin Usuarios] PDOException: ' . $e->getMessage());
    json_response(false, 'Error interno del servidor.', httpCode: 500);
} catch (RuntimeException) {
    json_response(false, 'No se pudo conectar con la base de datos.', httpCode: 503);
}
