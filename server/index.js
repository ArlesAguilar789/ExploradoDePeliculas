const path = require("path");
const os = require("os");
const express = require("express");
const config = require("./config");
const { obtenerPool } = require("./db");
const { cargarUsuario } = require("./middleware/sesion");
const { ErrorValidacion } = require("./validacion");

const rutasAuth = require("./rutas/auth");
const rutasObras = require("./rutas/obras");
const rutasFavoritos = require("./rutas/favoritos");
const rutasCompras = require("./rutas/compras");

const raiz = path.join(__dirname, "..");
const app = express();

app.disable("x-powered-by");

app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  });
  next();
});

app.use(express.json({ limit: "20kb" }));

app.get("/vendor/vue.js", (req, res) => {
  res.sendFile(require.resolve("vue/dist/vue.global.prod.js"));
});
app.use("/src", express.static(path.join(raiz, "src")));
app.use("/Imagenes", express.static(path.join(raiz, "Imagenes"), { maxAge: "7d" }));

const api = express.Router();
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
api.use(cargarUsuario);
api.use("/auth", rutasAuth);
api.use("/favoritos", rutasFavoritos);
api.use(rutasObras);
api.use(rutasCompras);
api.use((req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
});
app.use("/api", api);

app.get("/", (req, res) => {
  res.sendFile(path.join(raiz, "index.html"));
});

app.use((req, res) => {
  res.status(404).send("No encontrado");
});

app.use((error, req, res, next) => {
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "El cuerpo de la petición no es JSON válido" });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "El cuerpo de la petición supera el tamaño permitido" });
  }
  if (error instanceof URIError && error.status === 400) {
    return res.status(400).json({ error: "La dirección contiene un parámetro inválido" });
  }
  if (error instanceof ErrorValidacion) {
    return res.status(400).json({ error: error.message, campos: error.campos });
  }
  if (error.estado) {
    return res.status(error.estado).json({ error: error.message });
  }

  console.error(error);
  res.status(500).json({ error: "Ocurrió un error en el servidor" });
});

function direccionesLocales() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
}

obtenerPool()
  .then(() => {
    app.listen(config.puerto, config.host, () => {
      console.log(`Big Cinema conectado a PostgreSQL (${config.db.nombre}) en ${config.db.host}:${config.db.puerto}`);
      console.log(`  Este equipo:   http://localhost:${config.puerto}`);
      for (const ip of direccionesLocales()) {
        console.log(`  En tu red:     http://${ip}:${config.puerto}`);
      }
    });
  })
  .catch((error) => {
    console.error("No se pudo conectar a PostgreSQL:", error.message);
    console.error("Revisa DB_HOST, DB_USER, DB_PASSWORD y ejecuta npm run db:init.");
    process.exit(1);
  });
