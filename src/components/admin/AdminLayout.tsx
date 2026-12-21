import React, { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import AdminNavbar from "./AdminNavbar";
import AdminSidebar from "./AdminSidebar";
import AdminNavLinks from "./AdminNavLinks";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const AdminLayout: React.FC = () => {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

  // Si la ruta cambia por cualquier vía (atrás, un enlace dentro de la página), el menú móvil se cierra
  useEffect(() => {
    setMenuAbierto(false);
  }, [pathname]);

  // Al pasar a escritorio (md = 768 px) la barra lateral ya está visible: se cierra el menú móvil y su fondo oscuro
  useEffect(() => {
    const escritorio = window.matchMedia("(min-width: 768px)");
    const alCambiar = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuAbierto(false);
    };
    escritorio.addEventListener("change", alCambiar);
    return () => escritorio.removeEventListener("change", alCambiar);
  }, []);

  return (
    <div className="flex h-screen bg-slate-50 w-full overflow-hidden text-slate-900">
      <AdminSidebar />

      {/* Menú móvil: el mismo de la barra lateral, en un panel deslizable */}
      <Sheet open={menuAbierto} onOpenChange={setMenuAbierto}>
        <SheetContent
          side="left"
          aria-describedby={undefined}
          className="md:hidden w-64 max-w-[85vw] p-0 bg-[#2b358e] text-white border-white/10 flex flex-col"
        >
          <div className="p-6 border-b border-white/10">
            <SheetTitle className="text-2xl font-bold text-white tracking-wide">G-Calls</SheetTitle>
            <p className="text-sm text-white/70 mt-1 font-medium">Panel administrativo</p>
          </div>
          <div className="flex-1 overflow-y-auto">
            <AdminNavLinks onNavigate={() => setMenuAbierto(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar onAbrirMenu={() => setMenuAbierto(true)} menuAbierto={menuAbierto} />
        <main className="relative flex-1 overflow-y-auto">
          {/* El contenedor principal permite crecer al Outlet */}
          <div className="w-full h-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
