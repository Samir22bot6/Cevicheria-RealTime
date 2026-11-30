import { SesionService } from '../services/sesionService.js';
import { CartaService } from '../services/cartaService.js';
import { PedidoService } from '../services/pedidoService.js';
import { KdsService } from '../services/kdsService.js';
import { CuentaService } from '../services/cuentaService.js';
import { ResenaService } from '../services/resenaService.js';
import { IaService } from '../services/iaService.js';
import { AdminService } from '../services/adminService.js';

export const SesionController = {
  async abrir(req, res) {
    try {
      const token = req.body.codigo_qr_token || req.body.qrToken;
      const comensales = req.body.cantidad_comensales ?? 1;
      const latitud = req.body.latitud ?? null;
      const longitud = req.body.longitud ?? null;

      if (!token) {
        return res.status(400).json({ ok: false, error: 'codigo_qr_token o qrToken es requerido' });
      }

      const data = await SesionService.abrirSesion(token, comensales, latitud, longitud);
      return res.status(200).json({ ok: true, data });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        ok: false,
        error: err.message,
        codigo: err.codigo || undefined
      });
    }
  },

  async llamarMozo(req, res) {
    try {
      const { id_sesion } = req.params;
      const { numero_mesa, motivo } = req.body || {};
      const data = await SesionService.llamarMozo({ id_sesion, numero_mesa, motivo });
      return res.status(200).json({ ok: true, data });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  async obtenerConfigPublica(req, res) {
    try {
      const cfg = await SesionService.obtenerConfiguracionLocal();
      return res.status(200).json({
        ok: true,
        data: {
          nombre_local: cfg.nombre_local,
          validar_gps: Boolean(cfg.validar_gps),
          modo_demo_pagos: cfg.modo_demo_pagos !== undefined ? Boolean(cfg.modo_demo_pagos) : true
        }
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  async listarMesas(req, res) {
    try {
      const mesas = await SesionService.listarMesas();
      return res.status(200).json({ ok: true, data: mesas });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};

export const CartaController = {
  async obtener(req, res) {
    try {
      const carta = await CartaService.obtenerCarta();
      return res.status(200).json({ ok: true, data: carta });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};

export const PedidoController = {
  async crear(req, res) {
    try {
      const { id_sesion, notas_generales, items, origen, qr_token, metodo_preferido } = req.body;
      const resultado = await PedidoService.crearPedido({
        id_sesion,
        notas_generales,
        items,
        origen,
        qr_token,
        metodo_preferido
      });
      return res.status(201).json({ ok: true, data: resultado });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }
};

export const KdsController = {
  async listar(req, res) {
    try {
      const { estacion } = req.query;
      const kds = await KdsService.obtenerKds(estacion);
      return res.status(200).json({ ok: true, data: kds });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  },

  async actualizarEstado(req, res) {
    try {
      const { id_detalle } = req.params;
      const { estado } = req.body;
      if (!estado) {
        return res.status(400).json({ error: 'El estado_estacion es requerido' });
      }
      const resultado = await KdsService.actualizarEstadoDetalle(id_detalle, estado);
      return res.status(200).json({ ok: true, data: resultado });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }
};

export const CuentaController = {
  async obtener(req, res) {
    try {
      const { id_sesion } = req.params;
      const cuenta = await CuentaService.obtenerCuentaSesion(id_sesion);
      return res.status(200).json({ ok: true, data: cuenta });
    } catch (err) {
      return res.status(404).json({ ok: false, error: err.message });
    }
  },

  async pagar(req, res) {
    try {
      const { id_sesion, metodo_pago = 'EFECTIVO', monto, propina, referencia_pasarela, id_cajero } = req.body;
      if (!id_sesion) {
        return res.status(400).json({ error: 'id_sesion es requerido' });
      }

      // Si monto es 0 o no fue enviado, verificar si la cuenta ya tiene saldo 0 para liberar mesa
      const cuentaActual = await CuentaService.obtenerCuentaSesion(id_sesion);
      if (Number(cuentaActual.saldo_pendiente || 0) <= 0 && (!monto || Number(monto) === 0)) {
        if (cuentaActual.id_mesa) {
          await AdminService.liberarMesa(cuentaActual.id_mesa);
        }
        return res.status(200).json({
          ok: true,
          mensaje: 'Cuenta saldada y mesa liberada con éxito',
          data: { sesion_cerrada: true, saldo_pendiente: 0 }
        });
      }

      if (!metodo_pago || monto === undefined || monto === null) {
        return res.status(400).json({ error: 'metodo_pago y monto son requeridos' });
      }

      // Si viene usuario autenticado en token, usarlo como id_cajero si no fue enviado
      const cajeroFinal = id_cajero || (req.usuario ? req.usuario.id_usuario : null);

      const resultado = await CuentaService.registrarPago({
        id_sesion,
        metodo_pago,
        monto,
        propina,
        referencia_pasarela,
        id_cajero: cajeroFinal,
        cerrar_sesion: true
      });
      return res.status(200).json({ ok: true, data: resultado });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }
};

export const ResenaController = {
  async registrar(req, res) {
    try {
      const { id_sesion, calificacion, comentario } = req.body;
      const resultado = await ResenaService.registrarResena({
        id_sesion,
        calificacion,
        comentario
      });
      return res.status(201).json({ ok: true, ...resultado });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  }
};

export const IaController = {
  async recomendar(req, res) {
    try {
      const {
        mensaje,
        mensaje_cliente,
        historial_chat,
        carrito_actual,
        id_sesion,
        contexto_pedido
      } = req.body;

      const textoMensaje = mensaje || mensaje_cliente || '';

      const resultado = await IaService.recomendar({
        mensaje: textoMensaje,
        mensaje_cliente: textoMensaje,
        historial_chat: Array.isArray(historial_chat) ? historial_chat : [],
        carrito_actual: Array.isArray(carrito_actual) ? carrito_actual : (contexto_pedido?.platos_en_carrito || []),
        id_sesion,
        contexto_pedido
      });
      return res.status(200).json({ ok: true, data: resultado });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }
};

