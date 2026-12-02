const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

class ErrorValidacion extends Error {
  constructor(mensaje, campos = {}) {
    super(mensaje);
    this.estado = 400;
    this.campos = campos;
  }
}

class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

function texto(valor) {
  return typeof valor === "string" ? valor.trim() : "";
}

function entero(valor) {
  const numero = Number(valor);
  return Number.isInteger(numero) ? numero : null;
}

function lanzarSiHayErrores(campos) {
  if (Object.keys(campos).length > 0) {
    throw new ErrorValidacion("Revisa los datos marcados", campos);
  }
}

function validarRegistro(cuerpo = {}) {
  const nombre = texto(cuerpo.nombre);
  const correo = texto(cuerpo.correo).toLowerCase();
  const contrasena = typeof cuerpo.contrasena === "string" ? cuerpo.contrasena : "";
  const campos = {};

  if (nombre.length < 2 || nombre.length > 80) {
    campos.nombre = "El nombre debe tener entre 2 y 80 caracteres";
  }
  if (!PATRON_CORREO.test(correo) || correo.length > 120) {
    campos.correo = "Escribe un correo válido";
  }
  if (contrasena.length < 8 || contrasena.length > 72) {
    campos.contrasena = "La contraseña debe tener entre 8 y 72 caracteres";
  } else if (!/[A-Za-z]/.test(contrasena) || !/\d/.test(contrasena)) {
    campos.contrasena = "Usa al menos una letra y un número";
  }

  lanzarSiHayErrores(campos);
  return { nombre, correo, contrasena };
}

function validarLogin(cuerpo = {}) {
  const correo = texto(cuerpo.correo).toLowerCase();
  const contrasena = typeof cuerpo.contrasena === "string" ? cuerpo.contrasena : "";
  const campos = {};

  if (!correo) campos.correo = "Escribe tu correo";
  if (!contrasena) campos.contrasena = "Escribe tu contraseña";

  lanzarSiHayErrores(campos);
  return { correo, contrasena };
}

function validarResena(cuerpo = {}) {
  const puntuacion = entero(cuerpo.puntuacion);
  const comentario = texto(cuerpo.comentario);
  const campos = {};

  if (puntuacion === null || puntuacion < 1 || puntuacion > 5) {
    campos.puntuacion = "Elige de 1 a 5 estrellas";
  }
  if (comentario.length < 3 || comentario.length > 1000) {
    campos.comentario = "La reseña debe tener entre 3 y 1000 caracteres";
  }

  lanzarSiHayErrores(campos);
  return { puntuacion, comentario };
}

const METODOS_PAGO = ["Tarjeta de prueba", "PayPal simulado", "Saldo de regalo"];

function validarCompra(cuerpo = {}) {
  const tipo = texto(cuerpo.tipo);
  const metodoPago = texto(cuerpo.metodoPago);
  const campos = {};

  if (!["Individual", "Membresia"].includes(tipo)) {
    campos.tipo = "Tipo de compra no válido";
  }
  if (!METODOS_PAGO.includes(metodoPago)) {
    campos.metodoPago = "Selecciona un método de pago";
  }

  const obraId = tipo === "Individual" ? entero(cuerpo.obraId) : null;
  const planId = tipo === "Membresia" ? entero(cuerpo.planId) : null;

  if (tipo === "Individual" && !(obraId > 0)) campos.obraId = "Obra no válida";
  if (tipo === "Membresia" && !(planId > 0)) campos.planId = "Plan no válido";

  lanzarSiHayErrores(campos);
  return { tipo, metodoPago, obraId, planId };
}

function validarIdRuta(valor) {
  const id = entero(valor);
  if (!(id > 0)) throw new ErrorHttp(404, "Recurso no encontrado");
  return id;
}

module.exports = {
  ErrorValidacion,
  ErrorHttp,
  validarRegistro,
  validarLogin,
  validarResena,
  validarCompra,
  validarIdRuta,
  METODOS_PAGO,
  texto
};
