import type { CotizacionEstado, CotizacionFiltroEstado, CotizacionItemInput } from "@/types/api";

/** Valores de ejemplo de la industria; se ajustan con los datos reales del cliente */
export const IVA_DEFECTO = 19;
export const VIGENCIA_DEFECTO = 30;
export const CONDICIONES_DEFECTO =
  "Valores expresados en pesos colombianos (COP).\n" +
  "Forma de pago: 50 % de anticipo y 50 % contra entrega.\n" +
  "Los tiempos de ejecución se acuerdan al aceptar la cotización.";

export const ITEMS_MAX = 30;
export const DESCRIPCION_MAX = 200;
export const CONDICIONES_MAX = 2000;

export const ETIQUETA_ESTADO_COTIZACION: Record<CotizacionEstado, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  vencida: "Vencida",
};

export const ESTILO_ESTADO_COTIZACION: Record<CotizacionEstado, string> = {
  borrador: "bg-slate-100 text-slate-700 border-slate-200",
  enviada: "bg-blue-50 text-blue-700 border-blue-200",
  aceptada: "bg-green-50 text-green-700 border-green-200",
  rechazada: "bg-red-50 text-red-700 border-red-200",
  vencida: "bg-amber-50 text-amber-700 border-amber-200",
};

/** Filtros del listado general, en el orden en que se muestran */
export const FILTROS_ESTADO_COTIZACION: readonly CotizacionFiltroEstado[] = ["borrador", "enviada", "vencida", "aceptada", "rechazada"];

export const ETIQUETA_FILTRO_COTIZACION: Record<CotizacionFiltroEstado, string> = {
  borrador: "Borradores",
  enviada: "Enviadas vigentes",
  vencida: "Vencidas",
  aceptada: "Aceptadas",
  rechazada: "Rechazadas",
};

export const esFiltroEstadoCotizacion = (valor: string | null): valor is CotizacionFiltroEstado =>
  valor !== null && (FILTROS_ESTADO_COTIZACION as readonly string[]).includes(valor);

/** Estado tal como se muestra: "vencida" si la vigencia ya pasó */
export const estadoVisible = (c: { estado: CotizacionEstado; vencida: boolean }): CotizacionEstado =>
  c.vencida ? "vencida" : c.estado;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-12-10" → "10 dic 2026" (sin pasar por Date: evita corrimientos de zona horaria) */
export const formatearDia = (fecha: string | null): string => {
  if (!fecha) return "";
  const [a, m, d] = fecha.slice(0, 10).split("-").map(Number);
  return a && m && d ? `${d} ${MESES[m - 1]} ${a}` : fecha;
};

const FORMATO_COP = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatearCOP = (valor: number): string => FORMATO_COP.format(valor);

/** Texto del campo → número (acepta coma o punto decimal); null si no es un número con hasta 2 decimales */
export function leerNumero(texto: string): number | null {
  const t = texto.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}

const aCentavos = (n: number): bigint => BigInt(Math.round(n * 100));
const redondear = (numerador: bigint, divisor: bigint): bigint => (numerador + divisor / BigInt(2)) / divisor;

export interface TotalesCotizacion {
  subtotal: number;
  descuento: number;
  iva: number;
  total: number;
  subtotales: number[];
}

/** Réplica de cotizacion_calcular() del servidor (enteros en centavos; el servidor decide) */
export function calcularTotales(
  items: Pick<CotizacionItemInput, "cantidad" | "valor_unitario">[],
  descuentoPct: number,
  ivaPct: number,
): TotalesCotizacion {
  const cien = BigInt(100);
  const lineas = items.map((i) => redondear(aCentavos(i.cantidad) * aCentavos(i.valor_unitario), cien));
  const subtotal = lineas.reduce((a, b) => a + b, BigInt(0));
  const descuento = redondear(subtotal * BigInt(Math.round(descuentoPct * 100)), BigInt(10000));
  const base = subtotal - descuento;
  const iva = redondear(base * BigInt(Math.round(ivaPct * 100)), BigInt(10000));
  const aPesos = (c: bigint) => Number(c) / 100;
  return {
    subtotal: aPesos(subtotal),
    descuento: aPesos(descuento),
    iva: aPesos(iva),
    total: aPesos(base + iva),
    subtotales: lineas.map(aPesos),
  };
}
