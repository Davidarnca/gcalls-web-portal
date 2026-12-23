import type { ApiResponse, UsuarioAdmin, UsuarioCrear, UsuarioPatch } from "@/types/api";
import { ErrorApi } from "@/lib/api/admin-servicios";

const API_USUARIOS = "/api/admin/usuarios.php";
const API_CLAVE = "/api/auth/clave.php";

async function pedir<T>(url: string, opciones: RequestInit = {}): Promise<ApiResponse<T>> {
  const respuesta = await fetch(url, { credentials: "include", ...opciones });
  let json: ApiResponse<T> | null = null;
  try {
    json = (await respuesta.json()) as ApiResponse<T>;
  } catch {
    /* respuesta sin JSON */
  }
  if (!respuesta.ok || !json?.success) {
    throw new ErrorApi(json?.message || `Error del servidor (${respuesta.status}).`, respuesta.status, json?.errors);
  }
  return json;
}

const conCuerpo = (metodo: "POST" | "PATCH", cuerpo: unknown, csrfToken: string): RequestInit => ({
  method: metodo,
  headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
  body: JSON.stringify(cuerpo),
});

/** Lista completa con correo (solo admin). Para elegir responsable: listarUsuarios() de admin-contactos. */
export async function listarUsuariosGestion(): Promise<UsuarioAdmin[]> {
  const json = await pedir<{ usuarios: UsuarioAdmin[] }>(`${API_USUARIOS}?gestion=1`);
  return json.data?.usuarios ?? [];
}

export async function crearUsuario(datos: UsuarioCrear, csrfToken: string): Promise<void> {
  await pedir(API_USUARIOS, conCuerpo("POST", datos, csrfToken));
}

export async function actualizarUsuario(id: number, cambios: UsuarioPatch, csrfToken: string): Promise<void> {
  await pedir(`${API_USUARIOS}?id=${id}`, conCuerpo("PATCH", cambios, csrfToken));
}

/** El usuario de la sesión cambia su propia contraseña (se cierran sus demás sesiones) */
export async function cambiarMiClave(actual: string, nueva: string, csrfToken: string): Promise<void> {
  await pedir(API_CLAVE, conCuerpo("POST", { actual, nueva }, csrfToken));
}
