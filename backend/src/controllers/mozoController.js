import { supabase } from '../config/supabase.js';
import { mockDb } from '../services/mockStore.js';
import { getIO } from '../sockets/socketHandler.js';

async function obtenerResumenPlatosSesion(id_sesion) {
  if (!id_sesion) return null;

  if (supabase) {
    try {
      const { data: pedidos, error } = await supabase
        .from('pedidos')
        .select('id_pedido, estado, detalle_pedidos(cantidad, platos(nombre))')
        .eq('id_sesion', id_sesion)
        .not('estado', 'in', '(CANCELADO,ENTREGADO)')
        .order('creado_en', { ascending: false })
        .limit(3);

      if (!error && pedidos && pedidos.length > 0) {
        const items = [];
        pedidos.forEach(p => {
          (p.detalle_pedidos || []).forEach(d => {
            if (d.platos?.nombre) {
              items.push(`${d.cantidad}x ${d.platos.nombre}`);
            }
          });
        });
        if (items.length > 0) {
          return items.slice(0, 3).join(', ') + (items.length > 3 ? ` (+${items.length - 3})` : '');
        }
      }
    } catch (e) {
      // ignore
    }
  }

  // Fallback mock store
  const pedidosMock = (mockDb.pedidos || []).filter(
    p => p.id_sesion === id_sesion && p.estado !== 'CANCELADO' && p.estado !== 'ENTREGADO'
  );
  if (pedidosMock.length > 0) {
    const items = [];
    pedidosMock.forEach(p => {
      (mockDb.detalle_pedidos || [])
        .filter(d => d.id_pedido === p.id_pedido)
        .forEach(d => {
          const plato = (mockDb.platos || []).find(pl => pl.id_plato === d.id_plato);
          if (plato) items.push(`${d.cantidad}x ${plato.nombre}`);
        });
    });
    if (items.length > 0) {
      return items.slice(0, 3).join(', ') + (items.length > 3 ? ` (+${items.length - 3})` : '');
    }
  }

  return null;
}

export const MozoController = {
  /**
   * GET /api/v1/mozo/llamados
   * Lista los llamados de comensales pendientes de atención
   */
  async listarLlamados(req, res) {
    try {
      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('llamados_mozo')
            .select('*, mesas(numero_mesa)')
            .eq('estado', 'PENDIENTE')
            .order('creado_en', { ascending: false });

          if (!error && data) {
            const enriched = await Promise.all(
              data.map(async ll => ({
                id_llamado: ll.id_llamado,
                id_mesa: ll.id_mesa,
                id_sesion: ll.id_sesion || null,
                numero_mesa: ll.mesas?.numero_mesa || `M-${ll.id_mesa}`,
                motivo: ll.motivo,
                estado: ll.estado,
                creado_en: ll.creado_en,
                platos_resumen: await obtenerResumenPlatosSesion(ll.id_sesion)
              }))
            );
            return res.json({ ok: true, data: enriched });
          }
        } catch (e) {
          console.warn('Fallo Supabase en listarLlamados:', e.message);
        }
      }

      // Mock store fallback
      const pendientes = await Promise.all(
        (mockDb.llamados_mozo || [])
          .filter(ll => ll.estado === 'PENDIENTE')
          .map(async ll => {
            const m = mockDb.mesas.find(mesa => mesa.id_mesa === ll.id_mesa);
            return {
              ...ll,
              numero_mesa: m ? m.numero_mesa : `M-${ll.id_mesa}`,
              platos_resumen: await obtenerResumenPlatosSesion(ll.id_sesion)
            };
          })
      );

      return res.json({ ok: true, data: pendientes });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * POST /api/v1/mozo/llamados
   * Registra un nuevo llamado al mozo desde cliente o sistema
   */
  async registrarLlamado(req, res) {
    try {
      let { id_mesa, id_sesion, motivo = 'Atención en mesa' } = req.body;
      const io = getIO();

      // Resolver id_mesa desde id_sesion si no se envió
      if (!id_mesa && id_sesion) {
        if (supabase) {
          try {
            const { data: ses } = await supabase
              .from('sesiones_mesa')
              .select('id_mesa')
              .eq('id_sesion', id_sesion)
              .single();
            if (ses?.id_mesa) id_mesa = ses.id_mesa;
          } catch (e) {}
        }
        if (!id_mesa) {
          const s = (mockDb.sesiones_mesa || []).find(x => x.id_sesion === id_sesion);
          if (s) id_mesa = s.id_mesa;
        }
      }

      let nuevoLlamado = null;
      const platos_resumen = await obtenerResumenPlatosSesion(id_sesion);

      if (supabase && id_mesa) {
        try {
          const { data, error } = await supabase
            .from('llamados_mozo')
            .insert([{ id_mesa, id_sesion: id_sesion || null, motivo, estado: 'PENDIENTE' }])
            .select('*, mesas(numero_mesa)')
            .single();

          if (!error && data) {
            nuevoLlamado = {
              id_llamado: data.id_llamado,
              id_mesa: data.id_mesa,
              id_sesion: data.id_sesion || null,
              numero_mesa: data.mesas?.numero_mesa || `M-${data.id_mesa}`,
              motivo: data.motivo,
              estado: data.estado,
              creado_en: data.creado_en,
              platos_resumen
            };
          }
        } catch (e) {
          console.warn('Fallo Supabase en registrarLlamado:', e.message);
        }
      }

      if (!nuevoLlamado) {
        const id_llamado = (mockDb.llamados_mozo || []).length + 1;
        const mesa = mockDb.mesas.find(m => m.id_mesa === Number(id_mesa));
        nuevoLlamado = {
          id_llamado,
          id_mesa: Number(id_mesa) || 1,
          id_sesion: id_sesion || null,
          numero_mesa: mesa ? mesa.numero_mesa : `M-${id_mesa || '??'}`,
          motivo,
          estado: 'PENDIENTE',
          creado_en: new Date().toISOString(),
          platos_resumen
        };
        mockDb.llamados_mozo = mockDb.llamados_mozo || [];
        mockDb.llamados_mozo.unshift(nuevoLlamado);
      }

      if (io) {
        io.to('mozos').emit('alerta_mozo_recibida', nuevoLlamado);
        io.to('admin').emit('alerta_mozo_recibida', nuevoLlamado);
      }

      return res.json({ ok: true, data: nuevoLlamado });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * PATCH /api/v1/mozo/llamados/:id/atender
   * Marca el llamado como atendido
   */
  async atenderLlamado(req, res) {
    try {
      const { id } = req.params;
      const io = getIO();
      const atendidoEn = new Date().toISOString();

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('llamados_mozo')
            .update({ estado: 'ATENDIDO', atendido_en: atendidoEn })
            .eq('id_llamado', id)
            .select()
            .single();

          if (!error && data) {
            if (io) {
              const payload = {
                id_llamado: Number(id),
                id_sesion: data.id_sesion || null,
                motivo: data.motivo,
                atendido_en: data.atendido_en
              };
              io.to('mozos').emit('llamado_mozo_atendido', payload);
              io.to('admin').emit('llamado_mozo_atendido', payload);
              if (data.id_sesion) {
                io.to(`mesa_${data.id_sesion}`).emit('llamado_mozo_atendido', payload);
              }
            }
            return res.json({ ok: true, data });
          }
        } catch (e) {
          console.warn('Fallo Supabase en atenderLlamado:', e.message);
        }
      }

      const match = (mockDb.llamados_mozo || []).find(ll => ll.id_llamado === Number(id));
      if (match) {
        match.estado = 'ATENDIDO';
        match.atendido_en = atendidoEn;
      }

      if (io) {
        const payload = {
          id_llamado: Number(id),
          id_sesion: match?.id_sesion || null,
          motivo: match?.motivo || null,
          atendido_en: atendidoEn
        };
        io.to('mozos').emit('llamado_mozo_atendido', payload);
        io.to('admin').emit('llamado_mozo_atendido', payload);
        if (match?.id_sesion) {
          io.to(`mesa_${match.id_sesion}`).emit('llamado_mozo_atendido', payload);
        }
      }

      return res.json({ ok: true, data: match || { id_llamado: Number(id), estado: 'ATENDIDO' } });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};
