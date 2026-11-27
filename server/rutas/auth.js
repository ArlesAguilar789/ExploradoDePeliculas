const express = require("express");
const { sql, consultar } = require("../db");
const { hashContrasena, verificarContrasena, crearLimitador } = require("../seguridad");
const { validarRegistro, validarLogin, ErrorHttp } = require("../validacion");
const { abrirSesion, cerrarSesion } = require("../middleware/sesion");

const router = express.Router();
const limiteLogin = crearLimitador({ intentos: 8, ventanaMs: 15 * 60 * 1000 });
const limiteRegistro = crearLimitador({ intentos: 10, ventanaMs: 60 * 60 * 1000 });

function usuarioPublico(fila) {
  return {
    id: fila.UsuarioId,
    nombre: fila.Nombre,
    correo: fila.Correo,
    fechaRegistro: fila.FechaRegistro
  };
}

router.get("/yo", (req, res) => {
  res.json({ usuario: req.usuario });
});

router.post("/registro", async (req, res) => {
  if (limiteRegistro(req.ip)) {
    throw new ErrorHttp(429, "Demasiados registros desde este equipo, intenta más tarde");
  }

  const datos = validarRegistro(req.body);

  const existente = await consultar(
    "SELECT 1 FROM dbo.Usuarios WHERE Correo = @correo",
    { correo: [sql.NVarChar(120), datos.correo] }
  );
  if (existente.recordset.length > 0) {
    throw new ErrorHttp(409, "Ya existe una cuenta con ese correo");
  }

  const hash = await hashContrasena(datos.contrasena);
  const { recordset } = await consultar(
    `INSERT INTO dbo.Usuarios (Nombre, Correo, ContrasenaHash)
     OUTPUT INSERTED.UsuarioId, INSERTED.Nombre, INSERTED.Correo, INSERTED.FechaRegistro
     VALUES (@nombre, @correo, @hash)`,
    {
      nombre: [sql.NVarChar(80), datos.nombre],
      correo: [sql.NVarChar(120), datos.correo],
      hash: [sql.VarChar(200), hash]
    }
  );

  const usuario = usuarioPublico(recordset[0]);
  await abrirSesion(res, usuario.id);
  res.status(201).json({ usuario });
});

router.post("/login", async (req, res) => {
  const datos = validarLogin(req.body);

  if (limiteLogin(req.ip + "|" + datos.correo)) {
    throw new ErrorHttp(429, "Demasiados intentos, espera unos minutos");
  }

  const { recordset } = await consultar(
    `SELECT UsuarioId, Nombre, Correo, FechaRegistro, ContrasenaHash
     FROM dbo.Usuarios WHERE Correo = @correo`,
    { correo: [sql.NVarChar(120), datos.correo] }
  );

  const fila = recordset[0];
  const valida = fila ? await verificarContrasena(datos.contrasena, fila.ContrasenaHash) : false;
  if (!valida) {
    throw new ErrorHttp(401, "Correo o contraseña incorrectos");
  }

  await abrirSesion(res, fila.UsuarioId);
  res.json({ usuario: usuarioPublico(fila) });
});

router.post("/logout", async (req, res) => {
  await cerrarSesion(req, res);
  res.json({ ok: true });
});

module.exports = router;
