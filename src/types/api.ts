/**
 * G-Calls S.A.S. — Tipos centralizados de la API REST
 *
 * Centraliza los contratos de datos compartidos entre el frontend
 * y el backend PHP. Importar desde aquí en lugar de desde
 * componentes específicos cuando se necesiten en múltiples lugares.
 */

// ── Formulario público (payload de envío) ────────────────────────────────────
// Refleja los campos que acepta POST /api/contactos.php
export interface ContactoPayload {
  nombre: string;
  email: string;
  empresa: string;
  telefono: string;
  mensaje: string;
  servicio_interes?: number;
  verificacion_extra?: string;         // Antispam: campo trampa (vacío = persona)
  tiempo_llenado?: number;             // Antispam: segundos entre abrir y enviar (< 3 = bot)
}

// ── Respuesta genérica de la API ─────────────────────────────────────────────
// Estructura estándar { success, message, data?, errors? }
export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string>;
}

// ── Estado del pipeline CRM ──────────────────────────────────────────────────
// Refleja exactamente el ENUM de contactos_leads.estado en MySQL
export type LeadEstado =
  | 'nuevo'
  | 'en_seguimiento'
  | 'cotizado'
  | 'ganado'
  | 'perdido'
  | 'spam';

// ── Lead: registro almacenado (lectura administrativa) ───────────────────────
// Fila de contactos_leads tal como la devuelve /api/admin/contactos.php
// (con el título del servicio y el nombre del responsable) — distinto a ContactoPayload (escritura)
export interface Lead {
  id: number;                          // INT UNSIGNED NOT NULL AUTO_INCREMENT
  nombre: string;                      // VARCHAR(120) NOT NULL
  empresa: string | null;              // VARCHAR(180) DEFAULT NULL
  email: string;                       // VARCHAR(180) NOT NULL
  telefono: string | null;             // VARCHAR(30) DEFAULT NULL
  servicio_interes: number | null;     // INT UNSIGNED DEFAULT NULL (FK)
  servicio_titulo: string | null;      // título del servicio (LEFT JOIN); null si no hay servicio
  mensaje: string | null;              // TEXT DEFAULT NULL
  estado: LeadEstado;                  // ENUM NOT NULL DEFAULT 'nuevo'
  responsable_id: number | null;       // INT UNSIGNED NULL (FK a usuarios, SET NULL)
  responsable_nombre: string | null;   // nombre del responsable (LEFT JOIN)
  proxima_accion: string | null;       // VARCHAR(200) NULL
  proxima_accion_fecha: string | null; // DATE NULL → 'YYYY-MM-DD'
  fecha_registro: string;              // DATETIME → 'YYYY-MM-DD HH:MM:SS'
}

/** Filtros del GET /api/admin/contactos.php. Vacío o ausente = sin filtrar. */
export interface LeadsFiltros {
  estado?: LeadEstado;
  /** id del usuario o "sin" (sin responsable) */
  responsable?: number | "sin";
  /** Próxima acción de leads abiertos: vencida (antes de hoy), hoy, o pendiente (cualquier fecha) */
  accion?: LeadFiltroAccion;
  /** Busca en nombre, empresa, correo y teléfono (máx. 100 caracteres) */
  q?: string;
  /** Desde 1 */
  pagina?: number;
  por_pagina?: 10 | 25 | 50 | 100;
}

export type LeadFiltroAccion = "vencida" | "hoy" | "pendiente";

// ── Respuesta del GET /api/admin/contactos.php ───────────────────────────────
export interface LeadsListData {
  leads: Lead[];
  /** Leads que cumplen los filtros (no solo los de esta página) */
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
  /** Fecha de hoy en Bogotá (YYYY-MM-DD), para comparar próximas acciones */
  hoy: string;
  /** Conteo por estado de toda la base, sin filtros */
  por_estado: Record<LeadEstado, number>;
  /** Avisos de próxima acción de toda la base (solo leads abiertos: nuevo, en seguimiento, cotizado) */
  acciones: { vencidas: number; hoy: number };
}

export type LeadsListResponse = ApiResponse<LeadsListData>;

/**
 * PATCH /api/admin/contactos.php?id= — cualquier subconjunto.
 * La próxima acción va completa: texto y fecha juntos (ambos vacíos la borran).
 */
export type LeadPatch = Partial<{
  estado: LeadEstado;
  /** Usuario admin o editor; null = sin responsable */
  responsable_id: number | null;
  proxima_accion: string | null;
  /** YYYY-MM-DD */
  proxima_accion_fecha: string | null;
}>;

/** Fila de leads_notas con el nombre del autor */
export interface LeadNota {
  id: number;                 // INT UNSIGNED AUTO_INCREMENT
  texto: string;              // TEXT NOT NULL (puede tener varias líneas)
  autor_id: number | null;    // usuario_id (FK, SET NULL)
  autor: string | null;       // null si el usuario ya no existe
  creado_en: string;          // DATETIME → 'YYYY-MM-DD HH:MM:SS'
}

/** Qué campo del lead cambió (= valores de leads_historial.campo) */
/**
 * cotizacion_nueva: anterior = código de origen si es una copia (si no, null), nuevo = código creado.
 * cotizacion: anterior/nuevo = "COT-AAAA-NNNNN: Estado".
 */
export type LeadHistorialCampo = "estado" | "responsable" | "proxima_accion" | "cotizacion" | "cotizacion_nueva";

/** Fila de leads_historial con el nombre del autor */
export interface LeadHistorial {
  id: number;                       // INT UNSIGNED AUTO_INCREMENT
  campo: LeadHistorialCampo;        // VARCHAR(30)
  anterior: string | null;          // valor_anterior: texto legible; null = vacío
  nuevo: string | null;             // valor_nuevo: texto legible; null = vacío
  autor_id: number | null;          // usuario_id (FK, SET NULL)
  autor: string | null;             // null si el usuario ya no existe
  creado_en: string;                // DATETIME → 'YYYY-MM-DD HH:MM:SS'
}

/** GET /api/admin/contactos.php?id= */
export interface LeadFichaData {
  lead: Lead;
  /** De la más reciente a la más antigua */
  notas: LeadNota[];
  /** De la más reciente a la más antigua */
  historial: LeadHistorial[];
  /** De la más reciente a la más antigua */
  cotizaciones: CotizacionResumen[];
  hoy: string;
}

export type LeadFichaResponse = ApiResponse<LeadFichaData>;
export type NotaResponse = ApiResponse<{ nota: LeadNota }>;

export type LeadResponse = ApiResponse<{ lead: Lead }>;

/** DELETE /api/admin/contactos.php?id= (solo admin; 409 si el lead tiene cotizaciones) */
export type LeadEliminadoResponse = ApiResponse<null>;

/** GET /api/admin/usuarios.php — para elegir o filtrar responsable (sin correo ni hash) */
export interface UsuarioResumen {
  id: number;
  nombre: string;
  rol: UserRol;
  /** false = desactivado: no puede ser responsable de contactos nuevos */
  activo: boolean;
}

export type UsuariosResponse = ApiResponse<{ usuarios: UsuarioResumen[] }>;

/** GET /api/admin/usuarios.php?gestion=1 — pantalla Usuarios (solo admin) */
export interface UsuarioAdmin extends UsuarioResumen {
  email: string;      // VARCHAR(180) UNIQUE
  creado_en: string;  // DATETIME → 'YYYY-MM-DD HH:MM:SS'
}

/** POST /api/admin/usuarios.php */
export interface UsuarioCrear {
  nombre: string;
  email: string;
  rol: UserRol;
  clave: string;
}

/** PATCH /api/admin/usuarios.php?id= — solo se envía lo que cambia */
export type UsuarioPatch = Partial<UsuarioCrear & { activo: boolean }>;

// ── Tipos de Autenticación y Sesiones Administrativas ────────────────────────
// Reflejan exactamente los contratos devueltos por:
// - POST /api/auth/login.php
// - GET  /api/auth/me.php
// - POST /api/auth/logout.php
export type UserRol = 'admin' | 'editor' | 'viewer';

export interface AuthUser {
  id: number;
  nombre: string;
  email: string;
  rol: UserRol;
}

export interface AuthResponseData {
  user: AuthUser;
  csrf_token: string;
}

export type AuthResponse = ApiResponse<AuthResponseData>;

export type LogoutResponse = ApiResponse<never>;


// ── CMS: contenidos editables (tabla `contenidos`) ────────────────────────────
// Campos definidos en public/api/config/contenidos.php. Todos son texto; vacío = no mostrar
// (en las imágenes, vacío = imagen por defecto).

export type ContenidoSeccion =
  | 'global' | 'inicio' | 'identidad' | 'equipo' | 'quienes_somos' | 'decalogo' | 'mercados' | 'que_gestionamos';

/** Usos de imagen aceptados por /api/admin/medios.php (definen tamaño y formato) */
export type UsoImagen = 'logo' | 'favicon' | 'compartir' | 'foto' | 'retrato';

/** POST /api/admin/medios.php */
export interface MedioSubido {
  /** Nombre que se guarda en el contenido, ej. foto-<32 hex>.webp */
  archivo: string;
  ancho: number;
  alto: number;
  bytes: number;
}

export type MedioSubidoResponse = ApiResponse<MedioSubido>;

/** Sección `identidad`: logos e imágenes de marca. Vacío = la imagen original del sitio. */
export interface ContenidoIdentidad {
  /** Logo del menú superior y de la pantalla de mantenimiento (uso logo) */
  logo: string;
  /** Logo del pie de página (uso logo) */
  logo_pie: string;
  /** Ícono de la pestaña del navegador (uso favicon) */
  favicon: string;
  /** Vista previa al compartir el sitio en WhatsApp o redes (uso compartir) */
  compartir: string;
}

export interface ContenidoGlobal {
  /** Para el PDF de cotizaciones; vacío = "G-Calls S.A.S." */
  razon_social: string;
  /** Ej. 900.123.456-7; vacío = no se imprime */
  nit: string;
  email: string;
  telefono: string;
  telefono_secundario: string;
  /** Solo dígitos con indicativo de país, ej. 573201234567 */
  whatsapp: string;
  direccion: string;
  ciudad: string;
  /** Una línea por renglón del horario */
  horario: string;
  linkedin: string;
  facebook: string;
  instagram: string;
}

export interface EspecialidadInicio {
  titulo: string;
  descripcion: string;
  /** Nombre de ícono de la lista permitida */
  icono: string;
  /** Slug del servicio al que enlaza la tarjeta */
  servicio: string;
}

/** Sección `inicio`: banner, especialidades y llamada final de la página de inicio */
export interface ContenidoInicio {
  /** Foto de fondo del banner (uso foto). Vacío = solo el degradado de marca */
  hero_imagen: string;
  hero_antetitulo: string;
  hero_titulo: string;
  hero_titulo_destacado: string;
  hero_descripcion: string;
  hero_boton_principal: string;
  hero_boton_secundario: string;
  especialidades_titulo: string;
  especialidades_destacado: string;
  especialidades_descripcion: string;
  especialidades: EspecialidadInicio[];
  cta_titulo: string;
  cta_descripcion: string;
  cta_boton: string;
}

export interface MiembroEquipo {
  nombre: string;
  cargo: string;
  descripcion: string;
  /** Una especialidad por línea (máximo 6) */
  especialidades: string;
  /** Foto (uso retrato). Vacío = iniciales del nombre */
  foto: string;
  /** https://… o vacío (no se muestra el ícono) */
  linkedin: string;
  /** Correo o vacío (no se muestra el ícono) */
  email: string;
}

export interface ValorEquipo {
  /** Nombre de ícono de la lista permitida */
  icono: string;
  titulo: string;
  descripcion: string;
}

/** Sección `equipo`: página Nuestro Equipo. Sin miembros, la cuadrícula no se muestra. */
export interface ContenidoEquipo {
  encabezado_antetitulo: string;
  encabezado_titulo: string;
  encabezado_destacado: string;
  encabezado_descripcion: string;
  miembros: MiembroEquipo[];
  valores_titulo: string;
  valores_descripcion: string;
  valores: ValorEquipo[];
  cta_titulo: string;
  cta_descripcion: string;
  cta_boton: string;
}

export interface PasoMetodo {
  titulo: string;
  descripcion: string;
}

/** Sección `quienes_somos`: misión, visión y método. Texto vacío = esa tarjeta no se muestra. */
export interface ContenidoQuienesSomos {
  encabezado_titulo: string;
  encabezado_descripcion: string;
  mision_titulo: string;
  mision: string;
  vision_titulo: string;
  vision: string;
  valor_titulo: string;
  /** Una línea por renglón; el sitio las muestra tal cual (con «• » si se escribe) */
  valor: string;
  metodo_titulo: string;
  /** El sitio numera los pasos automáticamente */
  pasos: PasoMetodo[];
}

export interface PrincipioDecalogo {
  titulo: string;
  descripcion: string;
}

/** Sección `decalogo`: principios numerados y propuesta de valor */
export interface ContenidoDecalogo {
  encabezado_titulo: string;
  encabezado_destacado: string;
  encabezado_descripcion: string;
  principios: PrincipioDecalogo[];
  boton_ver_todos: string;
  propuesta_titulo: string;
  propuesta_texto: string;
}

export interface SectorMercado {
  icono: string;
  titulo: string;
  descripcion: string;
}

export interface RecuadroMercados {
  titulo: string;
  texto: string;
}

/** Sección `mercados`: sectores y recuadros de experiencia. Sin recuadros, ese bloque no se muestra. */
export interface ContenidoMercados {
  encabezado_titulo: string;
  encabezado_descripcion: string;
  sectores: SectorMercado[];
  capacidades_titulo: string;
  capacidades_destacado: string;
  capacidades_descripcion: string;
  capacidades: RecuadroMercados[];
}

export interface AreaGestion {
  icono: string;
  titulo: string;
  descripcion: string;
  /** Un servicio incluido por línea */
  items: string;
}

export interface PasoMetodologia {
  titulo: string;
}

/** Sección `que_gestionamos`: áreas de servicio y pasos de la metodología. */
export interface ContenidoQueGestionamos {
  encabezado_titulo: string;
  encabezado_descripcion: string;
  servicios: AreaGestion[];
  items_titulo: string;
  metodologia_titulo: string;
  metodologia_destacado: string;
  metodologia_descripcion: string;
  /** El sitio numera los pasos; sin pasos el bloque no se muestra */
  metodologia: PasoMetodologia[];
}

/** GET /api/contenidos.php — `datos` puede venir parcial o vacío si nunca se guardó */
export interface ContenidoPublicoData<T> {
  seccion: ContenidoSeccion;
  datos: Partial<T>;
  actualizado_en: string | null;
}

/** GET/PUT /api/admin/contenidos.php */
export interface ContenidoAdminData<T> extends ContenidoPublicoData<T> {
  actualizado_por: string | null;
}

export type ContenidoPublicoResponse<T> = ApiResponse<ContenidoPublicoData<T>>;
export type ContenidoAdminResponse<T> = ApiResponse<ContenidoAdminData<T>>;

// ── Catálogo de servicios (tabla `servicios`) ─────────────────────────────────
// Listas permitidas en public/api/config/servicios.php (iguales en src/lib/iconos.ts y src/lib/servicios.ts)

export type ServicioTema = 'marca' | 'esmeralda' | 'naranja' | 'cian' | 'violeta' | 'azul';

export interface ServicioTarjeta {
  titulo: string;
  /** Nombre de ícono de la lista permitida */
  icono: string;
  items: string[];
}

export interface ServicioContenido {
  descripcion: string;
  tarjetas: ServicioTarjeta[];
  /** Foto de fondo del encabezado (uso foto). Ausente = sin foto */
  imagen?: string;
}

/** Servicio tal como lo entrega la API. null = usar respaldo del frontend. */
export interface ServicioApi {
  id: number;
  slug: string;
  titulo: string;
  icono: string | null;
  tema: ServicioTema | null;
  contenido: ServicioContenido | null;
}

/** En el panel también llega el estado de publicación */
export interface ServicioAdminApi extends ServicioApi {
  activo: boolean;
}

export type ServiciosPublicoResponse = ApiResponse<{ servicios: ServicioApi[] }>;
export type ServiciosAdminResponse = ApiResponse<{ servicios: ServicioAdminApi[] }>;
export type ServicioAdminResponse = ApiResponse<{ servicio: ServicioAdminApi }>;

/** PATCH /api/admin/servicios.php?id= */
export type ServicioPatch = Partial<{
  activo: boolean;
  titulo: string;
  icono: string;
  tema: ServicioTema;
  contenido: ServicioContenido;
}>;

// ── Cotizaciones (H3) ────────────────────────────────────────────────────────

export type CotizacionEstado = "borrador" | "enviada" | "aceptada" | "rechazada" | "vencida";

export interface CotizacionItem {
  descripcion: string;
  cantidad: number;
  valor_unitario: number;
  /** Calculado por el servidor */
  subtotal: number;
}

/** Lo único que envía el panel: los totales siempre los calcula el servidor */
export interface CotizacionItemInput {
  descripcion: string;
  cantidad: number;
  valor_unitario: number;
}

export interface CotizacionInput {
  items: CotizacionItemInput[];
  descuento_porcentaje: number;
  iva_porcentaje: number;
  vigencia_dias: number;
  condiciones: string;
}

export interface Cotizacion {
  id: number;
  lead_id: number;
  codigo: string;
  estado: CotizacionEstado;
  items: CotizacionItem[];
  descuento_porcentaje: number;
  iva_porcentaje: number;
  vigencia_dias: number;
  /** Día (Bogotá) en que se marcó como enviada; null en borrador */
  fecha_envio: string | null;
  /** Último día de vigencia = fecha_envio + vigencia_dias; null si no se ha enviado */
  valida_hasta: string | null;
  /** Calculado: enviada y valida_hasta ya pasó (el estado guardado sigue siendo "enviada") */
  vencida: boolean;
  condiciones: string;
  subtotal: number;
  descuento: number;
  iva: number;
  total: number;
  autor_id: number | null;
  autor: string | null;
  fecha_creacion: string;
  fecha_actualizacion: string;
}

/** Fila de la lista en la ficha del lead */
export interface CotizacionResumen {
  id: number;
  codigo: string;
  estado: CotizacionEstado;
  total: number;
  vigencia_dias: number;
  fecha_envio: string | null;
  valida_hasta: string | null;
  vencida: boolean;
  autor: string | null;
  fecha_creacion: string;
}

/** Estados a los que se puede pasar con PATCH ?id= */
export type CotizacionEstadoDestino = "enviada" | "aceptada" | "rechazada";

/** Filtro del listado: "enviada" = vigentes; "vencida" = enviadas con la vigencia vencida */
export type CotizacionFiltroEstado = "borrador" | "enviada" | "vencida" | "aceptada" | "rechazada";

export interface CotizacionesFiltros {
  estado?: CotizacionFiltroEstado;
  q?: string;
  pagina?: number;
}

export interface CotizacionListaItem extends CotizacionResumen {
  lead: Pick<Lead, "id" | "nombre" | "empresa">;
}

/** GET /api/admin/cotizaciones.php (sin id) */
export interface CotizacionesListData {
  cotizaciones: CotizacionListaItem[];
  total: number;
  pagina: number;
  por_pagina: number;
  paginas: number;
  /** Conteo por estado de todas las cotizaciones (sin filtros) */
  conteos: Record<CotizacionFiltroEstado, number>;
  hoy: string;
}

export type CotizacionesListResponse = ApiResponse<CotizacionesListData>;

/** GET /api/admin/cotizaciones.php?id= */
export interface CotizacionDetalleData {
  cotizacion: Cotizacion;
  lead: Pick<Lead, "id" | "nombre" | "empresa" | "email">;
}

export type CotizacionDetalleResponse = ApiResponse<CotizacionDetalleData>;
/** POST ?lead= (201) y PUT ?id= */
export type CotizacionResponse = ApiResponse<{ cotizacion: Cotizacion }>;
