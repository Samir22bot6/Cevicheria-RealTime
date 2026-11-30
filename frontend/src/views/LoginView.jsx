import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, KeyRound, ChefHat, AlertCircle, QrCode } from 'lucide-react';

export default function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const { iniciarSesion, estaAutenticado, usuario } = useAuth();
  const navigate = useNavigate();

  // Si ya es un comensal activo y no personal, redirigir a su mesa
  useEffect(() => {
    const qrTokenCliente = sessionStorage.getItem('cevicheria_cliente_qr');
    if (qrTokenCliente && !estaAutenticado) {
      navigate(`/mesa/${qrTokenCliente}`, { replace: true });
    } else if (estaAutenticado) {
      if (usuario?.rol === 'ADMIN') {
        navigate('/admin', { replace: true });
      } else if (usuario?.rol === 'MOZO') {
        navigate('/mozo', { replace: true });
      } else if (usuario?.rol === 'CAJERO') {
        navigate('/cajero', { replace: true });
      } else if (usuario?.rol === 'COCINA_FRIA') {
        navigate('/cocina-fria', { replace: true });
      } else if (usuario?.rol === 'COCINA_CALIENTE') {
        navigate('/cocina-caliente', { replace: true });
      } else {
        navigate('/cocina', { replace: true });
      }
    }
  }, [estaAutenticado, usuario, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setCargando(true);

    try {
      const res = await api.login(email, password);
      if (res.ok && res.data) {
        // Limpiar posible sesión de cliente anterior al identificarse como personal
        sessionStorage.removeItem('cevicheria_cliente_qr');
        iniciarSesion(res.data.token, res.data.usuario);

        const rol = res.data.usuario.rol;
        if (rol === 'ADMIN') {
          navigate('/admin');
        } else if (rol === 'MOZO') {
          navigate('/mozo');
        } else if (rol === 'CAJERO') {
          navigate('/cajero');
        } else if (rol === 'COCINA_FRIA') {
          navigate('/cocina-fria');
        } else if (rol === 'COCINA_CALIENTE') {
          navigate('/cocina-caliente');
        } else {
          navigate('/cocina');
        }
      } else {
        setError(res.error || 'Credenciales inválidas');
      }
    } catch (err) {
      setError('Error al conectar con el servidor');
    } finally {
      setCargando(false);
    }
  };

  const simularQrMesa7 = () => {
    const qrMesa7 = '77777777-7777-4777-8777-877777777777';
    sessionStorage.setItem('cevicheria_cliente_qr', qrMesa7);
    navigate(`/mesa/${qrMesa7}`);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Cabecera */}
        <div className="text-center mb-6">
          <div className="inline-flex p-1.5 rounded-full bg-white border-2 border-[#0E6B7E]/20 mb-3 shadow-md">
            <img
              src="/logo.jpg"
              alt="Sin Espinas"
              className="w-16 h-16 rounded-full object-cover"
            />
          </div>
          <h1 className="titulo-retro-lg text-slate-900 text-2xl tracking-wide">Acceso de Personal</h1>
          <p className="text-xs text-[#0E6B7E] font-black mt-1 uppercase tracking-widest">
            CEVICHERÍA SIN ESPINAS
          </p>
          <p className="text-[11px] text-slate-500 font-medium">Sistema Interno de Gestión y Pantallas KDS</p>
        </div>

        {/* Tarjeta Login con Cenefa */}
        <div className="bg-white border border-[#0E6B7E]/20 rounded-3xl shadow-xl overflow-hidden">
          <div className="h-3 w-full borde-ajedrez" />

          <div className="p-6 sm:p-8">
            {error && (
              <div className="mb-4 bg-rose-50 border border-rose-300 text-rose-800 text-xs rounded-xl p-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@cevicheria.com"
                    className="w-full bg-[#F6F8F7] border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B7E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#F6F8F7] border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B7E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={cargando}
                className="w-full bg-[#0E6B7E] hover:bg-[#0A5666] disabled:opacity-50 text-white font-black py-3 rounded-xl text-xs transition shadow-md shadow-[#0E6B7E]/20 mt-2 cursor-pointer active:scale-98"
              >
                {cargando ? 'Iniciando Sesión...' : 'Entrar al Sistema'}
              </button>
            </form>

            {/* Accesos rápidos de desarrollo */}
            <div className="mt-6 pt-5 border-t border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2 text-center">
                Credenciales de Prueba (RBAC)
              </span>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setEmail('admin@cevicheria.com');
                    setPassword('Admin123!');
                  }}
                  className="bg-[#F6F8F7] hover:bg-[#E2F1F3] border border-[#0E6B7E]/20 text-slate-700 rounded-xl p-2.5 text-left transition cursor-pointer"
                >
                  <strong className="block text-[#0E6B7E]">Admin General</strong>
                  admin@cevicheria.com
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmail('cocina@cevicheria.com');
                    setPassword('Cocina123!');
                  }}
                  className="bg-[#F6F8F7] hover:bg-[#E2F1F3] border border-[#0E6B7E]/20 text-slate-700 rounded-xl p-2.5 text-left transition cursor-pointer"
                >
                  <strong className="block text-amber-600">Jefe de Cocina</strong>
                  cocina@cevicheria.com
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Acceso para Comensales / Simulación QR */}
        <div className="mt-6 text-center">
          <button
            onClick={simularQrMesa7}
            className="inline-flex items-center gap-2 bg-white hover:bg-[#E2F1F3] border border-[#0E6B7E]/30 text-[#0E6B7E] text-xs font-bold px-4 py-2.5 rounded-full transition shadow-xs cursor-pointer active:scale-95"
          >
            <QrCode className="w-3.5 h-3.5 text-[#0E6B7E]" />
            Simular Escaneo QR Mesa M-07 (Comensal)
          </button>
        </div>
      </div>
    </div>
  );
}

