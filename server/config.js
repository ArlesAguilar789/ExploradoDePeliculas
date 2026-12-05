try {
  process.loadEnvFile();
} catch {}

const config = {
  puerto: Number(process.env.PORT) || 3000,
  host: process.env.HOST || "0.0.0.0",
  db: {
    host: process.env.DB_HOST || "localhost",
    puerto: Number(process.env.DB_PORT) || 5432,
    nombre: process.env.DB_NAME || "bigcinema",
    usuario: process.env.DB_USER || "postgres",
    contrasena: process.env.DB_PASSWORD || "",
    ssl: process.env.DB_SSL === "true"
  },
  recuperacionDemo: process.env.RECUPERACION_DEMO === "true",
  canjearDemoEnRed: process.env.RECUPERACION_DEMO_CANJE_RED === "true",
  sesion: {
    cookie: "bc_sesion",
    diasDuracion: 7
  }
};

module.exports = config;
