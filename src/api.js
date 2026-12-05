class ApiError extends Error {
  constructor(mensaje, estado, campos) {
    super(mensaje);
    this.estado = estado;
    this.campos = campos || {};
  }
}

async function peticion(ruta, { metodo = "GET", cuerpo } = {}) {
  let respuesta;
  try {
    respuesta = await fetch("/api" + ruta, {
      method: metodo,
      credentials: "same-origin",
      headers: cuerpo !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined
    });
  } catch {
    throw new ApiError("No hay conexión con el servidor", 0);
  }

  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    throw new ApiError(
      (datos && datos.error) || "Error inesperado (" + respuesta.status + ")",
      respuesta.status,
      datos && datos.campos
    );
  }
  return datos;
}

function armarConsulta(parametros) {
  const busqueda = new URLSearchParams();
  for (const [clave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== null && valor !== "" && valor !== "Todos") {
      busqueda.set(clave, valor);
    }
  }
  const texto = busqueda.toString();
  return texto ? "?" + texto : "";
}

const Api = {
  sesionActual: () => peticion("/auth/yo"),
  registrar: (datos) => peticion("/auth/registro", { metodo: "POST", cuerpo: datos }),
  iniciarSesion: (datos) => peticion("/auth/login", { metodo: "POST", cuerpo: datos }),
  cerrarSesion: () => peticion("/auth/logout", { metodo: "POST" }),
  opcionesRecuperacion: () => peticion("/auth/recuperacion"),
  solicitarCodigoDemo: (datos) => peticion("/auth/codigo-demo", { metodo: "POST", cuerpo: datos }),
  recuperarContrasenaDemo: (datos) => peticion("/auth/recuperar-demo", { metodo: "POST", cuerpo: datos }),
  solicitarRecuperacion: (datos) => peticion("/auth/solicitar-recuperacion", { metodo: "POST", cuerpo: datos }),
  recuperarContrasena: (datos) => peticion("/auth/recuperar", { metodo: "POST", cuerpo: datos }),

  generos: () => peticion("/generos"),
  obras: (filtros = {}) => peticion("/obras" + armarConsulta(filtros)),
  obra: (id) => peticion("/obras/" + id),
  guardarResena: (obraId, datos) =>
    peticion("/obras/" + obraId + "/resena", { metodo: "PUT", cuerpo: datos }),
  borrarResena: (obraId) => peticion("/obras/" + obraId + "/resena", { metodo: "DELETE" }),

  favoritos: () => peticion("/favoritos"),
  agregarFavorito: (obraId) => peticion("/favoritos/" + obraId, { metodo: "POST" }),
  quitarFavorito: (obraId) => peticion("/favoritos/" + obraId, { metodo: "DELETE" }),
  vaciarFavoritos: () => peticion("/favoritos", { metodo: "DELETE" }),

  planes: () => peticion("/planes"),
  comprar: (datos) => peticion("/compras", { metodo: "POST", cuerpo: datos }),
  historialCompras: () => peticion("/compras"),
  cuenta: () => peticion("/cuenta")
};

function formatearPrecio(valor) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(valor || 0);
}

function formatearFecha(valor, conHora = false) {
  if (!valor) return "";
  const opciones = { day: "numeric", month: "short", year: "numeric" };
  if (conHora) {
    opciones.hour = "2-digit";
    opciones.minute = "2-digit";
  }
  return new Date(valor).toLocaleDateString("es-MX", opciones);
}
