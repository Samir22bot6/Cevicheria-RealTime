import { supabase } from '../config/supabase.js';

/**
 * Inicializa la suscripción en tiempo real de Supabase (postgres_changes)
 * para detectar cambios en pedidos y detalle_pedidos y emitirlos por WebSockets a la mesa del cliente.
 */
export const initSupabaseRealtime = (io) => {
  if (!supabase) {
    console.log('ℹ️ Supabase no inicializado con credenciales. Sincronización en tiempo real operando vía Socket.io.');
    return null;
  }

  try {
    const channel = supabase
      .channel('sin-espinas-pedidos-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'detalle_pedidos' },
        async (payload) => {
          try {
            const item = payload.new || payload.old;
            if (!item || !item.id_pedido) return;

            // Obtener datos del pedido y mesa asociada
            const { data: ped, error } = await supabase
              .from('pedidos')
              .select('id_sesion, detalle_pedidos(id_detalle, estado_estacion, platos(nombre))')
              .eq('id_pedido', item.id_pedido)
              .single();

            if (!error && ped?.id_sesion) {
              const platoMatch = ped.detalle_pedidos?.find(d => d.id_detalle === item.id_detalle);
              const platoNombre = platoMatch?.platos?.nombre || 'Plato';

              // Emitir a la sala de la mesa del cliente
              io.to(`mesa_${ped.id_sesion}`).emit('estado_plato_actualizado', {
                id_detalle: item.id_detalle,
                estado_estacion: item.estado_estacion,
                plato: platoNombre,
                id_pedido: item.id_pedido
              });

              io.to(`mesa_${ped.id_sesion}`).emit('pedido_actualizado', {
                id_pedido: item.id_pedido,
                id_sesion: ped.id_sesion
              });
            }
          } catch (err) {
            console.warn('⚠️ Error en listener realtime de detalle_pedidos:', err.message);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pedidos' },
        async (payload) => {
          try {
            const ped = payload.new || payload.old;
            if (!ped || !ped.id_sesion) return;

            io.to(`mesa_${ped.id_sesion}`).emit('pedido_actualizado', {
              id_pedido: ped.id_pedido,
              estado: ped.estado
            });

            io.to(`mesa_${ped.id_sesion}`).emit('estado_plato_actualizado', {
              id_pedido: ped.id_pedido,
              estado: ped.estado
            });
          } catch (err) {
            console.warn('⚠️ Error en listener realtime de pedidos:', err.message);
          }
        }
      )
      .subscribe((status) => {
        console.log(`📡 Supabase Realtime (postgres_changes) activo. Estado: ${status}`);
      });

    return channel;
  } catch (err) {
    console.warn('⚠️ No se pudo inicializar canal Supabase Realtime:', err.message);
    return null;
  }
};
