import React from "react";
import { NavLink } from "react-router-dom";
import { LayoutDashboard, Users, PenSquare, Briefcase, FileText, UserCog, KeyRound } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface NavItem {
  name: string;
  icon: React.ComponentType<{ className?: string }>;
  to?: string;
  end?: boolean;
  disabled?: boolean;
  /** Solo la ve el administrador (el servidor vuelve a comprobar el rol) */
  soloAdmin?: boolean;
}

/** Opciones del menú del panel: una sola lista para la barra lateral (escritorio) y el menú móvil */
const NAV_ITEMS: NavItem[] = [
  { name: "Dashboard", icon: LayoutDashboard, to: "/admin", end: true },
  { name: "Contactos", icon: Users, to: "/admin/contactos" },
  { name: "Contenidos", icon: PenSquare, to: "/admin/contenidos" },
  { name: "Servicios", icon: Briefcase, to: "/admin/servicios" },
  { name: "Cotizaciones", icon: FileText, to: "/admin/cotizaciones" },
  { name: "Usuarios", icon: UserCog, to: "/admin/usuarios", soloAdmin: true },
  { name: "Mi cuenta", icon: KeyRound, to: "/admin/mi-cuenta" },
];

interface AdminNavLinksProps {
  /** Se llama al elegir una opción (el menú móvil lo usa para cerrarse) */
  onNavigate?: () => void;
}

const AdminNavLinks: React.FC<AdminNavLinksProps> = ({ onNavigate }) => {
  const { user } = useAuth();

  return (
    <nav className="flex-1 py-6 px-4 space-y-2" aria-label="Menú del panel">
      {NAV_ITEMS.filter((item) => !item.soloAdmin || user?.rol === "admin").map((item) => {
        const Icon = item.icon;

        if (item.disabled || !item.to) {
          return (
            <button
              key={item.name}
              disabled
              className="w-full flex items-center justify-between px-4 py-3 rounded-md text-left text-white/40 cursor-not-allowed transition-colors"
            >
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 flex-shrink-0" />
                <span className="font-medium">{item.name}</span>
              </div>
              <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-white/40 font-semibold">
                Próximamente
              </span>
            </button>
          );
        }

        return (
          <NavLink
            key={item.name}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `w-full flex items-center gap-3 px-4 py-3 rounded-md text-left transition-colors focus:outline-none focus:ring-2 focus:ring-white/20 ${
                isActive
                  ? "bg-white/20 text-white font-semibold shadow-sm"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              }`
            }
          >
            <Icon className="h-5 w-5 flex-shrink-0" />
            <span className="font-medium">{item.name}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};

export default AdminNavLinks;
