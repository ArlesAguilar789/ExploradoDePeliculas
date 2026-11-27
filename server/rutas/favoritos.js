const express = require("express");
const { sql, consultar } = require("../db");
const { validarIdRuta, ErrorHttp } = require("../validacion");
const { requiereSesion } = require("../middleware/sesion");

const router = express.Router();
router.use(requiereSesion);

async function idsFavoritos(usuarioId) {
  const { recordset } = await consultar(
    "SELECT ObraId FROM dbo.Favoritos WHERE UsuarioId = @u ORDER BY FechaAgregado DESC",
    { u: [sql.Int, usuarioId] }
  );
  return recordset.map((fila) => fila.ObraId);
}

router.get("/", async (req, res) => {
  res.json(await idsFavoritos(req.usuario.id));
});

router.post("/:obraId", async (req, res) => {
  const obraId = validarIdRuta(req.params.obraId);

  const existe = await consultar("SELECT 1 FROM dbo.Obras WHERE ObraId = @id", {
    id: [sql.Int, obraId]
  });
  if (existe.recordset.length === 0) {
    throw new ErrorHttp(404, "La obra no existe");
  }

  await consultar(
    `IF NOT EXISTS (SELECT 1 FROM dbo.Favoritos WHERE UsuarioId = @u AND ObraId = @o)
       INSERT INTO dbo.Favoritos (UsuarioId, ObraId) VALUES (@u, @o)`,
    { u: [sql.Int, req.usuario.id], o: [sql.Int, obraId] }
  );

  res.status(201).json(await idsFavoritos(req.usuario.id));
});

router.delete("/:obraId", async (req, res) => {
  const obraId = validarIdRuta(req.params.obraId);
  await consultar("DELETE FROM dbo.Favoritos WHERE UsuarioId = @u AND ObraId = @o", {
    u: [sql.Int, req.usuario.id],
    o: [sql.Int, obraId]
  });
  res.json(await idsFavoritos(req.usuario.id));
});

router.delete("/", async (req, res) => {
  await consultar("DELETE FROM dbo.Favoritos WHERE UsuarioId = @u", {
    u: [sql.Int, req.usuario.id]
  });
  res.json([]);
});

module.exports = router;
