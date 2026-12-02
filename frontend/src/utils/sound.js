let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Desbloquea el contexto de audio del navegador tras interacción del usuario.
 */
export function desbloquearAudio() {
  const ctx = getAudioContext();
  return Boolean(ctx);
}

/**
 * Reproduce un timbre/campana de restaurante usando Web Audio API (sin archivos MP3 externos).
 * @param {'alerta'|'listo'} tipo
 */
export function reproducirCampanaRestaurante(tipo = 'alerta') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const now = ctx.currentTime;

    const tocarNota = (frecuencia, inicio, duracion, volumen = 0.35, onda = 'triangle') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = onda;
      osc.frequency.setValueAtTime(frecuencia, inicio);

      gain.gain.setValueAtTime(0.001, inicio);
      gain.gain.exponentialRampToValueAtTime(volumen, inicio + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, inicio + duracion);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(inicio);
      osc.stop(inicio + duracion + 0.02);
    };

    if (tipo === 'listo') {
      // Campana clásica de barra de cocina (ding-ding agudo)
      tocarNota(1046.5, now, 0.38, 0.32, 'triangle'); // C6
      tocarNota(1318.5, now + 0.14, 0.45, 0.35, 'triangle'); // E6
    } else {
      // Timbre de llamado de mesa (doble toque claro y amigable)
      tocarNota(880, now, 0.28, 0.35, 'triangle'); // A5
      tocarNota(1174.66, now + 0.13, 0.45, 0.4, 'sine'); // D6
      tocarNota(1760, now + 0.13, 0.3, 0.12, 'sine'); // armónico brillante
    }

    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Formatea el tiempo transcurrido desde una fecha ISO (ej. "Hace 20s", "Hace 2m").
 */
export function formatearTiempoTranscurrido(fechaISO, ahoraMs = Date.now()) {
  if (!fechaISO) return 'Ahora';
  const diffSeg = Math.max(0, Math.floor((ahoraMs - new Date(fechaISO).getTime()) / 1000));
  if (diffSeg < 60) return `Hace ${diffSeg}s`;
  const mins = Math.floor(diffSeg / 60);
  if (mins < 60) return `Hace ${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `Hace ${hrs}h ${mins % 60}m`;
}
