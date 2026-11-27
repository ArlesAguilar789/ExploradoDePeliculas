const config = require("./config");

const usaWindowsAuth = !config.db.usuario;
const sql = usaWindowsAuth ? require("mssql/msnodesqlv8") : require("mssql");

function construirConfiguracion(baseDatos) {
  if (usaWindowsAuth) {
    return {
      connectionString:
        `Driver={${config.db.driverOdbc}};` +
        `Server=${config.db.servidor};` +
        `Database=${baseDatos};` +
        "Trusted_Connection=yes;"
    };
  }

  const [servidor, instancia] = config.db.servidor.split("\\");
  return {
    server: servidor === "." ? "localhost" : servidor,
    database: baseDatos,
    user: config.db.usuario,
    password: config.db.contrasena,
    port: config.db.puerto,
    options: {
      instanceName: config.db.puerto ? undefined : instancia,
      encrypt: false,
      trustServerCertificate: true
    }
  };
}

let poolPromesa = null;

function obtenerPool() {
  if (!poolPromesa) {
    const pool = new sql.ConnectionPool(construirConfiguracion(config.db.nombre));
    poolPromesa = pool.connect().catch((error) => {
      poolPromesa = null;
      throw error;
    });
  }
  return poolPromesa;
}

function aplicarParametros(peticion, parametros) {
  for (const [nombre, [tipo, valor]] of Object.entries(parametros)) {
    peticion.input(nombre, tipo, valor);
  }
  return peticion;
}

async function consultar(texto, parametros = {}) {
  const pool = await obtenerPool();
  const peticion = aplicarParametros(pool.request(), parametros);
  return peticion.query(texto);
}

async function enTransaccion(trabajo) {
  const pool = await obtenerPool();
  const transaccion = new sql.Transaction(pool);
  await transaccion.begin();
  const consultarEnTx = (texto, parametros = {}) =>
    aplicarParametros(new sql.Request(transaccion), parametros).query(texto);

  try {
    const resultado = await trabajo(consultarEnTx);
    await transaccion.commit();
    return resultado;
  } catch (error) {
    await transaccion.rollback().catch(() => {});
    throw error;
  }
}

module.exports = {
  sql,
  obtenerPool,
  consultar,
  enTransaccion,
  construirConfiguracion
};
