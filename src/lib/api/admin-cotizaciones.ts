import type {
  CotizacionDetalleData,
  CotizacionDetalleResponse,
  CotizacionInput,
  Cotizacion,
  CotizacionResponse,
} from "@/types/api";
import { ErrorApi } from "@/lib/api/admin-servicios";

const API_COTIZACIONES = "/api/admin/cotizaciones.php";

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

export const crearCotizacion = (leadId: number, datos: CotizacionInput, csrfToken: string) =>
  enviar(`${API_COTIZACIONES}?lead=${leadId}`, "POST", datos, csrfToken);

export const guardarCotizacion = (id: number, datos: CotizacionInput, csrfToken: string) =>
  enviar(`${API_COTIZACIONES}?id=${id}`, "PUT", datos, csrfToken);
