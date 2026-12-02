const express = require("express");
const { consultar } = require("../db");
const { hashContrasena, verificarContrasena, crearLimitador } = require("../seguridad");
const { validarRegistro, validarLogin, ErrorHttp } = require("../validacion");
const { abrirSesion, cerrarSesion } = require("../middleware/sesion");

const router = express.Router();
const limiteLogin = crearLimitador({ intentos: 8, ventanaMs: 15 * 60 * 1000 });
const limiteRegistro = crearLimitador({ intentos: 10, ventanaMs: 60 * 60 * 1000 });

function usuarioPublico(fila) {
  return {
    id: fila.usuario_id,
    nombre: fila.nombre,
    correo: fila.correo,
    fechaRegistro: fila.fecha_registro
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
    "SELECT 1 FROM usuarios WHERE correo = $1",
    [datos.correo]
  );
  if (existente.rows.length > 0) {
    throw new ErrorHttp(409, "Ya existe una cuenta con ese correo");
  }

  const hash = await hashContrasena(datos.contrasena);
  let rows;
  try {
    ({ rows } = await consultar(
      `INSERT INTO usuarios (nombre, correo, contrasena_hash)
       VALUES ($1, $2, $3)
       RETURNING usuario_id, nombre, correo, fecha_registro`,
      [datos.nombre, datos.correo, hash]
    ));
  } catch (error) {
    if (error.code === "23505") {
      throw new ErrorHttp(409, "Ya existe una cuenta con ese correo");
    }
    throw error;
  }

  const usuario = usuarioPublico(rows[0]);
  await abrirSesion(res, usuario.id);
  res.status(201).json({ usuario });
});

router.post("/login", async (req, res) => {
  const datos = validarLogin(req.body);

  if (limiteLogin(req.ip + "|" + datos.correo)) {
    throw new ErrorHttp(429, "Demasiados intentos, espera unos minutos");
  }

  const { rows } = await consultar(
    `SELECT usuario_id, nombre, correo, fecha_registro, contrasena_hash
     FROM usuarios WHERE correo = $1`,
    [datos.correo]
  );

  const fila = rows[0];
  const valida = fila ? await verificarContrasena(datos.contrasena, fila.contrasena_hash) : false;
  if (!valida) {
    throw new ErrorHttp(401, "Correo o contraseña incorrectos");
  }

  await abrirSesion(res, fila.usuario_id);
  res.json({ usuario: usuarioPublico(fila) });
});

router.post("/logout", async (req, res) => {
  await cerrarSesion(req, res);
  res.json({ ok: true });
});

module.exports = router;
