import React, { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { AlertCircle, KeyRound, Loader2, Pencil, RefreshCw, UserCheck, UserPlus, UserX, Wand2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { ErrorApi } from "@/lib/api/admin-servicios";
import { actualizarUsuario, crearUsuario, listarUsuariosGestion } from "@/lib/api/admin-usuarios";
import {
  CLAVE_MIN,
  DESCRIPCION_ROL,
  ESTILO_ROL,
  ETIQUETA_ROL,
  ROLES,
  esquemaClave,
  esquemaDatosUsuario,
  generarClave,
} from "@/lib/usuarios";
import type { UsuarioAdmin, UsuarioPatch } from "@/types/api";
import CampoClave from "@/components/admin/CampoClave";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { toast } from "@/components/ui/sonner";

const CLAVE_CONSULTA = ["admin-usuarios", "gestion"];

const mensajeError = (err: unknown) => (err instanceof Error ? err.message : "Intenta de nuevo.");

/** Errores por campo que devolvió la API, o undefined si el error es general */
const erroresCampo = (err: unknown) => (err instanceof ErrorApi ? err.errors : undefined);

const BotonGenerar: React.FC<{ onClave: (clave: string) => void }> = ({ onClave }) => (
  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onClave(generarClave())}>
    <Wand2 className="h-3.5 w-3.5 mr-1" />
    Generar
  </Button>
);

const AYUDA_CLAVE = `Mínimo ${CLAVE_MIN} caracteres. Pulsa el ojo para verla y entrégasela en privado: después no se puede consultar.`;

// ── Crear o editar ───────────────────────────────────────────────────────────

const esquemaCrear = esquemaDatosUsuario.extend({ clave: esquemaClave });
type FormDatos = z.infer<typeof esquemaDatosUsuario> & { clave?: string };

interface DialogoDatosProps {
  /** null = crear */
  usuario: UsuarioAdmin | null;
  esPropio: boolean;
  onGuardar: (datos: FormDatos) => Promise<void>;
  onCerrar: () => void;
}

const DialogoDatos: React.FC<DialogoDatosProps> = ({ usuario, esPropio, onGuardar, onCerrar }) => {
  const { register, control, handleSubmit, setValue, setError, watch, formState } = useForm<FormDatos>({
    resolver: zodResolver(usuario ? esquemaDatosUsuario : esquemaCrear),
    defaultValues: usuario
      ? { nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }
      : { nombre: "", email: "", rol: "editor", clave: "" },
  });
  const { errors, isSubmitting, isDirty } = formState;
  const rol = watch("rol");

  const enviar = async (datos: FormDatos) => {
    try {
      await onGuardar(datos);
    } catch (err) {
      const porCampo = erroresCampo(err);
      const campos = (["nombre", "email", "rol", "clave"] as const).filter((c) => porCampo?.[c]);
      campos.forEach((c, i) => setError(c, { message: porCampo?.[c] }, { shouldFocus: i === 0 }));
      if (campos.length === 0) toast.error("No se pudo guardar", { description: mensajeError(err) });
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !isSubmitting && onCerrar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{usuario ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
          <DialogDescription>
            {usuario ? "Los cambios se aplican de inmediato." : "La persona entra al panel con este correo y esta contraseña."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(enviar)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="usuario-nombre">Nombre completo</Label>
            <Input id="usuario-nombre" autoComplete="off" aria-invalid={Boolean(errors.nombre)} aria-describedby={errors.nombre ? "usuario-nombre-error" : undefined} {...register("nombre")} />
            {errors.nombre && <p id="usuario-nombre-error" className="text-xs text-destructive font-medium">{errors.nombre.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="usuario-email">Correo</Label>
            <Input id="usuario-email" type="email" autoComplete="off" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "usuario-email-error" : undefined} {...register("email")} />
            {errors.email && <p id="usuario-email-error" className="text-xs text-destructive font-medium">{errors.email.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="usuario-rol">Rol</Label>
            <Controller
              control={control}
              name="rol"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={esPropio}>
                  <SelectTrigger id="usuario-rol" aria-describedby="usuario-rol-ayuda"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => <SelectItem key={r} value={r}>{ETIQUETA_ROL[r]}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            />
            <p id="usuario-rol-ayuda" className={`text-xs ${errors.rol ? "text-destructive font-medium" : "text-muted-foreground"}`}>
              {errors.rol?.message ?? (esPropio ? "No puedes cambiar tu propio rol." : DESCRIPCION_ROL[rol])}
            </p>
          </div>
          {!usuario && (
            <CampoClave
              id="usuario-clave"
              etiqueta="Contraseña inicial"
              autoComplete="new-password"
              ayuda={AYUDA_CLAVE}
              error={errors.clave?.message}
              accion={<BotonGenerar onClave={(c) => setValue("clave", c, { shouldDirty: true, shouldValidate: true })} />}
              {...register("clave")}
            />
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onCerrar} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting || (usuario !== null && !isDirty)} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {usuario ? "Guardar cambios" : "Crear usuario"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

// ── Contraseña nueva para otra persona ───────────────────────────────────────

const esquemaSoloClave = z.object({ clave: esquemaClave });

interface DialogoClaveProps {
  usuario: UsuarioAdmin;
  onGuardar: (clave: string) => Promise<void>;
  onCerrar: () => void;
}

const DialogoClave: React.FC<DialogoClaveProps> = ({ usuario, onGuardar, onCerrar }) => {
  const { register, handleSubmit, setValue, setError, formState } = useForm<z.infer<typeof esquemaSoloClave>>({
    resolver: zodResolver(esquemaSoloClave),
    defaultValues: { clave: "" },
  });
  const { errors, isSubmitting } = formState;

  const enviar = async ({ clave }: { clave: string }) => {
    try {
      await onGuardar(clave);
    } catch (err) {
      const error = erroresCampo(err)?.clave;
      if (error) setError("clave", { message: error }, { shouldFocus: true });
      else toast.error("No se pudo guardar", { description: mensajeError(err) });
    }
  };

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !isSubmitting && onCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contraseña nueva</DialogTitle>
          <DialogDescription>
            Para {usuario.nombre}. La anterior deja de servir y se cierran las sesiones que tenga abiertas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(enviar)} noValidate className="space-y-4">
          <CampoClave
            id="usuario-clave-nueva"
            etiqueta="Contraseña nueva"
            autoComplete="new-password"
            ayuda={AYUDA_CLAVE}
            error={errors.clave?.message}
            accion={<BotonGenerar onClave={(c) => setValue("clave", c, { shouldDirty: true, shouldValidate: true })} />}
            {...register("clave")}
          />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onCerrar} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Guardar contraseña
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

// ── Página ───────────────────────────────────────────────────────────────────

const AdminUsuarios: React.FC = () => {
  const { user, csrfToken, checkSession } = useAuth();
  const queryClient = useQueryClient();
  const esAdmin = user?.rol === "admin";

  /** "nuevo" = crear; un usuario = editar */
  const [editando, setEditando] = useState<UsuarioAdmin | "nuevo" | null>(null);
  const [conClaveNueva, setConClaveNueva] = useState<UsuarioAdmin | null>(null);
  const [porDesactivar, setPorDesactivar] = useState<UsuarioAdmin | null>(null);

  const usuarios = useQuery({ queryKey: CLAVE_CONSULTA, queryFn: listarUsuariosGestion, enabled: esAdmin });

  // Sesión vencida o rol cambiado por otro administrador: refrescar la sesión
  const estado = usuarios.error instanceof ErrorApi ? usuarios.error.status : null;
  useEffect(() => {
    if (estado === 401 || estado === 403) checkSession();
  }, [estado, checkSession]);

  /** Ejecuta un cambio y recarga la lista; ante 401/403 refresca la sesión y relanza el error */
  const ejecutar = async (cambio: () => Promise<void>, mensaje: string, descripcion?: string) => {
    try {
      await cambio();
    } catch (err) {
      if (err instanceof ErrorApi && (err.status === 401 || err.status === 403)) await checkSession();
      throw err;
    }
    // Incluye la lista corta que usan Contactos y la ficha para elegir responsable
    await queryClient.invalidateQueries({ queryKey: ["admin-usuarios"] });
    toast.success(mensaje, descripcion ? { description: descripcion } : undefined);
  };

  const cambiarActivo = useMutation({
    mutationFn: ({ usuario, activo }: { usuario: UsuarioAdmin; activo: boolean }) =>
      ejecutar(
        () => actualizarUsuario(usuario.id, { activo }, csrfToken ?? ""),
        activo ? "Usuario activado" : "Usuario desactivado",
        activo ? `${usuario.nombre} ya puede entrar al panel.` : `${usuario.nombre} ya no puede entrar al panel.`
      ),
    onError: (err) => toast.error("No se pudo cambiar el estado", { description: mensajeError(err) }),
  });

  if (!esAdmin) return <Navigate to="/admin" replace />;

  const guardarDatos = async (datos: FormDatos) => {
    if (editando === "nuevo") {
      const { nombre, email, rol, clave = "" } = datos;
      await ejecutar(
        () => crearUsuario({ nombre, email, rol, clave }, csrfToken ?? ""),
        "Usuario creado",
        "Entrégale la contraseña en privado y pídele que la cambie en «Mi cuenta»."
      );
    } else if (editando) {
      const cambios: UsuarioPatch = { nombre: datos.nombre, email: datos.email, rol: datos.rol };
      await ejecutar(() => actualizarUsuario(editando.id, cambios, csrfToken ?? ""), "Usuario actualizado");
      // El nombre propio se muestra en la barra superior
      if (editando.id === user?.id) await checkSession();
    }
    setEditando(null);
  };

  const lista = usuarios.data ?? [];
  const activos = lista.filter((u) => u.activo).length;

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-lg shadow-sm border">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl md:text-3xl font-bold text-[#2b358e]">Usuarios</h1>
            {usuarios.data && (
              <Badge variant="secondary" className="font-semibold text-xs">
                {activos} {activos === 1 ? "activo" : "activos"}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Decide quién entra al panel y qué puede hacer. Los usuarios se desactivan, no se borran, para conservar sus notas y cotizaciones.
          </p>
        </div>
        <Button onClick={() => setEditando("nuevo")} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white shrink-0">
          <UserPlus className="h-4 w-4 mr-2" />
          Nuevo usuario
        </Button>
      </div>

      {usuarios.isPending && (
        <div className="bg-white rounded-lg border shadow-sm divide-y" aria-label="Cargando usuarios">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-4 p-4">
              <Skeleton className="h-5 flex-1" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-8 w-32" />
            </div>
          ))}
        </div>
      )}

      {usuarios.isError && (
        <div className="bg-white rounded-lg border border-destructive/30 p-8 shadow-sm text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-800">No se pudieron cargar los usuarios</h2>
            <p className="text-sm text-muted-foreground mt-1">{mensajeError(usuarios.error)}</p>
          </div>
          <Button onClick={() => usuarios.refetch()} className="bg-[#2b358e] hover:bg-[#2b358e]/90 text-white">
            <RefreshCw className="h-4 w-4 mr-2" />
            Reintentar
          </Button>
        </div>
      )}

      {usuarios.data && (
        <ul className="bg-white rounded-lg border shadow-sm divide-y" aria-label="Usuarios del panel">
          {lista.map((u) => {
            const esPropio = u.id === user?.id;
            const ocupado = cambiarActivo.isPending && cambiarActivo.variables?.usuario.id === u.id;
            return (
              <li key={u.id} className="flex flex-col lg:flex-row lg:items-center gap-3 p-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`font-semibold break-words min-w-0 ${u.activo ? "text-slate-800" : "text-slate-500"}`}>{u.nombre}</span>
                    {esPropio && <span className="text-xs text-muted-foreground">(tú)</span>}
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${ESTILO_ROL[u.rol]}`}>{ETIQUETA_ROL[u.rol]}</span>
                    {!u.activo && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full border bg-amber-50 text-amber-800 border-amber-200">Desactivado</span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground break-all">{u.email}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditando(u)} aria-label={`Editar a ${u.nombre}`}>
                    <Pencil className="h-4 w-4 mr-2" />
                    Editar
                  </Button>
                  {!esPropio && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => setConClaveNueva(u)} aria-label={`Poner contraseña nueva a ${u.nombre}`}>
                        <KeyRound className="h-4 w-4 mr-2" />
                        Contraseña
                      </Button>
                      {u.activo ? (
                        <Button variant="outline" size="sm" disabled={ocupado} onClick={() => setPorDesactivar(u)} aria-label={`Desactivar a ${u.nombre}`} className="text-destructive hover:text-destructive">
                          <UserX className="h-4 w-4 mr-2" />
                          Desactivar
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" disabled={ocupado} onClick={() => cambiarActivo.mutate({ usuario: u, activo: true })} aria-label={`Activar a ${u.nombre}`} className="text-[#0e7734] hover:text-[#0e7734]">
                          <UserCheck className="h-4 w-4 mr-2" />
                          Activar
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editando && (
        <DialogoDatos
          usuario={editando === "nuevo" ? null : editando}
          esPropio={editando !== "nuevo" && editando.id === user?.id}
          onGuardar={guardarDatos}
          onCerrar={() => setEditando(null)}
        />
      )}

      {conClaveNueva && (
        <DialogoClave
          usuario={conClaveNueva}
          onCerrar={() => setConClaveNueva(null)}
          onGuardar={async (clave) => {
            await ejecutar(
              () => actualizarUsuario(conClaveNueva.id, { clave }, csrfToken ?? ""),
              "Contraseña cambiada",
              "Entrégasela en privado y pídele que la cambie en «Mi cuenta»."
            );
            setConClaveNueva(null);
          }}
        />
      )}

      <AlertDialog open={porDesactivar !== null} onOpenChange={(abierto) => !abierto && setPorDesactivar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar a {porDesactivar?.nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Su sesión se cierra y no podrá volver a entrar. Sus notas, cotizaciones y contactos asignados se
              conservan, y puedes activarlo de nuevo cuando quieras.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (porDesactivar) cambiarActivo.mutate({ usuario: porDesactivar, activo: false });
                setPorDesactivar(null);
              }}
            >
              Desactivar usuario
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminUsuarios;
