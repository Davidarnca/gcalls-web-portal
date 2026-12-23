import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Lead, LeadFichaData, LeadPatch, UsuarioResumen } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import { actualizarLead, agregarNota, eliminarLead, listarUsuarios, obtenerLead } from "@/lib/api/admin-contactos";
import { ErrorApi } from "@/lib/api/admin-servicios";
import {
  ESTADOS_LEAD,
  ESTILO_ESTADO,
  ETIQUETA_ESTADO,
  describirCambio,
  esEstadoLead,
  formatearFechaLead,
  situacionAccion,
} from "@/lib/leads";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ESTILO_ESTADO_COTIZACION, ETIQUETA_ESTADO_COTIZACION, estadoVisible, formatearCOP, formatearDia } from "@/lib/cotizaciones";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CalendarClock,
  FileText,
  Plus,
  History,
  Lock,
  Mail,
  MessageSquareText,
  Phone,
  RefreshCw,
  Save,
  SearchX,
  StickyNote,
  Tag,
  Trash2,
  X,
} from "lucide-react";

const SIN_RESPONSABLE = "sin";
const NOTA_MAX = 2000;

/** Reglas de la próxima acción (= leads_validar_patch en PHP; el servidor decide) */
const esquemaAccion = z
  .object({
    proxima_accion: z
      .string()
      .max(200, "Máximo 200 caracteres.")
      .refine((v) => !/[\r\n]/.test(v), "Debe ser una sola línea."),
    proxima_accion_fecha: z.string(),
  })
  .superRefine((v, ctx) => {
    const texto = v.proxima_accion.trim();
    const fecha = v.proxima_accion_fecha;
    if (fecha) {
      const anio = Number(fecha.slice(0, 4));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || anio < 2000 || anio > 2100) {
        ctx.addIssue({ code: "custom", path: ["proxima_accion_fecha"], message: "Fecha no válida." });
        return;
      }
    }
    if (texto && !fecha) {
      ctx.addIssue({ code: "custom", path: ["proxima_accion_fecha"], message: "Indica la fecha de la próxima acción." });
    }
    if (!texto && fecha) {
      ctx.addIssue({ code: "custom", path: ["proxima_accion"], message: "Escribe qué hay que hacer." });
    }
  });
type FormAccion = z.infer<typeof esquemaAccion>;

const esquemaNota = z.object({
  texto: z
    .string()
    .refine((v) => v.trim() !== "", "Escribe la nota.")
    .refine((v) => v.trim().length <= NOTA_MAX, `Máximo ${NOTA_MAX} caracteres.`),
});
type FormNota = z.infer<typeof esquemaNota>;

/** Mensaje de un error de la API para mostrar en un aviso */
const mensajeError = (error: unknown) => (error instanceof Error ? error.message : "Intenta de nuevo.");

const ContactoDetalle: React.FC = () => {
  const { id } = useParams();
  const leadId = Number(id);
  const idValido = Number.isInteger(leadId) && leadId > 0;
  const location = useLocation();
  // Vuelve al listado con los mismos filtros con los que se abrió la ficha
  const desde = (location.state as { desde?: string } | null)?.desde ?? "";
  const volver = `/admin/contactos${desde}`;

  const { user, csrfToken, checkSession } = useAuth();
  const puedeEditar = user?.rol === "admin" || user?.rol === "editor";
  const puedeEliminar = user?.rol === "admin";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clave = ["admin-lead", leadId] as const;

  const ficha = useQuery({
    queryKey: clave,
    queryFn: () => obtenerLead(leadId),
    enabled: idValido,
    retry: (intentos, error) => !(error instanceof ErrorApi && error.status < 500) && intentos < 2,
  });
  const usuarios = useQuery({ queryKey: ["admin-usuarios"], queryFn: listarUsuarios, staleTime: 5 * 60 * 1000 });

  const sesionVencida = async () => {
    toast.error("Tu sesión expiró", { description: "Inicia sesión nuevamente para continuar." });
    await checkSession();
  };

  const error401 = [ficha.error, usuarios.error].some((e) => e instanceof ErrorApi && e.status === 401);
  useEffect(() => {
    if (error401) sesionVencida();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error401]);

  /** Actualiza la ficha en caché, recarga el historial (el servidor acaba de anotar el cambio) y marca el listado */
  const aplicarLead = (lead: Lead) => {
    queryClient.setQueryData<LeadFichaData>(clave, (prev) => (prev ? { ...prev, lead } : prev));
    queryClient.invalidateQueries({ queryKey: clave });
    queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
  };

  const actualizar = useMutation({
    mutationFn: (cambios: LeadPatch) => {
      if (!csrfToken) throw new ErrorApi("No se pudo validar tu sesión. Recarga la página.", 403);
      return actualizarLead(leadId, cambios, csrfToken);
    },
  });

  const guardar = (cambios: LeadPatch, aviso: string, alFallar?: (error: ErrorApi) => void) =>
    actualizar.mutate(cambios, {
      onSuccess: (lead) => {
        aplicarLead(lead);
        toast.success(aviso);
      },
      onError: (error) => {
        if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
        if (error instanceof ErrorApi && error.status === 400 && error.errors && alFallar) return alFallar(error);
        toast.error("No se pudieron guardar los cambios", { description: mensajeError(error) });
      },
    });

  // ── Próxima acción ─────────────────────────────────────────────────────────
  const formAccion = useForm<FormAccion>({
    resolver: zodResolver(esquemaAccion),
    defaultValues: { proxima_accion: "", proxima_accion_fecha: "" },
  });
  const lead = ficha.data?.lead;
  useEffect(() => {
    if (lead) {
      formAccion.reset({ proxima_accion: lead.proxima_accion ?? "", proxima_accion_fecha: lead.proxima_accion_fecha ?? "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead?.proxima_accion, lead?.proxima_accion_fecha]);

  const erroresServidorAccion = (error: ErrorApi) => {
    for (const campo of ["proxima_accion", "proxima_accion_fecha"] as const) {
      const mensaje = error.errors?.[campo];
      if (mensaje) formAccion.setError(campo, { type: "server", message: mensaje });
    }
    toast.error("Revisa los campos marcados");
  };

  const guardarAccion = (datos: FormAccion) => {
    const texto = datos.proxima_accion.trim();
    guardar(
      { proxima_accion: texto || null, proxima_accion_fecha: datos.proxima_accion_fecha || null },
      texto ? "Próxima acción guardada" : "Próxima acción quitada",
      erroresServidorAccion
    );
  };

  // ── Notas ──────────────────────────────────────────────────────────────────
  const formNota = useForm<FormNota>({ resolver: zodResolver(esquemaNota), defaultValues: { texto: "" } });
  const textoNota = formNota.watch("texto");
  const nuevaNota = useMutation({
    mutationFn: (texto: string) => {
      if (!csrfToken) throw new ErrorApi("No se pudo validar tu sesión. Recarga la página.", 403);
      return agregarNota(leadId, texto, csrfToken);
    },
    onSuccess: (nota) => {
      queryClient.setQueryData<LeadFichaData>(clave, (prev) => (prev ? { ...prev, notas: [nota, ...prev.notas] } : prev));
      formNota.reset({ texto: "" });
      toast.success("Nota agregada");
    },
    onError: (error) => {
      if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
      if (error instanceof ErrorApi && error.errors?.texto) {
        formNota.setError("texto", { type: "server", message: error.errors.texto });
        return;
      }
      toast.error("No se pudo agregar la nota", { description: mensajeError(error) });
    },
  });

  // ── Eliminar (solo admin; el servidor lo vuelve a comprobar) ───────────────
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const borrar = useMutation({
    mutationFn: () => {
      if (!csrfToken) throw new ErrorApi("No se pudo validar tu sesión. Recarga la página.", 403);
      return eliminarLead(leadId, csrfToken);
    },
    onSuccess: () => {
      toast.success("Contacto eliminado");
      queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
      navigate(volver, { replace: true });
      queryClient.removeQueries({ queryKey: clave });
    },
    onError: (error) => {
      setConfirmandoBorrado(false);
      if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
      if (error instanceof ErrorApi && error.status === 404) {
        toast.info("Este contacto ya no existe");
        queryClient.invalidateQueries({ queryKey: ["admin-leads"] });
        navigate(volver, { replace: true });
        return;
      }
      toast.error("No se pudo eliminar el contacto", { description: mensajeError(error) });
    },
  });

  // ── Estados de la página ───────────────────────────────────────────────────
  const noEncontrado = !idValido || (ficha.error instanceof ErrorApi && ficha.error.status === 404);

  if (noEncontrado) {
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto">
        <div className="bg-white rounded-lg border p-12 shadow-sm text-center max-w-md mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <SearchX className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-800">Contacto no encontrado</h1>
            <p className="text-sm text-muted-foreground mt-1">Puede que el enlace esté mal escrito o que el contacto ya no exista.</p>
          </div>
          <Button asChild variant="outline">
            <Link to={volver}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Volver a contactos
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  if (ficha.isPending) {
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6" aria-label="Cargando contacto">
        <Skeleton className="h-28 w-full" />
        <div className="grid lg:grid-cols-3 gap-6">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  if (ficha.isError || !ficha.data || !lead) {
    if (error401) return null;
    return (
      <div className="p-4 md:p-8 max-w-6xl mx-auto">
        <div className="bg-white rounded-lg border border-destructive/30 p-8 shadow-sm text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-800">No se pudo cargar el contacto</h1>
            <p className="text-sm text-muted-foreground mt-1">{mensajeError(ficha.error)}</p>
          </div>
          <div className="flex justify-center gap-2">
            <Button asChild variant="outline">
              <Link to={volver}>Volver a contactos</Link>
            </Button>
            <Button onClick={() => ficha.refetch()} className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white">
              <RefreshCw className="h-4 w-4 mr-2" />
              Reintentar
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { notas, historial, hoy } = ficha.data;
  const cotizaciones = ficha.data.cotizaciones ?? [];
  const situacion = situacionAccion(lead, hoy);
  const asignables: UsuarioResumen[] = (usuarios.data ?? []).filter((u) => u.activo && (u.rol === "admin" || u.rol === "editor"));
  const responsableFueraDeLista = lead.responsable_id !== null && !asignables.some((u) => u.id === lead.responsable_id);
  const guardandoAccion = actualizar.isPending && actualizar.variables && "proxima_accion" in actualizar.variables;
  const erroresAccion = formAccion.formState.errors;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Encabezado */}
      <div className="bg-white p-6 rounded-lg shadow-sm border space-y-3">
        <Link to={volver} className="inline-flex items-center text-sm text-[#2b358e] hover:underline">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Contactos
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-[#2b358e] break-words">{lead.nombre}</h1>
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              Recibido el {formatearFechaLead(lead.fecha_registro)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className={`text-xs font-medium border ${ESTILO_ESTADO[lead.estado]}`}>
              {ETIQUETA_ESTADO[lead.estado]}
            </Badge>
            {situacion === "vencida" && <Badge className="bg-rose-600 hover:bg-rose-600 text-white text-xs">Acción vencida</Badge>}
            {situacion === "hoy" && <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-xs">Acción para hoy</Badge>}
            {puedeEliminar && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setConfirmandoBorrado(true)}
                className="h-6 px-2 text-xs text-rose-700 border-rose-200 hover:bg-rose-50 hover:text-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Eliminar contacto
              </Button>
            )}
          </div>
        </div>
      </div>

      {!puedeEditar && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <Lock className="h-4 w-4 mt-0.5 flex-shrink-0" />
          Tu rol solo permite consultar este contacto.
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Datos del formulario */}
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-slate-800">Datos del prospecto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
                <div>
                  <dt className="text-xs text-muted-foreground flex items-center gap-1"><Building2 className="h-3.5 w-3.5" />Empresa</dt>
                  <dd className="text-slate-800 break-words">{lead.empresa ?? <span className="italic text-muted-foreground">Sin empresa</span>}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3.5 w-3.5" />Correo</dt>
                  <dd className="break-all">
                    <a href={`mailto:${lead.email}`} className="text-[#2b358e] hover:underline">{lead.email}</a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3.5 w-3.5" />Teléfono</dt>
                  <dd>
                    {lead.telefono ? (
                      <a href={`tel:${lead.telefono}`} className="text-[#2b358e] hover:underline whitespace-nowrap">{lead.telefono}</a>
                    ) : (
                      <span className="italic text-muted-foreground">Sin teléfono</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground flex items-center gap-1"><Tag className="h-3.5 w-3.5" />Servicio de interés</dt>
                  <dd className="text-slate-800">
                    {lead.servicio_interes !== null
                      ? lead.servicio_titulo ?? `Servicio #${lead.servicio_interes}`
                      : <span className="italic text-muted-foreground">General / No especificado</span>}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="text-xs text-muted-foreground flex items-center gap-1 mb-1"><MessageSquareText className="h-3.5 w-3.5" />Mensaje</p>
                {lead.mensaje ? (
                  <p className="whitespace-pre-wrap break-words rounded-md bg-slate-50 border p-3 text-slate-700">{lead.mensaje}</p>
                ) : (
                  <p className="italic text-muted-foreground">Sin mensaje</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Notas */}
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-slate-800 flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-[#0e7734]" />
                Notas de seguimiento
                <Badge variant="secondary" className="text-xs">{notas.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {puedeEditar && (
                <form onSubmit={formNota.handleSubmit((d) => nuevaNota.mutate(d.texto.trim()))} className="space-y-2" noValidate>
                  <Label htmlFor="nota" className="sr-only">Nueva nota</Label>
                  <Textarea
                    id="nota"
                    rows={3}
                    placeholder="Ej.: Llamé y pidió la propuesta por correo antes del viernes."
                    aria-invalid={Boolean(formNota.formState.errors.texto)}
                    {...formNota.register("texto")}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <p className={`text-xs ${formNota.formState.errors.texto ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                      {formNota.formState.errors.texto?.message ?? `${textoNota.trim().length} / ${NOTA_MAX}`}
                    </p>
                    <Button type="submit" size="sm" disabled={nuevaNota.isPending} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
                      {nuevaNota.isPending ? "Guardando..." : "Agregar nota"}
                    </Button>
                  </div>
                </form>
              )}
              {notas.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">Todavía no hay notas.</p>
              ) : (
                <ul className="space-y-3" aria-label="Notas">
                  {notas.map((nota) => (
                    <li key={nota.id} className="rounded-md border bg-slate-50/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground mb-1">
                        <span className="font-medium text-slate-700">{nota.autor ?? "Usuario eliminado"}</span>
                        <span>{formatearFechaLead(nota.creado_en)}</span>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{nota.texto}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Cotizaciones */}
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base text-slate-800 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0e7734]" />
                  Cotizaciones
                  <Badge variant="secondary" className="text-xs">{cotizaciones.length}</Badge>
                </CardTitle>
                {puedeEditar && (
                  <Button asChild size="sm" className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
                    <Link to={`/admin/contactos/${leadId}/cotizaciones/nueva`}><Plus className="h-4 w-4 mr-1" />Nueva cotización</Link>
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {cotizaciones.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">Todavía no hay cotizaciones.</p>
              ) : (
                <ul className="space-y-2" aria-label="Cotizaciones">
                  {cotizaciones.map((c) => (
                    <li key={c.id}>
                      <Link to={`/admin/cotizaciones/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-slate-50/60 p-3 hover:bg-slate-100 transition-colors">
                        <span className="flex items-center gap-2">
                          <span className="font-medium text-sm text-slate-800">{c.codigo}</span>
                          <Badge variant="outline" className={ESTILO_ESTADO_COTIZACION[estadoVisible(c)]}>{ETIQUETA_ESTADO_COTIZACION[estadoVisible(c)]}</Badge>
                        </span>
                        <span className="text-sm text-slate-700">{formatearCOP(c.total)}</span>
                        <span className="w-full text-xs text-muted-foreground">
                          {c.autor ?? "Usuario eliminado"} · {formatearFechaLead(c.fecha_creacion)}
                          {c.valida_hasta && c.estado === "enviada" && ` · válida hasta ${formatearDia(c.valida_hasta)}`}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Historial */}
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-slate-800 flex items-center gap-2">
                <History className="h-4 w-4 text-[#2b358e]" />
                Historial de cambios
                <Badge variant="secondary" className="text-xs">{historial.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {historial.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">Todavía no hay cambios registrados.</p>
              ) : (
                <ol className="space-y-3 border-l border-slate-200 pl-4" aria-label="Historial de cambios">
                  {historial.map((h) => (
                    <li key={h.id} className="relative text-sm text-slate-700">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#2b358e]" aria-hidden="true" />
                      <p className="break-words">
                        <span className="font-medium text-slate-800">{h.autor ?? "Usuario eliminado"}</span> {describirCambio(h)}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatearFechaLead(h.creado_en)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Gestión */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-slate-800">Seguimiento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="estado-lead">Estado</Label>
              <Select
                value={lead.estado}
                disabled={!puedeEditar || actualizar.isPending}
                onValueChange={(v) => {
                  if (esEstadoLead(v) && v !== lead.estado) guardar({ estado: v }, `Estado: ${ETIQUETA_ESTADO[v]}`);
                }}
              >
                <SelectTrigger id="estado-lead" aria-label="Estado del contacto" className={`font-medium border ${ESTILO_ESTADO[lead.estado]}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS_LEAD.map((estado) => (
                    <SelectItem key={estado} value={estado}>{ETIQUETA_ESTADO[estado]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="responsable-lead">Responsable</Label>
              <Select
                value={lead.responsable_id === null ? SIN_RESPONSABLE : String(lead.responsable_id)}
                disabled={!puedeEditar || actualizar.isPending}
                onValueChange={(v) => {
                  const nuevo = v === SIN_RESPONSABLE ? null : Number(v);
                  if (nuevo === lead.responsable_id) return;
                  const nombre = asignables.find((u) => u.id === nuevo)?.nombre;
                  guardar({ responsable_id: nuevo }, nombre ? `Responsable: ${nombre}` : "Responsable quitado");
                }}
              >
                <SelectTrigger id="responsable-lead" aria-label="Responsable del contacto">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SIN_RESPONSABLE}>Sin asignar</SelectItem>
                  {responsableFueraDeLista && (
                    <SelectItem value={String(lead.responsable_id)} disabled>
                      {lead.responsable_nombre ?? `Usuario #${lead.responsable_id}`}
                    </SelectItem>
                  )}
                  {asignables.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>{u.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Solo usuarios activos, administradores o editores.</p>
            </div>

            {/* Próxima acción */}
            <form onSubmit={formAccion.handleSubmit(guardarAccion)} className="space-y-3 border-t pt-4" noValidate>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-[#2b358e]" />
                  Próxima acción
                </p>
                {situacion === "vencida" && <Badge className="bg-rose-600 hover:bg-rose-600 text-white text-xs">Vencida</Badge>}
                {situacion === "hoy" && <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-xs">Para hoy</Badge>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proxima_accion" className="text-xs">Qué hay que hacer</Label>
                <Input
                  id="proxima_accion"
                  placeholder="Ej.: Enviar propuesta"
                  maxLength={200}
                  disabled={!puedeEditar}
                  aria-invalid={Boolean(erroresAccion.proxima_accion)}
                  {...formAccion.register("proxima_accion")}
                />
                {erroresAccion.proxima_accion && (
                  <p className="text-xs text-destructive font-medium">{erroresAccion.proxima_accion.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="proxima_accion_fecha" className="text-xs">Fecha</Label>
                <Input
                  id="proxima_accion_fecha"
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  disabled={!puedeEditar}
                  aria-invalid={Boolean(erroresAccion.proxima_accion_fecha)}
                  {...formAccion.register("proxima_accion_fecha")}
                />
                {erroresAccion.proxima_accion_fecha && (
                  <p className="text-xs text-destructive font-medium">{erroresAccion.proxima_accion_fecha.message}</p>
                )}
              </div>
              {puedeEditar && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!formAccion.formState.isDirty || Boolean(guardandoAccion)}
                    className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white"
                  >
                    <Save className="h-4 w-4 mr-1.5" />
                    Guardar acción
                  </Button>
                  {lead.proxima_accion && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={Boolean(guardandoAccion)}
                      onClick={() => guardar({ proxima_accion: null, proxima_accion_fecha: null }, "Próxima acción quitada")}
                    >
                      <X className="h-4 w-4 mr-1.5" />
                      Quitar
                    </Button>
                  )}
                </div>
              )}
              {!lead.proxima_accion && !formAccion.formState.isDirty && (
                <p className="text-xs text-muted-foreground">Sin próxima acción programada.</p>
              )}
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Confirmación de borrado */}
      <AlertDialog open={confirmandoBorrado} onOpenChange={(abierto) => !borrar.isPending && setConfirmandoBorrado(abierto)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a {lead.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrarán el contacto, sus {notas.length} {notas.length === 1 ? "nota" : "notas"} y su historial de cambios.
              Esta acción no se puede deshacer. Si tiene cotizaciones asociadas, no se podrá eliminar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={borrar.isPending}>Cancelar</AlertDialogCancel>
            <Button
              type="button"
              disabled={borrar.isPending}
              onClick={() => borrar.mutate()}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              {borrar.isPending ? "Eliminando..." : "Sí, eliminar"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ContactoDetalle;
