import React, { useState, useEffect, useMemo } from 'react';
import { api, socket } from '../services/api';
import { Search, X, RefreshCw, Utensils, Lock } from 'lucide-react';

function normalizarTexto(txt = '') {
  return String(txt)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export default function GestorDisponibilidadCarta({
  rol = 'ADMIN',
  estacionFiltro = 'TODAS',
  showToast,
  compacto = false
}) {
  const [platos, setPlatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('TODAS');
  const [actualizandoId, setActualizandoId] = useState(null);

  const soloLectura = rol === 'MOZO' || rol === 'CAJERO';

  const cargarPlatos = async (silencioso = false) => {
    try {
      if (!silencioso) setCargando(true);
      const res = await api.operacionesListarPlatos();
      if (res?.ok && Array.isArray(res.data)) {
        setPlatos(res.data);
      }
    } catch (e) {
      console.error('Error cargando disponibilidad de carta:', e);
    } finally {
      if (!silencioso) setCargando(false);
    }
  };

  useEffect(() => {
    cargarPlatos();

    const handleCartaActualizada = (payload) => {
      if (payload?.id_plato !== undefined && payload?.disponible !== undefined) {
        setPlatos(prev =>
          prev.map(p =>
            Number(p.id_plato) === Number(payload.id_plato)
              ? { ...p, disponible: payload.disponible }
              : p
          )
        );
      } else {
        cargarPlatos(true);
      }
    };

    socket.on('carta_actualizada', handleCartaActualizada);
    return () => {
      socket.off('carta_actualizada', handleCartaActualizada);
    };
  }, []);

  // Filtrado por estación si aplica (ej. KDS Barra Fría vs Cocina Caliente)
  const platosPorRolYEstacion = useMemo(() => {
    return platos.filter(p => {
      const area = (p.area_cocina || '').toUpperCase();
      const est = (p.estacion_nombre || '').toUpperCase();
      if (rol === 'COCINA_FRIA' || estacionFiltro === 'BARRA_FRIA') {
        return area === 'FRIA' || est === 'BARRA_FRIA' || Number(p.id_estacion) === 1;
      }
      if (rol === 'COCINA_CALIENTE' || estacionFiltro === 'COCINA_CALIENTE') {
        return area === 'CALIENTE' || est === 'COCINA_CALIENTE' || Number(p.id_estacion) === 2;
      }
      return true;
    });
  }, [platos, rol, estacionFiltro]);

  // Categorías dinámicas visibles para ese rol
  const categoriasVisibles = useMemo(() => {
    const mapa = new Map();
    platosPorRolYEstacion.forEach(p => {
      const nombre = p.categoria_nombre || 'Otros';
      if (!mapa.has(nombre)) {
        mapa.set(nombre, { nombre, total: 0, disponibles: 0, agotados: 0 });
      }
      const entry = mapa.get(nombre);
      entry.total += 1;
      if (p.disponible !== false) entry.disponibles += 1;
      else entry.agotados += 1;
    });
    return Array.from(mapa.values());
  }, [platosPorRolYEstacion]);

  // Si la categoría seleccionada ya no existe para el filtro actual, resetear a TODAS
  useEffect(() => {
    if (
      categoriaActiva !== 'TODAS' &&
      !categoriasVisibles.some(c => c.nombre === categoriaActiva)
    ) {
      setCategoriaActiva('TODAS');
    }
  }, [categoriasVisibles, categoriaActiva]);

  // Filtrado combinado: Sección + Buscador instantáneo
  const platosFiltrados = useMemo(() => {
    const q = normalizarTexto(busqueda);
    return platosPorRolYEstacion.filter(p => {
      const catNombre = p.categoria_nombre || 'Otros';
      if (categoriaActiva !== 'TODAS' && catNombre !== categoriaActiva) return false;
      if (!q) return true;
      return normalizarTexto(p.nombre).includes(q) || normalizarTexto(catNombre).includes(q);
    });
  }, [platosPorRolYEstacion, categoriaActiva, busqueda]);

  const totalDisponibles = platosPorRolYEstacion.filter(p => p.disponible !== false).length;
  const totalAgotados = platosPorRolYEstacion.length - totalDisponibles;

  const toggleDisponibilidad = async (plato) => {
    if (soloLectura || actualizandoId === plato.id_plato) return;
    const nuevoEstado = !(plato.disponible !== false);

    // Actualización optimista inmediata
    setActualizandoId(plato.id_plato);
    setPlatos(prev =>
      prev.map(p =>
        p.id_plato === plato.id_plato ? { ...p, disponible: nuevoEstado } : p
      )
    );

    try {
      const res = await api.operacionesCambiarDisponibilidadPlato(plato.id_plato, nuevoEstado);
      if (res?.ok) {
        showToast?.(
          nuevoEstado ? 'success' : 'warning',
          nuevoEstado ? '✅ Plato Disponible' : '🚫 Plato Agotado',
          `${plato.nombre} ahora figura como ${nuevoEstado ? 'Disponible' : 'Agotado por hoy'} en la carta.`
        );
      } else {
        // Revertir si hubo error de permisos o red
        setPlatos(prev =>
          prev.map(p =>
            p.id_plato === plato.id_plato ? { ...p, disponible: !nuevoEstado } : p
          )
        );
        showToast?.('error', 'Sin permisos o error', res?.error || 'No se pudo actualizar el plato.');
      }
    } catch (e) {
      setPlatos(prev =>
        prev.map(p =>
          p.id_plato === plato.id_plato ? { ...p, disponible: !nuevoEstado } : p
        )
      );
      showToast?.('error', 'Error de conexión', 'No se pudo actualizar la disponibilidad.');
    } finally {
      setActualizandoId(null);
    }
  };

  return (
    <section className="rounded-3xl overflow-hidden border-2 border-[#0E6B7E]/25 shadow-md bg-[#F6F8F7]">
      {/* Cabecera Retro Costera Marina */}
      <div className="bg-[#0E6B7E] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
            <Utensils className="w-5 h-5 text-[#84CC16]" />
          </div>
          <div>
            <h2 className="titulo-retro text-sm sm:text-base text-white tracking-wide leading-tight">
              DISPONIBILIDAD DE CARTA
            </h2>
            <span className="text-[11px] text-cyan-100 font-semibold flex items-center gap-1.5">
              {soloLectura ? (
                <>
                  <Lock className="w-3 h-3 text-amber-300" />
                  Solo lectura en tiempo real ({rol})
                </>
              ) : (
                <>Control en vivo de stock por estación ({rol})</>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="bg-[#84CC16] text-[#0B192C] text-[11px] font-black px-2.5 py-1 rounded-full">
            {totalDisponibles} Disponibles
          </span>
          <span className="bg-rose-500 text-white text-[11px] font-black px-2.5 py-1 rounded-full">
            {totalAgotados} Agotados
          </span>
          <button
            onClick={() => cargarPlatos()}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
            title="Actualizar lista"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="borde-ajedrez h-2 w-full" />

      {/* Buscador Instantáneo + Píldoras de Sección */}
      <div className="p-4 sm:p-5 space-y-3 bg-white border-b border-[#0E6B7E]/15">
        <div className="relative">
          <Search className="w-4 h-4 text-[#0E6B7E] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar plato por nombre..."
            className="w-full bg-[#F6F8F7] border-2 border-[#0E6B7E]/20 focus:border-[#0E6B7E] rounded-2xl pl-10 pr-10 py-2.5 text-sm font-semibold text-[#0B192C] placeholder:text-slate-400 focus:outline-none transition"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
              title="Limpiar búsqueda"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Píldoras horizontales sin barra de scroll */}
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
          <button
            type="button"
            onClick={() => setCategoriaActiva('TODAS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-black whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
              categoriaActiva === 'TODAS'
                ? 'bg-[#0B192C] text-white shadow-xs'
                : 'bg-[#F6F8F7] text-slate-700 border border-slate-200 hover:border-[#0E6B7E]/40'
            }`}
          >
            <span>Todas</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              categoriaActiva === 'TODAS' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {totalDisponibles}/{platosPorRolYEstacion.length}
            </span>
          </button>

          {categoriasVisibles.map(cat => {
            const activa = categoriaActiva === cat.nombre;
            return (
              <button
                key={cat.nombre}
                type="button"
                onClick={() => setCategoriaActiva(cat.nombre)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  activa
                    ? 'bg-[#0B192C] text-white shadow-xs'
                    : 'bg-[#F6F8F7] text-slate-700 border border-slate-200 hover:border-[#0E6B7E]/40'
                }`}
              >
                <span>{cat.nombre}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  activa ? 'bg-white/20 text-[#84CC16]' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {cat.disponibles}✓
                </span>
                {cat.agotados > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    activa ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                  }`}>
                    {cat.agotados}✕
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Listado de Platos */}
      <div className="p-4 sm:p-5">
        {cargando ? (
          <div className="py-10 text-center text-sm font-bold text-slate-400">
            Cargando platos de la carta...
          </div>
        ) : platosFiltrados.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <p className="text-sm font-bold text-slate-600">
              No se encontraron platos con ese filtro
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Prueba limpiando el buscador o seleccionando otra sección.
            </p>
          </div>
        ) : (
          <div className={`grid gap-3 ${compacto ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
            {platosFiltrados.map(plato => {
              const disponible = plato.disponible !== false;
              const cargandoItem = actualizandoId === plato.id_plato;

              return (
                <div
                  key={plato.id_plato}
                  className={`bg-white rounded-2xl p-3.5 border-2 transition shadow-xs flex items-center justify-between gap-3 ${
                    disponible
                      ? 'border-[#0E6B7E]/15 hover:border-[#0E6B7E]/40'
                      : 'border-rose-300 bg-rose-50/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={plato.imagen_url || 'https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?w=200'}
                      alt={plato.nombre}
                      className={`w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-slate-200 ${
                        !disponible ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                    <div className="min-w-0">
                      <h4 className={`font-black text-sm leading-tight truncate ${
                        disponible ? 'text-[#0B192C]' : 'text-slate-500 line-through'
                      }`}>
                        {plato.nombre}
                      </h4>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="text-[10px] font-bold bg-[#E2F1F3] text-[#0E6B7E] px-2 py-0.5 rounded-md">
                          {plato.categoria_nombre || 'Carta'}
                        </span>
                        <span className="text-[11px] font-black text-slate-700">
                          S/ {Number(plato.precio_base || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Switch de 1 toque o Badge de solo lectura */}
                  {soloLectura ? (
                    <span
                      className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap flex-shrink-0 ${
                        disponible
                          ? 'bg-[#84CC16]/25 text-[#0B192C] border border-[#84CC16]'
                          : 'bg-rose-500 text-white'
                      }`}
                    >
                      {disponible ? '✓ Disponible' : '✕ Agotado'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={cargandoItem}
                      onClick={() => toggleDisponibilidad(plato)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black transition shadow-xs cursor-pointer flex items-center gap-2 whitespace-nowrap flex-shrink-0 ${
                        disponible
                          ? 'bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C]'
                          : 'bg-rose-500 hover:bg-rose-600 text-white'
                      } ${cargandoItem ? 'opacity-60' : ''}`}
                      title={disponible ? 'Tocar para marcar como Agotado' : 'Tocar para marcar como Disponible'}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${
                        disponible ? 'bg-[#0B192C]' : 'bg-white'
                      }`} />
                      {disponible ? 'Disponible' : 'Agotado'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
