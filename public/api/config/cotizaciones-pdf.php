<?php

declare(strict_types=1);

/**
 * PDF de una cotización (H3 PR B), generado en el servidor con FPDF.
 *
 * Datos de la empresa: sección CMS `global` (razón social, NIT, dirección, teléfonos, correo) y logo de
 * `identidad` (si no hay uno subido, el isotipo de lib/fpdf/logo-gcalls.jpg). Un campo vacío no se imprime.
 * Las fuentes estándar de FPDF solo cubren Windows-1252: tildes, ñ, «» y € salen bien; otros caracteres
 * (emojis, alfabetos no latinos) se reemplazan por «?».
 */

require_once __DIR__ . '/../lib/fpdf/fpdf.php';

const COTIZACION_PDF_RAZON_SOCIAL = 'G-Calls S.A.S.';
/** El mismo respaldo que usa el sitio (src/lib/contenidos.ts) si el correo nunca se ha guardado */
const COTIZACION_PDF_EMAIL = 'contacto@gcallssas.com';
const COTIZACION_PDF_LOGO = __DIR__ . '/../lib/fpdf/logo-gcalls.jpg';

const COTIZACION_PDF_MESES = [
    1 => 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** UTF-8 → Windows-1252 (codificación de las fuentes estándar de FPDF) */
function pdf_txt(string $texto): string
{
    $convertido = mb_convert_encoding($texto, 'Windows-1252', 'UTF-8');
    return is_string($convertido) ? $convertido : '';
}

/** 3480750.54 → "$ 3.480.750,54"; sin decimales si son cero ("$ 3.000.000") */
function pdf_pesos(float $valor): string
{
    $centavos = (int) round($valor * 100);
    $decimales = $centavos % 100 === 0 ? 0 : 2;
    $signo = $centavos < 0 ? '-' : '';
    return $signo . '$ ' . number_format(abs($centavos) / 100, $decimales, ',', '.');
}

/** 2 → "2"; 0.5 → "0,5"; 19.25 → "19,25" */
function pdf_numero(float $valor): string
{
    $texto = number_format($valor, 2, ',', '.');
    return rtrim(rtrim($texto, '0'), ',');
}

/** "2026-12-10 13:36:00" → "10 de diciembre de 2026" */
function pdf_fecha(DateTimeImmutable $fecha): string
{
    return $fecha->format('j') . ' de ' . COTIZACION_PDF_MESES[(int) $fecha->format('n')] . ' de ' . $fecha->format('Y');
}

/**
 * Datos de la empresa para el encabezado, desde los contenidos ya filtrados por obtener_contenido().
 *
 * @param  array<string, mixed> $global
 * @param  array<string, mixed> $identidad
 * @return array{razon_social: string, nit: string, direccion: string, telefonos: string, email: string, logo: string}
 */
function cotizacion_pdf_empresa(array $global, array $identidad): array
{
    $texto = static fn(string $campo): string => is_string($global[$campo] ?? null) ? trim($global[$campo]) : '';

    $razon = $texto('razon_social');
    $email = array_key_exists('email', $global) ? $texto('email') : COTIZACION_PDF_EMAIL;
    $ubicacion = implode(', ', array_filter([$texto('direccion'), $texto('ciudad')], static fn($v) => $v !== ''));
    $telefonos = implode(' · ', array_filter([$texto('telefono'), $texto('telefono_secundario')], static fn($v) => $v !== ''));

    $logo = COTIZACION_PDF_LOGO;
    $subido = $identidad['logo'] ?? '';
    if (is_string($subido) && $subido !== '') {
        $ruta = medio_ruta($subido);
        if ($ruta !== null) {
            $logo = $ruta;
        }
    }

    return [
        'razon_social' => $razon !== '' ? $razon : COTIZACION_PDF_RAZON_SOCIAL,
        'nit'          => $texto('nit'),
        'direccion'    => $ubicacion,
        'telefonos'    => $telefonos,
        'email'        => $email,
        'logo'         => $logo,
    ];
}

final class CotizacionPdf extends FPDF
{
    /** Colores corporativos (los del panel) */
    private const AZUL = [43, 53, 142];
    private const VERDE = [14, 119, 52];
    private const GRIS = [100, 116, 139];
    private const TEXTO = [30, 41, 59];
    private const FONDO = [241, 245, 249];

    /** Anchos de la tabla de conceptos (suman el ancho útil: 215,9 − 2 × 15 mm) */
    private const COLUMNAS = [10, 96, 18, 30.95, 30.95];

    public string $pie = '';

    /**
     * Los logos subidos son WebP con transparencia. FPDF los convierte a JPEG y el fondo transparente sale
     * negro; aquí se aplanan sobre blanco (el fondo del PDF) y se pasan como PNG sin canal alfa
     * (así tampoco hace falta zlib para el alfa).
     */
    protected function _parsewebp($file)
    {
        if (!function_exists('imagecreatefromwebp') || !function_exists('imagepng')) {
            $this->Error('GD has no WebP support');
        }
        $origen = @imagecreatefromwebp($file);
        if (!$origen) {
            $this->Error('Missing or incorrect WebP file: ' . $file);
        }
        $ancho = imagesx($origen);
        $alto = imagesy($origen);
        $plano = imagecreatetruecolor($ancho, $alto);
        imagefill($plano, 0, 0, imagecolorallocate($plano, 255, 255, 255));
        imagealphablending($plano, true);
        imagecopy($plano, $origen, 0, 0, 0, 0, $ancho, $alto);

        ob_start();
        imagepng($plano);
        $datos = (string) ob_get_clean();
        $flujo = fopen('php://temp', 'rb+');
        if ($flujo === false) {
            $this->Error('Unable to create memory stream');
        }
        fwrite($flujo, $datos);
        rewind($flujo);
        $info = $this->_parsepngstream($flujo, $file);
        fclose($flujo);
        return $info;
    }

    public function Footer(): void
    {
        $this->SetY(-14);
        $this->SetDrawColor(...self::FONDO);
        $this->Line($this->lMargin, $this->GetY(), $this->GetPageWidth() - $this->rMargin, $this->GetY());
        $this->SetFont('Helvetica', '', 7.5);
        $this->SetTextColor(...self::GRIS);
        $this->Cell(0, 6, $this->pie, 0, 0, 'L');
        $this->Cell(0, 6, pdf_txt('Página ' . $this->PageNo() . ' de {nb}'), 0, 0, 'R');
    }

    /**
     * @param array<string, mixed> $cot     contrato Cotizacion (cotizacion_desde_fila)
     * @param array<string, mixed> $cliente nombre, empresa, email, telefono
     * @param array<string, string> $empresa cotizacion_pdf_empresa()
     */
    public function construir(array $cot, array $cliente, array $empresa): void
    {
        // La vigencia cuenta desde el envío. Un borrador sale con la fecha de hoy (se asume que se envía hoy);
        // una cotización sin fecha de envío por datos antiguos usa su fecha de creación.
        $base = $cot['fecha_envio'] ?? ($cot['estado'] === 'borrador' ? leads_hoy() : substr((string) $cot['fecha_creacion'], 0, 10));
        $emision = new DateTimeImmutable((string) $base);
        $hasta = $emision->modify('+' . (int) $cot['vigencia_dias'] . ' days');

        $pieEmpresa = $empresa['razon_social'] . ($empresa['nit'] !== '' ? ' · NIT ' . $empresa['nit'] : '');
        $this->pie = pdf_txt($pieEmpresa . ' · Cotización ' . $cot['codigo']);

        $this->SetTitle('Cotización ' . $cot['codigo'], true);
        $this->SetAuthor($empresa['razon_social'], true);
        $this->SetCreator('G-Calls', true);
        $this->SetMargins(15, 14, 15);
        $this->SetAutoPageBreak(true, 20);
        $this->AliasNbPages();
        $this->AddPage();

        $this->encabezado($cot, $empresa, $emision, $hasta);
        $this->cliente($cliente, $cot);
        $this->tabla($cot['items']);
        $this->totales($cot);
        $this->condiciones((string) $cot['condiciones']);
    }

    /** Logo, datos de la empresa y bloque «COTIZACIÓN» con código y fechas */
    private function encabezado(array $cot, array $empresa, DateTimeImmutable $emision, DateTimeImmutable $hasta): void
    {
        $y = $this->GetY();
        $anchoLogo = $this->logo($empresa['logo'], $this->lMargin, $y, 38, 24);
        $x = $this->lMargin + ($anchoLogo > 0 ? $anchoLogo + 5 : 0);
        $anchoDatos = 120 - ($x - $this->lMargin);

        $this->SetXY($x, $y);
        $this->SetFont('Helvetica', 'B', 13);
        $this->SetTextColor(...self::AZUL);
        $this->MultiCell($anchoDatos, 6, pdf_txt($empresa['razon_social']), 0, 'L');
        $this->SetFont('Helvetica', '', 8.5);
        $this->SetTextColor(...self::TEXTO);
        foreach ([
            $empresa['nit'] !== '' ? 'NIT ' . $empresa['nit'] : '',
            $empresa['direccion'],
            $empresa['telefonos'] !== '' ? 'Tel. ' . $empresa['telefonos'] : '',
            $empresa['email'],
        ] as $linea) {
            if ($linea !== '') {
                $this->SetX($x);
                $this->MultiCell($anchoDatos, 4.3, pdf_txt($linea), 0, 'L');
            }
        }
        $finDatos = $this->GetY();

        // Bloque derecho
        $xd = $this->GetPageWidth() - $this->rMargin - 62;
        $this->SetXY($xd, $y);
        $this->SetFont('Helvetica', 'B', 17);
        $this->SetTextColor(...self::AZUL);
        $this->Cell(62, 8, pdf_txt('COTIZACIÓN'), 0, 2, 'R');
        $this->SetFont('Helvetica', 'B', 10.5);
        $this->SetTextColor(...self::VERDE);
        $this->Cell(62, 6, pdf_txt((string) $cot['codigo']), 0, 2, 'R');
        $this->SetFont('Helvetica', '', 8.5);
        $this->SetTextColor(...self::TEXTO);
        $this->Cell(62, 4.6, pdf_txt('Fecha: ' . pdf_fecha($emision)), 0, 2, 'R');
        $this->Cell(62, 4.6, pdf_txt('Válida hasta: ' . pdf_fecha($hasta)), 0, 2, 'R');
        $this->Cell(62, 4.6, pdf_txt('Vigencia: ' . (int) $cot['vigencia_dias'] . ' días'), 0, 2, 'R');

        $fin = max($finDatos, $this->GetY(), $y + 24) + 4;
        $this->SetDrawColor(...self::VERDE);
        $this->SetLineWidth(0.6);
        $this->Line($this->lMargin, $fin, $this->GetPageWidth() - $this->rMargin, $fin);
        $this->SetLineWidth(0.2);
        $this->SetY($fin + 5);
    }

    /** Dibuja el logo dentro de una caja máxima; devuelve el ancho usado (0 si no se pudo) */
    private function logo(string $ruta, float $x, float $y, float $maxAncho, float $maxAlto): float
    {
        foreach (array_unique([$ruta, COTIZACION_PDF_LOGO]) as $archivo) {
            $info = @getimagesize($archivo);
            if (!is_array($info) || $info[0] < 1 || $info[1] < 1) {
                continue;
            }
            $escala = min($maxAncho / $info[0], $maxAlto / $info[1]);
            $ancho = $info[0] * $escala;
            try {
                $this->Image($archivo, $x, $y, $ancho, $info[1] * $escala);
                return $ancho;
            } catch (Exception $e) {
                error_log('[G-Calls PDF] Logo no utilizable (' . basename($archivo) . '): ' . $e->getMessage());
            }
        }
        return 0;
    }

    private function cliente(array $cliente, array $cot): void
    {
        $this->SetFont('Helvetica', 'B', 7.5);
        $this->SetTextColor(...self::GRIS);
        $this->Cell(0, 4.5, pdf_txt('PREPARADA PARA'), 0, 1);
        $this->SetFont('Helvetica', 'B', 11);
        $this->SetTextColor(...self::TEXTO);
        $this->MultiCell(120, 5.5, pdf_txt((string) $cliente['nombre']), 0, 'L');
        $this->SetFont('Helvetica', '', 9);
        foreach (['empresa', 'email', 'telefono'] as $campo) {
            $valor = trim((string) ($cliente[$campo] ?? ''));
            if ($valor !== '') {
                $this->MultiCell(120, 4.6, pdf_txt($valor), 0, 'L');
            }
        }
        if (!empty($cot['autor'])) {
            $this->Ln(1);
            $this->SetFont('Helvetica', '', 8);
            $this->SetTextColor(...self::GRIS);
            $this->MultiCell(120, 4.3, pdf_txt('Elaborada por: ' . $cot['autor']), 0, 'L');
        }
        $this->Ln(5);
    }

    private function cabeceraTabla(): void
    {
        $this->SetFont('Helvetica', 'B', 8.5);
        $this->SetFillColor(...self::AZUL);
        $this->SetTextColor(255, 255, 255);
        $titulos = ['N.º', 'Descripción', 'Cant.', 'Valor unitario', 'Subtotal'];
        $alineacion = ['C', 'L', 'R', 'R', 'R'];
        foreach ($titulos as $i => $titulo) {
            $this->Cell(self::COLUMNAS[$i], 7.5, pdf_txt($titulo), 0, 0, $alineacion[$i], true);
        }
        $this->Ln();
    }

    /** @param list<array{descripcion: string, cantidad: float, valor_unitario: float, subtotal: float}> $items */
    private function tabla(array $items): void
    {
        $this->cabeceraTabla();
        $this->SetFont('Helvetica', '', 9);
        $alto = 5;
        foreach ($items as $n => $item) {
            $descripcion = pdf_txt($item['descripcion']);
            $h = max(1, $this->lineas(self::COLUMNAS[1] - 2, $descripcion)) * $alto + 2.4;

            if ($this->GetY() + $h > $this->PageBreakTrigger) {
                $this->AddPage();
                $this->cabeceraTabla();
                $this->SetFont('Helvetica', '', 9);
            }

            $x = $this->lMargin;
            $y = $this->GetY();
            $relleno = $n % 2 === 1;
            $this->SetFillColor(...self::FONDO);
            if ($relleno) {
                $this->Rect($x, $y, array_sum(self::COLUMNAS), $h, 'F');
            }
            $this->SetTextColor(...self::TEXTO);

            $this->SetXY($x, $y + 1.2);
            $this->Cell(self::COLUMNAS[0], $alto, (string) ($n + 1), 0, 0, 'C');
            $this->SetXY($x + self::COLUMNAS[0] + 1, $y + 1.2);
            $this->MultiCell(self::COLUMNAS[1] - 2, $alto, $descripcion, 0, 'L');
            $xc = $x + self::COLUMNAS[0] + self::COLUMNAS[1];
            $this->SetXY($xc, $y + 1.2);
            $this->Cell(self::COLUMNAS[2], $alto, pdf_txt(pdf_numero((float) $item['cantidad'])), 0, 0, 'R');
            $this->Cell(self::COLUMNAS[3], $alto, pdf_txt(pdf_pesos((float) $item['valor_unitario'])), 0, 0, 'R');
            $this->Cell(self::COLUMNAS[4], $alto, pdf_txt(pdf_pesos((float) $item['subtotal'])), 0, 0, 'R');

            $this->SetDrawColor(226, 232, 240);
            $this->Line($x, $y + $h, $x + array_sum(self::COLUMNAS), $y + $h);
            $this->SetXY($x, $y + $h);
        }
        $this->Ln(4);
    }

    /** Número de líneas que ocupa un texto en un MultiCell de ancho $w (texto ya en Windows-1252) */
    private function lineas(float $w, string $texto): int
    {
        $maximo = ($w - 2 * $this->cMargin) * 1000 / $this->FontSize;
        $anchos = $this->CurrentFont['cw'];
        $texto = rtrim(str_replace("\r", '', $texto), "\n");
        $total = strlen($texto);
        $sep = -1;
        $i = 0;
        $j = 0;
        $l = 0;
        $lineas = 1;
        while ($i < $total) {
            $c = $texto[$i];
            if ($c === "\n") {
                $i++;
                $sep = -1;
                $j = $i;
                $l = 0;
                $lineas++;
                continue;
            }
            if ($c === ' ') {
                $sep = $i;
            }
            $l += $anchos[$c] ?? 500;
            if ($l > $maximo) {
                if ($sep === -1) {
                    if ($i === $j) {
                        $i++;
                    }
                } else {
                    $i = $sep + 1;
                }
                $sep = -1;
                $j = $i;
                $l = 0;
                $lineas++;
            } else {
                $i++;
            }
        }
        return $lineas;
    }

    private function totales(array $cot): void
    {
        $filas = [['Subtotal', pdf_pesos((float) $cot['subtotal'])]];
        if ((float) $cot['descuento_porcentaje'] > 0) {
            $filas[] = ['Descuento (' . pdf_numero((float) $cot['descuento_porcentaje']) . ' %)', '-' . pdf_pesos((float) $cot['descuento'])];
        }
        $filas[] = ['IVA (' . pdf_numero((float) $cot['iva_porcentaje']) . ' %)', pdf_pesos((float) $cot['iva'])];

        $alto = 6 * count($filas) + 9;
        if ($this->GetY() + $alto > $this->PageBreakTrigger) {
            $this->AddPage();
        }

        $x = $this->GetPageWidth() - $this->rMargin - 80;
        $this->SetFont('Helvetica', '', 9);
        $this->SetTextColor(...self::TEXTO);
        foreach ($filas as [$etiqueta, $valor]) {
            $this->SetX($x);
            $this->Cell(45, 6, pdf_txt($etiqueta), 0, 0, 'L');
            $this->Cell(35, 6, pdf_txt($valor), 0, 1, 'R');
        }
        $this->SetX($x);
        $this->SetFont('Helvetica', 'B', 11);
        $this->SetFillColor(...self::AZUL);
        $this->SetTextColor(255, 255, 255);
        $this->Cell(45, 9, pdf_txt('  TOTAL'), 0, 0, 'L', true);
        $this->Cell(35, 9, pdf_txt(pdf_pesos((float) $cot['total']) . ' '), 0, 1, 'R', true);
        $this->Ln(8);
    }

    private function condiciones(string $texto): void
    {
        $texto = trim($texto);
        if ($texto === '') {
            return;
        }
        if ($this->GetY() + 20 > $this->PageBreakTrigger) {
            $this->AddPage();
        }
        $this->SetFont('Helvetica', 'B', 10);
        $this->SetTextColor(...self::AZUL);
        $this->Cell(0, 6, pdf_txt('Condiciones comerciales'), 0, 1);
        $this->SetFont('Helvetica', '', 9);
        $this->SetTextColor(...self::TEXTO);
        $this->MultiCell(0, 4.8, pdf_txt($texto), 0, 'L');
    }
}

/**
 * Genera el PDF y lo devuelve como cadena binaria.
 *
 * @param array<string, mixed>  $cot
 * @param array<string, mixed>  $cliente
 * @param array<string, string> $empresa
 */
function cotizacion_pdf(array $cot, array $cliente, array $empresa): string
{
    $pdf = new CotizacionPdf('P', 'mm', 'Letter');
    $pdf->construir($cot, $cliente, $empresa);
    return $pdf->Output('S');
}
