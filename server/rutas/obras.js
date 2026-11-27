const express = require("express");
const { sql, consultar } = require("../db");
const { validarIdRuta, validarResena, texto, ErrorHttp } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");
const { consultarAcceso } = require("../servicios/acceso");

const router = express.Router();

const ORDENES = {
  archivo: "ObraId ASC",
  calificacion: "CalificacionCritica DESC, ObraId ASC",
  comunidad: "CASE WHEN PromedioResenas IS NULL THEN 1 ELSE 0 END, PromedioResenas DESC, TotalResenas DESC, ObraId ASC",
  "anio-desc": "Anio DESC, ObraId ASC",
  "anio-asc": "Anio ASC, ObraId ASC",
  "titulo-asc": "Titulo ASC"
};

function mapearObra(fila) {
  return {
    id: fila.ObraId,
    titulo: fila.Titulo,
    tipo: fila.Tipo,
    genero: fila.Genero,
    anio: fila.Anio,
    duracion: fila.Duracion,
    director: fila.Director,
    clasificacion: fila.Clasificacion,
    calificacion: Number(fila.CalificacionCritica).toFixed(1),
    imagen: fila.Imagen,
    destacado: Boolean(fila.Destacado),
    sinopsis: fila.Sinopsis,
    precio: Number(fila.Precio),
    totalTrailers: fila.TotalTrailers,
    totalResenas: fila.TotalResenas,
    promedioResenas: fila.PromedioResenas === null ? null : Number(fila.PromedioResenas)
  };
}

function escaparLike(valor) {
  return valor.replace(/[[\]%_]/g, (c) => "[" + c + "]");
}

router.get("/generos", async (req, res) => {
  const { recordset } = await consultar(
    `SELECT g.GeneroId, g.Nombre, COUNT(o.ObraId) AS Total
     FROM dbo.Generos g
     LEFT JOIN dbo.Obras o ON o.GeneroId = g.GeneroId
     GROUP BY g.GeneroId, g.Nombre
     ORDER BY g.Nombre`
  );
  res.json(recordset.map((g) => ({ id: g.GeneroId, nombre: g.Nombre, total: g.Total })));
});

router.get("/obras", async (req, res) => {
  const busqueda = texto(req.query.q).slice(0, 100);
  const tipo = texto(req.query.tipo);
  const genero = texto(req.query.genero).slice(0, 60);
  const orden = ORDENES[texto(req.query.orden)] || ORDENES.archivo;

  const condiciones = [];
  const parametros = {};

  if (busqueda) {
    condiciones.push(
      `(Titulo COLLATE Latin1_General_CI_AI LIKE @busqueda
        OR Director COLLATE Latin1_General_CI_AI LIKE @busqueda
        OR Genero COLLATE Latin1_General_CI_AI LIKE @busqueda)`
    );
    parametros.busqueda = [sql.NVarChar(110), "%" + escaparLike(busqueda) + "%"];
  }
  if (tipo === "Película" || tipo === "Serie") {
    condiciones.push("Tipo = @tipo");
    parametros.tipo = [sql.NVarChar(10), tipo];
  }
  if (genero && genero !== "Todos") {
    condiciones.push("Genero = @genero");
    parametros.genero = [sql.NVarChar(60), genero];
  }

  const where = condiciones.length ? "WHERE " + condiciones.join(" AND ") : "";
  const { recordset } = await consultar(
    `SELECT * FROM dbo.vw_ObrasResumen ${where} ORDER BY ${orden}`,
    parametros
  );

  res.json(recordset.map(mapearObra));
});

async function cargarResenas(obraId) {
  const { recordset } = await consultar(
    `SELECT r.ResenaId, r.UsuarioId, r.Puntuacion, r.Comentario, r.FechaCreacion, r.FechaActualizacion, u.Nombre
     FROM dbo.Resenas r
     INNER JOIN dbo.Usuarios u ON u.UsuarioId = r.UsuarioId
     WHERE r.ObraId = @obraId
     ORDER BY COALESCE(r.FechaActualizacion, r.FechaCreacion) DESC`,
    { obraId: [sql.Int, obraId] }
  );
  return recordset;
}

function resumirResenas(filas, usuarioId) {
  const distribucion = [0, 0, 0, 0, 0];
  let suma = 0;
  for (const fila of filas) {
    distribucion[fila.Puntuacion - 1] += 1;
    suma += fila.Puntuacion;
  }

  return {
    promedio: filas.length ? Math.round((suma / filas.length) * 100) / 100 : null,
    total: filas.length,
    distribucion,
    lista: filas.map((fila) => ({
      id: fila.ResenaId,
      autor: fila.Nombre,
      puntuacion: fila.Puntuacion,
      comentario: fila.Comentario,
      fecha: fila.FechaActualizacion || fila.FechaCreacion,
      editada: Boolean(fila.FechaActualizacion),
      esMia: fila.UsuarioId === usuarioId
    }))
  };
}

router.get("/obras/:id", async (req, res) => {
  const obraId = validarIdRuta(req.params.id);

  const obraResultado = await consultar(
    "SELECT * FROM dbo.vw_ObrasResumen WHERE ObraId = @id",
    { id: [sql.Int, obraId] }
  );
  if (obraResultado.recordset.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  const trailersResultado = await consultar(
    `SELECT Numero, Etiqueta, Subtitulo, Anio, Episodios, YoutubeId, InicioSegundos, Descripcion
     FROM dbo.Trailers WHERE ObraId = @id ORDER BY Numero`,
    { id: [sql.Int, obraId] }
  );

  const usuarioId = req.usuario ? req.usuario.id : null;
  const resenas = resumirResenas(await cargarResenas(obraId), usuarioId);

  let acceso = { tieneAcceso: false, origen: null };
  let esFavorito = false;
  if (usuarioId) {
    acceso = await consultarAcceso(consultar, usuarioId, obraId);
    const fav = await consultar(
      "SELECT 1 FROM dbo.Favoritos WHERE UsuarioId = @u AND ObraId = @o",
      { u: [sql.Int, usuarioId], o: [sql.Int, obraId] }
    );
    esFavorito = fav.recordset.length > 0;
  }

  res.json({
    ...mapearObra(obraResultado.recordset[0]),
    temporadasTrailers: trailersResultado.recordset.map((t) => ({
      numero: t.Numero,
      etiqueta: t.Etiqueta,
      subtitulo: t.Subtitulo,
      anio: t.Anio,
      episodios: t.Episodios,
      youtubeId: t.YoutubeId,
      inicioSegundos: t.InicioSegundos,
      descripcion: t.Descripcion
    })),
    resenas,
    acceso,
    esFavorito
  });
});

router.put("/obras/:id/resena", requiereSesion, async (req, res) => {
  const obraId = validarIdRuta(req.params.id);
  const datos = validarResena(req.body);

  const existe = await consultar("SELECT 1 FROM dbo.Obras WHERE ObraId = @id", {
    id: [sql.Int, obraId]
  });
  if (existe.recordset.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  await consultar(
    `MERGE dbo.Resenas WITH (HOLDLOCK) AS destino
     USING (SELECT @usuarioId AS UsuarioId, @obraId AS ObraId) AS origen
       ON destino.UsuarioId = origen.UsuarioId AND destino.ObraId = origen.ObraId
     WHEN MATCHED THEN
       UPDATE SET Puntuacion = @puntuacion, Comentario = @comentario, FechaActualizacion = SYSUTCDATETIME()
     WHEN NOT MATCHED THEN
       INSERT (UsuarioId, ObraId, Puntuacion, Comentario)
       VALUES (@usuarioId, @obraId, @puntuacion, @comentario);`,
    {
      usuarioId: [sql.Int, req.usuario.id],
      obraId: [sql.Int, obraId],
      puntuacion: [sql.TinyInt, datos.puntuacion],
      comentario: [sql.NVarChar(1000), datos.comentario]
    }
  );

  res.json(resumirResenas(await cargarResenas(obraId), req.usuario.id));
});

router.delete("/obras/:id/resena", requiereSesion, async (req, res) => {
  const obraId = validarIdRuta(req.params.id);

  await consultar(
    "DELETE FROM dbo.Resenas WHERE UsuarioId = @usuarioId AND ObraId = @obraId",
    {
      usuarioId: [sql.Int, req.usuario.id],
      obraId: [sql.Int, obraId]
    }
  );

  res.json(resumirResenas(await cargarResenas(obraId), req.usuario.id));
});

module.exports = router;
