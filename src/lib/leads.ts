import type { Lead, LeadEstado, LeadFiltroAccion } from "@/types/api";

/** Estados del pipeline en su orden natural (= LEADS_ESTADOS en public/api/config/leads.php) */
export const ESTADOS_LEAD: readonly LeadEstado[] = [
  "nuevo",
  "en_seguimiento",
  "cotizado",
  "ganado",
  "perdido",
  "spam",
];

export const ETIQUETA_ESTADO: Record<LeadEstado, string> = {
  nuevo: "Nuevo",
  en_seguimiento: "En seguimiento",
  cotizado: "Cotizado",
  ganado: "Ganado",
  perdido: "Perdido",
  spam: "Spam",
};

/** Clases completas (no interpoladas) para que Tailwind las incluya en el build */
export const ESTILO_ESTADO: Record<LeadEstado, string> = {
  nuevo: "bg-blue-50 text-blue-700 border-blue-200",
  en_seguimiento: "bg-amber-50 text-amber-700 border-amber-200",
  cotizado: "bg-purple-50 text-purple-700 border-purple-200",
  ganado: "bg-emerald-50 text-emerald-700 border-emerald-200",
  perdido: "bg-slate-100 text-slate-600 border-slate-200",
  spam: "bg-rose-50 text-rose-700 border-rose-200",
};

export const esEstadoLead = (valor: string | null): valor is LeadEstado =>
  valor !== null && (ESTADOS_LEAD as readonly string[]).includes(valor);

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/**
 * Formatea fechas MySQL (YYYY-MM-DD o YYYY-MM-DD HH:MM:SS) sin pasar por Date,
 * para no desplazarlas por la zona horaria del navegador.
 */
export const formatearFechaLead = (fecha: string | null): string => {
  if (!fecha) return "—";
  const [dia, hora] = fecha.split(" ");
  const [anio, mes, d] = (dia ?? "").split("-");
  if (!anio || !mes || !d) return fecha;
  const [h, m] = (hora ?? "").split(":");
  return `${d} ${MESES[parseInt(mes, 10) - 1] ?? mes} ${anio}${h && m ? `, ${h}:${m}` : ""}`;
};

/** Estados en los que el lead sigue abierto (= LEADS_ESTADOS_ABIERTOS en PHP): solo estos generan avisos */
export const ESTADOS_ABIERTOS: readonly LeadEstado[] = ["nuevo", "en_seguimiento", "cotizado"];

export const FILTROS_ACCION: readonly LeadFiltroAccion[] = ["vencida", "hoy", "pendiente"];

export const ETIQUETA_FILTRO_ACCION: Record<LeadFiltroAccion, string> = {
  vencida: "Acción vencida",
  hoy: "Acción para hoy",
  pendiente: "Con próxima acción",
};

export const esFiltroAccion = (valor: string | null): valor is LeadFiltroAccion =>
  valor !== null && (FILTROS_ACCION as readonly string[]).includes(valor);

/**
 * Situación de la próxima acción frente a "hoy" (fecha de Bogotá que entrega la API).
 * Los leads cerrados (ganado, perdido, spam) no generan aviso.
 */
export function situacionAccion(lead: Pick<Lead, "estado" | "proxima_accion_fecha">, hoy: string): "vencida" | "hoy" | "programada" | null {
  if (!lead.proxima_accion_fecha) return null;
  if (!ESTADOS_ABIERTOS.includes(lead.estado)) return "programada";
  // YYYY-MM-DD se compara bien como texto
  if (lead.proxima_accion_fecha < hoy) return "vencida";
  if (lead.proxima_accion_fecha === hoy) return "hoy";
  return "programada";
}
