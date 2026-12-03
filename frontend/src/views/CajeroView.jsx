import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, socket } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast, ToastContainer } from '../components/Toast';
import GestorDisponibilidadCarta from '../components/GestorDisponibilidadCarta';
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
  Users,
  Printer,
  Utensils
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
  const [tickets, setTickets] = useState([]);
  const [ticketsSesion, setTicketsSesion] = useState([]);
  const [filtroTickets, setFiltroTickets] = useState('TODOS');
  const [busquedaTickets, setBusquedaTickets] = useState('');
  const [ticketImpresion, setTicketImpresion] = useState(null);
  const [mostrarDisponibilidad, setMostrarDisponibilidad] = useState(false);
  const [cargando, setCargando] = useState(true);

  // Modal Confirmación Custom
  const [modalConfirmacion, setModalConfirmacion] = useState({
    abierto: false,
    titulo: '',
    mensaje: '',
    tipo: 'advertencia',
    textoBoton: 'Confirmar',
    onConfirmar: null
  });

  const abrirConfirmacion = ({ titulo, mensaje, tipo = 'advertencia', textoBoton = 'Confirmar', onConfirmar }) => {
    setModalConfirmacion({
      abierto: true,
      titulo,
      mensaje,
      tipo,
      textoBoton,
      onConfirmar: () => {
        setModalConfirmacion(prev => ({ ...prev, abierto: false }));
        if (onConfirmar) onConfirmar();
      }
    });
  };

  // Modal de cobro de mesa
  const [modalCobro, setModalCobro] = useState({
    abierto: false,
    mesa: null,
    cuenta: null,
    metodo: 'EFECTIVO',
    propina: 0,
    procesando: false
  });

  const cargarDatos = async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      const [resMesas, resMetricas, resTickets, resTicketsSes] = await Promise.all([
        api.cajeroListarMesas(),
        api.cajeroObtenerMetricas(),
        api.cajaListarTickets('PENDIENTE'),
        api.cajaListarTicketsPorSesion()
      ]);

      if (resMesas?.ok) setMesas(resMesas.data || []);
      if (resMetricas?.ok) setMetricas(resMetricas.data || metricas);
      if (resTickets?.ok) setTickets(resTickets.data || []);
      if (resTicketsSes?.ok) setTicketsSesion(resTicketsSes.data || []);
    } catch (e) {
      console.error('Error cargando panel cajero:', e);
    } finally {
      if (!silencioso) setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();

    // Sincronización en tiempo real vía WebSockets
    socket.emit('unirse_mozos');

    const handleActualizar = () => {
      cargarDatos(true);
    };

    socket.on('pago_procesado', handleActualizar);
    socket.on('pago_notificado', handleActualizar);
    socket.on('alerta_mesa', handleActualizar);
    socket.on('nuevo_pedido_item', handleActualizar);
    socket.on('mesa_liberada', handleActualizar);
    socket.on('mesa_estado_cambiado', handleActualizar);
    socket.on('mesa_actualizada', handleActualizar);
    socket.on('nuevo_pedido_mozos', handleActualizar);
    socket.on('pedido_pagado_confirmado', handleActualizar);

    const timerPolling = setInterval(() => cargarDatos(true), 5000);

    return () => {
      clearInterval(timerPolling);
      socket.off('pago_procesado', handleActualizar);
      socket.off('pago_notificado', handleActualizar);
      socket.off('alerta_mesa', handleActualizar);
      socket.off('nuevo_pedido_item', handleActualizar);
      socket.off('mesa_liberada', handleActualizar);
      socket.off('mesa_estado_cambiado', handleActualizar);
      socket.off('mesa_actualizada', handleActualizar);
      socket.off('nuevo_pedido_mozos', handleActualizar);
      socket.off('pedido_pagado_confirmado', handleActualizar);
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

  // Ejecutar cobro en caja (marca mesa POR_LIMPIAR, el mozo la libera tras limpiar)
  const ejecutarCobro = async () => {
    if (!modalCobro.cuenta) return;
    setModalCobro(prev => ({ ...prev, procesando: true }));

    try {
      const saldo = Number(modalCobro.cuenta.saldo_pendiente || 0);
      if (saldo <= 0) {
        showToast('info', 'Cuenta ya saldada', `Mesa ${modalCobro.mesa?.numero_mesa} ya está pagada y lista para limpieza del mozo.`);
        setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false });
        cargarDatos(true);
        return;
      }

      const res = await api.cajeroCobrarMesa({
        id_sesion: modalCobro.cuenta.id_sesion,
        monto: saldo,
        metodo_pago: modalCobro.metodo,
        propina: Number(modalCobro.propina) || 0
      });

      if (res.ok) {
        showToast(
          'success',
          '¡Pago Confirmado!',
          `Mesa ${modalCobro.mesa?.numero_mesa} cobrada. Marcada POR_LIMPIAR para el mozo.`
        );
        setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false });
        cargarDatos(true);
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
        cargarDatos(true);
      } else {
        showToast('error', 'Error', res.error || 'No se pudo confirmar el cobro.');
      }
    } catch (e) {
      showToast('error', 'Error', 'Fallo al procesar el ticket.');
    }
  };

  // Filtrado de tickets acumulativos por sesión
  const ticketsSesionFiltrados = ticketsSesion.filter(tk => {
    const q = busquedaTickets.trim().toLowerCase();
    const coincideTexto = !q ||
      (tk.codigo_ticket && tk.codigo_ticket.toLowerCase().includes(q)) ||
      (tk.numero_mesa && String(tk.numero_mesa).toLowerCase().includes(q));

    if (!coincideTexto) return false;
    if (filtroTickets !== 'TODOS') {
      return tk.estado_ticket === filtroTickets;
    }
    return true;
  });

  const abrirEImprimirTicket = (tk) => {
    setTicketImpresion(tk);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#0B192C] flex flex-col pb-12">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #seccion-impresion-ticket, #seccion-impresion-ticket * {
            visibility: visible !important;
          }
          #seccion-impresion-ticket {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            max-width: 80mm !important;
            background: white !important;
            padding: 12px !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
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
              onClick={() => setMostrarDisponibilidad(v => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer border ${
                mostrarDisponibilidad
                  ? 'bg-[#84CC16] text-[#0B192C] border-[#84CC16]'
                  : 'bg-white/15 hover:bg-white/25 text-white border-white/20'
              }`}
              title="Consultar disponibilidad de platos en vivo"
            >
              <Utensils className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Disponibilidad</span>
            </button>

            <button
              onClick={() => cargarDatos()}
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
        {mostrarDisponibilidad && (
          <GestorDisponibilidadCarta rol="CAJERO" showToast={showToast} />
        )}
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

        {/* COLA DE TICKETS PREPAGO PENDIENTES (SI EXISTEN) */}
        {tickets.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-400 rounded-3xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-700 animate-pulse" />
                <h3 className="font-black text-sm text-amber-950 uppercase tracking-wide">
                  Pedidos por confirmar pago presencial ({tickets.length})
                </h3>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {tickets.map(tk => (
                <div key={tk.id_pedido} className="bg-white p-3.5 rounded-2xl border border-amber-300 shadow-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono font-black text-xs text-[#0B192C]">
                      {tk.codigo_ticket || tk.numero_ticket} • Mesa {tk.numero_mesa}
                    </span>
                    <span className="block text-sm font-black text-[#0E6B7E]">
                      S/ {Number(tk.monto_total || 0).toFixed(2)}
                    </span>
                  </div>
                  <button
                    onClick={() => confirmarTicketPrepago(tk.id_pedido, tk.codigo_ticket || tk.numero_ticket)}
                    className="bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black text-xs px-3 py-2 rounded-xl transition shadow-xs cursor-pointer flex-shrink-0"
                  >
                    Confirmar ✓
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VENTAS DEL DÍA POR TICKETS ACUMULATIVOS POR SESIÓN */}
        <div className="bg-white rounded-3xl p-5 border border-[#0E6B7E]/20 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#0E6B7E]" />
                <h2 className="text-lg font-black text-[#0B192C]">
                  Ventas del Día — Tickets Acumulativos por Sesión
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Cada sesión de mesa genera un ticket único acumulativo en tiempo real. Imprime el comprobante térmico (80mm) cuando el cliente lo solicite.
              </p>
            </div>

            <div className="flex items-center gap-3 self-stretch sm:self-auto justify-between sm:justify-end">
              <div className="bg-[#0B192C] text-white px-4 py-2 rounded-2xl text-right">
                <span className="text-[9px] uppercase tracking-wider text-slate-400 block font-bold">
                  TICKETS DEL DÍA
                </span>
                <span className="text-base font-black text-[#84CC16]">
                  {ticketsSesion.length} sesiones
                </span>
              </div>
              <button
                onClick={() => cargarDatos()}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                title="Actualizar tickets"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Barra de Filtros y Búsqueda */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100">
            {/* Píldoras de Filtro */}
            <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: 'TODOS', label: `Todos (${ticketsSesion.length})` },
                { id: 'ABIERTO', label: `🟡 Abiertos (${ticketsSesion.filter(t => t.estado_ticket === 'ABIERTO').length})` },
                { id: 'PAGADO_POR_LIBERAR', label: `🔵 Pagados (${ticketsSesion.filter(t => t.estado_ticket === 'PAGADO_POR_LIBERAR').length})` },
                { id: 'FINALIZADO', label: `🟢 Finalizados (${ticketsSesion.filter(t => t.estado_ticket === 'FINALIZADO').length})` }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setFiltroTickets(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                    filtroTickets === tab.id
                      ? 'bg-[#0E6B7E] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Input Búsqueda */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por ticket (TCK-M03-001) o mesa..."
                value={busquedaTickets}
                onChange={e => setBusquedaTickets(e.target.value)}
                className="w-full bg-[#F6F8F7] border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs focus:ring-2 focus:ring-[#0E6B7E] focus:outline-none"
              />
            </div>
          </div>

          {/* Grid de Tickets Acumulativos */}
          {ticketsSesionFiltrados.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-2">
              <Receipt className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-600">
                No hay tickets de sesión en esta categoría
              </p>
              <p className="text-xs text-slate-400">
                Cada vez que una mesa envía un pedido, su ticket acumulativo aparece aquí en tiempo real.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {ticketsSesionFiltrados.map(tk => {
                const badgeConfig =
                  tk.estado_ticket === 'FINALIZADO'
                    ? { texto: '🟢 Finalizado (Mesa liberada)', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
                    : tk.estado_ticket === 'PAGADO_POR_LIBERAR'
                    ? { texto: '🔵 Pagado (Por liberar)', cls: 'bg-sky-100 text-sky-900 border-sky-200' }
                    : { texto: '🟡 Abierto (En consumo)', cls: 'bg-amber-100 text-amber-900 border-amber-200' };

                return (
                  <div
                    key={tk.id_sesion}
                    className="p-4 rounded-2xl border border-slate-200 bg-[#F6F8F7]/60 hover:border-[#0E6B7E]/40 transition shadow-xs space-y-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <span className="font-mono font-black text-xs text-[#0B192C] bg-white px-2.5 py-1 rounded-lg border border-slate-200 block w-fit">
                            {tk.codigo_ticket}
                          </span>
                          <span className="text-[10px] text-slate-500 block mt-1">
                            Mesa <strong>{tk.numero_mesa}</strong> • {new Date(tk.creado_en).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <span className={`text-[10px] font-black px-2 py-1 rounded-lg border text-right ${badgeConfig.cls}`}>
                          {badgeConfig.texto}
                        </span>
                      </div>

                      <div className="mt-2.5 text-xs text-slate-700 bg-white p-2.5 rounded-xl border border-slate-200/80 max-h-28 overflow-y-auto space-y-1">
                        {tk.items.length === 0 ? (
                          <span className="text-[11px] text-slate-400 italic">Sesión abierta sin platos aún</span>
                        ) : (
                          tk.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-[11px] leading-tight">
                              <span className="truncate pr-1">
                                {it.cantidad}x {it.plato_nombre}
                                {it.opciones ? ` (${it.opciones})` : ''}
                              </span>
                              <span className="font-bold text-slate-900 whitespace-nowrap">
                                S/ {Number(it.subtotal || 0).toFixed(2)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-slate-500 block font-semibold leading-none">
                          Total ({tk.metodo_pago}):
                        </span>
                        <span className="text-base font-black text-[#0B192C]">
                          S/ {Number(tk.monto_total || 0).toFixed(2)}
                        </span>
                      </div>

                      <button
                        onClick={() => abrirEImprimirTicket(tk)}
                        className="bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-black text-xs px-3 py-2 rounded-xl transition shadow-xs cursor-pointer flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        🖨️ Imprimir Ticket
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MESAS ACTIVAS CON CONSUMO PENDIENTE */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-[#0B192C]">Mesas en Salón con Consumo</h2>
              <p className="text-xs text-slate-500">
                Selecciona una mesa para liquidar el saldo total o liberarla directamente cuando el cliente se retire.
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
                const saldo = Number(m.saldo_pendiente || 0);
                const tieneSaldo = saldo > 0;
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
                        <span className={tieneSaldo ? 'text-[#0E6B7E]' : 'text-emerald-700'}>
                          S/ {saldo.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {tieneSaldo ? (
                      <button
                        onClick={() => abrirCobroMesa(m)}
                        className="w-full bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-bold py-2.5 rounded-xl text-xs transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Receipt className="w-4 h-4 text-[#84CC16]" />
                        Confirmar Pago
                      </button>
                    ) : (
                      <div className="w-full bg-sky-50 border border-sky-200 text-sky-900 font-bold py-2 px-3 rounded-xl text-[11px] text-center">
                        🧹 Pagado • Esperando limpieza de Mozo
                      </div>
                    )}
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
              {Number(modalCobro.cuenta.saldo_pendiente || 0) <= 0 ? (
                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-4 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center text-lg font-black">
                    ✓
                  </div>
                  <h4 className="font-black text-[#0B192C] text-sm">¡Cuenta Totalmente Pagada!</h4>
                  <p className="text-xs text-slate-600">
                    El saldo pendiente es <span className="font-black text-emerald-700">S/ 0.00</span>.
                    El mozo se encargará de limpiar y liberar la mesa.
                  </p>
                </div>
              ) : (
                <>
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
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-[#F6F8F7] flex gap-2">
              <button
                type="button"
                onClick={() => setModalCobro({ abierto: false, mesa: null, cuenta: null, metodo: 'EFECTIVO', propina: 0, procesando: false })}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer"
              >
                Cancelar
              </button>
              {Number(modalCobro.cuenta.saldo_pendiente || 0) > 0 && (
                <button
                  type="button"
                  disabled={modalCobro.procesando}
                  onClick={ejecutarCobro}
                  className="flex-1 bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black py-2.5 rounded-xl text-xs shadow-md transition cursor-pointer"
                >
                  {modalCobro.procesando ? 'Confirmando...' : 'Confirmar Pago ✓'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPRESIÓN DE TICKET TÉRMICO */}
      {ticketImpresion && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border-2 border-[#0E6B7E]/20">
            {/* Contenido Imprimible */}
            <div id="seccion-impresion-ticket" className="font-mono text-slate-800 bg-[#FFFDF9] p-4 rounded-xl border border-slate-200 shadow-inner">
              <div className="text-center pb-3 border-b border-dashed border-slate-300">
                <span className="text-lg font-black tracking-wider block text-[#0B192C]">CEVICHERÍA SIN ESPINAS</span>
                <span className="text-[10px] text-slate-500 block">RUC: 20601234567 • Muelle y Sabor S.A.C.</span>
                <span className="text-[10px] text-slate-500 block">Av. Costanera 1045, Miraflores, Lima</span>
                <span className="text-xs font-bold text-[#0E6B7E] mt-2 block">
                  TICKET: {ticketImpresion.codigo_ticket || ticketImpresion.numero_ticket}
                </span>
              </div>

              <div className="py-2 border-b border-dashed border-slate-300 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span>MESA:</span>
                  <span className="font-bold">Mesa {ticketImpresion.numero_mesa}</span>
                </div>
                <div className="flex justify-between">
                  <span>FECHA:</span>
                  <span>{new Date(ticketImpresion.creado_en).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
                <div className="flex justify-between">
                  <span>ESTADO:</span>
                  <span className="font-bold uppercase text-emerald-700">
                    {ticketImpresion.estado === 'PENDIENTE_PAGO' ? 'PENDIENTE' : 'PAGADO'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>MÉTODO:</span>
                  <span className="font-bold">{ticketImpresion.metodo_pago || 'EFECTIVO / DIGITAL'}</span>
                </div>
              </div>

              <div className="py-3 border-b border-dashed border-slate-300 space-y-2">
                <div className="flex justify-between font-bold text-[10px] uppercase text-slate-500">
                  <span>Cant. / Detalle</span>
                  <span>Total</span>
                </div>
                {(ticketImpresion.items || []).map((it, idx) => (
                  <div key={idx} className="flex justify-between text-xs leading-tight">
                    <div className="pr-2">
                      <span>{it.cantidad}x {it.plato_nombre || it.nombre}</span>
                      {it.opciones && (
                        <span className="text-[9px] text-slate-500 block leading-none mt-0.5">({it.opciones})</span>
                      )}
                    </div>
                    <span className="font-bold whitespace-nowrap">S/ {Number(it.subtotal || 0).toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="pt-3 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span>S/ {(Number(ticketImpresion.monto_total || 0) / 1.18).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IGV (18% incluido):</span>
                  <span>S/ {(Number(ticketImpresion.monto_total || 0) - (Number(ticketImpresion.monto_total || 0) / 1.18)).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-sm pt-1 border-t border-dashed border-slate-300">
                  <span>TOTAL A PAGAR:</span>
                  <span>S/ {Number(ticketImpresion.monto_total || 0).toFixed(2)}</span>
                </div>
              </div>

              <div className="text-center pt-4 text-[10px] text-slate-500 border-t border-dashed border-slate-300 mt-3">
                <p>¡Gracias por su visita!</p>
                <p className="mt-0.5">El verdadero sabor marino sin espinas 🐟</p>
              </div>
            </div>

            {/* BOTONES DE ACCIÓN */}
            <div className="mt-4 flex gap-2 no-print">
              <button
                type="button"
                onClick={() => setTicketImpresion(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Imprimir Ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN CUSTOM */}
      {modalConfirmacion.abierto && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border-2 border-[#0E6B7E]/20 text-center space-y-4">
            <div className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center text-xl font-black ${
              modalConfirmacion.tipo === 'peligro' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
            }`}>
              {modalConfirmacion.tipo === 'peligro' ? '⚠️' : 'ℹ️'}
            </div>
            <div>
              <h3 className="text-base font-black text-[#0B192C]">
                {modalConfirmacion.titulo}
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {modalConfirmacion.mensaje}
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setModalConfirmacion(prev => ({ ...prev, abierto: false }))}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={modalConfirmacion.onConfirmar}
                className={`flex-1 py-2.5 text-white font-black rounded-xl text-xs shadow-md transition cursor-pointer ${
                  modalConfirmacion.tipo === 'peligro'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#0E6B7E] hover:bg-[#0c5665]'
                }`}
              >
                {modalConfirmacion.textoBoton}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
