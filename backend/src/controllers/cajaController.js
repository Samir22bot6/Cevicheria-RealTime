import { supabase } from '../config/supabase.js';
import { mockDb } from '../services/mockStore.js';
import { PedidoService } from '../services/pedidoService.js';

export const CajaController = {
  /**
   * GET /api/v1/caja/tickets-pendientes y /api/v1/caja/tickets
   * Lista tickets de pedidos (TODOS, PENDIENTES o PAGADOS) para caja y comprobantes
   */
  async obtenerTicketsPendientes(req, res) {
    try {
      const filtro = (req.query.filtro || req.query.estado || 'TODOS').toUpperCase();

      if (supabase) {
        try {
          let query = supabase
            .from('pedidos')
            .select(`
              id_pedido,
              numero_ticket,
              origen,
              estado,
              notas_generales,
              creado_en,
              id_sesion,
              metodo_preferido,
              sesiones_mesa (
                id_mesa,
                metodo_pago,
                mesas (
                  numero_mesa
                )
              ),
              detalle_pedidos (
                id_detalle,
                cantidad,
                observaciones_item,
                platos (
                  nombre,
                  precio_base
                ),
                detalle_pedido_opciones (
                  opciones_personalizacion (
                    nombre,
                    precio_adicional
                  )
                )
              )
            `)
            .order('creado_en', { ascending: false });

          if (filtro === 'PENDIENTE' || filtro === 'PENDIENTE_PAGO') {
            query = query.eq('estado', 'PENDIENTE_PAGO');
          } else if (filtro === 'PAGADO' || filtro === 'PAGADOS') {
            query = query.neq('estado', 'PENDIENTE_PAGO');
          }

          const { data: pedidos, error } = await query;

          if (!error && pedidos) {
            const formateados = pedidos.map(p => {
              let montoTotal = 0;
              const items = (p.detalle_pedidos || []).map(d => {
                let precioUnitario = Number(d.platos?.precio_base || 0);
                const opciones = (d.detalle_pedido_opciones || []).map(o => {
                  const add = Number(o.opciones_personalizacion?.precio_adicional || 0);
                  precioUnitario += add;
                  return o.opciones_personalizacion?.nombre;
                }).filter(Boolean);

                const subtotal = precioUnitario * Number(d.cantidad || 1);
                montoTotal += subtotal;

                return {
                  id_detalle: d.id_detalle,
                  plato_nombre: d.platos?.nombre || 'Plato',
                  cantidad: d.cantidad,
                  precio_unitario: precioUnitario,
                  observaciones: d.observaciones_item,
                  opciones: opciones.join(', '),
                  subtotal
                };
              });

              return {
                id_pedido: p.id_pedido,
                numero_ticket: p.numero_ticket,
                codigo_ticket: p.numero_ticket,
                numero_mesa: p.sesiones_mesa?.mesas?.numero_mesa || 'M-??',
                id_sesion: p.id_sesion,
                estado: p.estado,
                metodo_pago: p.metodo_preferido || p.sesiones_mesa?.metodo_pago || 'DIGITAL',
                creado_en: p.creado_en,
                notas_generales: p.notas_generales,
                monto_total: Number(montoTotal.toFixed(2)),
                items
              };
            });

            return res.json({ ok: true, data: formateados });
          }
        } catch (supErr) {
          console.warn('Fallo Supabase en obtenerTicketsPendientes, usando mock:', supErr.message);
        }
      }

      // Mock Store Fallback
      let pedidosMockFiltrados = [...mockDb.pedidos];
      if (filtro === 'PENDIENTE' || filtro === 'PENDIENTE_PAGO') {
        pedidosMockFiltrados = pedidosMockFiltrados.filter(p => p.estado === 'PENDIENTE_PAGO');
      } else if (filtro === 'PAGADO' || filtro === 'PAGADOS') {
        pedidosMockFiltrados = pedidosMockFiltrados.filter(p => p.estado !== 'PENDIENTE_PAGO');
      }

      const pedidosMock = pedidosMockFiltrados
        .sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en))
        .map(p => {
          const sesion = mockDb.sesiones_mesa.find(s => s.id_sesion === p.id_sesion);
          const mesa = sesion ? mockDb.mesas.find(m => m.id_mesa === sesion.id_mesa) : null;
          const detalles = mockDb.detalle_pedidos.filter(d => d.id_pedido === p.id_pedido);

          let montoTotal = 0;
          const items = detalles.map(d => {
            const plato = mockDb.platos.find(pl => pl.id_plato === d.id_plato);
            let precioUnit = Number(plato?.precio_base || 0);

            const opcionesIds = mockDb.detalle_pedido_opciones
              .filter(dpo => dpo.id_detalle === d.id_detalle);
            const opNombres = opcionesIds.map(dpo => {
              const op = mockDb.opciones_personalizacion.find(o => o.id_opcion === dpo.id_opcion);
              if (op) precioUnit += Number(op.precio_adicional || 0);
              return op ? op.nombre : null;
            }).filter(Boolean);

            const sub = precioUnit * Number(d.cantidad || 1);
            montoTotal += sub;

            return {
              id_detalle: d.id_detalle,
              plato_nombre: plato ? plato.nombre : 'Plato Marino',
              cantidad: d.cantidad,
              precio_unitario: precioUnit,
              observaciones: d.observaciones_item,
              opciones: opNombres.join(', '),
              subtotal: sub
            };
          });

          return {
            id_pedido: p.id_pedido,
            numero_ticket: p.numero_ticket,
            codigo_ticket: p.numero_ticket,
            numero_mesa: mesa ? mesa.numero_mesa : 'M-03',
            id_sesion: p.id_sesion,
            estado: p.estado,
            metodo_pago: p.metodo_preferido || sesion?.metodo_pago || 'DIGITAL',
            creado_en: p.creado_en,
            notas_generales: p.notas_generales,
            monto_total: Number(montoTotal.toFixed(2)),
            items
          };
        });

      return res.json({ ok: true, data: pedidosMock });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * POST /api/v1/caja/confirmar-cobro
   * Confirma el pago en caja física de un ticket y dispara el pedido a cocina
   */
  async confirmarCobro(req, res) {
    try {
      const { id_pedido, codigo_ticket, metodo_pago = 'EFECTIVO' } = req.body;
      let targetId = id_pedido;

      // Si nos pasaron el código_ticket en vez de id_pedido, buscar el id_pedido
      if (!targetId && codigo_ticket) {
        if (supabase) {
          const { data } = await supabase
            .from('pedidos')
            .select('id_pedido')
            .eq('numero_ticket', codigo_ticket)
            .single();
          if (data) targetId = data.id_pedido;
        }
        if (!targetId) {
          const foundMock = mockDb.pedidos.find(p => p.numero_ticket === codigo_ticket);
          if (foundMock) targetId = foundMock.id_pedido;
        }
      }

      if (!targetId) {
        return res.status(400).json({ ok: false, error: 'id_pedido o codigo_ticket no válido o no encontrado' });
      }

      const referencia = `CAJA_${metodo_pago}_${Date.now()}`;
      const resultado = await PedidoService.activarPedidoPagado(targetId, referencia);

      return res.json({
        ok: true,
        mensaje: 'Cobro en caja confirmado con éxito. Pedido enviado a cocina.',
        data: resultado
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  /**
   * GET /api/v1/caja/tickets-sesion
   * Ventas del día agrupadas por sesión de mesa: un ticket único acumulativo por sesión
   */
  async obtenerTicketsPorSesion(req, res) {
    try {
      const hoyInicio = new Date();
      hoyInicio.setHours(0, 0, 0, 0);

      let sesionesRaw = [];

      if (supabase) {
        try {
          const { data, error } = await supabase
            .from('sesiones_mesa')
            .select(`
              id_sesion,
              id_mesa,
              estado,
              estado_pago,
              metodo_pago_preferido,
              abierta_en,
              cerrada_en,
              mesas (
                id_mesa,
                numero_mesa,
                estado
              ),
              pedidos (
                id_pedido,
                numero_ticket,
                estado,
                creado_en,
                notas_generales,
                detalle_pedidos (
                  id_detalle,
                  cantidad,
                  precio_unitario_historico,
                  observaciones_item,
                  estado_estacion,
                  platos (
                    nombre,
                    precio_base
                  ),
                  detalle_pedido_opciones (
                    precio_adicional_historico,
                    opciones_personalizacion (
                      nombre,
                      precio_adicional
                    )
                  )
                )
              ),
              pagos (
                id_pago,
                metodo_pago,
                monto,
                propina,
                estado,
                pagado_en
              )
            `)
            .gte('abierta_en', hoyInicio.toISOString())
            .order('abierta_en', { ascending: true });

          if (!error && data) {
            sesionesRaw = data;
          }
        } catch (e) {
          console.warn('Fallo Supabase en obtenerTicketsPorSesion:', e.message);
        }
      }

      if (sesionesRaw.length === 0) {
        // Fallback mockDb
        sesionesRaw = (mockDb.sesiones_mesa || [])
          .filter(s => new Date(s.abierta_en || Date.now()) >= hoyInicio)
          .sort((a, b) => new Date(a.abierta_en) - new Date(b.abierta_en))
          .map(s => {
            const mesa = (mockDb.mesas || []).find(m => m.id_mesa === s.id_mesa);
            const pedidosSes = (mockDb.pedidos || [])
              .filter(p => p.id_sesion === s.id_sesion)
              .map(p => ({
                ...p,
                detalle_pedidos: (mockDb.detalle_pedidos || [])
                  .filter(d => d.id_pedido === p.id_pedido)
                  .map(d => {
                    const plato = (mockDb.platos || []).find(pl => pl.id_plato === d.id_plato);
                    const ops = (mockDb.detalle_pedido_opciones || [])
                      .filter(dpo => dpo.id_detalle === d.id_detalle)
                      .map(dpo => {
                        const op = (mockDb.opciones_personalizacion || []).find(o => o.id_opcion === dpo.id_opcion);
                        return {
                          precio_adicional_historico: dpo.precio_adicional_historico,
                          opciones_personalizacion: op ? { nombre: op.nombre, precio_adicional: op.precio_adicional } : null
                        };
                      });
                    return { ...d, platos: plato, detalle_pedido_opciones: ops };
                  })
              }));
            const pagosSes = (mockDb.pagos || []).filter(pg => pg.id_sesion === s.id_sesion);
            return { ...s, mesas: mesa, pedidos: pedidosSes, pagos: pagosSes };
          });
      }

      // Asignar código correlativo por mesa en el día (ej. TCK-M03-001)
      const contadoresPorMesa = {};
      const tickets = sesionesRaw
        .map(ses => {
          const numeroMesa = ses.mesas?.numero_mesa || `M-${ses.id_mesa}`;
          const mesaKey = numeroMesa.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
          contadoresPorMesa[mesaKey] = (contadoresPorMesa[mesaKey] || 0) + 1;
          const codigoTicket = `TCK-${mesaKey}-${String(contadoresPorMesa[mesaKey]).padStart(3, '0')}`;

          const items = [];
          let montoTotal = 0;

          (ses.pedidos || [])
            .filter(p => p.estado !== 'CANCELADO')
            .forEach(p => {
              (p.detalle_pedidos || [])
                .filter(d => d.estado_estacion !== 'CANCELADO')
                .forEach(d => {
                  const precioBase = Number(d.precio_unitario_historico ?? d.platos?.precio_base ?? 0);
                  let extras = 0;
                  const opNombres = (d.detalle_pedido_opciones || []).map(o => {
                    const add = Number(o.precio_adicional_historico ?? o.opciones_personalizacion?.precio_adicional ?? 0);
                    extras += add;
                    return o.opciones_personalizacion?.nombre;
                  }).filter(Boolean);

                  const precioUnit = precioBase + extras;
                  const cant = Number(d.cantidad || 1);
                  const subtotal = Number((precioUnit * cant).toFixed(2));
                  montoTotal += subtotal;

                  items.push({
                    id_detalle: d.id_detalle,
                    plato_nombre: d.platos?.nombre || 'Plato Marino',
                    cantidad: cant,
                    precio_unitario: Number(precioUnit.toFixed(2)),
                    opciones: opNombres.join(', '),
                    observaciones: d.observaciones_item || '',
                    subtotal
                  });
                });
            });

          const pagosCompletados = (ses.pagos || []).filter(pg => pg.estado === 'COMPLETADO');
          const totalPagado = pagosCompletados.reduce((acc, pg) => acc + Number(pg.monto || 0), 0);
          const saldoPendiente = Math.max(0, Number((montoTotal - totalPagado).toFixed(2)));
          const metodoPago = pagosCompletados[pagosCompletados.length - 1]?.metodo_pago || ses.metodo_pago_preferido || 'POR DEFINIR';

          let estadoTicket = 'ABIERTO';
          if (ses.estado === 'CERRADA') {
            estadoTicket = 'FINALIZADO';
          } else if (
            ses.estado_pago === 'PAGADO' ||
            ses.mesas?.estado === 'POR_LIMPIAR' ||
            (montoTotal > 0 && saldoPendiente <= 0)
          ) {
            estadoTicket = 'PAGADO_POR_LIBERAR';
          }

          return {
            id_sesion: ses.id_sesion,
            id_mesa: ses.id_mesa,
            numero_mesa: numeroMesa,
            estado_mesa: ses.mesas?.estado || 'OCUPADA',
            estado_sesion: ses.estado,
            estado_pago: ses.estado_pago || 'PENDIENTE',
            estado_ticket: estadoTicket,
            codigo_ticket: codigoTicket,
            metodo_pago: metodoPago,
            creado_en: ses.abierta_en,
            cerrada_en: ses.cerrada_en || null,
            cantidad_pedidos: (ses.pedidos || []).filter(p => p.estado !== 'CANCELADO').length,
            monto_total: Number(montoTotal.toFixed(2)),
            total_pagado: Number(totalPagado.toFixed(2)),
            saldo_pendiente: saldoPendiente,
            items
          };
        })
        .filter(t => t.items.length > 0 || t.estado_sesion === 'ABIERTA')
        .reverse(); // Más recientes primero

      return res.json({ ok: true, data: tickets });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};
