import { useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
} from "react-router-dom";
import Swal from "sweetalert2";
import Home from "./components/home/Home";
import Login from "./components/Login";
import Inventario from "./components/inventario/Inventario";
import Reports from "./components/reports/Reports";
import Users from "./components/Users/Users";
import Clientes from "./components/clientes/Clientes";
import ClienteDetalle from "./components/clientes/ClienteDetalle";
import Ventas from "./components/ventas/Ventas";
import Rutas from "./components/Rutas/Rutas";
import { PoliticaPrivacidad, Terminos } from "./components/legal/LegalDocs";
import { getToken } from "./utils/api";

/**
 * Protege una ruta: si no hay token Sanctum guardado, redirige al login.
 */
function ProtectedRoute({ children }) {
  const token = getToken();
  if (!token) {
    return <Navigate to="/" replace />;
  }
  return children;
}

/**
 * Escucha el evento "auth:expired" que dispara api.js cuando el back devuelve 401.
 * Redirige al login y muestra un toast — una sola vez aunque haya varios 401 en ráfaga.
 */
function AuthExpiredListener() {
  const navigate = useNavigate();
  useEffect(() => {
    let cooldown = false;
    const handler = () => {
      if (cooldown) return;
      cooldown = true;
      navigate("/", { replace: true });
      Swal.fire({
        icon: "info",
        title: "Sesión expirada",
        text: "Por favor inicia sesión nuevamente.",
        toast: true,
        position: "top-end",
        timer: 2800,
        showConfirmButton: false,
      });
      setTimeout(() => {
        cooldown = false;
      }, 3000);
    };
    window.addEventListener("auth:expired", handler);
    return () => window.removeEventListener("auth:expired", handler);
  }, [navigate]);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <AuthExpiredListener />
      <Routes>
        <Route path="/" element={<Login />} />
        {/* Páginas legales públicas (Ley 1581 / auditoría 3.4) */}
        <Route path="/privacidad" element={<PoliticaPrivacidad />} />
        <Route path="/terminos" element={<Terminos />} />
        <Route
          path="/home"
          element={
            <ProtectedRoute>
              <Home />
            </ProtectedRoute>
          }
        />
        <Route
          path="/inventario"
          element={
            <ProtectedRoute>
              <Inventario />
            </ProtectedRoute>
          }
        />
        <Route path="/productos" element={<Navigate to="/inventario" replace />} />
        <Route
          path="/clientes"
          element={
            <ProtectedRoute>
              <Clientes />
            </ProtectedRoute>
          }
        />
        <Route
          path="/clientes/:id"
          element={
            <ProtectedRoute>
              <ClienteDetalle />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ventas"
          element={
            <ProtectedRoute>
              <Ventas />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rutas"
          element={
            <ProtectedRoute>
              <Rutas />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reportes"
          element={
            <ProtectedRoute>
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/usuarios"
          element={
            <ProtectedRoute>
              <Users />
            </ProtectedRoute>
          }
        />
        {/* Catch-all: cualquier ruta desconocida → al login */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
