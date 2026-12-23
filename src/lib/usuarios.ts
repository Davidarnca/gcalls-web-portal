import { z } from "zod";
import type { UserRol } from "@/types/api";

/** Roles del panel (= USUARIOS_ROLES en public/api/config/usuarios.php) */
export const ROLES: UserRol[] = ["admin", "editor", "viewer"];

export const ETIQUETA_ROL: Record<UserRol, string> = {
  admin: "Administrador",
  editor: "Editor",
  viewer: "Solo lectura",
};

export const DESCRIPCION_ROL: Record<UserRol, string> = {
  admin: "Acceso total: contenidos, contactos, cotizaciones, usuarios y borrado de contactos.",
  editor: "Edita contenidos y servicios, y gestiona contactos y cotizaciones.",
  viewer: "Consulta todo, sin poder cambiar nada.",
};

export const ESTILO_ROL: Record<UserRol, string> = {
  admin: "bg-emerald-50 text-emerald-700 border-emerald-200",
  editor: "bg-blue-50 text-blue-700 border-blue-200",
  viewer: "bg-slate-50 text-slate-700 border-slate-200",
};

export const CLAVE_MIN = 10;
/** bcrypt ignora lo que pase de 72 bytes */
const CLAVE_MAX_BYTES = 72;

/** Reglas de una contraseña nueva: reflejan usuarios_error_clave() del servidor, que es quien decide */
export const esquemaClave = z
  .string()
  .min(CLAVE_MIN, `Debe tener al menos ${CLAVE_MIN} caracteres.`)
  .refine((v) => new TextEncoder().encode(v).length <= CLAVE_MAX_BYTES, "Es demasiado larga (máximo 72 caracteres).")
  .refine((v) => new Set(v).size >= 4, "Es demasiado fácil de adivinar: usa caracteres más variados.");

export const esquemaDatosUsuario = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre completo.").max(120, "Máximo 120 caracteres."),
  email: z.string().trim().min(1, "Escribe un correo válido.").email("Escribe un correo válido.").max(180, "Máximo 180 caracteres."),
  rol: z.enum(["admin", "editor", "viewer"]),
});

/** Sin caracteres que se confundan al dictarla o copiarla a mano (0/O, 1/l/I) */
const ALFABETO = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Contraseña aleatoria de 16 caracteres en grupos de 4 (generador criptográfico del navegador) */
export function generarClave(): string {
  const letras: string[] = [];
  // Se descartan los valores que harían unas letras más probables que otras
  const limite = 256 - (256 % ALFABETO.length);
  while (letras.length < 16) {
    for (const n of crypto.getRandomValues(new Uint8Array(32))) {
      if (n < limite && letras.length < 16) letras.push(ALFABETO[n % ALFABETO.length]);
    }
  }
  return letras.join("").replace(/(.{4})(?=.)/g, "$1-");
}
