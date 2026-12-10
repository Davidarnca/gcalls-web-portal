import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useFieldArray, useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Cotizacion, CotizacionEstadoDestino, CotizacionInput } from "@/types/api";
import { useAuth } from "@/contexts/AuthContext";
import {
  cambiarEstadoCotizacion,
  crearCotizacion,
  duplicarCotizacion,
  guardarCotizacion,
  obtenerCotizacion,
  urlPdfCotizacion,
} from "@/lib/api/admin-cotizaciones";
import { obtenerLead } from "@/lib/api/admin-contactos";
import { ErrorApi } from "@/lib/api/admin-servicios";
import {
  CONDICIONES_DEFECTO,
  CONDICIONES_MAX,
  DESCRIPCION_MAX,
  ESTILO_ESTADO_COTIZACION,
  ETIQUETA_ESTADO_COTIZACION,
  ITEMS_MAX,
  IVA_DEFECTO,
  VIGENCIA_DEFECTO,
  calcularTotales,
  estadoVisible,
  formatearCOP,
  formatearDia,
  leerNumero,
} from "@/lib/cotizaciones";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { AlertCircle, ArrowLeft, Check, Copy, Download, FileText, Lock, Plus, RefreshCw, Save, SearchX, Send, Trash2, X } from "lucide-react";

interface FormItem {
  descripcion: string;
  cantidad: string;
  valor_unitario: string;
}
interface FormValores {
  items: FormItem[];
  descuento: string;
  iva: string;
  vigencia: string;
  condiciones: string;
}

const ITEM_VACIO: FormItem = { descripcion: "", cantidad: "1", valor_unitario: "" };
const texto = (n: number) => String(n).replace(".", ",");

const desdeCotizacion = (c: Cotizacion): FormValores => ({
  items: c.items.map((i) => ({ descripcion: i.descripcion, cantidad: texto(i.cantidad), valor_unitario: texto(i.valor_unitario) })),
  descuento: texto(c.descuento_porcentaje),
  iva: texto(c.iva_porcentaje),
  vigencia: String(c.vigencia_dias),
  condiciones: c.condiciones,
});

const VALORES_NUEVA: FormValores = {
  items: [{ ...ITEM_VACIO }],
  descuento: "0",
  iva: String(IVA_DEFECTO),
  vigencia: String(VIGENCIA_DEFECTO),
  condiciones: CONDICIONES_DEFECTO,
};

const mensajeError = (e: unknown) => (e instanceof Error ? e.message : "Ocurrió un error inesperado.");

const Centrado = ({ icono, titulo, mensaje, children }: { icono: React.ReactNode; titulo: string; mensaje: string; children: React.ReactNode }) => (
  <div className="p-4 md:p-8 max-w-5xl mx-auto">
    <div className="bg-white rounded-lg border p-10 shadow-sm text-center max-w-md mx-auto space-y-4">
      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">{icono}</div>
      <div>
        <h1 className="text-lg font-semibold text-slate-800">{titulo}</h1>
        <p className="text-sm text-muted-foreground mt-1">{mensaje}</p>
      </div>
      <div className="flex justify-center gap-2">{children}</div>
    </div>
  </div>
);

const AdminCotizacionEditar: React.FC = () => {
  const params = useParams();
  const esNueva = params.id === undefined;
  const leadIdParam = Number(params.leadId);
  const cotizacionId = Number(params.id);
  const idValido = esNueva ? Number.isInteger(leadIdParam) && leadIdParam > 0 : Number.isInteger(cotizacionId) && cotizacionId > 0;

  const { user, csrfToken, checkSession } = useAuth();
  const puedeEditar = user?.rol === "admin" || user?.rol === "editor";
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const consultaCot = useQuery({
    queryKey: ["admin-cotizacion", cotizacionId],
    queryFn: () => obtenerCotizacion(cotizacionId),
    enabled: idValido && !esNueva,
    retry: (n, e) => !(e instanceof ErrorApi && e.status < 500) && n < 2,
  });
  const consultaLead = useQuery({
    queryKey: ["admin-lead", leadIdParam],
    queryFn: () => obtenerLead(leadIdParam),
    enabled: idValido && esNueva,
    retry: (n, e) => !(e instanceof ErrorApi && e.status < 500) && n < 2,
  });
  const consulta = esNueva ? consultaLead : consultaCot;

  const cotizacion = consultaCot.data?.cotizacion ?? null;
  const lead = esNueva ? consultaLead.data?.lead ?? null : consultaCot.data?.lead ?? null;
  const leadId = esNueva ? leadIdParam : cotizacion?.lead_id ?? 0;
  const enBorrador = esNueva || cotizacion?.estado === "borrador";
  const soloLectura = !puedeEditar || !enBorrador;

  const form = useForm<FormValores>({ defaultValues: VALORES_NUEVA });
  const { register, control, handleSubmit, reset, setError, clearErrors, watch, formState } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });

  useEffect(() => {
    if (cotizacion) reset(desdeCotizacion(cotizacion));
  }, [cotizacion, reset]);

  const sesionVencida = async () => {
    toast.error("Tu sesión expiró", { description: "Inicia sesión nuevamente para continuar." });
    await checkSession();
  };
  const error401 = consulta.error instanceof ErrorApi && consulta.error.status === 401;
  useEffect(() => {
    if (error401) sesionVencida();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error401]);

  // Vista previa de totales: el servidor vuelve a calcular y decide
  const valores = watch();
  const vista = useMemo(() => {
    const items = valores.items.map((i) => ({ cantidad: leerNumero(i.cantidad) ?? 0, valor_unitario: leerNumero(i.valor_unitario) ?? 0 }));
    return calcularTotales(items, leerNumero(valores.descuento) ?? 0, leerNumero(valores.iva) ?? 0);
  }, [valores]);

  const guardar = useMutation({
    mutationFn: (datos: CotizacionInput) =>
      esNueva ? crearCotizacion(leadIdParam, datos, csrfToken ?? "") : guardarCotizacion(cotizacionId, datos, csrfToken ?? ""),
    onSuccess: (guardada) => {
      queryClient.invalidateQueries({ queryKey: ["admin-lead", guardada.lead_id] });
      queryClient.setQueryData(["admin-cotizacion", guardada.id], (previo: unknown) => ({
        ...(previo as object),
        cotizacion: guardada,
        lead,
      }));
      toast.success(esNueva ? `Cotización ${guardada.codigo} creada` : "Cotización guardada");
      if (esNueva) navigate(`/admin/cotizaciones/${guardada.id}`, { replace: true });
    },
    onError: (error) => {
      if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
      if (error instanceof ErrorApi && error.status === 400 && error.errors) {
        for (const [campo, mensaje] of Object.entries(error.errors)) {
          const mapa: Record<string, string> = { descuento_porcentaje: "descuento", iva_porcentaje: "iva", vigencia_dias: "vigencia" };
          setError((mapa[campo] ?? campo) as "items", { type: "server", message: mensaje });
        }
        toast.error("Revisa los campos marcados");
        return;
      }
      toast.error(error instanceof ErrorApi && error.status === 409 ? error.message : "No se pudo guardar", {
        description: error instanceof ErrorApi && error.status === 409 ? undefined : mensajeError(error),
      });
      if (error instanceof ErrorApi && error.status === 409) consultaCot.refetch();
    },
  });

  const actualizarEnCache = (c: Cotizacion) => {
    queryClient.setQueryData(["admin-cotizacion", c.id], (previo: unknown) => ({ ...(previo as object), cotizacion: c, lead }));
    queryClient.invalidateQueries({ queryKey: ["admin-lead", c.lead_id] });
    queryClient.invalidateQueries({ queryKey: ["admin-cotizaciones"] });
  };

  const [confirmar, setConfirmar] = useState<CotizacionEstadoDestino | null>(null);
  const cambioEstado = useMutation({
    mutationFn: (estado: CotizacionEstadoDestino) => cambiarEstadoCotizacion(cotizacionId, estado, csrfToken ?? ""),
    onSuccess: (c) => {
      actualizarEnCache(c);
      setConfirmar(null);
      toast.success(`${c.codigo}: ${ETIQUETA_ESTADO_COTIZACION[c.estado]}`);
    },
    onError: (error) => {
      setConfirmar(null);
      if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
      toast.error("No se pudo cambiar el estado", { description: mensajeError(error) });
      consultaCot.refetch();
    },
  });

  const duplicar = useMutation({
    mutationFn: () => duplicarCotizacion(cotizacionId, csrfToken ?? ""),
    onSuccess: (c) => {
      actualizarEnCache(c);
      toast.success(`Se creó ${c.codigo} como borrador`, { description: "Es una copia: la original no cambia." });
      navigate(`/admin/cotizaciones/${c.id}`);
    },
    onError: (error) => {
      if (error instanceof ErrorApi && error.status === 401) return void sesionVencida();
      toast.error("No se pudo duplicar", { description: mensajeError(error) });
    },
  });

  const enviar = handleSubmit((v) => {
    clearErrors();
    let hayError = false;
    const falla = (campo: string, mensaje: string) => {
      setError(campo as "items", { type: "validate", message: mensaje });
      hayError = true;
    };
    const items = v.items.map((it, i) => {
      const descripcion = it.descripcion.trim();
      const cantidad = leerNumero(it.cantidad);
      const valor = leerNumero(it.valor_unitario);
      if (!descripcion) falla(`items.${i}.descripcion`, "Describe el concepto.");
      else if (descripcion.length > DESCRIPCION_MAX) falla(`items.${i}.descripcion`, `Máximo ${DESCRIPCION_MAX} caracteres.`);
      if (cantidad === null) falla(`items.${i}.cantidad`, "Indica la cantidad (máx. 2 decimales).");
      else if (cantidad <= 0) falla(`items.${i}.cantidad`, "Debe ser mayor que 0.");
      if (valor === null) falla(`items.${i}.valor_unitario`, "Indica el valor (máx. 2 decimales).");
      return { descripcion, cantidad: cantidad ?? 0, valor_unitario: valor ?? 0 };
    });
    const descuento = leerNumero(v.descuento);
    const iva = leerNumero(v.iva);
    const vigencia = /^\d+$/.test(v.vigencia.trim()) ? Number(v.vigencia.trim()) : null;
    if (descuento === null || descuento > 100) falla("descuento", "Debe estar entre 0 y 100.");
    if (iva === null || iva > 100) falla("iva", "Debe estar entre 0 y 100.");
    if (vigencia === null || vigencia < 1 || vigencia > 365) falla("vigencia", "Debe estar entre 1 y 365 días.");
    if (v.condiciones.length > CONDICIONES_MAX) falla("condiciones", `Máximo ${CONDICIONES_MAX} caracteres.`);
    if (hayError) {
      toast.error("Revisa los campos marcados");
      return;
    }
    guardar.mutate({
      items,
      descuento_porcentaje: descuento ?? 0,
      iva_porcentaje: iva ?? 0,
      vigencia_dias: vigencia ?? VIGENCIA_DEFECTO,
      condiciones: v.condiciones.trim(),
    });
  });

  const volver = leadId ? `/admin/contactos/${leadId}` : "/admin/contactos";

  if (!idValido || (consulta.error instanceof ErrorApi && consulta.error.status === 404)) {
    return (
      <Centrado icono={<SearchX className="h-6 w-6" />} titulo={esNueva ? "Contacto no encontrado" : "Cotización no encontrada"} mensaje="Puede que el enlace esté mal escrito o que ya no exista.">
        <Button asChild variant="outline"><Link to="/admin/contactos"><ArrowLeft className="h-4 w-4 mr-2" />Volver a contactos</Link></Button>
      </Centrado>
    );
  }
  if (consulta.isPending) {
    return (
      <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6" aria-label="Cargando cotización">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (consulta.isError || !lead) {
    if (error401) return null;
    return (
      <Centrado icono={<AlertCircle className="h-6 w-6 text-destructive" />} titulo="No se pudo cargar la cotización" mensaje={mensajeError(consulta.error)}>
        <Button asChild variant="outline"><Link to={volver}>Volver</Link></Button>
        <Button onClick={() => consulta.refetch()} className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white"><RefreshCw className="h-4 w-4 mr-2" />Reintentar</Button>
      </Centrado>
    );
  }

  const errores = formState.errors;
  const msg = (m?: { message?: string }) => (m?.message ? <p className="text-xs text-destructive mt-1" role="alert">{m.message}</p> : null);
  const generales = [errores.items?.message, errores.root?.message, (errores as Record<string, { message?: string }>).general?.message].filter(Boolean);

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-3 text-muted-foreground">
            <Link to={volver}><ArrowLeft className="h-4 w-4 mr-1" />Volver al contacto</Link>
          </Button>
          <h1 className="text-2xl font-bold text-slate-800 flex flex-wrap items-center gap-3">
            {esNueva ? "Nueva cotización" : cotizacion?.codigo}
            {cotizacion && (
              <Badge variant="outline" className={ESTILO_ESTADO_COTIZACION[estadoVisible(cotizacion)]}>
                {ETIQUETA_ESTADO_COTIZACION[estadoVisible(cotizacion)]}
              </Badge>
            )}
          </h1>
          <p className="text-sm text-muted-foreground">
            Para <span className="font-medium text-slate-700">{lead.nombre}</span>
            {lead.empresa ? ` · ${lead.empresa}` : ""}
          </p>
        </div>
        {cotizacion && (
          <div className="flex flex-col items-end gap-1">
            <div className="flex gap-2">
              {formState.isDirty ? (
                <>
                  <Button variant="outline" size="sm" disabled><FileText className="h-4 w-4 mr-2" />Ver PDF</Button>
                  <Button variant="outline" size="sm" disabled><Download className="h-4 w-4 mr-2" />Descargar PDF</Button>
                </>
              ) : (
                <>
                  <Button asChild variant="outline" size="sm">
                    <a href={urlPdfCotizacion(cotizacion.id)} target="_blank" rel="noopener noreferrer"><FileText className="h-4 w-4 mr-2" />Ver PDF</a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={urlPdfCotizacion(cotizacion.id, true)}><Download className="h-4 w-4 mr-2" />Descargar PDF</a>
                  </Button>
                </>
              )}
            </div>
            {formState.isDirty && <p className="text-xs text-muted-foreground">Guarda los cambios para generar el PDF.</p>}
          </div>
        )}
      </div>

      {cotizacion && (
        <Card className="shadow-sm">
          <CardContent className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 text-sm" aria-label="Estado de la cotización">
              <div>
                <dt className="text-xs text-muted-foreground">Enviada</dt>
                <dd className="font-medium text-slate-800">{cotizacion.fecha_envio ? formatearDia(cotizacion.fecha_envio) : "Todavía no"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Válida hasta</dt>
                <dd className={`font-medium ${cotizacion.vencida ? "text-amber-700" : "text-slate-800"}`}>
                  {cotizacion.valida_hasta ? formatearDia(cotizacion.valida_hasta) : `${cotizacion.vigencia_dias} días desde el envío`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Elaborada por</dt>
                <dd className="font-medium text-slate-800">{cotizacion.autor ?? "Usuario eliminado"}</dd>
              </div>
            </dl>
            {puedeEditar && (
              <div className="flex flex-wrap gap-2 md:justify-end">
                {cotizacion.estado === "borrador" && (
                  <Button
                    size="sm"
                    onClick={() => setConfirmar("enviada")}
                    disabled={formState.isDirty || cambioEstado.isPending}
                    title={formState.isDirty ? "Guarda los cambios primero" : undefined}
                    className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white"
                  >
                    <Send className="h-4 w-4 mr-2" />Marcar como enviada
                  </Button>
                )}
                {(cotizacion.estado === "enviada" || cotizacion.estado === "vencida") && (
                  <>
                    <Button size="sm" onClick={() => setConfirmar("aceptada")} disabled={cambioEstado.isPending} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
                      <Check className="h-4 w-4 mr-2" />Aceptada
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirmar("rechazada")} disabled={cambioEstado.isPending} className="border-red-300 text-red-700 hover:bg-red-50">
                      <X className="h-4 w-4 mr-2" />Rechazada
                    </Button>
                  </>
                )}
                <Button size="sm" variant="outline" onClick={() => duplicar.mutate()} disabled={duplicar.isPending || formState.isDirty}>
                  <Copy className="h-4 w-4 mr-2" />{duplicar.isPending ? "Duplicando..." : "Duplicar como borrador"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {cotizacion?.estado === "borrador" && puedeEditar && (
        <p className="text-xs text-muted-foreground -mt-3">
          Marca la cotización como enviada el mismo día en que se la envíes al cliente: la vigencia empieza a contar ese día.
        </p>
      )}

      {soloLectura && (
        <div className="flex items-center gap-2 rounded-md border bg-slate-50 p-3 text-sm text-slate-600" role="status">
          <Lock className="h-4 w-4 shrink-0" />
          {!puedeEditar
            ? "Tu rol es de solo lectura: puedes consultar la cotización, no modificarla."
            : "Esta cotización ya no es un borrador y no se puede editar. Para corregirla, duplícala como borrador."}
        </div>
      )}

      <AlertDialog open={confirmar !== null} onOpenChange={(abierto) => !abierto && !cambioEstado.isPending && setConfirmar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmar && `¿Marcar ${cotizacion?.codigo} como ${ETIQUETA_ESTADO_COTIZACION[confirmar].toLowerCase()}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar === "enviada"
                ? `La vigencia de ${cotizacion?.vigencia_dias} días empieza a contar hoy. Después ya no se podrá editar; si hay que corregirla, se duplica como borrador.`
                : "Es definitivo: después no se podrá cambiar a otro estado."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cambioEstado.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cambioEstado.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (confirmar) cambioEstado.mutate(confirmar);
              }}
            >
              {cambioEstado.isPending ? "Guardando..." : "Confirmar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <form onSubmit={enviar} className="space-y-6" noValidate>
        <fieldset disabled={soloLectura} className="space-y-6 min-w-0">
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-slate-800">Conceptos</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {generales.length > 0 && <p className="text-sm text-destructive" role="alert">{generales[0]}</p>}
              <ul className="space-y-4">
                {fields.map((campo, i) => {
                  const e = errores.items?.[i];
                  const sub = vista.subtotales[i] ?? 0;
                  return (
                    <li key={campo.id} className="rounded-md border bg-slate-50/60 p-3 space-y-3" aria-label={`Concepto ${i + 1}`}>
                      <div>
                        <Label htmlFor={`desc-${i}`}>Descripción</Label>
                        <Input id={`desc-${i}`} maxLength={DESCRIPCION_MAX + 50} aria-invalid={Boolean(e?.descripcion)} {...register(`items.${i}.descripcion`)} />
                        {msg(e?.descripcion)}
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-start">
                        <div>
                          <Label htmlFor={`cant-${i}`}>Cantidad</Label>
                          <Input id={`cant-${i}`} inputMode="decimal" aria-invalid={Boolean(e?.cantidad)} {...register(`items.${i}.cantidad`)} />
                          {msg(e?.cantidad)}
                        </div>
                        <div>
                          <Label htmlFor={`val-${i}`}>Valor unitario (COP)</Label>
                          <Input id={`val-${i}`} inputMode="decimal" aria-invalid={Boolean(e?.valor_unitario)} {...register(`items.${i}.valor_unitario`)} />
                          {msg(e?.valor_unitario)}
                        </div>
                        <div>
                          <Label>Subtotal</Label>
                          <p className="h-10 flex items-center text-sm font-medium text-slate-800">{formatearCOP(sub)}</p>
                        </div>
                        <div className="flex md:justify-end md:pt-6">
                          <Button type="button" variant="ghost" size="sm" onClick={() => remove(i)} disabled={fields.length === 1} aria-label={`Quitar concepto ${i + 1}`}>
                            <Trash2 className="h-4 w-4 mr-1" />Quitar
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Button type="button" variant="outline" size="sm" onClick={() => append({ ...ITEM_VACIO })} disabled={fields.length >= ITEMS_MAX}>
                <Plus className="h-4 w-4 mr-1" />Agregar concepto
              </Button>
              {fields.length >= ITEMS_MAX && <p className="text-xs text-muted-foreground">Máximo {ITEMS_MAX} conceptos.</p>}
            </CardContent>
          </Card>

          <div className="grid md:grid-cols-2 gap-6">
            <Card className="shadow-sm">
              <CardHeader className="pb-3"><CardTitle className="text-base text-slate-800">Condiciones</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-3 gap-3 items-start">
                  <div>
                    <Label htmlFor="descuento">Descuento %</Label>
                    <Input id="descuento" inputMode="decimal" aria-invalid={Boolean(errores.descuento)} {...register("descuento")} />
                    {msg(errores.descuento)}
                  </div>
                  <div>
                    <Label htmlFor="iva">IVA %</Label>
                    <Input id="iva" inputMode="decimal" aria-invalid={Boolean(errores.iva)} {...register("iva")} />
                    {msg(errores.iva)}
                  </div>
                  <div>
                    <Label htmlFor="vigencia">Vigencia (días)</Label>
                    <Input id="vigencia" inputMode="numeric" aria-invalid={Boolean(errores.vigencia)} {...register("vigencia")} />
                    {msg(errores.vigencia)}
                  </div>
                </div>
                <div>
                  <Label htmlFor="condiciones">Condiciones comerciales</Label>
                  <Textarea id="condiciones" rows={6} aria-invalid={Boolean(errores.condiciones)} {...register("condiciones")} />
                  {msg(errores.condiciones)}
                  {!soloLectura && <p className="text-xs text-muted-foreground mt-1">Texto de ejemplo: ajústalo a las condiciones reales de G-Calls.</p>}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-sm self-start">
              <CardHeader className="pb-3"><CardTitle className="text-base text-slate-800">Totales</CardTitle></CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm" aria-label="Totales de la cotización">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatearCOP(vista.subtotal)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">Descuento</dt><dd>−{formatearCOP(vista.descuento)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">IVA</dt><dd>{formatearCOP(vista.iva)}</dd></div>
                  <div className="flex justify-between border-t pt-2 text-base font-semibold text-slate-900"><dt>Total</dt><dd data-testid="total">{formatearCOP(vista.total)}</dd></div>
                </dl>
                <p className="text-xs text-muted-foreground mt-3">Vista previa: el servidor recalcula los valores al guardar.</p>
              </CardContent>
            </Card>
          </div>
        </fieldset>

        {!soloLectura && (
          <div className="sticky bottom-0 z-10 -mx-4 md:-mx-8 px-4 md:px-8 py-3 bg-white/95 backdrop-blur border-t flex justify-end gap-2">
            <Button asChild variant="outline"><Link to={volver}>Cancelar</Link></Button>
            <Button type="submit" disabled={guardar.isPending} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
              <Save className="h-4 w-4 mr-2" />
              {guardar.isPending ? "Guardando..." : esNueva ? "Crear cotización" : "Guardar cambios"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
};

export default AdminCotizacionEditar;
