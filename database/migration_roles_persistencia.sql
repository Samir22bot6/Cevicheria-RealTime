-- ============================================================================
-- MIGRACIÓN: ROLES OPERATIVOS, PERSISTENCIA Y LLAMADOS DE MOZO EN TIEMPO REAL
-- PROYECTO: CEVICHERÍA "SIN ESPINAS"
-- EJECUTAR EN: Supabase SQL Editor
-- ============================================================================

-- 1. Asegurar roles completos en la tabla de usuarios
ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_check 
    CHECK (rol IN ('ADMIN', 'CAJERO', 'MOZO', 'COCINA_FRIA', 'COCINA_CALIENTE'));

-- 2. Agregar campo area_cocina en platos para enrutamiento directo KDS
ALTER TABLE platos ADD COLUMN IF NOT EXISTS area_cocina VARCHAR(20) DEFAULT 'FRIA';

-- Actualizar platos existentes según su estación
UPDATE platos SET area_cocina = 'FRIA' WHERE id_estacion = 1 OR area_cocina IS NULL;
UPDATE platos SET area_cocina = 'CALIENTE' WHERE id_estacion = 2;
UPDATE platos SET area_cocina = 'BAR' WHERE id_estacion = 3;

-- Añadir constraint de validación
ALTER TABLE platos DROP CONSTRAINT IF EXISTS platos_area_cocina_check;
ALTER TABLE platos ADD CONSTRAINT platos_area_cocina_check 
    CHECK (area_cocina IN ('FRIA', 'CALIENTE', 'BAR'));

-- 3. Tabla para registro y gestión de llamados al mozo en tiempo real
CREATE TABLE IF NOT EXISTS llamados_mozo (
    id_llamado      SERIAL PRIMARY KEY,
    id_mesa         INT NOT NULL REFERENCES mesas(id_mesa) ON UPDATE CASCADE ON DELETE CASCADE,
    id_sesion       UUID REFERENCES sesiones_mesa(id_sesion) ON UPDATE CASCADE ON DELETE SET NULL,
    motivo          VARCHAR(120) NOT NULL DEFAULT 'Atención en mesa',
    estado          VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE' 
                    CHECK (estado IN ('PENDIENTE', 'ATENDIDO', 'CANCELADO')),
    creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atendido_en     TIMESTAMPTZ
);

-- Índice para búsqueda de llamados pendientes
CREATE INDEX IF NOT EXISTS idx_llamados_mozo_pendientes ON llamados_mozo(estado, creado_en) WHERE estado = 'PENDIENTE';

-- 4. Campos adicionales en sesiones_mesa para gestión de caja y persistencia
ALTER TABLE sesiones_mesa ADD COLUMN IF NOT EXISTS estado_pago VARCHAR(20) DEFAULT 'PENDIENTE';
ALTER TABLE sesiones_mesa DROP CONSTRAINT IF EXISTS sesiones_mesa_estado_pago_check;
ALTER TABLE sesiones_mesa ADD CONSTRAINT sesiones_mesa_estado_pago_check 
    CHECK (estado_pago IN ('PENDIENTE', 'SOLICITADO', 'PAGADO'));

ALTER TABLE sesiones_mesa ADD COLUMN IF NOT EXISTS metodo_pago_preferido VARCHAR(25);

-- 5. Habilitar publicación Supabase Realtime en tablas críticas
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE pedidos;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE detalle_pedidos;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE llamados_mozo;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE sesiones_mesa;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- 6. Campo para permitir a administradores visualizar y gestionar contraseñas de personal
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS clave_visible VARCHAR(255);
UPDATE usuarios SET clave_visible = 'Admin123!' WHERE email = 'admin@cevicheria.com' AND clave_visible IS NULL;
UPDATE usuarios SET clave_visible = 'Cocina123!' WHERE email = 'cocina@cevicheria.com' AND clave_visible IS NULL;
