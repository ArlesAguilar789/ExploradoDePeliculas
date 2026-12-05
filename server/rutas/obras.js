const express = require("express");
const { consultar } = require("../db");
const { validarIdRuta, validarResena, texto, ErrorHttp } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");
const { consultarAcceso } = require("../servicios/acceso");

const router = express.Router();

const ORDENES = {
  archivo: "obra_id ASC",
  calificacion: "calificacion_critica DESC, obra_id ASC",
  comunidad: "CASE WHEN promedio_resenas IS NULL THEN 1 ELSE 0 END, promedio_resenas DESC, total_resenas DESC, obra_id ASC",
  "anio-desc": "anio DESC, obra_id ASC",
  "anio-asc": "anio ASC, obra_id ASC",
  "titulo-asc": "titulo ASC"
};

function mapearObra(fila) {
  return {
    id: fila.obra_id,
    titulo: fila.titulo,
    tipo: fila.tipo,
    genero: fila.genero,
    anio: fila.anio,
    duracion: fila.duracion,
    director: fila.director,
    clasificacion: fila.clasificacion,
    calificacion: Number(fila.calificacion_critica).toFixed(1),
    imagen: fila.imagen,
    destacado: Boolean(fila.destacado),
    sinopsis: fila.sinopsis,
    precio: Number(fila.precio),
    totalTrailers: Number(fila.total_trailers),
    totalResenas: Number(fila.total_resenas),
    promedioResenas: fila.promedio_resenas === null ? null : Number(fila.promedio_resenas)
  };
}

function escaparLike(valor) {
  return valor.replace(/[\\%_]/g, (c) => "\\" + c);
}

router.get("/generos", async (req, res) => {
  const { rows } = await consultar(
    `SELECT g.genero_id, g.nombre, COUNT(o.obra_id)::INT AS total
     FROM generos g
     LEFT JOIN obras o ON o.genero_id = g.genero_id
     GROUP BY g.genero_id, g.nombre
     ORDER BY g.nombre`
  );
  res.json(rows.map((g) => ({ id: g.genero_id, nombre: g.nombre, total: g.total })));
});

router.get("/obras", async (req, res) => {
  const busqueda = texto(req.query.q).slice(0, 100);
  const tipo = texto(req.query.tipo);
  const genero = texto(req.query.genero).slice(0, 60);
  const claveOrden = texto(req.query.orden);
  const orden = Object.hasOwn(ORDENES, claveOrden) ? ORDENES[claveOrden] : ORDENES.archivo;

  const condiciones = [];
  const valores = [];

  if (busqueda) {
    valores.push("%" + escaparLike(busqueda) + "%");
    const idx = valores.length;
    condiciones.push(
      `(unaccent(titulo) ILIKE unaccent($${idx}) ESCAPE '\\'
        OR unaccent(director) ILIKE unaccent($${idx}) ESCAPE '\\'
        OR unaccent(genero) ILIKE unaccent($${idx}) ESCAPE '\\')`
    );
  }
  if (tipo === "Película" || tipo === "Serie") {
    valores.push(tipo);
    condiciones.push(`tipo = $${valores.length}`);
  }
  if (genero && genero !== "Todos") {
    valores.push(genero);
    condiciones.push(`genero = $${valores.length}`);
  }

  const where = condiciones.length ? "WHERE " + condiciones.join(" AND ") : "";
  const { rows } = await consultar(
    `SELECT * FROM vw_obras_resumen ${where} ORDER BY ${orden}`,
    valores
  );

  res.json(rows.map(mapearObra));
});

async function cargarResenas(obraId) {
  const { rows } = await consultar(
    `SELECT r.resena_id, r.usuario_id, r.puntuacion, r.comentario,
            r.fecha_creacion, r.fecha_actualizacion, u.nombre
     FROM resenas r
     INNER JOIN usuarios u ON u.usuario_id = r.usuario_id
     WHERE r.obra_id = $1
     ORDER BY COALESCE(r.fecha_actualizacion, r.fecha_creacion) DESC`,
    [obraId]
  );
  return rows;
}

function resumirResenas(filas, usuarioId) {
  const distribucion = [0, 0, 0, 0, 0];
  let suma = 0;
  for (const fila of filas) {
    distribucion[fila.puntuacion - 1] += 1;
    suma += fila.puntuacion;
  }

  return {
    promedio: filas.length ? Math.round((suma / filas.length) * 100) / 100 : null,
    total: filas.length,
    distribucion,
    lista: filas.map((fila) => ({
      id: fila.resena_id,
      autor: fila.nombre,
      puntuacion: fila.puntuacion,
      comentario: fila.comentario,
      fecha: fila.fecha_actualizacion || fila.fecha_creacion,
      editada: Boolean(fila.fecha_actualizacion),
      esMia: fila.usuario_id === usuarioId
    }))
  };
}

router.get("/obras/:id", async (req, res) => {
  const obraId = validarIdRuta(req.params.id);

  const obraResultado = await consultar(
    "SELECT * FROM vw_obras_resumen WHERE obra_id = $1",
    [obraId]
  );
  if (obraResultado.rows.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  const trailersResultado = await consultar(
    `SELECT numero, etiqueta, subtitulo, anio, episodios, youtube_id, inicio_segundos, descripcion
     FROM trailers WHERE obra_id = $1 ORDER BY numero`,
    [obraId]
  );

  const usuarioId = req.usuario ? req.usuario.id : null;
  const resenas = resumirResenas(await cargarResenas(obraId), usuarioId);

  let acceso = { tieneAcceso: false, origen: null };
  let esFavorito = false;
  if (usuarioId) {
    acceso = await consultarAcceso(consultar, usuarioId, obraId);
    const fav = await consultar(
      "SELECT 1 FROM favoritos WHERE usuario_id = $1 AND obra_id = $2",
      [usuarioId, obraId]
    );
    esFavorito = fav.rows.length > 0;
  }

  res.json({
    ...mapearObra(obraResultado.rows[0]),
    temporadasTrailers: trailersResultado.rows.map((t) => ({
      numero: t.numero,
      etiqueta: t.etiqueta,
      subtitulo: t.subtitulo,
      anio: t.anio,
      episodios: t.episodios,
      youtubeId: t.youtube_id,
      inicioSegundos: t.inicio_segundos,
      descripcion: t.descripcion
    })),
    resenas,
    acceso,
    esFavorito
  });
});

router.put("/obras/:id/resena", requiereSesion, async (req, res) => {
  const obraId = validarIdRuta(req.params.id);
  const datos = validarResena(req.body);

  const existe = await consultar("SELECT 1 FROM obras WHERE obra_id = $1", [obraId]);
  if (existe.rows.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  await consultar(
    `INSERT INTO resenas (usuario_id, obra_id, puntuacion, comentario)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (usuario_id, obra_id) DO UPDATE
       SET puntuacion = EXCLUDED.puntuacion,
           comentario = EXCLUDED.comentario,
           fecha_actualizacion = NOW()`,
    [req.usuario.id, obraId, datos.puntuacion, datos.comentario]
  );

  res.json(resumirResenas(await cargarResenas(obraId), req.usuario.id));
});

router.delete("/obras/:id/resena", requiereSesion, async (req, res) => {
  const obraId = validarIdRuta(req.params.id);

  await consultar(
    "DELETE FROM resenas WHERE usuario_id = $1 AND obra_id = $2",
    [req.usuario.id, obraId]
  );

  res.json(resumirResenas(await cargarResenas(obraId), req.usuario.id));
});

module.exports = router;
