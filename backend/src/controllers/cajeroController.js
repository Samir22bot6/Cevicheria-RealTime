import { supabase } from '../config/supabase.js';
import { mockDb } from '../services/mockStore.js';
import { CuentaService } from '../services/cuentaService.js';
import { getIO } from '../sockets/socketHandler.js';

export const CajeroController = {
  /**
   * GET /api/v1/cajero/mesas
   * Lista mesas con consumo activo, cuentas solicitadas y saldo pendiente
   */
  async listarMesasCobro(req, res) {
    try {
      if (supabase) {
        try {
          const { data: cuentas, error } = await supabase
            .from('vw_cuenta_sesion')
            .select('*')
            .eq('estado_sesion', 'ABIERTA');

          if (!error && cuentas) {
            return res.json({ ok: true, data: cuentas });
          }
        } catch (e) {
          console.warn('Fallo Supabase en listarMesasCobro:', e.message);
        }
      }

      // Fallback mock store
      const mesasCobro = [];
      for (const ses of mockDb.sesiones_mesa.filter(s => s.estado === 'ABIERTA')) {
        const mesa = mockDb.mesas.find(m => m.id_mesa === ses.id_mesa);
        try {
          const c = await CuentaService.obtenerCuentaSesion(ses.id_sesion);
          mesasCobro.push({
            id_sesion: ses.id_sesion,
            id_mesa: ses.id_mesa,
            numero_mesa: mesa ? mesa.numero_mesa : `M-${ses.id_mesa}`,
            estado_mesa: mesa ? mesa.estado : 'OCUPADA',
            estado_sesion: ses.estado,
            total_consumido: c.total_consumido || 0,
            total_pagado: c.total_pagado || 0,
            saldo_pendiente: c.saldo_pendiente || 0
          });
        } catch (err) {
          // ignore
        }
      }

      return res.json({ ok: true, data: mesasCobro });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * GET /api/v1/cajero/metricas
   * Métricas en tiempo real de recaudación del turno
   */
  async obtenerMetricasTurno(req, res) {
    try {
      const hoyInicio = new Date();
      hoyInicio.setHours(0, 0, 0, 0);

      let pagosHoy = [];

      if (supabase) {
        try {
          const { data } = await supabase
            .from('pagos')
            .select('*')
            .eq('estado', 'COMPLETADO')
            .gte('pagado_en', hoyInicio.toISOString());

          if (data) pagosHoy = data;
        } catch (e) {
          console.warn('Fallo Supabase en metricas caja:', e.message);
        }
      }

      if (pagosHoy.length === 0) {
        pagosHoy = (mockDb.pagos || []).filter(p => p.estado === 'COMPLETADO');
      }

      const totalRecaudado = pagosHoy.reduce((acc, p) => acc + Number(p.monto || 0), 0);
      const totalPropinas = pagosHoy.reduce((acc, p) => acc + Number(p.propina || 0), 0);

      const porMetodo = {
        YAPE: 0,
        PLIN: 0,
        TARJETA: 0,
        EFECTIVO: 0
      };

      pagosHoy.forEach(p => {
        const m = (p.metodo_pago || '').toUpperCase();
        if (m.includes('YAPE')) porMetodo.YAPE += Number(p.monto || 0);
        else if (m.includes('PLIN')) porMetodo.PLIN += Number(p.monto || 0);
        else if (m.includes('TARJETA') || m.includes('POS')) porMetodo.TARJETA += Number(p.monto || 0);
        else porMetodo.EFECTIVO += Number(p.monto || 0);
      });

      return res.json({
        ok: true,
        data: {
          total_recaudado: totalRecaudado,
          total_propinas: totalPropinas,
          total_tickets: pagosHoy.length,
          por_metodo: porMetodo
        }
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * POST /api/v1/cajero/cobrar-mesa
   * Registra el pago presencial en caja, cierra la sesión y libera la mesa
   */
  async cobrarMesa(req, res) {
    try {
      const { id_sesion, monto, metodo_pago = 'EFECTIVO', propina = 0 } = req.body;
      const id_cajero = req.usuario?.id_usuario || null;

      if (!id_sesion) {
        return res.status(400).json({ ok: false, error: 'id_sesion es requerido' });
      }

      const pagoResultado = await CuentaService.registrarPago({
        id_sesion,
        monto: Number(monto) || 0,
        metodo_pago,
        propina: Number(propina) || 0,
        id_cajero,
        referencia_pasarela: `CAJERO_${metodo_pago}_${Date.now()}`,
        cerrar_sesion: true
      });

      const io = getIO();
      if (io) {
        io.to('mozos').emit('mesa_estado_cambiado', { id_sesion, estado: 'POR_LIMPIAR' });
        io.to('admin').emit('mesa_estado_cambiado', { id_sesion, estado: 'POR_LIMPIAR' });
      }

      return res.json({
        ok: true,
        mensaje: 'Pago confirmado. Mesa marcada POR_LIMPIAR para que el mozo la libere.',
        data: pagoResultado
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};
