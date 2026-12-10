import type {
  CotizacionesFiltros,
  CotizacionesListData,
  CotizacionesListResponse,
  CotizacionEstadoDestino,
  CotizacionDetalleData,
  CotizacionDetalleResponse,
  CotizacionInput,
  Cotizacion,
  CotizacionResponse,
} from "@/types/api";
import { ErrorApi } from "@/lib/api/admin-servicios";

const API_COTIZACIONES = "/api/admin/cotizaciones.php";
const API_PDF = "/api/admin/cotizaciones-pdf.php";

/** Enlace al PDF (la sesión viaja en la cookie): en el navegador o como descarga */
export const urlPdfCotizacion = (id: number, descargar = false): string =>
  `${API_PDF}?id=${id}${descargar ? "&descargar=1" : ""}`;

async function leerJson<T>(respuesta: Response): Promise<T | null> {
  try {
    return (await respuesta.json()) as T;
  } catch {
    return null;
  }
}

export async function obtenerCotizacion(id: number): Promise<CotizacionDetalleData> {
  const respuesta = await fetch(`${API_COTIZACIONES}?id=${id}`, { credentials: "include" });
  const json = await leerJson<CotizacionDetalleResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data;
}

async function enviar(url: string, metodo: "POST" | "PUT", datos: CotizacionInput, csrfToken: string): Promise<Cotizacion> {
  const respuesta = await fetch(url, {
    method: metodo,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(datos),
  });
  const json = await leerJson<CotizacionResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data.cotizacion;
}

/** Filtros → query string, omitiendo los vacíos */
export function filtrosCotizacionesAQuery(filtros: CotizacionesFiltros): string {
  const params = new URLSearchParams();
  if (filtros.estado) params.set("estado", filtros.estado);
  if (filtros.q?.trim()) params.set("q", filtros.q.trim());
  if (filtros.pagina && filtros.pagina > 1) params.set("pagina", String(filtros.pagina));
  const texto = params.toString();
  return texto ? `?${texto}` : "";
}

export async function listarCotizaciones(filtros: CotizacionesFiltros): Promise<CotizacionesListData> {
  const respuesta = await fetch(`${API_COTIZACIONES}${filtrosCotizacionesAQuery(filtros)}`, { credentials: "include" });
  const json = await leerJson<CotizacionesListResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data || !Array.isArray(json.data.cotizaciones)) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data;
}

export async function cambiarEstadoCotizacion(id: number, estado: CotizacionEstadoDestino, csrfToken: string): Promise<Cotizacion> {
  const respuesta = await fetch(`${API_COTIZACIONES}?id=${id}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ estado }),
  });
  const json = await leerJson<CotizacionResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data.cotizacion;
}

export async function duplicarCotizacion(id: number, csrfToken: string): Promise<Cotizacion> {
  const respuesta = await fetch(`${API_COTIZACIONES}?duplicar=${id}`, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrfToken },
  });
  const json = await leerJson<CotizacionResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data.cotizacion;
}

export const crearCotizacion = (leadId: number, datos: CotizacionInput, csrfToken: string) =>
  enviar(`${API_COTIZACIONES}?lead=${leadId}`, "POST", datos, csrfToken);

export const guardarCotizacion = (id: number, datos: CotizacionInput, csrfToken: string) =>
  enviar(`${API_COTIZACIONES}?id=${id}`, "PUT", datos, csrfToken);
