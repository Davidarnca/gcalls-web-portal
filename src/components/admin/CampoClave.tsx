import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CampoClaveProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  /** Muestra el texto al abrir (contraseña recién generada) */
  visibleInicial?: boolean;
  accion?: React.ReactNode;
}

/** Campo de contraseña con botón para mostrarla, texto de ayuda y error */
const CampoClave = React.forwardRef<HTMLInputElement, CampoClaveProps>(
  ({ id, etiqueta, error, ayuda, visibleInicial = false, accion, ...props }, ref) => {
    const [visible, setVisible] = useState(visibleInicial);
    const mensaje = error ?? ayuda;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 min-h-6">
          <Label htmlFor={id}>{etiqueta}</Label>
          {accion}
        </div>
        <div className="relative">
          <Input
            {...props}
            ref={ref}
            id={id}
            type={visible ? "text" : "password"}
            className="pr-10"
            aria-invalid={Boolean(error)}
            aria-describedby={mensaje ? `${id}-ayuda` : undefined}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-slate-700 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        {mensaje && (
          <p id={`${id}-ayuda`} className={`text-xs ${error ? "text-destructive font-medium" : "text-muted-foreground"}`}>
            {mensaje}
          </p>
        )}
      </div>
    );
  }
);
CampoClave.displayName = "CampoClave";

export default CampoClave;
