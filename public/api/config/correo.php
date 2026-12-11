<?php
/**
 * G-Calls S.A.S. — Notificación por correo de nuevos leads
 *
 * Envía un correo de aviso a la bandeja comercial cuando llega un lead
 * desde el formulario público. Usa PHPMailer vendorizado manualmente en
 * public/api/lib/phpmailer/ (sin Composer; ver su LEEME.md).
 *
 * Regla no negociable (CLAUDE.md): si el envío falla, el lead ya persistido
 * en base de datos NO se pierde ni se reporta como error al visitante.
 * Por eso enviar_notificacion_lead() nunca lanza: atrapa cualquier
 * excepción y la registra con error_log(), devolviendo bool.
 *
 * PHP 8.1+
 */

declare(strict_types=1);

require_once __DIR__ . '/../lib/phpmailer/Exception.php';
require_once __DIR__ . '/../lib/phpmailer/SMTP.php';
require_once __DIR__ . '/../lib/phpmailer/PHPMailer.php';

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\Exception as PHPMailerException;

/** Correo de destino si la sección "global" del CMS nunca se ha guardado o no tiene email. */
const CORREO_LEADS_DESTINO_RESPALDO = 'contacto@gcallssas.com';

/**
 * Arma y envía el correo de notificación de un nuevo lead.
 *
 * No lanza excepciones: cualquier fallo (SMTP mal configurado, credenciales
 * invalidas, timeout de red, etc.) se registra con error_log() y la función
 * devuelve false. El llamador no debe tratar el resultado como condición de
 * error hacia el visitante.
 *
 * @param array{
 *   id: int, nombre: string, email: string, empresa: ?string,
 *   telefono: ?string, servicio_titulo: ?string, mensaje: ?string
 * } $lead
 * @param PDO $pdo  Conexión activa, para leer el correo de destino desde el CMS.
 */
function enviar_notificacion_lead(array $lead, PDO $pdo): bool
{
    if (!smtp_configurado()) {
        error_log('[G-Calls Correo] SMTP no configurado (.env incompleto); se omite el envío.');
        return false;
    }

    try {
        $destino = correo_destino_leads($pdo);

        $mail = new PHPMailer(exceptions: true);

        $mail->isSMTP();
        $mail->Host       = (string) ($_ENV['SMTP_HOST'] ?? '');
        $mail->Port       = (int) ($_ENV['SMTP_PORT'] ?? 465);
        $mail->SMTPAuth   = true;
        $mail->Username   = (string) ($_ENV['SMTP_USER'] ?? '');
        $mail->Password   = (string) ($_ENV['SMTP_PASS'] ?? '');
        $mail->SMTPSecure = $mail->Port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
        $mail->CharSet    = PHPMailer::CHARSET_UTF8;

        $mail->setFrom($mail->Username, 'G-Calls S.A.S. — Sitio web');
        $mail->addAddress($destino);
        $mail->addReplyTo($lead['email'], $lead['nombre']);

        $mail->Subject = sprintf('Nuevo contacto desde el sitio web — %s', $lead['nombre']);
        $mail->Body    = correo_cuerpo_lead($lead);
        $mail->isHTML(false);

        $mail->send();

        return true;
    } catch (PHPMailerException|Throwable $e) {
        error_log('[G-Calls Correo] No se pudo enviar la notificacion del lead ID ' . $lead['id'] . ': ' . $e->getMessage());
        return false;
    }
}

/**
 * Determina si hay suficiente configuración SMTP para intentar un envío.
 */
function smtp_configurado(): bool
{
    foreach (['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'] as $clave) {
        if (!isset($_ENV[$clave]) || trim((string) $_ENV[$clave]) === '') {
            return false;
        }
    }

    return true;
}

/**
 * Correo de destino de las notificaciones de leads: el de la sección
 * "global" del CMS si está guardado, o el de respaldo del sitio.
 */
function correo_destino_leads(PDO $pdo): string
{
    $global = obtener_contenido($pdo, 'global')['datos'];
    $email  = is_string($global['email'] ?? null) ? trim($global['email']) : '';

    return $email !== '' ? $email : CORREO_LEADS_DESTINO_RESPALDO;
}

/**
 * Cuerpo en texto plano del correo de notificación.
 */
function correo_cuerpo_lead(array $lead): string
{
    $lineas = [
        'Nuevo contacto recibido desde el sitio web de G-Calls S.A.S.',
        '',
        'Nombre: ' . $lead['nombre'],
        'Email: ' . $lead['email'],
    ];

    if (!empty($lead['empresa'])) {
        $lineas[] = 'Empresa: ' . $lead['empresa'];
    }
    if (!empty($lead['telefono'])) {
        $lineas[] = 'Teléfono: ' . $lead['telefono'];
    }
    if (!empty($lead['servicio_titulo'])) {
        $lineas[] = 'Servicio de interés: ' . $lead['servicio_titulo'];
    }

    $lineas[] = '';

    if (!empty($lead['mensaje'])) {
        $lineas[] = 'Mensaje:';
        $lineas[] = $lead['mensaje'];
        $lineas[] = '';
    }

    $lineas[] = '— Este correo se generó automáticamente. Para ver el contacto completo, ingresa al panel administrativo.';

    return implode("\n", $lineas);
}
