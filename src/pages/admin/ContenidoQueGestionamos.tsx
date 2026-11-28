import React from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { z } from "zod";
import { Plus } from "lucide-react";
import { CONTENIDO_QUE_GESTIONAMOS_DEFAULT } from "@/lib/contenidos";
import { NOMBRES_ICONOS } from "@/lib/iconos";
import type { ContenidoQueGestionamos } from "@/types/api";
import ContenidosTabs from "@/components/admin/ContenidosTabs";
import SelectorIcono from "@/components/admin/SelectorIcono";
import {
  AvisoSinGuardar,
  AvisoSoloLectura,
  BarraGuardar,
  BotonesOrden,
  CabeceraEditor,
  CampoTexto,
  ErrorCampo,
  ErrorLista,
  EstadoCargando,
  EstadoError,
} from "@/components/admin/PiezasEditor";
import { useEditorContenido, zMultilinea, zObligatorio, zTexto } from "@/components/admin/useEditorContenido";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";

const MAX_AREAS = 8;
const MAX_ITEMS = 8;
const MAX_PASOS = 6;

// Refleja contenidos_schema()['que_gestionamos'] en PHP
const esquema = z.object({
  encabezado_titulo: zTexto(80),
  encabezado_descripcion: zMultilinea(600),
  servicios: z
    .array(
      z.object({
        icono: z.string().refine((v) => NOMBRES_ICONOS.includes(v), "Elige un ícono."),
        titulo: zObligatorio(zTexto(100), "El título es obligatorio."),
        descripcion: zMultilinea(500),
        items: zMultilinea(800).refine(
          (v) => v.split("\n").filter((l) => l.trim() !== "").length <= MAX_ITEMS,
          `Máximo ${MAX_ITEMS} servicios (uno por línea).`
        ),
      })
    )
    .min(1, "Debe haber al menos un área.")
    .max(MAX_AREAS, `Máximo ${MAX_AREAS} áreas.`),
  items_titulo: zTexto(60),
  metodologia_titulo: zTexto(60),
  metodologia_destacado: zTexto(60),
  metodologia_descripcion: zMultilinea(400),
  metodologia: z
    .array(z.object({ titulo: zObligatorio(zTexto(60), "El título es obligatorio.") }))
    .max(MAX_PASOS, `Máximo ${MAX_PASOS} pasos.`),
});

const AdminContenidoQueGestionamos: React.FC = () => {
  const { form, puedeEditar, isLoading, error, isSaving, meta, cargar, guardar } = useEditorContenido<ContenidoQueGestionamos>({
    seccion: "que_gestionamos",
    respaldo: CONTENIDO_QUE_GESTIONAMOS_DEFAULT,
    esquema,
    clavesLista: /^(servicios\.\d+\.(icono|titulo|descripcion|items)|metodologia\.\d+\.titulo)$/,
    mensajeGuardado: "Ya se ven en la página ¿Qué Gestionamos?",
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const areas = useFieldArray({ control, name: "servicios" });
  const pasos = useFieldArray({ control, name: "metodologia" });
  const errores = formState.errors;

  const restaurar = () => {
    reset(CONTENIDO_QUE_GESTIONAMOS_DEFAULT, { keepDefaultValues: true });
    toast.info("Textos originales cargados en el formulario", {
      description: "Revisa y pulsa «Guardar cambios» para aplicarlos.",
    });
  };

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto">
      <ContenidosTabs />
      <CabeceraEditor
        titulo="¿Qué Gestionamos?"
        descripcion="Encabezado, áreas de servicio con sus servicios incluidos y pasos de la metodología."
        rutaSitio="/que-gestionamos"
        onRestaurar={puedeEditar && !isLoading && !error ? restaurar : undefined}
      />

      {isLoading && <EstadoCargando />}
      {!isLoading && error && <EstadoError mensaje={error} onReintentar={cargar} />}

      {!isLoading && !error && (
        <form onSubmit={handleSubmit(guardar)} noValidate className="space-y-6">
          {!puedeEditar && <AvisoSoloLectura />}
          {!meta.en && <AvisoSinGuardar texto="Este contenido aún no se ha guardado: el sitio muestra los textos originales que ves abajo." />}

          <fieldset disabled={!puedeEditar || isSaving} className="space-y-6">
            <section className="bg-white rounded-lg border shadow-sm p-6">
              <h2 className="text-lg font-semibold text-slate-800">Encabezado</h2>
              <p className="text-sm text-muted-foreground mb-5">Franja de color al inicio de la página.</p>
              <div className="grid md:grid-cols-2 gap-x-6 gap-y-5">
                <CampoTexto form={form} nombre="encabezado_titulo" etiqueta="Título" ancho />
                <CampoTexto form={form} nombre="encabezado_descripcion" etiqueta="Descripción" multilinea />
              </div>
            </section>

            <section className="bg-white rounded-lg border shadow-sm p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">
                    Áreas de servicio ({areas.fields.length} de {MAX_AREAS})
                  </h2>
                  <p className="text-sm text-muted-foreground">Cada área es una tarjeta grande con su lista de servicios incluidos.</p>
                </div>
                {puedeEditar && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={areas.fields.length >= MAX_AREAS}
                    onClick={() => areas.append({ icono: "Briefcase", titulo: "", descripcion: "", items: "" }, { shouldFocus: true })}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar área
                  </Button>
                )}
              </div>
              <div className="grid md:grid-cols-2 gap-x-6 gap-y-5">
                <CampoTexto form={form} nombre="items_titulo" etiqueta="Título de la lista de servicios incluidos" ayuda="Se repite en todas las áreas. Vacío = sin título." ancho />
              </div>
              <ErrorLista error={errores.servicios} />
              <ol className="space-y-4">
                {areas.fields.map((campo, i) => {
                  const e = errores.servicios?.[i];
                  const id = (sub: string) => `servicios.${i}.${sub}`;
                  return (
                    <li key={campo.id} className="rounded-lg border bg-slate-50/60 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-600">Área {i + 1}</span>
                        {puedeEditar && <BotonesOrden etiqueta="área" i={i} total={areas.fields.length} minimo={1} lista={areas} />}
                      </div>
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={id("titulo")}>Título</Label>
                          <Input id={id("titulo")} aria-invalid={Boolean(e?.titulo)} {...register(`servicios.${i}.titulo` as const)} />
                          <ErrorCampo errores={e?.titulo} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={id("icono")}>Ícono</Label>
                          <Controller
                            control={control}
                            name={`servicios.${i}.icono` as const}
                            render={({ field }) => (
                              <SelectorIcono id={id("icono")} value={field.value} onChange={field.onChange} disabled={!puedeEditar} />
                            )}
                          />
                          <ErrorCampo errores={e?.icono} />
                        </div>
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor={id("descripcion")}>Descripción</Label>
                          <Textarea id={id("descripcion")} rows={3} aria-invalid={Boolean(e?.descripcion)} {...register(`servicios.${i}.descripcion` as const)} />
                          <ErrorCampo errores={e?.descripcion} />
                        </div>
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor={id("items")}>Servicios incluidos</Label>
                          <Textarea id={id("items")} rows={5} aria-invalid={Boolean(e?.items)} {...register(`servicios.${i}.items` as const)} />
                          {e?.items ? (
                            <ErrorCampo errores={e.items} />
                          ) : (
                            <p className="text-xs text-muted-foreground">Uno por línea (máximo {MAX_ITEMS}). Vacío = sin lista.</p>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="bg-white rounded-lg border shadow-sm p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Metodología</h2>
                <p className="text-sm text-muted-foreground">
                  Bloque final de la página. Si no hay encabezado ni pasos, el bloque completo no se muestra.
                </p>
              </div>
              <div className="grid md:grid-cols-2 gap-x-6 gap-y-5">
                <CampoTexto form={form} nombre="metodologia_titulo" etiqueta="Título" />
                <CampoTexto form={form} nombre="metodologia_destacado" etiqueta="Título destacado" ayuda="Final del título, en color." />
                <CampoTexto form={form} nombre="metodologia_descripcion" etiqueta="Descripción" multilinea />
              </div>

              <div className="flex items-center justify-between gap-4">
                <h3 className="font-semibold text-slate-700">
                  Pasos ({pasos.fields.length} de {MAX_PASOS})
                </h3>
                {puedeEditar && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pasos.fields.length >= MAX_PASOS}
                    onClick={() => pasos.append({ titulo: "" }, { shouldFocus: true })}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar paso
                  </Button>
                )}
              </div>
              <ErrorLista error={errores.metodologia} />
              {pasos.fields.length === 0 && <p className="text-sm text-muted-foreground">Sin pasos: no se muestran en el sitio.</p>}
              <ol className="space-y-4">
                {pasos.fields.map((campo, i) => {
                  const e = errores.metodologia?.[i];
                  const id = `metodologia.${i}.titulo`;
                  return (
                    <li key={campo.id} className="rounded-lg border bg-slate-50/60 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-600">Paso {i + 1}</span>
                        {puedeEditar && <BotonesOrden etiqueta="paso" i={i} total={pasos.fields.length} minimo={0} lista={pasos} />}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={id}>Título</Label>
                        <Input id={id} aria-invalid={Boolean(e?.titulo)} {...register(`metodologia.${i}.titulo` as const)} />
                        <ErrorCampo errores={e?.titulo} />
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </fieldset>

          <BarraGuardar meta={meta} puedeEditar={puedeEditar} isSaving={isSaving} isDirty={formState.isDirty} />
        </form>
      )}
    </div>
  );
};

export default AdminContenidoQueGestionamos;
