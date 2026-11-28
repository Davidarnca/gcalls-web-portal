import React from "react";
import { Controller, useFieldArray } from "react-hook-form";
import { z } from "zod";
import { Plus } from "lucide-react";
import { CONTENIDO_MERCADOS_DEFAULT } from "@/lib/contenidos";
import { NOMBRES_ICONOS } from "@/lib/iconos";
import type { ContenidoMercados } from "@/types/api";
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

const MAX_SECTORES = 12;
const MAX_RECUADROS = 4;

// Refleja contenidos_schema()['mercados'] en PHP
const esquema = z.object({
  encabezado_titulo: zTexto(80),
  encabezado_descripcion: zMultilinea(800),
  sectores: z
    .array(
      z.object({
        icono: z.string().refine((v) => NOMBRES_ICONOS.includes(v), "Elige un ícono."),
        titulo: zObligatorio(zTexto(80), "El título es obligatorio."),
        descripcion: zMultilinea(200),
      })
    )
    .min(1, "Debe haber al menos un sector.")
    .max(MAX_SECTORES, `Máximo ${MAX_SECTORES} sectores.`),
  capacidades_titulo: zTexto(60),
  capacidades_destacado: zTexto(60),
  capacidades_descripcion: zMultilinea(400),
  capacidades: z
    .array(
      z.object({
        titulo: zObligatorio(zTexto(80), "El título es obligatorio."),
        texto: zMultilinea(400),
      })
    )
    .max(MAX_RECUADROS, `Máximo ${MAX_RECUADROS} recuadros.`),
});

const AdminContenidoMercados: React.FC = () => {
  const { form, puedeEditar, isLoading, error, isSaving, meta, cargar, guardar } = useEditorContenido<ContenidoMercados>({
    seccion: "mercados",
    respaldo: CONTENIDO_MERCADOS_DEFAULT,
    esquema,
    clavesLista: /^(sectores\.\d+\.(icono|titulo|descripcion)|capacidades\.\d+\.(titulo|texto))$/,
    mensajeGuardado: "Ya se ven en la página Nuestros Mercados.",
  });
  const { control, register, handleSubmit, reset, formState } = form;
  const sectores = useFieldArray({ control, name: "sectores" });
  const recuadros = useFieldArray({ control, name: "capacidades" });
  const errores = formState.errors;

  const restaurar = () => {
    reset(CONTENIDO_MERCADOS_DEFAULT, { keepDefaultValues: true });
    toast.info("Textos originales cargados en el formulario", {
      description: "Revisa y pulsa «Guardar cambios» para aplicarlos.",
    });
  };

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto">
      <ContenidosTabs />
      <CabeceraEditor
        titulo="Nuestros Mercados"
        descripcion="Encabezado, sectores que se atienden y recuadros de experiencia."
        rutaSitio="/nuestros-mercados"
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
                <CampoTexto form={form} nombre="encabezado_descripcion" etiqueta="Descripción" multilinea filas={4} />
              </div>
            </section>

            <section className="bg-white rounded-lg border shadow-sm p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-800">
                    Sectores ({sectores.fields.length} de {MAX_SECTORES})
                  </h2>
                  <p className="text-sm text-muted-foreground">Tarjetas con ícono. Se muestran 4 por fila en pantallas grandes.</p>
                </div>
                {puedeEditar && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={sectores.fields.length >= MAX_SECTORES}
                    onClick={() => sectores.append({ icono: "Briefcase", titulo: "", descripcion: "" }, { shouldFocus: true })}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar sector
                  </Button>
                )}
              </div>
              <ErrorLista error={errores.sectores} />
              <ol className="space-y-4">
                {sectores.fields.map((campo, i) => {
                  const e = errores.sectores?.[i];
                  const id = (sub: string) => `sectores.${i}.${sub}`;
                  return (
                    <li key={campo.id} className="rounded-lg border bg-slate-50/60 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-600">Sector {i + 1}</span>
                        {puedeEditar && <BotonesOrden etiqueta="sector" i={i} total={sectores.fields.length} minimo={1} lista={sectores} />}
                      </div>
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor={id("titulo")}>Título</Label>
                          <Input id={id("titulo")} aria-invalid={Boolean(e?.titulo)} {...register(`sectores.${i}.titulo` as const)} />
                          <ErrorCampo errores={e?.titulo} />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor={id("icono")}>Ícono</Label>
                          <Controller
                            control={control}
                            name={`sectores.${i}.icono` as const}
                            render={({ field }) => (
                              <SelectorIcono id={id("icono")} value={field.value} onChange={field.onChange} disabled={!puedeEditar} />
                            )}
                          />
                          <ErrorCampo errores={e?.icono} />
                        </div>
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor={id("descripcion")}>Descripción</Label>
                          <Textarea id={id("descripcion")} rows={2} aria-invalid={Boolean(e?.descripcion)} {...register(`sectores.${i}.descripcion` as const)} />
                          <ErrorCampo errores={e?.descripcion} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="bg-white rounded-lg border shadow-sm p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Experiencia multisectorial</h2>
                <p className="text-sm text-muted-foreground">
                  Bloque final de la página. Si no hay encabezado ni recuadros, el bloque completo no se muestra.
                </p>
              </div>
              <div className="grid md:grid-cols-2 gap-x-6 gap-y-5">
                <CampoTexto form={form} nombre="capacidades_titulo" etiqueta="Título" />
                <CampoTexto form={form} nombre="capacidades_destacado" etiqueta="Título destacado" ayuda="Final del título, en color." />
                <CampoTexto form={form} nombre="capacidades_descripcion" etiqueta="Descripción" multilinea />
              </div>

              <div className="flex items-center justify-between gap-4">
                <h3 className="font-semibold text-slate-700">
                  Recuadros ({recuadros.fields.length} de {MAX_RECUADROS})
                </h3>
                {puedeEditar && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={recuadros.fields.length >= MAX_RECUADROS}
                    onClick={() => recuadros.append({ titulo: "", texto: "" }, { shouldFocus: true })}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Agregar recuadro
                  </Button>
                )}
              </div>
              <ErrorLista error={errores.capacidades} />
              {recuadros.fields.length === 0 && (
                <p className="text-sm text-muted-foreground">Sin recuadros: no se muestran en el sitio.</p>
              )}
              <ol className="space-y-4">
                {recuadros.fields.map((campo, i) => {
                  const e = errores.capacidades?.[i];
                  const id = (sub: string) => `capacidades.${i}.${sub}`;
                  return (
                    <li key={campo.id} className="rounded-lg border bg-slate-50/60 p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-600">Recuadro {i + 1}</span>
                        {puedeEditar && <BotonesOrden etiqueta="recuadro" i={i} total={recuadros.fields.length} minimo={0} lista={recuadros} />}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={id("titulo")}>Título</Label>
                        <Input id={id("titulo")} aria-invalid={Boolean(e?.titulo)} {...register(`capacidades.${i}.titulo` as const)} />
                        <ErrorCampo errores={e?.titulo} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor={id("texto")}>Texto</Label>
                        <Textarea id={id("texto")} rows={3} aria-invalid={Boolean(e?.texto)} {...register(`capacidades.${i}.texto` as const)} />
                        <ErrorCampo errores={e?.texto} />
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

export default AdminContenidoMercados;
