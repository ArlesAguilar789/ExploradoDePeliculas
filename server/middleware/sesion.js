const config = require("../config");
const { consultar, enTransaccion } = require("../db");
const { leerCookies, hashToken, generarToken } = require("../seguridad");
const { ErrorHttp } = require("../validacion");

const MS_POR_DIA = 24 * 60 * 60 * 1000;

async function cargarUsuario(req, res, next) {
  req.usuario = null;
  const token = leerCookies(req.headers.cookie)[config.sesion.cookie];
  if (!token) return next();

  const { rows } = await consultar(
    `SELECT u.usuario_id, u.nombre, u.correo, u.fecha_registro, s.sesion_id
     FROM sesiones s
     INNER JOIN usuarios u ON u.usuario_id = s.usuario_id
     WHERE s.token_hash = $1 AND s.fecha_expiracion > NOW()`,
    [hashToken(token)]
  );

  if (rows.length > 0) {
    const fila = rows[0];
    req.usuario = {
      id: fila.usuario_id,
      nombre: fila.nombre,
      correo: fila.correo,
      fechaRegistro: fila.fecha_registro
    };
    req.sesionId = fila.sesion_id;
  } else {
    limpiarCookie(res);
  }

  next();
}

function requiereSesion(req, res, next) {
  if (!req.usuario) {
    throw new ErrorHttp(401, "Inicia sesión para continuar");
  }
  next();
}

async function abrirSesion(res, usuarioId, hashVerificado) {
  const token = generarToken();
  const expira = new Date(Date.now() + config.sesion.diasDuracion * MS_POR_DIA);

  await enTransaccion(async (consultarEnTx) => {
    // Serializa los inicios de sesión de la misma cuenta.
    const { rows: [usuario] } = await consultarEnTx(
      "SELECT contrasena_hash FROM usuarios WHERE usuario_id = $1 FOR UPDATE", [usuarioId]
    );
    if (!usuario || (hashVerificado !== undefined && usuario.contrasena_hash !== hashVerificado)) {
      throw new ErrorHttp(401, "Correo o contraseña incorrectos");
    }
    await consultarEnTx("DELETE FROM sesiones WHERE usuario_id = $1", [usuarioId]);
    await consultarEnTx(
      `INSERT INTO sesiones (usuario_id, token_hash, fecha_expiracion)
       VALUES ($1, $2, $3)`,
      [usuarioId, hashToken(token), expira]
    );
  });

  res.cookie(config.sesion.cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: config.sesion.diasDuracion * MS_POR_DIA
  });
}

async function cerrarSesion(req, res) {
  if (req.sesionId) {
    await consultar("DELETE FROM sesiones WHERE sesion_id = $1", [req.sesionId]);
  }
  limpiarCookie(res);
}

function limpiarCookie(res) {
  res.clearCookie(config.sesion.cookie, { path: "/" });
}

module.exports = {
  cargarUsuario,
  requiereSesion,
  abrirSesion,
  cerrarSesion
};
