import { AdminService } from '../services/adminService.js';
import { SesionService } from '../services/sesionService.js';
import { getIO } from '../sockets/socketHandler.js';

export const AdminController = {
  // --- Categorías ---
  async listarCategorias(req, res) {
    try {
      const data = await AdminService.listarCategorias();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearCategoria(req, res) {
    try {
      const data = await AdminService.crearCategoria(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarCategoria(req, res) {
    try {
      const data = await AdminService.actualizarCategoria(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarCategoria(req, res) {
    try {
      const data = await AdminService.eliminarCategoria(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      const status = err.statusCode || 400;
      res.status(status).json({ ok: false, error: err.message });
    }
  },

  // --- Platos ---
  async listarPlatos(req, res) {
    try {
      const data = await AdminService.listarPlatos();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearPlato(req, res) {
    try {
      const data = await AdminService.crearPlato(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarPlato(req, res) {
    try {
      const data = await AdminService.actualizarPlato(req.params.id, req.body);
      const io = getIO();
      if (io) {
        io.emit('carta_actualizada', {
          id_plato: Number(req.params.id),
          disponible: data?.disponible,
          nombre: data?.nombre
        });
      }
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async listarPlatosOperativos(req, res) {
    try {
      const todos = await AdminService.listarPlatos();
      const rol = req.usuario?.rol;

      const filtrados = todos.filter(p => {
        const area = (p.area_cocina || '').toUpperCase();
        const est = (p.estacion_nombre || '').toUpperCase();
        if (rol === 'COCINA_FRIA') {
          return area === 'FRIA' || est === 'BARRA_FRIA' || Number(p.id_estacion) === 1;
        }
        if (rol === 'COCINA_CALIENTE') {
          return area === 'CALIENTE' || est === 'COCINA_CALIENTE' || Number(p.id_estacion) === 2;
        }
        return true; // ADMIN, MOZO, CAJERO ven toda la carta
      });

      res.json({ ok: true, data: filtrados });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async actualizarDisponibilidadPlato(req, res) {
    try {
      const id = Number(req.params.id);
      const { disponible } = req.body;
      if (typeof disponible !== 'boolean') {
        return res.status(400).json({ ok: false, error: 'El campo disponible (boolean) es requerido' });
      }

      const rol = req.usuario?.rol;
      if (rol === 'COCINA_FRIA' || rol === 'COCINA_CALIENTE') {
        const todos = await AdminService.listarPlatos();
        const plato = todos.find(p => Number(p.id_plato) === id);
        if (!plato) {
          return res.status(404).json({ ok: false, error: 'Plato no encontrado' });
        }
        const area = (plato.area_cocina || '').toUpperCase();
        const est = (plato.estacion_nombre || '').toUpperCase();
        const esFria = area === 'FRIA' || est === 'BARRA_FRIA' || Number(plato.id_estacion) === 1;
        const esCaliente = area === 'CALIENTE' || est === 'COCINA_CALIENTE' || Number(plato.id_estacion) === 2;

        if ((rol === 'COCINA_FRIA' && !esFria) || (rol === 'COCINA_CALIENTE' && !esCaliente)) {
          return res.status(403).json({
            ok: false,
            error: 'Acceso restringido: no puedes modificar la disponibilidad de platos de otra estación'
          });
        }
      }

      const data = await AdminService.actualizarPlato(id, { disponible });
      const io = getIO();
      if (io) {
        io.emit('carta_actualizada', {
          id_plato: id,
          disponible: data?.disponible,
          nombre: data?.nombre
        });
      }
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async obtenerConfiguracion(req, res) {
    try {
      const data = await SesionService.obtenerConfiguracionLocal();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async actualizarConfiguracion(req, res) {
    try {
      const data = await SesionService.actualizarConfiguracionLocal(req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarPlato(req, res) {
    try {
      const data = await AdminService.eliminarPlato(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  // --- Zonas ---
  async listarZonas(req, res) {
    try {
      const data = await AdminService.listarZonas();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearZona(req, res) {
    try {
      const data = await AdminService.crearZona(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarZona(req, res) {
    try {
      const data = await AdminService.actualizarZona(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarZona(req, res) {
    try {
      const data = await AdminService.eliminarZona(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      const status = err.statusCode || 400;
      res.status(status).json({ ok: false, error: err.message });
    }
  },

  // --- Mesas ---
  async listarMesas(req, res) {
    try {
      const data = await AdminService.listarMesas();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearMesa(req, res) {
    try {
      const data = await AdminService.crearMesa(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarMesa(req, res) {
    try {
      const data = await AdminService.actualizarMesa(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async regenerarQrMesa(req, res) {
    try {
      const data = await AdminService.regenerarQrMesa(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarMesa(req, res) {
    try {
      const data = await AdminService.eliminarMesa(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      const status = err.statusCode || 400;
      res.status(status).json({ ok: false, error: err.message });
    }
  },

  async liberarMesa(req, res) {
    try {
      const data = await AdminService.liberarMesa(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async obtenerOpcionesYEstaciones(req, res) {
    try {
      const [grupos, estaciones] = await Promise.all([
        AdminService.listarGruposOpciones(),
        AdminService.listarEstacionesCocina()
      ]);
      res.json({ ok: true, data: { grupos_opciones: grupos, estaciones_cocina: estaciones } });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  // --- Usuarios / Personal ---
  async listarUsuarios(req, res) {
    try {
      const data = await AdminService.listarUsuarios();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearUsuario(req, res) {
    try {
      const data = await AdminService.crearUsuario(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarUsuario(req, res) {
    try {
      const data = await AdminService.actualizarUsuario(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarUsuario(req, res) {
    try {
      const data = await AdminService.eliminarUsuario(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  // --- Grupos de Opciones y Personalizaciones ---
  async listarGruposOpciones(req, res) {
    try {
      const data = await AdminService.listarGruposConOpciones();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  },

  async crearGrupoOpcion(req, res) {
    try {
      const data = await AdminService.crearGrupoOpcion(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarGrupoOpcion(req, res) {
    try {
      const data = await AdminService.actualizarGrupoOpcion(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarGrupoOpcion(req, res) {
    try {
      const data = await AdminService.eliminarGrupoOpcion(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async crearOpcionPersonalizacion(req, res) {
    try {
      const data = await AdminService.crearOpcionPersonalizacion(req.body);
      res.status(201).json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async actualizarOpcionPersonalizacion(req, res) {
    try {
      const data = await AdminService.actualizarOpcionPersonalizacion(req.params.id, req.body);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  async eliminarOpcionPersonalizacion(req, res) {
    try {
      const data = await AdminService.eliminarOpcionPersonalizacion(req.params.id);
      res.json({ ok: true, data });
    } catch (err) {
      res.status(400).json({ ok: false, error: err.message });
    }
  },

  // --- Reseñas y Métricas ---
  async obtenerMetricasYResenas(req, res) {
    try {
      const data = await AdminService.obtenerMetricasYResenas();
      res.json({ ok: true, data });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  }
};

