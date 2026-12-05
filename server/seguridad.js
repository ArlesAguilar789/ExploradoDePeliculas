const crypto = require("crypto");
const { promisify } = require("util");

const scrypt = promisify(crypto.scrypt);
const LONGITUD_CLAVE = 64;

async function hashContrasena(contrasena) {
  const sal = crypto.randomBytes(16).toString("hex");
  const derivada = await scrypt(contrasena, sal, LONGITUD_CLAVE);
  return `scrypt$${sal}$${derivada.toString("hex")}`;
}

async function verificarContrasena(contrasena, almacenado) {
  const [algoritmo, sal, hashHex] = String(almacenado).split("$");
  if (algoritmo !== "scrypt" || !sal || !hashHex) return false;

  const esperado = Buffer.from(hashHex, "hex");
  const derivada = await scrypt(contrasena, sal, esperado.length);
  return crypto.timingSafeEqual(esperado, derivada);
}

function generarToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generarReferencia() {
  return crypto.randomBytes(6).toString("hex").toUpperCase();
}

function leerCookies(encabezado) {
  const cookies = Object.create(null);
  if (!encabezado) return cookies;
  for (const parte of encabezado.split(";")) {
    const indice = parte.indexOf("=");
    if (indice === -1) continue;
    const nombre = parte.slice(0, indice).trim();
    const valor = parte.slice(indice + 1).trim();
    try {
      cookies[nombre] = decodeURIComponent(valor);
    } catch {
      cookies[nombre] = valor;
    }
  }
  return cookies;
}

function crearLimitador({ intentos, ventanaMs }) {
  const registros = new Map();
  const maximoClaves = 10000;
  let siguienteLimpieza = 0;

  return function superaLimite(clave) {
    const ahora = Date.now();

    if (ahora >= siguienteLimpieza) {
      for (const [llave, entrada] of registros) {
        if (ahora - entrada.inicio >= ventanaMs) registros.delete(llave);
      }
      siguienteLimpieza = ahora + Math.min(ventanaMs, 60000);
    }
    const registro = registros.get(clave);

    if (!registro || ahora - registro.inicio >= ventanaMs) {
      if (!registro && registros.size >= maximoClaves) return true;
      registros.set(clave, { inicio: ahora, total: 1 });
      return false;
    }

    registro.total += 1;
    return registro.total > intentos;
  };
}

module.exports = {
  hashContrasena,
  verificarContrasena,
  generarToken,
  hashToken,
  generarReferencia,
  leerCookies,
  crearLimitador
};
