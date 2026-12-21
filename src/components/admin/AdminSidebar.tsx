import React from "react";
import AdminNavLinks from "./AdminNavLinks";

/** Barra lateral de escritorio (md en adelante). En móvil el mismo menú se abre desde la barra superior. */
const AdminSidebar: React.FC = () => {
  return (
    <aside className="w-64 bg-[#2b358e] text-white flex-col hidden md:flex flex-shrink-0 min-h-screen">
      <div className="p-6 border-b border-white/10">
        <h2 className="text-2xl font-bold text-white tracking-wide">G-Calls</h2>
        <p className="text-sm text-white/70 mt-1 font-medium">Panel administrativo</p>
      </div>

      <AdminNavLinks />

      <div className="p-4 border-t border-white/10 text-center">
        <p className="text-xs text-white/50">G-Calls S.A.S &copy; 2026</p>
      </div>
    </aside>
  );
};

export default AdminSidebar;
