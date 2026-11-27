try {
  process.loadEnvFile();
} catch {}

const config = {
  puerto: Number(process.env.PORT) || 3000,
  host: process.env.HOST || "0.0.0.0",
  db: {
    servidor: process.env.DB_SERVER || ".\\SQLEXPRESS",
    nombre: process.env.DB_NAME || "BigCinema",
    usuario: process.env.DB_USER || "",
    contrasena: process.env.DB_PASSWORD || "",
    puerto: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    driverOdbc: process.env.DB_ODBC_DRIVER || "ODBC Driver 17 for SQL Server"
  },
  sesion: {
    cookie: "bc_sesion",
    diasDuracion: 7
  }
};

module.exports = config;
