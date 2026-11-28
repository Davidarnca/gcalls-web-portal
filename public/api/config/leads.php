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

/** Estados en los que el lead sigue abierto: solo estos generan aviso de próxima acción vencida o para hoy */
const LEADS_ESTADOS_ABIERTOS = ['nuevo', 'en_seguimiento', 'cotizado'];

/** Filtro de próxima acción: vencida (antes de hoy), hoy, o pendiente (cualquier fecha). Solo leads abiertos. */
const LEADS_FILTROS_ACCION = ['vencida', 'hoy', 'pendiente'];

/** Roles que pueden ser responsables de un lead (el viewer no puede gestionar) */
const LEADS_ROLES_RESPONSABLE = ['admin', 'editor'];

/** Límites de texto */
const LEADS_ACCION_MAX = 200;
const LEADS_NOTA_MAX = 2000;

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
 * @return array{0: array{estado: ?string, responsable: int|string|null, accion: ?string, q: string, pagina: int, por_pagina: int}, 1: array<string,string>}
 *         [filtros, errores por campo]
 */
function leads_leer_filtros(array $query): array
{
    $errores = [];

    // ?estado[]=x llega como arreglo: se rechaza en lugar de convertirlo a texto
    foreach (['estado', 'responsable', 'accion', 'q', 'pagina', 'por_pagina'] as $clave) {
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

    $accion = trim((string) ($query['accion'] ?? ''));
    if ($accion === '') {
        $accion = null;
    } elseif (!in_array($accion, LEADS_FILTROS_ACCION, true)) {
        $errores['accion'] = 'Filtro de próxima acción no válido.';
        $accion = null;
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
        'accion'      => $accion,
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
function leads_where(array $filtros, string $hoy): array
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

    if ($filtros['accion'] !== null) {
        $abiertos = [];
        foreach (LEADS_ESTADOS_ABIERTOS as $i => $estado) {
            $abiertos[] = ":abierto{$i}";
            $params["abierto{$i}"] = $estado;
        }
        $condiciones[] = 'l.estado IN (' . implode(', ', $abiertos) . ')';
        $condiciones[] = 'l.proxima_accion_fecha IS NOT NULL';
        if ($filtros['accion'] === 'vencida') {
            $condiciones[] = 'l.proxima_accion_fecha < :hoy';
            $params['hoy'] = $hoy;
        } elseif ($filtros['accion'] === 'hoy') {
            $condiciones[] = 'l.proxima_accion_fecha = :hoy';
            $params['hoy'] = $hoy;
        }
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

/** Texto de una línea: recorta espacios; vacío → null. Devuelve [valor, error]. */
function leads_texto_opcional(mixed $valor, int $max): array
{
    if ($valor === null) {
        return [null, null];
    }
    if (!is_string($valor)) {
        return [null, 'Debe ser texto.'];
    }
    $valor = trim($valor);
    if ($valor === '') {
        return [null, null];
    }
    if (preg_match('/[\r\n]/', $valor)) {
        return [null, 'Debe ser una sola línea.'];
    }
    if (mb_strlen($valor) > $max) {
        return [null, "Máximo {$max} caracteres."];
    }
    return [$valor, null];
}

/** Fecha YYYY-MM-DD real (2000 a 2100); vacío → null. Devuelve [valor, error]. */
function leads_fecha_opcional(mixed $valor): array
{
    if ($valor === null || $valor === '') {
        return [null, null];
    }
    if (!is_string($valor) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $valor, $m)
        || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]) || (int) $m[1] < 2000 || (int) $m[1] > 2100) {
        return [null, 'Fecha no válida.'];
    }
    return [$valor, null];
}

/**
 * Valida el cuerpo de PATCH: cualquier subconjunto de
 * { estado, responsable_id, proxima_accion, proxima_accion_fecha }.
 * La próxima acción se envía completa (texto y fecha juntos) y va toda o nada:
 * con texto exige fecha y con fecha exige texto; ambos vacíos la borran.
 * Que el responsable exista y pueda gestionar se revisa contra la base en el endpoint.
 *
 * @return array{0: array<string, mixed>, 1: array<string, string>} [cambios, errores por campo]
 */
function leads_validar_patch(array $payload): array
{
    $permitidos = ['estado', 'responsable_id', 'proxima_accion', 'proxima_accion_fecha'];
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

    if (array_key_exists('responsable_id', $payload)) {
        $valor = $payload['responsable_id'];
        if ($valor === null) {
            $cambios['responsable_id'] = null;
        } elseif (is_int($valor) && $valor >= 1) {
            $cambios['responsable_id'] = $valor;
        } else {
            $errores['responsable_id'] = 'Responsable no válido.';
        }
    }

    $traeTexto = array_key_exists('proxima_accion', $payload);
    $traeFecha = array_key_exists('proxima_accion_fecha', $payload);
    if ($traeTexto !== $traeFecha) {
        $errores[$traeTexto ? 'proxima_accion_fecha' : 'proxima_accion'] = 'Envía la próxima acción completa (texto y fecha).';
    } elseif ($traeTexto) {
        [$texto, $errorTexto] = leads_texto_opcional($payload['proxima_accion'], LEADS_ACCION_MAX);
        [$fecha, $errorFecha] = leads_fecha_opcional($payload['proxima_accion_fecha']);
        if ($errorTexto !== null) {
            $errores['proxima_accion'] = $errorTexto;
        }
        if ($errorFecha !== null) {
            $errores['proxima_accion_fecha'] = $errorFecha;
        }
        if ($errorTexto === null && $errorFecha === null) {
            if ($texto !== null && $fecha === null) {
                $errores['proxima_accion_fecha'] = 'Indica la fecha de la próxima acción.';
            } elseif ($texto === null && $fecha !== null) {
                $errores['proxima_accion'] = 'Escribe qué hay que hacer.';
            } else {
                $cambios['proxima_accion'] = $texto;
                $cambios['proxima_accion_fecha'] = $fecha;
            }
        }
    }

    if ($errores === [] && $cambios === []) {
        $errores['general'] = 'No hay cambios para guardar.';
    }

    return [$cambios, $errores];
}

/** Valor legible de la próxima acción para el historial: "Llamar (2026-12-05)" o null */
function leads_accion_legible(?string $texto, ?string $fecha): ?string
{
    if ($texto === null) {
        return null;
    }
    return mb_substr($texto . ' (' . $fecha . ')', 0, 255);
}

/** Fila de leads_notas (con el nombre del autor) → contrato `LeadNota` (src/types/api.ts) */
function nota_desde_fila(array $fila): array
{
    return [
        'id'         => (int) $fila['id'],
        'texto'      => $fila['texto'],
        'autor_id'   => $fila['usuario_id'] !== null ? (int) $fila['usuario_id'] : null,
        'autor'      => $fila['autor'],   // null si el usuario ya no existe
        'creado_en'  => $fila['creado_en'],
    ];
}

/** Fila de leads_historial (con el nombre del autor) → contrato `LeadHistorial` (src/types/api.ts) */
function historial_desde_fila(array $fila): array
{
    return [
        'id'        => (int) $fila['id'],
        'campo'     => $fila['campo'],            // estado | responsable | proxima_accion
        'anterior'  => $fila['valor_anterior'],   // texto legible; null = vacío
        'nuevo'     => $fila['valor_nuevo'],
        'autor_id'  => $fila['usuario_id'] !== null ? (int) $fila['usuario_id'] : null,
        'autor'     => $fila['autor'],            // null si el usuario ya no existe
        'creado_en' => $fila['creado_en'],
    ];
}

/**
 * Valida el texto de una nota: obligatorio, hasta LEADS_NOTA_MAX caracteres, admite varias líneas.
 * Se guarda tal cual (sin escapar); el panel lo muestra como texto.
 *
 * @return array{0: ?string, 1: ?string} [texto, error]
 */
function leads_validar_nota(mixed $texto): array
{
    if (!is_string($texto)) {
        return [null, 'Escribe la nota.'];
    }
    // Normaliza saltos de línea de Windows y recorta espacios al inicio y al final
    $texto = trim(str_replace("\r\n", "\n", $texto));
    if ($texto === '') {
        return [null, 'Escribe la nota.'];
    }
    if (mb_strlen($texto) > LEADS_NOTA_MAX) {
        return [null, 'Máximo ' . LEADS_NOTA_MAX . ' caracteres.'];
    }
    return [$texto, null];
}
