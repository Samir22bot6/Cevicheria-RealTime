import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, socket } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast, ToastContainer } from '../components/Toast';
import {
  Receipt,
  DollarSign,
  CreditCard,
  CheckCircle2,
  Clock,
  LogOut,
  RefreshCw,
  Search,
  Check,
  X,
  AlertTriangle,
  QrCode,
  Users
} from 'lucide-react';

export default function CajeroView() {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const { showToast, toasts, dismissToast } = useToast();

  const [mesas, setMesas] = useState([]);
  const [metricas, setMetricas] = useState({
    total_recaudado: 0,
    total_propinas: 0,
    total_tickets: 0,
    por_metodo: { YAPE: 0, PLIN: 0, TARJETA: 0, EFECTIVO: 0 }
  });
  const [ticketsPrepago, setTicketsPrepago] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Modal de cobro de mesa
  const [modalCobro, setModalCobro] = useState({
    abierto: false,
    mesa: null,
    cuenta: null,
    metodo: 'EFECTIVO',
    propina: 0,
    procesando: false
  });

  const cargarDatos = async () => {
    try {
      setCargando(true);
      const [resMesas, resMetricas, resTickets] = await Promise.all([
        api.cajeroListarMesas(),
        api.cajeroObtenerMetricas(),
        api.cajaListarTicketsPendientes()
      ]);

      if (resMesas?.ok) setMesas(resMesas.data || []);
      if (resMetricas?.ok) setMetricas(resMetricas.data || metricas);
      if (resTickets?.ok) setTicketsPrepago(resTickets.data || []);
    } catch (e) {
      console.error('Error cargando panel cajero:', e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();

    // Sincronización en tiempo real vía WebSockets
    socket.emit('unirse_mozos');

    socket.on('pago_procesado', () => {
      cargarDatos();
    });

    socket.on('alerta_mesa', () => {
      cargarDatos();
    });

    socket.on('nuevo_pedido_item', () => {
      cargarDatos();
    });

    return () => {
      socket.off('pago_procesado');
      socket.off('alerta_mesa');
      socket.off('nuevo_pedido_item');
    };
  }, []);

  // Abrir modal de cobro para una mesa
  const abrirCobroMesa = async (mesa) => {
    try {
      const resCuenta = await api.obtenerCuenta(mesa.id_sesion);
      if (resCuenta?.ok) {
        setModalCobro({
          abierto: true,
          mesa,
          cuenta: resCuenta.data,
          metodo: 'EFECTIVO',
          propina: 0,
          procesando: false
        });
      }
    } catch (e) {
      showToast('error', 'Error', 'No se pudo cargar la cuenta de la mesa.');
    }
  };

  // Ejecutar cobro y liberar mesa
  const ejecutarCobro = async () => {
    if (!modalCobro.cuenta) return;
    setModalCobro(prev => ({ ...prev, procesando: true }));

    try {
      const res = await api.cajeroCobrarMesa({
        id_sesion: modalCobro.cuenta.id_sesion,
        monto: modalCobro.cuenta.saldo_pendiente,
        metodo_pago: modalCobro.metodo,
        propina: Number(modalCobro.propina) || 0
      });

      if (res.ok) {
        showToast('success', '¡Pago Exitoso!', `Mesa ${modalCobro.mesa?.numero_mesa} pagada y liberada.`);
        setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false });
        cargarDatos();
      } else {
        showToast('error', 'Error en cobro', res.error || 'Ocurrió un error inesperado.');
      }
    } catch (e) {
      showToast('error', 'Error', 'No se pudo registrar el cobro.');
    } finally {
      setModalCobro(prev => ({ ...prev, procesando: false }));
    }
  };

  // Confirmar cobro de ticket prepago en caja (para comensal que eligió Pagar en Caja)
  const confirmarTicketPrepago = async (id_pedido, codigo_ticket) => {
    try {
      const res = await api.cajaConfirmarCobro({
        id_pedido,
        codigo_ticket,
        metodo_pago: 'EFECTIVO'
      });
      if (res.ok) {
        showToast('success', '¡Ticket Pagado!', `Ticket ${codigo_ticket} enviado a cocina.`);
        cargarDatos();
      } else {
        showToast('error', 'Error', res.error || 'No se pudo confirmar el cobro.');
      }
    } catch (e) {
      showToast('error', 'Error', 'Fallo al procesar el ticket.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#0B192C] flex flex-col pb-12">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* HEADER SUPERIOR RETRO COSTERA MARINA */}
      <header className="sticky top-0 z-40 bg-[#0E6B7E] text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center font-black">
              💵
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#84CC16] block leading-none">
                PANEL DE CAJA Y COBRANZAS
              </span>
              <h1 className="titulo-retro text-lg text-white tracking-wide mt-0.5">
                CAJERO OPERATIVO
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <span className="text-xs font-bold text-white block">
                {usuario?.nombres} {usuario?.apellidos}
              </span>
              <span className="text-[10px] text-cyan-200 uppercase font-semibold">
                Rol: {usuario?.rol || 'CAJERO'}
              </span>
            </div>

            {usuario?.rol === 'ADMIN' && (
              <Link
                to="/admin"
                className="bg-[#0B192C] text-[#84CC16] hover:bg-slate-900 px-3 py-1.5 rounded-xl text-xs font-black transition border border-[#84CC16]/40 shadow-xs"
              >
                Panel Admin →
              </Link>
            )}

            <button
              onClick={cargarDatos}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              title="Refrescar datos"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                cerrarSesion();
                navigate('/login');
              }}
              className="p-2 rounded-xl bg-red-600/80 hover:bg-red-600 text-white transition cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cenefa Ajedrezada Marina */}
        <div
          className="h-2 w-full"
          style={{
            background: 'repeating-conic-gradient(#ffffff 0% 25%, #0E6B7E 0% 50%) 50% / 10px 10px'
          }}
        />
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="max-w-6xl mx-auto px-4 pt-5 w-full flex-1 space-y-6">
        {/* MÉTRICAS DEL TURNO DE CAJA */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 rounded-3xl border border-[#0E6B7E]/20 shadow-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              TOTAL RECAUDADO
            </span>
            <span className="text-2xl font-black text-[#0B192C] mt-1 block">
              S/ {(metricas.total_recaudado || 0).toFixed(2)}
            </span>
            <span className="text-[10px] text-emerald-600 font-bold">
              {metricas.total_tickets || 0} tickets cobrados
            </span>
          </div>

          <div className="bg-white p-4 rounded-3xl border border-[#0E6B7E]/20 shadow-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              YAPE / PLIN
            </span>
            <span className="text-xl font-black text-purple-700 mt-1 block">
              S/ {((metricas.por_metodo?.YAPE || 0) + (metricas.por_metodo?.PLIN || 0)).toFixed(2)}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">Billeteras digitales</span>
          </div>

          <div className="bg-white p-4 rounded-3xl border border-[#0E6B7E]/20 shadow-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              TARJETA / POS
            </span>
            <span className="text-xl font-black text-blue-700 mt-1 block">
              S/ {(metricas.por_metodo?.TARJETA || 0).toFixed(2)}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">Crédito y débito</span>
          </div>

          <div className="bg-white p-4 rounded-3xl border border-[#0E6B7E]/20 shadow-xs">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              EFECTIVO EN CAJA
            </span>
            <span className="text-xl font-black text-emerald-700 mt-1 block">
              S/ {(metricas.por_metodo?.EFECTIVO || 0).toFixed(2)}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">
              Propinas: S/ {(metricas.total_propinas || 0).toFixed(2)}
            </span>
          </div>
        </div>

        {/* COLA DE TICKETS PENDIENTES DE COBRO EN CAJA (PREPAGO EN MOSTRADOR) */}
        {ticketsPrepago.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-3xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-700 animate-pulse" />
                <h3 className="font-black text-sm text-amber-950 uppercase tracking-wide">
                  Tickets por cobrar en Caja ({ticketsPrepago.length})
                </h3>
              </div>
              <span className="text-xs text-amber-800 font-semibold">
                Comensales con pago en caja presencial
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {ticketsPrepago.map(tk => (
                <div key={tk.id_pedido} className="bg-white p-4 rounded-2xl border border-amber-300 shadow-xs space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-mono font-black text-[#0B192C] bg-amber-100 px-2 py-0.5 rounded-lg">
                      {tk.codigo_ticket || tk.numero_ticket}
                    </span>
                    <span className="font-bold text-[#0E6B7E]">Mesa {tk.numero_mesa}</span>
                  </div>

                  <p className="text-xs text-slate-600 truncate">
                    {tk.items?.map(it => `${it.cantidad}x ${it.plato_nombre || it.nombre}`).join(', ')}
                  </p>

                  <div className="flex justify-between items-center pt-1 border-t border-slate-100">
                    <span className="text-base font-black text-slate-900">
                      S/ {(Number(tk.monto_total || 0)).toFixed(2)}
                    </span>
                    <button
                      onClick={() => confirmarTicketPrepago(tk.id_pedido, tk.codigo_ticket || tk.numero_ticket)}
                      className="bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black text-xs px-3 py-1.5 rounded-xl transition shadow-xs cursor-pointer"
                    >
                      Cobrar y Enviar ✓
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MESAS ACTIVAS CON CONSUMO PENDIENTE */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-[#0B192C]">Mesas en Salón con Consumo</h2>
              <p className="text-xs text-slate-500">
                Selecciona una mesa para liquidar el saldo total y liberarla.
              </p>
            </div>
          </div>

          {cargando ? (
            <div className="py-12 text-center text-slate-400 font-bold">
              Cargando cuentas de mesas...
            </div>
          ) : mesas.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center border border-slate-200 text-slate-400 font-bold">
              No hay mesas con cuentas abiertas en este momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {mesas.map(m => {
                const tieneSaldo = Number(m.saldo_pendiente) > 0;
                return (
                  <div
                    key={m.id_sesion}
                    className="bg-white rounded-3xl p-5 border border-[#0E6B7E]/20 shadow-xs flex flex-col justify-between space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-2xl font-black text-[#0B192C]">
                          {m.numero_mesa}
                        </span>
                        <span className="text-[10px] text-slate-400 block font-semibold">
                          Sesión: {m.id_sesion?.slice(0, 8)}...
                        </span>
                      </div>
                      <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                        tieneSaldo ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                      }`}>
                        {tieneSaldo ? 'Por Cobrar' : 'Pagado'}
                      </span>
                    </div>

                    <div className="bg-[#F6F8F7] p-3 rounded-2xl space-y-1 text-xs">
                      <div className="flex justify-between text-slate-500">
                        <span>Total consumido:</span>
                        <span className="font-bold text-slate-800">S/ {Number(m.total_consumido || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Abonado:</span>
                        <span className="font-bold text-emerald-600">S/ {Number(m.total_pagado || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-black pt-1 border-t border-slate-200">
                        <span className="text-slate-800">Saldo Pendiente:</span>
                        <span className="text-[#0E6B7E]">S/ {Number(m.saldo_pendiente || 0).toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => abrirCobroMesa(m)}
                      className="w-full bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-bold py-2.5 rounded-xl text-xs transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Receipt className="w-4 h-4 text-[#84CC16]" />
                      Cobrar y Liberar Mesa
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* MODAL COBRO Y LIBERACIÓN DE MESA */}
      {modalCobro.abierto && modalCobro.cuenta && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border-2 border-[#0E6B7E]/20 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0E6B7E] text-white p-4 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base">Cobro en Mesa {modalCobro.mesa?.numero_mesa}</h3>
                <span className="text-xs text-cyan-200">
                  Total a liquidar: S/ {Number(modalCobro.cuenta.saldo_pendiente || 0).toFixed(2)}
                </span>
              </div>
              <button
                onClick={() => setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false })}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Método de cobro */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-2">Selecciona Método de Pago:</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'EFECTIVO', label: '💵 Efectivo' },
                    { id: 'YAPE', label: '💜 Yape' },
                    { id: 'PLIN', label: '💙 Plin' },
                    { id: 'POS_FISICO', label: '💳 Tarjeta / POS' }
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setModalCobro(prev => ({ ...prev, metodo: m.id }))}
                      className={`p-3 rounded-2xl text-xs font-bold border transition text-left cursor-pointer ${
                        modalCobro.metodo === m.id
                          ? 'border-[#0E6B7E] bg-[#E2F1F3] text-[#0E6B7E] ring-2 ring-[#0E6B7E]/30 font-black'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Propina voluntaria */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Propina recibida en soles (S/):</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={modalCobro.propina}
                  onChange={e => setModalCobro(prev => ({ ...prev, propina: e.target.value }))}
                  className="w-full bg-[#F6F8F7] border border-[#0E6B7E]/20 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-[#0E6B7E] focus:outline-none"
                />
              </div>

              {/* Resumen Total */}
              <div className="bg-[#F6F8F7] p-4 rounded-2xl border border-slate-200 space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Consumo comanda:</span>
                  <span>S/ {Number(modalCobro.cuenta.saldo_pendiente || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Propina:</span>
                  <span>S/ {(Number(modalCobro.propina) || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-base font-black text-slate-900 pt-2 border-t border-slate-200">
                  <span>Total Cobrado:</span>
                  <span className="text-[#0E6B7E]">
                    S/ {(Number(modalCobro.cuenta.saldo_pendiente || 0) + (Number(modalCobro.propina) || 0)).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-[#F6F8F7] flex gap-2">
              <button
                type="button"
                onClick={() => setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false })}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={modalCobro.procesando}
                onClick={ejecutarCobro}
                className="flex-1 bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black py-2.5 rounded-xl text-xs shadow-md transition cursor-pointer"
              >
                {modalCobro.procesando ? 'Confirmando...' : 'Confirmar y Liberar Mesa ✓'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
