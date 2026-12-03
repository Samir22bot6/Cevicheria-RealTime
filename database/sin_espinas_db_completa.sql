-- ============================================================================
-- PROYECTO: "SIN ESPINAS" - SISTEMA WEB EN TIEMPO REAL PARA CEVICHERÍA (API REST + KDS + IA)
-- MOTOR: PostgreSQL 15+ / Supabase
-- NORMALIZACIÓN: Tercera Forma Normal (3FN) / Boyce-Codd (BCNF)
-- DESCRIPCIÓN: Script integral consolidado que contiene la estructura completa
--              de la base de datos (DDL), tipos, restricciones, índices de
--              alto rendimiento, vistas operativas, políticas RLS, publicación
--              Realtime y datos semilla para inicialización desde cero.
-- ============================================================================

-- Habilitar extensiones criptográficas requeridas para generación segura de UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 1. TABLA: usuarios (GESTIÓN DE PERSONAL, AUTENTICACIÓN Y ROLES RBAC)
-- MÓDULOS: Panel Administrativo, KDS Cocina Fría/Caliente, App Mozo, Caja
-- ============================================================================
DROP TABLE IF EXISTS usuarios CASCADE;
CREATE TABLE usuarios (
    id_usuario      SERIAL PRIMARY KEY,
    nombres         VARCHAR(100) NOT NULL,
    apellidos       VARCHAR(100) NOT NULL,
    email           VARCHAR(150) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    clave_visible   VARCHAR(255), -- Para auditoría y gestión administrativa interna
    rol             VARCHAR(30)  NOT NULL 
                    CHECK (rol IN ('ADMIN', 'CAJERO', 'MOZO', 'COCINA_FRIA', 'COCINA_CALIENTE')),
    activo          BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE usuarios IS 'Personal del restaurante con control de acceso basado en roles (RBAC)';
COMMENT ON COLUMN usuarios.rol IS 'Roles operativos permitidos: ADMIN, CAJERO, MOZO, COCINA_FRIA, COCINA_CALIENTE';

-- ============================================================================
-- 2. DISTRIBUCIÓN FÍSICA DEL LOCAL Y MESAS
-- MÓDULOS: Gestión de Salón (Admin/Mozos), Generación e Impresión de QR
-- ============================================================================
DROP TABLE IF EXISTS zonas CASCADE;
CREATE TABLE zonas (
    id_zona         SERIAL PRIMARY KEY,
    nombre          VARCHAR(60)  NOT NULL UNIQUE,
    descripcion     VARCHAR(200),
    activa          BOOLEAN      NOT NULL DEFAULT TRUE
);

COMMENT ON TABLE zonas IS 'Áreas físicas del restaurante (Salón Principal, Terraza, Barra Cevichera)';

DROP TABLE IF EXISTS mesas CASCADE;
CREATE TABLE mesas (
    id_mesa         SERIAL PRIMARY KEY,
    id_zona         INT          NOT NULL REFERENCES zonas(id_zona) ON UPDATE CASCADE ON DELETE RESTRICT,
    numero_mesa     VARCHAR(10)  NOT NULL UNIQUE,
    capacidad       SMALLINT     NOT NULL CHECK (capacidad > 0),
    codigo_qr_token UUID         NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    estado          VARCHAR(20)  NOT NULL DEFAULT 'LIBRE' 
                    CHECK (estado IN ('LIBRE', 'OCUPADA', 'CUENTA_SOLICITADA', 'POR_LIMPIAR', 'MANTENIMIENTO'))
);

COMMENT ON TABLE mesas IS 'Mesas físicas del restaurante con token criptográfico UUID para enlace QR';
COMMENT ON COLUMN mesas.codigo_qr_token IS 'Token seguro UUID embebido en el código QR para acceso de comensales';

-- ============================================================================
-- 3. TABLA: sesiones_mesa (SESIÓN ACTIVA Y CONTROL DE CONCURRENCIA EN MESA)
-- MÓDULOS: Cliente QR, Mozo Asignado, Control de Expiración (90 min), Caja
-- ============================================================================
DROP TABLE IF EXISTS sesiones_mesa CASCADE;
CREATE TABLE sesiones_mesa (
    id_sesion               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_mesa                 INT          NOT NULL REFERENCES mesas(id_mesa) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_mozo_asignado        INT          REFERENCES usuarios(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL,
    token_acceso_cliente    VARCHAR(128) NOT NULL UNIQUE,
    cantidad_comensales     SMALLINT     NOT NULL DEFAULT 1 CHECK (cantidad_comensales > 0),
    estado                  VARCHAR(20)  NOT NULL DEFAULT 'ABIERTA' 
                            CHECK (estado IN ('ABIERTA', 'CERRADA', 'CANCELADA')),
    estado_pago             VARCHAR(20)  NOT NULL DEFAULT 'PENDIENTE'
                            CHECK (estado_pago IN ('PENDIENTE', 'SOLICITADO', 'PAGADO')),
    metodo_pago_preferido   VARCHAR(25),
    abierta_en              TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    expira_en               TIMESTAMPTZ  NOT NULL DEFAULT (NOW() + INTERVAL '90 minutes'),
    cerrada_en              TIMESTAMPTZ
);

COMMENT ON TABLE sesiones_mesa IS 'Sesiones efímeras de consumo por mesa con temporizador y persistencia de comanda';

-- ============================================================================
-- 4. TABLA: llamados_mozo (SOLICITUDES DE ASISTENCIA EN TIEMPO REAL)
-- MÓDULOS: Cliente QR (Botón Flotante Mozo), Panel de Mozos / KDS Notificaciones
-- ============================================================================
DROP TABLE IF EXISTS llamados_mozo CASCADE;
CREATE TABLE llamados_mozo (
    id_llamado      SERIAL PRIMARY KEY,
    id_mesa         INT          NOT NULL REFERENCES mesas(id_mesa) ON UPDATE CASCADE ON DELETE CASCADE,
    id_sesion       UUID         REFERENCES sesiones_mesa(id_sesion) ON UPDATE CASCADE ON DELETE SET NULL,
    motivo          VARCHAR(120) NOT NULL DEFAULT 'Atención en mesa',
    estado          VARCHAR(20)  NOT NULL DEFAULT 'PENDIENTE' 
                    CHECK (estado IN ('PENDIENTE', 'ATENDIDO', 'CANCELADO')),
    creado_en       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    atendido_en     TIMESTAMPTZ
);

COMMENT ON TABLE llamados_mozo IS 'Llamados de mesa en tiempo real con motivo (cubiertos, tragos, cuenta, mozo)';

-- ============================================================================
-- 5. CARTA DIGITAL, ESTACIONES KDS Y PERSONALIZACIÓN DE PLATOS (3FN)
-- MÓDULOS: Carta Digital Móvil, Don Lucho IA, KDS Cocina Fría / Caliente
-- ============================================================================
DROP TABLE IF EXISTS estaciones_cocina CASCADE;
CREATE TABLE estaciones_cocina (
    id_estacion     SERIAL PRIMARY KEY,
    nombre          VARCHAR(50)  NOT NULL UNIQUE,
    descripcion     VARCHAR(150)
);

COMMENT ON TABLE estaciones_cocina IS 'Estaciones físicas de preparación (BARRA_FRIA, COCINA_CALIENTE, BAR_BEBIDAS)';

DROP TABLE IF EXISTS categorias_carta CASCADE;
CREATE TABLE categorias_carta (
    id_categoria        SERIAL PRIMARY KEY,
    nombre              VARCHAR(80)  NOT NULL UNIQUE,
    descripcion         VARCHAR(255),
    orden_visualizacion SMALLINT     NOT NULL DEFAULT 0,
    activa              BOOLEAN      NOT NULL DEFAULT TRUE
);

COMMENT ON TABLE categorias_carta IS 'Categorías de la carta marina (Ceviches, Tiraditos, Chicharrones, etc.)';

DROP TABLE IF EXISTS platos CASCADE;
CREATE TABLE platos (
    id_plato                 SERIAL PRIMARY KEY,
    id_categoria             INT            NOT NULL REFERENCES categorias_carta(id_categoria) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_estacion              INT            NOT NULL REFERENCES estaciones_cocina(id_estacion) ON UPDATE CASCADE ON DELETE RESTRICT,
    area_cocina              VARCHAR(20)    NOT NULL DEFAULT 'FRIA'
                             CHECK (area_cocina IN ('FRIA', 'CALIENTE', 'BAR')),
    nombre                   VARCHAR(120)   NOT NULL UNIQUE,
    descripcion              TEXT,
    precio_base              NUMERIC(10, 2) NOT NULL CHECK (precio_base >= 0),
    tiempo_prep_estimado_min SMALLINT       NOT NULL DEFAULT 10 CHECK (tiempo_prep_estimado_min > 0),
    imagen_url               VARCHAR(500),
    modelo_3d_url            VARCHAR(500),
    disponible               BOOLEAN        NOT NULL DEFAULT TRUE,
    stock                    INT            DEFAULT 50,
    es_recomendado_ia        BOOLEAN        NOT NULL DEFAULT FALSE,
    creado_en                TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE platos IS 'Catálogo de platos marinos con estación y área KDS de preparación';

-- Grupos de opciones (ej. Nivel de Ají, Tipo de Pescado, Guarniciones Extra)
DROP TABLE IF EXISTS grupos_opciones CASCADE;
CREATE TABLE grupos_opciones (
    id_grupo_opcion    SERIAL PRIMARY KEY,
    nombre             VARCHAR(80) NOT NULL UNIQUE,
    es_obligatorio     BOOLEAN     NOT NULL DEFAULT FALSE,
    seleccion_multiple BOOLEAN     NOT NULL DEFAULT FALSE
);

COMMENT ON TABLE grupos_opciones IS 'Grupos de personalización asociados a platos';

-- Opciones individuales dentro de cada grupo
DROP TABLE IF EXISTS opciones_personalizacion CASCADE;
CREATE TABLE opciones_personalizacion (
    id_opcion        SERIAL PRIMARY KEY,
    id_grupo_opcion  INT            NOT NULL REFERENCES grupos_opciones(id_grupo_opcion) ON UPDATE CASCADE ON DELETE CASCADE,
    nombre           VARCHAR(80)    NOT NULL,
    precio_adicional NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (precio_adicional >= 0),
    disponible       BOOLEAN        NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_grupo_opcion_nombre UNIQUE (id_grupo_opcion, nombre)
);

COMMENT ON TABLE opciones_personalizacion IS 'Opciones específicas con costo adicional configurable';

-- Relación muchos a muchos entre platos y grupos de opciones
DROP TABLE IF EXISTS plato_grupos_opciones CASCADE;
CREATE TABLE plato_grupos_opciones (
    id_plato        INT NOT NULL REFERENCES platos(id_plato) ON UPDATE CASCADE ON DELETE CASCADE,
    id_grupo_opcion INT NOT NULL REFERENCES grupos_opciones(id_grupo_opcion) ON UPDATE CASCADE ON DELETE CASCADE,
    PRIMARY KEY (id_plato, id_grupo_opcion)
);

-- ============================================================================
-- 6. PEDIDOS EN TIEMPO REAL Y DETALLE DE CONSUMO
-- MÓDULOS: Comensal Móvil, KDS Barra Fría / Cocina Caliente, Tickets de Caja
-- ============================================================================
DROP TABLE IF EXISTS pedidos CASCADE;
CREATE TABLE pedidos (
    id_pedido          SERIAL PRIMARY KEY,
    id_sesion          UUID        NOT NULL REFERENCES sesiones_mesa(id_sesion) ON UPDATE CASCADE ON DELETE RESTRICT,
    numero_ticket      VARCHAR(20) NOT NULL UNIQUE,
    origen             VARCHAR(15) NOT NULL DEFAULT 'QR_CLIENTE' CHECK (origen IN ('QR_CLIENTE', 'MOZO_APP')),
    estado             VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE_PAGO' 
                       CHECK (estado IN ('PENDIENTE_PAGO', 'RECIBIDO', 'PENDIENTE', 'EN_PREPARACION', 'LISTO', 'ENTREGADO', 'CANCELADO')),
    notas_generales    TEXT,
    creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    hora_confirmacion  TIMESTAMPTZ,
    iniciado_cocina_en TIMESTAMPTZ,
    listo_en           TIMESTAMPTZ,
    entregado_en       TIMESTAMPTZ
);

COMMENT ON TABLE pedidos IS 'Comandas de comensales o mozos vinculadas a la sesión de mesa activa';

DROP TABLE IF EXISTS detalle_pedidos CASCADE;
CREATE TABLE detalle_pedidos (
    id_detalle                SERIAL PRIMARY KEY,
    id_pedido                 INT            NOT NULL REFERENCES pedidos(id_pedido) ON UPDATE CASCADE ON DELETE CASCADE,
    id_plato                  INT            NOT NULL REFERENCES platos(id_plato) ON UPDATE CASCADE ON DELETE RESTRICT,
    cantidad                  SMALLINT       NOT NULL CHECK (cantidad > 0),
    precio_unitario_historico NUMERIC(10, 2) NOT NULL CHECK (precio_unitario_historico >= 0),
    subtotal_base             NUMERIC(10, 2) GENERATED ALWAYS AS (cantidad * precio_unitario_historico) STORED,
    estado_estacion           VARCHAR(20)    NOT NULL DEFAULT 'PENDIENTE' 
                              CHECK (estado_estacion IN ('PENDIENTE', 'PREPARANDO', 'LISTO', 'ENTREGADO', 'CANCELADO')),
    observaciones_item        VARCHAR(255)
);

COMMENT ON TABLE detalle_pedidos IS 'Ítems individuales de la comanda con precio congelado en el tiempo y estado KDS independiente';

DROP TABLE IF EXISTS detalle_pedido_opciones CASCADE;
CREATE TABLE detalle_pedido_opciones (
    id_detalle                 INT            NOT NULL REFERENCES detalle_pedidos(id_detalle) ON UPDATE CASCADE ON DELETE CASCADE,
    id_opcion                  INT            NOT NULL REFERENCES opciones_personalizacion(id_opcion) ON UPDATE CASCADE ON DELETE RESTRICT,
    precio_adicional_historico NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (precio_adicional_historico >= 0),
    PRIMARY KEY (id_detalle, id_opcion)
);

COMMENT ON TABLE detalle_pedido_opciones IS 'Personalizaciones seleccionadas por ítem con precio adicional congelado';

-- ============================================================================
-- 7. TABLA: pagos (TRANSACCIONES FINANCIERAS Y CIERRE DE CUENTA)
-- MÓDULOS: Mercado Pago, Pasarela Demo, Billeteras Digitales (Yape/Plin), Caja
-- ============================================================================
DROP TABLE IF EXISTS pagos CASCADE;
CREATE TABLE pagos (
    id_pago             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_sesion           UUID           NOT NULL REFERENCES sesiones_mesa(id_sesion) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_cajero           INT            REFERENCES usuarios(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL,
    metodo_pago         VARCHAR(25)    NOT NULL 
                        CHECK (metodo_pago IN ('TARJETA_ONLINE', 'YAPE', 'PLIN', 'POS_FISICO', 'EFECTIVO')),
    monto               NUMERIC(10, 2) NOT NULL CHECK (monto > 0),
    propina             NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (propina >= 0),
    estado              VARCHAR(20)    NOT NULL DEFAULT 'PENDIENTE' 
                        CHECK (estado IN ('PENDIENTE', 'COMPLETADO', 'FALLIDO', 'REEMBOLSADO')),
    referencia_pasarela VARCHAR(120),
    pagado_en           TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE pagos IS 'Registro inmutable de transacciones de pago asociadas a la sesión de mesa';

-- ============================================================================
-- 8. TABLA: resenas_experiencia (FEEDBACK LOOP Y REPUTACIÓN GOOGLE)
-- MÓDULOS: Comensal Móvil (Post-Pago), Panel Admin (Métricas de Satisfacción)
-- ============================================================================
DROP TABLE IF EXISTS resenas_experiencia CASCADE;
CREATE TABLE resenas_experiencia (
    id_resena         SERIAL PRIMARY KEY,
    id_sesion         UUID        NOT NULL UNIQUE REFERENCES sesiones_mesa(id_sesion) ON UPDATE CASCADE ON DELETE CASCADE,
    calificacion      SMALLINT    NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
    comentario        TEXT,
    redirigido_google BOOLEAN     NOT NULL DEFAULT FALSE,
    creado_en         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE resenas_experiencia IS 'Filtro inteligente de reputación: 4-5 estrellas redirigen a Google Maps, 1-3 alertan a gerencia';

-- ============================================================================
-- 9. ÍNDICES DE ALTO RENDIMIENTO (OPTIMIZACIÓN PARA CONSULTAS REALTIME)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_sesiones_mesa_activa      ON sesiones_mesa(id_mesa) WHERE estado = 'ABIERTA';
CREATE INDEX IF NOT EXISTS idx_pedidos_sesion            ON pedidos(id_sesion);
CREATE INDEX IF NOT EXISTS idx_pedidos_estado_tiempo     ON pedidos(estado, creado_en);
CREATE INDEX IF NOT EXISTS idx_detalle_estado_estacion   ON detalle_pedidos(estado_estacion);
CREATE INDEX IF NOT EXISTS idx_platos_categoria          ON platos(id_categoria) WHERE disponible = TRUE;
CREATE INDEX IF NOT EXISTS idx_platos_area               ON platos(area_cocina);
CREATE INDEX IF NOT EXISTS idx_pagos_sesion              ON pagos(id_sesion);
CREATE INDEX IF NOT EXISTS idx_llamados_mozo_pendientes  ON llamados_mozo(estado, creado_en) WHERE estado = 'PENDIENTE';

-- ============================================================================
-- 10. VISTAS DEL SISTEMA (KDS MULTI-ESTACIÓN Y BALANCE DE CUENTAS)
-- ============================================================================

-- Vista 1: KDS Cocina dividida por estaciones (Fría, Caliente, Bar)
CREATE OR REPLACE VIEW vw_kds_cocina AS
SELECT 
    dp.id_detalle,
    p.id_pedido,
    p.numero_ticket,
    m.numero_mesa,
    ec.nombre AS estacion,
    pl.area_cocina,
    pl.nombre AS plato,
    dp.cantidad,
    dp.estado_estacion,
    dp.observaciones_item,
    COALESCE(STRING_AGG(op.nombre, ', '), 'Estándar') AS personalizaciones,
    p.creado_en AS hora_pedido,
    EXTRACT(EPOCH FROM (NOW() - p.creado_en))::INT / 60 AS minutos_espera
FROM detalle_pedidos dp
JOIN pedidos p ON dp.id_pedido = p.id_pedido
JOIN sesiones_mesa sm ON p.id_sesion = sm.id_sesion
JOIN mesas m ON sm.id_mesa = m.id_mesa
JOIN platos pl ON dp.id_plato = pl.id_plato
JOIN estaciones_cocina ec ON pl.id_estacion = ec.id_estacion
LEFT JOIN detalle_pedido_opciones dpo ON dp.id_detalle = dpo.id_detalle
LEFT JOIN opciones_personalizacion op ON dpo.id_opcion = op.id_opcion
WHERE dp.estado_estacion IN ('PENDIENTE', 'PREPARANDO', 'LISTO')
  AND p.estado NOT IN ('PENDIENTE_PAGO', 'CANCELADO', 'ENTREGADO')
GROUP BY dp.id_detalle, p.id_pedido, p.numero_ticket, m.numero_mesa, 
         ec.nombre, pl.area_cocina, pl.nombre, dp.cantidad, dp.estado_estacion, 
         dp.observaciones_item, p.creado_en
ORDER BY p.creado_en ASC;

-- Vista 2: Balance consolidado en tiempo real de consumos y saldos por sesión
CREATE OR REPLACE VIEW vw_cuenta_sesion AS
WITH consumo AS (
    SELECT 
        p.id_sesion,
        COALESCE(SUM(
            dp.subtotal_base + (dp.cantidad * COALESCE(ext.total_extras, 0))
        ), 0) AS total_consumido
    FROM pedidos p
    JOIN detalle_pedidos dp ON p.id_pedido = dp.id_pedido
    LEFT JOIN (
        SELECT id_detalle, SUM(precio_adicional_historico) AS total_extras
        FROM detalle_pedido_opciones
        GROUP BY id_detalle
    ) ext ON dp.id_detalle = ext.id_detalle
    WHERE p.estado <> 'CANCELADO' AND dp.estado_estacion <> 'CANCELADO'
    GROUP BY p.id_sesion
),
abonado AS (
    SELECT 
        id_sesion,
        COALESCE(SUM(monto), 0) AS total_pagado
    FROM pagos
    WHERE estado = 'COMPLETADO'
    GROUP BY id_sesion
)
SELECT 
    sm.id_sesion,
    m.numero_mesa,
    sm.estado AS estado_sesion,
    sm.estado_pago,
    COALESCE(c.total_consumido, 0.00) AS total_consumido,
    COALESCE(a.total_pagado, 0.00)    AS total_pagado,
    (COALESCE(c.total_consumido, 0.00) - COALESCE(a.total_pagado, 0.00)) AS saldo_pendiente
FROM sesiones_mesa sm
JOIN mesas m ON sm.id_mesa = m.id_mesa
LEFT JOIN consumo c ON sm.id_sesion = c.id_sesion
LEFT JOIN abonado a ON sm.id_sesion = a.id_sesion;

-- ============================================================================
-- 11. HABILITAR PUBLICACIÓN SUPABASE REALTIME (WEBSOCKETS DE BASE DE DATOS)
-- ============================================================================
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

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE platos;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- ============================================================================
-- 12. SEGURIDAD Y POLÍTICAS ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE sesiones_mesa ENABLE ROW LEVEL SECURITY;
ALTER TABLE pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE detalle_pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE llamados_mozo ENABLE ROW LEVEL SECURITY;
ALTER TABLE pagos ENABLE ROW LEVEL SECURITY;
ALTER TABLE resenas_experiencia ENABLE ROW LEVEL SECURITY;

-- Políticas de lectura y actualización controlada para catálogo y mesas
ALTER TABLE platos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura pública de platos disponibles" ON platos;
CREATE POLICY "Lectura pública de platos" ON platos 
    FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "Actualización de disponibilidad de platos" ON platos;
CREATE POLICY "Actualización de disponibilidad de platos" ON platos 
    FOR UPDATE USING (TRUE) WITH CHECK (TRUE);

ALTER TABLE categorias_carta ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lectura pública de categorías activas" ON categorias_carta 
    FOR SELECT USING (activa = TRUE);

ALTER TABLE mesas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lectura pública de mesas para clientes QR" ON mesas 
    FOR SELECT USING (TRUE);

-- Políticas para sesiones y comensales
CREATE POLICY "Acceso a sesión de mesa por ID" ON sesiones_mesa
    FOR ALL USING (TRUE);

CREATE POLICY "Acceso a pedidos de mesa" ON pedidos
    FOR ALL USING (TRUE);

CREATE POLICY "Acceso a detalle de pedidos" ON detalle_pedidos
    FOR ALL USING (TRUE);

CREATE POLICY "Acceso a llamados de mozo" ON llamados_mozo
    FOR ALL USING (TRUE);

CREATE POLICY "Registro de pagos" ON pagos
    FOR ALL USING (TRUE);

CREATE POLICY "Registro de reseñas" ON resenas_experiencia
    FOR ALL USING (TRUE);

-- ============================================================================
-- 13. DATOS SEMILLA (SEED DATA REALISTA PARA CEVICHERÍA "SIN ESPINAS")
-- ============================================================================

-- Personal con roles operativos y contraseñas hasheadas (bcrypt)
INSERT INTO usuarios (nombres, apellidos, email, password_hash, clave_visible, rol) VALUES
('Administrador', 'Principal', 'admin@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Admin123!', 'ADMIN'),
('Chef Carlos', 'Barra Fría', 'cocina@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Cocina123!', 'COCINA_FRIA'),
('Chef Marcos', 'Cocina Caliente', 'caliente@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Caliente123!', 'COCINA_CALIENTE'),
('Samir', 'Hurtado', 'mozo@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Mozo123!', 'MOZO'),
('Frank', 'Hurtado', 'frank@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Frank123!', 'MOZO'),
('Valeria', 'Cajera', 'caja@cevicheria.com', '$2a$10$wTqK/j5p97Z1c2R2m7g8UeC1d/Q5g0kM9n8b7v6c5x4z3a2s1d0f', 'Caja123!', 'CAJERO')
ON CONFLICT (email) DO NOTHING;

-- Zonas
INSERT INTO zonas (nombre, descripcion) VALUES
('Salón Principal', 'Área central climatizada con vista al muelle'),
('Terraza Marina', 'Espacio abierto al aire libre con brisa marina'),
('Barra Cevichera', 'Área rápida frente a la estación de corte frío')
ON CONFLICT (nombre) DO NOTHING;

-- Mesas
INSERT INTO mesas (id_zona, numero_mesa, capacidad) VALUES
(1, 'M-01', 4),
(1, 'M-02', 4),
(1, 'M-03', 6),
(2, 'M-07', 4),
(3, 'B-01', 2)
ON CONFLICT (numero_mesa) DO NOTHING;

-- Estaciones KDS
INSERT INTO estaciones_cocina (nombre, descripcion) VALUES
('BARRA_FRIA', 'Estación de ceviches, tiraditos, causas y leches de tigre'),
('COCINA_CALIENTE', 'Estación de chicharrones, jaleas, arroces con mariscos y parihuelas'),
('BAR_BEBIDAS', 'Estación de coctelería marina, refrescos naturales y cervezas')
ON CONFLICT (nombre) DO NOTHING;

-- Categorías
INSERT INTO categorias_carta (nombre, descripcion, orden_visualizacion) VALUES
('Ceviches', 'Elaborados al momento con pesca artesanal fresca del día', 1),
('Tiraditos', 'Finas láminas de pescado en emulsiones cítricas de ají amarillo y rocoto', 2),
('Chicharrones y Jaleas', 'Crocantes delicias marinas fritas con yuca dorada y sarza criolla', 3),
('Rondas Marinas', 'Platos combinados generosos para compartir en grupo', 4),
('Bebidas', 'Chicha morada tradicional, limonadas y chilcanos marinos', 5)
ON CONFLICT (nombre) DO NOTHING;

-- Platos marinos
INSERT INTO platos (id_categoria, id_estacion, area_cocina, nombre, descripcion, precio_base, tiempo_prep_estimado_min, es_recomendado_ia) VALUES
(1, 1, 'FRIA', 'Ceviche Clásico de Pescado', 'Cubos de pesca fresca del día marinados en limón sutil, cebolla roja, cilantro y ají limo, con camote glaseado y choclo tierno.', 34.00, 8, TRUE),
(1, 1, 'FRIA', 'Ceviche Mixto Carretillero', 'Pesca del día, pulpo, calamar y langostinos coronado con chicharrón de pota crocante.', 38.00, 10, TRUE),
(1, 1, 'FRIA', 'Ceviche Simple', 'Pescado fresco, chicharrón de calamar, papas y leche de tigre tradicional.', 32.00, 8, FALSE),
(2, 1, 'FRIA', 'Tiradito al Ají Amarillo', 'Láminas de corvina fresca en crema sedosa de ají amarillo, choclo desgranado y canchita chulpi.', 32.00, 7, FALSE),
(3, 2, 'CALIENTE', 'Jalea Mixta Familiar', 'Generosa fritura de trozos de pescado y mariscos sobre yucas doradas, con sarza criolla y crema tártara casera.', 52.00, 15, TRUE),
(3, 2, 'CALIENTE', 'Chicharrón de Calamar', 'Aros de calamar crocantes marinados en salsa secreta con yucas fritas.', 36.00, 12, FALSE),
(4, 2, 'CALIENTE', 'Ronda Marina Tres Regiones', 'Trilogía ganadora: Ceviche clásico + Arroz con mariscos a la norteña + Chicharrón de pescado para 3 personas.', 68.00, 18, TRUE),
(5, 3, 'BAR', 'Jarra de Chicha Morada (1L)', 'Maíz morado hervido con piña, manzana, canela, clavo de olor y toque de limón sutil.', 16.00, 3, FALSE),
(5, 3, 'BAR', 'Chilcano Clásico de Pisco', 'Pisco quebranta, ginger ale, gotas de amargo de angostura y zumo de limón.', 18.00, 4, FALSE)
ON CONFLICT (nombre) DO NOTHING;

-- Grupos de opciones y personalizaciones
INSERT INTO grupos_opciones (nombre, es_obligatorio, seleccion_multiple) VALUES
('Nivel de Ají', TRUE, FALSE),
('Tipo de Pescado', TRUE, FALSE),
('Guarniciones Extra', FALSE, TRUE)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO opciones_personalizacion (id_grupo_opcion, nombre, precio_adicional) VALUES
(1, 'Sin Ají', 0.00),
(1, 'Ají Suave (Poco Picante)', 0.00),
(1, 'Picante Moderado', 0.00),
(1, 'Bien Picante (Punto Cevichero)', 0.00),
(2, 'Pesca del Día (Corvina / Lenguado)', 0.00),
(2, 'Pescado Bonito', -2.00),
(3, 'Canchita Serrana Extra', 2.00),
(3, 'Camote Glaseado Adicional', 3.00),
(3, 'Porción de Choclo Desgranado', 2.50)
ON CONFLICT ON CONSTRAINT uq_grupo_opcion_nombre DO NOTHING;

-- Asociar grupos de opciones con los ceviches
INSERT INTO plato_grupos_opciones (id_plato, id_grupo_opcion)
SELECT p.id_plato, g.id_grupo_opcion
FROM platos p, grupos_opciones g
WHERE p.nombre LIKE 'Ceviche%'
ON CONFLICT DO NOTHING;

-- Fin del script consolidado
