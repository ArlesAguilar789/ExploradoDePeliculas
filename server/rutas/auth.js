const express = require("express");
const { randomInt } = require("node:crypto");
const { consultar, enTransaccion } = require("../db");
const { hashContrasena, verificarContrasena, crearLimitador, generarToken, hashToken } = require("../seguridad");
const { validarRegistro, validarLogin, ErrorHttp, errorContrasena, texto } = require("../validacion");
const { abrirSesion, cerrarSesion } = require("../middleware/sesion");
const config = require("../config");
const { smtpDisponible, enviarCodigoRecuperacion } = require("../servicios/correo");

const router = express.Router();
const limiteRecuperacion = crearLimitador({ intentos: 10, ventanaMs: 15 * 60 * 1000 });

function verificarLimiteRecuperacion(req) {
  if (limiteRecuperacion(req.ip)) {
    throw new ErrorHttp(429, "Demasiados intentos, espera unos minutos");
  }
}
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

  await abrirSesion(res, fila.usuario_id, fila.contrasena_hash);
  res.json({ usuario: usuarioPublico(fila) });
});

function demoLocal(req) {
  return config.recuperacionDemo &&
    ["127.0.0.1", "::1", "localhost"].includes(config.host) &&
    ["127.0.0.1", "[::1]", "localhost"].includes(req.hostname) &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.ip);
}

router.get("/recuperacion", (req, res) => {
  const demo = demoLocal(req);
  res.json({ demo, canjeEnRed: !demo && config.canjearDemoEnRed, correoDisponible: smtpDisponible });
});

router.post("/codigo-demo", async (req, res) => {
  if (!demoLocal(req)) throw new ErrorHttp(404, "Ruta no encontrada");
  verificarLimiteRecuperacion(req);

  const correo = texto(req.body?.correo).toLowerCase();
  if (!correo || correo.length > 120) throw new ErrorHttp(400, "Escribe el correo registrado");

  const codigo = String(randomInt(100000, 1000000));
  const { rowCount } = await consultar(
    "UPDATE usuarios SET recuperacion_hash = $1, recuperacion_expira = NOW() + INTERVAL '10 minutes' WHERE correo = $2",
    [hashToken("demo:" + codigo), correo]
  );
  if (!rowCount) throw new ErrorHttp(404, "No hay una cuenta registrada con ese correo");

  res.json({ codigo });
});

router.post("/solicitar-recuperacion", async (req, res) => {
  verificarLimiteRecuperacion(req);
  if (!smtpDisponible) throw new ErrorHttp(503, "El envío de códigos por correo todavía no está configurado");

  const correo = texto(req.body?.correo).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo) || correo.length > 120) {
    throw new ErrorHttp(400, "Escribe un correo válido");
  }

  const codigo = generarToken();
  const codigoHash = hashToken(codigo);
  const { rowCount } = await consultar(
    "UPDATE usuarios SET recuperacion_hash = $1, recuperacion_expira = NOW() + INTERVAL '15 minutes' WHERE correo = $2",
    [codigoHash, correo]
  );

  if (rowCount) {
    enviarCodigoRecuperacion(correo, codigo).catch(() => {
      console.error("No se pudo entregar un correo de recuperación");
    });
  }
  res.status(202).json({ ok: true });
});

router.post(["/recuperar", "/recuperar-demo"], async (req, res) => {
  const esDemo = req.path === "/recuperar-demo";
  if (esDemo && !demoLocal(req) && !config.canjearDemoEnRed) throw new ErrorHttp(404, "Ruta no encontrada");
  verificarLimiteRecuperacion(req);
  const correo = texto(req.body?.correo).toLowerCase();
  const codigo = texto(req.body?.codigo);
  const contrasena = typeof req.body?.contrasena === "string" ? req.body.contrasena : "";
  const formatoCodigo = esDemo ? /^\d{6}$/ : /^[A-Za-z0-9_-]{43}$/;
  if (!correo || correo.length > 120 || !formatoCodigo.test(codigo)) {
    throw new ErrorHttp(400, "El correo o el código de recuperación no son válidos");
  }
  const error = errorContrasena(contrasena);
  if (error) throw new ErrorHttp(400, error);

  const codigoHash = hashToken(esDemo ? "demo:" + codigo : codigo);
  const { rows: [usuario] } = await consultar(
    "SELECT usuario_id FROM usuarios WHERE correo = $1 AND recuperacion_hash = $2 AND recuperacion_expira > NOW()",
    [correo, codigoHash]
  );
  if (!usuario) throw new ErrorHttp(400, "El correo o el código de recuperación no son válidos");

  const hash = await hashContrasena(contrasena);
  await enTransaccion(async (consultarEnTx) => {
    const resultado = await consultarEnTx(
      "UPDATE usuarios SET contrasena_hash = $1, recuperacion_hash = NULL, recuperacion_expira = NULL WHERE usuario_id = $2 AND recuperacion_hash = $3 AND recuperacion_expira > NOW()",
      [hash, usuario.usuario_id, codigoHash]
    );
    if (!resultado.rowCount) {
      throw new ErrorHttp(400, "El correo o el código de recuperación no son válidos");
    }
    await consultarEnTx("DELETE FROM sesiones WHERE usuario_id = $1", [usuario.usuario_id]);
  });
  res.json({ ok: true });
});

router.post("/logout", async (req, res) => {
  await cerrarSesion(req, res);
  res.json({ ok: true });
});

module.exports = router;
