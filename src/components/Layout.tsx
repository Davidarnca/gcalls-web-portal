import { ReactNode, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Navbar from "./Navbar";
import Footer from "./Footer";
import FloatingWhatsApp from "./FloatingWhatsApp";

const TITULO_BASE = "G-Calls S.A.S";
// Título de pestaña por página. Inicio conserva el de index.html; los servicios lo fijan ServicioDetalle.
const TITULOS: Record<string, string> = {
  "/decalogo": "Principios",
  "/quienes-somos": "Quiénes Somos",
  "/nuestro-equipo": "Nuestro Equipo",
  "/nuestros-mercados": "Nuestros Mercados",
  "/que-gestionamos": "Qué Gestionamos",
  "/contactos": "Contactos",
};
const TITULO_INICIO = document.title;

interface LayoutProps {
  children: ReactNode;
}

const Layout = ({ children }: LayoutProps) => {
  const location = useLocation();
  const isHomePage = location.pathname === "/";

  useEffect(() => {
    const ruta = location.pathname;
    if (ruta.startsWith("/servicios/")) return;
    const titulo = TITULOS[ruta];
    document.title = titulo ? `${titulo} | ${TITULO_BASE}` : TITULO_INICIO;
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        {children}
      </main>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
};

export default Layout;
