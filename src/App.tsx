import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Outlet } from "react-router-dom";
import ScrollToTop from "./components/ScrollToTop";
import Layout from "./components/Layout";

import Index from "./pages/Index";
import Decalogo from "./pages/Decalogo";
import QuienesSomos from "./pages/QuienesSomos";
import NuestroEquipo from "./pages/NuestroEquipo";
import NuestrosMercados from "./pages/NuestrosMercados";
import QueGestionamos from "./pages/QueGestionamos";
import Contactos from "./pages/Contactos";
import NotFound from "./pages/NotFound";

import Mantenimiento from "./components/Mantenimiento";

// Contextos y Componentes Administrativos
import { AuthProvider } from "./contexts/AuthContext";
import ProtectedRoute from "./components/admin/ProtectedRoute";
import AdminLayout from "./components/admin/AdminLayout";
import Login from "./pages/admin/Login";
import Dashboard from "./pages/admin/Dashboard";
import AdminContactos from "./pages/admin/Contactos";
import AdminContactoDetalle from "./pages/admin/ContactoDetalle";
import AdminCotizacionEditar from "./pages/admin/CotizacionEditar";
import AdminCotizaciones from "./pages/admin/Cotizaciones";
import AdminContenidos from "./pages/admin/Contenidos";
import AdminContenidoInicio from "./pages/admin/ContenidoInicio";
import AdminContenidoIdentidad from "./pages/admin/ContenidoIdentidad";
import AdminContenidoEquipo from "./pages/admin/ContenidoEquipo";
import AdminContenidoQuienesSomos from "./pages/admin/ContenidoQuienesSomos";
import AdminContenidoDecalogo from "./pages/admin/ContenidoDecalogo";
import AdminContenidoMercados from "./pages/admin/ContenidoMercados";
import AdminContenidoQueGestionamos from "./pages/admin/ContenidoQueGestionamos";
import AdminServicios from "./pages/admin/Servicios";
import AdminServicioEditar from "./pages/admin/ServicioEditar";
import AdminUsuarios from "./pages/admin/Usuarios";
import AdminMiCuenta from "./pages/admin/MiCuenta";
import ServicioDetalle from "./pages/ServicioDetalle";

// Evaluación segura del flag de mantenimiento con fallback defensivo
// Si rawMaintenanceEnv no está definido o es "true", se considera en mantenimiento.
// Solo se desactiva si explícitamente es "false".
const rawMaintenanceEnv = import.meta.env.VITE_MAINTENANCE_MODE;
const IS_MAINTENANCE_MODE = rawMaintenanceEnv !== "false";

const queryClient = new QueryClient();

const App = () => {
  const isLocalDev = import.meta.env.DEV;

  // Estado de mantenimiento aplicable solo a rutas públicas
  const isMaintenanceActive = IS_MAINTENANCE_MODE && !isLocalDev;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner />
        <AuthProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              {/* === RUTAS ADMINISTRATIVAS === */}
              <Route path="/admin/login" element={<Login />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="contactos" element={<AdminContactos />} />
                  <Route path="contactos/:id" element={<AdminContactoDetalle />} />
                  <Route path="contactos/:leadId/cotizaciones/nueva" element={<AdminCotizacionEditar />} />
                  <Route path="cotizaciones" element={<AdminCotizaciones />} />
                  <Route path="cotizaciones/:id" element={<AdminCotizacionEditar />} />
                  <Route path="contenidos" element={<AdminContenidos />} />
                  <Route path="contenidos/inicio" element={<AdminContenidoInicio />} />
                  <Route path="contenidos/identidad" element={<AdminContenidoIdentidad />} />
                  <Route path="contenidos/quienes-somos" element={<AdminContenidoQuienesSomos />} />
                  <Route path="contenidos/decalogo" element={<AdminContenidoDecalogo />} />
                  <Route path="contenidos/mercados" element={<AdminContenidoMercados />} />
                  <Route path="contenidos/que-gestionamos" element={<AdminContenidoQueGestionamos />} />
                  <Route path="contenidos/equipo" element={<AdminContenidoEquipo />} />
                  <Route path="servicios" element={<AdminServicios />} />
                  <Route path="servicios/:id" element={<AdminServicioEditar />} />
                  <Route path="usuarios" element={<AdminUsuarios />} />
                  <Route path="mi-cuenta" element={<AdminMiCuenta />} />
                </Route>
              </Route>

              {/* === RUTAS PÚBLICAS === */}
              <Route
                element={
                  isMaintenanceActive ? (
                    <Mantenimiento />
                  ) : (
                    <Layout>
                      <Outlet />
                    </Layout>
                  )
                }
              >
                <Route path="/" element={<Index />} />
                <Route path="/decalogo" element={<Decalogo />} />
                <Route path="/quienes-somos" element={<QuienesSomos />} />
                <Route path="/nuestro-equipo" element={<NuestroEquipo />} />
                <Route path="/nuestros-mercados" element={<NuestrosMercados />} />
                <Route path="/que-gestionamos" element={<QueGestionamos />} />
                <Route path="/servicios/:slug" element={<ServicioDetalle />} />
                <Route path="/contactos" element={<Contactos />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
