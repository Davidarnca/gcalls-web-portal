/**
 * G-Calls S.A.S. — Mock DEV: /api/admin/contactos.php y /api/admin/usuarios.php
 *
 * Simula el listado (filtros y paginación), el cambio de estado y la lista de usuarios.
 * Diseñado para ser consumido condicionalmente en desarrollo bajo import.meta.env.DEV
 * mediante importación dinámica (await import(...)).
 *
 * Nota sobre bundling: Su aislamiento o exclusión como código muerto (dead code)
 * en el empaquetado final depende de que el componente consumidor mantenga
 * la importación dinámica dentro de la bifurcación condicional evaluada por Vite.
 *
 * Se activa con VITE_USE_MOCK_LEADS="true" desde src/lib/api/admin-contactos.ts.
 */

import type { Lead, LeadEstado, LeadPatch, LeadsFiltros, LeadsListData, UsuarioResumen } from "@/types/api";
import { ErrorApi } from "@/lib/api/admin-servicios";
import { ESTADOS_LEAD } from "@/lib/leads";

// ── Datos de prueba ────────────────────────────────────────────────────────────
// Cubre todos los casos que la tabla de leads debe representar:
// - Todos los estados del ENUM
// - empresa: string presente / null
// - telefono: string presente / null
// - servicio_interes: número presente / null
// - Fechas variadas (orden descendente refleja el ORDER BY del PHP real)
const MOCK_LEADS: Lead[] = [
  {
    id: 7,
    nombre: "Carlos Méndez",
    empresa: "Logística Andina S.A.S",
    email: "carlos.mendez@logandina.co",
    telefono: "+57 310 234 5678",
    servicio_interes: 1,
    servicio_titulo: "Cadena de Abastecimiento Inteligente",
    mensaje: "Necesitamos optimizar nuestra cadena de suministro para Q1 2027.",
    estado: "nuevo",
    responsable_id: null,
    responsable_nombre: null,
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-09-27 09:15:00",
  },
  {
    id: 6,
    nombre: "Ana María Torres",
    empresa: null,          // empresa ausente → null
    email: "ana.torres@gmail.com",
    telefono: null,         // teléfono ausente → null
    servicio_interes: null, // sin servicio seleccionado → null
    servicio_titulo: null,
    mensaje: "Me gustaría conocer sus servicios de gestión ambiental.",
    estado: "en_seguimiento",
    responsable_id: 1,
    responsable_nombre: "Admin de prueba",
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-09-25 14:30:00",
  },
  {
    id: 5,
    nombre: "Pedro Gutiérrez",
    empresa: "Constructora Bogotá Ltda",
    email: "pgutierrez@constructorabogota.com",
    telefono: "+57 300 987 6543",
    servicio_interes: 3,
    servicio_titulo: "Seguridad y Salud en el Trabajo (SST)",
    mensaje: "Requerimos asesoría en SST para obra nueva de 8 pisos.",
    estado: "cotizado",
    responsable_id: null,
    responsable_nombre: null,
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-09-20 11:00:00",
  },
  {
    id: 4,
    nombre: "Laura Ríos",
    empresa: "HR Consulting Group",
    email: "lrios@hrcg.co",
    telefono: "+57 320 111 2233",
    servicio_interes: 4,
    servicio_titulo: "Gestión del Talento y Relaciones Laborales",
    mensaje: "Interés en gestión de talento humano para empresa de 200 empleados.",
    estado: "ganado",
    responsable_id: null,
    responsable_nombre: null,
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-09-15 08:45:00",
  },
  {
    id: 2,
    nombre: "Juliana Ospina",
    empresa: "Exportaciones del Pacífico",
    email: "j.ospina@expac.co",
    telefono: null,         // teléfono ausente → null
    servicio_interes: 2,
    servicio_titulo: "Gestión Ambiental y Sostenibilidad (ESG)",
    mensaje: null,          // mensaje ausente → null
    estado: "perdido",
    responsable_id: null,
    responsable_nombre: null,
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-09-05 16:20:00",
  },
  {
    id: 1,
    nombre: "Test Spam Bot",
    empresa: null,
    email: "spam@noreply.com",
    telefono: null,
    servicio_interes: null,
    servicio_titulo: null,
    mensaje: "Buy cheap watches!! Click here!!!",
    estado: "spam",
    responsable_id: null,
    responsable_nombre: null,
    proxima_accion: null,
    proxima_accion_fecha: null,
    fecha_registro: "2026-08-10 03:12:00",
  },
];

const MOCK_USUARIOS: UsuarioResumen[] = [
  { id: 1, nombre: "Admin de prueba", rol: "admin" },
  { id: 2, nombre: "Editora de prueba", rol: "editor" },
];

const espera = () => new Promise((resolve) => setTimeout(resolve, 400));

/** Simula GET /api/admin/contactos.php con los mismos filtros y paginación que el PHP */
export const mockListarLeads = async (filtros: LeadsFiltros): Promise<LeadsListData> => {
  await espera();
  const q = filtros.q?.trim().toLowerCase() ?? "";
  const filtrados = MOCK_LEADS.filter(
    (l) =>
      (!filtros.estado || l.estado === filtros.estado) &&
      (filtros.responsable === undefined ||
        (filtros.responsable === "sin" ? l.responsable_id === null : l.responsable_id === filtros.responsable)) &&
      (!q || [l.nombre, l.empresa, l.email, l.telefono].some((v) => v?.toLowerCase().includes(q)))
  );
  const porPagina = filtros.por_pagina ?? 25;
  const pagina = filtros.pagina ?? 1;
  const porEstado = Object.fromEntries(ESTADOS_LEAD.map((e) => [e, 0])) as Record<LeadEstado, number>;
  MOCK_LEADS.forEach((l) => porEstado[l.estado]++);
  return {
    leads: filtrados.slice((pagina - 1) * porPagina, pagina * porPagina),
    total: filtrados.length,
    pagina,
    por_pagina: porPagina,
    paginas: Math.max(1, Math.ceil(filtrados.length / porPagina)),
    hoy: new Date().toISOString().slice(0, 10),
    por_estado: porEstado,
  };
};

/** Simula PATCH /api/admin/contactos.php?id= */
export const mockActualizarLead = async (id: number, cambios: LeadPatch): Promise<Lead> => {
  await espera();
  const lead = MOCK_LEADS.find((l) => l.id === id);
  if (!lead) throw new ErrorApi("Lead no encontrado.", 404);
  lead.estado = cambios.estado;
  return { ...lead };
};

/** Simula GET /api/admin/usuarios.php */
export const mockListarUsuarios = async (): Promise<UsuarioResumen[]> => {
  await espera();
  return MOCK_USUARIOS;
};
