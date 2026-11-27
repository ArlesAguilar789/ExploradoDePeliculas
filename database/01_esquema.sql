IF DB_ID(N'BigCinema') IS NULL
    CREATE DATABASE BigCinema;
GO

USE BigCinema;
GO

IF OBJECT_ID(N'dbo.vw_ObrasResumen', N'V') IS NOT NULL DROP VIEW dbo.vw_ObrasResumen;
IF OBJECT_ID(N'dbo.Membresias', N'U') IS NOT NULL DROP TABLE dbo.Membresias;
IF OBJECT_ID(N'dbo.Compras', N'U') IS NOT NULL DROP TABLE dbo.Compras;
IF OBJECT_ID(N'dbo.Planes', N'U') IS NOT NULL DROP TABLE dbo.Planes;
IF OBJECT_ID(N'dbo.Resenas', N'U') IS NOT NULL DROP TABLE dbo.Resenas;
IF OBJECT_ID(N'dbo.Favoritos', N'U') IS NOT NULL DROP TABLE dbo.Favoritos;
IF OBJECT_ID(N'dbo.Sesiones', N'U') IS NOT NULL DROP TABLE dbo.Sesiones;
IF OBJECT_ID(N'dbo.Usuarios', N'U') IS NOT NULL DROP TABLE dbo.Usuarios;
IF OBJECT_ID(N'dbo.Trailers', N'U') IS NOT NULL DROP TABLE dbo.Trailers;
IF OBJECT_ID(N'dbo.Obras', N'U') IS NOT NULL DROP TABLE dbo.Obras;
IF OBJECT_ID(N'dbo.Generos', N'U') IS NOT NULL DROP TABLE dbo.Generos;
GO

CREATE TABLE dbo.Generos (
    GeneroId    INT IDENTITY(1,1) NOT NULL,
    Nombre      NVARCHAR(60)      NOT NULL,
    CONSTRAINT PK_Generos PRIMARY KEY (GeneroId),
    CONSTRAINT UQ_Generos_Nombre UNIQUE (Nombre)
);

CREATE TABLE dbo.Obras (
    ObraId              INT            NOT NULL,
    Titulo              NVARCHAR(150)  NOT NULL,
    Tipo                NVARCHAR(10)   NOT NULL,
    GeneroId            INT            NOT NULL,
    Anio                SMALLINT       NOT NULL,
    Duracion            NVARCHAR(40)   NOT NULL,
    Director            NVARCHAR(150)  NOT NULL,
    Clasificacion       NVARCHAR(10)   NOT NULL,
    CalificacionCritica DECIMAL(3,1)   NOT NULL,
    Imagen              NVARCHAR(200)  NOT NULL,
    Destacado           BIT            NOT NULL CONSTRAINT DF_Obras_Destacado DEFAULT (0),
    Sinopsis            NVARCHAR(MAX)  NOT NULL,
    Precio              DECIMAL(8,2)   NOT NULL,
    CONSTRAINT PK_Obras PRIMARY KEY (ObraId),
    CONSTRAINT FK_Obras_Generos FOREIGN KEY (GeneroId) REFERENCES dbo.Generos (GeneroId),
    CONSTRAINT CK_Obras_Tipo CHECK (Tipo IN (N'Película', N'Serie')),
    CONSTRAINT CK_Obras_Calificacion CHECK (CalificacionCritica BETWEEN 0 AND 10),
    CONSTRAINT CK_Obras_Precio CHECK (Precio >= 0)
);

CREATE INDEX IX_Obras_Genero ON dbo.Obras (GeneroId);
CREATE INDEX IX_Obras_Tipo ON dbo.Obras (Tipo);

CREATE TABLE dbo.Trailers (
    TrailerId       INT IDENTITY(1,1) NOT NULL,
    ObraId          INT            NOT NULL,
    Numero          TINYINT        NOT NULL,
    Etiqueta        NVARCHAR(60)   NOT NULL,
    Subtitulo       NVARCHAR(120)  NOT NULL,
    Anio            SMALLINT       NOT NULL,
    Episodios       NVARCHAR(40)   NOT NULL,
    YoutubeId       VARCHAR(20)    NOT NULL,
    InicioSegundos  INT            NOT NULL CONSTRAINT DF_Trailers_Inicio DEFAULT (0),
    Descripcion     NVARCHAR(500)  NULL,
    CONSTRAINT PK_Trailers PRIMARY KEY (TrailerId),
    CONSTRAINT FK_Trailers_Obras FOREIGN KEY (ObraId) REFERENCES dbo.Obras (ObraId) ON DELETE CASCADE,
    CONSTRAINT UQ_Trailers_Obra_Numero UNIQUE (ObraId, Numero)
);

CREATE TABLE dbo.Usuarios (
    UsuarioId       INT IDENTITY(1,1) NOT NULL,
    Nombre          NVARCHAR(80)   NOT NULL,
    Correo          NVARCHAR(120)  NOT NULL,
    ContrasenaHash  VARCHAR(200)   NOT NULL,
    FechaRegistro   DATETIME2(0)   NOT NULL CONSTRAINT DF_Usuarios_Fecha DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Usuarios PRIMARY KEY (UsuarioId),
    CONSTRAINT UQ_Usuarios_Correo UNIQUE (Correo)
);

CREATE TABLE dbo.Sesiones (
    SesionId        INT IDENTITY(1,1) NOT NULL,
    UsuarioId       INT           NOT NULL,
    TokenHash       CHAR(64)      NOT NULL,
    FechaCreacion   DATETIME2(0)  NOT NULL CONSTRAINT DF_Sesiones_Creacion DEFAULT (SYSUTCDATETIME()),
    FechaExpiracion DATETIME2(0)  NOT NULL,
    CONSTRAINT PK_Sesiones PRIMARY KEY (SesionId),
    CONSTRAINT FK_Sesiones_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios (UsuarioId) ON DELETE CASCADE,
    CONSTRAINT UQ_Sesiones_Token UNIQUE (TokenHash)
);

CREATE TABLE dbo.Favoritos (
    UsuarioId       INT           NOT NULL,
    ObraId          INT           NOT NULL,
    FechaAgregado   DATETIME2(0)  NOT NULL CONSTRAINT DF_Favoritos_Fecha DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Favoritos PRIMARY KEY (UsuarioId, ObraId),
    CONSTRAINT FK_Favoritos_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios (UsuarioId) ON DELETE CASCADE,
    CONSTRAINT FK_Favoritos_Obras FOREIGN KEY (ObraId) REFERENCES dbo.Obras (ObraId) ON DELETE CASCADE
);

CREATE TABLE dbo.Resenas (
    ResenaId            INT IDENTITY(1,1) NOT NULL,
    UsuarioId           INT            NOT NULL,
    ObraId              INT            NOT NULL,
    Puntuacion          TINYINT        NOT NULL,
    Comentario          NVARCHAR(1000) NOT NULL,
    FechaCreacion       DATETIME2(0)   NOT NULL CONSTRAINT DF_Resenas_Creacion DEFAULT (SYSUTCDATETIME()),
    FechaActualizacion  DATETIME2(0)   NULL,
    CONSTRAINT PK_Resenas PRIMARY KEY (ResenaId),
    CONSTRAINT FK_Resenas_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios (UsuarioId) ON DELETE CASCADE,
    CONSTRAINT FK_Resenas_Obras FOREIGN KEY (ObraId) REFERENCES dbo.Obras (ObraId) ON DELETE CASCADE,
    CONSTRAINT UQ_Resenas_Usuario_Obra UNIQUE (UsuarioId, ObraId),
    CONSTRAINT CK_Resenas_Puntuacion CHECK (Puntuacion BETWEEN 1 AND 5)
);

CREATE INDEX IX_Resenas_Obra ON dbo.Resenas (ObraId);

CREATE TABLE dbo.Planes (
    PlanId          INT IDENTITY(1,1) NOT NULL,
    Nombre          NVARCHAR(30)  NOT NULL,
    Precio          DECIMAL(8,2)  NOT NULL,
    DuracionDias    INT           NOT NULL,
    Descripcion     NVARCHAR(200) NOT NULL,
    CONSTRAINT PK_Planes PRIMARY KEY (PlanId),
    CONSTRAINT UQ_Planes_Nombre UNIQUE (Nombre),
    CONSTRAINT CK_Planes_Precio CHECK (Precio > 0),
    CONSTRAINT CK_Planes_Duracion CHECK (DuracionDias > 0)
);

CREATE TABLE dbo.Compras (
    CompraId        INT IDENTITY(1,1) NOT NULL,
    UsuarioId       INT            NOT NULL,
    TipoCompra      NVARCHAR(12)   NOT NULL,
    ObraId          INT            NULL,
    PlanId          INT            NULL,
    Monto           DECIMAL(8,2)   NOT NULL,
    MetodoPago      NVARCHAR(30)   NOT NULL,
    Referencia      CHAR(12)       NOT NULL,
    FechaCompra     DATETIME2(0)   NOT NULL CONSTRAINT DF_Compras_Fecha DEFAULT (SYSUTCDATETIME()),
    CONSTRAINT PK_Compras PRIMARY KEY (CompraId),
    CONSTRAINT FK_Compras_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios (UsuarioId) ON DELETE CASCADE,
    CONSTRAINT FK_Compras_Obras FOREIGN KEY (ObraId) REFERENCES dbo.Obras (ObraId),
    CONSTRAINT FK_Compras_Planes FOREIGN KEY (PlanId) REFERENCES dbo.Planes (PlanId),
    CONSTRAINT UQ_Compras_Referencia UNIQUE (Referencia),
    CONSTRAINT CK_Compras_Tipo CHECK (
        (TipoCompra = N'Individual' AND ObraId IS NOT NULL AND PlanId IS NULL) OR
        (TipoCompra = N'Membresia' AND PlanId IS NOT NULL AND ObraId IS NULL)
    ),
    CONSTRAINT CK_Compras_Monto CHECK (Monto >= 0)
);

CREATE INDEX IX_Compras_Usuario ON dbo.Compras (UsuarioId, FechaCompra DESC);

CREATE TABLE dbo.Membresias (
    MembresiaId     INT IDENTITY(1,1) NOT NULL,
    UsuarioId       INT           NOT NULL,
    PlanId          INT           NOT NULL,
    CompraId        INT           NOT NULL,
    FechaInicio     DATETIME2(0)  NOT NULL,
    FechaFin        DATETIME2(0)  NOT NULL,
    CONSTRAINT PK_Membresias PRIMARY KEY (MembresiaId),
    CONSTRAINT FK_Membresias_Usuarios FOREIGN KEY (UsuarioId) REFERENCES dbo.Usuarios (UsuarioId),
    CONSTRAINT FK_Membresias_Planes FOREIGN KEY (PlanId) REFERENCES dbo.Planes (PlanId),
    CONSTRAINT FK_Membresias_Compras FOREIGN KEY (CompraId) REFERENCES dbo.Compras (CompraId) ON DELETE CASCADE,
    CONSTRAINT UQ_Membresias_Compra UNIQUE (CompraId),
    CONSTRAINT CK_Membresias_Fechas CHECK (FechaFin > FechaInicio)
);

CREATE INDEX IX_Membresias_Usuario ON dbo.Membresias (UsuarioId, FechaFin DESC);
GO

CREATE VIEW dbo.vw_ObrasResumen
AS
SELECT
    o.ObraId,
    o.Titulo,
    o.Tipo,
    g.Nombre AS Genero,
    o.Anio,
    o.Duracion,
    o.Director,
    o.Clasificacion,
    o.CalificacionCritica,
    o.Imagen,
    o.Destacado,
    o.Sinopsis,
    o.Precio,
    (SELECT COUNT(*) FROM dbo.Trailers t WHERE t.ObraId = o.ObraId) AS TotalTrailers,
    (SELECT COUNT(*) FROM dbo.Resenas r WHERE r.ObraId = o.ObraId) AS TotalResenas,
    (SELECT CAST(AVG(CAST(r.Puntuacion AS DECIMAL(4,2))) AS DECIMAL(3,2)) FROM dbo.Resenas r WHERE r.ObraId = o.ObraId) AS PromedioResenas
FROM dbo.Obras o
INNER JOIN dbo.Generos g ON g.GeneroId = o.GeneroId;
GO
