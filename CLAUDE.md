# G-Calls S.A.S. — Portal web corporativo + CMS + CRM

Sitio web corporativo para G-Calls S.A.S. (gestión de cadena de abastecimiento, ambiental,
SST y responsabilidad social), con formulario de contacto que genera leads, panel
administrativo con roles (CMS + CRM) y cotizaciones en PDF.

**Alcance de la entrega actual: G-Calls Core 1.0.** n8n, IA y WhatsApp automatizado quedan
para la etapa Automation 2.0 y no se tocan en este ciclo.

> Las líneas marcadas con `<!-- verificar -->` vienen de documentación, no del código.
> Confírmalas y quita la marca.

## Stack

- **Frontend:** React 18 + TypeScript + Vite 5.4 + Tailwind 3 + shadcn/ui (Radix), react-router-dom 6,
  @tanstack/react-query, react-hook-form + zod, date-fns, lucide-react, sonner, recharts.
  Proyecto originado en Lovable (`lovable-tagger` en dev).
- **Backend:** PHP nativo, sin framework, sin Composer. **Mínimo PHP 8.1** (`json_response(): never`).
  PDO + pdo_mysql con `EMULATE_PREPARES = false`, `declare(strict_types=1)` en todo archivo (salvo código de terceros).
  PDF: **FPDF 1.9** incluido en `public/api/lib/fpdf/` (copia exacta, sin Composer; ver su `LEEME.md`; no editar `fpdf.php`).
  Correo: **PHPMailer 6.9.3** incluido en `public/api/lib/phpmailer/` (3 archivos de `src/`, sin Composer; ver su `LEEME.md`).
- **Base de datos:** MySQL `gcalls_db`, utf8mb4_unicode_ci. DDL completo en `schema.sql`;
  cambios posteriores en `migrations/` (idempotentes, sin DROP).
  Tablas: `usuarios` (H4: `activo` y `sesion_version`), `servicios` (slug, contenido_json, activo),
  `contactos_leads` (+ `responsable_id`, `proxima_accion`, `proxima_accion_fecha` desde H2), `leads_notas`,
  `leads_historial`, `cotizaciones` (H3: `usuario_id` autor, `datos_json` con conceptos y totales, `total`, `fecha_envio`, `fecha_actualizacion`; FK a leads `ON DELETE RESTRICT`), `limites_intentos` (H4: contadores de login y formulario),
  `contenidos` (CMS, una fila por sección).
  En `servicios`: `color_accent` guarda la **clave del tema** (no un HEX), `icono` un nombre de la lista
  permitida y `contenido_json` `{ descripcion, tarjetas: [{ titulo, icono, items[] }] }`.
- **Producción:** Colombia Hosting (cPanel), dominio `gcallssas.com`, plan COLHOST2 activo (renueva en ~10 meses, 23/11).
  **PHP 8.3** desde el 23/11 (cPanel → PHP Selector; antes era 7.0 y toda la API respondía 500). Extensiones
  activas verificadas: `gd`, `fileinfo`, `exif`, `mbstring`, `pdo`, `nd_pdo_mysql`, `mysqlnd` (no marcar
  también `pdo_mysql`: choca con `nd_pdo_mysql`).
  `.env` se lee desde `dirname(public/api/config, 3)`: en el hosting queda **fuera** de `public_html`.
  Imágenes subidas: `storage/medios/` en esa misma raíz (o `MEDIOS_DIR` del `.env`), también fuera de
  `public_html`: el FTP no las borra y nada subido se ejecuta. Requiere las extensiones **gd** y **fileinfo**.
  Los respaldos de producción deben incluir esa carpeta además de la BD.

## ⚠️ Despliegue automático

`.github/workflows/deploy.yml` hace build y sube `dist/` por FTP a `public_html/` **en cada push a `main`**.
Vite copia `public/` a `dist/`, así que **la API PHP (`public/api`) también se publica**.
`public/.htaccess` (H4 PR C) también viaja así: rutas de React → `index.html` (recargar o entrar directo a `/admin/...`
funciona), `/api/` y `/assets/` nunca se reescriben (lo que no existe da 404 real), archivos ocultos → 403 (salvo
`/.well-known/` para el SSL), sin listado de carpetas, cabeceras `nosniff` y `X-Frame-Options: SAMEORIGIN`. **Fuerza
HTTPS** (H4 PR D): redirección 301 de HTTP a HTTPS para todo el sitio y la API, salvo `/.well-known/` (la validación de AutoSSL no
debe redirigirse); se decide por `%{HTTPS}`, así que **si algún día se pone Cloudflare u otro proxy que termine el TLS hay que revisar
esa regla (riesgo de bucle)**. Sin HSTS a propósito (evaluar cuando el sitio esté estable). Probado con Apache 2.4 + `AllowOverride All` y **verificado en producción el 11/12: el hosting usa LiteSpeed** (las rutas `/admin/login` abren directo y los archivos ocultos dan 403).
El modo mantenimiento sigue activo en producción: el build de Actions no define `VITE_MAINTENANCE_MODE`.
**Push o merge a `main` = despliegue a producción.** Nunca hacerlo sin aprobación explícita.
Las migraciones de `migrations/` **no** se ejecutan solas: se corren a mano en cada base de datos.

Vercel (legado de una etapa anterior) se está retirando: no ejecuta PHP y sirve los `.php` como
descargas. No volver a conectarlo. El backend Node/Express de correo también se retiró.

## Entorno local (Windows + PowerShell)

- Repo: `C:\Proyectos\gcalls-sas\gcalls-web-portal` (respaldos de BD en `C:\Proyectos\gcalls-sas\`, fuera del repo)
- Frontend: `npm run dev` → http://localhost:8080
- API: `php -S localhost:8000 -t public/api` → http://localhost:8000
- Proxy Vite: `/api/*` → `localhost:8000` **quitando el prefijo `/api`**.
- MySQL: servicio Windows `MySQL267`, puerto 3306, base `gcalls_db`.
- PHP local en `C:\php` (8.4): `php.ini` con `extension=gd` y `extension=fileinfo` activas (necesarias para subir imágenes).
- Migraciones: entrar al cliente con `mysql -u root -p --default-character-set=utf8mb4 gcalls_db` y, ya en el
  prompt `mysql>`, ejecutar `source migrations/<archivo>.sql`. `source` es un comando del cliente: con `-e`
  falla con error 1064. No usar `Get-Content |` (PowerShell puede alterar la codificación).
  Antes de migrar: respaldo con `mysqldump ... --result-file=<ruta fuera del repo>` (no usar `>`).
- Mock de leads: `VITE_USE_MOCK_LEADS=true` usa `src/lib/api/admin-contactos.mock.ts`.
- Límites de intentos (H4): en local todo llega desde la misma IP. Si te bloqueas probando el login o el formulario,
  `DELETE FROM limites_intentos;` lo libera (también entre corridas de las suites de pruebas).

## Estructura clave

```
src/
  types/api.ts                 # Fuente única de verdad de contratos (Lead, ApiResponse, Contenido*...)
  lib/contenidos.ts            # CMS: valores de respaldo, useContenidoGlobal(), utilidades de enlaces
  lib/servicios.ts             # Servicios: temas de color, contenido de respaldo, useServicios()
  lib/iconos.ts                # Íconos permitidos (= SERVICIOS_ICONOS en PHP)
  lib/medios.ts                # urlMedio(): URL pública de una imagen subida (vacío = imagen por defecto)
  lib/api/admin-medios.ts      # subirImagen(): reduce en el navegador y sube a /api/admin/medios.php
  lib/api/admin-servicios.ts   # Cliente de /api/admin/servicios.php (y ErrorApi)
  lib/api/admin-contactos.ts   # Cliente del CRM: listarLeads(filtros), obtenerLead(), actualizarLead(), agregarNota(), eliminarLead(), listarUsuarios()
  lib/cotizaciones.ts          # Cotizaciones: réplica del cálculo del servidor (BigInt, centavos), formato COP, estados y filtros, estadoVisible(), condiciones de ejemplo
  lib/api/admin-cotizaciones.ts # Cliente de /api/admin/cotizaciones.php: listarCotizaciones(), obtenerCotizacion(), crearCotizacion(), guardarCotizacion(), cambiarEstadoCotizacion(), duplicarCotizacion(), urlPdfCotizacion()
  lib/usuarios.ts              # Roles (etiquetas y descripción), reglas de contraseña (= usuarios_error_clave() en PHP), generarClave()
  lib/api/admin-usuarios.ts    # Cliente de la gestión de usuarios y de cambiarMiClave()
  lib/leads.ts                 # Estados del lead (= LEADS_ESTADOS en PHP), etiquetas, colores, fechas, situacionAccion(), describirCambio()
  lib/api/*.mock.ts            # Mocks DEV (import dinámico)
  contexts/AuthContext.tsx     # Sesión real contra /api/auth/*; usuario y csrfToken en memoria
  components/admin/            # AdminLayout, AdminSidebar, AdminNavbar, AdminNavLinks (menú único: escritorio y móvil), ProtectedRoute, ContenidosTabs, SelectorIcono, CampoImagen,
                               # PiezasEditor + useEditorContenido (base de los editores nuevos de secciones del CMS), CampoClave (contraseña con botón para verla)
  components/Mantenimiento.tsx # Pantalla de mantenimiento
  pages/                       # Páginas públicas
  pages/ServicioDetalle.tsx    # Plantilla única de /servicios/:slug (inactivo o inexistente → 404)
  pages/admin/                 # Login, Dashboard, Contactos (leads), ContactoDetalle (ficha), Cotizaciones (listado), CotizacionEditar (nueva, edición, estados), Contenidos, ContenidoInicio, ContenidoEquipo, ContenidoQuienesSomos, ContenidoDecalogo, ContenidoMercados, ContenidoQueGestionamos, ContenidoIdentidad, Servicios, ServicioEditar, Usuarios (solo admin), MiCuenta
public/.htaccess               # Reglas del servidor web: fallback SPA, ocultos → 403, sin listado, cabeceras (H4 PR C)
public/api/
  config/env.php               # Carga .env
  config/db.php                # get_db_connection() singleton
  config/helpers.php           # json_response(), get_json_input() — mantener pequeño
  config/auth.php              # start_secure_session, check_auth, require_auth, validate_csrf_token, destroy_session
  config/cors.php              # Lista blanca de orígenes + X-CSRF-Token
  config/contenidos.php        # CMS: esquema de secciones (global con razón social y NIT, inicio, identidad, equipo, quienes_somos, decalogo, mercados, que_gestionamos), validar_contenido()
  config/servicios.php         # Íconos y temas permitidos, validar_servicio_patch(), servicio_desde_fila()
  config/leads.php             # CRM: estados (y abiertos), filtros, lead_desde_fila(), nota_desde_fila(), historial_desde_fila(), validaciones, leads_hoy()
  config/cotizaciones.php      # Cotizaciones: validación, cálculo en centavos, código COT-AAAA-NNNNN, transiciones, vigencia/vencida, historial, filtros y conteos del listado
  config/usuarios.php          # Usuarios: roles, validación de datos y de contraseña, usuario_desde_fila()
  config/limites.php           # Límite de intentos: LIMITES_REGLAS, limites_ip_cliente(), limites_segundos_bloqueo(), limites_registrar(), limites_limpiar(), limites_responder_429()
  config/cotizaciones-pdf.php  # PDF con FPDF: clase CotizacionPdf, cotizacion_pdf_empresa() (CMS global + logo de identidad), formato de pesos y fechas
  lib/fpdf/                    # FPDF 1.9 de terceros (fpdf.php, fuentes Helvetica, licencia) + logo-gcalls.jpg (logo por defecto del PDF)
  config/correo.php            # Notificacion de leads por correo: enviar_notificacion_lead() con PHPMailer (best-effort, nunca lanza)
  lib/phpmailer/                # PHPMailer 6.9.3 de terceros (PHPMailer.php, SMTP.php, Exception.php, licencia)
  config/medios.php            # Usos de imagen, validación, regeneración con GD, medio_ruta(), medio_enviar()
  auth/{login,logout,me}.php
  auth/clave.php               # POST {actual, nueva}: cada usuario cambia su propia contraseña (CSRF, cualquier rol)
  contactos.php                # POST público del formulario: guarda el lead y notifica por correo (best-effort)
  contenidos.php               # GET público ?seccion=
  servicios.php                # GET público: servicios activos
  medio.php                    # GET público ?f=<nombre>: entrega una imagen subida (caché 1 año)
  marca.php                    # GET ?tipo=favicon|compartir: imagen de Identidad o la de public/ (index.html)
  admin/contactos.php          # GET listado o ?id= ficha con notas e historial (admin, editor, viewer) / PATCH ?id= estado, responsable, próxima acción con CSRF (admin, editor) / DELETE ?id= con CSRF (solo admin; 409 con cotizaciones)
  admin/cotizaciones.php       # GET listado (?estado, ?q, ?pagina) o ?id= (admin, editor, viewer) / POST ?lead= crea borrador o ?duplicar= copia / PUT ?id= edita solo borradores / PATCH ?id= cambia estado; mutaciones con CSRF (admin, editor)
  admin/cotizaciones-pdf.php   # GET ?id= PDF inline (o ?descargar=1 como adjunto) para admin, editor y viewer; errores en JSON
  admin/contactos-notas.php    # POST ?lead= nota con CSRF (admin, editor); autor = usuario de la sesión
  admin/usuarios.php           # GET id, nombre, rol y activo (para elegir responsable; sin correo) / GET ?gestion=1 con correo, POST crear, PATCH ?id= (solo admin, CSRF); nunca el hash; sin DELETE
  admin/contenidos.php         # GET (admin, editor, viewer) / PUT con CSRF (admin, editor) ?seccion=
  admin/servicios.php          # GET todos / PATCH ?id= parcial con CSRF (activo, titulo, icono, tema, contenido)
  admin/medios.php             # POST multipart (archivo, uso) con CSRF (admin, editor) → nombre de la imagen
migrations/                    # Cambios de esquema posteriores a schema.sql
scripts/create_admin.php       # CLI, contraseña oculta. NO ejecutar sin autorización
scripts/seed_servicios.php     # Idempotente. NO ejecutar sin autorización
schema.sql
```
Mantenimiento: `VITE_MAINTENANCE_MODE` (activo salvo que valga `"false"`; siempre inactivo en DEV).
Solo cubre las rutas públicas: `/admin/*` sigue accesible en producción.

## CMS: cómo se agrega contenido editable

Patrón: **campos controlados + listas editables**. Nada de editor de bloques libre.

1. **Esquema (servidor):** sección y campos en `contenidos_schema()` de `public/api/config/contenidos.php`.
   Tipos: `email`, `telefono`, `whatsapp`, `url` (solo https), `texto` (una línea), `multilinea` (opcional `max_lineas`),
   `icono` (lista permitida), `slug`, `imagen` (nombre de un medio del `uso` indicado; vacío = imagen
   por defecto; si el archivo ya no existe, la API pública lo omite) y `lista` (min/max elementos, cada
   uno con sus propios campos; errores en `<campo>.<i>.<subcampo>`). Vacío = no mostrar. Campos desconocidos → 400.
2. **Tipos:** interfaz en `src/types/api.ts` y la sección en `ContenidoSeccion`.
3. **Respaldo:** valores por defecto en `src/lib/contenidos.ts`. El sitio **nunca** queda en blanco:
   si la API falla o la sección no se ha guardado, se muestra el respaldo.
4. **Sitio:** el componente lee con un hook de `src/lib/contenidos.ts` (react-query, clave `["contenido", seccion]`).
5. **Panel:** formulario con react-hook-form + zod que refleja las reglas del servidor (el servidor decide);
   al guardar, invalidar la clave de react-query. Roles: viewer solo lectura. Nueva sección → pestaña en `ContenidosTabs`.

**Inicio:** las tarjetas de especialidades enlazan a un servicio por slug; si ese servicio está oculto (o no existe),
la tarjeta no se muestra. Con la API caída se muestran todas las del respaldo.

**Nuestro Equipo:** sección `equipo`. Personas de 0 a 12 **sin respaldo** (las 4 de ejemplo eran falsas y se
eliminaron con sus fotos): sin personas, la cuadrícula se oculta y la página queda con encabezado, valores (1 a 6)
y llamada final. Foto con uso `retrato` (800 × 800, recortada, en círculo); sin foto, iniciales. LinkedIn y correo
solo se muestran si se cargan. "Restaurar textos originales" conserva las personas.

**Quiénes Somos** (sección `quienes_somos`) **y Decálogo** (`decalogo`): misión, visión y "cómo generamos valor" son
textos; los pasos del método (1 a 8) y los principios (1 a 12) son listas que el sitio **numera solo** (el título no
lleva número). Texto vacío = esa tarjeta o bloque no se muestra. En Decálogo el botón "Ver todos" solo aparece con más
de 4 principios. Estos dos editores usan `useEditorContenido` y `PiezasEditor` (los de Inicio, Equipo y Contacto
siguen con su propio código).

**Nuestros Mercados** (`mercados`) **y ¿Qué Gestionamos?** (`que_gestionamos`): sectores (1 a 12, con ícono), áreas de
servicio (1 a 8, con ícono y "servicios incluidos" uno por línea, máx. 8) y recuadros de experiencia (0 a 4) / pasos de
metodología (0 a 6, solo título; el sitio los numera). Listas con mínimo 0: **vacía guardada = no se muestra** (el
respaldo solo aplica si la sección nunca se guardó; `combinarConRespaldo` respeta un arreglo vacío guardado). Sin
encabezado ni elementos, el bloque completo (Experiencia / Metodología) se oculta. Grilla de pasos con clases completas
(`COLUMNAS_PASOS`, 4 por defecto = diseño original). Ambos editores usan `useEditorContenido` y `PiezasEditor`.
Se añadieron 6 íconos (Droplets, Pickaxe, Plane, Shield, Waves, Zap; 41 en total, idénticos en PHP y TS).

**CRM de leads (H2):** listado en `/admin/contactos` con búsqueda (nombre, empresa, correo, teléfono; `%` y `_` literales),
filtros de estado, responsable (`sin` = sin asignar) y próxima acción (`vencida`, `hoy`, `pendiente`), paginación de 25;
los filtros viven en la URL y la ficha `/admin/contactos/:id` vuelve al listado con ellos. En la ficha: estado,
responsable (**solo admin o editor**; el viewer no puede ser responsable), próxima acción (texto y fecha **juntos**: con
texto exige fecha y viceversa; ambos vacíos la borran) y notas (1 a 2000 caracteres, varias líneas, autor = sesión; no se
editan ni borran). Viewer solo consulta. **Cada cambio de estado, responsable o próxima acción se registra en
`leads_historial`** (autor, antes y después en texto legible) dentro de una transacción; guardar lo mismo no crea fila.
Avisos de vencida/para hoy **solo para leads abiertos** (nuevo, en seguimiento, cotizado; `LEADS_ESTADOS_ABIERTOS` =
`ESTADOS_ABIERTOS`): aviso en el listado, insignia en la fila y en la ficha, conteo en el Dashboard. "Hoy" = fecha de
Bogotá que entrega la API (`hoy`), no la del navegador ni la del servidor MySQL. **Historial visible:** la ficha lista, del más reciente al más antiguo,
quién cambió qué (`describirCambio()`: «Ana cambió el estado de Nuevo a En seguimiento»); se recarga tras cada cambio.
**Borrado (solo admin):** botón «Eliminar contacto» en la ficha con confirmación; `DELETE ?id=` exige rol admin y CSRF
(el servidor decide, ocultar el botón no basta). Borra el lead con sus notas e historial (`ON DELETE CASCADE`); si tiene
cotizaciones la FK `RESTRICT` lo impide y la API responde 409 sin borrar nada. Es definitivo (sin papelera): para
descartar un contacto sin destruirlo existe el estado Spam. Como el historial se va con el lead, cada borrado deja una
línea en `error_log` (id, nombre y usuario). Los registros QA 7, 8 y 9 no se borran.

**Cotizaciones (H3, PR A):** desde la ficha del lead («Nueva cotización») o `/admin/cotizaciones/:id`. Conceptos 1 a 30
(descripción de una línea ≤ 200, cantidad > 0 ≤ 9.999,99, valor ≥ 0 ≤ 999.999.999,99, máx. 2 decimales; los números deben
ser números JSON, no texto), descuento % (0 por defecto), IVA % (19 por defecto), vigencia 1 a 365 días (30) y condiciones
≤ 2000. **El servidor calcula todo** en enteros (centavos; porcentajes en puntos base; redondeo mitad hacia arriba); el
panel solo muestra una vista previa (`lib/cotizaciones.ts`) y el cliente no puede enviar totales, estado ni código
(campo no permitido → 400). Código `COT-AAAA-NNNNN` (año de Bogotá) con `MAX` + reintento ante el duplicado 1062
(`uq_cotizaciones_codigo`), sin tabla de secuencia. Se crea siempre en `borrador` y **solo un borrador se edita** (PUT
en otro estado → 409). Viewer solo consulta. Los valores por defecto (IVA 19 %, 30 días, texto de condiciones: 50 %
anticipo / 50 % contra entrega) son **ejemplos de la industria** hasta tener los datos reales del cliente. No hay borrado de
cotizaciones.

**Estados de cotización (H3, PR C):** borrador → enviada → aceptada | rechazada (`PATCH ?id=` `{estado}`, admin o editor,
con confirmación en el panel; otra transición → 409; aceptada y rechazada son definitivas). Al enviarla se guarda
`fecha_envio` (día de Bogotá) y **la vigencia cuenta desde el envío** (decisión 10/12): `valida_hasta` = envío +
vigencia_dias. **«Vencida» se calcula, no se guarda** (enviada cuyo `valida_hasta` < hoy de Bogotá; el último día aún
es vigente) y se puede aceptar o rechazar igual. Una enviada no se edita: «Duplicar como borrador» (`POST ?duplicar=`)
crea una copia con otro código y autor = sesión. Creación, copia y cada cambio de estado quedan en `leads_historial`
(campos `cotizacion_nueva` y `cotizacion`, valores «COT-AAAA-NNNNN: Estado») y se ven en la ficha. La inserción va sin
transacción a propósito: el reintento por código repetido necesita ver los códigos recién confirmados. Listado general
`/admin/cotizaciones` (menú activo) con búsqueda (código, contacto, empresa), filtros Borradores / Enviadas vigentes /
Vencidas / Aceptadas / Rechazadas con conteos, paginación de 25 y filtros en la URL; tarjeta en el Dashboard. El PDF de
una enviada usa la fecha de envío; el de un borrador, la de hoy (se asume que se envía ese día).

**PDF de cotizaciones (H3, PR B):** `GET /api/admin/cotizaciones-pdf.php?id=` (botones «Ver PDF» y «Descargar PDF» en la
cotización, deshabilitados si hay cambios sin guardar: el PDF refleja lo guardado). Carta, Helvetica, colores del panel.
Encabezado: logo de Identidad (si no hay, `lib/fpdf/logo-gcalls.jpg`; FPDF no lee SVG), razón social (vacía = «G-Calls
S.A.S.»), NIT, dirección + ciudad, teléfonos y correo de la sección `global` (vacío = no se imprime; correo nunca
guardado = `contacto@gcallssas.com`, como el sitio). Luego cliente, tabla de conceptos (la cabecera se repite en cada
página), totales, condiciones y pie con razón social, NIT, código y «Página N de M». Las fuentes de FPDF solo cubren
Windows-1252: tildes, ñ, «» y € bien; emojis u otros alfabetos salen como «?». **Los logos subidos son WebP con
transparencia:** FPDF los pasaría a JPEG con fondo negro, así que `CotizacionPdf::_parsewebp()` los aplana sobre blanco
(no editar `fpdf.php`). NIT en el CMS: tipo `nit` (`^[0-9][0-9.]{4,15}(-[0-9])?$`, ej. 900.123.456-7).

**Correo de notificación de leads (H4, PR A):** al llegar un contacto por `POST /api/contactos.php`, tras guardarlo se
intenta enviar un correo a la sección `global` del CMS (campo `email`; vacío o nunca guardado = `contacto@gcallssas.com`,
igual que el PDF) con los datos del lead (nombre, email, empresa, teléfono, servicio de interés y mensaje), en texto
plano. `config/correo.php` usa **PHPMailer vendorizado manualmente** en `lib/phpmailer/` (3 archivos de `src/`, sin
Composer, igual criterio que FPDF; ver su `LEEME.md`), con las credenciales SMTP del `.env` (`SMTP_HOST`, `SMTP_PORT`,
`SMTP_USER`, `SMTP_PASS`; puerto 465 → SSL implícito, cualquier otro → STARTTLS). **El envío es best-effort a propósito:**
si el SMTP no está configurado o falla (credenciales, red, timeout), `enviar_notificacion_lead()` atrapa el error,
lo registra en `error_log()` y devuelve `false` — el lead ya persistido no se pierde ni se reporta como error al
visitante (regla de Seguridad/no negociable). No hay reintentos ni cola: si falla, el próximo aviso es manual (revisar
`error_log` o el panel).

**Límite de intentos y antispam (H4, PR B):** tabla `limites_intentos` + `config/limites.php`. Ventana fija; al llegar
al máximo la clave queda bloqueada y el endpoint responde **429** con `Retry-After` y «Intenta de nuevo en N minutos»
(mientras está bloqueada no suma intentos). Reglas (`LIMITES_REGLAS`): **login por correo** 5 fallos / 15 min → 15 min;
**login por IP** 20 fallos / 15 min → 15 min; **formulario por IP** 5 envíos válidos / 10 min → 10 min. En el login el
bloqueo se revisa **antes** de verificar la clave y aplica exista o no el correo (no permite averiguar cuentas); el
correo se compara en minúsculas; un login correcto borra el contador del correo, no el de la IP. Las entradas inválidas
(400) no suman. Clave = SHA-256 de tipo + valor (ni IP ni correo en claro; es seudonimización, no anonimato); tiempos
en segundos Unix de PHP (no dependen de la zona de MySQL). El contador sube con **un solo `INSERT … ON DUPLICATE KEY
UPDATE` atómico** (las asignaciones se evalúan de izquierda a derecha en MySQL y MariaDB: `bloqueado_hasta` ve el
`intentos` ya sumado); limpieza ocasional (1 de cada 50) de filas de más de 24 h sin bloqueo vigente. IP = solo
`REMOTE_ADDR` (`X-Forwarded-For` se puede falsificar; **revisar si algún día se pone Cloudflare u otro proxy delante**).
**Antispam del formulario (silencioso):** campo trampa `verificacion_extra` (oculto con `aria-hidden`, `tabIndex=-1`,
fuera de pantalla) y `tiempo_llenado` (segundos desde que se abrió el formulario; < 3 = bot). Si fallan, la API responde
igual que un envío correcto pero no guarda ni envía correo, y deja una línea `[G-Calls Antispam]` en `error_log`. Ambos
campos son opcionales (sin ellos solo aplica el límite por IP); un `tiempo_llenado` que no sea número se ignora. Sin captcha.

**Usuarios del panel (H4, PR E):** `/admin/usuarios` (menú y API solo admin) crea personas con uno de los tres roles existentes, edita nombre,
correo y rol, activa o desactiva y asigna una contraseña nueva; `/admin/mi-cuenta` (todos) cambia la propia pidiendo la actual
(límite `clave_usuario`: 5 fallos / 15 min → 15 min). No hay roles a medida ni recuperación por correo. **No hay borrado:** se
desactiva, para conservar autores. Contraseña: 10 caracteres a 72 bytes (límite de bcrypt), mínimo 4 caracteres distintos.
Nadie cambia su propio rol ni se desactiva (409), y como quien opera es un admin activo siempre queda al menos uno; el PATCH
bloquea las filas de admins (`FOR UPDATE`) para que tampoco falle con dos cambios simultáneos. **`check_auth()` consulta la BD en
cada solicitud:** rol, nombre y correo salen de `usuarios`, no de la sesión, así que un cambio de rol o una desactivación surten efecto de
inmediato. `sesion_version` sube al cambiar la contraseña o desactivar: las sesiones con otra versión mueren (y no reviven al
reactivar); si la BD falla responde 503/500 **sin** destruir la sesión. Cambiar la contraseña de otro borra su bloqueo de login.
Una cuenta desactivada recibe el mismo «Credenciales inválidas». Un desactivado no se puede asignar como responsable, pero los contactos
que ya tenía lo conservan. Cada alta o cambio deja una línea `[G-Calls Usuarios]` en `error_log` (ids, sin datos personales).

**Layout del panel:** `AdminLayout` usa `h-screen` y el `<main relative overflow-y-auto>` es el que hace scroll.
No volver a `min-h-screen`: la barra de guardado `sticky bottom-0` dejaría de quedar fija y el clic en
"Guardar" se pierde cuando aparece un error al salir del campo. Las páginas dentro del `<Outlet />` tampoco usan
`min-h-screen` (el Dashboard lo tenía y dejaba un scroll sobrante). **Menú móvil:** por debajo de `md` la barra lateral
se oculta y el botón de la barra superior abre un `Sheet` (izquierda) con los mismos enlaces (`AdminNavLinks`, una sola
lista para los dos); se cierra al elegir una opción, al cambiar la ruta (incluido «atrás»), con Escape, al tocar fuera
y al pasar a escritorio. Con el menú abierto, Radix marca el resto de la página con `aria-hidden`.

**Servicios:** el diseño no es libre. El panel elige ícono y tema de listas cerradas que deben ser
**idénticas** en `public/api/config/servicios.php` y en `src/lib/iconos.ts` / `src/lib/servicios.ts`.
Los temas usan clases Tailwind escritas completas (no construirlas con interpolación).
Si un servicio no tiene ícono, tema o contenido válidos guardados, se usa su respaldo (contenido original).
Los slugs no se editan desde el panel (son las URLs). Crear servicios nuevos aún no está soportado.
Cada servicio admite una foto de fondo opcional en `contenido_json.imagen`.

**Imágenes:** el panel sube con `CampoImagen` (uso `logo`, `favicon`, `compartir` o `foto`) y el contenido
guarda solo el nombre (`<uso>-<32 hex>.<ext>`; usos: también `retrato` para personas). Sección `identidad`: logo del menú (también en mantenimiento),
logo del pie, favicon e imagen al compartir. Sin imagen subida se conserva el marcado original (el sitio
queda idéntico). Favicon y vista previa al compartir salen de `/api/marca.php` porque esos lectores no ejecutan JS.

## Comandos de verificación

```powershell
npx tsc --noEmit -p tsconfig.app.json   # debe salir con código 0 (sin -p no revisa nada: tsconfig.json tiene files: [])
npm run build             # build a dist/
npx eslint .              # 0 errores (8 advertencias preexistentes de shadcn)
php -l <archivo.php>      # cada PHP creado o modificado
git diff --check; git status
```
Pruebas HTTP con `curl.exe` (no el alias `curl` de PowerShell) contra `http://localhost:8000/...`.

## Convenciones

- **Respuesta API:** `{ success, message, data?, errors? }` vía `json_response()` de `helpers.php`.
- **Errores:** detalle a `error_log()`; al cliente, mensaje genérico. 503 conexión BD, 500 SQL,
  405 método, 404 recurso, 400 validación con `errors` por campo. Capturar `PDOException` **antes** que `RuntimeException`.
- **Datos:** guardar texto íntegro (`trim`, validación). **No** aplicar `htmlspecialchars` antes de
  almacenar: el escape se hace al renderizar (React ya escapa).
- **SQL:** solo prepared statements. Castear enteros (`(int)`), nulos como `null`. Upserts portables
  (MySQL y MariaDB): `ON DUPLICATE KEY UPDATE col = :param_repetido`, sin `VALUES()` ni alias.
- **Migraciones:** `CREATE TABLE IF NOT EXISTS`, sin DROP de tablas, columnas ni datos, `COMMENT` en ASCII (sin tildes).
  Columnas, índices y FK nuevas: revisar `information_schema` con `DATABASE()` y ejecutar con `PREPARE` (MySQL 8 no tiene
  `ADD COLUMN IF NOT EXISTS`). Cambiar una FK exige `DROP FOREIGN KEY` + recrearla, solo si aún tiene la regla vieja.
- **Tipos:** contrato nuevo → `src/types/api.ts`, reflejando exactamente el esquema SQL.
- **UI admin:** páginas dentro del `<Outlet />` de `AdminLayout`; siempre estados loading/empty/error/null;
  ante 401, avisar y llamar `checkSession()` (ProtectedRoute redirige al login).
- **Codificación:** todo archivo en **UTF-8 sin BOM** y LF (`.editorconfig`, `.gitattributes`).
  Un BOM antes de `<?php` rompe `declare(strict_types=1)`.

## Seguridad (no negociable)

- Sesión `GCALLS_SESSID`: HttpOnly, SameSite=Lax, Secure en HTTPS, idle 2 h (`gc_maxlifetime` = 7200),
  **duración máxima 8 h desde el login exigida por el servidor** (`authenticated_at` en la sesión, `GCALLS_ABSOLUTE_TIMEOUT`;
  las sesiones sin esa marca empiezan a contar al primer uso), cookie de 8 h que no se renueva,
  `session_regenerate_id(true)` al iniciar sesión, sesión destruida y cookie expirada al caducar.
- Cuenta y rol se confirman en la BD en cada solicitud (`check_auth()`); la sesión solo guarda el id y la versión.
- Roles `admin`, `editor`, `viewer`. Todo endpoint admin llama `require_auth([...])` antes de tocar la BD.
  Ocultar botones en React **no** es autorización.
- Toda operación mutativa (POST/PUT/PATCH/DELETE admin y logout) exige `X-CSRF-Token` → `validate_csrf_token()`.
- Nunca devolver `password_hash`; mensaje uniforme ante credenciales inválidas; límite de intentos en login y
  en el formulario de contacto (H4 PR B, ver «Límite de intentos y antispam»).
- URLs editables desde el panel: solo `https://` (bloquea `javascript:` y similares).
- Imágenes: solo JPG, PNG y WebP detectados por contenido (**nunca SVG**), límites de peso, píxeles por lado
  y megapíxeles; se regeneran con GD (sin metadatos ni contenido oculto), nombre aleatorio, guardadas fuera
  de `public_html` y entregadas solo por `medio.php` con `nosniff` y CSP `sandbox`.
- Secretos solo en `.env` fuera del repo; usuario MySQL de producción con privilegios mínimos.
- CORS: orígenes `gcallssas.com` (+ www) y Vite local. En producción sitio y API comparten origen.
- Envío de correo (H4 PR A): `enviar_notificacion_lead()` es best-effort — si falla, el lead ya persistido no se pierde
  ni se reporta error al visitante.

## Reglas sobre datos y entorno

- **Preservar los registros QA 7, 8 y 9 de `contactos_leads`.** No borrar ni limpiar datos sin autorización.
- Sin cambios de esquema, migraciones, seeds, creación de usuarios ni despliegues sin autorización expresa.
- Inspecciones de BD en modo solo lectura (`SHOW TABLES`, `SHOW CREATE TABLE`) salvo autorización.

## Flujo de trabajo

1. **Plan primero:** objetivo → plan con archivos a crear/modificar y fuera de alcance → esperar aprobación.
2. **Alcance estricto:** no tocar archivos fuera del plan. Sin dependencias nuevas sin aprobación.
3. **Ramas y PR:** `feat/<hito>-<tema>` o `fix/<tema>` → Pull Request a `main` con informe de pruebas.
   El desarrollador revisa y fusiona (fusionar = desplegar). Merge con "Create a merge commit".
4. **Verificar antes de reportar:** comandos de verificación + pruebas HTTP reales + E2E en navegador del bloque.
5. **Honestidad en pruebas:** "garantizado por diseño" no es una prueba ejecutada. Reportar cada
   prueba como aprobada / fallida / no ejecutada (con motivo).
6. **Commits pequeños** por bloque funcional.

## Estado de Core 1.0 <!-- actualizar al cerrar cada bloque -->

| Hito | Contenido | Estado |
|---|---|---|
| H0 Línea base | Auth real, CSRF, sesiones, CORS, codificación, retiro de legado (PR #1, `47bb001`, 22/11) | ✅ Cerrado |
| H1a CMS esencial | PR #2 contenidos globales (contacto, horario, redes, WhatsApp) · PR #3 servicios (plantilla única, edición, publicar/ocultar, selector en formulario) · PR #4 Inicio (banner y tarjetas) · PR #6 imágenes (identidad, banner, servicios) | ✅ Cerrado (#2–#6 fusionados, 22–23/11) |
| H1b CMS resto | PR #7 Nuestro Equipo · PR #8 Quiénes Somos + Decálogo · PR #9 Mercados + Qué Gestionamos | ✅ Cerrado (#7–#9 fusionados, 28/11) |
| H2 CRM de leads | PR #10 (A): migración, listado con filtros y paginación, cambio de estado · PR #11 (B): ficha, responsable, notas, próxima acción y aviso de vencidas · PR #12: sesión de 8 h en el servidor · PR #13 (C): historial visible y borrado solo admin (todos fusionados 28/11) | ✅ Cerrado |
| H3 Cotizaciones/PDF | PR #14 (A): migración, API y editor de cotizaciones (borrador) en la ficha · PR #15 (B): PDF con FPDF + razón social y NIT en CMS · PR #16 (C): estados, vigencia desde el envío, historial, duplicar, listado y Dashboard (fusionados 10/12) | ✅ Cerrado |
| H4 Calidad y producción | PR #17 (A): correo SMTP de notificación de leads (PHPMailer vendorizado) · PR #18 (B): límite de intentos en login y antispam del formulario (#17 y #18 fusionados 11/12) · PR #19 (C): `.htaccess` (rutas SPA, ocultos, cabeceras; fusionado 11/12) · BD y `.env` de producción montados el 11/12 (ver nota de Producción) · PR #21 (D): HTTPS forzado en `.htaccess` y PR #22: menú móvil, placeholder del login y limpieza del Dashboard (fusionados y verificados en producción el 21/12) · PR #24: arreglos del sitio público (fusionado 21/12) · PR #25 (E): usuarios desde el panel y «Mi cuenta» (migración corrida antes en producción y fusionado el 23/12; Actions #69 `f564c03` verde; verificado en producción y en local) · pendientes: cuenta del cliente (falta su correo), datos reales del cliente, backups periódicos (BD + `storage/medios/`), retiro de mantenimiento, manuales | En curso |
| H5 Automation 2.0 | n8n, IA, WhatsApp | Fuera de Core 1.0 |

BD local (23/12): con todas las migraciones aplicadas (incluida la de usuarios); 1 administrador y 1 editor de prueba desactivado (`editor@prueba.local`); 6 servicios; 10 leads; 2 cotizaciones.
Migración H4 PR E (`migrations/2026-12-23_h4_usuarios.sql`): `activo` y `sesion_version` en `usuarios`; probada dos veces seguidas en MariaDB 10.11 y MySQL 8.0; **ejecutada en la BD local y en producción el 23/12**. Va **antes** de desplegar el código (sin las columnas nadie puede entrar al panel; el código anterior funciona con ellas).
**En producción no se pudo correr tal cual:** el usuario temporal de phpMyAdmin en el cPanel (`cpses_…`) no puede leer `information_schema` (error 1044), y el archivo la consulta para ser idempotente. Se corrió el `ALTER TABLE usuarios ADD COLUMN activo …, ADD COLUMN sesion_version …` directo (equivalente; si una columna ya existiera, falla sin cambiar nada) y se comprobó con `SHOW COLUMNS FROM usuarios`. **Para futuras migraciones, preparar también una versión para phpMyAdmin del hosting sin `information_schema`.**
Migración H4 PR B (`migrations/2026-12-11_h4_limites_intentos.sql`): tabla `limites_intentos`; probada dos veces seguidas en MariaDB 10.11 y MySQL 8.0; **ejecutada en la BD local el 11/12**.
Migración H3 PR C (`migrations/2026-12-10_h3_cotizaciones_envio.sql`): `fecha_envio` en `cotizaciones`; probada dos veces seguidas en MariaDB 10.11 y MySQL 8.0; **ejecutada en la BD local el 10/12**.
Migración H3 (`migrations/2026-12-10_h3_cotizaciones.sql`): `usuario_id` y `fecha_actualizacion` en `cotizaciones`; probada dos veces seguidas en MariaDB 10.11 y MySQL 8.0; **ejecutada en la BD local el 10/12**.
Migración H2 (`migrations/2026-11-28_h2_crm_leads.sql`): probada en MariaDB 10.11 y MySQL 8.0; **ejecutada en la BD local el 28/11** (MySQL 26.7.0).
La BD local tiene GTID: respaldar con `mysqldump ... --single-transaction --set-gtid-purged=OFF` (sin eso, restaurar en el mismo servidor falla).
Producción (montada el 11/12, PHP 8.3, **MariaDB 10.5.21**, hosting LiteSpeed): base `gcalls_db` y usuario `gcalls_app` con **solo SELECT, INSERT, UPDATE y DELETE**
(cPanel antepone `gcalls_` a los nombres); `.env` en `/home/gcalls/.env` (fuera de `public_html`, permisos 600) con `DB_*` y `SMTP_*`; `storage/medios/` se crea sola
con la primera imagen subida. Verificado ese día: `/api/contenidos.php?seccion=global` responde 200, login real en `/admin/login`, POST a `/api/contactos.php` guarda el
lead y el correo llega a `contacto@gcallssas.com` (bandeja de entrada); el lead de prueba se borró y se hizo un respaldo de la BD. Contiene 8 tablas, 6 servicios y **un
administrador** que era temporal (`admin@gcalls.com`, correo inexistente) y **el 23/12 se reasignó a la cuenta del desarrollador** (nombre, correo y contraseña cambiados desde Usuarios y «Mi cuenta»; la fila se conservó porque cotizaciones, notas e historial guardan el autor).
Falta crear desde Usuarios la cuenta del cliente (José Osvaldo Pérez Martínez, rol administrador; pendiente su correo). El modo mantenimiento sigue activo.
**El cPanel del cliente no tiene Terminal:** `scripts/create_admin.php` y `scripts/seed_servicios.php` no se pueden correr allá. Se hizo así: la base se instaló por
phpMyAdmin (Importar) con un archivo generado a partir de `schema.sql` **sin** `CREATE DATABASE`/`USE` ni el procedimiento `gcalls_add_index` (los 10 índices como `CREATE INDEX`
directos; `schema.sql` exige MySQL ≥ 8.0.29 y el hosting es MariaDB). Ya incluye lo de todas las migraciones, así que **una base nueva solo necesita las posteriores al 11/12**, y solo sirve
para una base vacía. Ese archivo, el SQL de siembra de los 6 servicios (`INSERT IGNORE`) y los respaldos están **fuera del repo** (`C:\Proyectos\gcalls-sas\`); el administrador se creó con
un `INSERT` en `usuarios` con un hash `password_hash` generado en local (en PowerShell con `Read-Host -AsSecureString` y una variable de entorno temporal: leer por STDIN
generó el hash de una contraseña vacía). Las **migraciones nuevas** sí hay que correrlas a mano en producción, desde phpMyAdmin (pestaña SQL) con la base seleccionada.
Zona horaria **verificada**: el MySQL del hosting devuelve hora de Colombia (`@@time_zone=SYSTEM`, `-05`), no hace falta ajuste.

Pendientes menores detectados:
- Datos reales del cliente por cargar desde el panel (razón social, NIT, correo, teléfonos, dirección, horario, redes).
- Cotizaciones: IVA 19 %, vigencia 30 días y texto de condiciones son ejemplos; ajustar con los valores reales del cliente.
- Footer: Privacidad, Términos y Cookies apuntan a `#` (falta definir la política de datos con el cliente). El formulario de newsletter se retiró en el PR #24.
- Inicio: la sección "Nuestros Aliados" (empresas, cifras y testimonios) se retiró por no ser real (PR #4).
  Volverá como sección editable cuando el cliente entregue datos reales y autorización de uso de logos y testimonios.
- Imágenes subidas que dejan de usarse no se borran (falta limpieza; sin impacto práctico por ahora).
- Leads: consulta redundante de `fecha_registro` tras INSERT (M-01). (Paginación y filtros, M-03: resueltos en H2 PR A.)
- Aviso de próxima acción vencida solo visual en el panel (decisión 28/11); sin notificación por correo propia
  (no se usó `enviar_notificacion_lead()` para esto, solo para leads nuevos).
- Zona horaria: `fecha_registro` y la hora de notas/historial usan `CURRENT_TIMESTAMP` del servidor MySQL. Verificado el 11/12 que el hosting
  ya da hora de Colombia; fijar `time_zone = '-05:00'` en la conexión sería solo un refuerzo opcional (por si el hosting cambia).
- Producción: cambiar la contraseña del buzón `contacto@` (actualizar `SMTP_PASS` en el `.env` de producción **y** en el local),
  y respaldar periódicamente la BD y `/home/gcalls/storage/medios/`.
- HTTPS (21/12): AutoSSL valida los 10 dominios del cPanel (incluidos `gcallssas.com` y `www.gcallssas.com`), vence el 30/01/2027 y se renueva
  solo. La redirección (PR #21) está **verificada en producción con LiteSpeed**: `curl.exe -I http://gcallssas.com` y `http://www.gcallssas.com`
  responden `301` con `Location: https://…` y `https://gcallssas.com` responde `200`. Pendiente: revisar en cPanel → SSL/TLS Status que la
  renovación de enero siga en verde. **Para probarlo usar `curl.exe -I`, no solo el navegador:** Chrome reutiliza la página en caché al
  escribir una dirección del historial y no muestra la redirección (con `?algo=1` al final sí llega al servidor).
- Restos del primer despliegue FTP (30/07) en `/home/gcalls`: `assets/`, `index.html`, `.ftp-deploy-sync-state.json`, etc. Están fuera de `public_html`, no se sirven; limpiar solo con autorización.
