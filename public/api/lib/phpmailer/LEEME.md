# PHPMailer — vendorizado manualmente (sin Composer)

Copia exacta de 3 archivos fuente de PHPMailer, incluidos directamente con
`require_once` (sin autoload de Composer), igual que se hizo con FPDF en
`public/api/lib/fpdf/`.

## Origen

- Repositorio: https://github.com/PHPMailer/PHPMailer
- Versión: **v6.9.3**
- Commit: `2f5c94fe7493efc213f643c23b1b1c249d40f47e`
- Licencia: LGPL 2.1 (ver `LICENSE` en esta carpeta)

## Archivos incluidos

| Archivo | SHA-256 |
|---|---|
| `PHPMailer.php` | `cbdd444f5514cfd0636fce6df9b69630076a0ace4667ccd4da8dfd665634d9d8` |
| `SMTP.php` | `0c55c416e779bcfced26893ede9a391f527eacef5b61d0cf751d19713d171eb7` |
| `Exception.php` | `22ab858ae438d98f58f41f38ad2191d1b0d59570aebea0463a7948cfae1021b7` |

Del repositorio original solo se tomaron estos 3 archivos de `src/`. No se
incluyeron `DSNConfigurator.php`, `OAuth.php`, `OAuthTokenProvider.php` ni
`POP3.php` porque no se usan (no hay autenticación OAuth2 ni lectura POP3
antes de enviar).

## Namespace

Los 3 archivos declaran `namespace PHPMailer\PHPMailer;`. Como no hay
autoload de Composer, se cargan con `require_once` en este orden exacto
(uno depende del anterior):

```php
require_once __DIR__ . '/lib/phpmailer/Exception.php';
require_once __DIR__ . '/lib/phpmailer/SMTP.php';
require_once __DIR__ . '/lib/phpmailer/PHPMailer.php';
```

## Regla

**No editar estos 3 archivos.** Cualquier comportamiento específico de
G-Calls (destinatario, asunto, formato del cuerpo) va en
`public/api/config/correo.php`, que usa estas clases desde afuera.

## Actualizar la versión

1. Descargar el tag deseado desde GitHub.
2. Reemplazar los 3 archivos de `src/` listados arriba (mismos nombres).
3. Recalcular los SHA-256 (`sha256sum PHPMailer.php SMTP.php Exception.php`)
   y actualizar este archivo con la nueva versión, commit y hashes.
4. Correr `php -l` sobre los 3 archivos y las pruebas de `config/correo.php`.
