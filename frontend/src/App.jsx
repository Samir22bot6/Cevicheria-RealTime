import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import RutaProtegida from './components/RutaProtegida';
import HomeRedirect from './views/HomeRedirect';
import LoginView from './views/LoginView';
import ClienteView from './views/ClienteView';
import CocinaKdsView from './views/CocinaKdsView';
import MozosAdminView from './views/MozosAdminView';
import MozoView from './views/MozoView';
import CajeroView from './views/CajeroView';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-[#F6F8F7] text-[#0B192C]">
          <Routes>
            {/* Raíz aislada según estado de sesión */}
            <Route path="/" element={<HomeRedirect />} />

            {/* Login para personal */}
            <Route path="/login" element={<LoginView />} />

            {/* Carta Digital para clientes (guarda su QR en sessionStorage) */}
            <Route path="/mesa/:qrToken" element={<ClienteView />} />

            {/* Panel de Mozo (Atención en salón, llamados y entrega) */}
            <Route
              path="/mozo"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'MOZO']}>
                  <MozoView />
                </RutaProtegida>
              }
            />

            {/* Panel de Cajero (Cobros, cierre de mesa y cuadre de caja) */}
            <Route
              path="/cajero"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'CAJERO']}>
                  <CajeroView />
                </RutaProtegida>
              }
            />

            {/* Pantalla KDS Cocina General */}
            <Route
              path="/cocina"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'COCINA_FRIA', 'COCINA_CALIENTE']}>
                  <CocinaKdsView />
                </RutaProtegida>
              }
            />

            {/* Pantalla KDS Cocina Fría (Barra Fría) */}
            <Route
              path="/cocina-fria"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'COCINA_FRIA']}>
                  <CocinaKdsView estacionProp="BARRA_FRIA" />
                </RutaProtegida>
              }
            />

            {/* Pantalla KDS Cocina Caliente */}
            <Route
              path="/cocina-caliente"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'COCINA_CALIENTE']}>
                  <CocinaKdsView estacionProp="COCINA_CALIENTE" />
                </RutaProtegida>
              }
            />

            {/* Panel de Control y Administración (Admin) */}
            <Route
              path="/admin"
              element={
                <RutaProtegida rolesPermitidos={['ADMIN', 'MOZO', 'CAJERO']}>
                  <MozosAdminView />
                </RutaProtegida>
              }
            />

            {/* Redirección por defecto */}
            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
