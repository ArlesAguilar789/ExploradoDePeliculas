-- ============================================================================
-- Big Cinema - Esquema relacional para PostgreSQL
-- Base de datos dedicada: bigcinema
-- Crear previamente (si no existe): CREATE DATABASE bigcinema;
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS unaccent;

DROP VIEW IF EXISTS vw_obras_resumen;
DROP TABLE IF EXISTS membresias;
DROP TABLE IF EXISTS compras;
DROP TABLE IF EXISTS planes;
DROP TABLE IF EXISTS resenas;
DROP TABLE IF EXISTS favoritos;
DROP TABLE IF EXISTS sesiones;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS trailers;
DROP TABLE IF EXISTS obras;
DROP TABLE IF EXISTS generos;

CREATE TABLE generos (
    genero_id   SERIAL       PRIMARY KEY,
    nombre      VARCHAR(60)  NOT NULL,
    CONSTRAINT uq_generos_nombre UNIQUE (nombre)
);

CREATE TABLE obras (
    obra_id               INTEGER       PRIMARY KEY,
    titulo                VARCHAR(150)  NOT NULL,
    tipo                  VARCHAR(10)   NOT NULL,
    genero_id             INTEGER       NOT NULL,
    anio                  SMALLINT      NOT NULL,
    duracion              VARCHAR(40)   NOT NULL,
    director              VARCHAR(150)  NOT NULL,
    clasificacion         VARCHAR(10)   NOT NULL,
    calificacion_critica  NUMERIC(3,1)  NOT NULL,
    imagen                VARCHAR(200)  NOT NULL,
    destacado             BOOLEAN       NOT NULL DEFAULT FALSE,
    sinopsis              TEXT          NOT NULL,
    precio                NUMERIC(8,2)  NOT NULL,
    CONSTRAINT fk_obras_generos FOREIGN KEY (genero_id) REFERENCES generos (genero_id),
    CONSTRAINT ck_obras_tipo CHECK (tipo IN ('Película', 'Serie')),
    CONSTRAINT ck_obras_calificacion CHECK (calificacion_critica BETWEEN 0 AND 10),
    CONSTRAINT ck_obras_precio CHECK (precio >= 0)
);

CREATE INDEX ix_obras_genero ON obras (genero_id);
CREATE INDEX ix_obras_tipo ON obras (tipo);

CREATE TABLE trailers (
    trailer_id       SERIAL        PRIMARY KEY,
    obra_id          INTEGER       NOT NULL,
    numero           SMALLINT      NOT NULL,
    etiqueta         VARCHAR(60)   NOT NULL,
    subtitulo        VARCHAR(120)  NOT NULL,
    anio             SMALLINT      NOT NULL,
    episodios        VARCHAR(40)   NOT NULL,
    youtube_id       VARCHAR(20)   NOT NULL,
    inicio_segundos  INTEGER       NOT NULL DEFAULT 0,
    descripcion      VARCHAR(500)  NULL,
    CONSTRAINT fk_trailers_obras FOREIGN KEY (obra_id) REFERENCES obras (obra_id) ON DELETE CASCADE,
    CONSTRAINT uq_trailers_obra_numero UNIQUE (obra_id, numero)
);

CREATE TABLE usuarios (
    usuario_id       SERIAL        PRIMARY KEY,
    nombre           VARCHAR(80)   NOT NULL,
    correo           VARCHAR(120)  NOT NULL,
    contrasena_hash  VARCHAR(200)  NOT NULL,
    recuperacion_hash CHAR(64),
    recuperacion_expira TIMESTAMPTZ,
    fecha_registro   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_usuarios_correo UNIQUE (correo)
);

CREATE TABLE sesiones (
    sesion_id         SERIAL       PRIMARY KEY,
    usuario_id        INTEGER      NOT NULL,
    token_hash        CHAR(64)     NOT NULL,
    fecha_creacion    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    fecha_expiracion  TIMESTAMPTZ  NOT NULL,
    CONSTRAINT fk_sesiones_usuarios FOREIGN KEY (usuario_id) REFERENCES usuarios (usuario_id) ON DELETE CASCADE,
    CONSTRAINT uq_sesiones_token UNIQUE (token_hash)
);

CREATE INDEX ix_sesiones_usuario ON sesiones (usuario_id);

CREATE TABLE favoritos (
    usuario_id      INTEGER      NOT NULL,
    obra_id         INTEGER      NOT NULL,
    fecha_agregado  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT pk_favoritos PRIMARY KEY (usuario_id, obra_id),
    CONSTRAINT fk_favoritos_usuarios FOREIGN KEY (usuario_id) REFERENCES usuarios (usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_favoritos_obras FOREIGN KEY (obra_id) REFERENCES obras (obra_id) ON DELETE CASCADE
);

CREATE TABLE resenas (
    resena_id            SERIAL         PRIMARY KEY,
    usuario_id           INTEGER        NOT NULL,
    obra_id              INTEGER        NOT NULL,
    puntuacion           SMALLINT       NOT NULL,
    comentario           VARCHAR(1000)  NOT NULL,
    fecha_creacion       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    fecha_actualizacion  TIMESTAMPTZ    NULL,
    CONSTRAINT fk_resenas_usuarios FOREIGN KEY (usuario_id) REFERENCES usuarios (usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_resenas_obras FOREIGN KEY (obra_id) REFERENCES obras (obra_id) ON DELETE CASCADE,
    CONSTRAINT uq_resenas_usuario_obra UNIQUE (usuario_id, obra_id),
    CONSTRAINT ck_resenas_puntuacion CHECK (puntuacion BETWEEN 1 AND 5)
);

CREATE INDEX ix_resenas_obra ON resenas (obra_id);

CREATE TABLE planes (
    plan_id        SERIAL        PRIMARY KEY,
    nombre         VARCHAR(30)   NOT NULL,
    precio         NUMERIC(8,2)  NOT NULL,
    duracion_dias  INTEGER       NOT NULL,
    descripcion    VARCHAR(200)  NOT NULL,
    CONSTRAINT uq_planes_nombre UNIQUE (nombre),
    CONSTRAINT ck_planes_precio CHECK (precio > 0),
    CONSTRAINT ck_planes_duracion CHECK (duracion_dias > 0)
);

CREATE TABLE compras (
    compra_id     SERIAL        PRIMARY KEY,
    usuario_id    INTEGER       NOT NULL,
    tipo_compra   VARCHAR(12)   NOT NULL,
    obra_id       INTEGER       NULL,
    plan_id       INTEGER       NULL,
    monto         NUMERIC(8,2)  NOT NULL,
    metodo_pago   VARCHAR(30)   NOT NULL,
    referencia    CHAR(12)      NOT NULL,
    fecha_compra  TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT fk_compras_usuarios FOREIGN KEY (usuario_id) REFERENCES usuarios (usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_compras_obras FOREIGN KEY (obra_id) REFERENCES obras (obra_id),
    CONSTRAINT fk_compras_planes FOREIGN KEY (plan_id) REFERENCES planes (plan_id),
    CONSTRAINT uq_compras_referencia UNIQUE (referencia),
    CONSTRAINT ck_compras_tipo CHECK (
        (tipo_compra = 'Individual' AND obra_id IS NOT NULL AND plan_id IS NULL) OR
        (tipo_compra = 'Membresia' AND plan_id IS NOT NULL AND obra_id IS NULL)
    ),
    CONSTRAINT ck_compras_monto CHECK (monto >= 0)
);

CREATE INDEX ix_compras_usuario ON compras (usuario_id, fecha_compra DESC);

CREATE TABLE membresias (
    membresia_id  SERIAL       PRIMARY KEY,
    usuario_id    INTEGER      NOT NULL,
    plan_id       INTEGER      NOT NULL,
    compra_id     INTEGER      NOT NULL,
    fecha_inicio  TIMESTAMPTZ  NOT NULL,
    fecha_fin     TIMESTAMPTZ  NOT NULL,
    CONSTRAINT fk_membresias_usuarios FOREIGN KEY (usuario_id) REFERENCES usuarios (usuario_id) ON DELETE CASCADE,
    CONSTRAINT fk_membresias_planes FOREIGN KEY (plan_id) REFERENCES planes (plan_id),
    CONSTRAINT fk_membresias_compras FOREIGN KEY (compra_id) REFERENCES compras (compra_id) ON DELETE CASCADE,
    CONSTRAINT uq_membresias_compra UNIQUE (compra_id),
    CONSTRAINT ck_membresias_fechas CHECK (fecha_fin > fecha_inicio)
);

CREATE INDEX ix_membresias_usuario ON membresias (usuario_id, fecha_fin DESC);

CREATE VIEW vw_obras_resumen AS
SELECT
    o.obra_id,
    o.titulo,
    o.tipo,
    g.nombre AS genero,
    o.anio,
    o.duracion,
    o.director,
    o.clasificacion,
    o.calificacion_critica,
    o.imagen,
    o.destacado,
    o.sinopsis,
    o.precio,
    (SELECT COUNT(*)::INT FROM trailers t WHERE t.obra_id = o.obra_id) AS total_trailers,
    (SELECT COUNT(*)::INT FROM resenas r WHERE r.obra_id = o.obra_id) AS total_resenas,
    (SELECT ROUND(AVG(r.puntuacion)::NUMERIC, 2) FROM resenas r WHERE r.obra_id = o.obra_id) AS promedio_resenas
FROM obras o
INNER JOIN generos g ON g.genero_id = o.genero_id;
