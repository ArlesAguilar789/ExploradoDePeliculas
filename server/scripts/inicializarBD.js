const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
const config = require("../config");
const { construirConfiguracion } = require("../db");

const archivos = ["01_esquema.sql", "02_datos.sql"];
const carpeta = path.join(__dirname, "..", "..", "database");

function validarNombreBD(nombre) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(nombre)) {
    throw new Error(`Nombre de base de datos no válido: "${nombre}"`);
  }
  return nombre;
}

async function asegurarBaseDatos(nombreBD) {
  const admin = new Client(construirConfiguracion("postgres"));
  await admin.connect();
  try {
    const { rows } = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [nombreBD]
    );
    if (rows.length === 0) {
      await admin.query(`CREATE DATABASE "${nombreBD}" WITH ENCODING 'UTF8'`);
      console.log(`Base de datos "${nombreBD}" creada`);
    } else {
      console.log(`Base de datos "${nombreBD}" encontrada`);
    }
  } finally {
    await admin.end();
  }
}

async function ejecutar() {
  const nombreBD = validarNombreBD(config.db.nombre);
  await asegurarBaseDatos(nombreBD);

  const cliente = new Client(construirConfiguracion(nombreBD));
  await cliente.connect();
  try {
    for (const archivo of archivos) {
      const contenido = fs
        .readFileSync(path.join(carpeta, archivo), "utf8")
        .replace(/^\uFEFF/, "");
      await cliente.query(contenido);
      console.log(`${archivo}: ejecutado correctamente`);
    }
  } finally {
    await cliente.end();
  }

  console.log(`Base de datos "${nombreBD}" lista`);
}

ejecutar().catch((error) => {
  console.error("Error al inicializar la base de datos:", error.message);
  process.exit(1);
});
