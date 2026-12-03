import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { api, socket } from '../services/api';
import { useToast, ToastContainer } from '../components/Toast';
import {
  Utensils,
  Sparkles,
  Receipt,
  Plus,
  Minus,
  CheckCircle2,
  Clock,
  Star,
  ExternalLink,
  Bell,
  X,
  CreditCard,
  ChefHat,
  ShieldCheck,
  Check,
  AlertTriangle,
  RotateCcw,
  MapPin,
  Timer,
  Users,
  ShoppingCart,
  Zap,
  Copy,
  FileText,
  QrCode,
  LogOut,
  Flame,
  ChevronLeft,
  CookingPot
} from 'lucide-react';

export default function ClienteView() {
  const { qrToken } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast, toasts, dismissToast } = useToast();
  const timerRef = useRef(null);
  const messagesEndRef = useRef(null);

  const CHIPS_INICIO_RAPIDO = [
    { label: '💰 Armar combo S/ 50', texto: 'Armar combo S/ 50' },
    { label: '😂 Cuéntame un chiste', texto: 'Cuéntame un chiste' },
    { label: '💧 Pedir agua al mozo', texto: 'Pedir agua al mozo' },
    { label: '🐟 ¿Qué hay fresco hoy?', texto: '¿Qué hay fresco hoy?' }
  ];

  const [sesion, setSesion] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [segundosCargando, setSegundosCargando] = useState(0);
  const [errorSesion, setErrorSesion] = useState(null);
  const [errorCodigo, setErrorCodigo] = useState(null); // 'GPS_REQUERIDO' | 'FUERA_DE_RANGO'
  const [pestana, setPestana] = useState('carta');
  const [tiempoRestante, setTiempoRestante] = useState(null); // segundos restantes de sesión

  // Llamar mozo — modal retro marino con selección rápida
  const [mostrarOpcionesMozo, setMostrarOpcionesMozo] = useState(false);
  const [motivoPersonalizado, setMotivoPersonalizado] = useState('');
  const [enviandoMozo, setEnviandoMozo] = useState(false);
  const MOTIVOS_MOZO = [
    '🍴 Cubiertos / Servilletas',
    '🍋 Más limón / Ají',
    '🧊 Vasos / Hielo',
    '🧾 Pedir la cuenta',
    '🙋 Consulta al mozo',
  ];

  // Carta y filtros
  const [carta, setCarta] = useState([]);
  const [catSeleccionada, setCatSeleccionada] = useState(null);
  const [platoModal, setPlatoModal] = useState(null);
  const [opcionesElegidas, setOpcionesElegidas] = useState([]);
  const [obsItem, setObsItem] = useState('');
  const [cantidadItem, setCantidadItem] = useState(1);

  // Carrito local para pedido con persistencia por mesa / qrToken
  const [carrito, setCarrito] = useState(() => {
    try {
      const draft = localStorage.getItem(`sin_espinas_mesa_${qrToken}`);
      return draft ? JSON.parse(draft) : [];
    } catch (e) {
      return [];
    }
  });

  // Pantalla completa "Ver Pedido en Vivo" (Estilo Poster Retro)
  const [vistaVerPedidoVivo, setVistaVerPedidoVivo] = useState(false);
  const [mostrarTicketDigital, setMostrarTicketDigital] = useState(false);

  // Sincronizar persistencia del carrito borrador en localStorage
  useEffect(() => {
    try {
      if (qrToken) {
        localStorage.setItem(`sin_espinas_mesa_${qrToken}`, JSON.stringify(carrito));
      }
    } catch (e) {
      console.warn('Error persistiendo carrito en localStorage:', e);
    }
  }, [carrito, qrToken]);

  // Cuenta y pedidos en vivo
  const [cuenta, setCuenta] = useState(null);

  // Chat IA — Don Lucho con combo sugerido
  const [chatMensajes, setChatMensajes] = useState([
    {
      remitente: 'ia',
      texto: '¡Hola causita! 🐟 Soy Don Lucho, tu maestro cevichero. ¿Buscas algo picantito, una combinación para compartir o quieres saber qué pesca fresca salió hoy?',
      items_sugeridos: null,
      total_estimado: null
    }
  ]);
  const [inputIa, setInputIa] = useState('');
  const [consultandoIa, setConsultandoIa] = useState(false);

  // Modal Reseña
  const [mostrarModalResena, setMostrarModalResena] = useState(false);
  const [calificacion, setCalificacion] = useState(5);
  const [comentarioResena, setComentarioResena] = useState('');
  const [resultadoResena, setResultadoResena] = useState(null);

  // Modal / Drawer "Mi Pedido en Vivo"
  const [mostrarModalPedido, setMostrarModalPedido] = useState(false);
  const ultimosEstadosRef = useRef({});

  // Modal Pago y Mercado Pago — División de cuenta
  const [mostrarModalPago, setMostrarModalPago] = useState(false);
  const [metodoPago, setMetodoPago] = useState('YAPE');
  const [modoPago, setModoPago] = useState('completo'); // 'completo' | 'dividir'
  const [personasDivision, setPersonasDivision] = useState(2);
  const [propina, setPropina] = useState(0);
  const [referenciaPasarela, setReferenciaPasarela] = useState('');
  const [procesandoPago, setProcesandoPago] = useState(false);
  const [ordenCreadaMP, setOrdenCreadaMP] = useState(null);
  const [comprobantePago, setComprobantePago] = useState(null);

  // Prepago de pedidos obligatorio (Flujo Cero Pedidos a Cocina sin Pago)
  const [pedidoEnPrepago, setPedidoEnPrepago] = useState(null);
  const [mostrarModalPrepago, setMostrarModalPrepago] = useState(false);
  const [cargandoPrepago, setCargandoPrepago] = useState(false);
  const [simulandoPago, setSimulandoPago] = useState(false);
  const [ticketConfirmadoCocina, setTicketConfirmadoCocina] = useState(null);

  // Modo Demo de Pagos y Simulación Dual (Digital / Presencial en Caja)
  const [mostrarModalCheckoutSimulado, setMostrarModalCheckoutSimulado] = useState(false);
  const [pestanaModalCheckout, setPestanaModalCheckout] = useState('digital'); // 'digital' | 'caja'
  const [metodoPagoDigital, setMetodoPagoDigital] = useState('YAPE_DEMO');
  const [metodoPagoCaja, setMetodoPagoCaja] = useState('EFECTIVO');
  const [procesandoPagoSimulado, setProcesandoPagoSimulado] = useState(false);
  const [ticketCajaGenerado, setTicketCajaGenerado] = useState(null);
  const [mostrarModalTicketCaja, setMostrarModalTicketCaja] = useState(false);
  const [codigoCopiado, setCodigoCopiado] = useState(false);

  // Temporizador de sesión
  const actualizarTiempoRestante = (expira_en) => {
    if (!expira_en) return;
    const diff = Math.max(0, Math.floor((new Date(expira_en) - Date.now()) / 1000));
    setTiempoRestante(diff);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.floor((new Date(expira_en) - Date.now()) / 1000));
      setTiempoRestante(remaining);
      if (remaining === 0) clearInterval(timerRef.current);
    }, 15000); // actualizar cada 15s para no sobrecargar
  };

  const formatTiempo = (secs) => {
    if (secs === null || secs === undefined) return '';
    const m = Math.floor(secs / 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  };

  // GPS: obtener posición del cliente con timeout rápido para no bloquear
  const obtenerPosicion = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ latitud: null, longitud: null });
        return;
      }
      let terminado = false;
      const timer = setTimeout(() => {
        if (!terminado) {
          terminado = true;
          resolve({ latitud: null, longitud: null });
        }
      }, 3500);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (!terminado) {
            terminado = true;
            clearTimeout(timer);
            resolve({ latitud: pos.coords.latitude, longitud: pos.coords.longitude });
          }
        },
        () => {
          if (!terminado) {
            terminado = true;
            clearTimeout(timer);
            resolve({ latitud: null, longitud: null });
          }
        },
        { timeout: 3500, maximumAge: 60000 }
      );
    });
  };

  // 1. Iniciar sesión con código QR y GPS (Carga paralela ultrarrápida)
  const cargarSesionMesa = async () => {
    if (!qrToken) {
      setErrorSesion('No se proporcionó ningún código QR en la URL.');
      setCargando(false);
      return;
    }

    sessionStorage.setItem('cevicheria_cliente_qr', qrToken);
    setErrorSesion(null);
    setErrorCodigo(null);
    setCargando(true);

    try {
      // Iniciar descarga de carta de inmediato en paralelo
      const promesaCarta = api.obtenerCarta();

      // Pedir ubicación GPS con timeout controlado
      const { latitud, longitud } = await obtenerPosicion();
      const res = await api.abrirSesion(qrToken, 1, latitud, longitud);

      // Esperar carta que ya venía descargándose
      const resCarta = await promesaCarta;
      if (resCarta.ok && resCarta.data) {
        setCarta(resCarta.data);
        if (resCarta.data.length > 0) setCatSeleccionada(resCarta.data[0].id_categoria);
      }

      if (res && res.ok && res.data) {
        setSesion({
          ...res.data,
          modo_demo_pagos: res.data.modo_demo_pagos !== false
        });
        if (res.data.expira_en) actualizarTiempoRestante(res.data.expira_en);
        socket.emit('unirse_sesion', res.data.id_sesion);

        // Consultar configuración pública para sincronizar modo_demo_pagos en tiempo real
        api.obtenerConfigPublica().then(cfgRes => {
          if (cfgRes?.ok && cfgRes.data?.modo_demo_pagos !== undefined) {
            setSesion(prev => prev ? ({ ...prev, modo_demo_pagos: cfgRes.data.modo_demo_pagos !== false }) : prev);
          }
        }).catch(() => {});

        // Cargar cuenta de la mesa
        const resCuenta = await api.obtenerCuenta(res.data.id_sesion);
        if (resCuenta.ok) {
          setCuenta(resCuenta.data);
        }

        // Verificar si retornamos de Mercado Pago con parámetros de aprobación
        const idPagoUrl = searchParams.get('id_pago');
        const orderIdUrl = searchParams.get('order_id') || searchParams.get('merchant_order_id');
        const paymentIdUrl = searchParams.get('payment_id');
        const statusUrl = searchParams.get('status') || searchParams.get('collection_status');

        if (idPagoUrl) {
          confirmarRetornoDesdeUrl(idPagoUrl, orderIdUrl, paymentIdUrl, statusUrl, res.data.id_sesion);
        }
      } else if (res?._statusCode === 403 || res?.codigo === 'GPS_REQUERIDO' || res?.codigo === 'FUERA_DE_RANGO') {
        setErrorCodigo(res.codigo || 'FUERA_DE_RANGO');
        setErrorSesion(res.error || 'Debes estar dentro de SIN ESPINAS para ordenar en mesa.');
      } else {
        const msg = res?.error || res?.message || 'No fue posible abrir la sesión de la mesa.';
        setErrorSesion(msg);
      }
    } catch (e) {
      console.error('Error inicializando sesión:', e);
      setErrorSesion(
        e.message?.includes('Failed to fetch') || e.message?.includes('NetworkError')
          ? 'El servidor en la nube está despertando o no responde. Por favor espera unos segundos y pulsa Reintentar.'
          : e.message || 'Error inesperado al conectar con el servidor.'
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarSesionMesa();
    // Cleanup timer al desmontar
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [qrToken]);

  // Contador de segundos para la pantalla de carga (útil cuando Render está despertando)
  useEffect(() => {
    let interval;
    if (cargando) {
      interval = setInterval(() => setSegundosCargando(s => s + 1), 1000);
    } else {
      setSegundosCargando(0);
    }
    return () => clearInterval(interval);
  }, [cargando]);

  // Auto-scroll automático hacia abajo en el chat con Don Lucho
  useEffect(() => {
    if (pestana === 'ia') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [pestana, chatMensajes, consultandoIa]);

  // Función para confirmar retorno de pasarela
  const confirmarRetornoDesdeUrl = async (id_pago, order_id, payment_id, status, idSesionActual) => {
    try {
      const res = await api.confirmarRetornoMercadoPago({
        id_pago,
        order_id,
        payment_id,
        status: status || 'approved'
      });

      if (res.ok) {
        setComprobantePago({
          id_pago: res.id_pago,
          referencia: res.referencia_pasarela
        });

        // Limpiar parámetros de la URL
        navigate(`/mesa/${qrToken}`, { replace: true });

        // Actualizar cuenta y cambiar a pestaña cuenta
        setPestana('cuenta');
        const cRes = await api.obtenerCuenta(idSesionActual || sesion?.id_sesion);
        if (cRes.ok) setCuenta(cRes.data);

        // Desplegar modal de calificación
        setTimeout(() => {
          setMostrarModalResena(true);
        }, 1200);
      }
    } catch (err) {
      console.warn('Error confirmando retorno:', err);
    }
  };

  // 2. Escuchar cambios de estado en vivo vía WebSockets y Sondeo de Respaldo
  useEffect(() => {
    if (!sesion?.id_sesion) return;

    const refrescarCuentaConNotificacion = async (silencioso = false) => {
      try {
        const r = await api.obtenerCuenta(sesion.id_sesion);
        if (r.ok && r.data) {
          setCuenta(r.data);
          // Detectar cambios en el estado de cada plato para alertar al comensal
          const detalles = (r.data.pedidos || []).flatMap(p => p.detalle_pedidos || []);
          detalles.forEach(d => {
            const previo = ultimosEstadosRef.current[d.id_detalle];
            if (previo && previo !== d.estado_estacion) {
              const nombrePlato = d.platos?.nombre || 'Plato';
              if (d.estado_estacion === 'PREPARANDO') {
                showToast('info', '🔥 ¡En Cocina!', `¡Tu ${nombrePlato} ya está en preparación!`);
              } else if (d.estado_estacion === 'LISTO') {
                showToast('success', '🍽️ ¡Listo para servir!', `¡Tu ${nombrePlato} está listo en barra y va a tu mesa!`);
              } else if (d.estado_estacion === 'ENTREGADO') {
                showToast('success', '✅ Plato Servido', `¡Tu ${nombrePlato} ha sido entregado en tu mesa!`);
              }
            }
            ultimosEstadosRef.current[d.id_detalle] = d.estado_estacion;
          });
        }
      } catch (err) {
        if (!silencioso) console.warn('Error refrescando cuenta en vivo:', err);
      }
    };

    // Carga inicial y registro de estados
    refrescarCuentaConNotificacion(true);

    // Evento instantáneo cuando Cocina o Admin cambia el estado de un plato
    socket.on('estado_plato_actualizado', (data) => {
      if (data?.plato && data?.estado_estacion) {
        const estado = data.estado_estacion;
        if (estado === 'PREPARANDO') {
          showToast('info', '🔥 ¡En Cocina!', `¡Tu ${data.plato} ya está en preparación!`);
        } else if (estado === 'LISTO') {
          showToast('success', '🍽️ ¡Listo para servir!', `¡Tu ${data.plato} está listo en barra y va a tu mesa!`);
        } else if (estado === 'ENTREGADO') {
          showToast('success', '✅ Plato Servido', `¡Tu ${data.plato} ha sido entregado en tu mesa!`);
        }
      }
      refrescarCuentaConNotificacion();
    });

    socket.on('pedido_actualizado', () => {
      refrescarCuentaConNotificacion();
    });

    // Refrescar carta en tiempo real cuando Cocina o Admin cambie disponibilidad
    socket.on('carta_actualizada', (payload) => {
      if (payload?.id_plato !== undefined && payload?.disponible !== undefined) {
        setCarta(prevCarta =>
          prevCarta.map(cat => ({
            ...cat,
            platos: (cat.platos || []).map(p =>
              Number(p.id_plato) === Number(payload.id_plato)
                ? { ...p, disponible: payload.disponible }
                : p
            )
          }))
        );

        if (payload.disponible === false) {
          setCarrito(prevCarrito => {
            const enCarrito = prevCarrito.find(c => Number(c.id_plato) === Number(payload.id_plato));
            if (enCarrito) {
              showToast(
                'warning',
                '⚠️ Plato agotado en tu carrito',
                `"${enCarrito.nombre}" se acaba de agotar por hoy. Reemplázalo antes de enviar tu pedido.`
              );
            }
            return prevCarrito;
          });
        }
      }
      api.obtenerCarta().then(r => { if (r.ok) setCarta(r.data); }).catch(() => {});
    });

    socket.on('pago_procesado', () => {
      refrescarCuentaConNotificacion();
    });

    // Evento activado cuando el pedido en prepago es aprobado y enviado a cocina
    socket.on('pedido_pagado_confirmado', (data) => {
      setTicketConfirmadoCocina({
        numero_ticket: data.numero_ticket,
        mensaje: '¡Pago recibido! Tu pedido ya entró a cocina'
      });
      setTicketCajaGenerado(prev => prev ? ({ ...prev, estado: 'PAGADO' }) : null);
      setMostrarModalPrepago(false);
      setMostrarModalCheckoutSimulado(false);
      setPedidoEnPrepago(null);
      setCarrito([]);
      setMostrarModalPedido(true); // Abrir directamente el seguimiento del pedido en vivo
      showToast('success', '¡Pedido confirmado!', `Ticket ${data.numero_ticket} ya entró a cocina 🐟`);
      refrescarCuentaConNotificacion();
    });

    socket.on('pago_confirmado', (data) => {
      setComprobantePago({
        id_pago: data.id_pago,
        referencia: data.referencia_pasarela
      });
      setTicketCajaGenerado(prev => prev ? ({ ...prev, estado: 'PAGADO' }) : null);
      refrescarCuentaConNotificacion();
      setTimeout(() => {
        setMostrarModalResena(true);
      }, 1000);
    });

    socket.on('llamado_mozo_atendido', (data) => {
      showToast(
        'success',
        '✅ ¡Listo! Tu solicitud fue atendida',
        data?.motivo ? `Completado: ${data.motivo}` : 'El mozo ya llevó lo solicitado a tu mesa'
      );
    });

    // Respaldo ligero cada 5 segundos por si se corta el socket o hay latencia de red
    const intervaloPolling = setInterval(() => {
      refrescarCuentaConNotificacion(true);
    }, 5000);

    return () => {
      clearInterval(intervaloPolling);
      socket.off('estado_plato_actualizado');
      socket.off('pedido_actualizado');
      socket.off('carta_actualizada');
      socket.off('pago_procesado');
      socket.off('pedido_pagado_confirmado');
      socket.off('pago_confirmado');
      socket.off('llamado_mozo_atendido');
    };
  }, [sesion?.id_sesion]);

  const abrirModalPlato = (plato) => {
    setPlatoModal(plato);
    setCantidadItem(1);
    setObsItem('');

    // Preseleccionar opciones obligatorias por defecto (ej. Sin Ají, Pesca del Día)
    const defaults = [];
    (plato.grupos_opciones || []).forEach(grupo => {
      const ops = grupo.opciones || grupo.opciones_personalizacion || [];
      if (grupo.es_obligatorio && ops.length > 0) {
        defaults.push(ops[0].id_opcion);
      }
    });
    setOpcionesElegidas(defaults);
  };

  const alternarOpcion = (grupo, id_opcion) => {
    const ops = grupo.opciones || grupo.opciones_personalizacion || [];
    if (grupo.seleccion_multiple) {
      if (opcionesElegidas.includes(id_opcion)) {
        setOpcionesElegidas(opcionesElegidas.filter(id => id !== id_opcion));
      } else {
        setOpcionesElegidas([...opcionesElegidas, id_opcion]);
      }
    } else {
      // Reemplazar opción de este grupo
      const idsGrupo = ops.map(o => o.id_opcion);
      const restantes = opcionesElegidas.filter(id => !idsGrupo.includes(id));
      setOpcionesElegidas([...restantes, id_opcion]);
    }
  };

  const agregarAlCarrito = () => {
    if (!platoModal) return;

    // Calcular precio con extras
    let extrasTotal = 0;
    const nombresOpciones = [];
    (platoModal.grupos_opciones || []).forEach(g => {
      const ops = g.opciones || g.opciones_personalizacion || [];
      ops.forEach(o => {
        if (opcionesElegidas.includes(o.id_opcion)) {
          extrasTotal += Number(o.precio_adicional || 0);
          nombresOpciones.push(o.nombre);
        }
      });
    });

    const subtotal = (Number(platoModal.precio_base) + extrasTotal) * cantidadItem;

    const itemCarrito = {
      id_temporal: Date.now() + Math.random(),
      id_plato: platoModal.id_plato,
      nombre_plato: platoModal.nombre,
      precio_base: Number(platoModal.precio_base),
      cantidad: cantidadItem,
      opciones_ids: opcionesElegidas,
      opciones_nombres: nombresOpciones,
      observaciones_item: obsItem,
      subtotal
    };

    setCarrito([...carrito, itemCarrito]);
    setPlatoModal(null);
  };

  const copiarCodigo = (codigo) => {
    if (!codigo) return;
    navigator.clipboard?.writeText(codigo);
    setCodigoCopiado(true);
    showToast('success', 'Código copiado', codigo);
    setTimeout(() => setCodigoCopiado(false), 2500);
  };

  const iniciarPrepagoPedido = () => {
    setPestanaModalCheckout('digital');
    setMostrarModalCheckoutSimulado(true);
  };

  const confirmarPagoDigitalSimulado = async () => {
    if (!sesion) return;

    try {
      setProcesandoPagoSimulado(true);
      let idPedidoActivo = null;
      let numTicket = null;

      if (carrito.length > 0) {
        const itemsPayload = carrito.map(c => ({
          id_plato: c.id_plato,
          cantidad: c.cantidad,
          observaciones_item: c.observaciones_item,
          opciones_ids: c.opciones_ids
        }));

        const resPedido = await api.crearPedido({
          id_sesion: sesion.id_sesion,
          notas_generales: `Pedido Digital Simulado (${metodoPagoDigital})`,
          items: itemsPayload,
          qr_token: qrToken,
          metodo_preferido: metodoPagoDigital
        });

        if (!resPedido.ok || !resPedido.data?.id_pedido) {
          showToast('error', 'Error al crear pedido', resPedido?.error || 'No se pudo crear el pedido');
          return;
        }
        idPedidoActivo = resPedido.data.id_pedido;
        numTicket = resPedido.data.codigo_ticket || resPedido.data.numero_ticket;
      } else if (cuenta?.pedidos?.length > 0) {
        const pedPend = cuenta.pedidos.find(p => p.estado === 'PENDIENTE_PAGO');
        if (pedPend) {
          idPedidoActivo = pedPend.id_pedido;
          numTicket = pedPend.numero_ticket;
        }
      }

      if (idPedidoActivo) {
        const resDemo = await api.demoCheckout({
          id_pedido: idPedidoActivo,
          metodo_pago: metodoPagoDigital
        });

        if (resDemo.ok) {
          setMostrarModalCheckoutSimulado(false);
          setCarrito([]);
          setPestana('cuenta');
          setTicketConfirmadoCocina({
            numero_ticket: numTicket,
            mensaje: '¡Pago Digital Aprobado! Tu pedido ya entró a cocina 🐟'
          });
          showToast('success', '¡Pago Aprobado!', `Ticket ${numTicket} enviado a cocina`);
          const cRes = await api.obtenerCuenta(sesion.id_sesion);
          if (cRes.ok) setCuenta(cRes.data);
          setTimeout(async () => {
            const cRes2 = await api.obtenerCuenta(sesion.id_sesion);
            if (cRes2.ok) setCuenta(cRes2.data);
          }, 400);
        } else {
          showToast('error', 'Error en simulación', resDemo.error || 'No se pudo aprobar el pago');
        }
      } else if (cuenta && cuenta.saldo_pendiente > 0) {
        // Pago directo de cuenta completa
        const resPago = await api.pagarCuenta({
          id_sesion: sesion.id_sesion,
          metodo_pago: metodoPagoDigital,
          monto: cuenta.saldo_pendiente,
          propina: 0,
          referencia_pasarela: `DIGITAL_SIMULADO_${Date.now()}`
        });
        if (resPago.ok) {
          setMostrarModalCheckoutSimulado(false);
          setPestana('cuenta');
          showToast('success', '¡Cuenta Pagada!', 'Pago confirmado');
          const cRes = await api.obtenerCuenta(sesion.id_sesion);
          if (cRes.ok) setCuenta(cRes.data);
          setTimeout(async () => {
            const cRes2 = await api.obtenerCuenta(sesion.id_sesion);
            if (cRes2.ok) setCuenta(cRes2.data);
          }, 400);
        } else {
          showToast('error', 'Error al procesar pago', resPago.error || 'No se pudo registrar el pago');
        }
      } else {
        showToast('info', 'Nada pendiente', 'No hay platos en el carrito ni saldo pendiente.');
      }
    } catch (e) {
      showToast('error', 'Error', e.message || 'Error en el checkout simulado');
    } finally {
      setProcesandoPagoSimulado(false);
    }
  };

  const generarTicketCajaPresencial = async () => {
    if (!sesion) return;

    try {
      setProcesandoPagoSimulado(true);
      if (carrito.length > 0) {
        const itemsPayload = carrito.map(c => ({
          id_plato: c.id_plato,
          cantidad: c.cantidad,
          observaciones_item: c.observaciones_item,
          opciones_ids: c.opciones_ids
        }));

        const resPedido = await api.crearPedido({
          id_sesion: sesion.id_sesion,
          notas_generales: `Pago en Caja Presencial (${metodoPagoCaja})`,
          items: itemsPayload,
          qr_token: qrToken,
          metodo_preferido: `CAJA_${metodoPagoCaja}`
        });

        if (!resPedido.ok || !resPedido.data?.id_pedido) {
          showToast('error', 'Error al generar ticket', resPedido?.error || 'No se pudo crear el pedido');
          return;
        }

        const ticketInfo = {
          id_pedido: resPedido.data.id_pedido,
          codigo_ticket: resPedido.data.codigo_ticket || resPedido.data.numero_ticket,
          numero_ticket: resPedido.data.numero_ticket,
          monto_total: resPedido.data.monto_total || totalCarrito,
          items: carrito.map(c => ({
            nombre: c.nombre_plato,
            cantidad: c.cantidad,
            subtotal: c.subtotal,
            opciones: c.opciones_nombres?.join(', ')
          })),
          metodo_caja: metodoPagoCaja,
          estado: 'PENDIENTE_PAGO',
          fecha: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        setTicketCajaGenerado(ticketInfo);
        setMostrarModalCheckoutSimulado(false);
        setMostrarModalTicketCaja(true);
        setCarrito([]);
        showToast('success', 'Ticket Generado', `Dicta el código ${ticketInfo.codigo_ticket} en caja`);
        const cRes = await api.obtenerCuenta(sesion.id_sesion);
        if (cRes.ok) setCuenta(cRes.data);
      } else if (cuenta && cuenta.pedidos?.length > 0) {
        const pedPend = cuenta.pedidos.find(p => p.estado === 'PENDIENTE_PAGO') || cuenta.pedidos[0];
        const ticketInfo = {
          id_pedido: pedPend.id_pedido,
          codigo_ticket: pedPend.numero_ticket,
          numero_ticket: pedPend.numero_ticket,
          monto_total: cuenta.saldo_pendiente,
          items: (pedPend.detalle_pedidos || []).map(d => ({
            nombre: d.platos?.nombre || 'Plato',
            cantidad: d.cantidad,
            subtotal: 0
          })),
          metodo_caja: metodoPagoCaja,
          estado: pedPend.estado,
          fecha: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setTicketCajaGenerado(ticketInfo);
        setMostrarModalCheckoutSimulado(false);
        setMostrarModalTicketCaja(true);
      }
    } catch (e) {
      showToast('error', 'Error al generar ticket', e.message);
    } finally {
      setProcesandoPagoSimulado(false);
    }
  };

  const simularPagoPrepagoExitoso = async () => {
    if (!pedidoEnPrepago?.id_pedido) return;
    try {
      setSimulandoPago(true);
      const res = await api.simularAprobacionPedido(pedidoEnPrepago.id_pedido);
      if (res.ok) {
        setTicketConfirmadoCocina({
          numero_ticket: pedidoEnPrepago.numero_ticket,
          mensaje: '¡Pago recibido! Tu pedido ya entró a cocina'
        });
        setMostrarModalPrepago(false);
        setPedidoEnPrepago(null);
        setCarrito([]);
        setPestana('cuenta');
        showToast('success', '¡Pago aprobado!', 'Tu pedido fue enviado a cocina 🐟');
        const cRes = await api.obtenerCuenta(sesion.id_sesion);
        if (cRes.ok) setCuenta(cRes.data);
      } else {
        showToast('error', 'Error en simulación', res.error || 'No se pudo aprobar el pedido');
      }
    } catch (e) {
      showToast('error', 'Error', e.message || 'Error simulando el pago');
    } finally {
      setSimulandoPago(false);
    }
  };

  const enviarPreguntaIa = async (e, textoDirecto = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const textoUsuario = (textoDirecto || inputIa || '').trim();
    if (!textoUsuario || consultandoIa) return;

    setInputIa('');
    const nuevosMensajes = [...chatMensajes, { remitente: 'usuario', texto: textoUsuario }];
    setChatMensajes(nuevosMensajes);
    setConsultandoIa(true);

    try {
      const contexto = {
        historial_chat: nuevosMensajes.slice(-6).map(m => ({
          rol: m.remitente === 'ia' ? 'model' : 'user',
          texto: m.texto
        })),
        carrito_actual: carrito.map(c => ({
          id_plato: c.id_plato,
          nombre_plato: c.nombre_plato,
          cantidad: c.cantidad,
          subtotal: c.subtotal
        })),
        id_sesion: sesion?.id_sesion || null
      };

      const res = await api.consultarIA(textoUsuario, contexto);
      if (res.ok && res.data) {
        const itemsRecibidos = Array.isArray(res.data.items_sugeridos)
          ? res.data.items_sugeridos
          : (Array.isArray(res.data.items) ? res.data.items : []);

        setChatMensajes(prev => [...prev, {
          remitente: 'ia',
          texto: res.data.mensaje || res.data.mensaje_lucho || res.data.respuesta || '¡Buena elección, sobrino!',
          intencion: res.data.intencion || 'RECOMENDACION_COMBO',
          motivo_mozo: res.data.motivo_mozo || '',
          accion: res.data.accion || 'SUGERIR_COMBO',
          items_sugeridos: itemsRecibidos,
          total_estimado: res.data.total_estimado || null,
          preguntas_rapidas: res.data.preguntas_rapidas || []
        }]);

        if (res.data.intencion === 'LLAMAR_MOZO') {
          showToast(
            'success',
            '🔔 Aviso enviado al mozo',
            res.data.motivo_mozo || 'El mozo va en camino a tu mesa'
          );
        }
      }
    } catch (err) {
      setChatMensajes(prev => [
        ...prev,
        {
          remitente: 'ia',
          texto: '¡Aguanta sobrino! Se me cruzaron las comandas en la barra, intenta de nuevo en un segundo 🐟',
          items_sugeridos: [],
          preguntas_rapidas: [
            'Combo para 2 con S/ 70',
            'Algo fresco y sin picante',
            'Platos calientes / sopas'
          ]
        }
      ]);
    } finally {
      setConsultandoIa(false);
    }
  };

  // 1. Iniciar pago con Mercado Pago (Orders API)
  const iniciarPagoMercadoPago = async () => {
    if (!sesion || !cuenta) return;
    setProcesandoPago(true);

    try {
      const montoAPagar = modoPago === 'dividir'
        ? parseFloat((cuenta.saldo_pendiente / personasDivision).toFixed(2))
        : cuenta.saldo_pendiente;

      const res = await api.crearOrdenMercadoPago({
        id_sesion: sesion.id_sesion,
        qr_token: qrToken,
        metodo_preferido: metodoPago === 'POS_FISICO' ? 'POS_FISICO' : metodoPago,
        monto: montoAPagar,
        propina: Number(propina) || 0
      });

      if (res.ok) {
        if (!res.modo_demo && res.checkout_url) {
          // Redirigir al Checkout Pro / Orders de Mercado Pago
          window.location.href = res.checkout_url;
        } else {
          // Modo Demo activo
          setOrdenCreadaMP(res);
        }
      } else {
        showToast('error', 'Error de pago', res.error || 'Error creando orden de pago');
      }
    } catch (e) {
      showToast('error', 'Sin conexión', 'No se pudo conectar con la pasarela de pago.');
    } finally {
      setProcesandoPago(false);
    }
  };

  // 2. Simular pago aprobado en Modo Demo
  const simularPagoAprobadoDemo = async () => {
    if (!ordenCreadaMP?.id_pago) return;
    setProcesandoPago(true);

    try {
      const res = await api.confirmarRetornoMercadoPago({
        id_pago: ordenCreadaMP.id_pago,
        order_id: `ORD-DEMO-${Date.now()}`,
        status: 'approved'
      });

      if (res.ok) {
        setComprobantePago({
          id_pago: res.id_pago,
          referencia: res.referencia_pasarela
        });
        setMostrarModalPago(false);
        setOrdenCreadaMP(null);
        setPropina(0);
        const cRes = await api.obtenerCuenta(sesion.id_sesion);
        if (cRes.ok) setCuenta(cRes.data);
        setTimeout(() => {
          setMostrarModalResena(true);
        }, 1000);
      } else {
        showToast('error', 'Error confirmando pago', res.error || 'No se pudo confirmar el pago');
      }
    } catch (e) {
      showToast('error', 'Error simulando aprobación', e.message || 'Intenta de nuevo');
    } finally {
      setProcesandoPago(false);
    }
  };

  const ejecutarPago = async () => {
    if (!sesion || !cuenta) return;
    // Si elige método online (Yape, Plin o Tarjeta), usar flujo Mercado Pago
    if (['YAPE', 'PLIN', 'TARJETA_ONLINE'].includes(metodoPago)) {
      return iniciarPagoMercadoPago();
    }

    // Si es POS Mozo o pago tradicional
    const montoAPagar = modoPago === 'dividir'
      ? parseFloat(((cuenta.saldo_pendiente / personasDivision)).toFixed(2))
      : cuenta.saldo_pendiente;

    setProcesandoPago(true);
    try {
      const res = await api.pagar({
        id_sesion: sesion.id_sesion,
        metodo_pago: metodoPago,
        monto: montoAPagar,
        propina: Number(propina) || 0,
        referencia_pasarela: referenciaPasarela.trim() || undefined
      });

      if (res.ok) {
        setMostrarModalPago(false);
        setPropina(0);
        setReferenciaPasarela('');
        const cRes = await api.obtenerCuenta(sesion.id_sesion);
        if (cRes.ok) setCuenta(cRes.data);
        setMostrarModalResena(true);
      }
    } catch (e) {
      showToast('error', 'Error de pago', e.message || 'No se pudo procesar el pago');
    } finally {
      setProcesandoPago(false);
    }
  };

  const enviarCalificacion = async () => {
    if (!sesion) return;
    try {
      const res = await api.enviarResena({
        id_sesion: sesion.id_sesion,
        calificacion,
        comentario: comentarioResena
      });

      if (res.ok) {
        setResultadoResena(res);
        if (res.redirigirGoogle && res.url) {
          setTimeout(() => {
            window.open(res.url, '_blank');
          }, 1500);
        }
      }
    } catch (e) {
      showToast('error', 'Error al registrar reseña', e.message || 'Intenta de nuevo');
    }
  };

  const llamarMozo = async (motivo) => {
    const motivoFinal = (motivo || '').trim() || '🙋 Consulta al mozo';
    if (enviandoMozo) return;
    setEnviandoMozo(true);

    try {
      // Registrar en la tabla llamados_mozo (Supabase/Backend) -> emite alerta_mozo_recibida a /mozo y /admin
      const res = await api.mozoRegistrarLlamado({
        id_mesa: sesion?.id_mesa || null,
        id_sesion: sesion?.id_sesion || null,
        motivo: motivoFinal
      });

      if (!res?.ok) {
        // Respaldo vía socket directo si fallara el endpoint
        socket.emit('llamar_mozo', {
          tipo: 'LLAMAR_MOZO',
          numero_mesa: sesion?.numero_mesa,
          id_sesion: sesion?.id_sesion,
          motivo: motivoFinal,
          mensaje: `Mesa ${sesion?.numero_mesa}: ${motivoFinal}`
        });
      }

      setMotivoPersonalizado('');
      setMostrarOpcionesMozo(false);
      showToast('success', '🔔 Llamado enviado, el mozo va en camino', motivoFinal);
    } catch (e) {
      socket.emit('llamar_mozo', {
        tipo: 'LLAMAR_MOZO',
        numero_mesa: sesion?.numero_mesa,
        id_sesion: sesion?.id_sesion,
        motivo: motivoFinal,
        mensaje: `Mesa ${sesion?.numero_mesa}: ${motivoFinal}`
      });
      setMotivoPersonalizado('');
      setMostrarOpcionesMozo(false);
      showToast('success', '🔔 Llamado enviado, el mozo va en camino', motivoFinal);
    } finally {
      setEnviandoMozo(false);
    }
  };

  if (cargando) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center bg-slate-50">
        <div className="w-14 h-14 border-4 border-ocean-600 border-t-transparent rounded-full animate-spin mb-4 shadow-sm"></div>
        <h2 className="text-base font-bold text-slate-800 mb-1">Conectando con tu mesa...</h2>
        <p className="text-xs text-slate-500 max-w-xs leading-relaxed mb-4">
          Abriendo sesión y cargando carta fresca del día.
        </p>

        {segundosCargando >= 4 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 max-w-xs text-left animate-in fade-in shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 mb-1">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
              <span>Despertando servidor en la nube ({segundosCargando}s)</span>
            </div>
            <p className="text-[11px] text-amber-700 leading-relaxed">
              En el plan gratuito de Render, el servidor se apaga tras 15 minutos sin uso.
              El primer encendido toma entre <strong>40 a 60 segundos</strong>. Luego de eso, la carta cargará de inmediato.
            </p>
          </div>
        )}
      </div>
    );
  }

  if (errorSesion) {
    // Pantalla especial para error GPS (dentro del local)
    if (errorCodigo === 'GPS_REQUERIDO' || errorCodigo === 'FUERA_DE_RANGO') {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center bg-gradient-to-b from-ocean-900 to-ocean-800">
          <div className="bg-white p-7 rounded-3xl shadow-2xl border border-ocean-100 max-w-sm w-full">
            <div className="w-16 h-16 bg-ocean-100 text-ocean-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <MapPin className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-black text-ocean-900 mb-2">Acceso exclusivo en local</h2>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              Para ordenar en mesa debes estar dentro de <span className="font-bold text-ocean-700">SIN ESPINAS</span>.
              Acércate al restaurante y vuelve a escanear el QR.
            </p>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-5 text-left">
              <p className="text-xs text-amber-700 font-medium break-words">{errorSesion}</p>
            </div>
            <button
              onClick={cargarSesionMesa}
              className="w-full bg-ocean-600 hover:bg-ocean-700 text-white font-bold py-3 px-4 rounded-xl text-sm transition flex items-center justify-center gap-2 shadow-md"
            >
              <RotateCcw className="w-4 h-4" />
              Reintentar ubicación
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6 text-center bg-slate-50">
        <div className="bg-white p-6 rounded-2xl shadow-xl border border-red-100 max-w-sm w-full">
          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-800 mb-2">No pudimos conectar con la mesa</h2>
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-5 text-left">
            <p className="text-xs text-red-700 font-medium break-words">{errorSesion}</p>
          </div>
          <button
            onClick={cargarSesionMesa}
            className="w-full bg-ocean-600 hover:bg-ocean-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-md"
          >
            <RotateCcw className="w-4 h-4" />
            Reintentar Conexión
          </button>
        </div>
      </div>
    );
  }

  const categoriaActual = carta.find(c => c.id_categoria === catSeleccionada);
  const totalCarrito = carrito.reduce((sum, item) => sum + item.subtotal, 0);

  // Totales e ítems para el badge dinámico del botón "Mi Cuenta" en el header
  const cantItemsHeader =
    carrito.length > 0
      ? carrito.reduce((sum, item) => sum + (item.cantidad || 1), 0)
      : cuenta?.pedidos?.reduce((sum, p) => sum + (p.detalle_pedidos?.length || 0), 0) || 0;

  const totalHeaderFormateado =
    carrito.length > 0
      ? totalCarrito.toFixed(2)
      : (cuenta && cuenta.saldo_pendiente > 0
          ? cuenta.saldo_pendiente
          : cuenta?.total_consumido || 0
        ).toFixed(2);

  // Todos los ítems ordenados de los pedidos activos de la sesión
  const todosLosItemsPedido = (cuenta?.pedidos || []).flatMap(ped =>
    (ped.detalle_pedidos || []).map(det => ({
      ...det,
      id_pedido: ped.id_pedido,
      numero_ticket: ped.numero_ticket,
      creado_en_pedido: ped.creado_en,
      estado_pedido: ped.estado
    }))
  );

  // Último pedido registrado en cocina/caja
  const ultimoPedidoRegistrado = cuenta?.pedidos?.length > 0
    ? cuenta.pedidos[cuenta.pedidos.length - 1]
    : null;

  // Cálculo de etapa general de la comanda (1: Recibido, 2: En Cocina, 3: ¡Listo!, 4: Entregado)
  const calcularEstadoGeneralPedido = () => {
    if (todosLosItemsPedido.length === 0) {
      return {
        etapa: 0,
        label: 'Ver Pedido',
        badgeTexto: 'Sin Pedidos',
        porcentajeProgreso: 0,
        titulo: 'Aún no tienes pedidos enviados a cocina',
        badgeColor: 'bg-slate-100 text-slate-500 border border-slate-200'
      };
    }

    const todosEntregados = todosLosItemsPedido.every(it => it.estado_estacion === 'ENTREGADO');
    if (todosEntregados) {
      return {
        etapa: 4,
        label: 'Entregado',
        badgeTexto: 'Entregado',
        porcentajeProgreso: 100,
        titulo: '¡Provecho! Todos tus platos han sido entregados en mesa 🐟',
        badgeColor: 'bg-[#0B192C] text-white border border-[#0B192C]'
      };
    }

    const algunoListo = todosLosItemsPedido.some(it => it.estado_estacion === 'LISTO');
    if (algunoListo) {
      return {
        etapa: 3,
        label: '¡Listo!',
        badgeTexto: '¡Listo!',
        porcentajeProgreso: 85,
        titulo: '¡Tus platos están listos en barra! El mozo los está llevando 🍽️',
        badgeColor: 'bg-[#84CC16] text-[#0B192C] font-black border border-[#84CC16]'
      };
    }

    const algunoEnCocina = todosLosItemsPedido.some(it => it.estado_estacion === 'PREPARANDO');
    if (algunoEnCocina) {
      return {
        etapa: 2,
        label: 'Preparando',
        badgeTexto: 'Cocinando',
        porcentajeProgreso: 55,
        titulo: '🔥 Tus platos están en plena preparación con pesca fresca del día',
        badgeColor: 'bg-[#0E6B7E] text-white border border-[#0E6B7E]'
      };
    }

    return {
      etapa: 1,
      label: 'Recibido',
      badgeTexto: 'Recibido',
      porcentajeProgreso: 25,
      titulo: '⏳ Comanda recibida. Cocina está organizando tu pedido',
      badgeColor: 'bg-amber-500 text-white border border-amber-400'
    };
  };

  const estadoGeneralPedido = calcularEstadoGeneralPedido();

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#F6F8F7] pb-8 shadow-lg border-x border-slate-100 flex flex-col justify-between">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* ================= HEADER SUPERIOR TODO-EN-UNO CON CENEFA AJEDREZADA ================= */}
      <header className="sticky top-0 z-30 bg-[#F6F8F7]">
        <div className="px-3 pt-3 pb-2.5 flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Lado Izquierdo: Logo, Nombre de Mesa, Badge Tiempo y Estado En Línea */}
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/logo.jpg"
              alt="Sin Espinas"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-[#0E6B7E]/20 shadow-xs flex-shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[9px] sm:text-[10px] font-black text-slate-500 tracking-wider block leading-none uppercase">
                SIN ESPINAS
              </span>
              <div className="flex items-center gap-1 mt-0.5">
                <h1 className="text-sm sm:text-base font-black text-slate-800 leading-tight">
                  Mesa {sesion?.numero_mesa || 'M-??'}
                </h1>
                {tiempoRestante !== null && (
                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1 py-0.5 rounded-full bg-[#D1F2F2] text-[#0E6B7E] border border-[#0E6B7E]/20 flex-shrink-0">
                    <Clock className="w-2.5 h-2.5" />
                    {formatTiempo(tiempoRestante)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 text-[10px] sm:text-[11px] text-emerald-600 font-semibold leading-none mt-0.5">
                <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                <span>En línea</span>
              </div>
            </div>
          </div>

          {/* Lado Derecho: 4 Disparadores (Ver Pedido, Mozo, Mi Cuenta, Salir) */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            {/* 1. Botón Ver Pedido en Vivo */}
            <button
              onClick={() => setVistaVerPedidoVivo(true)}
              className="flex flex-col items-center group cursor-pointer focus:outline-none"
              title="Ver estado de mi pedido en vivo"
            >
              {todosLosItemsPedido.length > 0 ? (
                <div className="bg-[#0E6B7E] text-white px-2 py-1.5 rounded-2xl flex items-center gap-1 shadow-xs group-hover:bg-[#0c5665] transition active:scale-95 border border-[#84CC16]/60">
                  <ChefHat className="w-3.5 h-3.5 text-[#84CC16] flex-shrink-0" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16] animate-pulse flex-shrink-0"></span>
                  <span className="text-[10px] sm:text-[11px] font-black text-white whitespace-nowrap leading-none">
                    {estadoGeneralPedido.label}
                  </span>
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#0E6B7E]/10 hover:bg-[#0E6B7E]/20 text-[#0E6B7E] flex items-center justify-center border border-[#0E6B7E]/20 shadow-xs transition active:scale-95">
                  <ChefHat className="w-4 h-4 text-[#0E6B7E]" />
                </div>
              )}
              <span className="text-[9px] sm:text-[10px] font-bold text-[#0E6B7E] mt-0.5 leading-none">Mi Pedido</span>
            </button>

            {/* 2. Botón Mi Cuenta / Pagar */}
            <button
              onClick={() => {
                if (carrito.length > 0) {
                  setPestanaModalCheckout('digital');
                  setMostrarModalCheckoutSimulado(true);
                } else {
                  setPestana(prev => (prev === 'cuenta' ? 'carta' : 'cuenta'));
                }
              }}
              className="flex flex-col items-center group cursor-pointer focus:outline-none"
              title="Ver mi cuenta o pagar"
            >
              <div className="bg-[#0B192C] text-white px-2 py-1.5 rounded-2xl flex items-center gap-1 shadow-xs group-hover:bg-slate-800 transition active:scale-95">
                <Receipt className="w-3.5 h-3.5 text-white flex-shrink-0" />
                <span className="bg-[#0E6B7E] text-white text-[9px] font-black px-1.5 py-0.5 rounded-full min-w-3.5 text-center leading-none">
                  {cantItemsHeader}
                </span>
                <span className="text-[11px] sm:text-xs font-black text-white whitespace-nowrap">
                  S/ {totalHeaderFormateado}
                </span>
              </div>
              <span className="text-[9px] sm:text-[10px] font-medium text-slate-600 mt-0.5 leading-none">Mi Cuenta</span>
            </button>

            {/* 4. Botón Salir */}
            <button
              onClick={() => {
                sessionStorage.removeItem('cevicheria_cliente_qr');
                navigate('/');
              }}
              className="flex flex-col items-center group cursor-pointer focus:outline-none pl-0.5"
              title="Salir de la mesa"
            >
              <div className="w-8 h-8 flex items-center justify-center text-slate-400 group-hover:text-slate-700 transition active:scale-95">
                <LogOut className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <span className="text-[9px] sm:text-[10px] font-medium text-slate-500 mt-0.5 leading-none">Salir</span>
            </button>
          </div>
        </div>

        {/* Borde Cenefa Ajedrezada Marina (2 filas de cuadros intercalados #0E6B7E y blanco) */}
        <div
          className="h-3 w-full"
          style={{
            background: 'repeating-conic-gradient(#0E6B7E 0% 25%, #ffffff 0% 50%) 50% / 12px 12px'
          }}
        />
      </header>

      {/* CUERPO PRINCIPAL */}
      <main className="flex-1 px-3.5 pt-3 pb-4">
        {/* ==================== PESTAÑA 1: CARTA ==================== */}
        {pestana === 'carta' && (
          <div>
            {/* Categorías deslizables sin scrollbar */}
            <div className="flex gap-2 overflow-x-auto pb-2 mb-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {carta.map(cat => (
                <button
                  key={cat.id_categoria}
                  onClick={() => setCatSeleccionada(cat.id_categoria)}
                  className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    catSeleccionada === cat.id_categoria
                      ? 'bg-[#0B192C] text-white shadow-xs'
                      : 'bg-[#E2F1F3] text-slate-700 hover:bg-[#D1E9EC]'
                  }`}
                >
                  {cat.nombre}
                </button>
              ))}
            </div>

            {/* Banner Retro Clicable de Don Lucho IA */}
            <div
              onClick={() => setPestana('ia')}
              className="bg-[#0E6B7E] rounded-3xl overflow-hidden cursor-pointer shadow-sm hover:shadow-md transition transform active:scale-[0.99] mb-4 relative"
            >
              {/* Cenefa superior del banner */}
              <div
                className="h-2.5 w-full"
                style={{
                  background: 'repeating-conic-gradient(#ffffff 0% 25%, #0E6B7E 0% 50%) 50% / 10px 10px'
                }}
              />

              {/* Contenido del banner */}
              <div className="px-4 py-3.5 relative overflow-hidden flex items-center justify-between">
                {/* Textura sutil de tablones náuticos */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-10"
                  style={{
                    backgroundImage: 'repeating-linear-gradient(90deg, #ffffff, #ffffff 1px, transparent 1px, transparent 24px)'
                  }}
                />

                {/* Figuras marinas decorativas SVG */}
                <svg viewBox="0 0 24 24" className="w-8 h-8 text-white/20 stroke-current fill-none absolute top-2 left-2 pointer-events-none">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.2" d="M12 2l2.4 6.9 7.1.3-5.5 4.5 1.9 6.9-5.9-3.9-5.9 3.9 1.9-6.9-5.5-4.5 7.1-.3z" />
                </svg>
                <svg viewBox="0 0 24 24" className="w-7 h-7 text-white/20 stroke-current fill-none absolute bottom-1 left-2 pointer-events-none">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.2" d="M12 21c-4.97 0-9-4.03-9-9 0-4.97 4.03-9 9-9s9 4.03 9 9c0 4.97-4.03 9-9 9zm0-18v18m-4.5-16.5c1.5 5 1.5 10 0 15m9-15c-1.5 5-1.5 10 0 15" />
                </svg>
                <svg viewBox="0 0 24 24" className="w-7 h-7 text-white/20 stroke-current fill-none absolute bottom-1 right-20 pointer-events-none">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.2" d="M4 14c0 4.418 3.582 8 8 8s8-3.582 8-8c0-3.5-2.5-6-5-7 0 2-1 3-3 3s-3-1-3-3c-2.5 1-5 3.5-5 7z" />
                </svg>

                {/* Texto Don Lucho */}
                <div className="relative z-10 pl-6 sm:pl-7">
                  <h2
                    className="text-2xl sm:text-3xl font-black italic tracking-wider text-white uppercase font-serif"
                    style={{
                      WebkitTextStroke: '1px #06404C',
                      textShadow: '0 2px 4px rgba(0,0,0,0.3)'
                    }}
                  >
                    DON LUCHO IA
                  </h2>
                  <p className="text-xs text-cyan-100 font-medium mt-0.5">
                    Arma tu combo según tu presupuesto
                  </p>
                </div>

                {/* Insignia Starburst "AL TOQUE" */}
                <div className="relative z-10 flex items-center justify-center w-16 h-16 flex-shrink-0 animate-pulse drop-shadow-md">
                  <svg viewBox="0 0 100 100" className="w-full h-full fill-white">
                    <polygon points="50,0 61,12 77,8 82,24 98,28 94,44 100,60 88,71 88,88 71,88 60,100 44,94 28,98 24,82 8,77 12,61 0,50 12,39 8,23 24,18 28,2 44,6" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#0E6B7E] font-black leading-none text-center select-none pt-0.5">
                    <span className="text-[10px] tracking-tight font-black italic">AL</span>
                    <span className="text-[11px] tracking-tight font-black">TOQUE</span>
                  </div>
                </div>
              </div>

              {/* Cenefa inferior del banner */}
              <div
                className="h-2.5 w-full"
                style={{
                  background: 'repeating-conic-gradient(#ffffff 0% 25%, #0E6B7E 0% 50%) 50% / 10px 10px'
                }}
              />
            </div>

            {/* Título Retro de Categoría con Contorno Oscuro */}
            <h3
              className="text-xl font-black uppercase tracking-wider mb-3 select-none"
              style={{
                WebkitTextStroke: '1.6px #0B192C',
                color: '#F6F8F7',
                textShadow: '1px 1px 0px #0B192C'
              }}
            >
              {categoriaActual?.nombre || 'PLATOS'}
            </h3>

            {/* Listado de Platos */}
            <div className="space-y-3.5">
              {categoriaActual?.platos?.map(plato => {
                const agotado = plato.disponible === false;
                return (
                <div
                  key={plato.id_plato}
                  onClick={() => !agotado && abrirModalPlato(plato)}
                  className={`flex gap-3.5 bg-white border rounded-3xl p-3.5 transition shadow-xs ${
                    agotado
                      ? 'border-rose-200 bg-rose-50/30 opacity-85 cursor-not-allowed'
                      : 'hover:border-[#0E6B7E]/50 border-slate-200/90 cursor-pointer'
                  }`}
                >
                  <div className="relative w-24 h-24 flex-shrink-0">
                    <img
                      src={plato.imagen_url || 'https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3?w=300'}
                      alt={plato.nombre}
                      className={`w-24 h-24 rounded-2xl object-cover shadow-xs ${
                        agotado ? 'opacity-40 grayscale' : ''
                      }`}
                    />
                    {agotado && (
                      <div className="absolute inset-0 flex items-center justify-center p-1">
                        <span className="bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider px-1.5 py-1 rounded-lg border-2 border-[#0B192C] -rotate-6 shadow-md text-center leading-tight">
                          AGOTADO POR HOY
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <h4 className={`font-bold text-sm leading-snug truncate ${
                            agotado ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}>
                            {plato.nombre}
                          </h4>
                          {plato.modelo_3d_url && !agotado && (
                            <span className="bg-[#E2F1F3] text-[#0E6B7E] text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#0E6B7E]/20">
                              📦 3D
                            </span>
                          )}
                        </div>
                        {agotado ? (
                          <span className="inline-flex items-center bg-rose-100 text-rose-700 text-[10px] font-black px-2 py-0.5 rounded-md flex-shrink-0">
                            Agotado
                          </span>
                        ) : plato.es_recomendado_ia && (
                          <span className="inline-flex items-center gap-0.5 bg-[#FDF3D8] text-[#B48218] text-[10px] font-bold px-2 py-0.5 rounded-md flex-shrink-0">
                            ★ Top
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                        {plato.descripcion}
                      </p>
                    </div>
                    <div className="flex items-center justify-between mt-2.5 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-black text-base ${agotado ? 'text-slate-400' : 'text-slate-900'}`}>
                          S/ {Number(plato.precio_base).toFixed(2)}
                        </span>
                        {!agotado && (
                          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-[#0E6B7E] flex-shrink-0">
                            <path d="M12 2l2.4 2.8 3.7-.5 1 3.6 3.4 1.6-1 3.6 2.1 3.1-2.8 2.4.5 3.7-3.6 1-1.6 3.4-3.6-1-3.1 2.1-2.4-2.8-3.7.5-1-3.6-3.4-1.6 1-3.6-2.1-3.1 2.8-2.4-.5-3.7 3.6-1 1.6-3.4 3.6 1z" />
                          </svg>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={agotado}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!agotado) abrirModalPlato(plato);
                        }}
                        className={`text-xs font-bold px-3 py-1 rounded-xl transition ${
                          agotado
                            ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                            : 'text-[#0E6B7E] border border-[#0E6B7E] hover:bg-[#0E6B7E] hover:text-white cursor-pointer'
                        }`}
                      >
                        {agotado ? 'Agotado' : '+ Personalizar'}
                      </button>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== PESTAÑA 2: ASISTENTE IA ==================== */}
        {pestana === 'ia' && (
          <div className="flex flex-col h-[calc(100vh-140px)]">
            {/* Botón para volver a la carta */}
            <button
              onClick={() => setPestana('carta')}
              className="mb-2.5 self-start inline-flex items-center gap-1.5 text-xs font-bold text-[#0E6B7E] bg-[#E2F1F3] hover:bg-[#D1E9EC] px-3.5 py-1.5 rounded-full transition cursor-pointer shadow-xs"
            >
              ← Volver a la Carta
            </button>

            {/* Cabecera en Azul Petróleo con Borde Ajedrezado */}
            <div className="bg-[#0E6B7E] rounded-2xl overflow-hidden shadow-sm flex-shrink-0 mb-2.5">
              <div className="p-3 flex items-center justify-between text-xs text-white">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center">
                    <ChefHat className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <span className="font-black text-sm block tracking-wide">Don Lucho</span>
                    <span className="text-cyan-100 text-[10px]">Maestro Cevichero • Barra SIN ESPINAS</span>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-[#84CC16] bg-[#0B192C]/40 px-2.5 py-1 rounded-full border border-[#84CC16]/40 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#84CC16] animate-pulse"></span>
                  En línea • Responde al toque
                </span>
              </div>
              <div className="h-2 w-full borde-ajedrez" />
            </div>

            {/* Chips de Inicio Rápido */}
            <div className="flex gap-2 overflow-x-auto pb-2 mb-2 scrollbar-none flex-shrink-0">
              {CHIPS_INICIO_RAPIDO.map(chip => (
                <button
                  key={chip.texto}
                  disabled={consultandoIa}
                  onClick={() => enviarPreguntaIa(null, chip.texto)}
                  className="whitespace-nowrap bg-[#E2F1F3] text-[#0E6B7E] text-[11px] font-bold px-3 py-1.5 rounded-full border border-[#0E6B7E]/20 hover:bg-[#D1E9EC] transition flex-shrink-0 cursor-pointer disabled:opacity-50 active:scale-95 shadow-2xs"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* Contenedor con scroll de mensajes */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 pb-4 min-h-0">
              {chatMensajes.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.remitente === 'usuario' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.remitente === 'usuario'
                        ? 'bg-[#0B192C] text-white rounded-tr-none shadow-sm'
                        : 'bg-white text-[#0B192C] rounded-tl-none border border-[#0E6B7E]/20 shadow-xs'
                    }`}
                  >
                    {m.texto}
                  </div>

                  {/* Insignia visual cuando Don Lucho detecta intención LLAMAR_MOZO */}
                  {m.remitente === 'ia' && m.intencion === 'LLAMAR_MOZO' && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 bg-[#84CC16] text-[#0B192C] border border-[#0E6B7E] text-[11px] font-black px-3 py-1.5 rounded-xl shadow-xs animate-in fade-in">
                      <span>🔔 Aviso enviado al mozo: {m.motivo_mozo || 'Atención en mesa'}</span>
                    </div>
                  )}

                  {/* Tarjeta de combo sugerido por Don Lucho */}
                  {m.remitente === 'ia' && m.items_sugeridos && m.items_sugeridos.length > 0 && (
                    <div className="mt-2 w-full max-w-[95%] bg-[#0B192C] text-white border border-[#84CC16]/40 rounded-2xl p-3.5 shadow-lg animate-in fade-in slide-in-from-bottom-2">
                      <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-700/80">
                        <div className="flex items-center gap-1.5">
                          <ChefHat className="w-4 h-4 text-[#84CC16]" />
                          <span className="text-xs font-black tracking-wide text-white uppercase">Combo Don Lucho</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#84CC16] bg-[#84CC16]/10 px-2 py-0.5 rounded-full border border-[#84CC16]/30">
                          Recomendado
                        </span>
                      </div>

                      {/* Desglose de platos con botón individual + */}
                      <div className="space-y-2 mb-3">
                        {m.items_sugeridos.map((item, i) => (
                          <div key={i} className="flex items-center justify-between gap-2 bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">
                                  {item.cantidad}x {item.nombre_plato}
                                </span>
                              </div>
                              {item.nombres_opciones && item.nombres_opciones.length > 0 && (
                                <p className="text-[10px] text-slate-400 truncate">
                                  {item.nombres_opciones.join(' • ')}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className="text-xs font-bold text-[#84CC16]">
                                S/ {Number(item.precio_unitario * (item.cantidad || 1)).toFixed(2)}
                              </span>
                              <button
                                onClick={() => {
                                  const itemCarrito = {
                                    id_temporal: Date.now() + Math.random(),
                                    id_plato: item.id_plato,
                                    nombre_plato: item.nombre_plato,
                                    precio_base: Number(item.precio_unitario),
                                    cantidad: 1,
                                    opciones_ids: item.opciones_ids || [],
                                    opciones_nombres: item.nombres_opciones || [],
                                    observaciones_item: '',
                                    subtotal: Number(item.precio_unitario)
                                  };
                                  setCarrito(prev => [...prev, itemCarrito]);
                                  showToast('success', 'Plato agregado', `Se agregó 1x ${item.nombre_plato} al carrito`);
                                }}
                                className="p-1 rounded-lg bg-[#84CC16] hover:bg-lime-500 text-[#0B192C] transition flex items-center justify-center cursor-pointer shadow-xs active:scale-95"
                                title={`Agregar 1x ${item.nombre_plato}`}
                              >
                                <Plus className="w-3.5 h-3.5 font-bold stroke-[3]" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Subtotal y Botón Principal Agregar Todo en Verde Limón */}
                      <div className="border-t border-slate-700/80 pt-2.5 flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-300">Total estimado:</span>
                        <span className="text-sm font-black text-white">S/ {Number(m.total_estimado || 0).toFixed(2)}</span>
                      </div>

                      <button
                        onClick={() => {
                          const nuevosItems = m.items_sugeridos.map(item => ({
                            id_temporal: Date.now() + Math.random(),
                            id_plato: item.id_plato,
                            nombre_plato: item.nombre_plato,
                            precio_base: Number(item.precio_unitario),
                            cantidad: item.cantidad,
                            opciones_ids: item.opciones_ids || [],
                            opciones_nombres: item.nombres_opciones || [],
                            observaciones_item: '',
                            subtotal: Number(item.precio_unitario) * item.cantidad
                          }));
                          setCarrito(prev => [...prev, ...nuevosItems]);
                          showToast('success', '🛒 Combo agregado', '¡Todos los platos de Don Lucho fueron agregados al carrito!');
                        }}
                        className="mt-2.5 w-full bg-[#84CC16] hover:bg-lime-500 text-[#0B192C] font-black py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-md transition cursor-pointer active:scale-98"
                      >
                        <ShoppingCart className="w-4 h-4 stroke-[2.5]" />
                        Agregar todo al carrito (S/ {Number(m.total_estimado || 0).toFixed(2)})
                      </button>
                    </div>
                  )}

                  {/* Sugerencias Rápidas de Seguimiento */}
                  {m.remitente === 'ia' && m.preguntas_rapidas && m.preguntas_rapidas.length > 0 && idx === chatMensajes.length - 1 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%] animate-in fade-in">
                      {m.preguntas_rapidas.map((pregunta, pIdx) => (
                        <button
                          key={pIdx}
                          disabled={consultandoIa}
                          onClick={() => enviarPreguntaIa(null, pregunta)}
                          className="bg-ocean-50 hover:bg-ocean-100 text-ocean-900 border border-ocean-200 text-[11px] font-bold px-3 py-1.5 rounded-full transition disabled:opacity-50 text-left shadow-2xs cursor-pointer active:scale-95"
                        >
                          💬 {pregunta}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {consultandoIa && (
                <div className="flex justify-start">
                  <div className="bg-slate-100 text-slate-700 font-medium rounded-2xl rounded-tl-none px-4 py-2.5 text-xs flex items-center gap-1.5 border border-slate-200 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-ocean-600 animate-bounce"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-ocean-600 animate-bounce delay-100"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-ocean-600 animate-bounce delay-200"></span>
                    <span className="ml-1 text-[11px] font-bold text-ocean-900">Don Lucho está alistando la comanda...</span>
                  </div>
                </div>
              )}

              {/* Elemento ancla para auto-scroll */}
              <div ref={messagesEndRef} className="h-4 flex-shrink-0" />
            </div>

            <form id="ia-form" onSubmit={enviarPreguntaIa} className="pt-2 flex gap-2 flex-shrink-0 bg-white">
              <input
                type="text"
                value={inputIa}
                onChange={e => setInputIa(e.target.value)}
                placeholder="Ej: Tengo 60 soles para dos, ¿qué pido?"
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-ocean-500 font-medium placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={consultandoIa || !inputIa.trim()}
                className="bg-ocean-700 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-ocean-800 transition cursor-pointer flex-shrink-0 shadow-sm"
              >
                Preguntar
              </button>
            </form>
          </div>
        )}

        {/* ==================== PESTAÑA 3: CUENTA Y PEDIDOS ==================== */}
        {pestana === 'cuenta' && (
          <div className="pb-4">
            {/* Botón para volver a la carta */}
            <button
              onClick={() => setPestana('carta')}
              className="mb-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0E6B7E] bg-[#E2F1F3] hover:bg-[#D1E9EC] px-3.5 py-1.5 rounded-full transition cursor-pointer shadow-xs"
            >
              ← Volver a la Carta
            </button>

            {/* Banner de Pedido Prepago Confirmado en Cocina */}
            {ticketConfirmadoCocina && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 mb-4 text-emerald-950 animate-in fade-in shadow-sm">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <span className="font-extrabold text-sm">{ticketConfirmadoCocina.mensaje}</span>
                </div>
                <p className="text-xs text-emerald-700 font-medium">
                  Ticket <strong>{ticketConfirmadoCocina.numero_ticket}</strong>. Cocina ya tiene tu comanda y puedes seguir el estado de preparación abajo en tiempo real.
                </p>
              </div>
            )}

            {/* Comprobante de Pago Confirmado */}
            {comprobantePago && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-5 text-emerald-900 animate-in fade-in">
                <div className="flex items-center gap-2 mb-1.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  <span className="font-extrabold text-sm">¡Pago Aprobado y Confirmado!</span>
                </div>
                <p className="text-xs text-emerald-700">Tu mesa ha sido procesada correctamente.</p>
                <div className="mt-2.5 pt-2 border-t border-emerald-200/60 flex justify-between text-[11px] font-mono">
                  <span>Referencia:</span>
                  <span className="font-bold">{comprobantePago.referencia}</span>
                </div>
              </div>
            )}

            {/* Resumen de consumo */}
            <div className="bg-gradient-to-br from-ocean-700 to-ocean-900 text-white rounded-2xl p-4 shadow-sm mb-5">
              <span className="text-xs text-ocean-200 uppercase tracking-wider font-semibold">Estado de Mesa</span>
              <div className="flex items-baseline justify-between mt-1">
                <h3 className="text-2xl font-black">S/ {(cuenta?.total_consumido || 0).toFixed(2)}</h3>
                <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                  {cuenta?.estado_sesion === 'ABIERTA' ? '🟢 En consumo' : '⚪ Cerrada'}
                </span>
              </div>
              <div className="mt-3 pt-3 border-t border-ocean-600/50 flex justify-between text-xs text-ocean-100">
                <span>Pagado: S/ {(cuenta?.total_pagado || 0).toFixed(2)}</span>
                <span className="font-bold text-white">Pendiente: S/ {(cuenta?.saldo_pendiente || 0).toFixed(2)}</span>
              </div>
            </div>

            {/* Pedidos activos y estado en cocina */}
            <h4 className="font-bold text-slate-800 text-sm mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-ocean-600" />
              Seguimiento de Platos en Cocina
            </h4>

            {cuenta?.pedidos?.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">Aún no has enviado pedidos a cocina.</p>
            ) : (
              <div className="space-y-3 mb-6">
                {cuenta?.pedidos?.map(ped => (
                  <div key={ped.id_pedido} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <div className="flex justify-between items-center text-xs text-slate-500 mb-2 border-b border-slate-200 pb-1.5">
                      <span className="font-mono font-bold text-slate-700">{ped.numero_ticket}</span>
                      <span>{new Date(ped.creado_en).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    <div className="space-y-2">
                      {ped.detalle_pedidos?.map(det => {
                        const estado = det.estado_estacion;
                        let badgeColor = 'bg-slate-200 text-slate-700';
                        if (estado === 'PENDIENTE') badgeColor = 'bg-amber-100 text-amber-800';
                        if (estado === 'PREPARANDO') badgeColor = 'bg-blue-100 text-blue-800';
                        if (estado === 'LISTO') badgeColor = 'bg-emerald-100 text-emerald-800 animate-pulse';
                        if (estado === 'ENTREGADO') badgeColor = 'bg-slate-100 text-slate-500';

                        return (
                          <div key={det.id_detalle} className="flex justify-between items-center text-xs">
                            <div>
                              <span className="font-bold text-slate-800">{det.cantidad}x </span>
                              <span>{det.platos?.nombre}</span>
                              {det.detalle_pedido_opciones?.length > 0 && (
                                <p className="text-[10px] text-slate-400">
                                  {det.detalle_pedido_opciones.map(o => o.opciones_personalizacion?.nombre).join(', ')}
                                </p>
                              )}
                            </div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor}`}>
                              {estado}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Acciones de Pago, Reseña y Nueva Orden */}
            <div className="space-y-2">
              {cuenta && cuenta.saldo_pendiente > 0 ? (
                <button
                  onClick={() => {
                    setPestanaModalCheckout('digital');
                    setMostrarModalCheckoutSimulado(true);
                  }}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  Simular Pago / Pagar Pedido (S/ {cuenta.saldo_pendiente.toFixed(2)})
                </button>
              ) : (
                <>
                  <button
                    onClick={() => setMostrarModalResena(true)}
                    className="w-full bg-ocean-600 hover:bg-ocean-700 text-white font-bold py-3 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Star className="w-4 h-4" />
                    Calificar Experiencia
                  </button>

                  <button
                    onClick={() => setPestana('carta')}
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Utensils className="w-4 h-4 text-ocean-600" />
                    Pedir más platos / Ver la Carta
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ================= MODAL DE PERSONALIZACIÓN DE PLATO ================= */}
      {platoModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[85vh] overflow-hidden shadow-2xl border border-[#0E6B7E]/20 animate-in slide-in-from-bottom flex flex-col">
            {/* Cabecera con Cenefa Ajedrezada */}
            <div className="bg-[#F6F8F7] px-5 pt-4 pb-3 flex justify-between items-start">
              <div>
                <h3 className="titulo-retro text-slate-900 text-base sm:text-lg">{platoModal.nombre}</h3>
                <span className="text-[#0E6B7E] font-black text-sm">
                  S/ {Number(platoModal.precio_base).toFixed(2)}
                </span>
              </div>
              <button
                onClick={() => setPlatoModal(null)}
                className="p-1 rounded-full bg-slate-200 text-slate-600 hover:bg-slate-300 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="h-2 w-full borde-ajedrez" />

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <p className="text-xs text-slate-500 leading-relaxed">{platoModal.descripcion}</p>

              {/* Grupos de Opciones */}
              <div className="space-y-4">
                {platoModal.grupos_opciones?.map(grupo => {
                  const opciones = grupo.opciones || grupo.opciones_personalizacion || [];
                  return (
                    <div key={grupo.id_grupo_opcion} className="border-t border-slate-100 pt-3">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-slate-800">{grupo.nombre}</span>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          {grupo.es_obligatorio ? 'Obligatorio' : 'Opcional'}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {opciones.map(op => {
                          const seleccionada = opcionesElegidas.includes(op.id_opcion);
                          return (
                            <div
                              key={op.id_opcion}
                              onClick={() => alternarOpcion(grupo, op.id_opcion)}
                              className={`flex justify-between items-center p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                                seleccionada
                                  ? 'border-[#0E6B7E] bg-[#E2F1F3] text-[#0E6B7E] font-bold shadow-xs'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#0E6B7E]/40'
                              }`}
                            >
                              <span>{op.nombre}</span>
                              <div className="flex items-center gap-2">
                                {Number(op.precio_adicional) > 0 && (
                                  <span className="text-[11px] text-slate-500 font-semibold">
                                    +S/ {Number(op.precio_adicional).toFixed(2)}
                                  </span>
                                )}
                                <div
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    seleccionada ? 'border-[#0E6B7E] bg-[#0E6B7E]' : 'border-slate-300'
                                  }`}
                                >
                                  {seleccionada && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {/* Observaciones */}
                <div className="border-t border-slate-100 pt-3">
                  <label className="text-xs font-bold text-slate-700 block mb-1">Notas especiales</label>
                  <input
                    type="text"
                    value={obsItem}
                    onChange={e => setObsItem(e.target.value)}
                    placeholder="Ej: poco culantro, cebolla bien lavada..."
                    className="w-full bg-[#F6F8F7] border border-slate-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-[#0E6B7E] focus:outline-none"
                  />
                </div>

                {/* Cantidad */}
                <div className="flex justify-between items-center border-t border-slate-100 pt-3">
                  <span className="text-xs font-bold text-slate-700">Cantidad</span>
                  <div className="flex items-center gap-3 bg-[#E2F1F3] rounded-xl px-3 py-1">
                    <button
                      onClick={() => setCantidadItem(Math.max(1, cantidadItem - 1))}
                      className="text-[#0E6B7E] hover:text-[#0B192C] font-bold cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-black text-xs text-[#0B192C]">{cantidadItem}</span>
                    <button
                      onClick={() => setCantidadItem(cantidadItem + 1)}
                      className="text-[#0E6B7E] hover:text-[#0B192C] font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <button
                onClick={agregarAlCarrito}
                className="w-full bg-[#84CC16] hover:bg-lime-500 text-[#0B192C] font-black py-3 rounded-2xl text-xs shadow-md transition cursor-pointer active:scale-98"
              >
                Agregar a mi Pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 1. MODAL DE SIMULACIÓN DE CHECKOUT DUAL (DIGITAL / EN CAJA)   */}
      {/* ============================================================== */}
      {mostrarModalCheckoutSimulado && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl animate-in zoom-in-95 border border-[#0E6B7E]/20 max-h-[92vh] overflow-hidden flex flex-col">
            {/* Header del Modal con Cenefa */}
            <div className="bg-[#F6F8F7] px-5 pt-4 pb-3 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#E2F1F3] flex items-center justify-center text-[#0E6B7E]">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="titulo-retro text-slate-900 text-sm">Simulación de Checkout</h3>
                  <span className="text-[10px] text-slate-500 font-bold block leading-none">Mesa {sesion?.numero_mesa || 'M-??'}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalCheckoutSimulado(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="h-2 w-full borde-ajedrez" />

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Selector de Tipo de Pago (Pestaña Dual) */}
              <div className="flex bg-[#F6F8F7] p-1 rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPestanaModalCheckout('digital')}
                  className={`flex-1 py-2 px-1 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    pestanaModalCheckout === 'digital'
                      ? 'bg-[#0E6B7E] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-lime-400" />
                  Pago Digital
                </button>
                <button
                  type="button"
                  onClick={() => setPestanaModalCheckout('caja')}
                  className={`flex-1 py-2 px-1 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer ${
                    pestanaModalCheckout === 'caja'
                      ? 'bg-[#0E6B7E] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Pagar en Caja
                </button>
              </div>

              {/* Total a Pagar Resumido */}
              <div className="bg-[#F6F8F7] border border-[#0E6B7E]/15 rounded-2xl p-3 text-center">
                <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider block">Total a Pagar</span>
                <p className="text-2xl font-black text-slate-900">
                  S/ {(carrito.length > 0 ? totalCarrito : (cuenta?.saldo_pendiente || 0)).toFixed(2)}
                </p>
                {carrito.length > 0 && (
                  <span className="text-[10px] text-[#0E6B7E] font-bold">{carrito.length} plato(s) en comanda</span>
                )}
              </div>

              {/* Aviso si algún plato del carrito borrador acaba de agotarse */}
              {(() => {
                const agotadosEnCarrito = carrito.filter(item =>
                  carta.some(cat =>
                    (cat.platos || []).some(
                      p => Number(p.id_plato) === Number(item.id_plato) && p.disponible === false
                    )
                  )
                );
                if (agotadosEnCarrito.length === 0) return null;
                return (
                  <div className="bg-rose-50 border-2 border-rose-400 rounded-2xl p-3 space-y-2 text-xs text-rose-900">
                    <div className="font-black flex items-center gap-1.5 text-rose-700">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span>¡Atención! Hay plato(s) agotados en tu carrito</span>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      Cocina marcó como agotado:{' '}
                      <strong>{agotadosEnCarrito.map(a => a.nombre).join(', ')}</strong>. Retíralo para reemplazarlo por otra opción.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const idsAgotados = new Set(agotadosEnCarrito.map(a => Number(a.id_plato)));
                        setCarrito(prev => prev.filter(c => !idsAgotados.has(Number(c.id_plato))));
                        showToast('info', 'Carrito actualizado', 'Se retiraron los platos agotados para que elijas otro.');
                      }}
                      className="w-full bg-rose-600 hover:bg-rose-700 text-white font-black py-1.5 px-3 rounded-xl text-[11px] transition cursor-pointer"
                    >
                      Quitar platos agotados del carrito
                    </button>
                  </div>
                );
              })()}

              {/* CONTENIDO 1: PAGO DIGITAL SIMULADO */}
              {pestanaModalCheckout === 'digital' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500 text-center leading-relaxed">
                    Aprobación en <strong>1 clic</strong> sin pasarela real para presentación académica.
                  </p>

                  <div className="space-y-2">
                    {[
                      { id: 'YAPE_DEMO', label: '📱 Yape (Simulado)', desc: 'Envío simulado sin saldo real' },
                      { id: 'PLIN_DEMO', label: '📱 Plin (Simulado)', desc: 'Envío simulado sin saldo real' },
                      { id: 'TARJETA_DEMO', label: '💳 Tarjeta Débito/Crédito', desc: 'Simulación de cobro inmediato' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetodoPagoDigital(m.id)}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition border flex items-center justify-between cursor-pointer ${
                          metodoPagoDigital === m.id
                            ? 'bg-[#E2F1F3] text-[#0E6B7E] border-[#0E6B7E] shadow-xs'
                            : 'bg-[#F6F8F7] text-slate-700 border-slate-200 hover:border-[#0E6B7E]/30'
                        }`}
                      >
                        <div className="text-left">
                          <span className="block font-black">{m.label}</span>
                          <span className="text-[10px] font-normal text-slate-500">{m.desc}</span>
                        </div>
                        {metodoPagoDigital === m.id && <Check className="w-4 h-4 text-[#0E6B7E]" />}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={confirmarPagoDigitalSimulado}
                    disabled={procesandoPagoSimulado}
                    className="w-full mt-2 bg-[#84CC16] hover:bg-lime-500 disabled:opacity-50 text-[#0B192C] font-black py-3.5 px-4 rounded-2xl text-xs sm:text-sm transition shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                  >
                    <Zap className="w-4 h-4 fill-current text-[#0B192C]" />
                    {procesandoPagoSimulado ? 'Aprobando y enviando...' : 'Confirmar Pago y Enviar a Cocina'}
                  </button>
                </div>
              )}

              {/* CONTENIDO 2: PAGO EN CAJA PRESENCIAL */}
              {pestanaModalCheckout === 'caja' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500 text-center leading-relaxed">
                    Genera tu ticket con código corto para dictarlo y pagar en efectivo o POS físico en caja.
                  </p>

                  <div className="space-y-2">
                    {[
                      { id: 'EFECTIVO', label: '💵 Pago en Efectivo', desc: 'Pagar billetes/monedas en caja' },
                      { id: 'POS_FISICO', label: '💳 Tarjeta en POS Físico', desc: 'Pagar con terminal POS en caja' }
                    ].map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMetodoPagoCaja(m.id)}
                        className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition border flex items-center justify-between cursor-pointer ${
                          metodoPagoCaja === m.id
                            ? 'bg-[#E2F1F3] text-[#0E6B7E] border-[#0E6B7E] shadow-xs'
                            : 'bg-[#F6F8F7] text-slate-700 border-slate-200 hover:border-[#0E6B7E]/30'
                        }`}
                      >
                        <div className="text-left">
                          <span className="block font-black">{m.label}</span>
                          <span className="text-[10px] font-normal text-slate-500">{m.desc}</span>
                        </div>
                        {metodoPagoCaja === m.id && <Check className="w-4 h-4 text-[#0E6B7E]" />}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={generarTicketCajaPresencial}
                    disabled={procesandoPagoSimulado}
                    className="w-full mt-2 bg-[#0E6B7E] hover:bg-[#0A5666] disabled:opacity-50 text-white font-black py-3.5 px-4 rounded-2xl text-xs sm:text-sm transition shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                  >
                    <FileText className="w-4 h-4" />
                    {procesandoPagoSimulado ? 'Generando ticket...' : 'Generar Ticket para Pagar en Caja'}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMostrarModalCheckoutSimulado(false)}
                className="w-full text-xs text-slate-400 hover:text-slate-600 font-bold py-2 mt-1 cursor-pointer"
              >
                Cancelar y volver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. MODAL DEL TICKET DIGITAL DE CAJA (CON CÓDIGO CORTO)         */}
      {/* ============================================================== */}
      {mostrarModalTicketCaja && ticketCajaGenerado && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl animate-in zoom-in-95 border border-[#0E6B7E]/20 max-h-[92vh] overflow-hidden flex flex-col">
            {/* Header del Ticket con Cenefa */}
            <div className="bg-[#F6F8F7] px-6 pt-5 pb-3 text-center border-b border-dashed border-slate-200">
              <span className="text-[10px] font-black tracking-widest text-[#0E6B7E] uppercase block">CEVICHERÍA SIN ESPINAS</span>
              <h3 className="titulo-retro text-base text-slate-900 mt-1">TICKET DE COBRO EN CAJA</h3>
              <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
                Mesa {sesion?.numero_mesa || 'M-??'} • {ticketCajaGenerado.fecha || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <div className="h-2 w-full borde-ajedrez" />

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* Código Grande de Ticket */}
              <div className="text-center my-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">CÓDIGO DE CAJA</span>
                <div className="bg-[#E2F1F3]/60 border-2 border-dashed border-[#0E6B7E]/40 rounded-2xl p-3.5 mb-2 flex items-center justify-center gap-3">
                  <span className="text-3xl font-mono font-black text-[#0B192C] tracking-wider">
                    {ticketCajaGenerado.codigo_ticket || ticketCajaGenerado.numero_ticket}
                  </span>
                  <button
                    type="button"
                    onClick={() => copiarCodigo(ticketCajaGenerado.codigo_ticket || ticketCajaGenerado.numero_ticket)}
                    className="p-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 shadow-sm transition cursor-pointer"
                    title="Copiar código"
                  >
                    {codigoCopiado ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-500 font-medium">Dicta o muestra este código al cajero</span>
              </div>

            {/* Estado del Ticket */}
            <div className="mb-4">
              {ticketCajaGenerado.estado === 'PAGADO' ? (
                <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-emerald-800 font-extrabold text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ¡PAGO CONFIRMADO EN CAJA!
                  </div>
                  <p className="text-[11px] text-emerald-700 mt-0.5 font-medium">
                    Tu pedido ya entró a cocina y está en preparación 🐟
                  </p>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-amber-900 font-extrabold text-xs">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping"></span>
                    PENDIENTE DE VERIFICACIÓN EN CAJA
                  </div>
                  <p className="text-[11px] text-amber-800 mt-0.5 font-medium">
                    Cocina recibirá tu comanda en cuanto el cajero valide el cobro.
                  </p>
                </div>
              )}
            </div>

            {/* Detalle de Platos */}
            {ticketCajaGenerado.items && ticketCajaGenerado.items.length > 0 && (
              <div className="border-t border-b border-dashed border-slate-200 py-3 mb-4 space-y-1.5 text-xs">
                {ticketCajaGenerado.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between items-baseline text-slate-700">
                    <span><strong>{it.cantidad}x</strong> {it.nombre}</span>
                    <span className="font-mono text-slate-900 font-bold">
                      {it.subtotal ? `S/ ${Number(it.subtotal).toFixed(2)}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Total */}
            <div className="flex justify-between items-center bg-slate-50 border border-slate-100 rounded-2xl p-3 mb-4">
              <span className="text-xs font-bold text-slate-600">Total a Pagar en Caja</span>
              <span className="text-2xl font-black text-slate-900">
                S/ {Number(ticketCajaGenerado.monto_total || 0).toFixed(2)}
              </span>
            </div>

            {/* Botones de Acción */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMostrarModalTicketCaja(false);
                  setPestana('cuenta');
                }}
                className="w-full bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-extrabold py-3 px-4 rounded-2xl text-xs transition shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Cerrar y Ver Seguimiento en Vivo
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DE PAGO CON MERCADO PAGO ================= */}
      {mostrarModalPago && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-slate-800 text-base">Pagar con Mercado Pago</h3>
              <button
                onClick={() => { setMostrarModalPago(false); setOrdenCreadaMP(null); }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modalidad de pago: Completo o Dividir */}
            <div className="flex bg-slate-100 p-1 rounded-xl mb-3">
              <button
                type="button"
                onClick={() => setModoPago('completo')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  modoPago === 'completo' ? 'bg-white text-ocean-800 shadow-sm' : 'text-slate-500'
                }`}
              >
                Cuenta completa
              </button>
              <button
                type="button"
                onClick={() => setModoPago('dividir')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                  modoPago === 'dividir' ? 'bg-white text-ocean-800 shadow-sm' : 'text-slate-500'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Dividir cuenta
              </button>
            </div>

            {modoPago === 'dividir' && (
              <div className="bg-ocean-50 border border-ocean-200 rounded-xl p-3 mb-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-ocean-900">¿Entre cuántos dividen?</span>
                  <span className="text-xs font-extrabold text-ocean-700">{personasDivision} personas</span>
                </div>
                <div className="flex gap-1.5 justify-between">
                  {[2, 3, 4, 5, 6, 7, 8].map(n => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPersonasDivision(n)}
                      className={`flex-1 py-1 rounded-lg text-xs font-bold transition ${
                        personasDivision === n
                          ? 'bg-ocean-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-ocean-700 mt-2 text-center font-medium">
                  Cada persona paga: S/ {((cuenta?.saldo_pendiente || 0) / personasDivision).toFixed(2)}
                </p>
              </div>
            )}

            {/* Resumen de monto */}
            <div className="bg-slate-50 rounded-xl p-3 text-center mb-4 border border-slate-100">
              <span className="text-xs text-slate-500">
                {modoPago === 'dividir' ? `Tu parte (${personasDivision} personas)` : 'Monto total a pagar'}
              </span>
              <p className="text-2xl font-black text-slate-900">
                S/ {(
                  (modoPago === 'dividir'
                    ? (cuenta?.saldo_pendiente || 0) / personasDivision
                    : (cuenta?.saldo_pendiente || 0)) + (Number(propina) || 0)
                ).toFixed(2)}
              </p>
              {Number(propina) > 0 && (
                <span className="text-xs text-slate-400">
                  Incluye propina de S/ {Number(propina).toFixed(2)}
                </span>
              )}
            </div>

            {/* ── MODO DEMO: ya se creó la orden, mostrar botón Simular ── */}
            {ordenCreadaMP?.modo_demo ? (
              <div className="space-y-3">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 text-center">
                  <span className="font-bold block mb-1">🧪 Modo Demo Activo</span>
                  Mercado Pago no está configurado con credenciales reales.
                  Puedes simular un pago aprobado para continuar.
                </div>
                <button
                  onClick={simularPagoAprobadoDemo}
                  disabled={procesandoPago}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-xs shadow-md transition flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {procesandoPago ? 'Procesando...' : 'Simular Pago Aprobado (Demo)'}
                </button>
                <button
                  onClick={() => setOrdenCreadaMP(null)}
                  className="w-full bg-slate-100 text-slate-600 font-bold py-2 rounded-xl text-xs hover:bg-slate-200 transition"
                >
                  ← Cambiar método de pago
                </button>
              </div>
            ) : (
              <>
                {/* Selector de método de pago */}
                <label className="text-xs font-bold text-slate-700 block mb-2">
                  Selecciona método de pago:
                </label>
                <div className="grid grid-cols-3 gap-2 mb-4">
                  {[
                    { id: 'YAPE', label: '💜 Yape' },
                    { id: 'PLIN', label: '💙 Plin' },
                    { id: 'TARJETA_ONLINE', label: '💳 Tarjeta' },
                  ].map(m => (
                    <button
                      key={m.id}
                      onClick={() => setMetodoPago(m.id)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                        metodoPago === m.id
                          ? 'border-ocean-600 bg-ocean-50 text-ocean-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Badge seguridad Mercado Pago */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 mb-4 flex items-center gap-2 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-ocean-600 flex-shrink-0" />
                  <span>
                    Pago procesado de forma segura por{' '}
                    <strong>Mercado Pago Perú</strong>
                  </span>
                </div>

                {/* Propina voluntaria */}
                <div className="mb-4">
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Propina voluntaria (S/)
                  </label>
                  <div className="flex gap-2">
                    {[0, 3, 5, 10].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPropina(p)}
                        className={`flex-1 py-1 rounded-lg text-xs font-semibold border ${
                          propina === p
                            ? 'bg-ocean-100 border-ocean-500 text-ocean-800 font-bold'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        {p === 0 ? 'Sin propina' : `S/ ${p}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Botón principal: genera orden en MP y redirige */}
                <button
                  onClick={ejecutarPago}
                  disabled={procesandoPago}
                  className="w-full bg-ocean-600 hover:bg-ocean-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-xs shadow-md transition flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  {procesandoPago
                    ? 'Generando Orden...'
                    : `Pagar S/ ${(
                        (modoPago === 'dividir'
                          ? (cuenta?.saldo_pendiente || 0) / personasDivision
                          : (cuenta?.saldo_pendiente || 0)) + (Number(propina) || 0)
                      ).toFixed(2)} con Mercado Pago`}
                </button>

                {/* Opción POS Físico */}
                <button
                  onClick={() => {
                    setMetodoPago('POS_FISICO');
                    // ejecutarPago usa la ref actualizada via callback
                    setTimeout(ejecutarPago, 50);
                  }}
                  disabled={procesandoPago}
                  className="w-full mt-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs transition"
                >
                  📟 Pagar en Caja / POS Mozo
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL FILTRO RESEÑAS ================= */}
      {mostrarModalResena && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl p-5 shadow-2xl text-center border-2 border-[#0E6B7E]/20 relative overflow-hidden">
            <div className="borde-ajedrez h-2 -mx-5 -mt-5 mb-4" />
            {!resultadoResena ? (
              <>
                <h3 className="font-black text-[#0B192C] text-lg mb-1 uppercase tracking-wide">¿Cómo estuvo tu experiencia?</h3>
                <p className="text-xs text-slate-500 mb-4">Tu opinión nos ayuda a mantener el toque fresco y bravazo de Sin Espinas</p>

                <div className="flex justify-center gap-2 mb-4">
                  {[1, 2, 3, 4, 5].map(estrella => (
                    <button
                      key={estrella}
                      onClick={() => setCalificacion(estrella)}
                      className="p-1 transition transform hover:scale-110"
                    >
                      <Star
                        className={`w-7 h-7 ${
                          estrella <= calificacion ? 'text-amber-400 fill-amber-400' : 'text-slate-200'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <textarea
                  value={comentarioResena}
                  onChange={e => setComentarioResena(e.target.value)}
                  placeholder="Déjanos un comentario sobre el ceviche o la atención..."
                  className="w-full bg-[#F6F8F7] border border-[#0E6B7E]/20 rounded-xl p-3 text-xs focus:ring-2 focus:ring-[#0E6B7E] focus:outline-none mb-4 h-20 text-[#0B192C]"
                />

                <div className="flex gap-2">
                  <button
                    onClick={() => setMostrarModalResena(false)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold py-2.5 rounded-xl transition"
                  >
                    Omitir
                  </button>
                  <button
                    onClick={enviarCalificacion}
                    className="flex-1 bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] text-xs font-black py-2.5 rounded-xl transition shadow-xs"
                  >
                    Enviar Opinión
                  </button>
                </div>
              </>
            ) : (
              <div>
                <CheckCircle2 className="w-12 h-12 text-[#84CC16] mx-auto mb-3" />
                <h4 className="font-black text-[#0B192C] text-base mb-1 uppercase tracking-wide">¡Muchas Gracias!</h4>
                <p className="text-xs text-slate-600 mb-4">
                  {resultadoResena.redirigirGoogle
                    ? '¡Qué alegría que te haya encantado! Te estamos redirigiendo a Google Reviews para que compartas tu experiencia.'
                    : resultadoResena.mensaje}
                </p>
                {resultadoResena.redirigirGoogle && (
                  <a
                    href={resultadoResena.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#0E6B7E] font-black hover:underline mb-4"
                  >
                    Abrir Google Reviews <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  onClick={() => {
                    setMostrarModalResena(false);
                    setResultadoResena(null);
                  }}
                  className="w-full bg-[#0E6B7E] hover:bg-[#0c5665] text-white text-xs font-bold py-2.5 rounded-xl transition"
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL / DRAWER: "MI PEDIDO EN VIVO" (RETRO COSTERA MARINA)     */}
      {/* ============================================================== */}
      {mostrarModalPedido && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-3.5 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border-2 border-[#0E6B7E]/20 overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95">
            {/* Cabecera Azul Petróleo con Borde Ajedrezado */}
            <div className="bg-[#0E6B7E] text-white px-5 pt-4 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shadow-xs">
                    <ChefHat className="w-5 h-5 text-[#84CC16]" />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-[#84CC16] block leading-none">
                      SEGUIMIENTO EN VIVO
                    </span>
                    <h3 className="titulo-retro text-base text-white tracking-wide mt-0.5">
                      TU PEDIDO EN VIVO
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMostrarModalPedido(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer"
                  title="Cerrar ventana"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-white/90 mt-2.5 pt-2 border-t border-white/15">
                <span className="font-bold flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#84CC16] animate-pulse"></span>
                  Mesa {sesion?.numero_mesa || 'M-??'}
                </span>
                <span className="font-mono font-black bg-[#0B192C]/50 px-2.5 py-0.5 rounded-lg text-[#84CC16] text-[11px] tracking-wider border border-[#84CC16]/30">
                  {ultimoPedidoRegistrado?.numero_ticket ? `Ticket #${ultimoPedidoRegistrado.numero_ticket}` : 'Comanda Activa'}
                </span>
              </div>
            </div>

            {/* Borde Cenefa Ajedrezada Marina */}
            <div
              className="h-2.5 w-full"
              style={{
                background: 'repeating-conic-gradient(#0E6B7E 0% 25%, #ffffff 0% 50%) 50% / 10px 10px'
              }}
            />

            {/* Barra de Progreso Visual por Etapas (Stepper Horizontal Retro Marino) */}
            <div className="p-4 bg-white border-b border-slate-100">
              <div className="flex items-center justify-between relative px-2 mb-3.5">
                {/* Línea conectora base gris */}
                <div className="absolute top-4 left-6 right-6 h-1 bg-slate-200 -z-0"></div>
                {/* Línea conectora activa en azul petróleo */}
                <div
                  className="absolute top-4 left-6 h-1 bg-[#0E6B7E] transition-all duration-500 -z-0"
                  style={{
                    width:
                      estadoGeneralPedido.etapa <= 1
                        ? '0%'
                        : estadoGeneralPedido.etapa === 2
                        ? '33%'
                        : estadoGeneralPedido.etapa === 3
                        ? '66%'
                        : '100%'
                  }}
                ></div>

                {/* Etapa 1: Recibido */}
                <div className="flex flex-col items-center relative z-10">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                      estadoGeneralPedido.etapa >= 1
                        ? 'bg-amber-500 text-white ring-4 ring-amber-100 shadow-xs'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold mt-1 ${
                      estadoGeneralPedido.etapa >= 1 ? 'text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    Recibido
                  </span>
                </div>

                {/* Etapa 2: En Cocina */}
                <div className="flex flex-col items-center relative z-10">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                      estadoGeneralPedido.etapa >= 2
                        ? 'bg-[#0E6B7E] text-white ring-4 ring-cyan-100 shadow-xs'
                        : 'bg-slate-200 text-slate-500'
                    } ${estadoGeneralPedido.etapa === 2 ? 'animate-pulse' : ''}`}
                  >
                    <Flame className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold mt-1 ${
                      estadoGeneralPedido.etapa >= 2 ? 'text-[#0E6B7E]' : 'text-slate-400'
                    }`}
                  >
                    En Cocina
                  </span>
                </div>

                {/* Etapa 3: ¡Listo! */}
                <div className="flex flex-col items-center relative z-10">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                      estadoGeneralPedido.etapa >= 3
                        ? 'bg-[#84CC16] text-[#0B192C] ring-4 ring-lime-100 shadow-xs'
                        : 'bg-slate-200 text-slate-500'
                    } ${estadoGeneralPedido.etapa === 3 ? 'animate-bounce' : ''}`}
                  >
                    <Utensils className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold mt-1 ${
                      estadoGeneralPedido.etapa >= 3 ? 'text-lime-700' : 'text-slate-400'
                    }`}
                  >
                    ¡Listo!
                  </span>
                </div>

                {/* Etapa 4: Entregado */}
                <div className="flex flex-col items-center relative z-10">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all ${
                      estadoGeneralPedido.etapa >= 4
                        ? 'bg-[#0B192C] text-white ring-4 ring-slate-200 shadow-xs'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] font-bold mt-1 ${
                      estadoGeneralPedido.etapa >= 4 ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    Entregado
                  </span>
                </div>
              </div>

              {/* Mensaje descriptivo del estado actual de la comanda */}
              <div
                className={`rounded-2xl p-2.5 text-center text-xs font-medium border flex items-center justify-center gap-2 ${
                  estadoGeneralPedido.etapa === 1
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : estadoGeneralPedido.etapa === 2
                    ? 'bg-[#E2F1F3] border-[#0E6B7E]/30 text-[#0E6B7E]'
                    : estadoGeneralPedido.etapa === 3
                    ? 'bg-lime-50 border-[#84CC16]/60 text-slate-900 font-bold'
                    : estadoGeneralPedido.etapa === 4
                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span>{estadoGeneralPedido.titulo}</span>
              </div>
            </div>

            {/* Lista de Platos del Pedido */}
            <div className="p-4 overflow-y-auto space-y-2.5 flex-1 bg-[#F6F8F7] max-h-[42vh]">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                  PLATOS EN COMANDA ({todosLosItemsPedido.length})
                </span>
                <span className="text-[11px] font-bold text-[#0E6B7E]">
                  Total: S/ {(cuenta?.total_consumido || 0).toFixed(2)}
                </span>
              </div>

              {todosLosItemsPedido.length === 0 ? (
                <div className="bg-white rounded-2xl p-6 text-center border border-slate-200 space-y-2">
                  <ChefHat className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">Aún no has enviado pedidos a cocina</p>
                  <p className="text-[11px] text-slate-400">
                    Agrega tus ceviches y jaleas favoritos desde la carta y confirma tu comanda para ver el seguimiento en vivo.
                  </p>
                </div>
              ) : (
                todosLosItemsPedido.map((it, idx) => {
                  const est = it.estado_estacion || 'PENDIENTE';
                  let badgeData = {
                    label: 'Recibido ⏳',
                    clases: 'bg-amber-100 text-amber-900 border-amber-200'
                  };
                  if (est === 'PREPARANDO') {
                    badgeData = {
                      label: 'En Cocina 🔥',
                      clases: 'bg-[#E2F1F3] text-[#0E6B7E] border-[#0E6B7E]/30 animate-pulse font-bold'
                    };
                  } else if (est === 'LISTO') {
                    badgeData = {
                      label: '¡Listo en Barra! 🍽️',
                      clases: 'bg-lime-100 text-[#0B192C] border-[#84CC16] font-black animate-bounce'
                    };
                  } else if (est === 'ENTREGADO') {
                    badgeData = {
                      label: 'Entregado ✅',
                      clases: 'bg-slate-100 text-slate-600 border-slate-200'
                    };
                  }

                  const opciones = it.detalle_pedido_opciones || [];
                  const opcionesTxt = opciones
                    .map(o => o.opciones_personalizacion?.nombre)
                    .filter(Boolean)
                    .join(', ');

                  return (
                    <div
                      key={it.id_detalle || idx}
                      className="bg-white rounded-2xl p-3 border border-[#0E6B7E]/15 shadow-xs flex items-center justify-between gap-3 card-marina"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Miniatura / Avatar marino */}
                        <div className="w-11 h-11 rounded-xl bg-[#E2F1F3] text-[#0E6B7E] flex items-center justify-center flex-shrink-0 font-bold border border-[#0E6B7E]/20">
                          <ChefHat className="w-5 h-5 text-[#0E6B7E]" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-black text-slate-800 text-xs sm:text-sm truncate">
                            {it.cantidad}x {it.platos?.nombre || 'Plato'}
                          </h4>
                          {opcionesTxt && (
                            <p className="text-[11px] text-[#0E6B7E] font-medium truncate mt-0.5">
                              {opcionesTxt}
                            </p>
                          )}
                          {it.observaciones_item && (
                            <p className="text-[10px] text-slate-400 italic truncate">
                              Obs: {it.observaciones_item}
                            </p>
                          )}
                          <span className="text-[11px] font-bold text-slate-600 block mt-0.5">
                            S/ {(Number(it.subtotal_total || it.subtotal_base || 0)).toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {/* Badge individual del estado */}
                      <span
                        className={`text-[10px] px-2.5 py-1 rounded-full border flex-shrink-0 whitespace-nowrap ${badgeData.clases}`}
                      >
                        {badgeData.label}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Acciones dentro del modal */}
            <div className="p-4 bg-white border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMostrarModalPedido(false);
                  setPestana('carta');
                }}
                className="w-full bg-[#F6F8F7] hover:bg-slate-100 text-slate-700 text-xs font-bold py-2.5 rounded-xl border border-slate-200 transition cursor-pointer"
              >
                ← Seguir pidiendo de la Carta
              </button>
              <button
                type="button"
                onClick={() => {
                  setMostrarModalPedido(false);
                  if (carrito.length > 0) {
                    setPestanaModalCheckout('digital');
                    setMostrarModalCheckoutSimulado(true);
                  } else {
                    setPestana('cuenta');
                  }
                }}
                className="w-full bg-[#84CC16] hover:bg-[#65a30d] text-[#0B192C] text-xs font-black py-3 rounded-xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Receipt className="w-4 h-4" />
                Ir a Mi Cuenta / Pagar (S/ {(cuenta?.saldo_pendiente || 0).toFixed(2)})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* PANTALLA COMPLETA "VER PEDIDO EN VIVO" (ESTILO POSTER RETRO)   */}
      {/* ============================================================== */}
      {vistaVerPedidoVivo && (
        <div className="fixed inset-0 z-50 bg-[#0B192C] flex flex-col justify-between overflow-y-auto animate-in fade-in duration-200">
          {/* 1. Header superior */}
          <div className="p-4 sm:p-5 flex items-center justify-between">
            <button
              onClick={() => setVistaVerPedidoVivo(false)}
              className="w-10 h-10 rounded-full bg-[#F6F8F7] text-[#0B192C] flex items-center justify-center shadow-md hover:bg-white active:scale-95 transition cursor-pointer"
              title="Volver a la carta"
            >
              <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
            </button>
            <div className="bg-[#2DD4BF] text-[#0B192C] font-black text-xs px-3.5 py-1.5 rounded-full shadow-sm tracking-wide">
              Mesa {sesion?.numero_mesa ? sesion.numero_mesa.replace(/^M-0?/, '') : '1'}
            </div>
          </div>

          {/* 2. Hero Tipográfico de Estado Gigante */}
          <div className="px-5 pt-2 pb-6 flex-1 flex flex-col justify-center">
            {/* Círculo menta con campana / cloche marino */}
            <div className="w-16 h-16 rounded-full bg-[#2DD4BF] flex items-center justify-center mb-6 shadow-lg shadow-teal-500/20">
              <CookingPot className="w-8 h-8 text-[#0B192C]" />
            </div>

            {/* Tipografía gigante en mayúsculas condensadas estilo poster retro */}
            <div className="mb-6">
              {estadoGeneralPedido.etapa <= 1 && (
                <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight leading-[0.95]">
                  <span className="text-[#F6F8F7] block">TU PEDIDO</span>
                  <span className="text-[#FDE047] block">FUE RECIBIDO</span>
                </h2>
              )}
              {estadoGeneralPedido.etapa === 2 && (
                <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight leading-[0.95]">
                  <span className="text-[#F6F8F7] block">TU PEDIDO</span>
                  <span className="text-[#F6F8F7] block">SE ESTÁ</span>
                  <span className="text-[#FDE047] block">COCINANDO</span>
                </h2>
              )}
              {estadoGeneralPedido.etapa === 3 && (
                <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight leading-[0.95]">
                  <span className="text-[#F6F8F7] block">¡TU PEDIDO</span>
                  <span className="text-[#84CC16] block">ESTÁ LISTO!</span>
                </h2>
              )}
              {estadoGeneralPedido.etapa === 4 && (
                <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tight leading-[0.95]">
                  <span className="text-[#F6F8F7] block">PEDIDO</span>
                  <span className="text-[#2DD4BF] block">ENTREGADO</span>
                  <span className="text-[#F6F8F7] block">EN MESA</span>
                </h2>
              )}
            </div>

            {/* Barra de progreso horizontal redondeada en amarillo limón */}
            <div className="w-full bg-white/15 h-2.5 rounded-full overflow-hidden mb-8">
              <div
                className="bg-[#FDE047] h-full rounded-full transition-all duration-700 ease-out shadow-xs"
                style={{ width: `${estadoGeneralPedido.porcentajeProgreso}%` }}
              />
            </div>

            {/* 3. Tarjeta Translúcida de Detalle del Pedido */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-md shadow-lg">
              <div className="flex justify-between items-center mb-3">
                <span className="text-xs font-medium text-[#2DD4BF]">
                  {ultimoPedidoRegistrado?.creado_en
                    ? `Pedido de las ${new Date(ultimoPedidoRegistrado.creado_en).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}`
                    : 'Pedido en curso'}
                </span>
                <span className="text-xs font-black text-[#FDE047] tracking-wide">
                  {estadoGeneralPedido.badgeTexto}
                </span>
              </div>

              {/* Listado limpio de platos */}
              <div className="text-sm font-semibold text-[#F6F8F7] leading-relaxed mb-4">
                {todosLosItemsPedido.length > 0 ? (
                  todosLosItemsPedido.map((it, idx) => (
                    <span key={idx}>
                      {it.cantidad}× {it.platos?.nombre || 'Plato'}
                      {idx < todosLosItemsPedido.length - 1 ? ', ' : ''}
                    </span>
                  ))
                ) : (
                  <span className="text-white/60">Aún no hay platos enviados a cocina</span>
                )}
              </div>

              {/* 4 Segmentos Horizontales que se iluminan progresivamente */}
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map(seg => (
                  <div
                    key={seg}
                    className={`h-1.5 rounded-full transition-all duration-500 ${
                      seg <= estadoGeneralPedido.etapa
                        ? 'bg-[#2DD4BF] shadow-xs'
                        : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 4. Panel Inferior Crema con Borde Ajedrezado Marino */}
          <div className="bg-[#F6F8F7] text-[#0B192C] rounded-t-3xl overflow-hidden shadow-2xl flex-shrink-0">
            {/* Cenefa Ajedrezada Marina */}
            <div
              className="h-2.5 w-full"
              style={{
                background: 'repeating-conic-gradient(#0E6B7E 0% 25%, #ffffff 0% 50%) 50% / 10px 10px'
              }}
            />

            <div className="p-5 sm:p-6">
              <div className="flex justify-between items-baseline mb-4">
                <span className="text-sm font-semibold text-slate-600">Total consumido</span>
                <span className="text-3xl font-black text-[#0B192C] tracking-tight">
                  S/ {(cuenta?.total_consumido || 0).toFixed(2)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setVistaVerPedidoVivo(false)}
                  className="bg-[#0B192C] text-[#FDE047] hover:bg-slate-900 font-bold py-3.5 px-4 rounded-2xl text-xs sm:text-sm shadow-md transition active:scale-95 cursor-pointer text-center"
                >
                  Pedir algo más
                </button>
                <button
                  onClick={() => {
                    setVistaVerPedidoVivo(false);
                    if (carrito.length > 0) {
                      setPestanaModalCheckout('digital');
                      setMostrarModalCheckoutSimulado(true);
                    } else {
                      setPestana('cuenta');
                    }
                  }}
                  className="border-2 border-[#0B192C] text-[#0B192C] hover:bg-slate-100 font-bold py-3.5 px-4 rounded-2xl text-xs sm:text-sm transition active:scale-95 cursor-pointer text-center"
                >
                  Pedir la cuenta
                </button>
              </div>

              {/* Botón Ver Ticket de Compra Digital */}
              <button
                onClick={() => setMostrarTicketDigital(true)}
                className="w-full mt-3 bg-white border border-[#0E6B7E]/30 text-[#0E6B7E] hover:bg-[#E2F1F3]/50 font-black py-2.5 px-4 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-xs transition active:scale-98 cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-[#0E6B7E]" />
                Ver Mi Ticket de Compra Digital
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* BOTÓN FLOTANTE LLAMAR MOZO + MODAL RETRO MARINO                */}
      {/* ============================================================== */}
      <div className="fixed bottom-6 right-5 z-40 no-print">
        <button
          onClick={() => setMostrarOpcionesMozo(true)}
          className="bg-[#0E6B7E] hover:bg-[#094754] text-white px-4 py-3 rounded-full shadow-2xl flex items-center gap-2 border-2 border-white transition-all transform hover:scale-105 active:scale-95 cursor-pointer"
          title="Llamar al mozo"
        >
          <Bell className="w-5 h-5 fill-[#84CC16] text-[#84CC16] animate-bounce" />
          <span className="text-xs font-black tracking-wide uppercase">Mozo</span>
        </button>
      </div>

      {mostrarOpcionesMozo && (
        <div
          className="fixed inset-0 bg-[#0B192C]/65 backdrop-blur-xs z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print"
          onClick={() => setMostrarOpcionesMozo(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-[#F6F8F7] rounded-t-3xl sm:rounded-3xl shadow-2xl border-2 border-[#0E6B7E] overflow-hidden animate-in fade-in slide-in-from-bottom-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera Retro Marina con Cenefa Ajedrezada */}
            <div className="bg-[#0E6B7E] text-white">
              <div className="px-4 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-white/15 border border-white/25 flex items-center justify-center">
                    <Bell className="w-4 h-4 fill-[#84CC16] text-[#84CC16]" />
                  </div>
                  <div>
                    <h3 className="titulo-retro text-sm text-white tracking-wide leading-tight">
                      ¿QUÉ NECESITAS EN TU MESA?
                    </h3>
                    <span className="text-[10px] text-cyan-100 font-semibold block">
                      Mesa {sesion?.numero_mesa || 'Actual'} • Selección rápida (1 toque)
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setMostrarOpcionesMozo(false)}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="borde-ajedrez h-2 w-full" />
            </div>

            {/* Botones grandes de selección rápida */}
            <div className="p-4 space-y-2.5 bg-[#F6F8F7]">
              <div className="grid grid-cols-1 gap-2">
                {MOTIVOS_MOZO.map(motivo => (
                  <button
                    key={motivo}
                    type="button"
                    disabled={enviandoMozo}
                    onClick={() => llamarMozo(motivo)}
                    className="w-full bg-white hover:bg-[#E2F1F3] active:scale-[0.99] border-2 border-[#0E6B7E]/20 hover:border-[#0E6B7E] text-[#0B192C] font-black text-sm px-4 py-3 rounded-2xl shadow-xs transition flex items-center justify-between cursor-pointer disabled:opacity-60"
                  >
                    <span>{motivo}</span>
                    <span className="text-[11px] font-extrabold text-[#0E6B7E] bg-[#E2F1F3] px-2.5 py-0.5 rounded-full">
                      Enviar ›
                    </span>
                  </button>
                ))}
              </div>

              {/* Input opcional corto ("Otra solicitud...") */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (motivoPersonalizado.trim()) {
                    llamarMozo(motivoPersonalizado.trim());
                  }
                }}
                className="pt-2 border-t border-[#0E6B7E]/15 flex gap-2"
              >
                <input
                  type="text"
                  maxLength={90}
                  value={motivoPersonalizado}
                  onChange={(e) => setMotivoPersonalizado(e.target.value)}
                  placeholder="Otra solicitud... (ej. silla para bebé)"
                  className="flex-1 bg-white border border-[#0E6B7E]/25 rounded-xl px-3 py-2.5 text-xs text-[#0B192C] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B7E]"
                />
                <button
                  type="submit"
                  disabled={enviandoMozo || !motivoPersonalizado.trim()}
                  className="bg-[#84CC16] hover:bg-[#65a30d] disabled:opacity-50 text-[#0B192C] font-black text-xs px-4 py-2.5 rounded-xl shadow-xs transition cursor-pointer whitespace-nowrap"
                >
                  {enviandoMozo ? '...' : 'Llamar'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL TICKET DE COMPRA DIGITAL PARA EL CLIENTE                */}
      {/* ============================================================== */}
      {mostrarTicketDigital && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[90] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-3 no-print">
              <span className="text-xs font-black text-[#0E6B7E] uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-4 h-4" />
                Tu Ticket de Compra
              </span>
              <button
                onClick={() => setMostrarTicketDigital(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* SECCIÓN TICKET TÉRMICO CON DETALLE DE TODO EL CONSUMO */}
            <div className="bg-[#FFFDF9] border border-dashed border-slate-300 p-4 rounded-xl font-mono text-slate-800 text-xs shadow-inner">
              <div className="text-center pb-2.5 border-b border-dashed border-slate-300">
                <h3 className="font-black text-sm tracking-wider uppercase">SIN ESPINAS</h3>
                <p className="text-[10px] text-slate-500">CEVICHERÍA TRADICIONAL & MARISCOS</p>
                <p className="text-[10px] text-slate-500">RUC: 20609876541</p>
              </div>

              <div className="py-2 border-b border-dashed border-slate-300 space-y-0.5 text-[11px]">
                <div className="flex justify-between">
                  <span>MESA:</span>
                  <span className="font-bold">Mesa {sesion?.numero_mesa || 'M-??'}</span>
                </div>
                <div className="flex justify-between">
                  <span>FECHA:</span>
                  <span>{new Date().toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</span>
                </div>
                <div className="flex justify-between">
                  <span>ESTADO:</span>
                  <span className={`font-bold uppercase ${
                    (cuenta?.saldo_pendiente || 0) <= 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}>
                    {(cuenta?.saldo_pendiente || 0) <= 0 ? 'PAGADO ✅' : 'PENDIENTE DE PAGO ⏳'}
                  </span>
                </div>
              </div>

              {/* LISTA COMPLETA DE PLATOS PEDIDOS */}
              <div className="py-2.5 border-b border-dashed border-slate-300 space-y-2">
                <div className="flex justify-between font-bold text-[10px] uppercase text-slate-500">
                  <span>Cant. / Plato</span>
                  <span>Importe</span>
                </div>
                {todosLosItemsPedido.length > 0 ? (
                  todosLosItemsPedido.map((it, idx) => (
                    <div key={idx} className="flex justify-between text-xs leading-tight">
                      <div className="pr-2">
                        <span>{it.cantidad}x {it.platos?.nombre || it.nombre_plato}</span>
                        {it.opciones && (
                          <span className="text-[9px] text-slate-500 block leading-none mt-0.5">({it.opciones})</span>
                        )}
                      </div>
                      <span className="font-bold whitespace-nowrap">
                        S/ {Number(it.precio_unitario ? it.precio_unitario * it.cantidad : (it.subtotal || 0)).toFixed(2)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-center text-slate-400 text-[11px] py-2">
                    Aún no tienes pedidos confirmados
                  </p>
                )}
              </div>

              {/* TOTALES */}
              <div className="pt-2.5 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span>S/ {((cuenta?.total_consumido || 0) / 1.18).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IGV (18% incluido):</span>
                  <span>S/ {((cuenta?.total_consumido || 0) - ((cuenta?.total_consumido || 0) / 1.18)).toFixed(2)}</span>
                </div>
                <div className="flex justify-between font-black text-sm pt-1 border-t border-dashed border-slate-300">
                  <span>TOTAL CONSUMIDO:</span>
                  <span className="text-[#0E6B7E]">S/ {(cuenta?.total_consumido || 0).toFixed(2)}</span>
                </div>
                {(cuenta?.saldo_pendiente || 0) > 0 && (
                  <div className="flex justify-between font-bold text-xs text-rose-600">
                    <span>Saldo pendiente:</span>
                    <span>S/ {cuenta.saldo_pendiente.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="text-center pt-3 text-[10px] text-slate-500 border-t border-dashed border-slate-300 mt-2.5">
                <p>¡Gracias por tu preferencia!</p>
                <p className="mt-0.5">Puedes seguir ordenando más platos en tu mesa 🐟</p>
              </div>
            </div>

            {/* BOTONES */}
            <div className="mt-4 flex gap-2 no-print">
              <button
                type="button"
                onClick={() => setMostrarTicketDigital(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Volver a la carta
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-[#0E6B7E] hover:bg-[#0c5665] text-white font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Imprimir Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

