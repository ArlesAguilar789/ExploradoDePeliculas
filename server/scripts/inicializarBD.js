const fs = require("fs");
const path = require("path");
const { sql, construirConfiguracion } = require("../db");

const archivos = ["01_esquema.sql", "02_datos.sql"];
const carpeta = path.join(__dirname, "..", "..", "database");

async function ejecutar() {
  const pool = await new sql.ConnectionPool({
    ...construirConfiguracion("master"),
    pool: { min: 1, max: 1 }
  }).connect();

  for (const archivo of archivos) {
    const contenido = fs.readFileSync(path.join(carpeta, archivo), "utf8").replace(/^﻿/, "");
    const lotes = contenido.split(/^\s*GO\s*$/im).map((l) => l.trim()).filter(Boolean);

    for (const lote of lotes) {
      await pool.request().batch(lote);
    }
    console.log(`${archivo}: ${lotes.length} lotes ejecutados`);
  }

  await pool.close();
  console.log("Base de datos lista");
}

ejecutar().catch((error) => {
  console.error("Error al inicializar la base de datos:", error.message);
  process.exit(1);
});
