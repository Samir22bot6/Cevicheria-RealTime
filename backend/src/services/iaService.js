import { ai } from '../config/gemini.js';
import { supabase } from '../config/supabase.js';
import { mockDb } from './mockStore.js';
import { getIO } from '../sockets/socketHandler.js';

/**
 * Consulta en Supabase (o mock de contingencia) la carta en tiempo real separando
 * platos DISPONIBLES (disponible = true) y platos AGOTADOS (disponible = false).
 */
async function obtenerCatalogoEnTiempoReal() {
  const disponibles = [];
  const agotados = [];

  if (supabase) {
    try {
      const { data: categorias, error } = await supabase
        .from('categorias_carta')
        .select(`
          id_categoria,
          nombre,
          activa,
          platos (
            id_plato,
            nombre,
            descripcion,
            precio_base,
            disponible,
            stock,
            es_recomendado_ia,
            plato_grupos_opciones (
              grupos_opciones (
                id_grupo_opcion,
                nombre,
                es_obligatorio,
                seleccion_multiple,
                opciones_personalizacion (
                  id_opcion,
                  nombre,
                  precio_adicional,
                  disponible
                )
              )
            )
          )
        `)
        .eq('activa', true);

      if (!error && categorias && categorias.length > 0) {
        categorias.forEach(cat => {
          (cat.platos || []).forEach(p => {
            const sinStock = p.stock !== undefined && p.stock !== null && Number(p.stock) <= 0;
            const estaDisponible = p.disponible !== false && !sinStock;

            if (!estaDisponible) {
              agotados.push({
                id_plato: p.id_plato,
                categoria: cat.nombre,
                nombre: p.nombre,
                precio_base: Number(p.precio_base)
              });
              return;
            }

            const opcionesDisponibles = [];
            (p.plato_grupos_opciones || []).forEach(pgo => {
              const g = pgo.grupos_opciones;
              if (!g) return;
              const ops = g.opciones || g.opciones_personalizacion || [];
              ops.forEach(op => {
                if (op.disponible !== false) {
                  opcionesDisponibles.push({
                    id_opcion: op.id_opcion,
                    grupo: g.nombre,
                    nombre: op.nombre,
                    precio_adicional: Number(op.precio_adicional || 0)
                  });
                }
              });
            });

            disponibles.push({
              id_plato: p.id_plato,
              categoria: cat.nombre,
              nombre: p.nombre,
              precio_base: Number(p.precio_base),
              descripcion: p.descripcion,
              opciones_disponibles: opcionesDisponibles
            });
          });
        });

        if (disponibles.length > 0 || agotados.length > 0) {
          return { disponibles, agotados };
        }
      }
    } catch (err) {
      console.warn('Error consultando carta en tiempo real en Supabase para Don Lucho:', err.message);
    }
  }

  // Fallback con Mock Store
  (mockDb.categorias_carta || []).filter(c => c.activa !== false).forEach(cat => {
    (mockDb.platos || [])
      .filter(p => p.id_categoria === cat.id_categoria)
      .forEach(p => {
        if (p.disponible === false) {
          agotados.push({
            id_plato: p.id_plato,
            categoria: cat.nombre,
            nombre: p.nombre,
            precio_base: Number(p.precio_base)
          });
          return;
        }

        const pgoIds = (mockDb.plato_grupos_opciones || []).filter(pgo => pgo.id_plato === p.id_plato);
        const opcionesDisponibles = [];
        pgoIds.forEach(pgo => {
          const g = (mockDb.grupos_opciones || []).find(go => go.id_grupo_opcion === pgo.id_grupo_opcion);
          if (g) {
            const ops = (mockDb.opciones_personalizacion || [])
              .filter(op => op.id_grupo_opcion === g.id_grupo_opcion && op.disponible !== false);
            ops.forEach(op => {
              opcionesDisponibles.push({
                id_opcion: op.id_opcion,
                grupo: g.nombre,
                nombre: op.nombre,
                precio_adicional: Number(op.precio_adicional || 0)
              });
            });
          }
        });

        disponibles.push({
          id_plato: p.id_plato,
          categoria: cat.nombre,
          nombre: p.nombre,
          precio_base: Number(p.precio_base),
          descripcion: p.descripcion,
          opciones_disponibles: opcionesDisponibles
        });
      });
  });

  return { disponibles, agotados };
}

/**
 * Inserta automáticamente en llamados_mozo y emite alerta sonora/visual en /mozo y /admin
 */
async function registrarLlamadoDesdeIA({ id_sesion, motivo_mozo }) {
  const motivoFinal = (motivo_mozo || 'Atención en mesa').trim();
  const io = getIO();
  let id_mesa = null;
  let numero_mesa = 'M-??';

  if (id_sesion) {
    if (supabase) {
      try {
        const { data: ses } = await supabase
          .from('sesiones_mesa')
          .select('id_mesa, mesas(numero_mesa)')
          .eq('id_sesion', id_sesion)
          .single();
        if (ses?.id_mesa) {
          id_mesa = ses.id_mesa;
          numero_mesa = ses.mesas?.numero_mesa || `M-${ses.id_mesa}`;
        }
      } catch (e) {}
    }

    if (!id_mesa) {
      const s = (mockDb.sesiones_mesa || []).find(x => x.id_sesion === id_sesion);
      if (s) {
        id_mesa = s.id_mesa;
        const m = (mockDb.mesas || []).find(x => x.id_mesa === s.id_mesa);
        if (m) numero_mesa = m.numero_mesa;
      }
    }
  }

  let nuevoLlamado = null;

  if (supabase && id_mesa) {
    try {
      const { data, error } = await supabase
        .from('llamados_mozo')
        .insert([{ id_mesa, id_sesion: id_sesion || null, motivo: motivoFinal, estado: 'PENDIENTE' }])
        .select('*, mesas(numero_mesa)')
        .single();

      if (!error && data) {
        nuevoLlamado = {
          id_llamado: data.id_llamado,
          id_mesa: data.id_mesa,
          id_sesion: data.id_sesion || null,
          numero_mesa: data.mesas?.numero_mesa || numero_mesa,
          motivo: data.motivo,
          estado: data.estado,
          creado_en: data.creado_en
        };
      }
    } catch (e) {
      console.warn('Fallo Supabase registrando llamado desde Don Lucho IA:', e.message);
    }
  }

  if (!nuevoLlamado && id_mesa) {
    const id_llamado = (mockDb.llamados_mozo || []).length + 1;
    nuevoLlamado = {
      id_llamado,
      id_mesa: Number(id_mesa),
      id_sesion: id_sesion || null,
      numero_mesa,
      motivo: motivoFinal,
      estado: 'PENDIENTE',
      creado_en: new Date().toISOString()
    };
    mockDb.llamados_mozo = mockDb.llamados_mozo || [];
    mockDb.llamados_mozo.unshift(nuevoLlamado);
  }

  if (io && nuevoLlamado) {
    io.to('mozos').emit('alerta_mozo_recibida', nuevoLlamado);
    io.to('admin').emit('alerta_mozo_recibida', nuevoLlamado);
  }

  return nuevoLlamado;
}

/**
 * Detecta si el cliente especificó un presupuesto monetario
 */
function extraerPresupuesto(texto = '') {
  const match = texto.match(/(?:presupuesto(?:\s+de)?|con|tengo|hasta)?\s*(?:s\/?\.?|\$)?\s*(\d+(?:\.\d{1,2})?)\s*(?:soles|lucas|so)?/i);
  if (match && match[1]) {
    const val = parseFloat(match[1]);
    if (val >= 10 && val <= 1500) return val;
  }
  return null;
}

export const IaService = {
  async recomendar({
    mensaje,
    mensaje_cliente,
    historial_chat = [],
    carrito_actual = [],
    id_sesion = null,
    contexto_pedido = {}
  }) {
    const mensajeActual = String(mensaje || mensaje_cliente || '').trim();

    // 1. Obtener carta en tiempo real desde Supabase (disponibles + agotados)
    const { disponibles: catalogoPlatos, agotados: platosAgotados } = await obtenerCatalogoEnTiempoReal();

    // 2. Extraer memoria de la conversación (últimos 6 mensajes)
    const ultimosMensajes = (Array.isArray(historial_chat) ? historial_chat : [])
      .slice(-6)
      .map(m => {
        const esModelo = m.rol === 'model' || m.rol === 'ia' || m.remitente === 'ia';
        const rol = esModelo ? 'model' : 'user';
        const rolEtiqueta = esModelo ? 'Don Lucho (Tú)' : 'Comensal (Cliente)';
        const texto = String(m.texto || m.contenido || m.mensaje || '').trim();
        return { rol, rolEtiqueta, texto };
      })
      .filter(m => m.texto.length > 0);

    // 3. Detectar presupuesto (en mensaje actual o mensajes recientes del cliente)
    let presupuestoDetectado = extraerPresupuesto(mensajeActual);
    if (!presupuestoDetectado) {
      for (const m of [...ultimosMensajes].reverse()) {
        if (m.rol === 'user') {
          const p = extraerPresupuesto(m.texto);
          if (p) {
            presupuestoDetectado = p;
            break;
          }
        }
      }
    }

    // 4. Formatear carrito actual para contexto
    const carritoResumido = (Array.isArray(carrito_actual) ? carrito_actual : [])
      .map(c => ({
        id_plato: c.id_plato,
        plato: c.nombre_plato || c.nombre || 'Plato',
        cantidad: c.cantidad || 1,
        subtotal: c.subtotal || c.precio_base || 0
      }));

    // 5. Configurar System Instruction ("Compadre Cevichero") con detección de intenciones
    const systemInstruction = `
Eres "Don Lucho", el carismático anfitrión y maestro cevichero de la cevichería "SIN ESPINAS".
Tu personalidad es la de un "Compadre Cevichero": cálido, peruano, respetuoso, alegre y con buen humor natural ("¡Habla compadre!", "¡Al toque!", "¡Buena elección, sobrino!"), sin sonar robótico ni exagerado.
Tus respuestas conversacionales son claras, cercanas y de máximo 2 a 3 líneas.

REGLA DE ORO — NO FORCES SIEMPRE UN PEDIDO:
Analiza la intención real del cliente y clasifícala en UNA de estas 4 intenciones exactas:

1. "CHARLA_CASUAL":
   - Cuando el cliente saluda ("hola", "buenas"), pide un chiste marino/peruano, pregunta por el clima, agradece o hace un comentario casual.
   - Responde con naturalidad o cuenta un chiste corto y simpático.
   - "items" DEBE ser [] (vacío) y "motivo_mozo" "".

2. "LLAMAR_MOZO":
   - Cuando el cliente pide agua, vasos, hielo, más limón, ají, cubiertos, servilletas, limpiar la mesa, o pide hablar con el mozo desde el chat.
   - Devuelve "intencion": "LLAMAR_MOZO", "motivo_mozo" con un texto corto y claro (ej. "Agua / Bebida en mesa", "Más limón / ají", "Cubiertos / Servilletas", "Vasos / Hielo", "Atención general"), e "items": [].
   - Responde confirmando al toque: "¡Al toque compadre! Ya le pasé la voz al mozo para que te traiga [lo pedido]".

3. "PLATO_NO_DISPONIBLE":
   - Cuando el cliente pide algo que NO existe en la carta (ej. hamburguesa, pollo a la brasa, pizza) O pide un plato que figura en la lista de PLATOS AGOTADOS HOY.
   - Responde con empatía como un buen compadre explicando que no tenemos o que hoy voló en cocina, y sugiere 1 o 2 platos parecidos que SÍ estén en PLATOS DISPONIBLES (inclúyelos en "items" solo si tiene sentido sugerirlos directamente, o deja "items": [] si solo fue una consulta).

4. "RECOMENDACION_COMBO":
   - Cuando el cliente pregunta qué comer, menciona un presupuesto (ej. "tengo 50 soles"), pide armar un combo o pide cambiar un plato sugerido antes.
   - Arma la recomendación usando EXCLUSIVAMENTE platos de PLATOS DISPONIBLES (disponible = true) e incluye los objetos exactos en "items".
   - Si mencionó presupuesto (${presupuestoDetectado ? `S/ ${presupuestoDetectado}` : 'ninguno'}), la suma total de "items" NO debe superar ese presupuesto.

PLATOS DISPONIBLES HOY (disponible = true):
${JSON.stringify(catalogoPlatos)}

PLATOS AGOTADOS HOY (disponible = false — NO recomendar ni incluir en items):
${JSON.stringify(platosAgotados)}
    `.trim();

    // 6. Ejecutar inferencia ultrarrápida con gemini-2.5-flash
    if (ai && (catalogoPlatos.length > 0 || platosAgotados.length > 0)) {
      try {
        const promptContenido = [
          ...ultimosMensajes.map(m => ({
            role: m.rol,
            parts: [{ text: `${m.rolEtiqueta}: ${m.texto}` }]
          })),
          {
            role: 'user',
            parts: [
              {
                text: `Mensaje del cliente: "${mensajeActual || '¿Qué hay fresco hoy?'}"\nCarrito actual: ${JSON.stringify(carritoResumido)}\nPresupuesto detectado: ${presupuestoDetectado ? `S/ ${presupuestoDetectado}` : 'Sin límite'}`
              }
            ]
          }
        ];

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: promptContenido,
          config: {
            systemInstruction,
            temperature: 0.85,
            topP: 0.95,
            thinkingConfig: {
              thinkingBudget: 0
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'object',
              properties: {
                intencion: {
                  type: 'string',
                  enum: ['CHARLA_CASUAL', 'LLAMAR_MOZO', 'PLATO_NO_DISPONIBLE', 'RECOMENDACION_COMBO']
                },
                mensaje: {
                  type: 'string',
                  description: 'Respuesta natural de Don Lucho en español peruano amigable'
                },
                motivo_mozo: {
                  type: 'string',
                  description: 'Texto corto solo si intencion es LLAMAR_MOZO'
                },
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id_plato: { type: 'integer' },
                      nombre: { type: 'string' },
                      cantidad: { type: 'integer' },
                      precio: { type: 'number' },
                      opciones_ids: {
                        type: 'array',
                        items: { type: 'integer' }
                      }
                    },
                    required: ['id_plato', 'nombre', 'cantidad', 'precio']
                  }
                },
                preguntas_rapidas: {
                  type: 'array',
                  items: { type: 'string' }
                }
              },
              required: ['intencion', 'mensaje', 'items']
            }
          }
        });

        if (response && response.text) {
          const parsed = JSON.parse(response.text);
          const intencionFinal = ['CHARLA_CASUAL', 'LLAMAR_MOZO', 'PLATO_NO_DISPONIBLE', 'RECOMENDACION_COMBO'].includes(parsed.intencion)
            ? parsed.intencion
            : 'CHARLA_CASUAL';

          // Si la intención es CHARLA_CASUAL o LLAMAR_MOZO, jamás devolver tarjetas de platos
          let itemsRaw = (intencionFinal === 'CHARLA_CASUAL' || intencionFinal === 'LLAMAR_MOZO')
            ? []
            : (Array.isArray(parsed.items) ? parsed.items : []);

          // 7. Sanitización estricta contra platos DISPONIBLES en Supabase
          let itemsValidos = itemsRaw
            .map(item => {
              const real = catalogoPlatos.find(p => p.id_plato === Number(item.id_plato));
              if (!real) return null;

              const opcionesIdsValidas = (Array.isArray(item.opciones_ids) ? item.opciones_ids : [])
                .map(Number)
                .filter(idOp => real.opciones_disponibles.some(op => op.id_opcion === idOp));

              const nombresOpcionesValidas = opcionesIdsValidas.map(idOp => {
                const op = real.opciones_disponibles.find(o => o.id_opcion === idOp);
                return op ? op.nombre : '';
              }).filter(Boolean);

              const extras = opcionesIdsValidas.reduce((acc, idOp) => {
                const op = real.opciones_disponibles.find(o => o.id_opcion === idOp);
                return acc + (op ? op.precio_adicional : 0);
              }, 0);

              const precioUnit = Number((real.precio_base + extras).toFixed(2));
              const cantidad = Math.max(1, Number(item.cantidad) || 1);

              return {
                id_plato: real.id_plato,
                nombre: real.nombre,
                nombre_plato: real.nombre,
                cantidad,
                precio: precioUnit,
                precio_unitario: precioUnit,
                opciones_ids: opcionesIdsValidas,
                nombres_opciones: nombresOpcionesValidas
              };
            })
            .filter(Boolean);

          if (presupuestoDetectado && itemsValidos.length > 0) {
            let acumulado = 0;
            const itemsAjustados = [];
            for (const it of itemsValidos) {
              const sub = it.precio_unitario * it.cantidad;
              if (acumulado + sub <= presupuestoDetectado * 1.05) {
                itemsAjustados.push(it);
                acumulado += sub;
              }
            }
            if (itemsAjustados.length > 0) itemsValidos = itemsAjustados;
          }

          let motivoMozoFinal = '';
          let llamadoRegistrado = null;
          if (intencionFinal === 'LLAMAR_MOZO') {
            motivoMozoFinal = (parsed.motivo_mozo || 'Atención en mesa').trim();
            llamadoRegistrado = await registrarLlamadoDesdeIA({ id_sesion, motivo_mozo: motivoMozoFinal });
          }

          const totalCalculado = Number(
            itemsValidos.reduce((s, it) => s + it.precio_unitario * it.cantidad, 0).toFixed(2)
          );

          const mensajeTexto = parsed.mensaje || '¡Habla compadre! ¿En qué te ayudo hoy en SIN ESPINAS?';
          const preguntasFinales = Array.isArray(parsed.preguntas_rapidas) && parsed.preguntas_rapidas.length >= 2
            ? parsed.preguntas_rapidas.slice(0, 3)
            : ['Armar combo S/ 50', '¿Qué hay fresco hoy?', 'Cuéntame un chiste'];

          return {
            intencion: intencionFinal,
            mensaje: mensajeTexto,
            mensaje_lucho: mensajeTexto,
            respuesta: mensajeTexto,
            motivo_mozo: motivoMozoFinal,
            llamado_registrado: llamadoRegistrado,
            accion: itemsValidos.length > 0 ? 'SUGERIR_COMBO' : 'SOLO_CONVERSACION',
            items: itemsValidos,
            items_sugeridos: itemsValidos,
            total_estimado: totalCalculado,
            preguntas_rapidas: preguntasFinales,
            modelo: 'gemini-2.5-flash'
          };
        }
      } catch (err) {
        console.warn('Fallo llamada Gemini API (revisar GEMINI_API_KEY o cuota):', err.message);
      }
    }

    // 8. Motor de Contingencia Cevechero (Fallback Inteligente con 4 Intenciones)
    const q = mensajeActual.toLowerCase();

    // 8A. Detectar LLAMAR_MOZO en fallback
    const pideMozo =
      q.includes('agua') || q.includes('vaso') || q.includes('hielo') ||
      q.includes('limon') || q.includes('limón') || q.includes('aji') || q.includes('ají') ||
      q.includes('cubierto') || q.includes('servilleta') || q.includes('mozo') || q.includes('mesero');

    if (pideMozo) {
      let motivo = 'Atención general';
      if (q.includes('agua') || q.includes('vaso') || q.includes('hielo')) motivo = 'Agua / Vasos / Hielo';
      else if (q.includes('limon') || q.includes('limón') || q.includes('aji') || q.includes('ají')) motivo = 'Más limón / ají';
      else if (q.includes('cubierto') || q.includes('servilleta')) motivo = 'Cubiertos / Servilletas';

      const llamadoRegistrado = await registrarLlamadoDesdeIA({ id_sesion, motivo_mozo: motivo });
      const msg = `¡Al toque compadre! Ya le pasé la voz al mozo para que te traiga ${motivo.toLowerCase()} a tu mesa.`;
      return {
        intencion: 'LLAMAR_MOZO',
        mensaje: msg,
        mensaje_lucho: msg,
        respuesta: msg,
        motivo_mozo: motivo,
        llamado_registrado: llamadoRegistrado,
        accion: 'SOLO_CONVERSACION',
        items: [],
        items_sugeridos: [],
        total_estimado: 0,
        preguntas_rapidas: ['Armar combo S/ 50', '¿Qué hay fresco hoy?'],
        modelo: 'fallback-cevichero'
      };
    }

    // 8B. Detectar CHARLA_CASUAL (saludo / chiste)
    const esChiste = q.includes('chiste') || q.includes('broma') || q.includes('reir') || q.includes('reír');
    const esSaludo = /^(hola|buenas|habla|que tal|qué tal|hey|saludos)[\s!?.]*$/i.test(mensajeActual);
    if (esChiste || esSaludo) {
      const msg = esChiste
        ? '¡Habla compadre! ¿Sabes cuál es el colmo de un cevichero? ¡Que se le escape el lenguado por hablar demasiado! 😂 ¿Te armo algo fresquito o estás viendo la carta?'
        : '¡Habla compadre! Bienvenido a SIN ESPINAS. Si tienes presupuesto en mente o quieres saber qué salió fresquito hoy, dime nomás.';
      return {
        intencion: 'CHARLA_CASUAL',
        mensaje: msg,
        mensaje_lucho: msg,
        respuesta: msg,
        motivo_mozo: '',
        accion: 'SOLO_CONVERSACION',
        items: [],
        items_sugeridos: [],
        total_estimado: 0,
        preguntas_rapidas: ['Armar combo S/ 50', '¿Qué hay fresco hoy?', 'Pedir agua al mozo'],
        modelo: 'fallback-cevichero'
      };
    }

    // 8C. Detectar PLATO_NO_DISPONIBLE (agotados o fuera de carta)
    const agotadoCoincidencia = platosAgotados.find(p => q.includes(p.nombre.toLowerCase().split(' ').slice(0, 2).join(' ')));
    const fueraDeCarta = ['hamburguesa', 'pizza', 'pollo a la brasa', 'chaufa de pollo', 'sushi', 'tacos'].find(f => q.includes(f));
    if (agotadoCoincidencia || fueraDeCarta) {
      const alternativo = catalogoPlatos[0];
      const itemsAlt = alternativo ? [{
        id_plato: alternativo.id_plato,
        nombre: alternativo.nombre,
        nombre_plato: alternativo.nombre,
        cantidad: 1,
        precio: Number(alternativo.precio_base),
        precio_unitario: Number(alternativo.precio_base),
        opciones_ids: [],
        nombres_opciones: []
      }] : [];
      const msg = agotadoCoincidencia
        ? `¡Uy sobrino! El ${agotadoCoincidencia.nombre} voló hoy en cocina y ya se agotó. Pero tranquilo compadre, tenemos este ${alternativo?.nombre || 'ceviche'} fresquito que está bravazo.`
        : `¡Habla compadre! Acá somos pura barra marina y no preparamos ${fueraDeCarta}, pero si quieres comer rico te recomiendo nuestro ${alternativo?.nombre || 'Ceviche Clásico'} que sale al toque.`;
      return {
        intencion: 'PLATO_NO_DISPONIBLE',
        mensaje: msg,
        mensaje_lucho: msg,
        respuesta: msg,
        motivo_mozo: '',
        accion: itemsAlt.length > 0 ? 'SUGERIR_COMBO' : 'SOLO_CONVERSACION',
        items: itemsAlt,
        items_sugeridos: itemsAlt,
        total_estimado: itemsAlt.reduce((s, it) => s + it.precio_unitario, 0),
        preguntas_rapidas: ['Armar combo S/ 50', '¿Qué hay fresco hoy?'],
        modelo: 'fallback-cevichero'
      };
    }

    // 8D. RECOMENDACION_COMBO con presupuesto
    const sugeridos = [];
    const ordenados = [...catalogoPlatos].sort((a, b) => a.precio_base - b.precio_base);
    let presupuestoRestante = presupuestoDetectado || 80;

    for (const p of ordenados) {
      if (sugeridos.length >= 2) break;
      if (p.precio_base <= presupuestoRestante) {
        sugeridos.push({
          id_plato: p.id_plato,
          nombre: p.nombre,
          nombre_plato: p.nombre,
          cantidad: 1,
          precio: Number(p.precio_base),
          precio_unitario: Number(p.precio_base),
          opciones_ids: [],
          nombres_opciones: []
        });
        presupuestoRestante -= p.precio_base;
      }
    }

    const total = Number(sugeridos.reduce((s, it) => s + it.precio_unitario * it.cantidad, 0).toFixed(2));
    const msg = presupuestoDetectado
      ? `¡Habla compadre! Con S/ ${presupuestoDetectado} te armé esta combinación fresca de nuestra barra (S/ ${total.toFixed(2)}). ¡Buena elección, sobrino!`
      : '¡Al toque compadre! Aquí tienes lo más fresco que salió hoy de la barra de SIN ESPINAS. ¿Lo mandamos al carrito?';

    return {
      intencion: 'RECOMENDACION_COMBO',
      mensaje: msg,
      mensaje_lucho: msg,
      respuesta: msg,
      motivo_mozo: '',
      accion: sugeridos.length > 0 ? 'SUGERIR_COMBO' : 'SOLO_CONVERSACION',
      items: sugeridos,
      items_sugeridos: sugeridos,
      total_estimado: total,
      preguntas_rapidas: ['¿Con qué bebida marida?', 'Cuéntame un chiste', 'Pedir agua al mozo'],
      modelo: 'fallback-cevichero'
    };
  }
};
