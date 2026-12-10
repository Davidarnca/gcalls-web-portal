<?php

declare(strict_types=1);

/**
 * G-Calls S.A.S. — Cotizaciones: reglas compartidas por /api/admin/cotizaciones.php
 *
 * Validación del cuerpo, cálculo de totales (SIEMPRE en el servidor, en centavos enteros
 * para no arrastrar errores de punto flotante), código COT-AAAA-NNNNN y conversión de la
 * fila al contrato `Cotizacion` de src/types/api.ts.
 *
 * Detalle guardado en cotizaciones.datos_json:
 *   { items: [{ descripcion, cantidad, valor_unitario, subtotal }],
 *     descuento_porcentaje, iva_porcentaje, vigencia_dias, condiciones,
 *     subtotal, descuento, iva, total }
 */

/** Igual al ENUM de cotizaciones.estado y a CotizacionEstado en src/types/api.ts */
const COTIZACIONES_ESTADOS = ['borrador', 'enviada', 'aceptada', 'rechazada', 'vencida'];

const COTIZACION_ITEMS_MIN = 1;
const COTIZACION_ITEMS_MAX = 30;
const COTIZACION_DESCRIPCION_MAX = 200;
const COTIZACION_CONDICIONES_MAX = 2000;
const COTIZACION_VIGENCIA_MIN = 1;
const COTIZACION_VIGENCIA_MAX = 365;

/** Valores por defecto cuando el cuerpo no trae el campo (IVA general de Colombia: 19 %) */
const COTIZACION_IVA_DEFECTO = 19.0;
const COTIZACION_VIGENCIA_DEFECTO = 30;

/** Límites en centavos: cantidad hasta 9.999,99 y valor unitario hasta 999.999.999,99 */
const COTIZACION_CANTIDAD_MAX_CENT = 999999;
const COTIZACION_VALOR_MAX_CENT = 99999999999;
/** Total máximo en centavos (DECIMAL(15,2) admite mucho más; esto evita cifras absurdas) */
const COTIZACION_TOTAL_MAX_CENT = 999999999999999;

/** ¿Es un número JSON (no texto, no booleano)? */
function cotizacion_es_numero(mixed $valor): bool
{
    return (is_int($valor) || is_float($valor)) && is_finite((float) $valor);
}

/**
 * Convierte un número con hasta 2 decimales a centavos enteros.
 *
 * @return int|null null si trae más de 2 decimales
 */
function cotizacion_a_centavos(int|float $valor): ?int
{
    $centavos = (int) round($valor * 100);
    return abs($valor * 100 - $centavos) < 1e-6 ? $centavos : null;
}

/** Centavos → número en pesos con 2 decimales (para JSON) */
function cotizacion_de_centavos(int $centavos): float
{
    return $centavos / 100;
}

/** Centavos → texto 'N.NN' para DECIMAL (sin depender de la configuración regional) */
function cotizacion_decimal(int $centavos): string
{
    return sprintf('%d.%02d', intdiv($centavos, 100), $centavos % 100);
}

/**
 * Calcula los totales. Entradas en centavos y puntos básicos (1 % = 100 pb).
 *
 * subtotal  = Σ (cantidad × valor unitario), redondeado a centavos por línea
 * descuento = subtotal × descuento %
 * base      = subtotal − descuento
 * iva       = base × IVA %
 * total     = base + iva
 *
 * @param list<array{cantidad: int, valor: int}> $lineas cantidad y valor unitario en centavos
 * @return array{lineas: list<int>, subtotal: int, descuento: int, iva: int, total: int}
 */
function cotizacion_calcular(array $lineas, int $descuentoPb, int $ivaPb): array
{
    $subtotales = [];
    $subtotal = 0;
    foreach ($lineas as $linea) {
        // cantidad (centésimas) × valor (centavos) = diezmilésimas de peso → centavos, mitad hacia arriba
        $importe = intdiv($linea['cantidad'] * $linea['valor'] + 50, 100);
        $subtotales[] = $importe;
        $subtotal += $importe;
    }
    $descuento = intdiv($subtotal * $descuentoPb + 5000, 10000);
    $base = $subtotal - $descuento;
    $iva = intdiv($base * $ivaPb + 5000, 10000);

    return [
        'lineas'    => $subtotales,
        'subtotal'  => $subtotal,
        'descuento' => $descuento,
        'iva'       => $iva,
        'total'     => $base + $iva,
    ];
}

/** Valida un porcentaje 0–100 con hasta 2 decimales. @return array{0: ?int, 1: ?string} [puntos básicos, error] */
function cotizacion_validar_porcentaje(mixed $valor): array
{
    if (!cotizacion_es_numero($valor)) {
        return [null, 'Debe ser un número.'];
    }
    $pb = cotizacion_a_centavos($valor);
    if ($pb === null) {
        return [null, 'Máximo 2 decimales.'];
    }
    if ($pb < 0 || $pb > 10000) {
        return [null, 'Debe estar entre 0 y 100.'];
    }
    return [$pb, null];
}

/**
 * Valida el cuerpo de POST (crear) y PUT (editar): el contenido completo de la cotización.
 *
 * @return array{0: ?array<string, mixed>, 1: array<string, string>}
 *         [datos listos para guardar (con totales calculados), errores por campo]
 */
function cotizacion_validar(array $payload): array
{
    $errores = [];
    $permitidos = ['items', 'descuento_porcentaje', 'iva_porcentaje', 'vigencia_dias', 'condiciones'];
    foreach (array_keys($payload) as $campo) {
        if (!in_array($campo, $permitidos, true)) {
            $errores[(string) $campo] = 'Campo no permitido.';
        }
    }

    // ── Conceptos ────────────────────────────────────────────────────────────
    $items = [];
    $lineasCalculo = [];
    $crudos = $payload['items'] ?? null;
    if (!is_array($crudos) || !array_is_list($crudos)) {
        $errores['items'] = 'Agrega al menos un concepto.';
    } elseif (count($crudos) < COTIZACION_ITEMS_MIN) {
        $errores['items'] = 'Agrega al menos un concepto.';
    } elseif (count($crudos) > COTIZACION_ITEMS_MAX) {
        $errores['items'] = 'Máximo ' . COTIZACION_ITEMS_MAX . ' conceptos.';
    } else {
        foreach ($crudos as $i => $item) {
            if (!is_array($item)) {
                $errores["items.$i"] = 'Concepto no válido.';
                continue;
            }
            foreach (array_keys($item) as $campo) {
                if (!in_array($campo, ['descripcion', 'cantidad', 'valor_unitario'], true)) {
                    $errores["items.$i." . $campo] = 'Campo no permitido.';
                }
            }

            $descripcion = $item['descripcion'] ?? null;
            $okDescripcion = false;
            if (!is_string($descripcion) || trim($descripcion) === '') {
                $errores["items.$i.descripcion"] = 'Describe el concepto.';
            } elseif (preg_match('/[\r\n]/', trim($descripcion))) {
                $errores["items.$i.descripcion"] = 'Debe ser una sola línea.';
            } elseif (mb_strlen(trim($descripcion)) > COTIZACION_DESCRIPCION_MAX) {
                $errores["items.$i.descripcion"] = 'Máximo ' . COTIZACION_DESCRIPCION_MAX . ' caracteres.';
            } else {
                $okDescripcion = true;
            }

            $cantidad = $item['cantidad'] ?? null;
            $cantidadCent = null;
            if (!cotizacion_es_numero($cantidad)) {
                $errores["items.$i.cantidad"] = 'Indica la cantidad.';
            } elseif (($cantidadCent = cotizacion_a_centavos($cantidad)) === null) {
                $errores["items.$i.cantidad"] = 'Máximo 2 decimales.';
            } elseif ($cantidadCent <= 0) {
                $errores["items.$i.cantidad"] = 'Debe ser mayor que 0.';
            } elseif ($cantidadCent > COTIZACION_CANTIDAD_MAX_CENT) {
                $errores["items.$i.cantidad"] = 'Máximo 9.999,99.';
            }

            $valor = $item['valor_unitario'] ?? null;
            $valorCent = null;
            if (!cotizacion_es_numero($valor)) {
                $errores["items.$i.valor_unitario"] = 'Indica el valor unitario.';
            } elseif (($valorCent = cotizacion_a_centavos($valor)) === null) {
                $errores["items.$i.valor_unitario"] = 'Máximo 2 decimales.';
            } elseif ($valorCent < 0) {
                $errores["items.$i.valor_unitario"] = 'No puede ser negativo.';
            } elseif ($valorCent > COTIZACION_VALOR_MAX_CENT) {
                $errores["items.$i.valor_unitario"] = 'Valor demasiado grande.';
            }

            if ($okDescripcion && !isset($errores["items.$i.cantidad"]) && !isset($errores["items.$i.valor_unitario"])) {
                $items[] = [
                    'descripcion'    => trim($descripcion),
                    'cantidad'       => (int) $cantidadCent,
                    'valor_unitario' => (int) $valorCent,
                ];
                $lineasCalculo[] = ['cantidad' => (int) $cantidadCent, 'valor' => (int) $valorCent];
            }
        }
    }

    // ── Descuento e IVA ──────────────────────────────────────────────────────
    $descuentoPb = 0;
    if (array_key_exists('descuento_porcentaje', $payload)) {
        [$pb, $error] = cotizacion_validar_porcentaje($payload['descuento_porcentaje']);
        if ($error !== null) {
            $errores['descuento_porcentaje'] = $error;
        } else {
            $descuentoPb = (int) $pb;
        }
    }
    $ivaPb = (int) round(COTIZACION_IVA_DEFECTO * 100);
    if (array_key_exists('iva_porcentaje', $payload)) {
        [$pb, $error] = cotizacion_validar_porcentaje($payload['iva_porcentaje']);
        if ($error !== null) {
            $errores['iva_porcentaje'] = $error;
        } else {
            $ivaPb = (int) $pb;
        }
    }

    // ── Vigencia ─────────────────────────────────────────────────────────────
    $vigencia = COTIZACION_VIGENCIA_DEFECTO;
    if (array_key_exists('vigencia_dias', $payload)) {
        $valor = $payload['vigencia_dias'];
        if (!is_int($valor)) {
            $errores['vigencia_dias'] = 'Debe ser un número entero de días.';
        } elseif ($valor < COTIZACION_VIGENCIA_MIN || $valor > COTIZACION_VIGENCIA_MAX) {
            $errores['vigencia_dias'] = 'Debe estar entre ' . COTIZACION_VIGENCIA_MIN . ' y ' . COTIZACION_VIGENCIA_MAX . ' días.';
        } else {
            $vigencia = $valor;
        }
    }

    // ── Condiciones ──────────────────────────────────────────────────────────
    $condiciones = '';
    if (array_key_exists('condiciones', $payload)) {
        $valor = $payload['condiciones'];
        if (!is_string($valor)) {
            $errores['condiciones'] = 'Debe ser texto.';
        } else {
            $valor = trim(str_replace("\r\n", "\n", $valor));
            if (mb_strlen($valor) > COTIZACION_CONDICIONES_MAX) {
                $errores['condiciones'] = 'Máximo ' . COTIZACION_CONDICIONES_MAX . ' caracteres.';
            } else {
                $condiciones = $valor;
            }
        }
    }

    if ($errores !== []) {
        return [null, $errores];
    }

    // ── Totales (el servidor es la única fuente) ─────────────────────────────
    $calculo = cotizacion_calcular($lineasCalculo, $descuentoPb, $ivaPb);
    if ($calculo['total'] > COTIZACION_TOTAL_MAX_CENT) {
        return [null, ['general' => 'El total de la cotización es demasiado grande.']];
    }

    $detalle = [];
    foreach ($items as $i => $item) {
        $detalle[] = [
            'descripcion'    => $item['descripcion'],
            'cantidad'       => cotizacion_de_centavos($item['cantidad']),
            'valor_unitario' => cotizacion_de_centavos($item['valor_unitario']),
            'subtotal'       => cotizacion_de_centavos($calculo['lineas'][$i]),
        ];
    }

    return [[
        'items'                => $detalle,
        'descuento_porcentaje' => cotizacion_de_centavos($descuentoPb),
        'iva_porcentaje'       => cotizacion_de_centavos($ivaPb),
        'vigencia_dias'        => $vigencia,
        'condiciones'          => $condiciones,
        'subtotal'             => cotizacion_de_centavos($calculo['subtotal']),
        'descuento'            => cotizacion_de_centavos($calculo['descuento']),
        'iva'                  => cotizacion_de_centavos($calculo['iva']),
        'total'                => cotizacion_de_centavos($calculo['total']),
        // Para el INSERT/UPDATE de la columna `total`
        'total_decimal'        => cotizacion_decimal($calculo['total']),
    ], []];
}

/** Año actual en la zona horaria del negocio (el de leads_hoy()) */
function cotizacion_anio(): int
{
    return (int) substr(leads_hoy(), 0, 4);
}

/**
 * Código siguiente del año: COT-AAAA-NNNNN. Dos solicitudes simultáneas pueden calcular el mismo
 * número: la llave única uq_cotizaciones_codigo rechaza a la segunda y quien llama reintenta.
 */
function cotizacion_siguiente_codigo(PDO $pdo, int $anio): string
{
    $prefijo = sprintf('COT-%d-', $anio);
    $stmt = $pdo->prepare(
        'SELECT MAX(CAST(SUBSTRING(codigo_cotizacion, :desde) AS UNSIGNED))
         FROM cotizaciones WHERE codigo_cotizacion LIKE :prefijo'
    );
    $stmt->bindValue('desde', strlen($prefijo) + 1, PDO::PARAM_INT);
    $stmt->bindValue('prefijo', $prefijo . '%');
    $stmt->execute();
    $ultimo = (int) $stmt->fetchColumn();

    return sprintf('%s%05d', $prefijo, $ultimo + 1);
}

/** Columnas de una cotización con su autor */
const COTIZACIONES_SQL_BASE = <<<SQL
    SELECT c.id, c.lead_id, c.usuario_id, u.nombre AS autor, c.codigo_cotizacion,
           c.total, c.datos_json, c.estado, c.fecha_creacion, c.fecha_actualizacion
    FROM cotizaciones c
    LEFT JOIN usuarios u ON u.id = c.usuario_id
    SQL;

/** Fila de COTIZACIONES_SQL_BASE → contrato `Cotizacion` (src/types/api.ts) */
function cotizacion_desde_fila(array $fila): array
{
    $datos = json_decode((string) ($fila['datos_json'] ?? ''), true);
    $datos = is_array($datos) ? $datos : [];

    $items = [];
    foreach (is_array($datos['items'] ?? null) ? $datos['items'] : [] as $item) {
        if (!is_array($item)) {
            continue;
        }
        $items[] = [
            'descripcion'    => (string) ($item['descripcion'] ?? ''),
            'cantidad'       => (float) ($item['cantidad'] ?? 0),
            'valor_unitario' => (float) ($item['valor_unitario'] ?? 0),
            'subtotal'       => (float) ($item['subtotal'] ?? 0),
        ];
    }

    return [
        'id'                   => (int) $fila['id'],
        'lead_id'              => (int) $fila['lead_id'],
        'codigo'               => $fila['codigo_cotizacion'],
        'estado'               => $fila['estado'],
        'items'                => $items,
        'descuento_porcentaje' => (float) ($datos['descuento_porcentaje'] ?? 0),
        'iva_porcentaje'       => (float) ($datos['iva_porcentaje'] ?? 0),
        'vigencia_dias'        => (int) ($datos['vigencia_dias'] ?? COTIZACION_VIGENCIA_DEFECTO),
        'condiciones'          => (string) ($datos['condiciones'] ?? ''),
        'subtotal'             => (float) ($datos['subtotal'] ?? 0),
        'descuento'            => (float) ($datos['descuento'] ?? 0),
        'iva'                  => (float) ($datos['iva'] ?? 0),
        'total'                => (float) $fila['total'],
        'autor_id'             => $fila['usuario_id'] !== null ? (int) $fila['usuario_id'] : null,
        'autor'                => $fila['autor'],
        'fecha_creacion'       => $fila['fecha_creacion'],
        'fecha_actualizacion'  => $fila['fecha_actualizacion'],
    ];
}

/** Fila resumida para la lista de la ficha → contrato `CotizacionResumen` */
function cotizacion_resumen_desde_fila(array $fila): array
{
    $datos = json_decode((string) ($fila['datos_json'] ?? ''), true);
    return [
        'id'            => (int) $fila['id'],
        'codigo'        => $fila['codigo_cotizacion'],
        'estado'        => $fila['estado'],
        'total'         => (float) $fila['total'],
        'vigencia_dias' => (int) (is_array($datos) ? ($datos['vigencia_dias'] ?? COTIZACION_VIGENCIA_DEFECTO) : COTIZACION_VIGENCIA_DEFECTO),
        'autor'         => $fila['autor'],
        'fecha_creacion' => $fila['fecha_creacion'],
    ];
}
