import type {
  Lead,
  LeadFichaData,
  LeadFichaResponse,
  LeadNota,
  LeadPatch,
  LeadEliminadoResponse,
  LeadResponse,
  LeadsFiltros,
  LeadsListData,
  LeadsListResponse,
  UsuarioResumen,
  UsuariosResponse,
  NotaResponse,
} from "@/types/api";
import { ErrorApi } from "@/lib/api/admin-servicios";

const API_LEADS = "/api/admin/contactos.php";
const API_USUARIOS = "/api/admin/usuarios.php";
const API_NOTAS = "/api/admin/contactos-notas.php";

/** Datos de prueba solo con VITE_USE_MOCK_LEADS="true" (import dinámico: no entra al build normal) */
const usarMock = () => import.meta.env.VITE_USE_MOCK_LEADS === "true";

async function leerJson<T>(respuesta: Response): Promise<T | null> {
  try {
    return (await respuesta.json()) as T;
  } catch {
    return null;
  }
}

/** Convierte los filtros a query string, omitiendo los vacíos */
export function filtrosAQuery(filtros: LeadsFiltros): string {
  const params = new URLSearchParams();
  if (filtros.estado) params.set("estado", filtros.estado);
  if (filtros.responsable !== undefined) params.set("responsable", String(filtros.responsable));
  if (filtros.accion) params.set("accion", filtros.accion);
  if (filtros.q?.trim()) params.set("q", filtros.q.trim());
  if (filtros.pagina && filtros.pagina > 1) params.set("pagina", String(filtros.pagina));
  if (filtros.por_pagina) params.set("por_pagina", String(filtros.por_pagina));
  const texto = params.toString();
  return texto ? `?${texto}` : "";
}

export async function listarLeads(filtros: LeadsFiltros): Promise<LeadsListData> {
  if (usarMock()) {
    const { mockListarLeads } = await import("@/lib/api/admin-contactos.mock");
    return mockListarLeads(filtros);
  }
  const respuesta = await fetch(`${API_LEADS}${filtrosAQuery(filtros)}`, { credentials: "include" });
  const json = await leerJson<LeadsListResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data || !Array.isArray(json.data.leads)) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data;
}

export async function actualizarLead(id: number, cambios: LeadPatch, csrfToken: string): Promise<Lead> {
  if (usarMock()) {
    const { mockActualizarLead } = await import("@/lib/api/admin-contactos.mock");
    return mockActualizarLead(id, cambios);
  }
  const respuesta = await fetch(`${API_LEADS}?id=${id}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(cambios),
  });
  const json = await leerJson<LeadResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data.lead;
}

export async function eliminarLead(id: number, csrfToken: string): Promise<void> {
  if (usarMock()) {
    const { mockEliminarLead } = await import("@/lib/api/admin-contactos.mock");
    return mockEliminarLead(id);
  }
  const respuesta = await fetch(`${API_LEADS}?id=${id}`, {
    method: "DELETE",
    credentials: "include",
    headers: { "X-CSRF-Token": csrfToken },
  });
  const json = await leerJson<LeadEliminadoResponse>(respuesta);
  if (!respuesta.ok || !json?.success) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
}

export async function listarUsuarios(): Promise<UsuarioResumen[]> {
  if (usarMock()) {
    const { mockListarUsuarios } = await import("@/lib/api/admin-contactos.mock");
    return mockListarUsuarios();
  }
  const respuesta = await fetch(API_USUARIOS, { credentials: "include" });
  const json = await leerJson<UsuariosResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status);
  }
  return json.data.usuarios;
}

export async function obtenerLead(id: number): Promise<LeadFichaData> {
  if (usarMock()) {
    const { mockObtenerLead } = await import("@/lib/api/admin-contactos.mock");
    return mockObtenerLead(id);
  }
  const respuesta = await fetch(`${API_LEADS}?id=${id}`, { credentials: "include" });
  const json = await leerJson<LeadFichaResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status);
  }
  return json.data;
}

export async function agregarNota(leadId: number, texto: string, csrfToken: string): Promise<LeadNota> {
  if (usarMock()) {
    const { mockAgregarNota } = await import("@/lib/api/admin-contactos.mock");
    return mockAgregarNota(leadId, texto);
  }
  const respuesta = await fetch(`${API_NOTAS}?lead=${leadId}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify({ texto }),
  });
  const json = await leerJson<NotaResponse>(respuesta);
  if (!respuesta.ok || !json?.success || !json.data) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json.data.nota;
}
