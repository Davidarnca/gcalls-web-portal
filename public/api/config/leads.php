<?php

declare(strict_types=1);

/**
 * G-Calls S.A.S. — CRM de leads: reglas compartidas por /api/admin/contactos.php
 *
 * Estados válidos (= ENUM de contactos_leads.estado), lectura de filtros del listado,
 * consulta base de un lead y conversión de la fila al contrato `Lead` de src/types/api.ts.
 */

/** Igual al ENUM de contactos_leads.estado y a LeadEstado en src/types/api.ts */
const LEADS_ESTADOS = ['nuevo', 'en_seguimiento', 'cotizado', 'ganado', 'perdido', 'spam'];

/** Tamaños de página aceptados por el listado */
const LEADS_POR_PAGINA = [10, 25, 50, 100];
const LEADS_POR_PAGINA_DEFECTO = 25;

/** Largo máximo del texto de búsqueda */
const LEADS_BUSQUEDA_MAX = 100;

/** Zona horaria del negocio: define qué es "hoy" para las próximas acciones */
const LEADS_ZONA_HORARIA = 'America/Bogota';

/** Columnas de un lead con su servicio y su responsable */
const LEADS_SQL_BASE = <<<SQL
    SELECT
        l.id, l.nombre, l.empresa, l.email, l.telefono,
        l.servicio_interes, s.titulo AS servicio_titulo,
        l.mensaje, l.estado,
        l.responsable_id, u.nombre AS responsable_nombre,
        l.proxima_accion, l.proxima_accion_fecha,
        l.fecha_registro
    FROM contactos_leads l
    LEFT JOIN servicios s ON s.id = l.servicio_interes
    LEFT JOIN usuarios  u ON u.id = l.responsable_id
    SQL;

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio, sin depender del servidor */
function leads_hoy(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone(LEADS_ZONA_HORARIA)))->format('Y-m-d');
}

/**
 * Lee y valida los filtros del listado desde la query string.
 *
 * @return array{0: array{estado: ?string, responsable: int|string|null, q: string, pagina: int, por_pagina: int}, 1: array<string,string>}
 *         [filtros, errores por campo]
 */
function leads_leer_filtros(array $query): array
{
    $errores = [];

    // ?estado[]=x llega como arreglo: se rechaza en lugar de convertirlo a texto
    foreach (['estado', 'responsable', 'q', 'pagina', 'por_pagina'] as $clave) {
        if (isset($query[$clave]) && !is_string($query[$clave])) {
            $errores[$clave] = 'Valor no válido.';
            unset($query[$clave]);
        }
    }

    $estado = trim((string) ($query['estado'] ?? ''));
    if ($estado === '') {
        $estado = null;
    } elseif (!in_array($estado, LEADS_ESTADOS, true)) {
        $errores['estado'] = 'Estado no válido.';
        $estado = null;
    }

    // '' = todos · 'sin' = sin responsable · número = id del usuario
    $responsable = trim((string) ($query['responsable'] ?? ''));
    if ($responsable === '') {
        $responsable = null;
    } elseif ($responsable !== 'sin') {
        $id = filter_var($responsable, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($id === false) {
            $errores['responsable'] = 'Responsable no válido.';
        } else {
            $responsable = $id;
        }
    }

    $q = trim((string) ($query['q'] ?? ''));
    if (mb_strlen($q) > LEADS_BUSQUEDA_MAX) {
        $errores['q'] = 'La búsqueda admite máximo ' . LEADS_BUSQUEDA_MAX . ' caracteres.';
    }

    $pagina = filter_var($query['pagina'] ?? 1, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100000]]);
    if ($pagina === false) {
        $errores['pagina'] = 'Página no válida.';
    }

    $porPagina = filter_var($query['por_pagina'] ?? LEADS_POR_PAGINA_DEFECTO, FILTER_VALIDATE_INT);
    if (!in_array($porPagina, LEADS_POR_PAGINA, true)) {
        $errores['por_pagina'] = 'Tamaño de página no válido.';
    }

    return [[
        'estado'      => $estado,
        'responsable' => $responsable,
        'q'           => $q,
        'pagina'      => is_int($pagina) ? $pagina : 1,
        'por_pagina'  => is_int($porPagina) ? $porPagina : LEADS_POR_PAGINA_DEFECTO,
    ], $errores];
}

/**
 * Arma el WHERE del listado. Los valores van siempre como parámetros.
 *
 * @return array{0: string, 1: array<string, int|string>} [cláusula WHERE (o ''), parámetros]
 */
function leads_where(array $filtros): array
{
    $condiciones = [];
    $params = [];

    if ($filtros['estado'] !== null) {
        $condiciones[] = 'l.estado = :estado';
        $params['estado'] = $filtros['estado'];
    }

    if ($filtros['responsable'] === 'sin') {
        $condiciones[] = 'l.responsable_id IS NULL';
    } elseif (is_int($filtros['responsable'])) {
        $condiciones[] = 'l.responsable_id = :responsable';
        $params['responsable'] = $filtros['responsable'];
    }

    if ($filtros['q'] !== '') {
        // '!' como carácter de escape: % y _ escritos por el usuario se buscan literalmente
        $patron = '%' . strtr($filtros['q'], ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        $columnas = ['l.nombre', 'l.empresa', 'l.email', 'l.telefono'];
        $partes = [];
        foreach ($columnas as $i => $columna) {
            // Sin emulación de prepares, cada marcador se usa una sola vez
            $partes[] = "{$columna} LIKE :q{$i} ESCAPE '!'";
            $params["q{$i}"] = $patron;
        }
        $condiciones[] = '(' . implode(' OR ', $partes) . ')';
    }

    return [$condiciones === [] ? '' : ' WHERE ' . implode(' AND ', $condiciones), $params];
}

/** Fila de LEADS_SQL_BASE → contrato `Lead` (src/types/api.ts) */
function lead_desde_fila(array $fila): array
{
    return [
        'id'                   => (int) $fila['id'],
        'nombre'               => $fila['nombre'],
        'empresa'              => $fila['empresa'],
        'email'                => $fila['email'],
        'telefono'             => $fila['telefono'],
        'servicio_interes'     => $fila['servicio_interes'] !== null ? (int) $fila['servicio_interes'] : null,
        'servicio_titulo'      => $fila['servicio_titulo'],
        'mensaje'              => $fila['mensaje'],
        'estado'               => $fila['estado'],
        'responsable_id'       => $fila['responsable_id'] !== null ? (int) $fila['responsable_id'] : null,
        'responsable_nombre'   => $fila['responsable_nombre'],
        'proxima_accion'       => $fila['proxima_accion'],
        'proxima_accion_fecha' => $fila['proxima_accion_fecha'],
        'fecha_registro'       => $fila['fecha_registro'],
    ];
}

/**
 * Valida el cuerpo de PATCH. En esta versión solo se cambia `estado`.
 *
 * @return array{0: array<string, mixed>, 1: array<string, string>} [cambios, errores por campo]
 */
function leads_validar_patch(array $payload): array
{
    $permitidos = ['estado'];
    $errores = [];
    $cambios = [];

    foreach (array_keys($payload) as $campo) {
        if (!in_array($campo, $permitidos, true)) {
            $errores[(string) $campo] = 'Campo no permitido.';
        }
    }

    if (array_key_exists('estado', $payload)) {
        if (!is_string($payload['estado']) || !in_array($payload['estado'], LEADS_ESTADOS, true)) {
            $errores['estado'] = 'Estado no válido.';
        } else {
            $cambios['estado'] = $payload['estado'];
        }
    }

    if ($errores === [] && $cambios === []) {
        $errores['general'] = 'No hay cambios para guardar.';
    }

    return [$cambios, $errores];
}
