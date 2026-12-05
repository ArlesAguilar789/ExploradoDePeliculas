const { Pool } = require("pg");
const config = require("./config");

function construirConfiguracion(baseDatos = config.db.nombre) {
  return {
    host: config.db.host,
    port: config.db.puerto,
    database: baseDatos,
    user: config.db.usuario,
    password: config.db.contrasena,
    ssl: config.db.ssl,
    connectionTimeoutMillis: 5000
  };
}

let pool = null;

async function obtenerPool() {
  if (!pool) {
    const candidato = new Pool(construirConfiguracion());
    candidato.on("error", (error) => {
      console.error("Se perdió una conexión inactiva de PostgreSQL:", error.message);
    });
    try {
      await candidato.query("SELECT 1");
      pool = candidato;
    } catch (error) {
      await candidato.end().catch(() => {});
      throw error;
    }
  }
  return pool;
}

async function consultar(texto, valores = []) {
  const activo = await obtenerPool();
  return activo.query(texto, valores);
}

async function enTransaccion(trabajo) {
  const activo = await obtenerPool();
  const cliente = await activo.connect();
  const consultarEnTx = (texto, valores = []) => cliente.query(texto, valores);

  try {
    await cliente.query("BEGIN");
    const resultado = await trabajo(consultarEnTx);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

async function cerrarPool() {
  if (pool) {
    const actual = pool;
    pool = null;
    await actual.end();
  }
}

module.exports = {
  obtenerPool,
  consultar,
  enTransaccion,
  cerrarPool,
  construirConfiguracion
};
