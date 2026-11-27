const config = require("../config");
const { sql, consultar } = require("../db");
const { leerCookies, hashToken, generarToken } = require("../seguridad");
const { ErrorHttp } = require("../validacion");

const MS_POR_DIA = 24 * 60 * 60 * 1000;

async function cargarUsuario(req, res, next) {
  req.usuario = null;
  const token = leerCookies(req.headers.cookie)[config.sesion.cookie];
  if (!token) return next();

  const { recordset } = await consultar(
    `SELECT u.UsuarioId, u.Nombre, u.Correo, u.FechaRegistro, s.SesionId
     FROM dbo.Sesiones s
     INNER JOIN dbo.Usuarios u ON u.UsuarioId = s.UsuarioId
     WHERE s.TokenHash = @tokenHash AND s.FechaExpiracion > SYSUTCDATETIME()`,
    { tokenHash: [sql.Char(64), hashToken(token)] }
  );

  if (recordset.length > 0) {
    const fila = recordset[0];
    req.usuario = {
      id: fila.UsuarioId,
      nombre: fila.Nombre,
      correo: fila.Correo,
      fechaRegistro: fila.FechaRegistro
    };
    req.sesionId = fila.SesionId;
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

async function abrirSesion(res, usuarioId) {
  const token = generarToken();
  const expira = new Date(Date.now() + config.sesion.diasDuracion * MS_POR_DIA);

  await consultar(
    `DELETE FROM dbo.Sesiones WHERE UsuarioId = @usuarioId AND FechaExpiracion <= SYSUTCDATETIME();
     INSERT INTO dbo.Sesiones (UsuarioId, TokenHash, FechaExpiracion)
     VALUES (@usuarioId, @tokenHash, @expira);`,
    {
      usuarioId: [sql.Int, usuarioId],
      tokenHash: [sql.Char(64), hashToken(token)],
      expira: [sql.DateTime2(0), expira]
    }
  );

  res.cookie(config.sesion.cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: config.sesion.diasDuracion * MS_POR_DIA
  });
}

async function cerrarSesion(req, res) {
  if (req.sesionId) {
    await consultar("DELETE FROM dbo.Sesiones WHERE SesionId = @id", {
      id: [sql.Int, req.sesionId]
    });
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
