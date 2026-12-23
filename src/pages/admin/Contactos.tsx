import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Lead, LeadEstado, LeadsFiltros } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { actualizarLead, listarLeads, listarUsuarios } from "@/lib/api/admin-contactos";
import { ErrorApi } from "@/lib/api/admin-servicios";
import {
  ESTADOS_LEAD,
  ESTILO_ESTADO,
  ETIQUETA_ESTADO,
  ETIQUETA_FILTRO_ACCION,
  FILTROS_ACCION,
  esEstadoLead,
  esFiltroAccion,
  formatearFechaLead,
  situacionAccion,
} from "@/lib/leads";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/sonner";
import {
  AlertCircle,
  Building2,
  BellRing,
  Calendar,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Mail,
  Phone,
  RefreshCw,
  Search,
  SearchX,
  UserRound,
  X,
} from "lucide-react";

const TODOS = "todos";
const SIN_RESPONSABLE = "sin";

/** Filtros guardados en la URL: sobreviven a recargar la página y se pueden compartir */
function leerFiltros(params: URLSearchParams): LeadsFiltros {
  const estado = params.get("estado");
  const accion = params.get("accion");
  const responsable = params.get("responsable");
  const pagina = Number(params.get("pagina"));
  const idResponsable = Number(responsable);
  return {
    estado: esEstadoLead(estado) ? estado : undefined,
    responsable:
      responsable === SIN_RESPONSABLE
        ? "sin"
        : Number.isInteger(idResponsable) && idResponsable > 0
          ? idResponsable
          : undefined,
    accion: esFiltroAccion(accion) ? accion : undefined,
    q: (params.get("q") ?? "").slice(0, 100),
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
  };
}

/** Fecha de la próxima acción bajo la fecha de recepción, con aviso si está vencida o es para hoy */
const ProximaAccion: React.FC<{ lead: Lead; hoy: string }> = ({ lead, hoy }) => {
  const situacion = situacionAccion(lead, hoy);
  const color =
    situacion === "vencida" ? "text-rose-700 font-medium" : situacion === "hoy" ? "text-amber-700 font-medium" : "text-slate-600";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={`mt-1.5 flex flex-col gap-1 cursor-help ${color}`}>
          <span className="flex items-center gap-1">
            <CalendarClock className="h-3 w-3 flex-shrink-0" />
            {formatearFechaLead(lead.proxima_accion_fecha)}
          </span>
          {situacion === "vencida" && <Badge className="w-fit bg-rose-600 hover:bg-rose-600 text-white text-[10px] px-1.5 py-0">Vencida</Badge>}
          {situacion === "hoy" && <Badge className="w-fit bg-amber-500 hover:bg-amber-500 text-white text-[10px] px-1.5 py-0">Hoy</Badge>}
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-sm">Próxima acción: {lead.proxima_accion}</TooltipContent>
    </Tooltip>
  );
};

const AdminContactos: React.FC = () => {
  const { user, csrfToken, checkSession } = useAuth();
  const puedeEditar = user?.rol === "admin" || user?.rol === "editor";
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const hayFiltros = Boolean(filtros.estado || filtros.responsable !== undefined || filtros.accion || filtros.q);

  // La búsqueda se escribe aquí y se aplica 400 ms después de dejar de teclear
  const [busqueda, setBusqueda] = useState(filtros.q ?? "");

  /** Cambia filtros en la URL; cualquier cambio de filtro vuelve a la página 1 */
  const cambiar = (cambios: Record<string, string | null>, conservarPagina = false) => {
    setParams(
      (actuales) => {
        const nuevos = new URLSearchParams(actuales);
        for (const [clave, valor] of Object.entries(cambios)) {
          if (valor === null || valor === "") nuevos.delete(clave);
          else nuevos.set(clave, valor);
        }
        if (!conservarPagina) nuevos.delete("pagina");
        return nuevos;
      },
      { replace: true }
    );
  };

  useEffect(() => {
    const limpio = busqueda.trim();
    if (limpio === (filtros.q ?? "")) return;
    const espera = setTimeout(() => cambiar({ q: limpio || null }), 400);
    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda]);

  const leads = useQuery({
    queryKey: ["admin-leads", filtros],
    queryFn: () => listarLeads(filtros),
    placeholderData: keepPreviousData,
    retry: (intentos, error) => !(error instanceof ErrorApi && error.status < 500) && intentos < 2,
  });

  const usuarios = useQuery({
    queryKey: ["admin-usuarios"],
    queryFn: listarUsuarios,
    staleTime: 5 * 60 * 1000,
  });

  // Sesión vencida: avisar y revalidar (ProtectedRoute redirige al login)
  const error401 = [leads.error, usuarios.error].some((e) => e instanceof ErrorApi && e.status === 401);
  useEffect(() => {
    if (!error401) return;
    toast.error("Tu sesión expiró", { description: "Inicia sesión nuevamente para continuar." });
    checkSession();
  }, [error401, checkSession]);

  // Si la página quedó fuera de rango (p. ej. tras cambiar estados con un filtro activo), ir a la última
  const datos = leads.data;
  useEffect(() => {
    if (datos && datos.pagina > datos.paginas) cambiar({ pagina: String(datos.paginas) }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos]);

  const cambioEstado = useMutation({
    mutationFn: ({ id, estado }: { id: number; estado: LeadEstado }) => {
      if (!csrfToken) throw new ErrorApi("No se pudo validar tu sesión. Recarga la página.", 403);
      return actualizarLead(id, { estado }, csrfToken);
    },
    onSuccess: (lead: Lead) => {
      toast.success("Estado actualizado", { description: `${lead.nombre}: ${ETIQUETA_ESTADO[lead.estado]}` });
      queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
    },
    onError: async (error) => {
      if (error instanceof ErrorApi && error.status === 401) {
        toast.error("Tu sesión expiró", { description: "Inicia sesión nuevamente para continuar." });
        await checkSession();
        return;
      }
      toast.error("No se pudo cambiar el estado", {
        description: error instanceof Error ? error.message : "Intenta de nuevo.",
      });
    },
  });

  const limpiarFiltros = () => {
    setBusqueda("");
    setParams(new URLSearchParams(), { replace: true });
  };

  const cargandoPrimeraVez = leads.isPending;
  const errorCarga = leads.isError && !error401 ? leads.error : null;
  const lista = datos?.leads ?? [];
  const desde = datos && datos.total > 0 ? (datos.pagina - 1) * datos.por_pagina + 1 : 0;
  const hasta = datos ? Math.min(datos.pagina * datos.por_pagina, datos.total) : 0;
  const totalBase = datos ? Object.values(datos.por_estado).reduce((a, b) => a + b, 0) : 0;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-lg shadow-sm border">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold text-[#2b358e]">Gestión de Contactos</h1>
            {datos && (
              <Badge variant="secondary" className="font-semibold text-xs">
                {totalBase} {totalBase === 1 ? "registro" : "registros"}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Seguimiento de los prospectos recibidos desde el formulario del sitio.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => leads.refetch()}
          disabled={leads.isFetching}
          className="border-[#0e7734] text-[#0e7734] hover:bg-[#0e7734]/10 transition-colors"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${leads.isFetching ? "animate-spin" : ""}`} />
          Refrescar
        </Button>
      </div>

      {/* Aviso de próximas acciones vencidas o para hoy (solo leads abiertos) */}
      {datos && (datos.acciones.vencidas > 0 || datos.acciones.hoy > 0) && filtros.accion === undefined && (
        <div role="status" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="flex items-center gap-2">
            <BellRing className="h-4 w-4 flex-shrink-0" />
            {[
              datos.acciones.vencidas > 0 &&
                `${datos.acciones.vencidas} ${datos.acciones.vencidas === 1 ? "acción vencida" : "acciones vencidas"}`,
              datos.acciones.hoy > 0 && `${datos.acciones.hoy} para hoy`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex gap-2">
            {datos.acciones.vencidas > 0 && (
              <Button size="sm" variant="outline" className="border-rose-300 bg-white" onClick={() => cambiar({ accion: "vencida" })}>
                Ver vencidas
              </Button>
            )}
            {datos.acciones.hoy > 0 && (
              <Button size="sm" variant="outline" className="border-rose-300 bg-white" onClick={() => cambiar({ accion: "hoy" })}>
                Ver las de hoy
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-lg border shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Buscar contactos"
              placeholder="Buscar por nombre, empresa, correo o teléfono"
              value={busqueda}
              maxLength={100}
              onChange={(e) => setBusqueda(e.target.value)}
              className="pl-9"
            />
          </div>
          {hayFiltros && (
            <Button variant="ghost" onClick={limpiarFiltros} className="text-slate-600">
              <X className="h-4 w-4 mr-1" />
              Limpiar filtros
            </Button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select value={filtros.estado ?? TODOS} onValueChange={(v) => cambiar({ estado: v === TODOS ? null : v })}>
            <SelectTrigger aria-label="Filtrar por estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los estados</SelectItem>
              {ESTADOS_LEAD.map((estado) => (
                <SelectItem key={estado} value={estado}>
                  {ETIQUETA_ESTADO[estado]}
                  {datos ? ` (${datos.por_estado[estado]})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filtros.responsable === undefined ? TODOS : String(filtros.responsable)}
            onValueChange={(v) => cambiar({ responsable: v === TODOS ? null : v })}
          >
            <SelectTrigger aria-label="Filtrar por responsable">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos los responsables</SelectItem>
              <SelectItem value={SIN_RESPONSABLE}>Sin asignar</SelectItem>
              {/* Si el usuario filtrado ya no existe, se muestra igual para poder quitar el filtro */}
              {typeof filtros.responsable === "number" &&
                !usuarios.data?.some((u) => u.id === filtros.responsable) && (
                  <SelectItem value={String(filtros.responsable)}>Usuario #{filtros.responsable}</SelectItem>
                )}
              {usuarios.data?.map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.nombre}{u.activo ? "" : " (desactivado)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filtros.accion ?? TODOS} onValueChange={(v) => cambiar({ accion: v === TODOS ? null : v })}>
            <SelectTrigger aria-label="Filtrar por próxima acción">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Cualquier próxima acción</SelectItem>
              {FILTROS_ACCION.map((accion) => (
                <SelectItem key={accion} value={accion}>
                  {ETIQUETA_FILTRO_ACCION[accion]}
                  {datos && accion === "vencida" ? ` (${datos.acciones.vencidas})` : ""}
                  {datos && accion === "hoy" ? ` (${datos.acciones.hoy})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Cargando */}
      {cargandoPrimeraVez && (
        <div className="bg-white rounded-lg border shadow-sm p-4 space-y-3" aria-label="Cargando contactos">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-10 w-1/4" />
              <Skeleton className="h-10 w-1/6" />
              <Skeleton className="h-10 w-1/6" />
              <Skeleton className="h-10 w-1/6" />
              <Skeleton className="h-10 w-1/6" />
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {errorCarga && (
        <div className="bg-white rounded-lg border border-destructive/30 p-8 shadow-sm text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">No se pudieron cargar los contactos</h2>
            <p className="text-sm text-muted-foreground mt-1">
              {errorCarga instanceof Error ? errorCarga.message : "Error inesperado."}
            </p>
          </div>
          <div className="flex justify-center gap-2">
            {hayFiltros && (
              <Button variant="outline" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            )}
            <Button onClick={() => leads.refetch()} className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white">
              <RefreshCw className="h-4 w-4 mr-2" />
              Reintentar
            </Button>
          </div>
        </div>
      )}

      {/* Vacío: sin leads en la base, o ninguno coincide con los filtros */}
      {!errorCarga && datos && lista.length === 0 && (
        <div className="bg-white rounded-lg border p-12 shadow-sm text-center max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            {hayFiltros ? <SearchX className="h-6 w-6" /> : <Inbox className="h-6 w-6" />}
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">
              {hayFiltros ? "Ningún contacto coincide con los filtros" : "No hay contactos registrados"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {hayFiltros
                ? "Prueba con otra búsqueda o quita los filtros."
                : "Cuando un prospecto envíe un mensaje a través del formulario público, aparecerá aquí."}
            </p>
          </div>
          {hayFiltros && (
            <Button variant="outline" onClick={limpiarFiltros}>
              <X className="h-4 w-4 mr-1" />
              Limpiar filtros
            </Button>
          )}
        </div>
      )}

      {/* Tabla */}
      {!errorCarga && datos && lista.length > 0 && (
        <div
          className={`bg-white rounded-lg border shadow-sm overflow-hidden transition-opacity ${
            leads.isPlaceholderData ? "opacity-60" : ""
          }`}
        >
          <div className="relative w-full overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 border-b">
                <TableRow>
                  <TableHead className="min-w-[200px]">Prospecto</TableHead>
                  <TableHead className="min-w-[200px]">Solicitud</TableHead>
                  <TableHead className="w-[180px]">Estado y responsable</TableHead>
                  <TableHead className="w-[140px]">Fecha y próxima acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((lead) => {
                  const guardando = cambioEstado.isPending && cambioEstado.variables?.id === lead.id;
                  return (
                    <TableRow key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="align-top py-3.5">
                        <Link
                          to={`/admin/contactos/${lead.id}`}
                          state={{ desde: location.search }}
                          className="block font-semibold text-[#2b358e] hover:underline break-words max-w-[240px]"
                        >
                          {lead.nombre}
                        </Link>
                        {lead.empresa && (
                          <div className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                            <Building2 className="h-3 w-3 flex-shrink-0 text-slate-400" />
                            <span className="truncate max-w-[200px]">{lead.empresa}</span>
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Mail className="h-3 w-3 flex-shrink-0 text-slate-400" />
                          <a href={`mailto:${lead.email}`} className="hover:underline text-slate-600 truncate max-w-[200px]">
                            {lead.email}
                          </a>
                        </div>
                        {lead.telefono && (
                          <div className="text-xs flex items-center gap-1 mt-0.5 whitespace-nowrap">
                            <Phone className="h-3 w-3 flex-shrink-0 text-slate-400" />
                            <a href={`tel:${lead.telefono}`} className="hover:underline text-slate-600">
                              {lead.telefono}
                            </a>
                          </div>
                        )}
                      </TableCell>

                      {/* Solicitud: servicio de interés y mensaje del formulario */}
                      <TableCell className="align-top py-3.5 text-sm">
                        <div className="max-w-[260px] space-y-1">
                          {lead.servicio_interes !== null ? (
                            <span className="text-xs font-medium leading-snug text-slate-700 line-clamp-2" title={lead.servicio_titulo ?? undefined}>
                              {lead.servicio_titulo ?? `Servicio #${lead.servicio_interes}`}
                            </span>
                          ) : (
                            <span className="block text-muted-foreground italic text-xs">General / No especificado</span>
                          )}
                          {lead.mensaje ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="truncate block text-xs text-slate-600 cursor-help underline decoration-dotted decoration-slate-300 underline-offset-2">
                                  {lead.mensaje}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent className="max-w-md p-3 text-sm whitespace-pre-wrap">{lead.mensaje}</TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className="block text-xs text-muted-foreground">Sin mensaje</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="align-top py-3">
                        {puedeEditar ? (
                          <Select
                            value={lead.estado}
                            disabled={guardando}
                            onValueChange={(v) => {
                              if (esEstadoLead(v) && v !== lead.estado) cambioEstado.mutate({ id: lead.id, estado: v });
                            }}
                          >
                            <SelectTrigger
                              aria-label={`Estado de ${lead.nombre}`}
                              className={`h-8 w-[150px] text-xs font-medium border ${ESTILO_ESTADO[lead.estado]}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ESTADOS_LEAD.map((estado) => (
                                <SelectItem key={estado} value={estado} className="text-xs">
                                  {ETIQUETA_ESTADO[estado]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className={`text-xs font-medium border ${ESTILO_ESTADO[lead.estado]}`}>
                            {ETIQUETA_ESTADO[lead.estado]}
                          </Badge>
                        )}
                        <div className="mt-1.5 text-xs">
                          {lead.responsable_nombre ? (
                            <div className="flex items-center gap-1 text-slate-700">
                              <UserRound className="h-3 w-3 flex-shrink-0 text-slate-400" />
                              <span className="truncate max-w-[140px]">{lead.responsable_nombre}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground italic">Sin asignar</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="align-top py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                        <div className="flex items-center gap-1" title="Fecha de recepción">
                          <Calendar className="h-3 w-3 text-slate-400 flex-shrink-0" />
                          <span>{formatearFechaLead(lead.fecha_registro)}</span>
                        </div>
                        {lead.proxima_accion_fecha && (
                          <ProximaAccion lead={lead} hoy={datos.hoy} />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Paginación */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t bg-slate-50/60 px-4 py-3 text-sm">
            <p className="text-muted-foreground">
              {`Mostrando ${desde}–${hasta} de ${datos.total}${hayFiltros ? " (filtrados)" : ""}`}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={datos.pagina <= 1 || leads.isFetching}
                onClick={() => cambiar({ pagina: datos.pagina - 1 > 1 ? String(datos.pagina - 1) : null }, true)}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Anterior
              </Button>
              <span className="text-slate-600 whitespace-nowrap">
                Página {datos.pagina} de {datos.paginas}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={datos.pagina >= datos.paginas || leads.isFetching}
                onClick={() => cambiar({ pagina: String(datos.pagina + 1) }, true)}
              >
                Siguiente
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminContactos;
