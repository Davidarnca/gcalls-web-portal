import React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { cambiarMiClave } from "@/lib/api/admin-usuarios";
import { ErrorApi } from "@/lib/api/admin-servicios";
import { CLAVE_MIN, DESCRIPCION_ROL, ETIQUETA_ROL, esquemaClave } from "@/lib/usuarios";
import CampoClave from "@/components/admin/CampoClave";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";

const esquema = z
  .object({
    actual: z.string().min(1, "Escribe tu contraseña actual."),
    nueva: esquemaClave,
    repetir: z.string().min(1, "Repite la contraseña nueva."),
  })
  .refine((v) => v.nueva === v.repetir, { path: ["repetir"], message: "No coincide con la contraseña nueva." })
  .refine((v) => v.nueva !== v.actual, { path: ["nueva"], message: "Debe ser distinta de la actual." });

type Formulario = z.infer<typeof esquema>;

const VACIO: Formulario = { actual: "", nueva: "", repetir: "" };

const MiCuenta: React.FC = () => {
  const { user, csrfToken, checkSession } = useAuth();
  const { register, handleSubmit, reset, setError, formState } = useForm<Formulario>({
    resolver: zodResolver(esquema),
    defaultValues: VACIO,
  });
  const { errors } = formState;

  const cambiar = useMutation({
    mutationFn: (v: Formulario) => cambiarMiClave(v.actual, v.nueva, csrfToken ?? ""),
    onSuccess: () => {
      reset(VACIO);
      toast.success("Contraseña actualizada", {
        description: "Si tenías el panel abierto en otro equipo, esa sesión se cerró.",
      });
    },
    onError: async (err) => {
      if (err instanceof ErrorApi) {
        if (err.status === 401 || err.status === 409) {
          toast.error("Tu sesión ya no es válida", { description: "Inicia sesión nuevamente para continuar." });
          await checkSession();
          return;
        }
        if (err.errors?.actual) setError("actual", { message: err.errors.actual }, { shouldFocus: true });
        if (err.errors?.nueva) setError("nueva", { message: err.errors.nueva });
        if (err.errors) return;
      }
      toast.error("No se pudo cambiar la contraseña", {
        description: err instanceof Error ? err.message : "Intenta de nuevo.",
      });
    },
  });

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-2xl mx-auto">
      <div className="bg-white p-6 rounded-lg shadow-sm border space-y-4">
        <h1 className="text-2xl md:text-3xl font-bold text-[#2b358e]">Mi cuenta</h1>
        <dl className="grid sm:grid-cols-[8rem_1fr] gap-x-4 gap-y-1 sm:gap-y-3 text-sm">
          <dt className="text-muted-foreground">Nombre</dt>
          <dd className="font-medium text-slate-800 break-words">{user?.nombre}</dd>
          <dt className="text-muted-foreground mt-2 sm:mt-0">Correo</dt>
          <dd className="font-medium text-slate-800 break-all">{user?.email}</dd>
          <dt className="text-muted-foreground mt-2 sm:mt-0">Rol</dt>
          <dd>
            {user && (
              <>
                <span className="font-medium text-slate-800">{ETIQUETA_ROL[user.rol]}</span>
                <span className="block text-muted-foreground">{DESCRIPCION_ROL[user.rol]}</span>
              </>
            )}
          </dd>
        </dl>
        {user?.rol !== "admin" && (
          <p className="text-xs text-muted-foreground border-t pt-3">
            Para corregir tu nombre, correo o rol, pídeselo a un administrador.
          </p>
        )}
      </div>

      <form
        onSubmit={handleSubmit((v) => cambiar.mutate(v))}
        noValidate
        className="bg-white p-6 rounded-lg shadow-sm border space-y-4"
      >
        <h2 className="text-lg font-semibold text-slate-800">Cambiar contraseña</h2>
        {/* Ayuda a los gestores de contraseñas a saber de qué cuenta es */}
        <input type="email" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        <CampoClave
          id="clave-actual"
          etiqueta="Contraseña actual"
          autoComplete="current-password"
          error={errors.actual?.message}
          {...register("actual")}
        />
        <CampoClave
          id="clave-nueva"
          etiqueta="Contraseña nueva"
          autoComplete="new-password"
          ayuda={`Mínimo ${CLAVE_MIN} caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.`}
          error={errors.nueva?.message}
          {...register("nueva")}
        />
        <CampoClave
          id="clave-repetir"
          etiqueta="Repite la contraseña nueva"
          autoComplete="new-password"
          error={errors.repetir?.message}
          {...register("repetir")}
        />
        <Button type="submit" disabled={cambiar.isPending} className="bg-[#0e7734] hover:bg-[#0e7734]/90 text-white">
          {cambiar.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          {cambiar.isPending ? "Guardando..." : "Cambiar contraseña"}
        </Button>
      </form>
    </div>
  );
};

export default MiCuenta;
