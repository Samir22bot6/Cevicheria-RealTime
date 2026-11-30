import { supabase } from '../config/supabase.js';
import { mockDb } from '../services/mockStore.js';
import { getIO } from '../sockets/socketHandler.js';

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
            return res.json({
              ok: true,
              data: data.map(ll => ({
                id_llamado: ll.id_llamado,
                id_mesa: ll.id_mesa,
                numero_mesa: ll.mesas?.numero_mesa || `M-${ll.id_mesa}`,
                motivo: ll.motivo,
                estado: ll.estado,
                creado_en: ll.creado_en
              }))
            });
          }
        } catch (e) {
          console.warn('Fallo Supabase en listarLlamados:', e.message);
        }
      }

      // Mock store fallback
      const pendientes = (mockDb.llamados_mozo || [])
        .filter(ll => ll.estado === 'PENDIENTE')
        .map(ll => {
          const m = mockDb.mesas.find(mesa => mesa.id_mesa === ll.id_mesa);
          return {
            ...ll,
            numero_mesa: m ? m.numero_mesa : `M-${ll.id_mesa}`
          };
        });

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
      const { id_mesa, id_sesion, motivo = 'Atención en mesa' } = req.body;
      const io = getIO();

      let nuevoLlamado = null;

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
              numero_mesa: data.mesas?.numero_mesa || `M-${data.id_mesa}`,
              motivo: data.motivo,
              estado: data.estado,
              creado_en: data.creado_en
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
          id_mesa: Number(id_mesa),
          id_sesion: id_sesion || null,
          numero_mesa: mesa ? mesa.numero_mesa : `M-${id_mesa}`,
          motivo,
          estado: 'PENDIENTE',
          creado_en: new Date().toISOString()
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

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('llamados_mozo')
            .update({ estado: 'ATENDIDO', atendido_en: new Date().toISOString() })
            .eq('id_llamado', id)
            .select()
            .single();

          if (!error && data) {
            if (io) {
              io.to('mozos').emit('llamado_mozo_atendido', { id_llamado: Number(id) });
              io.to('admin').emit('llamado_mozo_atendido', { id_llamado: Number(id) });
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
        match.atendido_en = new Date().toISOString();
      }

      if (io) {
        io.to('mozos').emit('llamado_mozo_atendido', { id_llamado: Number(id) });
        io.to('admin').emit('llamado_mozo_atendido', { id_llamado: Number(id) });
      }

      return res.json({ ok: true, data: match || { id_llamado: Number(id), estado: 'ATENDIDO' } });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};
