import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CotizacionesFiltros } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { listarCotizaciones } from "@/lib/api/admin-cotizaciones";
import { ErrorApi } from "@/lib/api/admin-servicios";
import { formatearFechaLead } from "@/lib/leads";
import {
  ESTILO_ESTADO_COTIZACION,
  ETIQUETA_ESTADO_COTIZACION,
  ETIQUETA_FILTRO_COTIZACION,
  FILTROS_ESTADO_COTIZACION,
  esFiltroEstadoCotizacion,
  estadoVisible,
  formatearCOP,
  formatearDia,
} from "@/lib/cotizaciones";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { AlertCircle, ChevronLeft, ChevronRight, FileText, RefreshCw, Search, SearchX, X } from "lucide-react";

/** Filtros guardados en la URL: sobreviven a recargar la página y se pueden compartir */
function leerFiltros(params: URLSearchParams): CotizacionesFiltros {
  const estado = params.get("estado");
  const pagina = Number(params.get("pagina"));
  return {
    estado: esFiltroEstadoCotizacion(estado) ? estado : undefined,
    q: params.get("q")?.trim() || undefined,
    pagina: Number.isInteger(pagina) && pagina > 1 ? pagina : 1,
  };
}

const AdminCotizaciones: React.FC = () => {
  const { checkSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const hayFiltros = Boolean(filtros.estado || filtros.q);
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

  const consulta = useQuery({
    queryKey: ["admin-cotizaciones", filtros],
    queryFn: () => listarCotizaciones(filtros),
    placeholderData: keepPreviousData,
    retry: (intentos, error) => !(error instanceof ErrorApi && error.status < 500) && intentos < 2,
  });

  const error401 = consulta.error instanceof ErrorApi && consulta.error.status === 401;
  useEffect(() => {
    if (!error401) return;
    toast.error("Tu sesión expiró", { description: "Inicia sesión nuevamente para continuar." });
    checkSession();
  }, [error401, checkSession]);

  const datos = consulta.data;
  useEffect(() => {
    if (datos && datos.pagina > datos.paginas) cambiar({ pagina: String(datos.paginas) }, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos]);

  const limpiarFiltros = () => {
    setBusqueda("");
    setParams(new URLSearchParams(), { replace: true });
  };

  const lista = datos?.cotizaciones ?? [];
  const totalBase = datos ? Object.values(datos.conteos).reduce((a, b) => a + b, 0) : 0;
  const desde = datos && datos.total > 0 ? (datos.pagina - 1) * datos.por_pagina + 1 : 0;
  const hasta = datos ? Math.min(datos.pagina * datos.por_pagina, datos.total) : 0;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-lg shadow-sm border">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-bold text-[#2b358e]">Cotizaciones</h1>
            {datos && (
              <Badge variant="secondary" className="font-semibold text-xs">
                {totalBase} {totalBase === 1 ? "cotización" : "cotizaciones"}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Todas las cotizaciones. Para crear una nueva, entra a la ficha del contacto.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => consulta.refetch()}
          disabled={consulta.isFetching}
          className="border-[#0e7734] text-[#0e7734] hover:bg-[#0e7734]/10 transition-colors"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${consulta.isFetching ? "animate-spin" : ""}`} />
          Refrescar
        </Button>
      </div>

      {/* Filtros */}
      <div className="bg-white rounded-lg border shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Buscar cotizaciones"
              placeholder="Buscar por código, contacto o empresa"
              value={busqueda}
              maxLength={100}
              onChange={(e) => setBusqueda(e.target.value)}
              className="pl-9"
            />
          </div>
          {hayFiltros && (
            <Button variant="ghost" onClick={limpiarFiltros} className="text-slate-600">
              <X className="h-4 w-4 mr-1" />
              Quitar filtros
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          <Button
            size="sm"
            variant={filtros.estado ? "outline" : "default"}
            aria-pressed={!filtros.estado}
            onClick={() => cambiar({ estado: null })}
            className={filtros.estado ? "" : "bg-[#2b358e] hover:bg-[#2b358e]/90 text-white"}
          >
            Todas{datos ? ` (${totalBase})` : ""}
          </Button>
          {FILTROS_ESTADO_COTIZACION.map((estado) => {
            const activo = filtros.estado === estado;
            return (
              <Button
                key={estado}
                size="sm"
                variant={activo ? "default" : "outline"}
                aria-pressed={activo}
                onClick={() => cambiar({ estado: activo ? null : estado })}
                className={activo ? "bg-[#2b358e] hover:bg-[#2b358e]/90 text-white" : ""}
              >
                {ETIQUETA_FILTRO_COTIZACION[estado]}
                {datos ? ` (${datos.conteos[estado]})` : ""}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Contenido */}
      {consulta.isPending ? (
        <div className="bg-white rounded-lg border shadow-sm p-4 space-y-3" aria-label="Cargando cotizaciones">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : consulta.isError && !error401 ? (
        <div className="bg-white rounded-lg border border-destructive/30 p-8 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <p className="font-semibold text-slate-800">No se pudieron cargar las cotizaciones</p>
            <p className="text-sm text-muted-foreground mt-1">
              {consulta.error instanceof Error ? consulta.error.message : "Intenta de nuevo."}
            </p>
          </div>
          <Button onClick={() => consulta.refetch()} className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white">
            <RefreshCw className="h-4 w-4 mr-2" />
            Reintentar
          </Button>
        </div>
      ) : lista.length === 0 ? (
        <div className="bg-white rounded-lg border p-12 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            {hayFiltros ? <SearchX className="h-6 w-6" /> : <FileText className="h-6 w-6" />}
          </div>
          <p className="font-semibold text-slate-800">
            {hayFiltros ? "Ninguna cotización coincide con los filtros" : "Todavía no hay cotizaciones"}
          </p>
          <p className="text-sm text-muted-foreground">
            {hayFiltros ? "Prueba con otra búsqueda o quita los filtros." : "Se crean desde la ficha de cada contacto."}
          </p>
          {hayFiltros ? (
            <Button variant="outline" onClick={limpiarFiltros}>Quitar filtros</Button>
          ) : (
            <Button asChild variant="outline"><Link to="/admin/contactos">Ir a contactos</Link></Button>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-lg border shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50 border-b">
                <TableRow>
                  <TableHead className="min-w-[160px]">Cotización</TableHead>
                  <TableHead className="min-w-[200px]">Contacto</TableHead>
                  <TableHead className="w-[140px] text-right">Total</TableHead>
                  <TableHead className="w-[170px]">Fechas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((c) => {
                  const visible = estadoVisible(c);
                  return (
                    <TableRow key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="align-top py-3.5">
                        <Link to={`/admin/cotizaciones/${c.id}`} className="font-semibold text-[#2b358e] hover:underline">
                          {c.codigo}
                        </Link>
                        <div className="mt-1">
                          <Badge variant="outline" className={ESTILO_ESTADO_COTIZACION[visible]}>
                            {ETIQUETA_ESTADO_COTIZACION[visible]}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="align-top py-3.5 text-sm">
                        <Link to={`/admin/contactos/${c.lead.id}`} className="font-medium text-slate-800 hover:underline">
                          {c.lead.nombre}
                        </Link>
                        {c.lead.empresa && <p className="text-muted-foreground">{c.lead.empresa}</p>}
                        <p className="text-xs text-muted-foreground mt-0.5">{c.autor ?? "Usuario eliminado"}</p>
                      </TableCell>
                      <TableCell className="align-top py-3.5 text-right font-medium text-slate-800 whitespace-nowrap">
                        {formatearCOP(c.total)}
                      </TableCell>
                      <TableCell className="align-top py-3.5 text-xs text-muted-foreground whitespace-nowrap space-y-0.5">
                        <p>Creada {formatearFechaLead(c.fecha_creacion)}</p>
                        {c.fecha_envio && <p>Enviada {formatearDia(c.fecha_envio)}</p>}
                        {c.valida_hasta && c.estado === "enviada" && (
                          <p className={c.vencida ? "text-amber-700 font-medium" : ""}>
                            {c.vencida ? "Venció" : "Válida hasta"} {formatearDia(c.valida_hasta)}
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {datos && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
              <p>
                {desde}–{hasta} de {datos.total}
              </p>
              {datos.paginas > 1 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={datos.pagina <= 1 || consulta.isFetching}
                    onClick={() => cambiar({ pagina: datos.pagina - 1 > 1 ? String(datos.pagina - 1) : null }, true)}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span>
                    Página {datos.pagina} de {datos.paginas}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={datos.pagina >= datos.paginas || consulta.isFetching}
                    onClick={() => cambiar({ pagina: String(datos.pagina + 1) }, true)}
                    aria-label="Página siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminCotizaciones;
