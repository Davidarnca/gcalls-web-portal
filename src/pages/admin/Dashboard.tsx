import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { listarLeads } from "@/lib/api/admin-contactos";
import { listarCotizaciones } from "@/lib/api/admin-cotizaciones";
import { listarServiciosAdmin } from "@/lib/api/admin-servicios";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, FileText, Briefcase } from "lucide-react";

/** Resumen real de contactos: total, nuevos y próximas acciones vencidas o para hoy (solo leads abiertos) */
const TarjetaContactos: React.FC = () => {
  const resumen = useQuery({
    queryKey: ["admin-leads", { por_pagina: 10 }],
    queryFn: () => listarLeads({ por_pagina: 10 }),
    retry: false,
  });
  const datos = resumen.data;
  const total = datos ? Object.values(datos.por_estado).reduce((a, b) => a + b, 0) : null;

  return (
    <Card className="border-t-4 border-t-[#0e7734] shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-slate-600">Contactos</CardTitle>
        <Users className="h-4 w-4 text-[#0e7734]" />
      </CardHeader>
      <CardContent>
        {resumen.isPending ? (
          <div className="h-8 w-16 rounded bg-slate-100 animate-pulse" aria-label="Cargando resumen" />
        ) : datos && total !== null ? (
          <>
            <Link to="/admin/contactos" className="text-2xl font-bold text-slate-800 hover:underline">
              {total}
            </Link>
            <p className="text-xs text-muted-foreground mt-1">
              {datos.por_estado.nuevo} {datos.por_estado.nuevo === 1 ? "nuevo" : "nuevos"} sin gestionar
            </p>
            {(datos.acciones.vencidas > 0 || datos.acciones.hoy > 0) && (
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium">
                {datos.acciones.vencidas > 0 && (
                  <Link to="/admin/contactos?accion=vencida" className="text-rose-700 hover:underline">
                    {datos.acciones.vencidas} {datos.acciones.vencidas === 1 ? "acción vencida" : "acciones vencidas"}
                  </Link>
                )}
                {datos.acciones.hoy > 0 && (
                  <Link to="/admin/contactos?accion=hoy" className="text-amber-700 hover:underline">
                    {datos.acciones.hoy} para hoy
                  </Link>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="text-2xl font-bold text-slate-400">--</div>
            <p className="text-xs text-muted-foreground mt-1">No se pudo cargar el resumen</p>
          </>
        )}
      </CardContent>
    </Card>
  );
};

/** Resumen real de cotizaciones: total, borradores, enviadas vigentes, vencidas y aceptadas */
const TarjetaCotizaciones: React.FC = () => {
  const resumen = useQuery({
    queryKey: ["admin-cotizaciones", { resumen: true }],
    queryFn: () => listarCotizaciones({}),
    retry: false,
  });
  const c = resumen.data?.conteos;
  const total = c ? Object.values(c).reduce((a, b) => a + b, 0) : null;

  return (
    <Card className="border-t-4 border-t-[#e84e1b] shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-slate-600">Cotizaciones</CardTitle>
        <FileText className="h-4 w-4 text-[#e84e1b]" />
      </CardHeader>
      <CardContent>
        {resumen.isPending ? (
          <div className="h-8 w-16 rounded bg-slate-100 animate-pulse" aria-label="Cargando resumen de cotizaciones" />
        ) : c && total !== null ? (
          <>
            <Link to="/admin/cotizaciones" className="text-2xl font-bold text-slate-800 hover:underline">
              {total}
            </Link>
            <p className="text-xs text-muted-foreground mt-1">
              {c.borrador} en borrador · {c.enviada} {c.enviada === 1 ? "enviada vigente" : "enviadas vigentes"} · {c.aceptada}{" "}
              {c.aceptada === 1 ? "aceptada" : "aceptadas"}
            </p>
            {c.vencida > 0 && (
              <Link to="/admin/cotizaciones?estado=vencida" className="mt-2 inline-block text-xs font-medium text-amber-700 hover:underline">
                {c.vencida} {c.vencida === 1 ? "vencida sin respuesta" : "vencidas sin respuesta"}
              </Link>
            )}
          </>
        ) : (
          <>
            <div className="text-2xl font-bold text-slate-400">--</div>
            <p className="text-xs text-muted-foreground mt-1">No se pudo cargar el resumen</p>
          </>
        )}
      </CardContent>
    </Card>
  );
};

/** Resumen real de servicios: cuántos están publicados en el sitio */
const TarjetaServicios: React.FC = () => {
  const resumen = useQuery({
    queryKey: ["admin-servicios", { resumen: true }],
    queryFn: listarServiciosAdmin,
    retry: false,
  });
  const servicios = resumen.data;
  const publicados = servicios ? servicios.filter((s) => s.activo).length : null;

  return (
    <Card className="border-t-4 border-t-[#2b358e] shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-slate-600">Servicios</CardTitle>
        <Briefcase className="h-4 w-4 text-[#2b358e]" />
      </CardHeader>
      <CardContent>
        {resumen.isPending ? (
          <div className="h-8 w-16 rounded bg-slate-100 animate-pulse" aria-label="Cargando resumen de servicios" />
        ) : servicios && publicados !== null ? (
          <>
            <Link to="/admin/servicios" className="text-2xl font-bold text-slate-800 hover:underline">
              {publicados}
            </Link>
            <p className="text-xs text-muted-foreground mt-1">
              {publicados} de {servicios.length} {publicados === 1 ? "publicado" : "publicados"} en el sitio
            </p>
          </>
        ) : (
          <>
            <div className="text-2xl font-bold text-slate-400">--</div>
            <p className="text-xs text-muted-foreground mt-1">No se pudo cargar el resumen</p>
          </>
        )}
      </CardContent>
    </Card>
  );
};

const Dashboard = () => {
  return (
    <div className="p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Encabezado */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-lg shadow-sm border">
          <div>
            <h1 className="text-3xl font-bold text-[#2b358e]">Dashboard</h1>
            <p className="text-muted-foreground mt-1">Bienvenido al panel administrativo de G-Calls.</p>
          </div>
        </header>

        {/* Descripción */}
        <section className="bg-white p-6 rounded-lg shadow-sm border">
          <p className="text-slate-600">
            Desde este panel gestionas los contactos que llegan por el formulario del sitio, preparas y envías
            cotizaciones, decides qué servicios se publican y editas los textos e imágenes de cada sección.
          </p>
        </section>

        {/* Tarjetas de resumen con datos reales */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <TarjetaContactos />
          <TarjetaServicios />
          <TarjetaCotizaciones />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
