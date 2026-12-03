import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, socket } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast, ToastContainer } from '../components/Toast';
import GestorDisponibilidadCarta from '../components/GestorDisponibilidadCarta';
import {
  reproducirCampanaRestaurante,
  desbloquearAudio,
  formatearTiempoTranscurrido
} from '../utils/sound';
import {
  Bell,
  Utensils,
  CheckCircle2,
  Clock,
  LogOut,
  Users,
  Plus,
  RefreshCw,
  ChefHat,
  ChevronRight,
  Flame,
  Check,
  X,
  AlertTriangle,
  Receipt,
  Volume2,
  VolumeX
} from 'lucide-react';

export default function MozoView() {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const { showToast, toasts, dismissToast } = useToast();

  const [mesas, setMesas] = useState([]);
  const [zonas, setZonas] = useState([]);
  const [llamados, setLlamados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mostrarDisponibilidad, setMostrarDisponibilidad] = useState(false);
  const [sonidoActivo, setSonidoActivo] = useState(true);
  const [ahoraMs, setAhoraMs] = useState(Date.now());
  const sonidoActivoRef = useRef(true);

  useEffect(() => {
    sonidoActivoRef.current = sonidoActivo;
  }, [sonidoActivo]);

  // Modal detalle de mesa seleccionada
  const [mesaSeleccionada, setMesaSeleccionada] = useState(null);
  const [cuentaMesa, setCuentaMesa] = useState(null);
  const [cargandoMesa, setCargandoMesa] = useState(false);

  // Cargar datos operativos de salón y llamados
  const cargarDatos = async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      const [resMesas, resZonas, resLlamados] = await Promise.all([
        api.operacionesListarMesas(),
        api.operacionesListarZonas(),
        api.mozoListarLlamados()
      ]);

      if (resMesas?.ok) setMesas(resMesas.data || []);
      if (resZonas?.ok) setZonas(resZonas.data || []);
      if (resLlamados?.ok) setLlamados(resLlamados.data || []);
    } catch (e) {
      console.error('Error cargando panel mozo:', e);
    } finally {
      if (!silencioso) setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();

    // Sincronización en tiempo real vía WebSockets
    socket.emit('unirse_mozos');

    socket.on('alerta_mesa', (data) => {
      if (sonidoActivoRef.current) reproducirCampanaRestaurante('alerta');
      showToast('info', '🔔 Llamado en Mesa', data?.mensaje || 'Una mesa solicita tu atención');
      cargarDatos(true);
    });

    socket.on('llamar_mozo', (data) => {
      if (sonidoActivoRef.current) reproducirCampanaRestaurante('alerta');
      showToast('info', '🔔 Llamado en Mesa', data?.mensaje || 'Una mesa solicita tu atención');
      cargarDatos(true);
    });

    socket.on('alerta_mozo_recibida', (data) => {
      if (data?.estado === 'PENDIENTE' || !data?.estado) {
        if (sonidoActivoRef.current) reproducirCampanaRestaurante('alerta');
        showToast('info', `🔔 Mesa ${data?.numero_mesa}`, data?.motivo || 'Solicita atención');
        setLlamados(prev => [data, ...prev.filter(l => l.id_llamado !== data.id_llamado)]);
      }
    });

    socket.on('llamado_mozo_atendido', (data) => {
      setLlamados(prev => prev.filter(l => l.id_llamado !== data.id_llamado));
    });

    socket.on('estado_plato_actualizado', (data) => {
      if (data?.estado_estacion === 'LISTO') {
        if (sonidoActivoRef.current) reproducirCampanaRestaurante('listo');
        showToast('success', '🍽️ ¡Plato Listo en Cocina!', `Mesa ${data.numero_mesa || '??'}: ${data.plato} listo para servir`);
      }
      cargarDatos(true);
    });

    socket.on('mesa_liberada', () => {
      cargarDatos(true);
    });

    socket.on('mesa_estado_cambiado', () => {
      cargarDatos(true);
    });

    socket.on('pago_notificado', () => {
      cargarDatos(true);
    });

    // Ticker de tiempo en vivo para contadores "Hace 20s" y respaldo cada 5s
    const timerReloj = setInterval(() => setAhoraMs(Date.now()), 1000);
    const timerPolling = setInterval(() => {
      api.mozoListarLlamados().then(r => {
        if (r?.ok) setLlamados(r.data || []);
      }).catch(() => {});
      api.operacionesListarMesas().then(r => {
        if (r?.ok) setMesas(r.data || []);
      }).catch(() => {});
    }, 5000);

    return () => {
      clearInterval(timerReloj);
      clearInterval(timerPolling);
      socket.off('alerta_mesa');
      socket.off('llamar_mozo');
      socket.off('alerta_mozo_recibida');
      socket.off('llamado_mozo_atendido');
      socket.off('estado_plato_actualizado');
      socket.off('mesa_liberada');
      socket.off('mesa_estado_cambiado');
      socket.off('pago_notificado');
    };
  }, []);

  // Abrir detalle de mesa
  const abrirDetalleMesa = async (mesa) => {
    setMesaSeleccionada(mesa);
    setCargandoMesa(true);
    try {
      const res = await api.operacionesObtenerSesionMesa(mesa.id_mesa);
      if (res.ok && res.data) {
        const resCuenta = await api.obtenerCuenta(res.data.id_sesion);
        if (resCuenta.ok) {
          setCuentaMesa(resCuenta.data);
        } else {
          setCuentaMesa(null);
        }
      } else {
        setCuentaMesa(null);
      }
    } catch (e) {
      setCuentaMesa(null);
    } finally {
      setCargandoMesa(false);
    }
  };

  // Marcar plato como ENTREGADO
  const marcarPlatoEntregado = async (id_detalle) => {
    try {
      const res = await api.actualizarEstadoDetalleKds(id_detalle, 'ENTREGADO');
      if (res.ok) {
        showToast('success', '✅ Plato Entregado', 'El plato fue marcado como entregado en mesa.');
        if (mesaSeleccionada) {
          abrirDetalleMesa(mesaSeleccionada);
        }
      }
    } catch (e) {
      showToast('error', 'Error', 'No se pudo actualizar el estado del plato.');
    }
  };

  // Atender llamado
  const atenderLlamadoMozo = async (id_llamado) => {
    try {
      const res = await api.mozoAtenderLlamado(id_llamado);
      if (res.ok) {
        setLlamados(prev => prev.filter(l => l.id_llamado !== id_llamado));
        showToast('success', 'Llamado atendido', 'El comensal ha sido asistido.');
      }
    } catch (e) {
      showToast('error', 'Error', 'No se pudo marcar como atendido.');
    }
  };

  // Liberar mesa tras limpieza (cierra sesión, mesa a LIBRE y llamados a ATENDIDO)
  const liberarMesaLimpia = async (mesa, e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    try {
      const res = await api.liberarMesa(mesa.id_mesa);
      if (res?.ok) {
        showToast('success', '✨ Mesa Limpia y Liberada', `Mesa ${mesa.numero_mesa} ya está libre para nuevos comensales.`);
        setMesas(prev => prev.map(m => m.id_mesa === mesa.id_mesa ? { ...m, estado: 'LIBRE' } : m));
        setLlamados(prev => prev.filter(l => l.id_mesa !== mesa.id_mesa));
        if (mesaSeleccionada?.id_mesa === mesa.id_mesa) {
          setMesaSeleccionada(null);
        }
      } else {
        showToast('error', 'Error al liberar', res?.error || 'No se pudo liberar la mesa.');
      }
    } catch (err) {
      showToast('error', 'Error', 'Fallo de conexión al liberar mesa.');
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
              🐟
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-[#84CC16] block leading-none">
                PANEL OPERATIVO DE SALÓN
              </span>
              <h1 className="titulo-retro text-lg text-white tracking-wide mt-0.5">
                MOZO EN ATENCIÓN
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <span className="text-xs font-bold text-white block">
                {usuario?.nombres} {usuario?.apellidos}
              </span>
              <span className="text-[10px] text-cyan-200 uppercase font-semibold">
                Rol: {usuario?.rol || 'MOZO'}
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

            {/* Indicador Sonido Activo + Botón de prueba */}
            <button
              onClick={() => {
                desbloquearAudio();
                if (!sonidoActivo) {
                  setSonidoActivo(true);
                  reproducirCampanaRestaurante('alerta');
                  showToast('success', '🔔 Sonido activo', 'Timbre de alertas activado y probado');
                } else {
                  reproducirCampanaRestaurante('alerta');
                  showToast('info', '🔔 Prueba de timbre', 'El audio de alertas está activo');
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                sonidoActivo
                  ? 'bg-white/15 hover:bg-white/25 text-white border-[#84CC16]/50'
                  : 'bg-black/25 text-white/60 border-white/10'
              }`}
              title="Probar timbre de alertas"
            >
              {sonidoActivo ? <Volume2 className="w-4 h-4 text-[#84CC16]" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden md:inline">🔔 Sonido activo</span>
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
      <main className="max-w-6xl mx-auto px-4 pt-5 w-full flex-1">
        {mostrarDisponibilidad && (
          <div className="mb-6">
            <GestorDisponibilidadCarta rol="MOZO" showToast={showToast} />
          </div>
        )}
        {/* BANDEJA VISUAL DE LLAMADOS DE MESA EN VIVO */}
        {llamados.length > 0 && (
          <section className="mb-6 rounded-3xl overflow-hidden border-2 border-[#84CC16] shadow-lg bg-white">
            <div className="bg-[#0E6B7E] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#84CC16] fill-[#84CC16] animate-bounce" />
                <h2 className="titulo-retro text-sm sm:text-base tracking-wide text-white">
                  LLAMADOS DE MESA EN VIVO ({llamados.length})
                </h2>
              </div>
              <span className="text-[11px] font-bold bg-[#84CC16] text-[#0B192C] px-2.5 py-0.5 rounded-full">
                Atención inmediata
              </span>
            </div>
            <div className="borde-ajedrez h-2 w-full" />

            <div className="p-4 bg-[#F6F8F7] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {llamados.map(ll => (
                <div
                  key={ll.id_llamado}
                  className="bg-white rounded-2xl p-4 border-2 border-amber-400 ring-2 ring-[#84CC16]/40 shadow-sm flex flex-col justify-between gap-3 animate-pulse-slow"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="bg-[#0B192C] text-white text-xs font-black px-2.5 py-1 rounded-xl">
                        Mesa {ll.numero_mesa}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                        <Clock className="w-3 h-3" />
                        {formatearTiempoTranscurrido(ll.creado_en, ahoraMs)}
                      </span>
                    </div>

                    <p className="text-sm font-black text-[#0B192C] leading-snug">
                      {ll.motivo || 'Solicita atención en mesa'}
                    </p>

                    {ll.platos_resumen && (
                      <div className="bg-[#F6F8F7] border border-[#0E6B7E]/15 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-600">
                        <span className="font-bold text-[#0E6B7E] block text-[10px] uppercase">
                          Pedido activo en mesa:
                        </span>
                        <span className="truncate block">{ll.platos_resumen}</span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => atenderLlamadoMozo(ll.id_llamado)}
                    className="w-full bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black text-xs py-2.5 px-3 rounded-xl transition shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    ✓ Ya se llevó lo solicitado
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* MAPA DE MESAS POR ZONA */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black text-[#0B192C]">Mapa del Salón</h2>
              <p className="text-xs text-slate-500">
                Selecciona una mesa para ver sus platos en cocina y despachos.
              </p>
            </div>
            {/* Leyenda de colores */}
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-md bg-emerald-500"></span> Libre
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-md bg-[#0E6B7E]"></span> Ocupada
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-md bg-amber-500"></span> Cuenta
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-3 h-3 rounded-md bg-sky-500"></span> Por Limpiar
              </span>
            </div>
          </div>

          {cargando ? (
            <div className="py-12 text-center text-slate-400 font-bold">
              Cargando salón de Sin Espinas...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {mesas.map(mesa => {
                const tieneLlamado = llamados.some(l => l.id_mesa === mesa.id_mesa);
                const esLibre = mesa.estado === 'LIBRE';
                const esCuenta = mesa.estado === 'CUENTA_SOLICITADA';
                const esPorLimpiar = mesa.estado === 'POR_LIMPIAR';

                return (
                  <div
                    key={mesa.id_mesa}
                    onClick={() => abrirDetalleMesa(mesa)}
                    className={`rounded-3xl p-4 text-left transition transform hover:-translate-y-0.5 shadow-md border-2 relative cursor-pointer flex flex-col justify-between gap-2.5 ${
                      esPorLimpiar
                        ? 'border-sky-500 bg-sky-50 ring-2 ring-[#84CC16]'
                        : tieneLlamado
                        ? 'border-amber-400 bg-amber-50/80 ring-4 ring-amber-300 animate-pulse'
                        : esLibre
                        ? 'border-emerald-500/40 bg-white hover:border-emerald-500'
                        : esCuenta
                        ? 'border-amber-500/40 bg-amber-50 hover:border-amber-500'
                        : 'border-[#0E6B7E]/40 bg-white hover:border-[#0E6B7E]'
                    }`}
                  >
                    {tieneLlamado && (
                      <span className="absolute -top-2 -right-2 bg-amber-500 text-white rounded-full p-1 shadow-md">
                        <Bell className="w-4 h-4 fill-white" />
                      </span>
                    )}

                    <div>
                      <div className="flex justify-between items-start gap-1.5 mb-2">
                        <span className="text-xl font-black text-[#0B192C]">
                          {mesa.numero_mesa}
                        </span>
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full text-right ${
                            esPorLimpiar
                              ? 'bg-sky-200 text-sky-950'
                              : esLibre
                              ? 'bg-emerald-100 text-emerald-800'
                              : esCuenta
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-cyan-100 text-cyan-900'
                          }`}
                        >
                          {esPorLimpiar ? '🧹 Cobrada • Lista para limpiar y liberar' : mesa.estado}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 flex items-center gap-1 font-medium">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        Cap: {mesa.capacidad} personas
                      </p>
                    </div>

                    {!esLibre && mesa.estado !== 'MANTENIMIENTO' && (
                      <button
                        type="button"
                        onClick={(e) => liberarMesaLimpia(mesa, e)}
                        className="w-full bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] font-black text-xs py-2 px-3 rounded-xl transition shadow-xs cursor-pointer flex items-center justify-center gap-1"
                      >
                        ✨ Limpia / Liberar Mesa
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* MODAL DETALLE DE MESA Y ENTREGAS */}
      {mesaSeleccionada && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border-2 border-[#0E6B7E]/20 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#0E6B7E] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ChefHat className="w-6 h-6 text-[#84CC16]" />
                <div>
                  <h3 className="font-black text-base">Mesa {mesaSeleccionada.numero_mesa}</h3>
                  <span className="text-xs text-cyan-200">
                    Estado: {mesaSeleccionada.estado}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setMesaSeleccionada(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {cargandoMesa ? (
                <div className="py-8 text-center text-slate-400">Cargando comanda...</div>
              ) : !cuentaMesa || (cuentaMesa.pedidos || []).length === 0 ? (
                <div className="py-8 text-center text-slate-400 space-y-2">
                  <p className="font-bold">Esta mesa no tiene pedidos activos en cocina.</p>
                  <p className="text-xs text-slate-400">El comensal aún no envía su comanda.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-slate-50 p-3 rounded-2xl border border-slate-200">
                    <span className="text-xs text-slate-600 font-semibold">Total consumido:</span>
                    <span className="text-base font-black text-[#0B192C]">
                      S/ {(cuentaMesa.total_consumido || 0).toFixed(2)}
                    </span>
                  </div>

                  {cuentaMesa.pedidos.map(ped => (
                    <div key={ped.id_pedido} className="border border-slate-200 rounded-2xl p-3 bg-white space-y-2">
                      <div className="flex justify-between items-center text-xs border-b border-slate-100 pb-2">
                        <span className="font-mono font-black text-[#0E6B7E]">
                          Ticket #{ped.numero_ticket}
                        </span>
                        <span className="text-slate-400">
                          {new Date(ped.creado_en).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {(ped.detalle_pedidos || []).map(det => {
                          const est = det.estado_estacion;
                          const esListo = est === 'LISTO';
                          const esEntregado = est === 'ENTREGADO';

                          return (
                            <div
                              key={det.id_detalle}
                              className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 ${
                                esListo
                                  ? 'bg-lime-50 border-[#84CC16] ring-2 ring-[#84CC16]/40'
                                  : esEntregado
                                  ? 'bg-slate-50 border-slate-200 opacity-60'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div>
                                <span className="font-black text-slate-800 text-xs">
                                  {det.cantidad}x {det.platos?.nombre || 'Plato'}
                                </span>
                                {det.detalle_pedido_opciones?.length > 0 && (
                                  <p className="text-[10px] text-slate-500">
                                    {det.detalle_pedido_opciones.map(o => o.opciones_personalizacion?.nombre).filter(Boolean).join(', ')}
                                  </p>
                                )}
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block mt-1 ${
                                  esListo ? 'bg-lime-200 text-lime-900' : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {est}
                                </span>
                              </div>

                              {!esEntregado && (
                                <button
                                  onClick={() => marcarPlatoEntregado(det.id_detalle)}
                                  className={`text-xs font-black px-3 py-1.5 rounded-xl transition cursor-pointer shadow-xs ${
                                    esListo
                                      ? 'bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C]'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {esListo ? '¡Servir en Mesa! ✓' : 'Marcar Servido'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-[#F6F8F7] flex justify-end">
              <button
                onClick={() => setMesaSeleccionada(null)}
                className="bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-bold text-xs py-2 px-5 rounded-xl"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
