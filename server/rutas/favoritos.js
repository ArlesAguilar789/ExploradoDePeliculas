const express = require("express");
const { consultar } = require("../db");
const { validarIdRuta, ErrorHttp } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");

const router = express.Router();
router.use(requiereSesion);

async function idsFavoritos(usuarioId) {
  const { rows } = await consultar(
    "SELECT obra_id FROM favoritos WHERE usuario_id = $1 ORDER BY fecha_agregado DESC",
    [usuarioId]
  );
  return rows.map((fila) => fila.obra_id);
}

router.get("/", async (req, res) => {
  res.json(await idsFavoritos(req.usuario.id));
});

router.post("/:obraId", async (req, res) => {
  const obraId = validarIdRuta(req.params.obraId);

  const existe = await consultar("SELECT 1 FROM obras WHERE obra_id = $1", [obraId]);
  if (existe.rows.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  await consultar(
    `INSERT INTO favoritos (usuario_id, obra_id)
     VALUES ($1, $2)
     ON CONFLICT (usuario_id, obra_id) DO NOTHING`,
    [req.usuario.id, obraId]
  );

  res.status(201).json(await idsFavoritos(req.usuario.id));
});

router.delete("/:obraId", async (req, res) => {
  const obraId = validarIdRuta(req.params.obraId);
  await consultar(
    "DELETE FROM favoritos WHERE usuario_id = $1 AND obra_id = $2",
    [req.usuario.id, obraId]
  );
  res.json(await idsFavoritos(req.usuario.id));
});

router.delete("/", async (req, res) => {
  await consultar("DELETE FROM favoritos WHERE usuario_id = $1", [req.usuario.id]);
  res.json([]);
});

module.exports = router;
