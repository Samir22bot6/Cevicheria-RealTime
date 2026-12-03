import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { api, socket } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast, ToastContainer } from '../components/Toast';
import GestorDisponibilidadCarta from '../components/GestorDisponibilidadCarta';
import { ChefHat, Clock, CheckCircle, Flame, ArrowLeft, RefreshCw, LogOut, Utensils } from 'lucide-react';

export default function CocinaKdsView({ estacionProp }) {
  const location = useLocation();
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const { showToast, toasts, dismissToast } = useToast();

  const determinarEstacionInicial = () => {
    if (estacionProp) return estacionProp;
    if (location.pathname.includes('fria') || usuario?.rol === 'COCINA_FRIA') return 'BARRA_FRIA';
    if (location.pathname.includes('caliente') || usuario?.rol === 'COCINA_CALIENTE') return 'COCINA_CALIENTE';
    return 'TODAS';
  };

  const [estacion, setEstacion] = useState(determinarEstacionInicial);
  const [vistaKds, setVistaKds] = useState('comandas'); // 'comandas' | 'disponibilidad'
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(true);

  // Sincronizar si cambia la URL o prop
  useEffect(() => {
    setEstacion(determinarEstacionInicial());
  }, [location.pathname, estacionProp]);

  const reproducirCampanaCocina = () => {
    try {
      const audio = new Audio('/sounds/campana.mp3');
      audio.play().catch(() => {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.5, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.5);
      });
    } catch (e) {
      console.warn('Audio no disponible:', e);
    }
  };

  const cargarKds = async (est = estacion) => {
    try {
      setCargando(true);
      const res = await api.obtenerKds(est);
      if (res.ok && res.data) {
        // Garantizar que no se muestren pedidos en PENDIENTE_PAGO
        const itemsValidos = res.data.filter(it => it.estado !== 'PENDIENTE_PAGO');
        setItems(itemsValidos);
      }
    } catch (e) {
      console.error('Error cargando KDS:', e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarKds(estacion);
  }, [estacion]);

  // Escuchar eventos en vivo desde WebSockets (solo pedidos pagados y aprobados)
  useEffect(() => {
    socket.emit('unirse_cocina', estacion);

    socket.on('nuevo_pedido_item', (nuevoItem) => {
      // Ignorar si viniera en PENDIENTE_PAGO
      if (nuevoItem.estado === 'PENDIENTE_PAGO') return;

      setItems(prev => {
        // Evitar duplicados
        if (prev.some(it => it.id_detalle === nuevoItem.id_detalle)) return prev;
        if (estacion === 'TODAS' || nuevoItem.estacion === estacion) {
          reproducirCampanaCocina();
          showToast('info', '🔔 ¡Nueva comanda en cocina!', `${nuevoItem.plato} (Mesa ${nuevoItem.numero_mesa})`);
          return [...prev, nuevoItem];
        }
        return prev;
      });
    });

    socket.on('kds_item_actualizado', ({ id_detalle, estado_estacion }) => {
      setItems(prev => {
        if (estado_estacion === 'ENTREGADO' || estado_estacion === 'CANCELADO') {
          return prev.filter(it => it.id_detalle !== id_detalle);
        }
        return prev.map(it => it.id_detalle === id_detalle ? { ...it, estado_estacion } : it);
      });
    });

    return () => {
      socket.off('nuevo_pedido_item');
      socket.off('kds_item_actualizado');
    };
  }, [estacion]);

  // Avanzar estado de preparación
  const cambiarEstado = async (id_detalle, estadoActual) => {
    let siguienteEstado = 'PREPARANDO';
    if (estadoActual === 'PENDIENTE') siguienteEstado = 'PREPARANDO';
    else if (estadoActual === 'PREPARANDO') siguienteEstado = 'LISTO';
    else if (estadoActual === 'LISTO') siguienteEstado = 'ENTREGADO';

    try {
      const res = await api.actualizarEstadoKds(id_detalle, siguienteEstado);
      if (res.ok) {
        setItems(prev => {
          if (siguienteEstado === 'ENTREGADO') {
            return prev.filter(it => it.id_detalle !== id_detalle);
          }
          return prev.map(it => it.id_detalle === id_detalle ? { ...it, estado_estacion: siguienteEstado } : it);
        });
      }
    } catch (e) {
      showToast('error', 'Error al actualizar', 'No se pudo actualizar el estado del plato.');
    }
  };

  const getSemaforoColor = (minutos) => {
    if (minutos < 10) return 'border-[#0E6B7E]/30 bg-white text-[#0B192C]';
    if (minutos <= 15) return 'border-amber-400 bg-amber-50/60 text-[#0B192C]';
    return 'border-rose-500 bg-rose-50/80 text-[#0B192C] animate-pulse';
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-slate-800 flex flex-col">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      {/* Barra Superior KDS con Cenefa */}
      <header className="bg-[#0E6B7E] text-white sticky top-0 z-40 shadow-sm">
        <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to="/" className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <img
              src="/logo.jpg"
              alt="Sin Espinas"
              className="w-10 h-10 rounded-full object-cover border-2 border-white/30 shadow-xs"
            />
            <div>
              <h1 className="titulo-retro text-lg tracking-wide leading-none text-white">
                {estacion === 'BARRA_FRIA' ? 'SIN ESPINAS — BARRA FRÍA 🐟' :
                 estacion === 'COCINA_CALIENTE' ? 'SIN ESPINAS — COCINA CALIENTE 🔥' :
                 estacion === 'BAR_BEBIDAS' ? 'SIN ESPINAS — BAR Y BEBIDAS 🍹' :
                 'SIN ESPINAS — KDS COCINA'}
              </h1>
              <span className="text-[10px] text-cyan-100 font-bold uppercase tracking-wider block mt-0.5">
                {estacion === 'BARRA_FRIA' ? 'Ceviches, Tiraditos y Entradas Frías' :
                 estacion === 'COCINA_CALIENTE' ? 'Chicharrones, Jaleas, Arroces y Sopas' :
                 estacion === 'BAR_BEBIDAS' ? 'Bebidas, Cervezas y Coctelería' :
                 'Control de Comandas por Estación'}
              </span>
            </div>
          </div>

          {/* Selector de Estación (oculto si el rol es específico de una sola estación) */}
          {usuario?.rol === 'ADMIN' && (
            <div className="flex bg-[#0B192C]/50 p-1 rounded-xl border border-white/10 text-xs font-bold">
              {[
                { id: 'TODAS', label: 'Todas las Estaciones' },
                { id: 'BARRA_FRIA', label: '🐟 Barra Fría' },
                { id: 'COCINA_CALIENTE', label: '🔥 Cocina Caliente' },
                { id: 'BAR_BEBIDAS', label: '🍹 Bar Bebidas' }
              ].map(e => (
                <button
                  key={e.id}
                  onClick={() => setEstacion(e.id)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    estacion === e.id
                      ? 'bg-[#84CC16] text-[#0B192C] font-black shadow-xs'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          )}

          {/* Switch Comandas vs Disponibilidad de Carta */}
          <div className="flex bg-[#0B192C]/50 p-1 rounded-xl border border-white/10 text-xs font-bold">
            <button
              onClick={() => setVistaKds('comandas')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                vistaKds === 'comandas'
                  ? 'bg-[#84CC16] text-[#0B192C] font-black shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <ChefHat className="w-3.5 h-3.5" />
              Comandas en Vivo
            </button>
            <button
              onClick={() => setVistaKds('disponibilidad')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                vistaKds === 'disponibilidad'
                  ? 'bg-[#84CC16] text-[#0B192C] font-black shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              Disponibilidad de Carta
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => cargarKds()}
              className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-xl font-bold transition cursor-pointer text-white"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refrescar
            </button>
            <button
              onClick={() => {
                cerrarSesion();
                navigate('/login');
              }}
              className="flex items-center gap-1 text-xs bg-rose-600/80 hover:bg-rose-600 text-white px-3.5 py-2 rounded-xl font-bold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>

        {/* Cenefa Ajedrezada Marina */}
        <div className="h-2.5 w-full borde-ajedrez" />
      </header>

      {/* Contenido Principal: Comandas o Disponibilidad de Carta */}
      <main className="flex-1 p-6">
        {vistaKds === 'disponibilidad' ? (
          <div className="max-w-6xl mx-auto">
            <GestorDisponibilidadCarta
              rol={usuario?.rol || (estacion === 'BARRA_FRIA' ? 'COCINA_FRIA' : estacion === 'COCINA_CALIENTE' ? 'COCINA_CALIENTE' : 'ADMIN')}
              estacionFiltro={estacion}
              showToast={showToast}
            />
          </div>
        ) : cargando ? (
          <div className="text-center py-20 text-slate-500 font-medium">Cargando comandas activas...</div>
        ) : items.length === 0 ? (
          <div className="text-center py-24 text-slate-500">
            <CheckCircle className="w-16 h-16 mx-auto mb-3 text-emerald-600/40" />
            <h3 className="text-lg font-bold text-slate-800">¡Cocina al día!</h3>
            <p className="text-sm">No hay platos pendientes en esta estación.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map(item => {
              const semaforoClass = getSemaforoColor(item.minutos_espera || 0);

              return (
                <div
                  key={item.id_detalle}
                  className={`bg-white rounded-3xl border-2 p-4 flex flex-col justify-between shadow-md transition ${semaforoClass}`}
                >
                  <div>
                    {/* Header Tarjeta */}
                    <div className="flex justify-between items-start mb-2 border-b border-slate-100 pb-2">
                      <div>
                        <span className="text-2xl font-black text-slate-900">Mesa {item.numero_mesa}</span>
                        <p className="text-[11px] font-mono text-slate-500 font-bold">{item.numero_ticket}</p>
                      </div>
                      <div className="text-right">
                        <div className="flex items-center gap-1 text-xs font-bold text-slate-700">
                          <Clock className="w-3.5 h-3.5 text-[#0E6B7E]" />
                          <span>{item.minutos_espera || 0} min</span>
                        </div>
                        <span className="text-[10px] uppercase font-bold text-[#0E6B7E] bg-[#E2F1F3] px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {item.estacion}
                        </span>
                      </div>
                    </div>

                    {/* Detalle del Plato */}
                    <div className="my-3">
                      <div className="flex items-start gap-2">
                        <span className="text-xl font-black text-[#0E6B7E]">{item.cantidad}x</span>
                        <div>
                          <h4 className="text-base font-bold text-slate-900 leading-tight">{item.plato}</h4>
                          <p className="text-xs text-slate-600 font-medium mt-1">
                            {item.personalizaciones}
                          </p>
                          {item.observaciones_item && (
                            <p className="text-xs text-rose-800 italic mt-1.5 bg-rose-50 p-2 rounded-xl border border-rose-200">
                              ⚠️ {item.observaciones_item}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botones de acción KDS */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
                    {item.estado_estacion === 'PENDIENTE' && (
                      <button
                        onClick={() => cambiarEstado(item.id_detalle, item.estado_estacion)}
                        className="w-full bg-[#0E6B7E] hover:bg-[#0A5666] text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs active:scale-98"
                      >
                        <Flame className="w-4 h-4 text-amber-300" />
                        Comenzar Preparación
                      </button>
                    )}

                    {item.estado_estacion === 'PREPARANDO' && (
                      <button
                        onClick={() => cambiarEstado(item.id_detalle, item.estado_estacion)}
                        className="w-full bg-[#84CC16] hover:bg-lime-500 text-[#0B192C] font-black py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs active:scale-98"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Marcar Listo para Recoger
                      </button>
                    )}

                    {item.estado_estacion === 'LISTO' && (
                      <button
                        onClick={() => cambiarEstado(item.id_detalle, item.estado_estacion)}
                        className="w-full bg-[#0B192C] hover:bg-slate-800 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-98"
                      >
                        Despachar / Entregado
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

